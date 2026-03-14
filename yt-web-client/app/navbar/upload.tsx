"use client";

import Link from "next/link";
import { ChangeEvent, useEffect, useId, useRef, useState } from "react";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import {
  CheckCircleIcon,
  CloudArrowUpIcon,
  ExclamationCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import StatusBadge, { type StatusTone } from "@/app/ui/status-badge";
import { getVideos, uploadVideo, type Video } from "@/lib/functions";
import {
  getVideoState,
  getVideoStateMeta,
  getVideoTitle,
  type VideoState,
} from "@/lib/video-presentation";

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

export default function Upload() {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const previousJobsRef = useRef<UploadJob[]>([]);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [inputVersion, setInputVersion] = useState(0);
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const [toast, setToast] = useState<UploadToast | null>(null);

  const activeJobCount = jobs.filter(
    (job) => job.status === "uploading" || job.status === "queued" || job.status === "processing",
  ).length;
  const failedJobCount = jobs.filter((job) => job.status === "failed").length;
  const hasTrackedJobs = jobs.some((job) => job.status === "queued" || job.status === "processing");
  const triggerTone =
    activeJobCount > 0 ? "pending" : failedJobCount > 0 ? "danger" : "neutral";
  const triggerLabel =
    activeJobCount > 0
      ? `${activeJobCount} in progress`
      : failedJobCount > 0
        ? `${failedJobCount} needs attention`
        : "Recent uploads";

  const resetInput = () => {
    if (inputRef.current) {
      inputRef.current.value = "";
    }

    setInputVersion((currentVersion) => currentVersion + 1);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.item(0);

    if (file) {
      resetInput();
      void handleUpload(file);
    }
  };

  const handleUpload = async (file: File) => {
    const jobId = createUploadJobId();
    const nextJob: UploadJob = {
      createdAt: Date.now(),
      detail: "Sending the raw file directly to Cloud Storage.",
      fileName: file.name,
      id: jobId,
      status: "uploading",
      title: file.name,
    };

    setJobs((currentJobs) => [nextJob, ...currentJobs].slice(0, 12));

    try {
      setIsUploading(true);
      const response = await uploadVideo(file);

      setJobs((currentJobs) =>
        currentJobs.map((job) =>
          job.id === jobId
            ? {
                ...job,
                detail: "Upload complete. Waiting for processing to begin.",
                processedStorageKey: getProcessedStorageKey(response.fileName),
                rawStorageKey: response.fileName,
                status: "queued",
              }
            : job,
        ),
      );
      setToast({
        action: "drawer",
        detail: "Upload complete. Processing will continue in the background.",
        label: "Processing started",
        title: file.name,
        tone: "pending",
      });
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
        title: file.name,
        tone: "danger",
      });
    } finally {
      setIsUploading(false);
    }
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
    if (!hasTrackedJobs) {
      return;
    }

    let isCancelled = false;

    const syncUploadJobs = async () => {
      try {
        const videos = await getVideos();

        if (isCancelled) {
          return;
        }

        setJobs((currentJobs) => currentJobs.map((job) => reconcileUploadJob(job, videos)));
      } catch {
        // Keep the current UI state if metadata polling fails temporarily.
      }
    };

    void syncUploadJobs();
    const intervalId = window.setInterval(() => {
      void syncUploadJobs();
    }, 5000);

    return () => {
      isCancelled = true;
      window.clearInterval(intervalId);
    };
  }, [hasTrackedJobs]);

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
        setToast({
          action: "watch",
          detail: "Processing finished. The watch page is ready.",
          label: "Ready",
          title: job.title,
          tone: "ready",
          watchFilename: job.watchFilename,
        });
        break;
      }

      if (job.status === "failed") {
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
  }, [jobs]);

  return (
    <>
      <div className="flex items-center gap-2">
        <input
          key={inputVersion}
          ref={inputRef}
          id={inputId}
          className="hidden"
          type="file"
          accept="video/*"
          onChange={handleFileChange}
          disabled={isUploading}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isUploading}
          title={isUploading ? "Uploading video..." : "Upload video"}
          className={[
            "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold shadow-card",
            isUploading
              ? "cursor-wait border border-line-strong bg-surface-strong text-muted"
              : "cursor-pointer bg-brand text-white hover:-translate-y-0.5 hover:bg-brand-ink",
          ].join(" ")}
        >
          <span className="sr-only">{isUploading ? "Uploading video" : "Upload video"}</span>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.2}
            stroke="currentColor"
            className="h-5 w-5"
          >
            <path
              strokeLinecap="round"
              d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9A2.25 2.25 0 004.5 18.75z"
            />
          </svg>
          <span className="sm:hidden">{isUploading ? "Uploading" : "Upload"}</span>
          <span className="hidden sm:inline">{isUploading ? "Uploading..." : "Upload video"}</span>
        </button>

        {jobs.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              setIsDrawerOpen(true);
              setToast(null);
            }}
            className="inline-flex items-center gap-2 rounded-full border border-line-strong/70 bg-surface-strong px-3 py-2 text-sm font-medium text-foreground shadow-card hover:-translate-y-0.5"
          >
            <span
              className={[
                "h-2 w-2 rounded-full",
                activeJobCount > 0
                  ? "bg-pending"
                  : failedJobCount > 0
                    ? "bg-danger"
                    : "bg-brand",
              ].join(" ")}
            />
            <span className="sm:hidden">Uploads</span>
            <span className="hidden sm:inline">{triggerLabel}</span>
          </button>
        ) : null}
      </div>

      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-40 flex justify-end px-5 sm:px-6 lg:px-8">
          <div className="pointer-events-auto w-full max-w-md rounded-[1.35rem] border border-line/80 bg-surface-strong/95 p-4 shadow-panel backdrop-blur-sm">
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
                    onClick={() => {
                      setIsDrawerOpen(true);
                      setToast(null);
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
          className="fixed inset-0 bg-foreground/10 backdrop-blur-[2px] transition-opacity data-[closed]:opacity-0 data-[enter]:duration-300 data-[leave]:duration-200"
        />

        <div className="fixed inset-0 overflow-hidden">
          <div className="absolute inset-0 overflow-hidden">
            <div className="pointer-events-none fixed inset-y-0 right-0 flex max-w-full pl-10 sm:pl-16">
              <DialogPanel
                transition
                className="pointer-events-auto w-screen max-w-md transform transition duration-500 ease-in-out data-[closed]:translate-x-full sm:duration-700"
              >
                <div className="relative flex h-full flex-col overflow-y-auto border-l border-line/80 bg-surface-strong py-6 shadow-panel">
                  <div className="px-4 sm:px-6">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <DialogTitle className="text-base font-semibold text-foreground">
                          Upload activity
                        </DialogTitle>
                        <p className="mt-1 text-sm leading-6 text-muted">
                          Recent uploads in this browser session.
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
                    </div>
                  </div>

                  <div className="relative mt-6 flex-1 px-4 sm:px-6">
                    {jobs.length === 0 ? (
                      <div className="rounded-[1.6rem] border border-dashed border-line-strong bg-background px-5 py-8 text-center">
                        <p className="text-sm font-semibold text-foreground">No uploads yet</p>
                        <p className="mt-2 text-sm leading-6 text-muted">
                          Start an upload to track progress here without interrupting the page.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {jobs.map((job) => {
                          const JobIcon = getUploadStateIcon(job.status);
                          const badgeTone = getUploadStateTone(job.status);

                          return (
                            <article
                              key={job.id}
                              className="rounded-[1.5rem] border border-line/80 bg-background px-4 py-4 shadow-card"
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
                                  </div>

                                  <p className="mt-3 truncate text-sm font-semibold text-foreground">
                                    {job.title}
                                  </p>
                                  <p className="mt-2 text-sm leading-6 text-muted">{job.detail}</p>

                                  {job.rawStorageKey ? (
                                    <p className="mt-3 truncate font-mono text-[11px] text-foreground/60">
                                      {job.rawStorageKey}
                                    </p>
                                  ) : null}

                                  <div className="mt-4 flex items-center gap-3 text-sm font-medium">
                                    {job.watchFilename ? (
                                      <Link
                                        href={{
                                          pathname: "/watch",
                                          query: { v: job.watchFilename },
                                        }}
                                        className="text-brand-ink hover:text-brand"
                                      >
                                        Open watch page
                                      </Link>
                                    ) : null}
                                    {job.status === "failed" ? (
                                      <button
                                        type="button"
                                        onClick={() => inputRef.current?.click()}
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
