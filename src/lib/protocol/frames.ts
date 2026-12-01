const PREFIX = "GS1.";
export const MAX_FRAME_BYTES = 96;
export const FRAGMENT_BYTES = 56;
export const MAX_PAYLOAD_BYTES = 224;
export const DIGEST_BYTES = 16;
const ID_BYTES = 8;
const DATA_HEADER_BYTES = 13;
const CONTROL_BYTES = 1 + ID_BYTES + DIGEST_BYTES;

type DataFrame = { kind: "data"; id: string; index: number; count: number; length: number; bytes: Uint8Array };
export type ControlFrame = { kind: "end" | "ack"; id: string; digest: string };
export type Frame = DataFrame | ControlFrame;

const utf8 = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export function payloadSize(text: string) {
  return utf8.encode(text).length;
}

export function decodePayload(bytes: Uint8Array) {
  try {
    const text = decoder.decode(bytes);
    if (text.trim() && !text.includes("\0")) return text;
  } catch {
    // Invalid UTF-8 is not a GSTP v1 text payload.
  }
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const unhex = (encoded: string) => Uint8Array.from(encoded.match(/../g) ?? [], (byte) => parseInt(byte, 16));
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
  .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

export async function digest(payload: Uint8Array<ArrayBuffer>) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", payload), 0, DIGEST_BYTES));
}

export function fragmentCount(length: number) {
  return Math.ceil((DIGEST_BYTES + length) / FRAGMENT_BYTES);
}

export function encodeFrame(frame: Frame): string {
  const bytes = new Uint8Array(frame.kind === "data" ? DATA_HEADER_BYTES + frame.bytes.length : CONTROL_BYTES);
  bytes[0] = frame.kind === "data" ? 1 : frame.kind === "end" ? 2 : 3;
  bytes.set(unhex(frame.id), 1);
  if (frame.kind === "data") {
    bytes[9] = frame.index;
    bytes[10] = frame.count;
    new DataView(bytes.buffer).setUint16(11, frame.length);
    bytes.set(frame.bytes, DATA_HEADER_BYTES);
  } else {
    bytes.set(unhex(frame.digest), 1 + ID_BYTES);
  }
  return PREFIX + base64(bytes);
}

export function parseFrame(wire: string): Frame | undefined {
  if (wire.length > MAX_FRAME_BYTES || !wire.startsWith(PREFIX)) return;
  const body = wire.slice(PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(body) || body.length % 4 === 1) return;
  const bytes = Uint8Array.from(atob(body.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
  if (base64(bytes) !== body) return;
  const id = hex(bytes.subarray(1, 1 + ID_BYTES));
  if (bytes[0] === 2 || bytes[0] === 3) {
    if (bytes.length !== CONTROL_BYTES) return;
    return { kind: bytes[0] === 2 ? "end" : "ack", id, digest: hex(bytes.subarray(1 + ID_BYTES)) };
  }
  if (bytes[0] !== 1 || bytes.length <= DATA_HEADER_BYTES) return;
  const index = bytes[9];
  const count = bytes[10];
  const length = new DataView(bytes.buffer).getUint16(11);
  if (length < 1 || length > MAX_PAYLOAD_BYTES || count !== fragmentCount(length) || index >= count) return;
  const expected = Math.min(FRAGMENT_BYTES, DIGEST_BYTES + length - index * FRAGMENT_BYTES);
  if (bytes.length !== DATA_HEADER_BYTES + expected) return;
  return { kind: "data", id, index, count, length, bytes: bytes.slice(DATA_HEADER_BYTES) };
}

export interface Transfer {
  id: string;
  digest: string;
  frames: string[];
}

export async function prepareTransfer(text: string): Promise<Transfer> {
  const payload = utf8.encode(text);
  if (payload.length > MAX_PAYLOAD_BYTES || !decodePayload(payload)) {
    throw new Error(`Enter a text message of 1–${MAX_PAYLOAD_BYTES} UTF-8 bytes.`);
  }
  const id = hex(crypto.getRandomValues(new Uint8Array(ID_BYTES)));
  const checksum = await digest(payload);
  const envelope = new Uint8Array(DIGEST_BYTES + payload.length);
  envelope.set(unhex(checksum));
  envelope.set(payload, DIGEST_BYTES);
  const count = fragmentCount(payload.length);
  const frames = Array.from({ length: count }, (_, index) => encodeFrame({
    kind: "data", id, index, count, length: payload.length,
    bytes: envelope.subarray(index * FRAGMENT_BYTES, (index + 1) * FRAGMENT_BYTES),
  }));
  frames.push(encodeFrame({ kind: "end", id, digest: checksum }));
  return { id, digest: checksum, frames };
}

export async function verifyEnvelope(envelope: Uint8Array<ArrayBuffer>, expected: string) {
  if (hex(envelope.subarray(0, DIGEST_BYTES)) !== expected) return;
  const payload = envelope.subarray(DIGEST_BYTES);
  const text = decodePayload(payload);
  if (text !== undefined && await digest(payload) === expected) return text;
}
