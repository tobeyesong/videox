import { FieldPath, type Firestore } from "firebase-admin/firestore";
import { videoTime } from "./video-access";

// Dry run by default. Pages and writes are deliberately sequential and small.
// The snapshot precondition prevents overwriting a newer concurrent update.
export async function auditVideoTimes(db: Firestore, apply = false) {
  const summary = { scanned: 0, missing: 0, invalid: 0, written: 0 };
  const videos = db
    .collection("videos")
    .orderBy(FieldPath.documentId())
    .select("id", "filename", "createdAt")
    .limit(100);
  let page = await videos.get();
  while (page.size) {
    for (const doc of page.docs) {
      summary.scanned++;
      const row = doc.data();
      if ("createdAt" in row) {
        if (!Number.isFinite(row.createdAt)) summary.invalid++;
        continue;
      }
      summary.missing++;
      if (!apply) continue;
      await doc.ref.update({ createdAt: videoTime(row) }, { lastUpdateTime: doc.updateTime });
      summary.written++;
    }
    if (page.size < 100) break;
    page = await videos.startAfter(page.docs[page.size - 1]).get();
  }
  return summary;
}

if (require.main === module) {
  const { initializeApp } = require("firebase-admin/app");
  const { getFirestore } = require("firebase-admin/firestore");
  const { readFileSync } = require("node:fs");
  const { resolve } = require("node:path");
  const projectId = JSON.parse(readFileSync(resolve(__dirname, "../../.firebaserc"), "utf8"))
    .projects.default;
  const apply = process.argv.includes("--apply");
  if (apply && !process.argv.includes("--project=" + projectId)) {
    throw new Error(
      "To write, explicitly confirm the default project from .firebaserc with --project=<id>.",
    );
  }
  const db = getFirestore(initializeApp({ projectId }));
  auditVideoTimes(db, apply)
    .then((summary) => {
      console.log({ projectId, ...summary });
      if (summary.invalid || (!apply && summary.missing)) process.exitCode = 1;
    })
    .catch((error) => {
      console.error("Timestamp audit stopped. Rerun the dry run before continuing.", error);
      process.exitCode = 1;
    })
    .finally(() => db.terminate());
}
