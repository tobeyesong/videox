"use client";

import { useState, type ReactNode } from "react";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { matchesFilter, matchesSearch, timestamp, type LibraryFilter } from "@/lib/review";
import { useReviews } from "@/lib/use-reviews";
import type { VideoState } from "@/lib/video-presentation";

type LibraryItem = {
  id: string;
  state: VideoState;
  filename: string | null;
  metadata: string;
  card: ReactNode;
};

const filters: LibraryFilter[] = [
  "All",
  "Ready",
  "Continue",
  "With notes",
  "In progress",
  "Failed",
];

export default function Library({ items }: { items: LibraryItem[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LibraryFilter>("All");
  const { reviews } = useReviews();
  const matches = items
    .map((item) => ({
      ...item,
      review: item.filename ? reviews.get(item.filename) : undefined,
    }))
    .filter((item) => matchesSearch(query, item.metadata, item.review));
  const visible = matches.filter(({ state, review }) => matchesFilter(filter, state, review));

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <label className="flex min-h-12 w-full items-center gap-3 rounded-lg border border-line-strong bg-surface px-4 focus-within:border-brand sm:max-w-sm">
          <MagnifyingGlassIcon className="size-5 shrink-0 text-muted" aria-hidden />
          <input
            type="search"
            aria-label="Search videos and notes"
            placeholder="Search videos and notes"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none placeholder:text-muted"
          />
        </label>
        <p role="status" className="text-sm tabular-nums text-muted">
          {visible.length} of {items.length} {items.length === 1 ? "video" : "videos"}
        </p>
      </div>
      <div
        role="group"
        aria-label="Filter videos"
        className="mt-4 flex flex-wrap gap-x-5 border-b border-line"
      >
        {filters.map((option) => (
          <button
            type="button"
            key={option}
            aria-pressed={filter === option}
            onClick={() => setFilter(option)}
            className="min-h-12 cursor-pointer border-b-2 border-transparent text-sm text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-brand active:scale-[0.96] aria-pressed:border-brand aria-pressed:text-foreground"
          >
            {option}
            <span className="ml-2 font-mono text-xs text-muted">
              {matches.filter(({ state, review }) => matchesFilter(option, state, review)).length}
            </span>
          </button>
        ))}
      </div>
      {!visible.length ? (
        <div className="py-14 text-center">
          <p className="text-xl font-medium">No matching videos</p>
          <button
            type="button"
            onClick={() => {
              setFilter("All");
              setQuery("");
            }}
            className="mt-3 min-h-11 cursor-pointer px-3 text-sm text-brand-ink hover:underline"
          >
            Clear search and filters
          </button>
        </div>
      ) : (
        <ul role="list" className="grid gap-x-5 gap-y-10 pt-8 md:grid-cols-2 xl:grid-cols-3">
          {visible.map(({ id, card, review }) => (
            <li key={id} className="min-w-0">
              {card}
              {review && (
                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted">
                  {review.progress && (
                    <>
                      <div
                        className="h-1 min-w-16 flex-1 overflow-hidden rounded bg-line-strong"
                        aria-hidden
                      >
                        <div
                          className="h-full bg-brand"
                          style={{
                            width:
                              (100 * review.progress.position) / review.progress.duration + "%",
                          }}
                        />
                      </div>
                      <span className="font-mono">
                        Resume {timestamp(review.progress.position)}
                      </span>
                    </>
                  )}
                  {review.notes.length > 0 && (
                    <span>
                      {review.notes.length} {review.notes.length === 1 ? "note" : "notes"}
                    </span>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
