import { describe, expect, it } from "vitest";
import { loadModem, loopback, MAX_MESSAGE_BYTES, Modem } from "../src/lib/modem/modem";

describe("ggwave WebAssembly software loopback (no audio hardware)", () => {
  it.each([
    ["Pump A ready", "fast"],
    ["Valve ✓ · 2°C", "normal"],
    ["x".repeat(MAX_MESSAGE_BYTES), "fast"],
  ] as const)("decodes its actual PCM for %s (%s)", async (message, profile) => {
    const result = await loopback(message, profile);
    expect(result.duration).toBeGreaterThan(0);
    expect(result.decoded).toEqual([message]);
  });

  it("ignores silence and rejects oversized UTF-8 before encoding", async () => {
    const modem = new Modem(await loadModem());
    try {
      expect(modem.decode(new Float32Array(1024))).toBeUndefined();
      expect(() => modem.encode("é".repeat(49), "fast")).toThrow(/UTF-8/);
    } finally {
      modem.close();
    }
  });
});

it.each([
  "GS1.AY2yLqoTqXE7AAUA4JFuCFpsoietGENm6h15Cvx4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4",
  "GS1.d1wVG0FEUkRVfzfrQXup3rTj2vbltvtTGcOmP8o0p_JJ0C-O8w2M-kch8YlxrPF_JKyn6dPOw2abVeq9dRwdcIOHJbGP",
  "GS1.jzZn7UOgP2I2Lpc-zEbaYAOIiRzmQqcjkzFOI9buhxWCqrCR_h4RmrvUY6eOLWv9D8f9jIsj7N8iu83VHt6XP6P_dYk4",
])("distinguishes GSTP data tones from the end marker in %s", async (frame) => {
  for (const profile of ["fast", "normal"] as const) {
    expect((await loopback(frame, profile)).decoded).toEqual([frame]);
  }
});

it("carries full-size GSTP frames in the actual fast modem", async () => {
  const { prepareTransfer, MAX_PAYLOAD_BYTES } = await import("../src/lib/protocol/frames");
  const { Receiver } = await import("../src/lib/protocol/receiver");
  const message = "x".repeat(MAX_PAYLOAD_BYTES);
  const transfer = await prepareTransfer(message);
  const receiver = new Receiver();
  for (const [index, frame] of transfer.frames.entries()) {
    const result = await loopback(frame, "fast");
    expect(result.decoded).toEqual([frame]);
    const event = await receiver.accept(result.decoded[0]);
    if (index === transfer.frames.length - 1) expect(event).toMatchObject({ kind: "complete", message });
  }
}, 15_000);

it("reconstructs a GSTP handover from actual WAV modem audio", async () => {
  const { makeCapsule, readCapsule } = await import("../src/lib/product/capsules");
  const { writeMessage, readMessage } = await import("../src/lib/product/messages");
  const message = { type: "handover", task: "PUMP-A", status: "Blocked", outstanding: "Seal is damp.", next: "Inspect at next shift." } as const;
  const wire = writeMessage(message);
  const signal = new AbortController().signal;
  const capsule = await makeCapsule(wire, "fast", signal);
  const received = await readCapsule(capsule.wav, signal);
  expect(received.id).toBe(capsule.id);
  expect(received.message).toEqual(readMessage(wire));
}, 15_000);
