import type { GgWave } from "ggwave";

export const MODEM_SAMPLE_RATE = 48_000;
export const MAX_MESSAGE_BYTES = 96;
export const PROFILES = {
  normal: { label: "Audible · Normal", id: "GGWAVE_PROTOCOL_AUDIBLE_NORMAL" },
  fast: { label: "Audible · Fast", id: "GGWAVE_PROTOCOL_AUDIBLE_FAST" },
} as const;
export type Profile = keyof typeof PROFILES;

const utf8 = new TextEncoder();
const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
let modulePromise: Promise<GgWave> | undefined;

export function loadModem() {
  modulePromise ??= import("ggwave")
    .then(({ default: factory }) => factory())
    .then((module) => {
      module.disableLog?.();
      return module;
    })
    .catch((cause: unknown) => {
      modulePromise = undefined;
      throw new Error("The acoustic modem could not initialize.", { cause });
    });
  return modulePromise;
}

export function messageSize(message: string) {
  return utf8.encode(message).length;
}

export class Modem {
  private instance: number | undefined;
  private readonly module: GgWave;

  constructor(module: GgWave, sampleRate = MODEM_SAMPLE_RATE) {
    this.module = module;
    const parameters = module.getDefaultParameters();
    parameters.payloadLength = -1;
    parameters.sampleRateInp = sampleRate;
    parameters.sampleRateOut = MODEM_SAMPLE_RATE;
    // Require greater spectral contrast so data tones do not look like end markers.
    parameters.soundMarkerThreshold = 10;
    parameters.sampleFormatInp = module.SampleFormat.GGWAVE_SAMPLE_FORMAT_F32;
    parameters.sampleFormatOut = module.SampleFormat.GGWAVE_SAMPLE_FORMAT_F32;
    const instance = module.init(parameters);
    if (instance < 0) throw new Error("Could not allocate a modem instance.");
    this.instance = instance;
  }

  private get handle() {
    if (this.instance === undefined) throw new Error("The modem has been closed.");
    return this.instance;
  }

  encode(message: string, profile: Profile) {
    const bytes = utf8.encode(message);
    if (!message.trim() || bytes.length > MAX_MESSAGE_BYTES || message.includes("\0")) {
      throw new Error(`Enter text between 1 and ${MAX_MESSAGE_BYTES} UTF-8 bytes.`);
    }
    const protocol = this.module.ProtocolId[PROFILES[profile].id];
    const result = this.module.encode(this.handle, message, protocol, 50);
    if (!result?.byteLength || result.byteLength % 4 !== 0) {
      throw new Error("The modem did not return playable samples.");
    }
    // Copy the byte view before another WASM call can overwrite or grow its memory.
    const pcm = new Uint8Array(result.byteLength);
    pcm.set(new Uint8Array(result.buffer, result.byteOffset, result.byteLength));
    return new Float32Array(pcm.buffer);
  }

  decode(samples: Float32Array): string | undefined {
    if (!samples.length) return;
    const raw = new Int8Array(samples.buffer, samples.byteOffset, samples.byteLength);
    const result = this.module.decode(this.handle, raw);
    if (!result?.byteLength || result.byteLength > MAX_MESSAGE_BYTES) return;
    try {
      const message = text.decode(result);
      if (message.trim() && !message.includes("\0")) return message;
    } catch {
      // Other devices can send arbitrary bytes. Only accept valid text.
    }
  }

  close() {
    if (this.instance !== undefined) {
      const instance = this.instance;
      this.instance = undefined;
      this.module.free(instance);
    }
  }
}

export async function encodeBurst(frames: readonly string[], profile: Profile, signal: AbortSignal) {
  if (!frames.length) throw new Error("No modem frames to encode.");
  signal.throwIfAborted();
  const modem = new Modem(await loadModem());
  let chunks: Float32Array<ArrayBuffer>[];
  try {
    signal.throwIfAborted();
    chunks = frames.map((frame) => modem.encode(frame, profile));
  } finally {
    modem.close();
  }
  const gap = MODEM_SAMPLE_RATE / 4;
  const samples = new Float32Array(chunks.reduce((total, pcm) => total + pcm.length, (chunks.length - 1) * gap));
  let offset = 0;
  for (const pcm of chunks) {
    samples.set(pcm, offset);
    offset += pcm.length + gap;
  }
  return samples;
}

export async function loopback(
  message: string,
  profile: Profile,
  options?: {
    processSamples(samples: Float32Array): void;
    signal: AbortSignal;
  },
) {
  options?.signal.throwIfAborted();
  const module = await loadModem();
  options?.signal.throwIfAborted();
  const encoder = new Modem(module);
  let decoder: Modem | undefined;
  try {
    const samples = encoder.encode(message, profile);
    options?.processSamples(samples);
    decoder = new Modem(module);
    const silence = new Float32Array(1024);
    const decoded: string[] = [];
    const feed = (chunk: Float32Array) => {
      const frame = decoder?.decode(chunk);
      if (frame !== undefined) decoded.push(frame);
    };
    for (let i = 0; i < 4; i++) feed(silence);
    for (let offset = 0; offset < samples.length; offset += 1024) {
      if (options && offset % 32768 === 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        options.signal.throwIfAborted();
      }
      feed(samples.subarray(offset, offset + 1024));
    }
    for (let i = 0; i < 12; i++) feed(silence);
    return { decoded, duration: samples.length / MODEM_SAMPLE_RATE };
  } finally {
    decoder?.close();
    encoder.close();
  }
}
