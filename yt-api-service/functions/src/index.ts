import { Storage } from "@google-cloud/storage";
import * as logger from "firebase-functions/logger";
import * as functions from "firebase-functions/v1";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

initializeApp();
const firestore = getFirestore();
const storage = new Storage();

function getPositiveNumberEnv(name: string, fallbackValue: number) {
  const rawValue = process.env[name];

  if (!rawValue) {
    return fallbackValue;
  }

  const parsedValue = Number(rawValue);

  if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
    throw new Error(`${name} must be a positive number. Received "${rawValue}".`);
  }

  return parsedValue;
}

const rawVideoBucketName = process.env.RAW_VIDEO_BUCKET || "tpl-raw-videos";
const signedUploadUrlTtlMs = getPositiveNumberEnv("UPLOAD_URL_TTL_MS", 60 * 1000);
const videoCollectionId = "videos";
const recentVideosLimit = 20;
const fileExtensionPattern = /^[a-z0-9]+$/i;
const maxTitleLength = 120;
const maxDescriptionLength = 5000;

type VideoStatus = "queued" | "processing" | "processed" | "failed";

export interface Video {
  id?: string;
  uid?: string;
  filename?: string;
  status?: VideoStatus;
  title?: string;
  description?: string;
  createdAt?: number;
  uploaderDisplayName?: string | null;
  uploaderEmail?: string | null;
  uploaderPhotoUrl?: string | null;
  thumbnailFilename?: string;
}

function normalizeOptionalText(
  value: unknown,
  fieldName: string,
  maxLength: number,
) {
  if (typeof value === "undefined" || value === null) {
    return undefined;
  }

  if (typeof value !== "string") {
    throw new HttpsError("invalid-argument", `${fieldName} must be a string.`);
  }

  const normalizedValue = value.trim();

  if (!normalizedValue) {
    return undefined;
  }

  if (normalizedValue.length > maxLength) {
    throw new HttpsError(
      "invalid-argument",
      `${fieldName} must be ${maxLength} characters or fewer.`,
    );
  }

  return normalizedValue;
}

function getAuthSnapshot(token: Record<string, unknown>) {
  const uploaderDisplayName =
    (typeof token.name === "string" && token.name.trim()) ||
    (typeof token.displayName === "string" && token.displayName.trim()) ||
    null;
  const uploaderEmail =
    typeof token.email === "string" && token.email.trim() ? token.email.trim() : null;
  const uploaderPhotoUrl =
    (typeof token.picture === "string" && token.picture.trim()) ||
    (typeof token.photoUrl === "string" && token.photoUrl.trim()) ||
    null;

  return {
    uploaderDisplayName,
    uploaderEmail,
    uploaderPhotoUrl,
  };
}

function getVideoRecencyTimestamp(video: Video) {
  if (typeof video.createdAt === "number" && Number.isFinite(video.createdAt)) {
    return video.createdAt;
  }

  const timestampPattern = /(\d{6,13})(?=(?:\.[^.]+)?$)/;

  for (const value of [video.id, video.filename]) {
    if (typeof value !== "string") {
      continue;
    }

    const match = value.match(timestampPattern);

    if (!match) {
      continue;
    }

    const parsedTimestamp = Number(match[1]);

    if (Number.isFinite(parsedTimestamp)) {
      return parsedTimestamp;
    }
  }

  return 0;
}

/**
 * Firebase Auth user lifecycle events are still supported through v1 auth triggers.
 * Keep this as v1 until Firebase provides a v2 onCreate/onDelete equivalent.
 */
export const createUser = functions
  .region("us-west1")
  .auth.user()
  .onCreate(async (user) => {
    const userInfo = {
      uid: user.uid,
      email: user.email ?? null,
      photoUrl: user.photoURL ?? null,
      displayName: user.displayName ?? null,
    };

    try {
      await firestore.collection("users").doc(user.uid).set(userInfo, { merge: true });
      logger.info("createUser write succeeded", { uid: user.uid });
    } catch (error) {
      logger.error("createUser write failed", {
        uid: user.uid,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  });

export const generateUploadUrl = onCall(
  {
    maxInstances: 1,
    region: "us-west1",
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError(
        "failed-precondition",
        "The function must be called while authenticated.",
      );
    }

    const requestData =
      typeof request.data === "object" && request.data !== null
        ? (request.data as {
            description?: unknown;
            fileExtension?: unknown;
            title?: unknown;
          })
        : {};
    const { fileExtension } = requestData;
    if (typeof fileExtension !== "string" || !fileExtensionPattern.test(fileExtension)) {
      throw new HttpsError(
        "invalid-argument",
        "A valid fileExtension is required.",
      );
    }

    const title = normalizeOptionalText(requestData.title, "title", maxTitleLength);
    const description = normalizeOptionalText(
      requestData.description,
      "description",
      maxDescriptionLength,
    );
    const normalizedFileExtension = fileExtension.toLowerCase();
    const fileName = `${request.auth.uid}-${Date.now()}.${normalizedFileExtension}`;
    const videoId = fileName.replace(/\.[^.]+$/, "");
    const createdAt = Date.now();
    const bucket = storage.bucket(rawVideoBucketName);
    const [url] = await bucket.file(fileName).getSignedUrl({
      version: "v4",
      action: "write",
      expires: Date.now() + signedUploadUrlTtlMs,
    });
    const authSnapshot = getAuthSnapshot(request.auth.token as Record<string, unknown>);

    const nextVideoRecord: Video = {
      createdAt,
      id: videoId,
      status: "queued",
      uid: request.auth.uid,
      ...authSnapshot,
    };

    if (title) {
      nextVideoRecord.title = title;
    }

    if (description) {
      nextVideoRecord.description = description;
    }

    await firestore.collection(videoCollectionId).doc(videoId).set(nextVideoRecord, { merge: true });

    logger.info("generateUploadUrl succeeded", {
      uid: request.auth.uid,
      bucket: rawVideoBucketName,
      fileName,
    });

    return { url, fileName };
  },
);

export const getVideos = onCall(
  {
    maxInstances: 1,
    region: "us-west1",
  },
  async (): Promise<Video[]> => {
    const querySnapshot = await firestore.collection(videoCollectionId).get();
    return querySnapshot.docs
      .map((doc) => doc.data() as Video)
      .sort(
        (left, right) =>
          getVideoRecencyTimestamp(right) - getVideoRecencyTimestamp(left),
      )
      .slice(0, recentVideosLimit);
  },
);
