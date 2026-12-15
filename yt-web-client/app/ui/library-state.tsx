"use client";

import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { createContext, useContext, useState, type ReactNode } from "react";
import type { LibraryFilter, LibrarySort } from "@/lib/review";

function useLibraryState() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LibraryFilter>("All");
  const [sort, setSort] = useState<LibrarySort>("Recent");
  const [list, setList] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  return {
    query,
    setQuery,
    filter,
    setFilter,
    sort,
    setSort,
    list,
    setList,
    collapsed,
    setCollapsed,
  };
}

const LibraryContext = createContext<ReturnType<typeof useLibraryState> | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const state = useLibraryState();
  return <LibraryContext.Provider value={state}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const state = useContext(LibraryContext);
  if (!state) throw new Error("LibraryProvider is required");
  return state;
}

export function LibrarySearch() {
  const { query, setQuery } = useLibrary();
  return (
    <label className="library-search flex h-11 min-w-0 items-center gap-3 rounded-full border border-line bg-surface-strong px-4 focus-within:border-brand">
      <MagnifyingGlassIcon className="size-5 shrink-0 text-muted" aria-hidden />
      <input
        type="search"
        aria-label="Search videos and notes"
        placeholder="Search videos and notes"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none placeholder:text-muted sm:text-sm"
      />
    </label>
  );
}
