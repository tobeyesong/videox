"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import {
  ArrowPathIcon,
  Bars3BottomLeftIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ClockIcon,
  ExclamationCircleIcon,
  FilmIcon,
  PlayCircleIcon,
  QuestionMarkCircleIcon,
  QueueListIcon,
  Squares2X2Icon,
  PencilSquareIcon,
} from "@heroicons/react/24/outline";
import { PlayIcon } from "@heroicons/react/20/solid";
import {
  matchesFilter,
  matchesSearch,
  orderLibrary,
  timestamp,
  type LibraryFilter,
  type LibrarySort,
  type Review,
} from "@/lib/review";
import { useReviews } from "@/lib/use-reviews";
import { getVideoStateMeta, type VideoState } from "@/lib/video-presentation";
import { useLibrary } from "./library-state";

type LibraryItem = {
  id: string;
  state: VideoState;
  filename: string | null;
  metadata: string;
  title: string;
  creator: string | null;
  date: string | null;
  thumbnail: string;
  review?: Review;
};

const filters = [
  { option: "All", label: "Library", Icon: FilmIcon },
  { option: "Continue", label: "Continue watching", Icon: ClockIcon },
  { option: "With notes", label: "With notes", Icon: PencilSquareIcon },
  { option: "Ready", label: "Ready", Icon: CheckCircleIcon },
  { option: "In progress", label: "Processing", Icon: ArrowPathIcon },
  { option: "Failed", label: "Failed", Icon: ExclamationCircleIcon },
] as const;

function VideoCard({ item }: { item: LibraryItem }) {
  const [unavailable, setUnavailable] = useState(false);
  const progress = item.review?.progress;
  const notes = item.review?.notes.length ?? 0;
  const caption = [item.creator, item.date].filter(Boolean).join("  ·  ");
  const content = (
    <>
      <div className="video-frame relative aspect-video overflow-hidden rounded-lg bg-surface-strong">
        {unavailable || item.thumbnail === "/thumbnail.svg" ? (
          <FilmIcon aria-hidden className="absolute inset-0 m-auto size-10 text-line-strong" />
        ) : (
          <Image
            alt=""
            src={item.thumbnail}
            fill
            unoptimized
            className="object-cover transition-transform duration-200 motion-safe:group-hover:scale-[1.025]"
            onError={() => setUnavailable(true)}
          />
        )}
        {item.filename ? (
          <span
            aria-hidden
            className="absolute inset-0 grid place-items-center bg-black/15 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            <PlayIcon className="size-11 rounded-full bg-black/70 p-2 text-white" />
          </span>
        ) : (
          <span
            className={
              "absolute bottom-2 left-2 rounded bg-black/85 px-2 py-1 text-xs font-medium " +
              (item.state === "failed" ? "text-danger" : "text-pending")
            }
          >
            {getVideoStateMeta(item.state).label}
          </span>
        )}
        {progress && (
          <>
            <span className="absolute right-2 bottom-2 rounded bg-black/85 px-1.5 py-0.5 text-xs font-medium tabular-nums text-white">
              <span className="sr-only">Resume </span>
              {timestamp(progress.position)}
            </span>
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-black/50">
              <span
                className="block h-full bg-brand"
                style={{ width: (100 * progress.position) / progress.duration + "%" }}
              />
            </span>
          </>
        )}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-white/10 ring-inset"
        />
      </div>
      <div className="min-w-0 flex-1">
        <h2
          className="line-clamp-2 text-[15px] leading-snug font-semibold tracking-[-0.015em] wrap-anywhere"
          title={item.title}
        >
          {item.title}
        </h2>
        <div className="mt-1 flex items-center gap-2 text-[13px] text-muted">
          {caption && (
            <span className="truncate" title={caption}>
              {caption}
            </span>
          )}
          {notes > 0 && (
            <span className="flex shrink-0 items-center gap-1 tabular-nums text-brand-ink">
              <PencilSquareIcon aria-hidden className="size-4" />
              {notes}
              <span className="sr-only">{notes === 1 ? " note" : " notes"}</span>
            </span>
          )}
        </div>
      </div>
    </>
  );
  return item.filename ? (
    <Link
      href={{ pathname: "/watch", query: { v: item.filename } }}
      className="video-card group rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
    >
      {content}
    </Link>
  ) : (
    <article className="video-card">{content}</article>
  );
}

