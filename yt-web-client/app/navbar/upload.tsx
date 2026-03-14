"use client";

import { ChangeEvent, useId, useRef, useState } from "react";
import StatusBadge, { type StatusTone } from "@/app/ui/status-badge";
import { uploadVideo } from "@/lib/functions";

type UploadFeedback = {
  detail: string;
  label: string;
  storageKey?: string;
  title: string;
  tone: StatusTone;
};

export default function Upload() {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [inputVersion, setInputVersion] = useState(0);
  const [feedback, setFeedback] = useState<UploadFeedback | null>(null);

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
    try {
      setIsUploading(true);
      setFeedback({
        detail: "Sending the raw file directly to Cloud Storage.",
        label: "Uploading",
        title: file.name,
        tone: "neutral",
      });

      const response = await uploadVideo(file);

      setFeedback({
        detail: "Upload complete. Processing has started and you can queue another file immediately.",
        label: "Processing",
        storageKey: response.fileName,
        title: file.name,
        tone: "pending",
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      setFeedback({
        detail: message,
        label: "Upload failed",
        title: file.name,
        tone: "danger",
      });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col items-stretch gap-2 sm:items-end">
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
        <span>{isUploading ? "Uploading..." : "Upload video"}</span>
      </button>

      {feedback ? (
        <div
          aria-live="polite"
          className="w-full max-w-sm rounded-[1.25rem] border border-line/80 bg-surface-strong/95 px-4 py-3 shadow-card backdrop-blur-sm"
        >
          <div className="flex items-start gap-3">
            <StatusBadge tone={feedback.tone}>{feedback.label}</StatusBadge>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{feedback.title}</p>
              <p className="mt-1 text-xs leading-5 text-muted">{feedback.detail}</p>
              {feedback.storageKey ? (
                <p className="mt-2 truncate font-mono text-[11px] text-foreground/65">
                  {feedback.storageKey}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
