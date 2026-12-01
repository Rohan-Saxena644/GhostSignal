import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  DIGEST_BYTES, encodeFrame, FRAGMENT_BYTES, MAX_FRAME_BYTES, MAX_PAYLOAD_BYTES, parseFrame, prepareTransfer,
} from "../src/lib/protocol/frames";
import { Receiver } from "../src/lib/protocol/receiver";

const messages = fc.array(fc.constantFrom("a", "Z", " ", "é", "✓", "🛠"), { maxLength: 55 })
  .map((units) => units.join("") + "x");

describe("GSTP properties", () => {
  it("every generated frame is canonical and fits the modem budget", async () => {
    await fc.assert(fc.asyncProperty(messages, async (message) => {
      const transfer = await prepareTransfer(message);
      for (const wire of transfer.frames) {
        const frame = parseFrame(wire);
        expect(frame).toBeDefined();
        expect(wire.length).toBeLessThanOrEqual(MAX_FRAME_BYTES);
        expect(encodeFrame(frame!)).toBe(wire);
      }
    }), { seed: 20261201 });
  });

  it("reassembles arbitrary fragment order and suppresses repeated fragments and transfers", async () => {
    await fc.assert(fc.asyncProperty(messages, fc.array(fc.integer(), { minLength: 5, maxLength: 5 }),
      async (message, ranks) => {
        const { frames } = await prepareTransfer(message);
        const data = frames.slice(0, -1);
        const end = frames.at(-1)!;
        const ordered = data.map((wire, index) => ({ wire, rank: ranks[index] }))
          .sort((a, b) => a.rank - b.rank);
        const receiver = new Receiver();
        for (const [index, { wire }] of ordered.entries()) {
          expect(await receiver.accept(wire)).toEqual({ kind: "progress", received: index + 1, total: data.length });
          expect(await receiver.accept(wire)).toBeUndefined();
        }
        expect(await receiver.accept(end)).toMatchObject({ kind: "complete", message });
        const replay = await receiver.accept(end);
        expect(replay).toMatchObject({ kind: "complete" });
        expect(replay).not.toHaveProperty("message");
      },
    ), { seed: 20261202 });
  });

  it("rejects arbitrary single-bit corruption in a payload and can recover on retry", async () => {
    await fc.assert(fc.asyncProperty(messages, fc.nat(), fc.integer({ min: 0, max: 7 }),
      async (message, bitIndex, bit) => {
        const { frames } = await prepareTransfer(message);
        const corrupted = [...frames];
        const offset = (bitIndex % new TextEncoder().encode(message).length) + DIGEST_BYTES;
        const index = Math.floor(offset / FRAGMENT_BYTES);
        const packet = parseFrame(corrupted[index]);
        if (packet?.kind !== "data") throw new Error("Expected a data fragment.");
        packet.bytes[offset % FRAGMENT_BYTES] ^= 1 << bit;
        corrupted[index] = encodeFrame(packet);

        const receiver = new Receiver();
        for (const wire of corrupted.slice(0, -1)) await receiver.accept(wire);
        expect(await receiver.accept(corrupted.at(-1)!)).toEqual({ kind: "invalid" });
        for (const wire of frames.slice(0, -1)) await receiver.accept(wire);
        expect(await receiver.accept(frames.at(-1)!)).toMatchObject({ kind: "complete", message });
      },
    ), { seed: 20261203 });
  });

  it("handles arbitrary wire input and refuses oversized messages", async () => {
    fc.assert(fc.property(fc.string({ maxLength: 160 }), (wire) => {
      const frame = parseFrame(wire);
      if (frame) expect(encodeFrame(frame)).toBe(wire);
    }), { seed: 20261204 });
    await expect(prepareTransfer("x".repeat(MAX_PAYLOAD_BYTES + 1))).rejects.toThrow();
  });
});
