const RATE = 48_000;
const MAX_SAMPLES = RATE * 90;
export const MAX_WAV_BYTES = MAX_SAMPLES * 2 + 65_536;

export function encodeWav(samples: Float32Array) {
  if (!samples.length || samples.length > MAX_SAMPLES)
    throw new Error("Capsule audio must be under 90 seconds.");
  const buffer = new ArrayBuffer(44 + 2 * samples.length);
  const view = new DataView(buffer);
  const tag = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++)
      view.setUint8(offset + i, text.charCodeAt(i));
  };
  tag(0, "RIFF");
  view.setUint32(4, buffer.byteLength - 8, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(
      44 + i * 2,
      Math.max(-32768, Math.min(32767, Math.round(sample * 32768))),
      true,
    );
  }
  return buffer;
}

export function decodeWav(buffer: ArrayBuffer) {
  const invalid = new Error(
    "Choose a mono, 48 kHz, 16-bit PCM WAV capsule no longer than 90 seconds.",
  );
  if (buffer.byteLength < 44 || buffer.byteLength > MAX_WAV_BYTES)
    throw invalid;
  const view = new DataView(buffer);
  const tag = (offset: number) =>
    String.fromCharCode(
      view.getUint8(offset),
      view.getUint8(offset + 1),
      view.getUint8(offset + 2),
      view.getUint8(offset + 3),
    );
  if (
    tag(0) !== "RIFF" ||
    tag(8) !== "WAVE" ||
    view.getUint32(4, true) + 8 !== buffer.byteLength
  )
    throw invalid;
  let format = false;
  let data: { start: number; length: number } | undefined;
  for (let offset = 12; offset < buffer.byteLength;) {
    if (offset + 8 > buffer.byteLength) throw invalid;
    const length = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + length + (length % 2);
    if (end > buffer.byteLength) throw invalid;
    if (tag(offset) === "fmt ") {
      if (
        format ||
        length < 16 ||
        view.getUint16(start, true) !== 1 ||
        view.getUint16(start + 2, true) !== 1 ||
        view.getUint32(start + 4, true) !== RATE ||
        view.getUint32(start + 8, true) !== RATE * 2 ||
        view.getUint16(start + 12, true) !== 2 ||
        view.getUint16(start + 14, true) !== 16
      )
        throw invalid;
      format = true;
    } else if (tag(offset) === "data") {
      if (data || !length || length % 2 || length / 2 > MAX_SAMPLES)
        throw invalid;
      data = { start, length };
    }
    offset = end;
  }
  if (!format || !data) throw invalid;
  const samples = new Float32Array(data.length / 2);
  for (let i = 0; i < samples.length; i++)
    samples[i] = view.getInt16(data.start + i * 2, true) / 32768;
  return samples;
}
