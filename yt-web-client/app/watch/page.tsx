import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  PlayIcon,
} from "@heroicons/react/24/outline";
import ReviewPlayer from "./review-player";
import { parseStart } from "@/lib/review";
import StatusBadge from "@/app/ui/status-badge";
import UserAvatar from "@/app/ui/user-avatar";
import { getVideos, type Video } from "@/lib/functions";
import {
  getStorageKeyTitle,
  getVideoCreatedAtLabel,
  getVideoDescription,
  getVideoKey,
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
  searchParams: Promise<{ v?: string | string[]; t?: string | string[] }>;
};

async function loadVideoFeed(): Promise<VideoFeedResult> {
  try {
    return { videos: await getVideos(), errorMessage: null };
  } catch (error) {
    return {
      videos: [],
      errorMessage:
        error instanceof Error ? error.message : "Unable to load videos from Firebase Functions.",
    };
  }
}

function getSortRank(video: Video) {
  const ranks: Record<VideoState, number> = {
    ready: 0,
    processing: 1,
    queued: 2,
    failed: 3,
  };

  return ranks[getVideoState(video)];
}

function EmptyWatchState() {
  return (
    <section className="grid min-h-[65dvh] place-items-center border-b border-line py-16 text-center">
      <div>
        <span className="mx-auto inline-grid size-12 place-items-center rounded-full bg-brand text-white">
          <PlayIcon aria-hidden="true" className="ml-0.5 size-5" strokeWidth={2} />
        </span>
        <p className="mt-6 font-mono text-sm uppercase tracking-wide text-brand-ink">
          Nothing selected
        </p>
        <h1 className="mx-auto mt-4 max-w-[16ch] text-balance text-4xl font-medium tracking-tight sm:text-5xl">
          Choose a finished upload to start watching.
        </h1>
        <p className="mx-auto mt-5 max-w-[48ch] text-pretty text-lg text-muted sm:text-base">
          The library keeps processed work and pipeline state together, so you always know what is
          ready and what is still moving.
        </p>
        <Link
          href="/#library"
          className="mt-8 inline-flex items-center gap-2 rounded-lg bg-brand py-2 pl-3 pr-2.5 text-sm font-medium text-white transition-[scale,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:scale-[0.96]"
        >
          Browse the library
          <ArrowUpRightIcon aria-hidden="true" className="size-4" strokeWidth={2} />
        </Link>
      </div>
    </section>
  );
}

