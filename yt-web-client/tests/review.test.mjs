import test from "node:test";
import assert from "node:assert/strict";
import {
  changeNote,
  matchesFilter,
  matchesSearch,
  momentUrl,
  noteLimit,
  orderLibrary,
  parseReviews,
  parseStart,
  playbackPosition,
  timestamp,
} from "../lib/review.ts";

test("share links preserve unusual filenames, encode seconds and exclude review text", () => {
  const filename = "clip #2+&intro.mov";
  const link = new URL(momentUrl("https://example.org/watch?other=data", filename, 61.8));
  assert.equal(link.pathname, "/watch");
  assert.deepEqual(
    [...link.searchParams],
    [
      ["v", filename],
      ["t", "61"],
    ],
  );
  assert.equal(parseStart(link.searchParams.get("t")), 61);
  assert.equal(parseStart(["0", "25"]), 0);
  for (const value of ["-1", "1.2", " ", "1e3", "9007199254740992", undefined]) {
    assert.equal(parseStart(value), null);
  }
  assert.equal(timestamp(61.8), "01:01");
  assert.equal(timestamp(3661), "1:01:01");
});

test("finished clips and invalid metadata never create a resume point", () => {
  assert.deepEqual(playbackPosition(13.5, 24), { position: 13, duration: 24 });
  for (const position of [0, 0.8, 23.5, 24, NaN, Infinity]) {
    assert.equal(playbackPosition(position, 24), null);
  }
  assert.equal(playbackPosition(10, Infinity), null);
});

test("notes stay chronological and can be edited and removed by second", () => {
  let notes = changeNote([], 14, "  title  ");
  notes = changeNote(notes, 2, "grade");
  notes = changeNote(notes, 14, "reframe");
  assert.deepEqual(notes, [
    { at: 2, text: "grade" },
    { at: 14, text: "reframe" },
  ]);
  assert.deepEqual(changeNote(notes, 2, ""), [{ at: 14, text: "reframe" }]);
  assert.equal(changeNote([], 0, "A".repeat(300))[0].text.length, noteLimit);
});

test("corrupt storage does not hide playable videos or mix up clips", () => {
  assert.equal(parseReviews("bad-json").size, 0);
  const recovered = parseReviews(
    JSON.stringify([
      null,
      ["empty", {}],
      ["__proto__", { notes: [null, { at: 2, text: "fix" }, { at: -1, text: "bad" }] }],
      ["clip", { notes: [], progress: { position: 4, duration: 30 } }],
    ]),
  );
  assert.deepEqual(recovered.get("__proto__").notes, [{ at: 2, text: "fix" }]);
  assert.equal(recovered.get("clip").progress.position, 4);
  assert.equal(recovered.get("clip").notes.length, 0);
});

test("search combines creators, titles, and notes while filters respect pipeline state", () => {
  const review = {
    notes: [{ at: 12, text: "Raise music" }],
    progress: { position: 50, duration: 200 },
  };
  assert(matchesSearch("  MUSIC   toAn ", "Spotlight Toan Lam", review));
  assert(!matchesSearch("MUSIC", "Spotlight Toan Lam"));
  assert(matchesSearch("  ", "Spotlight"));
  assert(matchesFilter("Continue", "ready", review));
  assert(matchesFilter("With notes", "ready", review));
  assert(!matchesFilter("Continue", "ready"));
  assert(!matchesFilter("Continue", "failed", review));
  assert(matchesFilter("In progress", "queued"));
  assert(matchesFilter("In progress", "processing"));
  assert(matchesFilter("Failed", "failed"));
  assert(!matchesFilter("Ready", "processing"));
});

test("library sorts recent uploads, titles and most annotations without mutating the feed", () => {
  const feed = [
    { title: "Shot 10", review: { notes: [{ text: "Cut" }] } },
    { title: "shot 2" },
    { title: "Credits", review: { notes: [{ text: "First" }, { text: "Second" }] } },
    { title: "Test", review: { notes: [{ text: "Check" }] } },
  ];
  const titles = (sort) => orderLibrary(feed, sort).map((item) => item.title);
  assert.deepEqual(titles("Most notes"), ["Credits", "Shot 10", "Test", "shot 2"]);
  assert.deepEqual(titles("Title A–Z"), ["Credits", "shot 2", "Shot 10", "Test"]);
  assert.deepEqual(titles("Recent"), ["Shot 10", "shot 2", "Credits", "Test"]);
});
