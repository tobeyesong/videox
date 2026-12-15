import { HttpsError } from "firebase-functions/v2/https";
import type { Firestore } from "firebase-admin/firestore";
import type { Video } from "./index";

// This service is deployed independently. Keep the web gate in sync via tests.
export const allowedUploaderEmail = "toanlam01@gmail.com";

export function requireUploader(token?: { email?: unknown; email_verified?: unknown }) {
  if (!token) {
    throw new HttpsError("unauthenticated", "Sign in to upload a video.");
  }
  if (
    token.email_verified !== true ||
    typeof token.email !== "string" ||
    token.email.trim().toLowerCase() !== allowedUploaderEmail
  ) {
    throw new HttpsError("permission-denied", "Uploads require the verified uploader account.");
  }
}

const publicFields = [
  "id",
  "filename",
  "status",
  "title",
  "description",
  "createdAt",
  "uploaderDisplayName",
  "uploaderPhotoUrl",
  "thumbnailFilename",
] as const;
const recentVideosLimit = 20;

export function feedItem(video: Video, viewerUid?: string): Video {
  const visible: Video = {};
  for (const key of publicFields) {
    const value = video[key];
    if (key === "createdAt") {
      // Zero is the legacy fallback for undated uploads, never a displayed date.
      if (typeof value === "number" && Number.isFinite(value) && value > 0)
        visible.createdAt = value;
    } else if (typeof value === "string") {
      Object.assign(visible, { [key]: value });
    }
  }
  // The existing activity drawer reconciles its own jobs by uid.
  if (viewerUid && viewerUid === video.uid) visible.uid = viewerUid;
  return visible;
}

// Match the previous ordering for clips created before createdAt was recorded.
export function videoTime(video: Video) {
  if (typeof video.createdAt === "number" && Number.isFinite(video.createdAt)) {
    return video.createdAt;
  }
  for (const key of [video.id, video.filename]) {
    const match = typeof key === "string" && key.match(/(\d{6,13})(?=(?:\.[^.]+)?$)/);
    if (match) return Number(match[1]);
  }
  return 0;
}

export async function recentVideos(db: Firestore, viewerUid: string | undefined, indexed: boolean) {
  const query = db.collection("videos").select(...publicFields, "uid");
  // Firestore orderBy excludes documents without this field. Enable only
  // after the timestamp audit reports complete coverage for legacy uploads.
  const result = indexed
    ? await query.orderBy("createdAt", "desc").limit(recentVideosLimit).get()
    : await query.get();
  const records = result.docs.map((doc) => feedItem(doc.data(), viewerUid));
  if (indexed) return records;
  return records
    .sort((left, right) => videoTime(right) - videoTime(left))
    .slice(0, recentVideosLimit);
}
