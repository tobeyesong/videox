import Image from "next/image";
import Link from "next/link";
import StatusBadge from "@/app/ui/status-badge";
import UserAvatar from "@/app/ui/user-avatar";
import { getVideos, type Video } from "@/lib/functions";
import {
  getVideoCreatedAtLabel,
  getVideoDescription,
  getVideoKey,
  getStorageKeyDisplay,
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
      <span className="inline-flex h-[1.125rem] w-[1.125rem] items-center justify-center rounded-full bg-brand text-white">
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
  const deliveryLabel = canPlaySelectedVideo
    ? "Processed object from Cloud\u00a0Storage"
    : "Processed output is not ready yet";
  const metadataSourceLabel = currentVideo ? "Firestore document" : "Storage fallback";
  const stateSummary =
    currentVideoMeta?.summary ??
    "The player is attempting playback from a known processed storage key.";

  return (
    <main
      id="top"
      className="mx-auto flex min-h-[calc(100vh-72px)] w-full max-w-[76rem] flex-col px-5 py-6 pb-16 sm:px-6 lg:px-8"
    >
      <Link
        href="/#library"
        className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-foreground"
      >
        Back to library
      </Link>

      {typeof selectedFilename !== "string" ? (
        <section className="mt-6 rounded-[2.25rem] border border-dashed border-line bg-surface px-6 py-12 text-center shadow-panel sm:px-10">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brand-ink">
            Watch Page
          </p>
          <h1 className="mt-4 font-display text-4xl tracking-[-0.04em] text-foreground sm:text-5xl">
            Select an upload from the library first.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-muted">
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
              <article className="overflow-hidden rounded-[2rem] border border-line/80 bg-surface-strong shadow-panel">
                <div className="border-b border-line/70 bg-media-surface">
                  <video
                    controls
                    poster={currentThumbnailUrl}
                    src={videoPrefix + selectedFilename}
                    className="aspect-video w-full bg-black"
                  />
                </div>
              </article>
            ) : (
              <article className="rounded-[2rem] border border-line/80 bg-surface-strong p-6 shadow-panel">
                <StatusBadge tone={stateTone}>{stateLabel}</StatusBadge>
                <h1 className="mt-4 font-display text-3xl tracking-[-0.03em] text-foreground">
                  This upload does not have a processed output yet.
                </h1>
                <p className="mt-4 text-sm leading-7 text-muted sm:text-base">
                  The player stays unavailable until the worker produces a finished artifact. The
                  page still keeps the status and metadata visible so you can tell whether the
                  upload is processing, queued, or failed.
                </p>
              </article>
            )}

            <div className="mt-6">
              <div className="flex flex-wrap items-center gap-3">
                <StatusBadge tone={stateTone}>{stateLabel}</StatusBadge>
                <p className="text-sm text-muted">{stateSummary}</p>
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

              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted">
                <span>{currentVideo ? "Processed output" : "Storage fallback"}</span>
                <span className="hidden text-line-strong sm:inline">•</span>
                <span>{currentVideo ? "Metadata loaded from Firestore" : "Metadata unavailable"}</span>
              </div>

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
                      Metadata
                    </dt>
                    <dd className="mt-2 text-sm font-semibold text-foreground">
                      {metadataSourceLabel}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                      Delivery
                    </dt>
                    <dd className="mt-2 text-sm font-semibold text-foreground">{deliveryLabel}</dd>
                  </div>
                </dl>

                <div className="mt-4 border-t border-line/60 pt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                    Storage key
                  </p>
                  <p className="mt-2 break-all font-mono text-[12px] leading-5 text-foreground/65">
                    {selectedFilename}
                  </p>
                </div>
              </div>

              <p className="mt-5 max-w-4xl text-sm leading-7 text-muted sm:text-base">
                {description}
              </p>
            </div>

            {!currentVideo ? (
              <div className="mt-6 rounded-[1.5rem] border border-brand/20 bg-brand-soft px-5 py-4 text-sm leading-6 text-brand-ink">
                Playback can still be attempted from a known storage key even when the richer feed
                metadata is unavailable.
              </div>
            ) : null}

            {errorMessage ? (
              <div className="mt-6 rounded-[1.5rem] border border-danger/20 bg-danger-soft px-5 py-4 text-sm leading-6 text-danger">
                Related metadata unavailable: {errorMessage}
              </div>
            ) : null}

          </div>

          <aside className="min-w-0 xl:pt-2">
            <div className="xl:sticky xl:top-24">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted">
                More Uploads
              </p>
              <h2 className="mt-3 font-display text-3xl tracking-[-0.03em] text-foreground">
                Keep browsing the library.
              </h2>
              <p className="mt-4 text-sm leading-7 text-muted">
                Related uploads stay visually quiet so the player remains the main focus on the
                page.
              </p>

              {relatedVideos.length === 0 ? (
                <div className="mt-6 rounded-[1.5rem] bg-surface-muted px-4 py-4 text-sm leading-6 text-muted">
                  More processed uploads will appear here as the library fills out.
                </div>
              ) : (
                <div className="mt-6 space-y-3">
                  {relatedVideos.map((video) => {
                    const storageLabel = getStorageKeyDisplay(video.filename ?? video.id);
                    const uploaderName = getVideoUploaderName(video);
                    const createdAtLabel = getVideoCreatedAtLabel(video);
                    const thumbnailUrl = getVideoThumbnailUrl(video);

                    return (
                      <Link
                        key={getVideoKey(video)}
                        href={{ pathname: "/watch", query: { v: video.filename } }}
                        className="group flex gap-4 rounded-[1.4rem] border border-transparent p-2 transition duration-200 hover:border-brand/20 hover:bg-surface focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15 active:scale-[0.985]"
                      >
                        <div className="relative w-36 shrink-0 overflow-hidden rounded-[1rem] border border-line/70 bg-media-surface">
                          <div className="absolute inset-0 bg-gradient-to-br from-brand/10 via-white/0 to-media-strong/18" />
                          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-foreground/18 via-transparent to-transparent opacity-70 transition group-hover:opacity-100" />
                          <Image
                            src={thumbnailUrl}
                            alt={getVideoTitle(video)}
                            width={144}
                            height={81}
                            className="aspect-video h-full w-full object-cover opacity-95 transition duration-300 group-hover:scale-[1.03]"
                          />
                          <div className="absolute bottom-2 right-2">
                            {renderPlayAffordance("Watch")}
                          </div>
                        </div>

                        <div className="min-w-0">
                          <p className="line-clamp-2 text-sm font-semibold leading-6 text-foreground">
                            {getVideoTitle(video)}
                          </p>
                          {uploaderName || createdAtLabel ? (
                            <p className="mt-1 truncate text-sm text-muted">
                              {[uploaderName, createdAtLabel].filter(Boolean).join(" • ")}
                            </p>
                          ) : null}
                          <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted">
                            {getVideoDescription(video)}
                          </p>
                          {storageLabel ? (
                            <p className="mt-2 truncate font-mono text-[11px] text-foreground/55">
                              {storageLabel}
                            </p>
                          ) : null}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}

              <Link
                href="/#library"
                className="mt-6 inline-flex text-sm font-semibold text-muted hover:text-foreground"
              >
                View the full library
              </Link>
            </div>
          </aside>
        </section>
      )}
    </main>
  );
}
