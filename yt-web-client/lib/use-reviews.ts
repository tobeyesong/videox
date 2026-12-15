"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parseReviews, type Review } from "./review";

const key = "videox-reviews-v1";
const changed = "videox:reviews";
let sessionOnly: string | undefined;

function read() {
  if (sessionOnly !== undefined) return sessionOnly;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(changed, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(changed, notify);
  };
}

export function useReviews() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  return useMemo(
    () => ({
      reviews: parseReviews(raw),
      temporary: sessionOnly !== undefined,
    }),
    [raw],
  );
}

export function readReview(filename: string) {
  return parseReviews(read()).get(filename);
}

export function updateReview(filename: string, change: (previous: Review) => Review) {
  const reviews = parseReviews(read());
  const review = change(reviews.get(filename) ?? { notes: [], progress: null });
  if (review.notes.length || review.progress) reviews.set(filename, review);
  else reviews.delete(filename);
  const raw = JSON.stringify([...reviews]);
  try {
    window.localStorage.setItem(key, raw);
    sessionOnly = undefined;
  } catch {
    sessionOnly = raw;
  }
  window.dispatchEvent(new Event(changed));
}
