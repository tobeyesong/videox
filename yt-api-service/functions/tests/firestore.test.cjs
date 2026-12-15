const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { Firestore } = require("firebase-admin/firestore");
const { recentVideos } = require("../lib/video-access");
const { auditVideoTimes } = require("../lib/video-timestamps");

const address = process.env.FIRESTORE_EMULATOR_HOST ?? "";
if (!/^127\.0\.0\.1:\d+$/.test(address)) {
  throw new Error(
    "Start a fresh local Firestore emulator and set FIRESTORE_EMULATOR_HOST=127.0.0.1:<port>.",
  );
}
const projectId = JSON.parse(readFileSync(resolve(__dirname, "../../.firebaserc"), "utf8")).projects
  .default;

test("local Firestore enforces the client boundary and preserves legacy feed coverage", async (t) => {
  const env = await initializeTestEnvironment({
    projectId,
    firestore: {
      host: "127.0.0.1",
      port: Number(address.split(":")[1]),
      rules: readFileSync(resolve(__dirname, "../../firestore.rules"), "utf8"),
    },
  });
  const db = new Firestore({ projectId, host: address, ssl: false });
  t.after(async () => {
    await env.cleanup();
    await db.terminate();
  });

  const videos = db.collection("videos");
  assert.ok((await videos.limit(1).get()).empty, "Use a fresh, empty emulator");
  const batch = db.batch();
  for (let i = 1; i <= 101; i++) {
    batch.set(videos.doc("clip-" + i), {
      id: "clip-" + i,
      uid: "owner",
      status: "processed",
      filename: i + ".mp4",
      createdAt: i,
      uploaderEmail: "private@example.org",
      lastProcessingError: "internal",
    });
  }
  batch.set(videos.doc("legacy"), {
    id: "old-123456",
    filename: "legacy.mp4",
    title: "Old clip",
    status: "processed",
  });
  await batch.commit();

  const owner = env.authenticatedContext("owner").firestore();
  const viewer = env.authenticatedContext("viewer").firestore();
  const guest = env.unauthenticatedContext().firestore();
  const profile = db.doc("users/owner");
  assert.ok(!(await profile.get()).exists, "Use a fresh, empty emulator");
  await profile.create({ displayName: "Creator" });
  await assertSucceeds(owner.doc("users/owner").get());
  await assertFails(viewer.doc("users/owner").get());
  await assertFails(guest.doc("users/owner").get());
  await assertFails(owner.collection("users").get());
  await assertFails(owner.doc("users/owner").update({ displayName: "Changed" }));
  for (const client of [guest, owner, viewer]) {
    await assertFails(client.doc("videos/legacy").get());
    await assertFails(client.collection("videos").get());
    await assertFails(client.doc("videos/legacy").update({ status: "failed" }));
  }

  // Exercise the actual callable wrappers. An invalid extension prevents any
  // storage operation, even if an authorization check regresses.
  process.env.GCLOUD_PROJECT = projectId;
  const { generateUploadUrl, getVideos } = require("../lib/index");
  const { allowedUploaderEmail } = require("../lib/video-access");
  const { deleteApp, getApp } = require("firebase-admin/app");
  t.after(() => deleteApp(getApp()));
  const denied = {
    auth: { uid: "viewer", token: { email: "viewer@example.org", email_verified: true } },
    data: {},
  };
  await assert.rejects(generateUploadUrl.run(denied), { code: "permission-denied" });
  const eligible = {
    auth: { uid: "owner", token: { email: allowedUploaderEmail, email_verified: true } },
    data: {},
  };
  await assert.rejects(generateUploadUrl.run(eligible), { code: "invalid-argument" });
  process.env.VIDEO_FEED_INDEXED = "false";
  const before = await getVideos.run({ data: {} });
  assert.equal(before.length, 20);
  assert.equal(before[0].filename, "legacy.mp4");
  assert.equal((await auditVideoTimes(db)).missing, 1);
  assert.equal((await videos.doc("legacy").get()).get("createdAt"), undefined);
  assert.deepEqual(await auditVideoTimes(db, true), {
    scanned: 102,
    missing: 1,
    invalid: 0,
    written: 1,
  });
  assert.equal((await auditVideoTimes(db, true)).written, 0);
  process.env.VIDEO_FEED_INDEXED = "true";
  const indexed = await getVideos.run({ data: {} });
  assert.deepEqual(
    indexed.map((row) => row.filename),
    before.map((row) => row.filename),
  );
  assert.equal(indexed[0].title, "Old clip");
  assert.equal(indexed[0].createdAt, 123456);
  assert.equal(indexed[1].createdAt, 101);
  assert.equal(indexed[1].uid, undefined);
  assert.equal(indexed[1].uploaderEmail, undefined);
  assert.equal(indexed[1].lastProcessingError, undefined);
  assert.equal((await recentVideos(db, "owner", true))[1].uid, "owner");
  await videos.doc("bad").create({ createdAt: "not numeric" });
  assert.equal((await auditVideoTimes(db, true)).invalid, 1);
  assert.equal((await videos.doc("bad").get()).get("createdAt"), "not numeric");
});