function Toolbar({ title, count }: { title: string; count: number }) {
  const { sort, setSort, list, setList } = useLibrary();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-baseline gap-2.5">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{title}</h1>
        <span role="status" className="text-sm text-muted tabular-nums">
          {count}
          <span className="sr-only"> {count === 1 ? "video" : "videos"}</span>
        </span>
      </div>
      <div className="ml-auto flex items-center gap-1 sm:gap-4">
        <label className="relative flex items-center">
          <Bars3BottomLeftIcon
            aria-hidden
            className="pointer-events-none absolute left-2 hidden size-4 text-muted sm:block"
          />
          <select
            aria-label="Sort videos"
            className="h-11 w-[110px] cursor-pointer appearance-none rounded-md bg-background pr-6 pl-2 text-sm hover:bg-surface-strong sm:w-[135px] sm:pl-8"
            value={sort}
            onChange={(event) => setSort(event.target.value as LibrarySort)}
          >
            <option>Recent</option>
            <option>Title A–Z</option>
            <option>Most notes</option>
          </select>
          <ChevronDownIcon
            aria-hidden
            className="pointer-events-none absolute right-1.5 size-4 text-muted"
          />
        </label>
        <div
          role="group"
          aria-label="Library view"
          className="flex rounded-lg border border-line bg-surface-strong p-0.5"
        >
          {[Squares2X2Icon, QueueListIcon].map((Icon, index) => (
            <button
              key={index}
              type="button"
              aria-label={index ? "List view" : "Grid view"}
              aria-pressed={list === Boolean(index)}
              onClick={() => setList(Boolean(index))}
              className="grid size-10 cursor-pointer place-items-center rounded-md text-muted hover:text-foreground aria-pressed:bg-[#353538] aria-pressed:text-foreground"
            >
              <Icon aria-hidden className="size-5" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Library({
  items,
  failed = false,
}: {
  items: LibraryItem[];
  failed?: boolean;
}) {
  const { query, setQuery, filter, setFilter, sort, list, collapsed } = useLibrary();
  const { reviews } = useReviews();
  const pipeline = useRef<HTMLDetailsElement>(null);
  const matches = items
    .map((item) => ({ ...item, review: item.filename ? reviews.get(item.filename) : undefined }))
    .filter((item) => matchesSearch(query, item.metadata, item.review));
  const byFilter = (option: LibraryFilter) =>
    matches.filter(({ state, review }) => matchesFilter(option, state, review));
  const visible = orderLibrary(byFilter(filter), sort);
  const title = filters.find((entry) => entry.option === filter)!.label;
  const active = items.filter(({ state }) => matchesFilter("In progress", state)).length;
  const failedCount = items.filter(({ state }) => state === "failed").length;

  return (
    <div className="library-shell" id="library" data-collapsed={collapsed}>
      <aside className="library-rail">
        <nav id="library-filters" aria-label="Filter videos">
          {filters.map(({ option, label, Icon }) => {
            const count = byFilter(option).length;
            return (
              <button
                key={option}
                type="button"
                aria-label={label + " (" + count + ")"}
                title={label}
                aria-pressed={filter === option}
                onClick={() => setFilter(option)}
              >
                <Icon aria-hidden className="size-5 shrink-0" />
                <span>{label}</span>
                <span className="ml-auto text-xs text-muted tabular-nums">{count}</span>
              </button>
            );
          })}
        </nav>
        {!failed && (
          <div className="rail-help">
            <button
              type="button"
              title="How it works"
              aria-label="How it works"
              aria-controls="pipeline"
              onClick={() => {
                if (!pipeline.current) return;
                pipeline.current.open = true;
                pipeline.current.querySelector("summary")?.focus({ preventScroll: true });
                pipeline.current.scrollIntoView({ block: "nearest" });
              }}
            >
              <QuestionMarkCircleIcon aria-hidden className="size-5 shrink-0" />
              <span>How it works</span>
            </button>
          </div>
        )}
      </aside>
      <main id="main-content" className="min-w-0 px-4 pt-4 pb-14 sm:px-7 sm:pt-6 lg:px-8">
        <Toolbar title={title} count={visible.length} />
        {!failed && (
          <details
            id="pipeline"
            ref={pipeline}
            className="group mt-2 mb-5 scroll-mt-40 border-b border-line"
          >
            <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[13px] text-muted hover:text-foreground [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2 font-medium text-foreground">
                <span
                  aria-hidden
                  className={
                    "size-1.5 rounded-full " +
                    (failedCount
                      ? "bg-danger"
                      : active
                        ? "bg-pending"
                        : items.length
                          ? "bg-ready"
                          : "bg-muted")
                  }
                />
                Pipeline
              </span>
              <span>{items.length - active - failedCount} ready</span>
              <span>{active} processing</span>
              {failedCount > 0 && <span className="text-danger">{failedCount} failed</span>}
              <span className="ml-auto hidden sm:inline">How it works</span>
              <ChevronDownIcon
                aria-hidden
                className="ml-auto size-4 transition-transform group-open:rotate-180 sm:ml-0"
              />
            </summary>
            <div className="max-w-3xl pb-4 text-sm leading-relaxed text-muted">
              Uploads go to Cloud Storage. A worker uses FFmpeg to create a 360p video and a
              thumbnail. Select a ready video to watch or add notes. Progress and notes stay in this
              browser.
            </div>
          </details>
        )}
        {failed ? (
          <div className="py-14 text-center">
            <p className="text-xl font-medium">Feed unavailable</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-2 min-h-11 cursor-pointer text-brand-ink hover:underline"
            >
              Try again
            </button>
          </div>
        ) : !visible.length ? (
          <div className="py-14 text-center">
            <PlayCircleIcon aria-hidden className="mx-auto mb-3 size-9 text-muted" />
            <p className="text-xl font-medium">
              {items.length ? "No matching videos" : "No uploads yet"}
            </p>
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setFilter("All");
                  setQuery("");
                }}
                className="mt-2 min-h-11 cursor-pointer text-sm text-brand-ink hover:underline"
              >
                Clear search and filters
              </button>
            )}
          </div>
        ) : (
          <ul role="list" className={list ? "library-list" : "library-grid"}>
            {visible.map((item) => (
              <li key={item.id} className="min-w-0">
                <VideoCard item={item} />
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
