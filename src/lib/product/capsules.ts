// Capsules store audio only. Payloads have to pass ggwave and GSTP on import.
import { encodeBurst, loadModem, Modem, type Profile } from "../modem/modem";
import { decodeWav, encodeWav } from "../audio/wav";
import { prepareTransfer } from "../protocol/frames";
import { Receiver } from "../protocol/receiver";
import { readMessage } from "./messages";

export async function makeCapsule(
  wire: string,
  profile: Profile,
  signal: AbortSignal,
) {
  const transfer = await prepareTransfer(wire);
  const samples = await encodeBurst(transfer.frames, profile, signal);
  const padded = new Float32Array(samples.length + 12_288);
  padded.set(samples, 4096);
  return { id: transfer.id, wav: encodeWav(padded) };
}

export async function readCapsule(wav: ArrayBuffer, signal: AbortSignal) {
  const samples = decodeWav(wav);
  const modem = new Modem(await loadModem());
  const receiver = new Receiver(undefined, (wire) =>
    Boolean(readMessage(wire)),
  );
  let recovered;
  try {
    for (let offset = 0; offset < samples.length; offset += 1024) {
      if (offset % 32768 === 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        signal.throwIfAborted();
      }
      const frame = modem.decode(samples.subarray(offset, offset + 1024));
      if (frame === undefined) continue;
      const event = await receiver.accept(frame);
      if (event?.kind !== "complete" || event.message === undefined) continue;
      if (recovered)
        throw new Error("This file contains more than one verified transfer.");
      const message = readMessage(event.message);
      if (message)
        recovered = {
          id: event.id,
          message,
          bytes: event.receipt.bytes,
          fragments: event.receipt.fragments,
        };
    }
  } finally {
    modem.close();
  }
  signal.throwIfAborted();
  if (!recovered)
    throw new Error(
      "No complete, integrity-verified GhostSignal message was decoded from this file.",
    );
  return recovered;
}
