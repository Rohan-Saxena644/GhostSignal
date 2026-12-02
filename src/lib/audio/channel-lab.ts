import {
  loopback,
  messageSize,
  MODEM_SAMPLE_RATE,
  PROFILES,
  type Profile,
} from "../modem/modem";

const conditions = [
  { name: "Clean PCM", gainDb: 0, snrDb: null },
  { name: "Low level", gainDb: -30, snrDb: null },
  { name: "Added white noise", gainDb: 0, snrDb: 6 },
  { name: "Overdrive with hard clipping", gainDb: 18, snrDb: null },
] as const;
const seed = 0x47484f53;
const messages = [
  "Channel check ✓",
  "Valve-2 ready · ".repeat(5) + "Shift check",
];
const profiles = Object.keys(PROFILES) as Profile[];

export const TRIAL_COUNT =
  messages.length * profiles.length * conditions.length;

export interface ChannelTrial {
  profile: Profile;
  bytes: number;
  condition: (typeof conditions)[number]["name"];
  gainDb: number;
  snrDb: number | null;
  durationSeconds: number;
  clippedSamples: number;
  samples: number;
  decodedFrames: number;
  outcome: "exact match" | "unexpected decode" | "no decode";
}

function applyChannel(
  samples: Float32Array,
  gainDb: number,
  snrDb: number | null,
) {
  if (gainDb === 0 && snrDb === null) return 0;
  const gain = 10 ** (gainDb / 20);
  let noisePeak = 0;
  if (snrDb !== null) {
    let sumSquares = 0;
    for (const sample of samples) sumSquares += sample * sample;
    const rms = Math.sqrt(sumSquares / samples.length);
    // Uniform noise in [-1, 1) has an RMS of 1/sqrt(3).
    noisePeak = (gain * rms * Math.sqrt(3)) / 10 ** (snrDb / 20);
  }

  let state = seed;
  let clipped = 0;
  for (let i = 0; i < samples.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const noise = noisePeak * (state / 0x80000000 - 1);
    const value = samples[i] * gain + noise;
    if (Math.abs(value) > 1) clipped++;
    samples[i] = Math.max(-1, Math.min(1, value));
  }
  return clipped;
}

export async function runChannelTrials(
  signal: AbortSignal,
  onTrial: (trial: ChannelTrial) => void,
) {
  for (const message of messages) {
    for (const profile of profiles) {
      for (const { name, gainDb, snrDb } of conditions) {
        let clippedSamples = 0;
        let samples = 0;
        const { decoded, duration } = await loopback(message, profile, {
          signal,
          processSamples(pcm) {
            samples = pcm.length;
            clippedSamples = applyChannel(pcm, gainDb, snrDb);
          },
        });
        signal.throwIfAborted();
        const outcome =
          decoded.length === 1 && decoded[0] === message
            ? "exact match"
            : decoded.length === 0
              ? "no decode"
              : "unexpected decode";
        onTrial({
          profile,
          bytes: messageSize(message),
          condition: name,
          gainDb,
          snrDb,
          durationSeconds: duration,
          clippedSamples,
          samples,
          decodedFrames: decoded.length,
          outcome,
        });
      }
    }
  }
}

export function channelReport(trials: ChannelTrial[]) {
  return {
    version: 1,
    source: "software PCM loopback",
    sampleRateHz: MODEM_SAMPLE_RATE,
    noiseSeed: seed,
    plannedTrials: TRIAL_COUNT,
    trials,
  };
}
