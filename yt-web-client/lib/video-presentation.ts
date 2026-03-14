import type { Video } from "@/lib/functions";
import type { StatusTone } from "@/app/ui/status-badge";

export type VideoState = "ready" | "processing" | "failed" | "queued";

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
    action: "Open watch page",
    blurb: "Transcode completed and the processed object is available for playback.",
    eyebrow: "Processed output",
    label: "Ready",
    summary: "Processed output is available for playback.",
    tone: "ready",
  },
  processing: {
    action: "Transcoding in Cloud Run",
    blurb: "The upload made it into the pipeline and is waiting for a finished output artifact.",
    eyebrow: "Worker active",
    label: "Processing",
    summary: "The worker is still producing a finished artifact.",
    tone: "pending",
  },
  failed: {
    action: "Retry required",
    blurb: "Processing ended in a failed state, so the asset needs another attempt.",
    eyebrow: "Needs attention",
    label: "Failed",
    summary: "Processing failed before a playable artifact was written.",
    tone: "danger",
  },
  queued: {
    action: "Waiting for the processor",
    blurb: "The raw upload exists, but the worker has not claimed and completed the job yet.",
    eyebrow: "Awaiting worker claim",
    label: "Queued",
    summary: "The upload is stored and waiting for processing to begin.",
    tone: "brand",
  },
};

export function getVideoState(video: Video): VideoState {
  if (video.status === "failed") {
    return "failed";
  }

  if (video.status === "processing") {
    return "processing";
  }

  if (video.status === "processed" || typeof video.filename === "string") {
    return "ready";
  }

  return "queued";
}

export function isPlayableVideo(video: Video): video is Video & { filename: string } {
  return getVideoState(video) === "ready" && typeof video.filename === "string";
}

export function getVideoStateMeta(videoOrState: Video | VideoState) {
  const state = typeof videoOrState === "string" ? videoOrState : getVideoState(videoOrState);
  return videoStateMeta[state];
}

export function getVideoTitle(video: Video) {
  return video.title?.trim() || video.filename?.trim() || video.id?.trim() || "Untitled upload";
}

export function getVideoDescription(video: Video) {
  return (
    video.description?.trim() ||
    "This upload is intentionally simple so the demo can focus on auth, storage, processing, and playback."
  );
}

export function getVideoKey(video: Video) {
  return video.id ?? video.filename ?? `${video.uid ?? "video"}-${getVideoTitle(video)}`;
}
