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

const pipelineSteps = [
  {
    name: "Authenticate",
    detail: "Firebase Auth gates the upload flow and ties each asset back to a user identity.",
  },
  {
    name: "Issue signed URL",
    detail: "The client requests a short-lived upload URL instead of proxying large files through the app server.",
  },
  {
    name: "Store raw upload",
    detail: "The original object lands in Cloud Storage first so ingest stays cheap, durable, and simple.",
  },
  {
    name: "Publish event",
    detail: "Pub/Sub decouples upload from processing so bursty traffic does not block the web experience.",
  },
  {
    name: "Transcode",
    detail: "Cloud Run workers process the asset with ffmpeg and update state as the job progresses.",
  },
  {
    name: "Serve metadata",
    detail: "Firestore tracks status while the watch page plays the processed output from Cloud Storage.",
  },
];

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

export default async function Home() {
  const { videos, errorMessage } = await loadVideoFeed();
  const displayVideos = [...videos].sort((left, right) => getSortRank(left) - getSortRank(right));
  const readyVideos = displayVideos.filter(isPlayableVideo);
  const processingCount = displayVideos.filter(
    (video) => getVideoState(video) === "processing" || getVideoState(video) === "queued",
  ).length;
  const failedCount = displayVideos.filter((video) => getVideoState(video) === "failed").length;
  const featuredVideo = readyVideos[0] ?? displayVideos[0] ?? null;
  const featuredVideoState = featuredVideo ? getVideoState(featuredVideo) : null;
  const featuredVideoMeta = featuredVideoState ? getVideoStateMeta(featuredVideoState) : null;

  return (
    <main className="mx-auto flex min-h-[calc(100vh-72px)] w-full max-w-[76rem] flex-col px-5 py-6 sm:px-6 lg:px-8">
      <section className="relative overflow-hidden rounded-[2.25rem] border border-line/80 bg-surface px-6 py-8 shadow-panel backdrop-blur-sm sm:px-8 sm:py-10 lg:px-10 lg:py-12">
        <div className="absolute inset-x-0 top-0 h-48 bg-gradient-to-br from-brand/12 via-transparent to-transparent" />
        <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_25rem] lg:items-start">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brand-ink">
              Video Pipeline Demo
            </p>
            <h1 className="mt-4 max-w-3xl font-display text-4xl leading-none tracking-[-0.04em] text-foreground sm:text-5xl lg:text-6xl">
              Upload video, surface processing state, and watch the finished artifact.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-muted sm:text-lg">
              VideoX stays focused on the core loop: auth-gated uploads, signed URLs, async
              transcoding, and metadata-driven playback.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              {featuredVideo && isPlayableVideo(featuredVideo) ? (
                <Link
                  href={{ pathname: "/watch", query: { v: featuredVideo.filename } }}
                  className="rounded-full bg-brand px-5 py-3 text-sm font-semibold text-white shadow-card hover:-translate-y-0.5 hover:bg-brand-ink"
                >
                  Watch Latest Output
                </Link>
              ) : (
                <Link
                  href="#library"
                  className="rounded-full bg-brand px-5 py-3 text-sm font-semibold text-white shadow-card hover:-translate-y-0.5 hover:bg-brand-ink"
                >
                  Browse Library
                </Link>
              )}

              <Link
                href="#architecture"
                className="text-sm font-semibold text-foreground underline decoration-brand/45 decoration-2 underline-offset-6 hover:text-brand-ink"
              >
                See how the pipeline works
              </Link>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              {renderSummaryStat("Ready", readyVideos.length, "text-ready")}
              {renderSummaryStat("In Pipeline", processingCount, "text-pending")}
              {renderSummaryStat("Needs Attention", failedCount, "text-danger")}
            </div>
          </div>

          {featuredVideo ? (
            isPlayableVideo(featuredVideo) ? (
              <Link
                href={{ pathname: "/watch", query: { v: featuredVideo.filename } }}
                className="group block"
              >
                <article className="rounded-[2rem] border border-line/80 bg-surface-strong p-4 shadow-card">
                  <div className="relative overflow-hidden rounded-[1.5rem] border border-line/70 bg-media-surface">
                    <div className="absolute inset-0 bg-gradient-to-br from-brand/12 via-white/0 to-media-strong/18" />
                    <Image
                      src="/thumbnail.svg"
                      alt="Featured video preview"
                      width={420}
                      height={236}
                      className="aspect-video w-full object-cover opacity-95 transition duration-300 group-hover:scale-[1.02]"
                    />
                    <div className="absolute left-3 top-3">
                      <StatusBadge tone={featuredVideoMeta?.tone ?? "neutral"}>
                        {featuredVideoMeta?.label}
                      </StatusBadge>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#20314f]/78 to-transparent px-4 pb-4 pt-10">
                      <p className="text-sm font-medium text-white/72">{featuredVideoMeta?.eyebrow}</p>
                      <p className="mt-1 text-xl font-semibold leading-tight text-white">
                        {getVideoTitle(featuredVideo)}
                      </p>
                    </div>
                  </div>
                  <div className="px-1 pb-1 pt-5">
                    <p className="text-sm leading-6 text-muted">{featuredVideoMeta?.blurb}</p>
                    <div className="mt-4 flex items-center justify-between gap-4 border-t border-line/70 pt-4 text-sm">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
                          Storage key
                        </p>
                        <p className="truncate font-mono text-xs text-foreground/70">
                          {featuredVideo.filename}
                        </p>
                      </div>
                      <p className="font-semibold text-foreground">Open watch page</p>
                    </div>
                  </div>
                </article>
              </Link>
            ) : (
              <article className="rounded-[2rem] border border-line/80 bg-surface-strong p-4 shadow-card">
                <div className="relative overflow-hidden rounded-[1.5rem] border border-line/70 bg-media-surface">
                  <div className="absolute inset-0 bg-gradient-to-br from-brand/12 via-white/0 to-media-strong/18" />
                  <Image
                    src="/thumbnail.svg"
                    alt="Pipeline preview"
                    width={420}
                    height={236}
                    className="aspect-video w-full object-cover opacity-95"
                  />
                  <div className="absolute left-3 top-3">
                    <StatusBadge tone={featuredVideoMeta?.tone ?? "neutral"}>
                      {featuredVideoMeta?.label}
                    </StatusBadge>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#20314f]/78 to-transparent px-4 pb-4 pt-10">
                    <p className="text-sm font-medium text-white/72">{featuredVideoMeta?.eyebrow}</p>
                    <p className="mt-1 text-xl font-semibold leading-tight text-white">
                      {getVideoTitle(featuredVideo)}
                    </p>
                  </div>
                </div>
                <div className="px-1 pb-1 pt-5">
                  <p className="text-sm leading-6 text-muted">{featuredVideoMeta?.blurb}</p>
                  <p className="mt-4 rounded-[1.25rem] bg-background px-4 py-3 text-sm leading-6 text-muted">
                    Status stays visible from upload through playback, including in-flight and
                    failed states.
                  </p>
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
                Sign in from the navbar, upload a file, then return here to watch the raw
                upload move through the pipeline and land in the processed library.
              </p>
            </article>
          )}
        </div>
      </section>

      <section
        id="architecture"
        className="-mt-6 scroll-mt-24 px-2 sm:-mt-8 sm:px-4 lg:px-6"
      >
        <div className="rounded-[2rem] border border-line/80 bg-surface-strong p-6 shadow-panel sm:p-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted">
                Architecture Walkthrough
              </p>
              <h2 className="mt-3 font-display text-3xl tracking-[-0.03em] text-foreground sm:text-4xl">
                A simple pipeline from upload to playback.
              </h2>
              <p className="mt-4 text-sm leading-7 text-muted sm:text-base">
                Each step below maps directly to the services behind the app, from identity and
                storage through processing and delivery.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-line/80 bg-background px-4 py-3 text-sm leading-6 text-muted">
              <span className="font-semibold text-foreground">Phase 2 next:</span> pull workers,
              tighter retry control, and smaller signed URL windows.
            </div>
          </div>

          <ol className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-6">
            {pipelineSteps.map((step, index) => (
              <li
                key={step.name}
                className="rounded-[1.5rem] border border-line/75 bg-background p-4"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand-ink">
                  {index + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold tracking-tight text-foreground">
                  {step.name}
                </h3>
                <p className="mt-3 text-sm leading-6 text-muted">{step.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="library" className="mt-14 scroll-mt-24">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted">
              Upload Library
            </p>
            <h2 className="mt-3 font-display text-3xl tracking-[-0.03em] text-foreground sm:text-4xl">
              A clear view of every upload state.
            </h2>
            <p className="mt-4 text-sm leading-7 text-muted sm:text-base">
              Processed assets are watchable, while in-flight and failed uploads remain visible in
              the same feed.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 text-sm">
            <span className="rounded-full bg-surface-strong px-4 py-2 text-foreground shadow-card">
              Total {displayVideos.length}
            </span>
            <StatusBadge tone="ready" className="px-4 py-2 normal-case tracking-normal text-sm">
              Ready {readyVideos.length}
            </StatusBadge>
            <StatusBadge tone="pending" className="px-4 py-2 normal-case tracking-normal text-sm">
              In pipeline {processingCount}
            </StatusBadge>
            <StatusBadge tone="danger" className="px-4 py-2 normal-case tracking-normal text-sm">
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
          <div className="mt-8 rounded-[2rem] border border-dashed border-line bg-surface px-6 py-12 text-center shadow-card">
            <h3 className="font-display text-3xl tracking-[-0.03em] text-foreground">
              Nothing in the library yet
            </h3>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-muted sm:text-base">
              Upload a video from the navbar to populate the feed. Once processing finishes, the
              card will flip from pipeline state to a watchable output artifact.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {displayVideos.map((video) => {
              const meta = getVideoStateMeta(video);
              const cardContent = (
                <article className="flex h-full flex-col rounded-[1.9rem] border border-line/80 bg-surface-strong p-4 shadow-card">
                  <div className="relative overflow-hidden rounded-[1.5rem] border border-line/70 bg-media-surface">
                    <div className="absolute inset-0 bg-gradient-to-br from-brand/10 via-white/0 to-media-strong/18" />
                    <Image
                      src="/thumbnail.svg"
                      alt="Video thumbnail"
                      width={360}
                      height={202}
                      className="aspect-video w-full object-cover opacity-95"
                    />
                    <div className="absolute left-3 top-3">
                      <StatusBadge tone={meta.tone}>
                        {meta.label}
                      </StatusBadge>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#20314f]/78 to-transparent px-4 pb-4 pt-10">
                      <p className="text-sm font-medium text-white/72">{meta.eyebrow}</p>
                      <p className="mt-1 text-lg font-semibold leading-tight text-white">
                        {getVideoTitle(video)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col gap-4 px-1 pb-1 pt-5">
                    <div>
                      <p className="text-sm leading-6 text-muted">{getVideoDescription(video)}</p>
                    </div>

                    <div className="mt-auto flex items-center justify-between gap-4 border-t border-line/70 pt-4">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
                          Storage key
                        </p>
                        <p className="truncate font-mono text-xs text-foreground/70">
                          {video.filename ?? video.id ?? "metadata pending"}
                        </p>
                      </div>
                      <p className="max-w-[10rem] text-right text-sm font-semibold text-foreground">
                        {meta.action}
                      </p>
                    </div>
                  </div>
                </article>
              );

              return isPlayableVideo(video) ? (
                <Link
                  key={getVideoKey(video)}
                  href={{ pathname: "/watch", query: { v: video.filename } }}
                  className="group block transition hover:-translate-y-1"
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
      </section>
    </main>
  );
}
