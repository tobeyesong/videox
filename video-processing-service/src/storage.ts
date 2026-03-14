import { Storage } from '@google-cloud/storage';
import fs from 'fs';
import ffmpeg from 'fluent-ffmpeg';

const storage = new Storage();

const rawVideoBucketName = process.env.RAW_VIDEO_BUCKET || 'tpl-raw-videos';
const processedVideoBucketName = process.env.PROCESSED_VIDEO_BUCKET || 'tpl-processed-videos';
const processedVideoMaxDimension = 360;

const localRawVideoPath = './raw-videos';
const localProcessedVideoPath = './processed-videos';

/**
 * Creates the local directories for raw and processed videos.
 */

export function setupDirectories() {
  ensureDirectoryExists(localRawVideoPath);
  ensureDirectoryExists(localProcessedVideoPath);
}

/**
 * @param rawVideoName - The name of the file to conver from {@link localRawVideoPath}
 * @param processedVideoName - The name of the file convert to {@link localProcessedVideoPath}
 * @returns A promise that resolves when the video has been processed and saved locally.
 */

export function convertVideo(rawVideoName: string, processedVideoName: string) {
  return new Promise<void>((resolve, reject) => {
    const outputFilePath = `${localProcessedVideoPath}/${processedVideoName}`;
    const scaleFilter =
      `scale='if(gte(iw,ih),-2,${processedVideoMaxDimension})':` +
      `'if(gte(iw,ih),${processedVideoMaxDimension},-2)',setsar=1:1`;
    
    ffmpeg(`${localRawVideoPath}/${rawVideoName}`)
      // Keep the longest displayed edge at 360px and force even dimensions for H.264 output.
      .outputOptions('-vf', scaleFilter)
      .on('end', () => {
        console.log(`Video processed successfully. Saved to ${outputFilePath}`);
        resolve(); 
      })
      .on('error', (err) => {
        console.log(`Error processing video: ${err.message}`);
        reject(err); 
      })
      .save(outputFilePath);
  });
}

/**
 * @param fileName - The name of the file to download from {@link rawVideoBucketName} into
 * the {@link localRawVideoPath} folder.
 * @returns A promise that resolves when the file has been downloaded.
 */

export async function downloadRawVideo(fileName: string) {
  await storage.bucket(rawVideoBucketName)
    .file(fileName)
    .download({ destination: `${localRawVideoPath}/${fileName}` });

  console.log(
    `gs://${rawVideoBucketName}/${fileName} downloaded to ${localRawVideoPath}/${fileName}.`
  );
}

/**
 * @param fileName - The name of the file to upload from {@link localProcessedVideoPath} into
 * the {@link processedVideoBucketName} folder.
 * @returns A promise that resolves when the file has been uploaded.
 */

export async function uploadProcessedVideo(fileName: string) {
  const bucket = storage.bucket(processedVideoBucketName);

  await bucket.upload(`${localProcessedVideoPath}/${fileName}`, {
    destination: fileName,
  });
  console.log(
    `${localProcessedVideoPath}/${fileName} uploaded to gs://${processedVideoBucketName}/${fileName}.`
  );

  await bucket.file(fileName).makePublic();
}

/**
 * @param fileName - The name of the raw file to delete from {@link rawVideoBucketName}.
 * @returns A promise that resolves when the bucket object has been deleted.
 */
export async function deleteRawVideoFromBucket(fileName: string) {
  await storage.bucket(rawVideoBucketName).file(fileName).delete();
  console.log(`gs://${rawVideoBucketName}/${fileName} deleted from Cloud Storage.`);
}

/**
 * @param fileName - The name of the file to delete from the
 * {@link localRawVideoPath} folder.
 * @returns A promise that resolves when the file has been deleted.
 *
 */
export function deleteRawVideo(fileName: string) {
  return deleteFile(`${localRawVideoPath}/${fileName}`);
}

/**
 * @param fileName - The name of the file to delete from the
 * {@link localProcessedVideoPath} folder.
 * @returns A promise that resolves when the file has been deleted.
 *
 */
export function deleteProcessedVideo(fileName: string) {
  return deleteFile(`${localProcessedVideoPath}/${fileName}`);
}

/**
 * @param filePath - The path of the file to delete.
 * @returns A promise that resolves when the file has been deleted.
 */

function deleteFile(filePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (fs.existsSync(filePath)) {
      fs.unlink(filePath, (err) => {
        if (err) {
          reject(err);
        } else {
          console.log(`File deleted at ${filePath}`);
          resolve();
        }
      });
    } else {
      console.log(`File not found at ${filePath}, skipping the delete.`);
      resolve();
    }
  });
}

/**
 * Ensures a directory exists, creating it if necessary.
 * @param {string}  dirPath - The directory path to check.
 */

function ensureDirectoryExists(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
    console.log(`Directory created at ${dirPath}`);
  }
}
