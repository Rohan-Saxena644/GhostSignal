import { loadModem, Modem, MODEM_SAMPLE_RATE, type Profile } from "../modem/modem";

export interface AudioSignal {
  analyser: AnalyserNode;
  sampleRate: number;
}

function createContext() {
  try {
    return new AudioContext({ sampleRate: MODEM_SAMPLE_RATE });
  } catch (error) {
    if (!(error instanceof DOMException) || error.name !== "NotSupportedError") throw error;
    return new AudioContext();
  }
}

export type OnPlaying = (audio: AudioSignal, duration: number) => void;

export async function playMessage(
  message: string,
  profile: Profile,
  volume: number,
  signal: AbortSignal,
  onPlaying: OnPlaying,
) {
  signal.throwIfAborted();
  const context = createContext();
  const stop = () => {
    if (context.state !== "closed") void context.close().catch(() => {});
  };
  signal.addEventListener("abort", stop, { once: true });
  try {
    await Promise.all([context.resume(), loadModem()]);
    await playFrames(context, [message], profile, volume, signal, onPlaying);
  } finally {
    signal.removeEventListener("abort", stop);
    if (context.state !== "closed") await context.close();
  }
}

async function playFrames(
  context: AudioContext,
  frames: readonly string[],
  profile: Profile,
  volume: number,
  signal: AbortSignal,
  onPlaying: OnPlaying,
) {
  signal.throwIfAborted();
  const modem = new Modem(await loadModem());
  let chunks: Float32Array<ArrayBuffer>[];
  try {
    signal.throwIfAborted();
    chunks = frames.map((frame) => modem.encode(frame, profile));
  } finally {
    modem.close();
  }

  // Silence separates modem frames and leaves the decoder time to settle.
  const gap = MODEM_SAMPLE_RATE / 4;
  const length = chunks.reduce((total, pcm) => total + pcm.length, (chunks.length - 1) * gap);
  const buffer = context.createBuffer(1, length, MODEM_SAMPLE_RATE);
  let offset = 0;
  for (const pcm of chunks) {
    buffer.copyToChannel(pcm, 0, offset);
    offset += pcm.length + gap;
  }
  const source = context.createBufferSource();
  try {
    const gain = context.createGain();
    gain.gain.value = volume / 100;
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    source.buffer = buffer;
    source.connect(gain).connect(analyser).connect(context.destination);
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(watchdog);
        signal.removeEventListener("abort", abort);
        source.onended = null;
      };
      const stop = (reason: unknown) => {
        cleanup();
        try {
          source.stop();
        } catch {
          // The context may already be closed.
        }
        reject(reason);
      };
      const abort = () => stop(signal.reason);
      const watchdog = setTimeout(
        () => stop(new Error("Audio playback stopped responding.")),
        buffer.duration * 1000 + 3000,
      );
      signal.addEventListener("abort", abort, { once: true });
      source.onended = () => {
        cleanup();
        resolve();
      };
      try {
        source.start();
        onPlaying({ analyser, sampleRate: context.sampleRate }, buffer.duration);
      } catch (error) {
        stop(error);
      }
    });
  } finally {
    source.disconnect();
  }
}

export interface LivePlayback {
  play(frames: readonly string[], profile: Profile, volume: number, signal: AbortSignal, onPlaying: OnPlaying): Promise<void>;
}

export async function listen(
  signal: AbortSignal,
  onReady: (audio: AudioSignal, settings: MediaTrackSettings, playback: LivePlayback) => void,
  onMessage: (text: string) => void,
) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("Microphone access requires HTTPS or localhost and a supported browser.");
  }
  signal.throwIfAborted();
  const context = createContext();
  let stream: MediaStream | undefined;
  let decoder: Modem | undefined;
  let worklet: AudioWorkletNode | undefined;
  const release = () => {
    stream?.getTracks().forEach((track) => track.stop());
    if (worklet) {
      worklet.port.onmessage = null;
      worklet.port.close();
      worklet.disconnect();
      worklet = undefined;
    }
    decoder?.close();
    decoder = undefined;
  };
  const stop = () => {
    release();
    if (context.state !== "closed") void context.close().catch(() => {});
  };
  signal.addEventListener("abort", stop, { once: true });
  try {
    if (!context.audioWorklet || typeof AudioWorkletNode === "undefined") {
      throw new Error("This browser does not provide AudioWorklet microphone processing.");
    }
    const [module] = await Promise.all([
      loadModem(),
      context.resume(),
      context.audioWorklet.addModule(`${import.meta.env.BASE_URL}mic-capture.js`),
    ]);
    signal.throwIfAborted();
    stream = await new Promise<MediaStream>((resolve, reject) => {
      const abort = () => reject(signal.reason);
      signal.addEventListener("abort", abort, { once: true });
      void navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      }).then((captured) => {
        // Browsers can leave the permission prompt pending after the user stops.
        if (signal.aborted) captured.getTracks().forEach((track) => track.stop());
        else resolve(captured);
      }, reject).finally(() => signal.removeEventListener("abort", abort));
    });
    signal.throwIfAborted();
    const track = stream.getAudioTracks()[0];
    if (!track || track.readyState !== "live") throw new Error("No active microphone track.");
    decoder = new Modem(module, context.sampleRate);
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    const source = context.createMediaStreamSource(stream);
    const mute = context.createGain();
    mute.gain.value = 0;
    worklet = new AudioWorkletNode(context, "ghostsignal-capture", {
      channelCount: 1,
      channelCountMode: "explicit",
    });
    source.connect(analyser).connect(worklet).connect(mute).connect(context.destination);

    const recorder = worklet;
    await new Promise<void>((resolve, reject) => {
      const finish = (error?: unknown) => {
        signal.removeEventListener("abort", abort);
        track.removeEventListener("ended", ended);
        recorder.removeEventListener("processorerror", crashed);
        if (error) reject(error);
        else resolve();
      };
      const abort = () => finish(signal.reason);
      const ended = () => finish(new Error("The microphone disconnected."));
      const crashed = () => finish(new Error("The microphone audio processor stopped."));
      signal.addEventListener("abort", abort, { once: true });
      track.addEventListener("ended", ended, { once: true });
      recorder.addEventListener("processorerror", crashed, { once: true });
      recorder.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
        try {
          const decoded = decoder?.decode(data);
          if (decoded !== undefined) onMessage(decoded);
        } catch (error) {
          finish(error);
        }
      };
      onReady({ analyser, sampleRate: context.sampleRate }, track.getSettings(), {
        async play(frames, profile, volume, playbackSignal, onPlaying) {
          decoder?.close();
          decoder = undefined;
          try {
            await playFrames(context, frames, profile, volume, playbackSignal, onPlaying);
          } finally {
            if (!signal.aborted && context.state !== "closed") decoder = new Modem(module, context.sampleRate);
          }
        },
      });
    });
  } finally {
    signal.removeEventListener("abort", stop);
    release();
    if (context.state !== "closed") await context.close();
  }
}
