import Image from "next/image";
import Link from "next/link";
import StatusBadge, { type StatusTone } from "@/app/ui/status-badge";
import UserAvatar from "@/app/ui/user-avatar";
import { getVideos, type Video } from "@/lib/functions";
import {
  getVideoCreatedAtLabel,
  getVideoDescription,
  getVideoKey,
  getVideoState,
  getVideoStateMeta,
  getVideoStorageKey,
  getStorageKeyDisplay,
  getVideoThumbnailUrl,
  getVideoTitle,
  getVideoUploaderName,
  isPlayableVideo,
  type VideoState,
} from "@/lib/video-presentation";

export const dynamic = "force-dynamic";

const toneAccentClassNames: Record<StatusTone, string> = {
  brand: "bg-brand",
  ready: "bg-ready",
  pending: "bg-pending",
  danger: "bg-danger",
  neutral: "bg-line-strong",
};

type VideoFeedResult = {
  videos: Video[];
  errorMessage: string | null;
};

async function loadVideoFeed(): Promise<VideoFeedResult> {
  try {
    const videos = await getVideos();
    return { videos, errorMessage: null };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to load videos from Firebase Functions.";

    return { videos: [], errorMessage: message };
  }
}

function getSortRank(video: Video) {
  const state = getVideoState(video);
  const ranks: Record<VideoState, number> = {
    ready: 0,
    processing: 1,
    failed: 2,
    queued: 3,
  };

  return ranks[state];
}

function renderSummaryStat(label: string, value: number, toneClassName: string) {
  return (
    <div className="rounded-[1.4rem] border border-line/80 bg-surface-strong p-4 shadow-card">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted">{label}</p>
      <p className={`mt-3 text-3xl font-semibold tracking-tight ${toneClassName}`}>{value}</p>
    </div>
  );
}

function renderPlayAffordance(label: string) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/75 bg-white/92 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground shadow-card">
      <span className="play-circle-pulse inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand text-white">
        <svg
          aria-hidden="true"
          viewBox="0 0 12 12"
          className="h-2.5 w-2.5 translate-x-[0.5px] fill-current"
        >
          <path d="M3 2.3v7.4L9 6 3 2.3Z" />
        </svg>
      </span>
      {label}
    </span>
  );
}

