export type Note = { at: number; text: string };
export type Progress = { position: number; duration: number };
export type Review = { notes: Note[]; progress: Progress | null };
export type LibraryFilter = "All" | "Continue" | "With notes" | "Ready" | "In progress" | "Failed";

export type LibrarySort = "Recent" | "Title A–Z" | "Most notes";

// getVideos already returns the newest uploads first, including legacy files.
// Stable sorting keeps that feed order when note counts or titles tie.
export function orderLibrary<T extends { title: string; review?: Review }>(
  items: T[],
  sort: LibrarySort,
) {
  if (sort === "Title A–Z") {
    const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
    return [...items].sort((a, b) => collator.compare(a.title, b.title));
  }
  if (sort === "Most notes") {
    return [...items].sort((a, b) => (b.review?.notes.length ?? 0) - (a.review?.notes.length ?? 0));
  }
  return items;
}

export const noteLimit = 240;

export function timestamp(seconds: number) {
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return (hours ? hours + ":" : "") + pad(minutes) + ":" + pad(total % 60);
}

export function parseStart(value: string | string[] | undefined) {
  const first = Array.isArray(value) ? value[0] : value;
  if (!first || !/^\d+$/.test(first)) return null;
  const seconds = Number(first);
  return Number.isSafeInteger(seconds) ? seconds : null;
}

export function momentUrl(origin: string, filename: string, seconds: number) {
  const url = new URL("/watch", origin);
  url.searchParams.set("v", filename);
  url.searchParams.set("t", String(Math.floor(seconds)));
  return url.href;
}

export function playbackPosition(position: number, duration: number): Progress | null {
  if (!Number.isFinite(position) || !Number.isFinite(duration)) return null;
  if (position < 1 || position >= duration - 1) return null;
  return { position: Math.floor(position), duration };
}

export function changeNote(notes: Note[], at: number, value: string) {
  const next = notes.filter((note) => note.at !== at);
  const text = value.trim().slice(0, noteLimit);
  if (text) next.push({ at, text });
  return next.sort((a, b) => a.at - b.at);
}

export function matchesFilter(
  filter: LibraryFilter,
  state: "ready" | "processing" | "queued" | "failed",
  review?: Review,
) {
  switch (filter) {
    case "All":
      return true;
    case "Continue":
      return state === "ready" && !!review?.progress;
    case "With notes":
      return state === "ready" && !!review?.notes.length;
    case "Ready":
      return state === "ready";
    case "In progress":
      return state === "processing" || state === "queued";
    case "Failed":
      return state === "failed";
  }
}

export function matchesSearch(query: string, metadata: string, review?: Review) {
  const text = [metadata, ...(review?.notes.map((note) => note.text) ?? [])]
    .join(" ")
    .toLowerCase();
  return query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

// Filenames come from URLs as well as the feed. A Map keeps even arbitrary names safe as keys.
export function parseReviews(raw: string | null): Map<string, Review> {
  const reviews = new Map<string, Review>();
  if (!raw) return reviews;
  try {
    const items: unknown = JSON.parse(raw);
    if (!Array.isArray(items)) return reviews;
    for (const pair of items) {
      if (!Array.isArray(pair)) continue;
      const [filename, review] = pair;
      if (typeof filename !== "string" || !Array.isArray(review?.notes)) continue;
      const notes: Note[] = review.notes.filter(
        (note: Note) =>
          Number.isSafeInteger(note?.at) &&
          note.at >= 0 &&
          typeof note.text === "string" &&
          note.text.length <= noteLimit &&
          note.text.trim(),
      );
      const progress = playbackPosition(review.progress?.position, review.progress?.duration);
      reviews.set(filename, { notes, progress });
    }
  } catch {
    // A corrupt local cache should never block the player.
  }
  return reviews;
}
