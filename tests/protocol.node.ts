import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeFrame, fragmentCount, MAX_PAYLOAD_BYTES, parseFrame, prepareTransfer } from "../src/lib/protocol/frames.ts";
import { ACTIVE_LIMIT, COMPLETE_LIMIT, Receiver, TRANSFER_TTL_MS } from "../src/lib/protocol/receiver.ts";
import { MAX_ATTEMPTS, receiveTransfers, sendTransfer, type Link, type SenderState } from "../src/lib/protocol/session.ts";

test("every permitted byte length round trips through reordered, duplicated wire frames", async () => {
  for (let length = 1; length <= MAX_PAYLOAD_BYTES; length++) {
    const message = "t".repeat(length);
    const transfer = await prepareTransfer(message);
    const end = transfer.frames.at(-1)!;
    const receiver = new Receiver();
    assert.equal(transfer.frames.length, fragmentCount(length) + 1);
    assert.equal(await receiver.accept(end), undefined);
    for (const wire of transfer.frames.slice(0, -1).reverse()) {
      assert(wire.length <= 96);
      assert.equal(encodeFrame(parseFrame(wire)!), wire);
      assert.equal((await receiver.accept(wire))?.kind, "progress");
      assert.equal(await receiver.accept(wire), undefined);
    }
    const result = await receiver.accept(end);
    assert(result?.kind === "complete");
    assert.equal(result.message, message);
    assert.deepEqual(parseFrame(result.ack), { kind: "ack", id: transfer.id, digest: transfer.digest });
    const replay = await receiver.accept(end);
    assert(replay?.kind === "complete");
    assert.equal(replay.message, undefined);
  }
});

test("receiver bounds incomplete transfers, expires stale slots and evicts completed IDs", async () => {
  let now = 0;
  const receiver = new Receiver(() => now);
  const pending = await Promise.all(Array.from({ length: ACTIVE_LIMIT + 1 }, () => prepareTransfer("pending")));
  for (const transfer of pending.slice(0, -1)) assert(await receiver.accept(transfer.frames[0]));
  assert.equal(await receiver.accept(pending.at(-1)!.frames[0]), undefined);
  now += TRANSFER_TTL_MS;
  assert.equal(await receiver.accept(pending[0].frames.at(-1)!), undefined);

  const completed = await Promise.all(Array.from({ length: COMPLETE_LIMIT + 1 }, () => prepareTransfer("complete")));
  for (const transfer of completed) {
    await receiver.accept(transfer.frames[0]);
    assert.equal((await receiver.accept(transfer.frames[1]))?.kind, "complete");
  }
  assert.equal(await receiver.accept(completed[0].frames[1]), undefined);
  const last = completed.at(-1)!;
  assert.equal((await receiver.accept(last.frames[1]))?.kind, "complete");
});

function wirePair() {
  let left: ((frame: string) => void) | undefined;
  let right: ((frame: string) => void) | undefined;
  return {
    sender: {
      async play(frames) { for (const frame of frames) right?.(frame); },
      subscribe(handler) { left = handler; return () => { left = undefined; }; },
    } satisfies Link,
    receiver: {
      async play(frames) { for (const frame of frames) left?.(frame); },
      subscribe(handler) { right = handler; return () => { right = undefined; }; },
    } satisfies Link,
  };
}

test("matching simulated-channel ACK completes a transfer and cancellation stops reception", async () => {
  const transfer = await prepareTransfer("Check the valve. ".repeat(5));
  const links = wirePair();
  const controller = new AbortController();
  const states: SenderState[] = [];
  const events: string[] = [];
  const running = receiveTransfers(new Receiver(), links.receiver, controller.signal, (event) => {
    if (event.kind === "complete" && event.message) events.push(event.message);
  }, (playing) => events.push(playing ? "ack-started" : "ack-finished"));
  try {
    await sendTransfer(transfer, links.sender, controller.signal, (state) => states.push(state), 2_500);
    assert.equal(states.at(-1)?.kind, "delivered");
    assert.deepEqual(events, ["Check the valve. ".repeat(5), "ack-started", "ack-finished"]);
  } finally {
    controller.abort();
    await assert.rejects(running, { name: "AbortError" });
  }
});

