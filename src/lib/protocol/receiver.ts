import { DIGEST_BYTES, encodeFrame, parseFrame, verifyEnvelope } from "./frames.ts";

export const ACTIVE_LIMIT = 4;
export const COMPLETE_LIMIT = 64;
export const TRANSFER_TTL_MS = 180_000;

type Active = {
  length: number;
  count: number;
  fragments: Map<number, Uint8Array>;
  expires: number;
  verifying: boolean;
};

type Completed = { digest: string; expires: number };
export type Reception =
  | { kind: "progress"; received: number; total: number }
  | { kind: "invalid" }
  | { kind: "complete"; id: string; ack: string; message?: string };

export class Receiver {
  private readonly active = new Map<string, Active>();
  private readonly completed = new Map<string, Completed>();

  private readonly now: () => number;

  constructor(now = () => performance.now()) {
    this.now = now;
  }

  discardIncomplete() {
    this.active.clear();
  }

  async accept(wire: string): Promise<Reception | undefined> {
    const now = this.now();
    for (const [id, entry] of this.active) if (entry.expires <= now) this.active.delete(id);
    for (const [id, entry] of this.completed) if (entry.expires <= now) this.completed.delete(id);
    const frame = parseFrame(wire);
    if (!frame || frame.kind === "ack") return;

    const done = this.completed.get(frame.id);
    if (done) {
      if (frame.kind === "end" && done.digest === frame.digest) {
        return { kind: "complete", id: frame.id, ack: encodeFrame({ ...frame, kind: "ack" }) };
      }
      return;
    }
    let entry = this.active.get(frame.id);
    if (entry?.verifying) return;

    if (frame.kind === "data") {
      if (!entry) {
        if (this.active.size >= ACTIVE_LIMIT) return;
        entry = {
          length: frame.length, count: frame.count, fragments: new Map(),
          expires: now + TRANSFER_TTL_MS, verifying: false,
        };
        this.active.set(frame.id, entry);
      }
      if (entry.length !== frame.length || entry.count !== frame.count || entry.fragments.has(frame.index)) return;
      entry.fragments.set(frame.index, frame.bytes);
      return { kind: "progress", received: entry.fragments.size, total: entry.count };
    }

    if (frame.kind !== "end" || !entry || entry.fragments.size !== entry.count) return;
    entry.verifying = true;
    const envelope = new Uint8Array(entry.length + DIGEST_BYTES);
    let offset = 0;
    for (let index = 0; index < entry.count; index++) {
      const bytes = entry.fragments.get(index)!;
      envelope.set(bytes, offset);
      offset += bytes.length;
    }

    let message: string | undefined;
    let retained = false;
    try {
      message = await verifyEnvelope(envelope, frame.digest);
    } finally {
      retained = this.active.get(frame.id) === entry;
      if (retained) this.active.delete(frame.id);
    }
    if (!retained || this.now() >= entry.expires) return;
    if (message === undefined) return { kind: "invalid" };

    if (this.completed.size >= COMPLETE_LIMIT) {
      const oldest = this.completed.keys().next().value;
      if (oldest !== undefined) this.completed.delete(oldest);
    }
    this.completed.set(frame.id, { digest: frame.digest, expires: this.now() + TRANSFER_TTL_MS });
    return { kind: "complete", id: frame.id, message, ack: encodeFrame({ ...frame, kind: "ack" }) };
  }
}