function renderUploaderByline(video: Video, compact = false) {
  const uploaderName = getVideoUploaderName(video);
  const createdAtLabel = getVideoCreatedAtLabel(video);

  if (!uploaderName) {
    return createdAtLabel ? (
      <p className={compact ? "mt-3 text-sm text-muted" : "mt-4 text-sm text-muted"}>
        {createdAtLabel}
      </p>
    ) : null;
  }

  return (
    <div className={compact ? "mt-3 flex items-center gap-3" : "mt-4 flex items-center gap-3"}>
      <UserAvatar
        displayName={video.uploaderDisplayName}
        email={video.uploaderEmail}
        photoUrl={video.uploaderPhotoUrl}
        className={
          compact
            ? "h-7 w-7 border-line/60 bg-background text-[10px] shadow-none"
            : "h-9 w-9 border-line/60 bg-background text-xs shadow-none"
        }
      />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-foreground">{uploaderName}</p>
        {createdAtLabel ? (
          <p className={compact ? "truncate text-[13px] text-muted" : "truncate text-sm text-muted"}>
            {createdAtLabel}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export default async function Home() {
  const { videos, errorMessage } = await loadVideoFeed();
  const displayVideos = [...videos].sort((left, right) => getSortRank(left) - getSortRank(right));
  const readyVideos = displayVideos.filter(isPlayableVideo);
  const processingCount = displayVideos.filter(
    (video) => getVideoState(video) === "processing" || getVideoState(video) === "queued",
  ).length;
  const failedCount = displayVideos.filter((video) => getVideoState(video) === "failed").length;
  const featuredVideo = readyVideos[0] ?? displayVideos[0] ?? null;
  const featuredVideoMeta = featuredVideo ? getVideoStateMeta(featuredVideo) : null;
  const featuredStorageKey = featuredVideo ? getVideoStorageKey(featuredVideo) : null;
  const featuredIsPlayable = featuredVideo ? isPlayableVideo(featuredVideo) : false;
  const featuredThumbnailUrl = featuredVideo ? getVideoThumbnailUrl(featuredVideo) : "/thumbnail.svg";

  return (
    <main
      id="top"
      className="mx-auto flex min-h-[calc(100vh-72px)] w-full max-w-[76rem] flex-col px-5 py-6 pb-16 sm:px-6 lg:px-8"
    >
      <section className="relative overflow-hidden rounded-[2.25rem] border border-line/80 bg-surface px-6 py-8 shadow-panel backdrop-blur-sm sm:px-8 sm:py-10 lg:px-10 lg:py-12">
        <div className="absolute inset-x-0 top-0 h-48 bg-gradient-to-br from-brand/12 via-transparent to-transparent" />
        <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_25rem] lg:items-start">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brand-ink">
              Video Pipeline Demo
            </p>
            <h1 className="mt-4 max-w-3xl font-display text-[2.8rem] leading-[0.94] tracking-[-0.04em] text-foreground sm:text-5xl lg:text-6xl">
              Upload directly, track each state, and watch the finished artifact.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-muted sm:text-lg">
              The library stays simple, but the full upload pipeline remains visible from raw ingest
              through processed playback.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              {featuredVideo && isPlayableVideo(featuredVideo) ? (
                <Link
                  href={{ pathname: "/watch", query: { v: featuredVideo.filename } }}
                  className="rounded-full bg-brand px-5 py-3 text-sm font-semibold text-white shadow-card hover:-translate-y-0.5 hover:bg-brand-ink"
                >
                  Watch latest output
                </Link>
              ) : (
                <Link
                  href="#library"
                  className="rounded-full bg-brand px-5 py-3 text-sm font-semibold text-white shadow-card hover:-translate-y-0.5 hover:bg-brand-ink"
                >
                  Browse library
                </Link>
              )}

              <Link
                href="#library"
                className="text-sm font-semibold text-foreground underline decoration-brand/45 decoration-2 underline-offset-6 hover:text-brand-ink"
              >
                Jump to the feed
              </Link>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              {renderSummaryStat("Ready", readyVideos.length, "text-ready")}
              {renderSummaryStat("In Pipeline", processingCount, "text-pending")}
              {renderSummaryStat("Needs Attention", failedCount, "text-danger")}
            </div>
          </div>

          {featuredVideo ? (
            featuredIsPlayable ? (
              <Link
                href={{ pathname: "/watch", query: { v: featuredVideo.filename } }}
                className="group block rounded-[2rem] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15 active:scale-[0.985]"
              >
                <article className="min-w-0 rounded-[2rem] border border-line/80 bg-surface-strong p-4 shadow-card transition duration-200 group-hover:border-brand/25 group-hover:shadow-panel group-active:border-brand/35">
                  <div className="relative overflow-hidden rounded-[1.5rem] border border-line/70 bg-media-surface">
                    <div className="absolute inset-0 bg-gradient-to-br from-brand/12 via-white/0 to-media-strong/18" />
                    <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-foreground/18 via-transparent to-transparent opacity-70 transition group-hover:opacity-100" />
                    <Image
                      src={featuredThumbnailUrl}
                      alt={getVideoTitle(featuredVideo)}
                      width={420}
                      height={236}
                      className="aspect-video w-full object-cover opacity-95 transition duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute left-3 top-3">
                      <StatusBadge tone={featuredVideoMeta?.tone ?? "neutral"}>
                        {featuredVideoMeta?.label ?? "Library item"}
                      </StatusBadge>
                    </div>
                    <div className="absolute bottom-3 right-3">
                      {renderPlayAffordance("Watch")}
                    </div>
                  </div>

                  <div className="px-1 pb-1 pt-5">
                    <p className="text-sm font-semibold uppercase tracking-[0.18em] text-muted">
                      {featuredVideoMeta?.eyebrow ?? "Current focus"}
                    </p>
                    <p className="mt-2 line-clamp-2 text-2xl font-semibold leading-tight tracking-tight text-foreground">
                      {getVideoTitle(featuredVideo)}
                    </p>
                    {renderUploaderByline(featuredVideo)}
                    <p className="mt-3 line-clamp-3 text-sm leading-6 text-muted">
                      {getVideoDescription(featuredVideo)}
                    </p>
                    <div className="mt-5 flex items-center justify-between gap-4 border-t border-line/70 pt-4">
                      <p className="text-sm font-semibold text-foreground transition group-hover:text-brand-ink">
                        {featuredVideoMeta?.action ?? "Open item"}
                      </p>
                      {featuredStorageKey ? (
                        <p className="truncate font-mono text-[11px] text-foreground/60">
                          {getStorageKeyDisplay(featuredStorageKey)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </article>
              </Link>
            ) : (
              <article className="min-w-0 rounded-[2rem] border border-line/80 bg-surface-strong p-4 shadow-card">
                <div className="relative overflow-hidden rounded-[1.5rem] border border-line/70 bg-media-surface">
                  <div className="absolute inset-0 bg-gradient-to-br from-brand/12 via-white/0 to-media-strong/18" />
                  <Image
                    src={featuredThumbnailUrl}
                    alt={getVideoTitle(featuredVideo)}
                    width={420}
                    height={236}
                    className="aspect-video w-full object-cover opacity-95"
                  />
                  <div className="absolute left-3 top-3">
                    <StatusBadge tone={featuredVideoMeta?.tone ?? "neutral"}>
                      {featuredVideoMeta?.label ?? "Library item"}
                    </StatusBadge>
                  </div>
                </div>

                <div className="px-1 pb-1 pt-5">
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-muted">
                    {featuredVideoMeta?.eyebrow ?? "Current focus"}
                  </p>
                  <p className="mt-2 line-clamp-2 text-2xl font-semibold leading-tight tracking-tight text-foreground">
                    {getVideoTitle(featuredVideo)}
                  </p>
                  {renderUploaderByline(featuredVideo)}
                  <p className="mt-3 line-clamp-3 text-sm leading-6 text-muted">
                    {getVideoDescription(featuredVideo)}
                  </p>
                  <div className="mt-5 flex items-center justify-between gap-4 border-t border-line/70 pt-4">
                    <p className="text-sm font-semibold text-foreground">
                      {featuredVideoMeta?.action ?? "Open item"}
                    </p>
                    {featuredStorageKey ? (
                      <p className="truncate font-mono text-[11px] text-foreground/60">
                        {getStorageKeyDisplay(featuredStorageKey)}
                      </p>
                    ) : null}
                  </div>
                </div>
              </article>
            )
          ) : (
            <article className="rounded-[2rem] border border-dashed border-line bg-surface-strong p-6 shadow-card">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-ink">
                First-run state
              </p>
              <h2 className="mt-4 font-display text-3xl tracking-[-0.03em] text-foreground">
                No uploads yet
              </h2>
              <p className="mt-4 text-sm leading-6 text-muted">
                Sign in from the navbar, upload a file, then return here to watch the raw upload
                move through the pipeline and land in the processed library.
              </p>
            </article>
          )}
        </div>
      </section>

      <section id="library" className="-mt-6 scroll-mt-24 sm:-mt-8">
        <div className="rounded-[2rem] border border-line/80 bg-surface-strong/92 p-6 shadow-panel backdrop-blur-sm sm:p-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted">
                Upload Library
              </p>
              <h2 className="mt-3 font-display text-3xl tracking-[-0.03em] text-foreground sm:text-4xl">
                Browse every upload without losing the processing context.
              </h2>
              <p className="mt-4 text-sm leading-7 text-muted sm:text-base">
                Processed videos are playable, while in-flight and failed uploads remain visible in
                the same feed with consistent state styling.
              </p>
            </div>

            <div className="grid w-full grid-cols-2 gap-3 text-sm lg:max-w-[28rem] xl:max-w-none xl:grid-cols-4">
              <span className="inline-flex w-full items-center justify-center rounded-full bg-background px-4 py-2 text-foreground shadow-card">
                Total {displayVideos.length}
              </span>
              <StatusBadge
                tone="ready"
                className="w-full justify-center px-4 py-2 normal-case tracking-normal text-sm"
              >
                Ready {readyVideos.length}
              </StatusBadge>
              <StatusBadge
                tone="pending"
                className="w-full justify-center px-4 py-2 normal-case tracking-normal text-sm"
              >
                In pipeline {processingCount}
              </StatusBadge>
              <StatusBadge
                tone="danger"
                className="w-full justify-center px-4 py-2 normal-case tracking-normal text-sm"
              >
                Failed {failedCount}
              </StatusBadge>
            </div>
          </div>

          {errorMessage ? (
            <div className="mt-8 rounded-[1.75rem] border border-danger/20 bg-danger-soft px-5 py-4 text-sm leading-6 text-danger">
              Feed unavailable: {errorMessage}
            </div>
          ) : null}

          {displayVideos.length === 0 ? (
            <div className="mt-8 rounded-[2rem] border border-dashed border-line bg-background px-6 py-12 text-center">
              <h3 className="font-display text-3xl tracking-[-0.03em] text-foreground">
                Nothing in the library yet
              </h3>
              <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-muted sm:text-base">
                Upload a video from the navbar to populate the feed. Once processing finishes, the
                card shifts from pipeline state to a watchable output artifact.
              </p>
            </div>
          ) : (
            <div className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {displayVideos.map((video) => {
                const meta = getVideoStateMeta(video);
                const accentClassName = toneAccentClassNames[meta.tone];
                const storageKey = getVideoStorageKey(video);
                const playable = isPlayableVideo(video);
                const thumbnailUrl = getVideoThumbnailUrl(video);
                const cardContent = (
                  <article
                    className={[
                      "min-w-0 flex h-full flex-col rounded-[1.9rem] border border-line/80 bg-surface-strong p-4 shadow-card transition duration-200",
                      playable
                        ? "group-hover:border-brand/25 group-hover:shadow-panel group-active:border-brand/35"
                        : "",
                    ].join(" ")}
                  >
                    <div
                      className={[
                        "h-1.5 w-24 rounded-full transition-all duration-200",
                        accentClassName,
                        playable ? "group-hover:w-32" : "",
                      ].join(" ")}
                    />
                    <div className="relative mt-4 overflow-hidden rounded-[1.5rem] border border-line/70 bg-media-surface">
                      <div className="absolute inset-0 bg-gradient-to-br from-brand/10 via-white/0 to-media-strong/18" />
                      {playable ? (
                        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-foreground/18 via-transparent to-transparent opacity-70 transition group-hover:opacity-100" />
                      ) : null}
                      <Image
                        src={thumbnailUrl}
                        alt={getVideoTitle(video)}
                        width={360}
                        height={202}
                        className={[
                          "aspect-video w-full object-cover opacity-95 transition duration-300",
                          playable ? "group-hover:scale-[1.03]" : "",
                        ].join(" ")}
                      />
                      <div className="absolute left-3 top-3">
                        <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                      </div>
                      {playable ? (
                        <div className="absolute bottom-3 right-3">
                          {renderPlayAffordance("Watch")}
                        </div>
                      ) : null}
                    </div>

                    <div className="min-w-0 flex flex-1 flex-col px-1 pb-1 pt-5">
                      <p className="line-clamp-2 text-xl font-semibold leading-tight text-foreground">
                        {getVideoTitle(video)}
                      </p>
                      {renderUploaderByline(video, true)}
                      <p className="mt-3 text-sm leading-6 text-muted">{meta.summary}</p>
                      <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted">
                        {getVideoDescription(video)}
                      </p>

                      <div className="mt-auto border-t border-line/70 pt-4">
                        <p
                          className={[
                            "text-sm font-semibold text-foreground transition",
                            playable ? "group-hover:text-brand-ink" : "",
                          ].join(" ")}
                        >
                          {meta.action}
                        </p>
                        {storageKey ? (
                          <p className="mt-2 truncate font-mono text-[11px] text-foreground/60">
                            {getStorageKeyDisplay(storageKey)}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );

                return isPlayableVideo(video) ? (
                  <Link
                    key={getVideoKey(video)}
                    href={{ pathname: "/watch", query: { v: video.filename } }}
                    className="group block cursor-pointer rounded-[1.9rem] transition duration-200 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15 active:scale-[0.985]"
                  >
                    {cardContent}
                  </Link>
                ) : (
                  <div key={getVideoKey(video)} className="cursor-default">
                    {cardContent}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="mt-12">
        <div className="rounded-[2.25rem] border border-line/80 bg-surface px-6 py-8 shadow-panel sm:px-8 sm:py-10 lg:px-10">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-brand-ink">
            Ready for another file
          </p>
          <h2 className="mt-4 max-w-2xl font-display text-3xl tracking-[-0.03em] text-foreground sm:text-4xl">
            Queue the next upload, then come back here to track it.
          </h2>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-muted sm:text-base">
            The upload control resets cleanly now, so you can keep the library open, send another
            file, and watch the next state transition show up without refreshing the page.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="#top"
              className="rounded-full bg-brand px-5 py-3 text-sm font-semibold text-white shadow-card hover:-translate-y-0.5 hover:bg-brand-ink"
            >
              Go to upload controls
            </Link>
            <Link
              href="#library"
              className="rounded-full border border-line-strong bg-surface-strong px-5 py-3 text-sm font-semibold text-foreground shadow-card hover:-translate-y-0.5"
            >
              Browse the feed
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
