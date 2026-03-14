import Image from "next/image";
import Link from "next/link";
import StatusBadge from "@/app/ui/status-badge";
import { getVideos, type Video } from "@/lib/functions";
import {
  getVideoDescription,
  getVideoKey,
  getVideoState,
  getVideoStateMeta,
  getVideoTitle,
  isPlayableVideo,
  type VideoState,
} from "@/lib/video-presentation";

export const dynamic = "force-dynamic";

const videoPrefix = "https://storage.googleapis.com/tpl-processed-videos/";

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
  const currentVideoState =
    typeof selectedFilename === "string"
      ? currentVideo
        ? getVideoState(currentVideo)
        : "ready"
      : null;
  const currentVideoMeta = currentVideoState ? getVideoStateMeta(currentVideoState) : null;
  const relatedVideos = orderedVideos
    .filter(isPlayableVideo)
    .filter((video) => video.filename !== selectedFilename)
    .slice(0, 4);
  const canPlaySelectedVideo =
    typeof selectedFilename === "string" && (!currentVideo || isPlayableVideo(currentVideo));
  const title = currentVideo ? getVideoTitle(currentVideo) : selectedFilename ?? "Watch output";
  const description = currentVideo
    ? getVideoDescription(currentVideo)
    : "Metadata was not found for this storage key, but the page can still attempt to stream the processed object directly from Cloud Storage.";

  return (
    <main className="mx-auto flex min-h-[calc(100vh-72px)] w-full max-w-[76rem] flex-col px-5 py-6 sm:px-6 lg:px-8">
      <Link
        href="/"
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
            This page is meant to show the finished output artifact plus the metadata and
            processing context behind it. Start from the home feed so the route has a video id.
          </p>
          <Link
            href="/"
            className="mt-8 inline-flex rounded-full bg-brand px-5 py-3 text-sm font-semibold text-white shadow-card hover:-translate-y-0.5 hover:bg-brand-ink"
          >
            Return to home
          </Link>
        </section>
      ) : (
        <>
          <section className="mt-6 rounded-[2.25rem] border border-line/80 bg-surface px-6 py-8 shadow-panel sm:px-8 sm:py-10 lg:px-10">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-3xl">
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brand-ink">
                  Watch Output
                </p>
                <h1 className="mt-4 font-display text-4xl leading-none tracking-[-0.04em] text-foreground sm:text-5xl">
                  {title}
                </h1>
                <p className="mt-5 text-base leading-7 text-muted sm:text-lg">{description}</p>
              </div>

              <div className="w-full max-w-sm rounded-[1.6rem] border border-line/80 bg-surface-strong p-5 shadow-card">
                <div className="flex items-center gap-3">
                  <StatusBadge tone={currentVideoMeta?.tone ?? "neutral"}>
                    {currentVideoMeta?.label ?? "Direct playback"}
                  </StatusBadge>
                  <span className="text-sm text-muted">
                    {currentVideoMeta?.summary ?? "Resolved from the storage key in the URL."}
                  </span>
                </div>

                <div className="mt-5 grid gap-4 text-sm">
                  <div className="rounded-[1.2rem] bg-background px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
                      Delivery
                    </p>
                    <p className="mt-2 font-medium text-foreground">Processed object from Cloud Storage</p>
                  </div>
                  <div className="rounded-[1.2rem] bg-background px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
                      Metadata
                    </p>
                    <p className="mt-2 font-medium text-foreground">
                      {currentVideo ? "Loaded from Firestore-backed feed" : "Metadata unavailable"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {!currentVideo ? (
              <div className="mt-6 rounded-[1.5rem] border border-brand/20 bg-brand-soft px-5 py-4 text-sm leading-6 text-brand-ink">
                Playback can still be attempted from a known storage key even when richer
                metadata is unavailable.
              </div>
            ) : null}

            {errorMessage ? (
              <div className="mt-6 rounded-[1.5rem] border border-danger/20 bg-danger-soft px-5 py-4 text-sm leading-6 text-danger">
                Related metadata unavailable: {errorMessage}
              </div>
            ) : null}
          </section>

          <section className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_22rem]">
            <div className="space-y-6">
              {canPlaySelectedVideo ? (
                <article className="overflow-hidden rounded-[2rem] border border-line/80 bg-surface-strong shadow-panel">
                  <div className="border-b border-line/70 bg-media-surface">
                    <video
                      controls
                      src={videoPrefix + selectedFilename}
                      className="aspect-video w-full bg-black"
                    />
                  </div>
                  <div className="grid gap-5 px-6 py-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.26em] text-muted">
                        Playback Context
                      </p>
                      <h2 className="mt-3 font-display text-3xl tracking-[-0.03em] text-foreground">
                        Final artifact, not just a raw upload.
                      </h2>
                      <p className="mt-4 text-sm leading-7 text-muted sm:text-base">
                        This screen plays the processed object after upload, processing, and
                        metadata updates have completed.
                      </p>
                    </div>

                    <div className="rounded-[1.5rem] border border-line/75 bg-background p-5">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
                        Source key
                      </p>
                      <p className="mt-3 break-all font-mono text-xs leading-6 text-foreground/75">
                        {selectedFilename}
                      </p>
                    </div>
                  </div>
                </article>
              ) : (
                <article className="rounded-[2rem] border border-line/80 bg-surface-strong p-6 shadow-panel">
                  <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted">
                    Playback unavailable
                  </p>
                  <h2 className="mt-4 font-display text-3xl tracking-[-0.03em] text-foreground">
                    This upload does not have a processed output yet.
                  </h2>
                  <p className="mt-4 text-sm leading-7 text-muted sm:text-base">
                    The player stays unavailable until a processed output is ready.
                  </p>
                </article>
              )}

              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <article className="rounded-[2rem] border border-line/80 bg-surface-strong p-6 shadow-card sm:p-7">
                  <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted">
                    Built Around The Core Flow
                  </p>
                  <h2 className="mt-3 font-display text-3xl tracking-[-0.03em] text-foreground">
                    Watch the output with the right context.
                  </h2>
                  <p className="mt-4 text-sm leading-7 text-muted sm:text-base">
                    Instead of recreating every YouTube surface, this page stays focused on
                    playback, metadata, and related uploads.
                  </p>
                </article>

                <aside className="rounded-[2rem] border border-line/80 bg-surface-strong p-6 shadow-card">
                  <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted">
                    Delivery Summary
                  </p>
                  <dl className="mt-5 space-y-4 text-sm">
                    <div>
                      <dt className="text-muted">Status</dt>
                      <dd className="mt-1 font-medium text-foreground">
                        {currentVideoMeta?.label ?? "Direct playback"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Storage</dt>
                      <dd className="mt-1 font-medium text-foreground">Public processed bucket</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Processing</dt>
                      <dd className="mt-1 font-medium text-foreground">Cloud Run + ffmpeg</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Metadata source</dt>
                      <dd className="mt-1 font-medium text-foreground">
                        {currentVideo ? "Firestore document" : "URL only"}
                      </dd>
                    </div>
                  </dl>
                </aside>
              </div>

            </div>

            <aside className="space-y-6">
              <article className="rounded-[2rem] border border-line/80 bg-surface-strong p-6 shadow-card">
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted">
                  Phase 2 Focus
                </p>
                <h2 className="mt-3 font-display text-3xl tracking-[-0.03em] text-foreground">
                  Reliability hardening comes next.
                </h2>
                <p className="mt-4 text-sm leading-7 text-muted">
                  The next iteration is about moving from push to pull workers, controlling retry
                  budgets more explicitly, and tightening the signed URL window.
                </p>
              </article>

              <article className="rounded-[2rem] border border-line/80 bg-surface-strong p-6 shadow-card">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted">
                      More Uploads
                    </p>
                    <h2 className="mt-3 font-display text-3xl tracking-[-0.03em] text-foreground">
                      Keep browsing the library.
                    </h2>
                  </div>
                  <Link href="/" className="text-sm font-semibold text-muted hover:text-foreground">
                    View all
                  </Link>
                </div>

                {relatedVideos.length === 0 ? (
                  <p className="mt-5 text-sm leading-7 text-muted">
                    More processed uploads will appear here as the pipeline fills out.
                  </p>
                ) : (
                  <div className="mt-5 space-y-4">
                    {relatedVideos.map((video) => (
                      <Link
                        key={getVideoKey(video)}
                        href={{ pathname: "/watch", query: { v: video.filename } }}
                        className="group flex gap-4 rounded-[1.4rem] border border-line/75 bg-background p-3 hover:-translate-y-0.5"
                      >
                        <div className="relative w-36 shrink-0 overflow-hidden rounded-[1rem] border border-line/70 bg-media-surface">
                          <div className="absolute inset-0 bg-gradient-to-br from-brand/10 via-white/0 to-media-strong/18" />
                          <Image
                            src="/thumbnail.svg"
                            alt="Related video thumbnail"
                            width={144}
                            height={81}
                            className="aspect-video h-full w-full object-cover opacity-95"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold leading-6 text-foreground">
                            {getVideoTitle(video)}
                          </p>
                          <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted">
                            {getVideoDescription(video)}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </article>
            </aside>
          </section>
        </>
      )}
    </main>
  );
}
