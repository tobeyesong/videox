import Library from "@/app/ui/library";
import { getVideos, type Video } from "@/lib/functions";
import {
  getVideoCreatedAtLabel,
  getVideoKey,
  getVideoState,
  getVideoThumbnailUrl,
  getVideoTitle,
  getVideoUploaderName,
  isPlayableVideo,
} from "@/lib/video-presentation";

export const dynamic = "force-dynamic";

function libraryItem(video: Video) {
  const title = getVideoTitle(video);
  const creator = getVideoUploaderName(video);
  return {
    id: getVideoKey(video),
    title,
    creator,
    date: getVideoCreatedAtLabel(video),
    thumbnail: getVideoThumbnailUrl(video),
    state: getVideoState(video),
    filename: isPlayableVideo(video) ? video.filename : null,
    metadata: [title, creator, video.description].join(" "),
  };
}

export default async function Home() {
  const videos = await getVideos().catch(() => null);
  return <Library items={videos?.map(libraryItem) ?? []} failed={videos === null} />;
}
