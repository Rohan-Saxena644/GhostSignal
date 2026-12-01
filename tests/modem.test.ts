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
