import Image from "next/image";
import Link from "next/link";
import Library from "@/app/ui/library";
import StatusBadge, { type StatusTone } from "@/app/ui/status-badge";
import UserAvatar from "@/app/ui/user-avatar";
import { getVideos, type Video } from "@/lib/functions";
import {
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

type VideoFeedResult = {
  videos: Video[];
  errorMessage: string | null;
};

const toneBarClassNames: Record<StatusTone, string> = {
  brand: "bg-brand",
  ready: "bg-ready",
  pending: "bg-pending",
  danger: "bg-danger",
  neutral: "bg-line-strong",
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

function PlayMark({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={[
        "play-circle-pulse inline-grid place-items-center rounded-full bg-brand text-white",
        compact ? "size-8" : "size-11",
      ].join(" ")}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 12 12"
        className={[
          "translate-x-px fill-current",
          compact ? "size-3" : "size-4",
        ].join(" ")}
      >
        <path d="M3 2.3v7.4L9 6 3 2.3Z" />
      </svg>
    </span>
  );
}

function Byline({ video }: { video: Video }) {
  const uploaderName = getVideoUploaderName(video);
  const createdAtLabel = getVideoCreatedAtLabel(video);

  if (!uploaderName && !createdAtLabel) {
    return null;
  }

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {uploaderName ? (
        <UserAvatar
          displayName={video.uploaderDisplayName}
          email={video.uploaderEmail}
          photoUrl={video.uploaderPhotoUrl}
          className="size-7 border-0 bg-surface-muted text-[0.625rem] shadow-none sm:size-7"
        />
      ) : null}
      <p className="truncate text-base text-muted sm:text-sm">
        {[uploaderName, createdAtLabel].filter(Boolean).join(" · ")}
      </p>
    </div>
  );
}

function Metric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: StatusTone;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line py-3">
      <p className="text-base text-muted sm:text-sm">{label}</p>
      <div className="flex items-center gap-2">
        <span className={`size-1.5 rounded-full ${toneBarClassNames[tone]}`} aria-hidden="true" />
        <p className="tabular-nums text-base font-medium text-foreground sm:text-sm">{value}</p>
      </div>
    </div>
  );
}

