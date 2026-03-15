import { execFileSync } from 'child_process';
import fs from 'fs/promises';
import path from 'path';
import { deleteProcessedVideo, deleteThumbnail, generateThumbnail, setupDirectories } from './storage';

type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { nullValue: null }
  | { booleanValue: boolean };

type FirestoreDocument = {
  fields?: Record<string, FirestoreValue | undefined>;
  name: string;
};

type VideoRecord = {
  filename?: string;
  status?: string;
  thumbnailFilename?: string;
  title?: string;
  videoId: string;
};

const processedVideoBucketName = process.env.PROCESSED_VIDEO_BUCKET || 'tpl-processed-videos';
const defaultProjectId = 'videox-2a530';
const localProcessedVideoDirectory = path.resolve(process.cwd(), 'processed-videos');

function getGcloudValue(args: string[]) {
  return execFileSync('gcloud', args, { encoding: 'utf8' }).trim();
}

function getProjectId() {
  return process.env.GCP_PROJECT_ID || getGcloudValue(['config', 'get-value', 'project']) || defaultProjectId;
}

function getAccessToken() {
  return getGcloudValue(['auth', 'print-access-token']);
}

function decodeFirestoreValue(value: FirestoreValue | undefined) {
  if (!value) {
    return undefined;
  }

  if ('stringValue' in value) {
    return value.stringValue;
  }

  if ('integerValue' in value) {
    return Number(value.integerValue);
  }

  if ('booleanValue' in value) {
    return value.booleanValue;
  }

  return null;
}

function toVideoRecord(document: FirestoreDocument): VideoRecord {
  const fields = document.fields || {};

  return {
    filename: typeof decodeFirestoreValue(fields.filename) === 'string'
      ? (decodeFirestoreValue(fields.filename) as string)
      : undefined,
    status: typeof decodeFirestoreValue(fields.status) === 'string'
      ? (decodeFirestoreValue(fields.status) as string)
      : undefined,
    thumbnailFilename: typeof decodeFirestoreValue(fields.thumbnailFilename) === 'string'
      ? (decodeFirestoreValue(fields.thumbnailFilename) as string)
      : undefined,
    title: typeof decodeFirestoreValue(fields.title) === 'string'
      ? (decodeFirestoreValue(fields.title) as string)
      : undefined,
    videoId: document.name.split('/').pop() || document.name,
  };
}

async function fetchAllVideoRecords(projectId: string) {
  const accessToken = getAccessToken();
  const results: VideoRecord[] = [];
  let pageToken = '';

  do {
    const params = new URLSearchParams({ pageSize: '100' });

    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    const response = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/videos?${params.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    );

    if (!response.ok) {
      throw new Error(`Firestore list failed with status ${response.status}: ${await response.text()}`);
    }

    const payload = (await response.json()) as {
      documents?: FirestoreDocument[];
      nextPageToken?: string;
    };

    results.push(...(payload.documents || []).map(toVideoRecord));
    pageToken = payload.nextPageToken || '';
  } while (pageToken);

  return results;
}

async function downloadProcessedVideo(fileName: string) {
  const response = await fetch(
    `https://storage.googleapis.com/${processedVideoBucketName}/${encodeURIComponent(fileName)}`,
  );

  if (!response.ok) {
    throw new Error(`Download failed with status ${response.status} for ${fileName}.`);
  }

  const fileBuffer = Buffer.from(await response.arrayBuffer());
  await fs.writeFile(path.join(localProcessedVideoDirectory, fileName), fileBuffer);
}

async function uploadThumbnail(accessToken: string, thumbnailFileName: string) {
  const fileBuffer = await fs.readFile(path.join(localProcessedVideoDirectory, thumbnailFileName));
  const params = new URLSearchParams({
    name: thumbnailFileName,
    predefinedAcl: 'publicRead',
    uploadType: 'media',
  });
  const response = await fetch(
    `https://storage.googleapis.com/upload/storage/v1/b/${processedVideoBucketName}/o?${params.toString()}`,
    {
      body: fileBuffer,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'image/jpeg',
      },
      method: 'POST',
    },
  );

  if (!response.ok) {
    throw new Error(`Thumbnail upload failed with status ${response.status}: ${await response.text()}`);
  }
}

async function updateVideoThumbnail(projectId: string, accessToken: string, videoId: string, thumbnailFileName: string) {
  const params = new URLSearchParams({
    'updateMask.fieldPaths': 'thumbnailFilename',
  });
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/videos/${videoId}?${params.toString()}`,
    {
      body: JSON.stringify({
        fields: {
          thumbnailFilename: {
            stringValue: thumbnailFileName,
          },
        },
      }),
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      method: 'PATCH',
    },
  );

  if (!response.ok) {
    throw new Error(`Firestore patch failed with status ${response.status}: ${await response.text()}`);
  }
}

async function backfill() {
  setupDirectories();

  const projectId = getProjectId();
  const allVideos = await fetchAllVideoRecords(projectId);
  const backfillTargets = allVideos.filter(
    (video) =>
      !video.thumbnailFilename &&
      typeof video.filename === 'string' &&
      (video.status === 'processed' || video.filename.length > 0),
  );

  console.log(
    `Found ${backfillTargets.length} processed video(s) without thumbnails in project ${projectId}.`,
  );

  let completedCount = 0;
  let failedCount = 0;

  for (const video of backfillTargets) {
    const { filename, title, videoId } = video;

    if (!filename) {
      continue;
    }

    const thumbnailFileName = `thumbnail-${videoId}.jpg`;
    console.log(`Backfilling ${videoId}${title ? ` (${title})` : ''}...`);

    try {
      const accessToken = getAccessToken();
      await downloadProcessedVideo(filename);
      await generateThumbnail(filename, thumbnailFileName);
      await uploadThumbnail(accessToken, thumbnailFileName);
      await updateVideoThumbnail(projectId, accessToken, videoId, thumbnailFileName);
      completedCount += 1;
    } catch (error) {
      failedCount += 1;
      console.error(`Thumbnail backfill failed for ${videoId}:`, error);
    } finally {
      await Promise.allSettled([deleteProcessedVideo(filename), deleteThumbnail(thumbnailFileName)]);
    }
  }

  console.log(
    `Thumbnail backfill finished. Completed ${completedCount}, failed ${failedCount}, total ${backfillTargets.length}.`,
  );

  if (failedCount > 0) {
    process.exitCode = 1;
  }
}

void backfill().catch((error) => {
  console.error('Thumbnail backfill failed before processing started:', error);
  process.exit(1);
});
