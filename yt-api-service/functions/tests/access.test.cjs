const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const {
  allowedUploaderEmail,
  requireUploader,
  feedItem,
  videoTime,
} = require("../lib/video-access");

test("the signer requires the same verified uploader as the web client", () => {
  const gate = readFileSync(
    resolve(__dirname, "../../../yt-web-client/lib/upload-access.ts"),
    "utf8",
  );
  assert.equal(gate.match(/allowedUploaderEmail = "([^"]+)"/)[1], allowedUploaderEmail);
  assert.throws(() => requireUploader(), { code: "unauthenticated" });
  for (const token of [
    {},
    { email: allowedUploaderEmail },
    { email: allowedUploaderEmail, email_verified: "true" },
    { email: "viewer@example.org", email_verified: true },
  ]) {
    assert.throws(() => requireUploader(token), { code: "permission-denied" });
  }
  assert.doesNotThrow(() =>
    requireUploader({
      email: " " + allowedUploaderEmail.toUpperCase(),
      email_verified: true,
    }),
  );
});

test("feed exposes only presentation fields and returns uid solely for the owner's queue", () => {
  const visible = { filename: "preview.mp4", title: "Preview", id: "clip", status: "processed" };
  const row = {
    ...visible,
    uid: "owner",
    uploaderEmail: "private@example.org",
    lastProcessingError: "internal",
    futureField: "internal",
  };
  assert.deepEqual(feedItem(row), visible);
  assert.deepEqual(feedItem(row, "viewer"), visible);
  assert.deepEqual(feedItem(row, "owner"), { ...visible, uid: "owner" });
  assert.deepEqual(feedItem({ title: {}, createdAt: NaN }), {});
  assert.deepEqual(feedItem({ createdAt: 0 }), {});
});

test("legacy timestamps use createdAt, then id, filename and a stable fallback", () => {
  assert.equal(videoTime({ createdAt: 15, id: "legacy-123456" }), 15);
  assert.equal(videoTime({ id: "legacy-123456", filename: "older-999999.mp4" }), 123456);
  assert.equal(videoTime({ filename: "processed-item-1700000000000.mp4" }), 1700000000000);
  assert.equal(videoTime({ filename: "undated.mp4" }), 0);
});