export default async function Watch({ searchParams }: WatchPageProps) {
  const resolvedSearchParams = await searchParams;
  const selectedFilename = (Array.isArray(resolvedSearchParams.v)
    ? resolvedSearchParams.v[0]
    : resolvedSearchParams.v)?.trim() || undefined;
  const start = parseStart(resolvedSearchParams.t);
  const { videos, errorMessage } = await loadVideoFeed();
  const orderedVideos = [...videos].sort((left, right) => getSortRank(left) - getSortRank(right));
  const currentVideo =
    typeof selectedFilename === "string"
      ? orderedVideos.find((video) => video.filename === selectedFilename) ?? null
      : null;
  const relatedVideos = orderedVideos
    .filter(isPlayableVideo)
    .filter((video) => video.filename !== selectedFilename)
    .slice(0, 5);
  const canPlaySelectedVideo =
    typeof selectedFilename === "string" && (!currentVideo || isPlayableVideo(currentVideo));
  const currentMeta = currentVideo ? getVideoStateMeta(currentVideo) : null;
  const title = currentVideo ? getVideoTitle(currentVideo) : getStorageKeyTitle(selectedFilename);
  const description = currentVideo
    ? getVideoDescription(currentVideo)
    : "Video details are unavailable for this link. The player will try the requested file directly.";
  const uploaderName = currentVideo ? getVideoUploaderName(currentVideo) : null;
  const createdAtLabel = currentVideo ? getVideoCreatedAtLabel(currentVideo) : null;

  return (
    <main
      id="main-content"
      className="isolate mx-auto w-full max-w-[90rem] px-4 pb-20 pt-7 sm:px-6 sm:pt-10 lg:px-8"
    >
      <Link
        href="/#library"
        className="inline-flex min-h-10 items-center gap-2 rounded-lg pr-2 text-base text-muted transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:scale-[0.96] sm:text-sm"
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4" strokeWidth={1.5} />
        Back to library
      </Link>

      {typeof selectedFilename !== "string" ? (
        <EmptyWatchState />
      ) : (
        <div className="mt-6 grid gap-12 xl:grid-cols-[minmax(0,1fr)_21rem] xl:gap-8">
          <section className="min-w-0">
            {canPlaySelectedVideo ? (
              <ReviewPlayer
                key={JSON.stringify([selectedFilename, start])}
                filename={selectedFilename}
                title={title}
                start={start}
                poster={currentVideo ? getVideoThumbnailUrl(currentVideo) : "/thumbnail.svg"}
                src={videoPrefix + encodeURIComponent(selectedFilename)}
              />
            ) : (
              <div className="grid aspect-video place-items-center rounded-2xl bg-surface-strong p-8 text-center shadow-card">
                <div>
                  <StatusBadge tone={currentMeta?.tone ?? "neutral"}>
                    {currentMeta?.label ?? "Not ready"}
                  </StatusBadge>
                  <h1 className="mx-auto mt-5 max-w-[22ch] text-balance text-3xl font-medium tracking-tight">
                    This upload does not have a finished output yet.
                  </h1>
                  <p className="mx-auto mt-4 max-w-[52ch] text-pretty text-base text-muted">
                    The player will become available after the worker writes the processed artifact.
                    Its current pipeline state remains visible in the library.
                  </p>
                </div>
              </div>
            )}

            <div className="border-b border-line pb-8 pt-7">
              <div className="flex flex-wrap items-center gap-3">
                <p className="font-mono text-sm uppercase tracking-wide text-brand-ink">
                  Now showing
                </p>
                <StatusBadge tone={currentMeta?.tone ?? "neutral"}>
                  {currentMeta?.label ?? "Direct playback"}
                </StatusBadge>
              </div>

              <h1 className="mt-4 max-w-[24ch] text-balance text-4xl font-medium tracking-tight sm:text-5xl">
                {title}
              </h1>

              <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                {currentVideo && uploaderName ? (
                  <div className="flex min-w-0 items-center gap-3">
                    <UserAvatar
                      displayName={currentVideo.uploaderDisplayName}
                      email={currentVideo.uploaderEmail}
                      photoUrl={currentVideo.uploaderPhotoUrl}
                      className="size-9 border-0 bg-surface-muted text-xs shadow-none sm:size-9"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-base font-medium text-foreground sm:text-sm">
                        {uploaderName}
                      </p>
                      {createdAtLabel ? (
                        <p className="truncate text-base text-muted sm:text-sm">{createdAtLabel}</p>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                <p className="font-mono text-sm text-muted">
                  {canPlaySelectedVideo ? "360P / MP4" : "OUTPUT PENDING"}
                </p>
              </div>
            </div>

            <div className="grid gap-8 py-8 md:grid-cols-[minmax(0,1fr)_16rem]">
              <div>
                <p className="font-mono text-sm uppercase tracking-wide text-muted">About</p>
                <p className="mt-3 max-w-[68ch] text-pretty text-lg text-muted sm:text-base">
                  {description}
                </p>
              </div>

              <details className="group self-start border-t border-line">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3 text-base font-medium text-foreground sm:text-sm">
                  Technical details
                  <span
                    aria-hidden="true"
                    className="text-muted transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <dl className="space-y-4 border-t border-line py-4">
                  <div>
                    <dt className="font-mono text-sm uppercase tracking-wide text-muted">
                      Storage key
                    </dt>
                    <dd className="mt-1 break-all font-mono text-sm text-foreground/70">
                      {selectedFilename}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-sm uppercase tracking-wide text-muted">Source</dt>
                    <dd className="mt-1 text-base text-foreground/70 sm:text-sm">
                      {currentVideo ? "Firestore + Cloud Storage" : "Cloud Storage fallback"}
                    </dd>
                  </div>
                </dl>
              </details>
            </div>

            {!currentVideo ? (
              <div className="border-l-2 border-brand bg-brand-soft px-4 py-3 text-base text-brand-ink sm:text-sm">
                This video is outside the current feed. Playback depends on the linked file remaining available.
              </div>
            ) : null}

            {errorMessage ? (
              <div className="mt-4 border-l-2 border-danger bg-danger-soft px-4 py-3 text-base text-danger sm:text-sm">
                Related metadata unavailable: {errorMessage}
              </div>
            ) : null}
          </section>

          <aside className="min-w-0 xl:pt-1">
            <div className="xl:sticky xl:top-24">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <h2 className="font-mono text-sm uppercase tracking-wide text-muted">Up next</h2>
                <p className="tabular-nums text-sm text-muted">{relatedVideos.length}</p>
              </div>

              {relatedVideos.length === 0 ? (
                <p className="py-6 text-pretty text-base text-muted sm:text-sm">
                  More finished uploads will appear here as the library grows.
                </p>
              ) : (
                <ul role="list" className="divide-y divide-line">
                  {relatedVideos.map((video, index) => {
                    const relatedUploader = getVideoUploaderName(video);
                    const relatedDate = getVideoCreatedAtLabel(video);

                    return (
                      <li key={getVideoKey(video)}>
                        <Link
                          href={{ pathname: "/watch", query: { v: video.filename } }}
                          className="group grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:scale-[0.96]"
                        >
                          <div className="relative aspect-video overflow-hidden rounded-lg bg-media-surface">
                            <Image
                              src={getVideoThumbnailUrl(video)}
                              alt=""
                              fill
                              className="object-cover outline -outline-offset-1 outline-white/10 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-safe:group-hover:scale-[1.025]"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="font-mono text-sm text-brand-ink">
                              {String(index + 1).padStart(2, "0")}
                            </p>
                            <h3 className="mt-1 line-clamp-2 text-balance text-base font-medium text-foreground sm:text-sm">
                              {getVideoTitle(video)}
                            </h3>
                            {relatedUploader || relatedDate ? (
                              <p className="mt-1 truncate text-base text-muted sm:text-sm">
                                {[relatedUploader, relatedDate].filter(Boolean).join(" · ")}
                              </p>
                            ) : null}
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}

              <Link
                href="/#library"
                className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg pr-2 text-base font-medium text-muted transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:scale-[0.96] sm:text-sm"
              >
                View full library
                <ArrowUpRightIcon aria-hidden="true" className="size-4" strokeWidth={2} />
              </Link>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
