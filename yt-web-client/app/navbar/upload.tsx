"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChangeEvent, FormEvent, useEffect, useId, useRef, useState } from "react";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import type { User } from "firebase/auth";
import {
  CheckCircleIcon,
  CloudArrowUpIcon,
  ExclamationCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import StatusBadge, { type StatusTone } from "@/app/ui/status-badge";
import { keepLocalTransfer, persistActivity, syncQueue } from "@/lib/upload-sync";
import { getUploadUrl, getVideos, putFileToStorage, type Video } from "@/lib/functions";
import {
  getVideoState,
  getVideoStateMeta,
  getVideoTitle,
  type VideoState,
} from "@/lib/video-presentation";

const maxTitleLength = 120;
const maxDescriptionLength = 5000;
const uploadJobsStorageKey = "videox-upload-jobs-v1";
const dismissedVideoIdsStorageKey = "videox-dismissed-uploads-v1";
const maxPersistedJobAgeMs = 2 * 24 * 60 * 60 * 1000;
const stalledQueuedThresholdMs = 10 * 60 * 1000;
const stalledProcessingThresholdMs = 30 * 60 * 1000;

type UploadJobState = "uploading" | VideoState;

type UploadJob = {
  createdAt: number;
  detail: string;
  fileName: string;
  id: string;
  processedStorageKey?: string;
  rawStorageKey?: string;
  status: UploadJobState;
  title: string;
  watchFilename?: string;
};

type UploadToast = {
  action: "drawer" | "watch";
  detail: string;
  label: string;
  title: string;
  tone: StatusTone;
  watchFilename?: string;
};

function createUploadJobId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getUploadStateTone(status: UploadJobState): StatusTone {
  if (status === "uploading") {
    return "neutral";
  }

  return getVideoStateMeta(status).tone;
}

function getUploadStateLabel(status: UploadJobState) {
  if (status === "uploading") {
    return "Uploading";
  }

  return getVideoStateMeta(status).label;
}

function getUploadStateIcon(status: UploadJobState) {
  if (status === "ready") {
    return CheckCircleIcon;
  }

  if (status === "failed") {
    return ExclamationCircleIcon;
  }

  return CloudArrowUpIcon;
}

function getUploadVideoId(storageKey: string) {
  const extensionIndex = storageKey.lastIndexOf(".");
  return extensionIndex === -1 ? storageKey : storageKey.slice(0, extensionIndex);
}

function getProcessedStorageKey(storageKey: string) {
  return `processed-${storageKey}`;
}

function formatRelativeTime(timestamp: number) {
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));

  if (seconds < 45) {
    return "Just now";
  }

  if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m ago`;
  }

  const hours = Math.floor(seconds / 3600);
  return `${hours}h ago`;
}

function getSuggestedTitle(fileName: string) {
  const withoutExtension = fileName.replace(/\.[^.]+$/, "");
  const normalizedTitle = withoutExtension.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();

  return normalizedTitle || fileName;
}

function formatFileSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "File size unavailable";
  }

  const units = ["B", "KB", "MB", "GB"];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const scaledValue = bytes / 1024 ** exponent;

  return `${scaledValue.toFixed(exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}

function getJobStalledWarning(job: UploadJob) {
  const elapsed = Date.now() - job.createdAt;

  if (job.status === "queued" && elapsed > stalledQueuedThresholdMs) {
    return "This upload has been queued for a while. Processing may not have started.";
  }

  if (job.status === "processing" && elapsed > stalledProcessingThresholdMs) {
    return "Processing is taking longer than expected. The worker may be stalled.";
  }

  return null;
}

function reconcileUploadJob(job: UploadJob, videos: Video[]) {
  if (
    !job.rawStorageKey ||
    job.status === "uploading" ||
    job.status === "failed" ||
    job.status === "ready"
  ) {
    return job;
  }

  const videoId = getUploadVideoId(job.rawStorageKey);
  const processedStorageKey = getProcessedStorageKey(job.rawStorageKey);
  const matchingVideo = videos.find(
    (video) => video.filename === processedStorageKey || video.id === videoId,
  );

  if (!matchingVideo) {
    return job;
  }

  const nextState = getVideoState(matchingVideo);
  const nextMeta = getVideoStateMeta(nextState);

  return {
    ...job,
    detail:
      nextState === "ready"
        ? "Processing complete. Open the watch page to verify playback."
        : nextMeta.summary,
    processedStorageKey,
    status: nextState,
    title: getVideoTitle(matchingVideo),
    watchFilename: nextState === "ready" ? processedStorageKey : undefined,
  };
}

function isUploadJob(value: unknown): value is UploadJob {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<UploadJob>;

  return (
    typeof candidate.createdAt === "number" &&
    typeof candidate.detail === "string" &&
    typeof candidate.fileName === "string" &&
    typeof candidate.id === "string" &&
    ["uploading", "queued", "processing", "ready", "failed"].includes(candidate.status ?? "") &&
    (candidate.rawStorageKey === undefined || typeof candidate.rawStorageKey === "string") &&
    (candidate.watchFilename === undefined || typeof candidate.watchFilename === "string") &&
    typeof candidate.title === "string"
  );
}

function loadPersistedJobs() {
  if (typeof window === "undefined") {
    return [] as UploadJob[];
  }

  try {
    const rawValue = window.localStorage.getItem(uploadJobsStorageKey);

    if (!rawValue) {
      return [] as UploadJob[];
    }

    const parsedValue = JSON.parse(rawValue);

    if (!Array.isArray(parsedValue)) {
      return [] as UploadJob[];
    }

    const cutoffTimestamp = Date.now() - maxPersistedJobAgeMs;

    return parsedValue
      .filter(isUploadJob)
      .filter((job) => job.createdAt >= cutoffTimestamp)
      .slice(0, 12)
      .map((job: UploadJob): UploadJob => job.status === "uploading"
        ? { ...job, status: "failed", detail: "Transfer interrupted. Check the library before retrying." }
        : job);
  } catch {
    return [] as UploadJob[];
  }
}

function loadDismissedVideoIds(): Set<string> {
  if (typeof window === "undefined") {
    return new Set();
  }

  try {
    const rawValue = window.localStorage.getItem(dismissedVideoIdsStorageKey);

    if (!rawValue) {
      return new Set();
    }

    const parsedValue = JSON.parse(rawValue);

    if (!Array.isArray(parsedValue)) {
      return new Set();
    }

    return new Set(parsedValue.filter((id: unknown) => typeof id === "string"));
  } catch {
    return new Set();
  }
}

function persistDismissedVideoIds(ids: Set<string>) {
  if (typeof window === "undefined") {
    return;
  }

  persistActivity(dismissedVideoIdsStorageKey, [...ids]);
}

function getVideoId(video: Video) {
  if (typeof video.id === "string" && video.id.trim()) {
    return video.id.trim();
  }

  const filename = video.filename?.trim();

  if (!filename) {
    return null;
  }

  return getUploadVideoId(filename.replace(/^processed-/, ""));
}

function getUploadJobVideoId(job: UploadJob) {
  if (job.rawStorageKey) {
    return getUploadVideoId(job.rawStorageKey);
  }

  if (job.watchFilename) {
    return getUploadVideoId(job.watchFilename.replace(/^processed-/, ""));
  }

  return job.id.startsWith("remote-") ? job.id.slice("remote-".length) : null;
}

function createUploadJobFromVideo(video: Video): UploadJob {
  const status = getVideoState(video);
  const videoId = getVideoId(video);
  const meta = getVideoStateMeta(status);

  return {
    createdAt: typeof video.createdAt === "number" ? video.createdAt : Date.now(),
    detail:
      status === "ready"
        ? "Processing complete. Open the watch page to verify playback."
        : status === "failed"
          ? "Processing failed before a playable artifact was produced."
          : meta.summary,
    fileName: video.filename ?? videoId ?? getVideoTitle(video),
    id: `remote-${videoId ?? video.filename ?? getVideoTitle(video)}`,
    processedStorageKey: status === "ready" ? video.filename : undefined,
    status,
    title: getVideoTitle(video),
    watchFilename: status === "ready" ? video.filename : undefined,
  };
}

function mergeTrackedAndRemoteJobs(
  currentJobs: UploadJob[],
  videos: Video[],
  userId?: string | null,
  dismissedVideoIds?: Set<string>,
) {
  const reconciledJobs = currentJobs.map((job) => reconcileUploadJob(job, videos));

  if (!userId) {
    return reconciledJobs
      .sort((left, right) => right.createdAt - left.createdAt)
      .slice(0, 12);
  }

  const mergedJobs = [...reconciledJobs];
  const jobIndexesByVideoId = new Map<string, number>();

  reconciledJobs.forEach((job, index) => {
    const videoId = getUploadJobVideoId(job);

    if (videoId) {
      jobIndexesByVideoId.set(videoId, index);
    }
  });

  const remoteVideos = videos
    .filter((video) => video.uid === userId)
    .sort(
      (left, right) =>
        (typeof right.createdAt === "number" ? right.createdAt : 0) -
        (typeof left.createdAt === "number" ? left.createdAt : 0),
    )
    .slice(0, 12);

  for (const video of remoteVideos) {
    const videoId = getVideoId(video);

    if (!videoId) {
      continue;
    }

    if (dismissedVideoIds?.has(videoId)) {
      continue;
    }

    const remoteJob = createUploadJobFromVideo(video);
    const existingIndex = jobIndexesByVideoId.get(videoId);

    if (typeof existingIndex === "number") {
      const existingJob = mergedJobs[existingIndex];
      if (keepLocalTransfer(existingJob.status, getVideoState(video))) continue;

      mergedJobs[existingIndex] = {
        ...remoteJob,
        id: existingJob.id,
        rawStorageKey: existingJob.rawStorageKey,
      };
      continue;
    }

    jobIndexesByVideoId.set(videoId, mergedJobs.length);
    mergedJobs.push(remoteJob);
  }

  return mergedJobs
    .sort((left, right) => right.createdAt - left.createdAt)
    .slice(0, 12);
}

type UploadProps = {
  user: User | null;
};

export default function Upload({ user }: UploadProps) {
  const router = useRouter();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const inFlight = useRef<Promise<Video[]> | null>(null);
  const previousJobsRef = useRef<UploadJob[]>([]);
  const dismissedVideoIdsRef = useRef<Set<string>>(new Set());
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [inputVersion, setInputVersion] = useState(0);
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const [toast, setToast] = useState<UploadToast | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [composerError, setComposerError] = useState<string | null>(null);
  const [hasHydratedPersistedJobs, setHasHydratedPersistedJobs] = useState(false);

  const activeJobCount = jobs.filter(
    (job) => job.status === "uploading" || job.status === "queued" || job.status === "processing",
  ).length;
  const failedJobCount = jobs.filter((job) => job.status === "failed").length;
  // Stalled jobs still refresh when the owner reopens the drawer or returns to this tab.
  const hasTrackedJobs = jobs.some(
    (job) => (job.status === "queued" || job.status === "processing") && !getJobStalledWarning(job),
  );
  const triggerTone =
    activeJobCount > 0 ? "pending" : failedJobCount > 0 ? "danger" : "neutral";
  const hasClearableJobs = jobs.some(
    (job) => job.status !== "uploading" && job.status !== "queued" && job.status !== "processing",
  );
  const triggerLabel =
    activeJobCount > 0
      ? `${activeJobCount} in progress`
      : failedJobCount > 0
        ? `${failedJobCount} needs attention`
        : "Recent uploads";

  useEffect(() => {
    dismissedVideoIdsRef.current = loadDismissedVideoIds();
    // Hydrate browser-owned activity after the client mounts.
    setJobs(loadPersistedJobs());
    setHasHydratedPersistedJobs(true);
  }, []);

  useEffect(() => {
    if (!hasHydratedPersistedJobs || typeof window === "undefined") {
      return;
    }

    persistActivity(uploadJobsStorageKey, jobs);
  }, [hasHydratedPersistedJobs, jobs]);

  const resetInput = () => {
    if (inputRef.current) {
      inputRef.current.value = "";
    }

    setInputVersion((currentVersion) => currentVersion + 1);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.item(0);

    if (!file) {
      return;
    }

    resetInput();
    setComposerError(null);
    setSelectedFile(file);
    setDraftTitle((currentTitle) => (currentTitle.trim() ? currentTitle : getSuggestedTitle(file.name)));
  };

  const resetComposer = () => {
    setSelectedFile(null);
    setDraftTitle("");
    setDraftDescription("");
    setComposerError(null);
  };

  const openComposer = () => {
    setComposerError(null);
    setIsComposerOpen(true);
  };

  const handleDismissJob = (job: UploadJob) => {
    const videoId = getUploadJobVideoId(job);

    if (videoId) {
      const next = new Set(dismissedVideoIdsRef.current);
      next.add(videoId);
      dismissedVideoIdsRef.current = next;
      persistDismissedVideoIds(next);
    }

    setJobs((current) => current.filter((j) => j.id !== job.id));
  };

  const handleClearAll = () => {
    const next = new Set(dismissedVideoIdsRef.current);
    const activeStatuses: Set<UploadJobState> = new Set(["uploading", "queued", "processing"]);

    for (const job of jobs) {
      if (activeStatuses.has(job.status)) {
        continue;
      }

      const videoId = getUploadJobVideoId(job);

      if (videoId) {
        next.add(videoId);
      }
    }

    dismissedVideoIdsRef.current = next;
    persistDismissedVideoIds(next);
    setJobs((current) => current.filter((job) => activeStatuses.has(job.status)));
  };

  const closeComposer = () => {
    if (isUploading) {
      return;
    }

    setComposerError(null);
    setIsComposerOpen(false);
  };

  const handleUpload = async (
    file: File,
    metadata: {
      description?: string;
      title?: string;
    },
  ) => {
    const normalizedTitle = metadata.title?.trim() || getSuggestedTitle(file.name);
    const normalizedDescription = metadata.description?.trim() || undefined;
    const jobId = createUploadJobId();
    const nextJob: UploadJob = {
      createdAt: Date.now(),
      detail: "Sending the raw file directly to Cloud Storage.",
      fileName: file.name,
      id: jobId,
      status: "uploading",
      title: normalizedTitle,
    };

    setJobs((currentJobs) => [nextJob, ...currentJobs].slice(0, 12));

    try {
      setIsUploading(true);

      const { fileName, url } = await getUploadUrl(file, {
        description: normalizedDescription,
        title: normalizedTitle,
      });

      const uploadedVideoId = getUploadVideoId(fileName);

      if (dismissedVideoIdsRef.current.has(uploadedVideoId)) {
        const next = new Set(dismissedVideoIdsRef.current);
        next.delete(uploadedVideoId);
        dismissedVideoIdsRef.current = next;
        persistDismissedVideoIds(next);
      }

      setJobs((currentJobs) =>
        currentJobs.map((job) =>
          job.id === jobId
            ? {
                ...job,
                detail: "Uploading file to Cloud Storage.",
                processedStorageKey: getProcessedStorageKey(fileName),
                rawStorageKey: fileName,
              }
            : job,
        ),
      );

      await putFileToStorage(url, file);

      setJobs((currentJobs) =>
        currentJobs.map((job) =>
          job.id === jobId
            ? {
                ...job,
                detail: "Upload complete. Waiting for processing to begin.",
                status: "queued",
              }
            : job,
        ),
      );
      setToast({
        action: "drawer",
        detail: "Upload complete. Processing will continue in the background.",
        label: "Processing started",
        title: normalizedTitle,
        tone: "pending",
      });
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      setJobs((currentJobs) =>
        currentJobs.map((job) =>
          job.id === jobId
            ? {
                ...job,
                detail: message,
                status: "failed",
              }
            : job,
        ),
      );
      setToast({
        action: "drawer",
        detail: message,
        label: "Upload failed",
        title: normalizedTitle,
        tone: "danger",
      });
      setComposerError(message);
      return false;
    } finally {
      setIsUploading(false);
    }
  };

  const handleComposerSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedFile) {
      setComposerError("Choose a video file before starting the upload.");
      return;
    }

    const normalizedTitle = draftTitle.trim();
    const normalizedDescription = draftDescription.trim();

    if (normalizedTitle.length > maxTitleLength) {
      setComposerError(`Title must be ${maxTitleLength} characters or fewer.`);
      return;
    }

    if (normalizedDescription.length > maxDescriptionLength) {
      setComposerError(`Description must be ${maxDescriptionLength} characters or fewer.`);
      return;
    }

    setComposerError(null);
    const uploadStarted = await handleUpload(selectedFile, {
      description: normalizedDescription,
      title: normalizedTitle,
    });

    if (!uploadStarted) {
      return;
    }

    setIsComposerOpen(false);
    resetComposer();
  };

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setToast((currentToast) => (currentToast === toast ? null : currentToast));
    }, 4200);

    return () => window.clearTimeout(timeoutId);
  }, [toast]);

  useEffect(() => {
    if (!hasHydratedPersistedJobs || (!user?.uid && !hasTrackedJobs)) return;

    // Reuse the current request when opening the drawer or a job changes state.
    function load() {
      inFlight.current ??= getVideos().finally(() => { inFlight.current = null; });
      return inFlight.current;
    }

    return syncQueue(load, (videos) => {
      setJobs((current) =>
        mergeTrackedAndRemoteJobs(current, videos, user?.uid, dismissedVideoIdsRef.current),
      );
    }, hasTrackedJobs);
  }, [hasHydratedPersistedJobs, hasTrackedJobs, isDrawerOpen, user?.uid]);

  useEffect(() => {
    const previousStatuses = new Map(
      previousJobsRef.current.map((job) => [job.id, job.status] as const),
    );

    for (const job of jobs) {
      const previousStatus = previousStatuses.get(job.id);

      if (!previousStatus || previousStatus === job.status) {
        continue;
      }

      if (job.status === "ready") {
        // Surface a toast only when a background job crosses into a terminal state.
        setToast({
          action: "watch",
          detail: "Processing finished. The watch page is ready.",
          label: "Ready",
          title: job.title,
          tone: "ready",
          watchFilename: job.watchFilename,
        });
        router.refresh();
        break;
      }

      if (job.status === "failed") {
        // Surface a toast only when a background job crosses into a terminal state.
        setToast({
          action: "drawer",
          detail: "Processing failed before a playable artifact was produced.",
          label: "Failed",
          title: job.title,
          tone: "danger",
        });
        break;
      }
    }

    previousJobsRef.current = jobs;
  }, [jobs, router]);

  return (
    <>
      <div className="flex items-center gap-2">
        <input
          key={inputVersion}
          ref={inputRef}
          id={inputId}
          name="video"
          className="hidden"
          type="file"
          accept="video/*"
          onChange={handleFileChange}
          disabled={isUploading}
        />
        <button
          type="button"
          onClick={openComposer}
          disabled={isUploading}
          title={isUploading ? "Uploading video..." : "Upload video"}
          className={[
            "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg py-2 pl-2 pr-3 text-sm font-medium transition-[scale,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:not-disabled:scale-[0.96]",
            isUploading
              ? "cursor-wait border border-line-strong bg-surface-strong text-muted"
              : "cursor-pointer bg-brand text-white hover:bg-brand-ink",
          ].join(" ")}
        >
          <span className="sr-only">{isUploading ? "Uploading video" : "Upload video"}</span>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.2}
            stroke="currentColor"
            className="size-5"
          >
            <path
              strokeLinecap="round"
              d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9A2.25 2.25 0 004.5 18.75z"
            />
          </svg>
          <span className="sm:hidden">{isUploading ? "Uploading" : "Upload"}</span>
          <span className="hidden sm:inline">{isUploading ? "Uploading..." : "Upload video"}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsDrawerOpen(true);
            setToast(null);
          }}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-surface-strong px-3 py-2 text-sm font-medium text-foreground shadow-card transition-[scale,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:shadow-panel active:scale-[0.96]"
        >
          <span
            className={[
              "size-2 rounded-full",
              activeJobCount > 0
                ? "bg-pending"
                : failedJobCount > 0
                  ? "bg-danger"
                  : jobs.length > 0
                    ? "bg-brand"
                    : "bg-line-strong",
            ].join(" ")}
          />
          <span className="sm:hidden">Queue</span>
          <span className="hidden sm:inline">{jobs.length > 0 ? triggerLabel : "Queue"}</span>
        </button>
      </div>

      <Dialog open={isComposerOpen} onClose={closeComposer} className="relative z-50">
        <DialogBackdrop
          transition
          className="fixed inset-0 bg-black/72 backdrop-blur-[3px] transition-opacity data-closed:opacity-0 data-enter:duration-200 data-leave:duration-150"
        />

        <div className="fixed inset-0 flex items-center justify-center p-4 sm:p-6">
          <DialogPanel
            transition
            className="w-full max-w-xl rounded-2xl bg-surface-strong p-6 shadow-panel outline-none transition-[scale,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] data-closed:scale-95 data-closed:opacity-0 sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <DialogTitle className="text-lg font-semibold text-foreground">
                  Upload a video
                </DialogTitle>
                <p className="mt-2 max-w-lg text-sm leading-6 text-muted">
                  Add the title and description now. New uploads will carry uploader metadata and
                  get an autogenerated thumbnail once processing finishes.
                </p>
              </div>

              <button
                type="button"
                onClick={closeComposer}
                disabled={isUploading}
                className="relative rounded-lg bg-background p-2 text-muted transition-[scale,color] duration-150 hover:text-foreground active:not-disabled:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="sr-only">Close upload composer</span>
                <XMarkIcon aria-hidden="true" className="size-5" />
              </button>
            </div>

            <form className="mt-6 space-y-5" onSubmit={handleComposerSubmit}>
              <div className="rounded-xl bg-background p-4 shadow-card">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted">
                      Video file
                    </p>
                    <p className="mt-2 truncate text-sm font-semibold text-foreground">
                      {selectedFile ? selectedFile.name : "Choose a file to start the upload."}
                    </p>
                    {selectedFile ? (
                      <p className="mt-1 text-sm text-muted">{formatFileSize(selectedFile.size)}</p>
                    ) : (
                      <p className="mt-1 text-sm text-muted">
                        The raw file still uploads directly to Cloud Storage.
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    disabled={isUploading}
                    className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-surface px-3 py-2 text-sm font-medium text-foreground shadow-card transition-[scale,box-shadow] duration-150 hover:shadow-panel active:not-disabled:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {selectedFile ? "Choose another file" : "Choose file"}
                  </button>
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-[0.22em] text-muted">
                  Title
                </span>
                <input
                  name="title"
                  type="text"
                  value={draftTitle}
                  onChange={(event) => setDraftTitle(event.target.value)}
                  maxLength={maxTitleLength}
                  placeholder="Give this upload a title"
                  className="mt-2 w-full rounded-lg border border-line bg-background px-3 py-2.5 text-base text-foreground outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted focus:border-brand/45 focus:ring-4 focus:ring-brand/10 sm:text-sm"
                />
                <p className="mt-2 text-xs text-muted">
                  Optional, but it will be used throughout the library and watch page.
                </p>
              </label>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-[0.22em] text-muted">
                  Description
                </span>
                <textarea
                  name="description"
                  value={draftDescription}
                  onChange={(event) => setDraftDescription(event.target.value)}
                  maxLength={maxDescriptionLength}
                  rows={5}
                  placeholder="Add context for the watch page and library cards."
                  className="mt-2 w-full rounded-lg border border-line bg-background px-3 py-2.5 text-base text-foreground outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted focus:border-brand/45 focus:ring-4 focus:ring-brand/10 sm:text-sm"
                />
                <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted">
                  <span>Shown directly under the title once processing completes.</span>
                  <span>{draftDescription.length}/{maxDescriptionLength}</span>
                </div>
              </label>

              <div className="border-l border-line px-4 py-1">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted">
                  What this upload includes
                </p>
                <p className="mt-2 text-sm leading-6 text-muted">
                  The uploader name is stored with the video, and new processed outputs generate a
                  thumbnail automatically for the homepage and watch page.
                </p>
              </div>

              {composerError ? (
                <div className="border-l-2 border-danger bg-danger-soft px-4 py-3 text-sm leading-6 text-danger">
                  {composerError}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={closeComposer}
                  disabled={isUploading}
                  className="rounded-lg bg-surface px-3 py-2 text-sm font-medium text-foreground shadow-card transition-[scale,box-shadow] duration-150 hover:shadow-panel active:not-disabled:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading || !selectedFile}
                  className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white transition-[scale,background-color] duration-150 hover:bg-brand-ink active:not-disabled:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isUploading ? "Uploading..." : "Start upload"}
                </button>
              </div>
            </form>
          </DialogPanel>
        </div>
      </Dialog>

      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-[60] flex justify-end px-5 sm:px-6 lg:px-8">
          <div className="pointer-events-auto w-full max-w-md rounded-xl bg-surface-strong/95 p-4 shadow-panel backdrop-blur-sm">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  tone={toast.tone}
                  className="px-3 py-1.5 normal-case tracking-normal text-xs"
                >
                  {toast.label}
                </StatusBadge>
                <p className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
                  {toast.title}
                </p>
              </div>

              <p className="text-sm leading-6 text-muted">{toast.detail}</p>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium">
                {toast.action === "watch" && toast.watchFilename ? (
                  <Link
                    href={{ pathname: "/watch", query: { v: toast.watchFilename } }}
                    className="text-brand-ink hover:text-brand"
                  >
                    Watch now
                  </Link>
                ) : (
                  <button
                    type="button"
                    onMouseDown={(event) => event.stopPropagation()}
                    onClick={() => {
                      setToast(null);
                      requestAnimationFrame(() => setIsDrawerOpen(true));
                    }}
                    className="text-brand-ink hover:text-brand"
                  >
                    View uploads
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  className="text-muted hover:text-foreground"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <Dialog open={isDrawerOpen} onClose={setIsDrawerOpen} className="relative z-50">
        <DialogBackdrop
          transition
          className="fixed inset-0 bg-black/64 backdrop-blur-[2px] transition-opacity data-closed:opacity-0 data-enter:duration-200 data-leave:duration-150"
        />

        <div className="fixed inset-0 overflow-hidden">
          <div className="absolute inset-0 overflow-hidden">
            <div className="pointer-events-none fixed inset-y-0 right-0 flex max-w-full pl-10 sm:pl-16">
              <DialogPanel
                transition
                className="pointer-events-auto w-screen max-w-md transform transition-transform duration-240 ease-[cubic-bezier(0.32,0.72,0,1)] data-closed:translate-x-full"
              >
                <div className="relative flex h-full flex-col overflow-y-auto border-l border-line/80 bg-surface-strong py-6 shadow-panel">
                  <div className="px-4 sm:px-6">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <DialogTitle className="text-base font-semibold text-foreground">
                          Upload activity
                        </DialogTitle>
                        <p className="mt-1 text-sm leading-6 text-muted">
                          Recent uploads and pipeline activity for this account.
                        </p>
                      </div>

                      <div className="ml-3 flex h-7 items-center">
                        <button
                          type="button"
                          onClick={() => setIsDrawerOpen(false)}
                          className="relative rounded-md text-muted hover:text-foreground"
                        >
                          <span className="absolute -inset-2.5" />
                          <span className="sr-only">Close panel</span>
                          <XMarkIcon aria-hidden="true" className="size-6" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <StatusBadge tone={triggerTone}>{triggerLabel}</StatusBadge>
                      <span className="text-sm text-muted">
                        {jobs.length} tracked upload{jobs.length === 1 ? "" : "s"}
                      </span>
                      {hasClearableJobs ? (
                        <button
                          type="button"
                          onClick={handleClearAll}
                          className="ml-auto text-xs font-medium text-muted hover:text-foreground"
                        >
                          Clear all
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="relative mt-6 flex-1 px-4 sm:px-6">
                    {jobs.length === 0 ? (
                      <div className="rounded-[1.6rem] border border-dashed border-line-strong bg-background px-5 py-8 text-center">
                        <p className="text-sm font-semibold text-foreground">
                          {hasHydratedPersistedJobs ? "No uploads yet" : "Loading uploads"}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-muted">
                          {hasHydratedPersistedJobs
                            ? "Start an upload to track progress here, even after a page refresh."
                            : "Checking this browser for recent uploads and processing activity."}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {jobs.map((job) => {
                          if (job.status === "ready") {
                            return (
                              <article
                                key={job.id}
                                className="flex items-center gap-3 rounded-[1rem] bg-background px-4 py-3"
                              >
                                <CheckCircleIcon aria-hidden="true" className="size-4 shrink-0 text-ready" />
                                <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                                  {job.title}
                                </p>
                                <span className="shrink-0 text-xs text-muted">
                                  {formatRelativeTime(job.createdAt)}
                                </span>
                                {job.watchFilename ? (
                                  <Link
                                    href={{ pathname: "/watch", query: { v: job.watchFilename } }}
                                    className="shrink-0 text-xs font-semibold text-brand-ink hover:text-brand"
                                  >
                                    Watch
                                  </Link>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => handleDismissJob(job)}
                                  className="shrink-0 rounded-full p-0.5 text-muted hover:text-foreground"
                                  title="Dismiss"
                                >
                                  <XMarkIcon aria-hidden="true" className="size-3.5" />
                                </button>
                              </article>
                            );
                          }

                          const badgeTone = getUploadStateTone(job.status);
                          const stalledWarning = getJobStalledWarning(job);
                          const JobIcon = getUploadStateIcon(job.status);
                          const isActive = job.status === "uploading" || job.status === "queued" || job.status === "processing";

                          return (
                            <article
                              key={job.id}
                              className={[
                                "rounded-[1.5rem] border bg-background px-4 py-4",
                                stalledWarning
                                  ? "border-pending/40"
                                  : "border-line/80",
                              ].join(" ")}
                            >
                              <div className="flex items-start gap-3">
                                <div className="rounded-full bg-surface px-2.5 py-2.5 text-muted">
                                  <JobIcon aria-hidden="true" className="size-5" />
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <StatusBadge tone={badgeTone}>
                                      {getUploadStateLabel(job.status)}
                                    </StatusBadge>
                                    <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted">
                                      {formatRelativeTime(job.createdAt)}
                                    </span>
                                    {!isActive ? (
                                      <button
                                        type="button"
                                        onClick={() => handleDismissJob(job)}
                                        className="ml-auto -mr-1 -mt-1 rounded-full p-1 text-muted hover:text-foreground"
                                        title="Dismiss"
                                      >
                                        <XMarkIcon aria-hidden="true" className="size-4" />
                                      </button>
                                    ) : null}
                                  </div>

                                  <p className="mt-3 truncate text-sm font-semibold text-foreground">
                                    {job.title}
                                  </p>
                                  <p className="mt-2 text-sm leading-6 text-muted">{job.detail}</p>

                                  {stalledWarning ? (
                                    <p className="mt-2 text-sm leading-6 text-pending">
                                      {stalledWarning}
                                    </p>
                                  ) : null}

                                  <div className="mt-3 flex items-center gap-3 text-sm font-medium">
                                    {job.status === "failed" ? (
                                      <button
                                        type="button"
                                        onClick={openComposer}
                                        className="text-brand-ink hover:text-brand"
                                      >
                                        Upload another
                                      </button>
                                    ) : null}
                                  </div>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </DialogPanel>
            </div>
          </div>
        </div>
      </Dialog>
    </>
  );
}
