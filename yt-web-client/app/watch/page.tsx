import Image from "next/image";
import Link from "next/link";
import StatusBadge from "@/app/ui/status-badge";
import UserAvatar from "@/app/ui/user-avatar";
import { getVideos, type Video } from "@/lib/functions";
import {
  getVideoCreatedAtLabel,
  getVideoDescription,
  getVideoKey,
  getStorageKeyTitle,
  getVideoState,
  getVideoStateMeta,
  getVideoThumbnailUrl,
  getVideoTitle,
  getVideoUploaderName,
  isPlayableVideo,
  type VideoState,
} from "@/lib/video-presentation";

export const dynamic = "force-dynamic";

const processedVideoBucketName =
  process.env.NEXT_PUBLIC_PROCESSED_VIDEO_BUCKET || "tpl-processed-videos";
const videoPrefix = `https://storage.googleapis.com/${processedVideoBucketName}/`;

type VideoFeedResult = {
  videos: Video[];
  errorMessage: string | null;
};

type WatchPageProps = {
  searchParams: Promise<{
    v?: string | string[] | undefined;
  }>;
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

function renderPlayAffordance(label: string) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/75 bg-white/92 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-foreground shadow-card">
      <span className="play-circle-pulse inline-flex h-[1.125rem] w-[1.125rem] items-center justify-center rounded-full bg-brand text-white">
        <svg
          aria-hidden="true"
          viewBox="0 0 12 12"
          className="h-2 w-2 translate-x-[0.5px] fill-current"
        >
          <path d="M3 2.3v7.4L9 6 3 2.3Z" />
        </svg>
      </span>
      {label}
    </span>
  );
}