export default async function Home() {
  const { videos, errorMessage } = await loadVideoFeed();
  const displayVideos = [...videos].sort((left, right) => getSortRank(left) - getSortRank(right));
  const readyVideos = displayVideos.filter(isPlayableVideo);
  const processingCount = displayVideos.filter((video) =>
    ["processing", "queued"].includes(getVideoState(video)),
  ).length;
  const failedCount = displayVideos.filter((video) => getVideoState(video) === "failed").length;
  const featuredVideo = readyVideos[0] ?? displayVideos[0] ?? null;
  const featuredPlayable = featuredVideo ? isPlayableVideo(featuredVideo) : false;
  const featuredMeta = featuredVideo ? getVideoStateMeta(featuredVideo) : null;

  return (
    <main
      id="main-content"
      className="isolate mx-auto w-full max-w-[90rem] px-4 pb-20 pt-8 sm:px-6 sm:pt-12 lg:px-8 lg:pt-16"
    >
      <section className="grid gap-10 border-b border-line pb-14 lg:grid-cols-[minmax(0,0.8fr)_minmax(32rem,1.2fr)] lg:items-end lg:gap-16 lg:pb-20">
        <div className="flex min-w-0 flex-col justify-between">
          <div>
            <p className="font-mono text-sm uppercase tracking-wide text-brand-ink">
              Video infrastructure / 01
            </p>
            <h1 className="mt-5 max-w-[14ch] text-balance text-5xl font-medium tracking-tight text-foreground sm:text-6xl lg:text-7xl">
              From raw file to ready-to-watch.
            </h1>
            <p className="mt-6 max-w-[52ch] text-pretty text-lg text-muted sm:text-base">
              Upload a video, follow its progress, and review the finished cut. Save timecoded
              notes or send a link that starts at the exact moment you choose.
            </p>
          </div>

          <div className="mt-10 max-w-md">
            <Metric label="Ready to watch" value={readyVideos.length} tone="ready" />
            <Metric label="Moving through pipeline" value={processingCount} tone="pending" />
            <Metric label="Needs attention" value={failedCount} tone="danger" />
          </div>
        </div>

        <div className="min-w-0">
          {featuredVideo ? (
            <div className="rounded-[1.5rem] bg-surface-strong p-2 shadow-card">
              {featuredPlayable ? (
                <Link
                  href={{ pathname: "/watch", query: { v: featuredVideo.filename } }}
                  className="group relative block overflow-hidden rounded-2xl bg-media-surface focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand active:scale-[0.96]"
                >
                  <Image
                    src={getVideoThumbnailUrl(featuredVideo)}
                    alt={getVideoTitle(featuredVideo)}
                    width={960}
                    height={540}
                    priority
                    className="aspect-video w-full object-cover outline -outline-offset-1 outline-white/10 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-safe:group-hover:scale-[1.015]"
                  />
                  <span className="absolute inset-0 bg-linear-to-t from-black/80 via-black/5 to-transparent" />
                  <span className="absolute bottom-4 left-4 sm:bottom-6 sm:left-6">
                    <PlayMark />
                  </span>
                  <span className="absolute right-4 top-4 sm:right-6 sm:top-6">
                    <StatusBadge tone={featuredMeta?.tone ?? "neutral"}>
                      {featuredMeta?.label ?? "Featured"}
                    </StatusBadge>
                  </span>
                  <span className="absolute bottom-4 left-20 right-4 sm:bottom-6 sm:left-24 sm:right-6">
                    <span className="line-clamp-1 text-xl font-medium tracking-tight text-white sm:text-2xl">
                      {getVideoTitle(featuredVideo)}
                    </span>
                  </span>
                </Link>
              ) : (
                <div className="relative overflow-hidden rounded-2xl bg-media-surface">
                  <Image
                    src={getVideoThumbnailUrl(featuredVideo)}
                    alt={getVideoTitle(featuredVideo)}
                    width={960}
                    height={540}
                    priority
                    className="aspect-video w-full object-cover opacity-60 outline -outline-offset-1 outline-white/10"
                  />
                  <span className="absolute left-4 top-4 sm:left-6 sm:top-6">
                    <StatusBadge tone={featuredMeta?.tone ?? "neutral"}>
                      {featuredMeta?.label ?? "In pipeline"}
                    </StatusBadge>
                  </span>
                </div>
              )}

              <div className="flex flex-col gap-4 px-2 pb-2 pt-5 sm:flex-row sm:items-end sm:justify-between sm:px-4 sm:pb-4">
                <div className="min-w-0">
                  <p className="font-mono text-sm uppercase tracking-wide text-muted">
                    Latest output
                  </p>
                  <p className="mt-2 line-clamp-2 text-pretty text-lg text-muted sm:text-base">
                    {getVideoDescription(featuredVideo)}
                  </p>
                </div>
                <Byline video={featuredVideo} />
              </div>
            </div>
          ) : (
            <div className="grid min-h-80 place-items-center rounded-[1.5rem] bg-surface-strong p-8 text-center shadow-card">
              <div>
                <p className="font-mono text-sm uppercase tracking-wide text-brand-ink">
                  {errorMessage ? "Feed unavailable" : "Awaiting first upload"}
                </p>
                <h2 className="mt-4 text-balance text-3xl font-medium tracking-tight">
                  {errorMessage ? "Unable to load the library." : "Your first frame lands here."}
                </h2>
                <p className="mx-auto mt-4 max-w-[42ch] text-pretty text-base text-muted">
                  {errorMessage
                    ? "Refresh the page to try again."
                    : "Sign in and upload a video to follow it from ingest to playback."}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      <section id="library" className="scroll-mt-24 py-14 lg:py-20">
        <div className="flex flex-col gap-6 border-b border-line pb-8 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-sm uppercase tracking-wide text-brand-ink">
              Library / {String(displayVideos.length).padStart(2, "0")}
            </p>
            <h2 className="mt-3 max-w-[18ch] text-balance text-4xl font-medium tracking-tight sm:text-5xl">
              Every upload. Every state.
            </h2>
          </div>
          <p className="max-w-[48ch] text-pretty text-lg text-muted sm:text-base">
            Search the latest uploads by title, creator, description, or review note.
            Pick up where you left off on this device.
          </p>
        </div>

        {errorMessage ? (
          <div className="mt-8 border-l-2 border-danger bg-danger-soft px-4 py-3 text-base text-danger sm:text-sm">
            Feed unavailable: {errorMessage}
          </div>
        ) : displayVideos.length === 0 ? (
          <div className="grid min-h-64 place-items-center border-b border-line text-center">
            <div>
              <p className="text-balance text-2xl font-medium tracking-tight">No uploads yet</p>
              <p className="mx-auto mt-3 max-w-[44ch] text-pretty text-base text-muted">
                Upload a video to populate the library. Its status will update as the processor
                creates the final artifact.
              </p>
            </div>
          </div>
        ) : (
          <Library
            items={displayVideos.map((video) => {
              const meta = getVideoStateMeta(video);
              const playable = isPlayableVideo(video);
              const content = (
                <article className="min-w-0">
                  <div className="relative overflow-hidden rounded-xl bg-media-surface shadow-card">
                    <Image
                      src={getVideoThumbnailUrl(video)}
                      alt={getVideoTitle(video)}
                      width={640}
                      height={360}
                      className={[
                        "aspect-video w-full object-cover outline -outline-offset-1 outline-white/10 transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]",
                        playable
                          ? "motion-safe:group-hover:scale-[1.02]"
                          : "opacity-55 grayscale-[30%]",
                      ].join(" ")}
                    />
                    <span className="absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-black/70 to-transparent" />
                    <span className="absolute left-3 top-3">
                      <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                    </span>
                    {playable ? (
                      <span className="absolute bottom-3 right-3">
                        <PlayMark compact />
                      </span>
                    ) : null}
                  </div>

                  <div className="pt-4">
                    <div className={`mb-3 h-0.5 w-8 ${toneBarClassNames[meta.tone]}`} />
                    <h3 className="line-clamp-2 text-balance text-xl font-medium tracking-tight text-foreground">
                      {getVideoTitle(video)}
                    </h3>
                    <div className="mt-3">
                      <Byline video={video} />
                    </div>
                    <p className="mt-3 line-clamp-2 text-pretty text-base text-muted sm:text-sm">
                      {getVideoDescription(video)}
                    </p>
                    <p className="mt-4 text-base font-medium text-foreground sm:text-sm">
                      {meta.action}
                    </p>
                  </div>
                </article>
              );

              return {
                id: getVideoKey(video),
                state: getVideoState(video),
                filename: playable ? video.filename : null,
                metadata: [getVideoTitle(video), getVideoUploaderName(video), video.description].join(" "),
                card: playable ? (
                  <Link
                    href={{ pathname: "/watch", query: { v: video.filename } }}
                    className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand active:scale-[0.96]"
                  >
                    {content}
                  </Link>
                ) : content,
              };
            })}
          />
        )}
      </section>

      <section
        id="pipeline"
        className="scroll-mt-24 border-y border-line py-12 sm:py-14"
      >
        <div className="grid gap-8 lg:grid-cols-[0.75fr_1.25fr] lg:gap-16">
          <div>
            <p className="font-mono text-sm uppercase tracking-wide text-brand-ink">
              Pipeline / Live
            </p>
            <h2 className="mt-3 max-w-[14ch] text-balance text-3xl font-medium tracking-tight sm:text-4xl">
              Complex underneath. Calm on the surface.
            </h2>
          </div>
          <ol className="grid gap-px bg-line sm:grid-cols-3">
            {[
              ["01", "Ingest", "Signed URL uploads move directly from the browser to Cloud Storage."],
              ["02", "Process", "Pub/Sub triggers a Cloud Run worker and Firestore records each state."],
              ["03", "Deliver", "The finished output and generated thumbnail return to the watch library."],
            ].map(([number, title, description]) => (
              <li key={number} className="bg-background p-5 sm:p-6">
                <p className="font-mono text-sm text-brand-ink">{number}</p>
                <h3 className="mt-8 text-xl font-medium tracking-tight">{title}</h3>
                <p className="mt-3 text-pretty text-base text-muted sm:text-sm">{description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </main>
  );
}
