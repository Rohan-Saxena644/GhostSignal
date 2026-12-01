import { listen, type AudioSignal, type LivePlayback } from "./audio";
import type { Profile } from "../modem/modem";
import type { Link } from "../protocol/session";

export async function withAcousticLink(
  signal: AbortSignal,
  profile: Profile,
  volume: number,
  monitoring: {
    capture(audio: AudioSignal, settings: MediaTrackSettings): void;
    output(audio: AudioSignal | null): void;
  },
  run: (link: Link, signal: AbortSignal) => Promise<void>,
) {
  const stop = new AbortController();
  const active = AbortSignal.any([signal, stop.signal]);
  let handler: ((frame: string) => void) | undefined;
  let ready: (playback: LivePlayback) => void = () => {};
  const readiness = new Promise<LivePlayback>((resolve) => { ready = resolve; });
  const capture = listen(active, (audio, settings, playback) => {
    monitoring.capture(audio, settings);
    ready(playback);
  }, (frame) => handler?.(frame));
  const captureEnded = capture.then(
    () => { throw new Error("Microphone capture ended."); },
    (error: unknown) => { throw error; },
  );
  try {
    const playback = await Promise.race([readiness, captureEnded]);
    await Promise.race([
      captureEnded,
      run({
        subscribe(next) {
          handler = next;
          return () => { if (handler === next) handler = undefined; };
        },
        async play(frames, playingSignal) {
          try {
            await playback.play(frames, profile, volume, playingSignal, (audio) => monitoring.output(audio));
          } finally {
            monitoring.output(null);
          }
        },
      }, active),
    ]);
  } finally {
    stop.abort();
    await capture.catch(() => {});
  }
}
