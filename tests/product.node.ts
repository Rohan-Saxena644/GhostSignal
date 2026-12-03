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

type WorkerEvent = {
  waitUntil(task: Promise<unknown>): void;
  respondWith(task: Promise<unknown>): void;
  request: Request;
  data: string;
  ports: { postMessage(result: { ready: boolean }): void }[];
};

type CacheStore = Map<string, Response>;
type Port = { postMessage(result: { ready: boolean }): void };

const scope = "https://local.test/app/";
const assets = [
  "index.html",
  "assets/app.js",
  "assets/modem.js",
  "mic-capture.js",
];
const workerSource = readFileSync(
  new URL("../build/offline-worker.js", import.meta.url),
  "utf8",
);

type WorkerFixture = {
  fire(
    name: string,
    fields?: Partial<WorkerEvent>,
  ): Promise<unknown> | undefined;
  claimed: () => boolean;
};

function runWorker(options: {
  stores: Map<string, CacheStore>;
  revision: string;
  missing?: Set<string>;
}): WorkerFixture {
  const { stores, revision } = options;
  const missing = options.missing ?? new Set<string>();
  const handlers = new Map<string, (event: WorkerEvent) => void>();
  let claimed = false;
  runInNewContext(workerSource, {
    URL,
    Request,
    PRECACHE: assets,
    REVISION: revision,
    self: {
      registration: { scope },
      clients: {
        claim: () => {
          claimed = true;
        },
      },
      addEventListener: (name: string, handler: (event: WorkerEvent) => void) =>
        handlers.set(name, handler),
    },
    caches: {
      async open(name: string) {
        if (!stores.has(name)) stores.set(name, new Map());
        const store = stores.get(name)!;
        return {
          // Atomic like the real Cache.addAll(): a fetch failure for any
          // required asset rejects before any entry is written.
          async addAll(requests: Request[]) {
            for (const request of requests) {
              if (missing.has(request.url))
                throw new Error(`fetch failed for ${request.url}`);
            }
            for (const request of requests)
              store.set(request.url, new Response(request.url));
          },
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
  return {
    claimed: () => claimed,
    fire(name: string, fields: Partial<WorkerEvent> = {}) {
      let result: Promise<unknown> | undefined;
      handlers.get(name)!({
        ...fields,
        waitUntil: (task: Promise<unknown>) => {
          result = task;
        },
        respondWith: (task: Promise<unknown>) => {
          result = task;
        },
      } as WorkerEvent);
      return result;
    },
  };
}

function checkOfflinePorts(store: { ready: boolean }): Port[] {
  return [
    {
      postMessage: (result: { ready: boolean }) => {
        store.ready = result.ready;
      },
    },
  ];
}

test("offline worker precaches assets, serves its scoped shell and detects missing files in a mock host", async () => {
  const stores = new Map<string, CacheStore>([
    ["ghostsignal:https://local.test/app/:old", new Map()],
    ["ghostsignal:https://local.test/another/:old", new Map()],
  ]);
  const worker = runWorker({ stores, revision: "fixture" });
  await worker.fire("install");
  await worker.fire("activate");
  assert(worker.claimed());
  assert(!stores.has(`ghostsignal:${scope}:old`));
  assert(stores.has("ghostsignal:https://local.test/another/:old"));
  const navigation = {
    method: "GET",
    url: scope + "?probe=1",
    mode: "navigate",
  } as Request;
  assert.equal(
    await (
      (await worker.fire("fetch", { request: navigation })) as Response
    ).text(),
    scope + "index.html",
  );
  assert.equal(
    await (
      (await worker.fire("fetch", {
        request: new Request(scope + "assets/modem.js"),
      })) as Response
    ).text(),
    scope + "assets/modem.js",
  );
  assert.equal(
    worker.fire("fetch", { request: new Request("https://elsewhere.test/") }),
    undefined,
  );
  const status = { ready: false };
  await worker.fire("message", {
    data: "CHECK_OFFLINE",
    ports: checkOfflinePorts(status),
  });
  assert(status.ready);
  stores.get(`ghostsignal:${scope}:fixture`)!.delete(scope + "mic-capture.js");
  await worker.fire("message", {
    data: "CHECK_OFFLINE",
    ports: checkOfflinePorts(status),
  });
  assert(!status.ready);
});

test("failed update precache rejects install and the installed worker keeps a usable shell", async () => {
  const stores = new Map<string, CacheStore>();

  // The installed worker cached every asset while the network was healthy.
  const installed = runWorker({ stores, revision: "old" });
  await installed.fire("install");
  await installed.fire("activate");
  assert(installed.claimed());
  assert.equal(stores.get(`ghostsignal:${scope}:old`)!.size, assets.length);
  const installedStatus = { ready: false };
  await installed.fire("message", {
    data: "CHECK_OFFLINE",
    ports: checkOfflinePorts(installedStatus),
  });
  assert(installedStatus.ready);

  // A newer worker starts updating, but one required asset cannot be
  // fetched, so its Cache.addAll() rejects.
  const failingUrl = scope + "assets/app.js";
  const update = runWorker({
    stores,
    revision: "new",
    missing: new Set([failingUrl]),
  });
  await assert.rejects(update.fire("install")!, {
    message: `fetch failed for ${failingUrl}`,
  });
  assert.equal(stores.get(`ghostsignal:${scope}:new`)!.size, 0);

  // The failed update never reports itself ready.
  const updateStatus = { ready: true };
  await update.fire("message", {
    data: "CHECK_OFFLINE",
    ports: checkOfflinePorts(updateStatus),
  });
  assert(!updateStatus.ready);

  // Because install rejected, the browser never reaches activate, so the
  // installed worker's cache is neither retired nor replaced, and the old
  // shell still answers navigation and CHECK_OFFLINE.
  assert.equal(stores.get(`ghostsignal:${scope}:old`)!.size, assets.length);
  assert.equal(
    await (
      (await installed.fire("fetch", {
        request: {
          method: "GET",
          url: scope + "?reload=1",
          mode: "navigate",
        } as Request,
      })) as Response
    ).text(),
    scope + "index.html",
  );
  installedStatus.ready = false;
  await installed.fire("message", {
    data: "CHECK_OFFLINE",
    ports: checkOfflinePorts(installedStatus),
  });
  assert(installedStatus.ready);
});
