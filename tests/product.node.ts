import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import {
  readMessage,
  writeMessage,
  type Message,
} from "../src/lib/product/messages.ts";
import { encodeWav, decodeWav } from "../src/lib/audio/wav.ts";
import { prepareTransfer } from "../src/lib/protocol/frames.ts";
import { Receiver } from "../src/lib/protocol/receiver.ts";

const inspection: Message = {
  type: "inspection",
  equipment: "PUMP-A",
  status: "Needs attention",
  observation: "Seal damp",
  followUp: "Check again next shift",
  timestamp: "2026-12-02T09:00",
};
const handover: Message = {
  type: "handover",
  task: "VALVE-2",
  status: "Blocked",
  outstanding: "",
  next: "Check gauge ✓",
};

test("structured records round trip and reserved-prefix text remains text", () => {
  for (const message of [
    inspection,
    handover,
    { type: "text", text: 'GSREC1:[1,"fake",0,"note","action"]' } as const,
  ]) {
    assert.deepEqual(readMessage(writeMessage(message)), message);
  }
  assert.equal(readMessage('GSREC1:[1,"PUMP",3,"note","action"]'), undefined);
  assert.equal(
    readMessage('GSREC1:[1,"PUMP",0,"note","action","invalid time"]'),
    undefined,
  );
  assert.equal(readMessage('GSREC1:[2,"","0","note","action"]'), undefined);
});

test("schema rejection prevents ACK and records expose measured receiver metadata", async () => {
  let now = 100;
  const receiver = new Receiver(
    () => now,
    (wire) => Boolean(readMessage(wire)),
  );
  const invalid = await prepareTransfer(
    'GSREC1:[1,"PUMP",9,"note","follow-up"]',
  );
  for (const frame of invalid.frames.slice(0, -1)) await receiver.accept(frame);
  assert.deepEqual(await receiver.accept(invalid.frames.at(-1)!), {
    kind: "invalid",
  });
  const wire = writeMessage(inspection);
  const valid = await prepareTransfer(wire);
  for (const frame of valid.frames.slice(0, -1)) await receiver.accept(frame);
  now += 2300;
  const event = await receiver.accept(valid.frames.at(-1)!);
  assert(event?.kind === "complete");
  assert.deepEqual(event.receipt, {
    bytes: new TextEncoder().encode(wire).length,
    fragments: valid.frames.length - 1,
    durationMs: 2300,
  });
  assert.deepEqual(readMessage(event.message!), inspection);
});

test("WAV codec preserves PCM within quantization and rejects malformed files", () => {
  const original = Float32Array.of(-1, -0.25123, 0, 0.329, 0.7, 1);
  const wav = encodeWav(original);
  const decoded = decodeWav(wav);
  assert.equal(decoded.length, original.length);
  assert(
    decoded.every(
      (value, index) => Math.abs(value - original[index]) <= 1 / 32768,
    ),
  );
  assert.throws(() => decodeWav(wav.slice(0, -2)), /WAV/);
  new DataView(wav).setUint32(24, 44100, true);
  assert.throws(() => decodeWav(wav), /WAV/);
});

type Event = {
  waitUntil(task: Promise<unknown>): void;
  respondWith(task: Promise<unknown>): void;
  request: Request;
  data: string;
  ports: { postMessage(result: { ready: boolean }): void }[];
};

test("offline worker precaches assets, serves its scoped shell and detects missing files in a mock host", async () => {
  const handlers = new Map<string, (event: Event) => void>();
  const stores = new Map<string, Map<string, Response>>([
    ["ghostsignal:https://local.test/app/:old", new Map()],
    ["ghostsignal:https://local.test/another/:old", new Map()],
  ]);
  let claimed = false;
  const scope = "https://local.test/app/";
  const assets = [
    "index.html",
    "assets/app.js",
    "assets/modem.js",
    "mic-capture.js",
  ];
  const source = readFileSync(
    new URL("../build/offline-worker.js", import.meta.url),
    "utf8",
  );
  runInNewContext(source, {
    URL,
    Request,
    PRECACHE: assets,
    REVISION: "fixture",
    self: {
      registration: { scope },
      clients: {
        claim: () => {
          claimed = true;
        },
      },
      addEventListener: (name: string, handler: (event: Event) => void) =>
        handlers.set(name, handler),
    },
    caches: {
      async open(name: string) {
        if (!stores.has(name)) stores.set(name, new Map());
        const store = stores.get(name)!;
        return {
          addAll: (requests: Request[]) =>
            requests.forEach((request) =>
              store.set(request.url, new Response(request.url)),
            ),
          match: (key: string) => store.get(key),
          keys: () => [...store.keys()].map((url) => new Request(url)),
        };
      },
      keys: () => [...stores.keys()],
      delete: (key: string) => stores.delete(key),
    },
    fetch: () => {
      throw new Error("Network disabled in fixture");
    },
  });
  function fire(name: string, fields: Partial<Event> = {}) {
    let result: Promise<unknown> | undefined;
    handlers.get(name)!({
      ...fields,
      waitUntil: (task: Promise<unknown>) => {
        result = task;
      },
      respondWith: (task: Promise<unknown>) => {
        result = task;
      },
    } as Event);
    return result;
  }
  await fire("install");
  await fire("activate");
  assert(claimed);
  assert(!stores.has(`ghostsignal:${scope}:old`));
  assert(stores.has("ghostsignal:https://local.test/another/:old"));
  const navigation = {
    method: "GET",
    url: scope + "?probe=1",
    mode: "navigate",
  } as Request;
  assert.equal(
    await ((await fire("fetch", { request: navigation })) as Response).text(),
    scope + "index.html",
  );
  assert.equal(
    await (
      (await fire("fetch", {
        request: new Request(scope + "assets/modem.js"),
      })) as Response
    ).text(),
    scope + "assets/modem.js",
  );
  assert.equal(
    fire("fetch", { request: new Request("https://elsewhere.test/") }),
    undefined,
  );
  let ready = false;
  const ports = [
    {
      postMessage: (result: { ready: boolean }) => {
        ready = result.ready;
      },
    },
  ];
  await fire("message", { data: "CHECK_OFFLINE", ports });
  assert(ready);
  stores.get(`ghostsignal:${scope}:fixture`)!.delete(scope + "mic-capture.js");
  await fire("message", { data: "CHECK_OFFLINE", ports });
  assert(!ready);
});
