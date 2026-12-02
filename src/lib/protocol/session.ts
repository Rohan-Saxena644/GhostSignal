import { parseFrame, type Transfer } from "./frames.ts";
import { Receiver, type Reception } from "./receiver.ts";

export const MAX_ATTEMPTS = 3;
export const ACK_TIMEOUT_MS = 6_000;
export const TURNAROUND_MS = 700;

export interface Link {
  play(frames: readonly string[], signal: AbortSignal): Promise<void>;
  subscribe(handler: (frame: string) => void): () => void;
}

export type SenderState =
  | { kind: "transmitting" | "waiting" | "retrying"; attempt: number }
  | { kind: "delivered" | "failed" | "cancelled" };

export function delay(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    signal.addEventListener("abort", abort, { once: true });
  });
}

function waitForAck(link: Link, transfer: Transfer, signal: AbortSignal, timeout: number) {
  return new Promise<boolean>((resolve, reject) => {
    signal.throwIfAborted();
    const cleanup = () => {
      clearTimeout(timer);
      unsubscribe();
      signal.removeEventListener("abort", abort);
    };
    const finish = (received: boolean) => {
      cleanup();
      resolve(received);
    };
    const abort = () => {
      cleanup();
      reject(signal.reason);
    };
    const timer = setTimeout(() => finish(false), timeout);
    const unsubscribe = link.subscribe((wire) => {
      const frame = parseFrame(wire);
      if (frame?.kind === "ack" && frame.id === transfer.id && frame.digest === transfer.digest) {
        finish(true);
      }
    });
    signal.addEventListener("abort", abort, { once: true });
  });
}

export async function sendTransfer(
  transfer: Transfer,
  link: Link,
  signal: AbortSignal,
  onState: (state: SenderState) => void,
  timeout = ACK_TIMEOUT_MS,
) {
  try {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      signal.throwIfAborted();
      if (attempt > 1) onState({ kind: "retrying", attempt });
      onState({ kind: "transmitting", attempt });
      await link.play(transfer.frames, signal);
      onState({ kind: "waiting", attempt });
      if (await waitForAck(link, transfer, signal, timeout)) {
        signal.throwIfAborted();
        onState({ kind: "delivered" });
        return;
      }
    }
    onState({ kind: "failed" });
  } catch (error) {
    onState({ kind: signal.aborted ? "cancelled" : "failed" });
    throw error;
  }
}

export function receiveTransfers(
  receiver: Receiver,
  link: Link,
  signal: AbortSignal,
  onReception: (reception: Reception) => void,
  onAck: (playing: boolean, id: string) => void,
) {
  return new Promise<void>((_resolve, reject) => {
    signal.throwIfAborted();
    let acknowledging = false;
    const fail = (reason: unknown) => {
      unsubscribe();
      signal.removeEventListener("abort", abort);
      reject(reason);
    };
    const abort = () => fail(signal.reason);
    const unsubscribe = link.subscribe((wire) => {
      if (signal.aborted || acknowledging) return;
      void receiver.accept(wire).then(async (event) => {
        if (!event || signal.aborted) return;
        onReception(event);
        if (event.kind !== "complete" || acknowledging) return;
        acknowledging = true;
        try {
          await delay(TURNAROUND_MS, signal);
          onAck(true, event.id);
          await link.play([event.ack], signal);
          onAck(false, event.id);
        } finally {
          acknowledging = false;
        }
      }).catch(fail);
    });
    signal.addEventListener("abort", abort, { once: true });
  });
}
