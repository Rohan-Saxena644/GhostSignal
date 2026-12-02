import { expect, it } from "vitest";
import {
  channelReport,
  runChannelTrials,
  TRIAL_COUNT,
  type ChannelTrial,
} from "../src/lib/audio/channel-lab";

it("reports real modem matches and sample metrics for a complete software run", async () => {
  const trials: ChannelTrial[] = [];
  await runChannelTrials(new AbortController().signal, (trial) =>
    trials.push(trial),
  );
  expect(trials).toHaveLength(TRIAL_COUNT);
  expect(
    new Set(
      trials.map(
        ({ profile, bytes, condition }) => `${profile}/${bytes}/${condition}`,
      ),
    ).size,
  ).toBe(TRIAL_COUNT);
  for (const trial of trials) {
    expect(trial.durationSeconds).toBe(trial.samples / 48_000);
    if (trial.condition === "Clean PCM")
      expect(trial.outcome).toBe("exact match");
    if (trial.condition === "Overdrive with hard clipping")
      expect(trial.clippedSamples).toBeGreaterThan(0);
  }
  expect(channelReport(trials)).toMatchObject({
    source: "software PCM loopback",
    sampleRateHz: 48_000,
    plannedTrials: TRIAL_COUNT,
    trials,
  });
});

it("retains completed trials and stops before decoding the next case", async () => {
  const controller = new AbortController();
  const trials: ChannelTrial[] = [];
  await expect(
    runChannelTrials(controller.signal, (trial) => {
      trials.push(trial);
      controller.abort();
    }),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(trials).toHaveLength(1);
});
