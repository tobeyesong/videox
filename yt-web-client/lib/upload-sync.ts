import type { Video } from "./functions";
import type { VideoState } from "./video-presentation";

type LocalState = "uploading" | VideoState;

// The signer writes "queued" before the browser sends any bytes. A queue
// entry alone is never evidence that a failed or in-flight PUT succeeded.
export function keepLocalTransfer(local: LocalState, remote: VideoState) {
  return local === "uploading" || (local === "failed" && remote === "queued");
}

export function persistActivity(key: string, values: unknown[]) {
  try {
    if (values.length) window.localStorage.setItem(key, JSON.stringify(values));
    else window.localStorage.removeItem(key);
  } catch {
    // This cache is optional. Upload state stays available in React.
  }
}

export function syncQueue(
  load: () => Promise<Video[]>,
  apply: (videos: Video[]) => void,
  active: boolean,
  page: Pick<Document, "hidden" | "addEventListener" | "removeEventListener"> = document,
) {
  let stopped = false;
  let loading = false;
  let retryMs = 5000;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function refresh() {
    if (stopped || page.hidden || loading) return;
    loading = true;
    try {
      const videos = await load();
      if (!stopped) apply(videos);
      retryMs = 5000;
    } catch {
      retryMs = Math.min(60000, retryMs * 2);
    } finally {
      loading = false;
      if (!stopped && active && !page.hidden) timer = setTimeout(refresh, retryMs);
    }
  }

  function onVisibilityChange() {
    clearTimeout(timer);
    if (!page.hidden) void refresh();
  }

  page.addEventListener("visibilitychange", onVisibilityChange);
  void refresh();
  return () => {
    stopped = true;
    clearTimeout(timer);
    page.removeEventListener("visibilitychange", onVisibilityChange);
  };
}