test("foreign ACKs do not deliver, retries are bounded, and cancellation releases waiters", async () => {
  const transfer = await prepareTransfer("Pump A ready");
  const other = await prepareTransfer("Pump A ready");
  const foreign = encodeFrame({ kind: "ack", id: other.id, digest: other.digest });
  const wrongDigest = encodeFrame({ kind: "ack", id: transfer.id, digest: "00".repeat(16) });
  let plays = 0;
  let subscriptions = 0;
  const link: Link = {
    async play() { plays++; },
    subscribe(handler) {
      subscriptions++;
      const timer = setTimeout(() => { handler(foreign); handler(wrongDigest); }, 0);
      return () => { clearTimeout(timer); subscriptions--; };
    },
  };
  const states: SenderState[] = [];
  await sendTransfer(transfer, link, new AbortController().signal, (state) => states.push(state), 15);
  assert.equal(plays, MAX_ATTEMPTS);
  assert.equal(subscriptions, 0);
  assert.deepEqual(states.map(({ kind }) => kind), [
    "transmitting", "waiting", "retrying", "transmitting", "waiting",
    "retrying", "transmitting", "waiting", "failed",
  ]);

  const controller = new AbortController();
  const cancelled: SenderState[] = [];
  const promise = sendTransfer(transfer, link, controller.signal, (state) => cancelled.push(state));
  await Promise.resolve();
  controller.abort();
  await assert.rejects(promise, { name: "AbortError" });
  assert.equal(subscriptions, 0);
  assert.equal(cancelled.at(-1)?.kind, "cancelled");
});

test("a lost ACK is recovered by retry without redisplaying the message", async () => {
  const transfer = await prepareTransfer("é".repeat(40));
  const links = wirePair();
  const controller = new AbortController();
  let acks = 0;
  const lossy: Link = {
    ...links.receiver,
    async play(frames, signal) {
      if (++acks > 1) await links.receiver.play(frames, signal);
    },
  };
  const states: SenderState[] = [];
  const messages: string[] = [];
  const running = receiveTransfers(new Receiver(), lossy, controller.signal, (event) => {
    if (event.kind === "complete" && event.message) messages.push(event.message);
  }, () => {});
  try {
    await sendTransfer(transfer, links.sender, controller.signal, (state) => states.push(state), 950);
    assert.equal(acks, 2);
    assert.equal(states.filter((state) => state.kind === "retrying").length, 1);
    assert.equal(states.at(-1)?.kind, "delivered");
    assert.deepEqual(messages, ["é".repeat(40)]);
  } finally {
    controller.abort();
    await assert.rejects(running, { name: "AbortError" });
  }
});

test("corrupt data never verifies and a clean retry can reconstruct it", async () => {
  const transfer = await prepareTransfer("Valve ✓ · 2°C");
  const [data, end] = transfer.frames;
  const frame = parseFrame(data);
  assert(frame?.kind === "data");
  frame.bytes[frame.bytes.length - 1] ^= 1;
  const receiver = new Receiver();
  await receiver.accept(encodeFrame(frame));
  assert.deepEqual(await receiver.accept(end), { kind: "invalid" });
  await receiver.accept(data);
  const clean = await receiver.accept(end);
  assert(clean?.kind === "complete");
  assert.equal(clean.message, "Valve ✓ · 2°C");
  assert.equal(parseFrame(data.replace("GS1.", "GS2.")), undefined);
  assert.equal(parseFrame(data + "="), undefined);
});

test("stopping reception discards an incomplete or concurrently verifying assembly", async () => {
  const transfer = await prepareTransfer("Valve ready");
  const [data, end] = transfer.frames;
  const receiver = new Receiver();
  await receiver.accept(data);
  receiver.discardIncomplete();
  assert.equal(await receiver.accept(end), undefined);

  await receiver.accept(data);
  const pending = receiver.accept(end);
  receiver.discardIncomplete();
  assert.equal(await pending, undefined);
  assert.equal(await receiver.accept(end), undefined);
});
