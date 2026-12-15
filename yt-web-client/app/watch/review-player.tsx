"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowPathIcon,
  ArrowDownTrayIcon,
  LinkIcon,
  PencilSquareIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import {
  changeNote,
  momentUrl,
  noteLimit,
  playbackPosition,
  timestamp,
  type Note,
} from "@/lib/review";
import { readReview, updateReview, useReviews } from "@/lib/use-reviews";

type PlayerProps = {
  filename: string;
  src: string;
  poster: string;
  title: string;
  start: number | null;
};

const control =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand active:scale-[0.96] disabled:opacity-50";
const icon = "size-5 shrink-0";

export default function ReviewPlayer({ filename, src, poster, title, start }: PlayerProps) {
  const player = useRef<HTMLVideoElement>(null);
  const lastSaved = useRef(0);
  const { reviews, temporary } = useReviews();
  const notes = reviews.get(filename)?.notes ?? [];
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState(0);
  const [draft, setDraft] = useState<Note | null>(null);
  const [message, setMessage] = useState("");
  const [manualLink, setManualLink] = useState("");

  useEffect(() => {
    const media = player.current!;
    let initialized = false;
    let watched = false;

    function initialize() {
      if (initialized || !Number.isFinite(media.duration) || media.duration <= 0) return;
      initialized = true;
      const saved = readReview(filename)?.progress;
      const position = start ?? saved?.position ?? 0;
      if (position > 0 && position < media.duration) {
        media.currentTime = position;
        if (start === null) setMessage("Resumed at " + timestamp(position));
      }
      setTime(Math.floor(media.currentTime));
      setReady(true);
    }

    function save() {
      if (!watched || !initialized || media.error || !Number.isFinite(media.duration)) return;
      const progress = media.ended ? null : playbackPosition(media.currentTime, media.duration);
      lastSaved.current = media.currentTime;
      updateReview(filename, (review) => ({ ...review, progress }));
    }

    function track() {
      setTime(Math.floor(media.currentTime));
      if (Math.abs(media.currentTime - lastSaved.current) >= 5) save();
    }
    function markWatched() {
      watched = true;
    }
    function handleError() {
      setFailed(true);
      setReady(false);
    }

    media.addEventListener("loadedmetadata", initialize);
    media.addEventListener("playing", markWatched);
    media.addEventListener("timeupdate", track);
    media.addEventListener("pause", save);
    media.addEventListener("ended", save);
    media.addEventListener("error", handleError);
    window.addEventListener("pagehide", save);
    // A cached video can load or fail before React hydrates.
    if (media.error) handleError();
    else if (media.readyState >= 1) initialize();
    return () => {
      save();
      media.removeEventListener("loadedmetadata", initialize);
      media.removeEventListener("playing", markWatched);
      media.removeEventListener("timeupdate", track);
      media.removeEventListener("pause", save);
      media.removeEventListener("ended", save);
      media.removeEventListener("error", handleError);
      window.removeEventListener("pagehide", save);
    };
  }, [filename, start]);

  function jump(at: number) {
    const media = player.current!;
    media.currentTime = Math.min(at, media.duration);
    setTime(Math.floor(media.currentTime));
    setMessage("");
  }

  function restart() {
    jump(0);
    updateReview(filename, (review) => ({ ...review, progress: null }));
  }

  function edit(at: number) {
    player.current!.pause();
    setDraft(notes.find((note) => note.at === at) ?? { at, text: "" });
    setMessage("");
  }

  function commit(at: number, value: string) {
    updateReview(filename, (review) => ({
      ...review,
      notes: changeNote(review.notes, at, value),
    }));
    setDraft(null);
    setMessage(value ? "Saved at " + timestamp(at) : "Note removed");
  }

  async function copy(at: number) {
    const url = momentUrl(window.location.origin, filename, at);
    setManualLink("");
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied for " + timestamp(at));
    } catch {
      setManualLink(url);
      setMessage("Select and copy this link.");
    }
  }

  function download() {
    const rows = notes.map(
      ({ at, text }) =>
        timestamp(at) + "  " + text + "\n" + momentUrl(window.location.origin, filename, at),
    );
    const url = URL.createObjectURL(
      new Blob([[title, ...rows].join("\n\n")], { type: "text/plain" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "videox-review.txt";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="overflow-hidden rounded-2xl bg-surface-strong shadow-panel outline -outline-offset-1 outline-white/10">
      <video
        ref={player}
        aria-label={title}
        controls
        playsInline
        preload="metadata"
        poster={poster}
        src={src}
        className="aspect-video w-full bg-black"
      />
      {failed && (
        <p role="alert" className="bg-danger-soft px-4 py-3 text-sm text-danger">
          Playback failed. Check your connection or try another upload.
        </p>
      )}
      <section aria-label="Review notes" className="px-3 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-auto px-1 font-mono text-sm text-brand-ink">{timestamp(time)}</span>
          <button type="button" className={control} disabled={!ready} onClick={restart}>
            <ArrowPathIcon aria-hidden className={icon} /> Restart
          </button>
          <button type="button" className={control} disabled={!ready} onClick={() => copy(time)}>
            <LinkIcon aria-hidden className={icon} /> Copy link
          </button>
          <button
            type="button"
            className={control + " bg-brand-soft text-brand-ink"}
            disabled={!ready || !!draft}
            onClick={() => edit(Math.floor(player.current!.currentTime))}
          >
            <PencilSquareIcon aria-hidden className={icon} /> Add note
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1 px-1 text-sm text-muted">
          <p>
            {temporary
              ? "Storage unavailable. Changes last until reload."
              : "Notes and progress stay in this browser."}
          </p>
          <span role="status" className="text-ready">
            {message}
          </span>
        </div>
        {manualLink && (
          <input
            readOnly
            autoFocus
            onFocus={(event) => event.target.select()}
            aria-label="Timestamp link"
            value={manualLink}
            className="mt-3 w-full rounded-lg bg-background p-3 text-sm"
          />
        )}
        {draft && (
          <form
            className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (draft.text.trim()) commit(draft.at, draft.text);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") setDraft(null);
            }}
          >
            <label className="w-full text-sm">
              Note at <span className="font-mono text-brand-ink">{timestamp(draft.at)}</span>
              <input
                autoFocus
                value={draft.text}
                maxLength={noteLimit}
                placeholder="What should change here?"
                className="mt-2 w-full rounded-lg border border-line-strong bg-background p-3 text-base focus:outline-2 focus:outline-brand"
                onChange={(event) => setDraft({ ...draft, text: event.target.value })}
              />
            </label>
            <span className="mr-auto text-xs text-muted">
              {draft.text.length} / {noteLimit}
            </span>
            <button className={control} type="button" onClick={() => setDraft(null)}>
              Cancel
            </button>
            <button className={control + " text-brand-ink"} disabled={!draft.text.trim()}>
              Save note
            </button>
          </form>
        )}
        {notes.length > 0 && (
          <>
            <div className="mt-3 flex items-center justify-between border-t border-line">
              <h2 className="text-sm font-medium">Review notes ({notes.length})</h2>
              <button type="button" className={control} onClick={download}>
                <ArrowDownTrayIcon aria-hidden className={icon} /> Export
              </button>
            </div>
            <ul className="max-h-64 divide-y divide-line overflow-y-auto">
              {notes.map((note) => (
                <li key={note.at} className="flex flex-wrap items-center py-1">
                  <button
                    type="button"
                    className="flex min-h-11 min-w-0 flex-[1_1_12rem] cursor-pointer items-center gap-3 p-1 text-left text-sm hover:text-brand-ink disabled:cursor-default"
                    onClick={() => jump(note.at)}
                    disabled={!ready}
                  >
                    <span className="font-mono text-brand-ink">{timestamp(note.at)}</span>
                    <span className="wrap-anywhere">{note.text}</span>
                  </button>
                  <div className="ml-auto flex">
                    <button
                      type="button"
                      aria-label={"Copy link at " + timestamp(note.at)}
                      className={control}
                      onClick={() => copy(note.at)}
                    >
                      <LinkIcon aria-hidden className={icon} />
                    </button>
                    <button
                      type="button"
                      aria-label={"Edit note at " + timestamp(note.at)}
                      disabled={!!draft}
                      className={control}
                      onClick={() => edit(note.at)}
                    >
                      <PencilSquareIcon aria-hidden className={icon} />
                    </button>
                    <button
                      type="button"
                      aria-label={"Remove note at " + timestamp(note.at)}
                      disabled={!!draft}
                      className={control + " text-danger"}
                      onClick={() => commit(note.at, "")}
                    >
                      <TrashIcon aria-hidden className={icon} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