export default async function Watch({ searchParams }: WatchPageProps) {
  const resolvedSearchParams = await searchParams;
  const selectedFilename = Array.isArray(resolvedSearchParams.v)
    ? resolvedSearchParams.v[0]
    : resolvedSearchParams.v;
  const { videos, errorMessage } = await loadVideoFeed();
  const orderedVideos = [...videos].sort((left, right) => getSortRank(left) - getSortRank(right));
  const currentVideo =
    typeof selectedFilename === "string"
      ? orderedVideos.find((video) => video.filename === selectedFilename) ?? null
      : null;
  const currentVideoMeta = currentVideo ? getVideoStateMeta(currentVideo) : null;
  const relatedVideos = orderedVideos
    .filter(isPlayableVideo)
    .filter((video) => video.filename !== selectedFilename)
    .slice(0, 4);
  const canPlaySelectedVideo =
    typeof selectedFilename === "string" && (!currentVideo || isPlayableVideo(currentVideo));
  const title = currentVideo ? getVideoTitle(currentVideo) : getStorageKeyTitle(selectedFilename);
  const description = currentVideo
    ? getVideoDescription(currentVideo)
    : "Metadata was not found for this storage key, but the page can still attempt to stream the processed object directly from Cloud Storage.";
  const stateTone = currentVideoMeta?.tone ?? "neutral";
  const stateLabel = currentVideoMeta?.label ?? "Direct playback";
  const currentThumbnailUrl = currentVideo ? getVideoThumbnailUrl(currentVideo) : "/thumbnail.svg";
  const currentUploaderName = currentVideo ? getVideoUploaderName(currentVideo) : null;
  const currentCreatedAtLabel = currentVideo ? getVideoCreatedAtLabel(currentVideo) : null;
  const qualityLabel = canPlaySelectedVideo ? "360p" : "Pending";
  const formatLabel = canPlaySelectedVideo ? "MP4" : "\u2014";
  const stateSummary =
    currentVideoMeta?.summary ??
    "The player is attempting playback from a known processed storage key.";

  return (
    <main
      id="top"
      className="mx-auto flex min-h-[calc(100vh-72px)] w-full max-w-[76rem] flex-col px-5 pt-20 pb-16 sm:px-6 lg:px-8"
    >
      <Link
        href="/#library"
        className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-foreground"
      >
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
          <path
            fillRule="evenodd"
            d="M17 10a.75.75 0 0 1-.75.75H5.612l4.158 3.96a.75.75 0 1 1-1.04 1.08l-5.5-5.25a.75.75 0 0 1 0-1.08l5.5-5.25a.75.75 0 1 1 1.04 1.08L5.612 9.25H16.25A.75.75 0 0 1 17 10Z"
            clipRule="evenodd"
          />
        </svg>
        Back to library
      </Link>

      {typeof selectedFilename !== "string" ? (
        <section className="mt-6 rounded-[2.25rem] border border-dashed border-line bg-surface px-6 py-12 text-center shadow-panel sm:px-10">
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-brand-soft">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-10 w-10 text-brand">
              <path
                d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14Z"
                fill="currentColor"
                opacity="0.2"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brand-ink">
            Watch Page
          </p>
          <h1 className="mt-4 font-display text-4xl tracking-[-0.04em] text-foreground sm:text-5xl">
            Select an upload from the library first.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted">
            This screen is meant to play the processed artifact while keeping the status and
            metadata close by. Start from the home feed so the route includes a video id.
          </p>
          <Link
            href="/#library"
            className="mt-8 inline-flex rounded-full bg-brand px-5 py-3 text-sm font-semibold text-white shadow-card hover:-translate-y-0.5 hover:bg-brand-ink"
          >
            Return to library
          </Link>
        </section>
      ) : (
        <section className="mt-6 grid gap-10 xl:grid-cols-[minmax(0,1.55fr)_21rem]">
          <div className="min-w-0">
            {canPlaySelectedVideo ? (
              <article className="overflow-hidden rounded-[2rem] bg-surface-strong shadow-panel">
                <div className="bg-media-surface">
                  <video
                    controls
                    poster={currentThumbnailUrl}
                    src={videoPrefix + selectedFilename}
                    className="aspect-video w-full bg-black"
                  />
                </div>
              </article>
            ) : (
              <article className="rounded-[2rem] bg-surface-strong p-6 shadow-panel">
                <StatusBadge tone={stateTone}>{stateLabel}</StatusBadge>
                <h1 className="mt-4 font-display text-3xl tracking-[-0.03em] text-foreground">
                  This upload does not have a processed output yet.
                </h1>
                <p className="mt-4 text-sm leading-relaxed text-muted sm:text-base">
                  The player stays unavailable until the worker produces a finished artifact. The
                  page still keeps the status and metadata visible so you can tell whether the
                  upload is processing, queued, or failed.
                </p>
              </article>
            )}

            <div className="mt-6">
              <div className="flex flex-wrap items-center gap-3">
                <StatusBadge tone={stateTone}>{stateLabel}</StatusBadge>
                <p className="text-xs text-muted">{stateSummary}</p>
              </div>

              <h1 className="mt-4 max-w-3xl font-display text-3xl leading-tight tracking-[-0.03em] text-foreground sm:text-4xl">
                {title}
              </h1>

              {currentVideo && currentUploaderName ? (
                <div className="mt-5 flex items-center gap-3">
                  <UserAvatar
                    displayName={currentVideo.uploaderDisplayName}
                    email={currentVideo.uploaderEmail}
                    photoUrl={currentVideo.uploaderPhotoUrl}
                    className="h-10 w-10 border-line/60 bg-background text-xs shadow-none"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-foreground">
                      {currentUploaderName}
                    </p>
                    {currentCreatedAtLabel ? (
                      <p className="truncate text-sm text-muted">{currentCreatedAtLabel}</p>
                    ) : null}
                  </div>
                </div>
              ) : currentCreatedAtLabel ? (
                <p className="mt-5 text-sm text-muted">{currentCreatedAtLabel}</p>
              ) : null}

              <div className="mt-6 rounded-[1.5rem] bg-background/85 px-5 py-5">
                <dl className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                      Uploaded
                    </dt>
                    <dd className="mt-2 text-sm font-semibold text-foreground">
                      {currentCreatedAtLabel ?? "Date unavailable"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                      Quality
                    </dt>
                    <dd className="mt-2 text-sm font-semibold text-foreground">
                      {qualityLabel}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                      Format
                    </dt>
                    <dd className="mt-2 text-sm font-semibold text-foreground">{formatLabel}</dd>
                  </div>
                </dl>
              </div>

              <details className="mt-4 rounded-[1.5rem] bg-background/60 px-5 py-4">
                <summary className="cursor-pointer select-none text-[11px] font-semibold uppercase tracking-[0.18em] text-muted hover:text-foreground">
                  Technical details
                </summary>
                <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                      Storage key
                    </dt>
                    <dd className="mt-2 break-all font-mono text-[12px] leading-5 text-foreground/65">
                      {selectedFilename}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                      Metadata source
                    </dt>
                    <dd className="mt-2 text-sm text-foreground/65">
                      {currentVideo ? "Firestore document" : "Storage fallback"}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                      Delivery
                    </dt>
                    <dd className="mt-2 text-sm text-foreground/65">
                      {canPlaySelectedVideo
                        ? "Processed object from Cloud\u00a0Storage"
                        : "Processed output is not ready yet"}
                    </dd>
                  </div>
                </dl>
              </details>

              <p className="mt-5 max-w-4xl text-sm leading-relaxed text-muted sm:text-base">
                {description}
              </p>
            </div>

            {!currentVideo ? (
              <div className="mt-6 rounded-[1.5rem] bg-brand-soft px-5 py-4 text-sm leading-6 text-brand-ink">
                Playback can still be attempted from a known storage key even when the richer feed
                metadata is unavailable.
              </div>
            ) : null}

            {errorMessage ? (
              <div className="mt-6 rounded-[1.5rem] bg-danger-soft px-5 py-4 text-sm leading-6 text-danger">
                Related metadata unavailable: {errorMessage}
              </div>
            ) : null}

          </div>

          <aside className="min-w-0 xl:pt-2">
            <div className="xl:sticky xl:top-24">
              <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-muted">
                Related
              </h2>

              {relatedVideos.length === 0 ? (
                <div className="mt-4 rounded-[1.5rem] bg-surface-muted px-4 py-4 text-sm leading-6 text-muted">
                  More processed uploads will appear here as the library fills out.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {relatedVideos.map((video) => {
                    const uploaderName = getVideoUploaderName(video);
                    const createdAtLabel = getVideoCreatedAtLabel(video);
                    const thumbnailUrl = getVideoThumbnailUrl(video);

                    return (
                      <Link
                        key={getVideoKey(video)}
                        href={{ pathname: "/watch", query: { v: video.filename } }}
                        className="group flex gap-4 rounded-[1.4rem] p-2 transition duration-200 hover:bg-surface focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15 active:scale-[0.985]"
                      >
                        <div className="relative w-36 shrink-0 overflow-hidden rounded-[1rem] bg-media-surface shadow-sm">
                          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-foreground/18 via-transparent to-transparent opacity-0 transition group-hover:opacity-100" />
                          <Image
                            src={thumbnailUrl}
                            alt={getVideoTitle(video)}
                            width={144}
                            height={81}
                            className="aspect-video h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                          />
                          <div className="absolute bottom-2 right-2 opacity-0 transition group-hover:opacity-100">
                            {renderPlayAffordance("Watch")}
                          </div>
                        </div>

                        <div className="min-w-0">
                          <p className="line-clamp-2 text-sm font-semibold leading-6 text-foreground">
                            {getVideoTitle(video)}
                          </p>
                          {uploaderName || createdAtLabel ? (
                            <p className="mt-1 truncate text-sm text-muted">
                              {[uploaderName, createdAtLabel].filter(Boolean).join(" \u2022 ")}
                            </p>
                          ) : null}
                          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">
                            {getVideoDescription(video)}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}

              <Link
                href="/#library"
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-foreground"
              >
                View the full library
                <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5">
                  <path
                    fillRule="evenodd"
                    d="M3 10a.75.75 0 0 1 .75-.75h10.638l-3.96-4.158a.75.75 0 1 1 1.08-1.04l5.25 5.5a.75.75 0 0 1 0 1.08l-5.25 5.5a.75.75 0 1 1-1.08-1.04l3.96-4.158H3.75A.75.75 0 0 1 3 10Z"
                    clipRule="evenodd"
                  />
                </svg>
              </Link>
            </div>
          </aside>
        </section>
      )}
    </main>
  );
}
