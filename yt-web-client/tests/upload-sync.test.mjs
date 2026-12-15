import test from "node:test";
import assert from "node:assert/strict";
import { syncQueue, keepLocalTransfer, persistActivity } from "../lib/upload-sync.ts";
import { getVideoState, isPlayableVideo } from "../lib/video-presentation.ts";

function fakePage() {
  const page = new EventTarget();
  page.hidden = false;
  page.show = (visible) => {
    page.hidden = !visible;
    page.dispatchEvent(new Event("visibilitychange"));
  };
  return page;
}

test("the signer's queued record cannot turn a failed or in-flight PUT into a successful upload", () => {
  assert(keepLocalTransfer("uploading", "queued"));
  assert(keepLocalTransfer("failed", "queued"));
  assert(!keepLocalTransfer("failed", "processing"));
  assert(!keepLocalTransfer("failed", "ready"));
});

test("a ready label always requires a usable filename", () => {
  for (const filename of [undefined, "", " "]) {
    assert.equal(getVideoState({ status: "processed", filename }), "failed");
    assert.equal(isPlayableVideo({ filename }), false);
  }
  assert(isPlayableVideo({ filename: "legacy.mp4" }));
  assert(!isPlayableVideo({ status: "failed", filename: "old.mp4" }));
});

test("unavailable browser storage cannot abort a transfer or queue dismissal", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      get localStorage() {
        throw new Error("Access blocked");
      },
    },
  });
  try {
    assert.doesNotThrow(() => persistActivity("queue", ["file.mp4"]));
    assert.doesNotThrow(() => persistActivity("queue", []));
  } finally {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else delete globalThis.window;
  }
});

test("idle queue performs an initial read but never polls on a timer", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const page = fakePage();
  let count = 0;
  const stop = syncQueue(
    async () => [],
    () => count++,
    false,
    page,
  );
  await Promise.resolve();
  t.mock.timers.tick(60000);
  await Promise.resolve();
  assert.equal(count, 1);
  stop();
  page.show(true);
  await Promise.resolve();
  assert.equal(count, 1);
});

test("an active queue backs off on failure, resets on recovery and stops while hidden", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const page = fakePage();
  let reads = 0;
  let applied = 0;
  const stop = syncQueue(
    async () => {
      if (++reads === 1) throw new Error("offline");
      return [];
    },
    () => applied++,
    true,
    page,
  );
  await Promise.resolve();
  t.mock.timers.tick(9999);
  assert.equal(reads, 1);
  t.mock.timers.tick(1);
  await Promise.resolve();
  assert.equal(applied, 1);
  t.mock.timers.tick(5000);
  await Promise.resolve();
  assert.equal(applied, 2);
  page.show(false);
  t.mock.timers.tick(60000);
  assert.equal(reads, 3);
  page.show(true);
  await Promise.resolve();
  assert.equal(applied, 3);
  stop();
});

test("a slow request cannot overlap or update state after unmount", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const page = fakePage();
  let reads = 0;
  let applied = 0;
  const pending = Promise.withResolvers();
  const stop = syncQueue(
    () => {
      reads++;
      return pending.promise;
    },
    () => applied++,
    true,
    page,
  );
  page.show(false);
  page.show(true);
  t.mock.timers.tick(30000);
  assert.equal(reads, 1);
  stop();
  pending.resolve([]);
  await Promise.resolve();
  assert.equal(applied, 0);
});
