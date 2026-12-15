import type { Video } from "@/lib/functions";
import type { StatusTone } from "@/app/ui/status-badge";

export type VideoState = "ready" | "processing" | "failed" | "queued";
const processedVideoBucketName =
  process.env.NEXT_PUBLIC_PROCESSED_VIDEO_BUCKET || "tpl-processed-videos";
const processedVideoAssetPrefix = `https://storage.googleapis.com/${processedVideoBucketName}/`;

export const videoStateMeta: Record<
  VideoState,
  {
    action: string;
    blurb: string;
    eyebrow: string;
    label: string;
    summary: string;
    tone: StatusTone;
  }
> = {
  ready: {
    action: "Watch now",
    blurb: "Transcode completed and the processed object is available for playback.",
    eyebrow: "Processed output",
    label: "Ready",
    summary: "Processed output is available for playback.",
    tone: "ready",
  },
  processing: {
    action: "Processing in background",
    blurb: "The upload made it into the pipeline and is waiting for a finished output artifact.",
    eyebrow: "Worker active",
    label: "Processing",
    summary: "The worker is still producing a finished artifact.",
    tone: "pending",
  },
  failed: {
    action: "Needs another attempt",
    blurb: "Processing ended in a failed state, so the asset needs another attempt.",
    eyebrow: "Needs attention",
    label: "Failed",
    summary: "Processing failed before a playable artifact was written.",
    tone: "danger",
  },
  queued: {
    action: "Waiting in queue",
    blurb: "The raw upload exists, but the worker has not claimed and completed the job yet.",
    eyebrow: "Awaiting worker claim",
    label: "Queued",
    summary: "The upload is stored and waiting for processing to begin.",
    tone: "brand",
  },
};

export function getVideoState(video: Video): VideoState {
  if (video.status === "queued") {
    return "queued";
  }

  if (video.status === "failed") {
    return "failed";
  }

  if (video.status === "processing") {
    return "processing";
  }

  if (typeof video.filename === "string" && video.filename.trim()) {
    return "ready";
  }

  return video.status === "processed" ? "failed" : "queued";
}

export function isPlayableVideo(video: Video): video is Video & { filename: string } {
  return getVideoState(video) === "ready" && typeof video.filename === "string";
}

export function getVideoStateMeta(videoOrState: Video | VideoState) {
  const state = typeof videoOrState === "string" ? videoOrState : getVideoState(videoOrState);
  return videoStateMeta[state];
}

function getStorageKeyToken(storageKey?: string | null) {
  const normalizedStorageKey = storageKey?.trim();

  if (!normalizedStorageKey) {
    return null;
  }

  const withoutExtension = normalizedStorageKey.replace(/\.[^.]+$/, "");
  const withoutProcessedPrefix = withoutExtension.replace(/^processed-/, "");
  const timestampMatch = withoutProcessedPrefix.match(/(\d{6,13})$/);

  if (timestampMatch) {
    return timestampMatch[1].slice(-6);
  }

  const compact = withoutProcessedPrefix.replace(/[^a-zA-Z0-9]/g, "");
  return compact ? compact.slice(-6).toUpperCase() : null;
}

function getFallbackVideoTitle(state: VideoState, storageKey?: string | null) {
  const baseTitleByState: Record<VideoState, string> = {
    ready: "Processed output",
    processing: "Upload in progress",
    failed: "Failed upload",
    queued: "Upload in queue",
  };
  const token = getStorageKeyToken(storageKey);
  const baseTitle = baseTitleByState[state];

  return token ? `${baseTitle} ${token}` : baseTitle;
}

export function getVideoStorageKey(video: Video) {
  return video.filename?.trim() || video.id?.trim() || null;
}

export function getStorageKeyDisplay(storageKey?: string | null) {
  const normalizedStorageKey = storageKey?.trim();

  if (!normalizedStorageKey) {
    return null;
  }

  if (normalizedStorageKey.length <= 36) {
    return normalizedStorageKey;
  }

  return `${normalizedStorageKey.slice(0, 16)}...${normalizedStorageKey.slice(-14)}`;
}

export function getStorageKeyTitle(storageKey?: string | null, state: VideoState = "ready") {
  return getFallbackVideoTitle(state, storageKey);
}

export function getVideoTitle(video: Video) {
  return (
    video.title?.trim() ||
    getFallbackVideoTitle(getVideoState(video), getVideoStorageKey(video)) ||
    "Untitled upload"
  );
}

export function getVideoDescription(video: Video) {
  return (
    video.description?.trim() ||
    "This demo keeps metadata simple so the focus stays on upload, processing, and playback."
  );
}

export function getVideoUploaderName(video: Video) {
  const displayName = video.uploaderDisplayName?.trim();

  if (displayName) {
    return displayName;
  }

  const email = video.uploaderEmail?.trim();

  if (!email) {
    return null;
  }

  const [localPart] = email.split("@");
  return localPart?.trim() || null;
}

export function getVideoThumbnailUrl(video: Video) {
  const thumbnailFilename = video.thumbnailFilename?.trim();

  if (!thumbnailFilename) {
    return "/thumbnail.svg";
  }

  return `${processedVideoAssetPrefix}${encodeURIComponent(thumbnailFilename)}`;
}

export function getVideoCreatedAtLabel(video: Video) {
  const legacyStamp = [video.id, video.filename]
    .map((key) => key?.match(/(?:^|-)(\d{13})(?:\.[^.]+)?$/)?.[1])
    .find(Boolean);
  const createdAt = video.createdAt ?? Number(legacyStamp);
  if (!Number.isFinite(createdAt) || createdAt <= 0 || createdAt > 8.64e15) return null;

  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(createdAt));
}

export function getVideoKey(video: Video) {
  return video.id ?? video.filename ?? `${video.uid ?? "video"}-${getVideoTitle(video)}`;
}
