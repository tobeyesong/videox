import { httpsCallable } from "firebase/functions";
import { functions, isFirebaseConfigured } from "@/lib/firebase";

type GenerateUploadUrlRequest = {
  description?: string;
  fileExtension: string;
  title?: string;
};

type GenerateUploadUrlResponse = {
  fileName: string;
  url: string;
};

export interface Video {
  id?: string;
  uid?: string;
  filename?: string;
  status?: "queued" | "processing" | "processed" | "failed";
  title?: string;
  description?: string;
  createdAt?: number;
  uploaderDisplayName?: string | null;
  uploaderEmail?: string | null;
  uploaderPhotoUrl?: string | null;
  thumbnailFilename?: string;
}

type UploadVideoMetadata = {
  description?: string;
  title?: string;
};

const generateUploadUrlFunction = functions
  ? httpsCallable<GenerateUploadUrlRequest, GenerateUploadUrlResponse>(
      functions,
      "generateUploadUrl",
    )
  : null;
const getVideosFunction = functions
  ? httpsCallable<Record<string, never>, Video[]>(functions, "getVideos")
  : null;

export async function getUploadUrl(file: File, metadata: UploadVideoMetadata = {}) {
  if (!isFirebaseConfigured || !generateUploadUrlFunction) {
    throw new Error("Firebase functions is not initialized.");
  }

  const fileExtension = file.name.split(".").pop();
  if (!fileExtension) {
    throw new Error("Selected file must include a file extension.");
  }

  const normalizedTitle = metadata.title?.trim();
  const normalizedDescription = metadata.description?.trim();
  const response = await generateUploadUrlFunction({
    description: normalizedDescription || undefined,
    fileExtension,
    title: normalizedTitle || undefined,
  });

  return {
    fileName: response.data.fileName,
    url: response.data.url,
  };
}

export async function putFileToStorage(url: string, file: File) {
  const uploadResult = await fetch(url, {
    method: "PUT",
    body: file,
    headers: {
      "Content-Type": file.type || "application/octet-stream",
    },
  });

  if (!uploadResult.ok) {
    throw new Error(`Upload failed with status ${uploadResult.status}.`);
  }

  return { status: uploadResult.status };
}

export async function uploadVideo(file: File, metadata: UploadVideoMetadata = {}) {
  const { fileName, url } = await getUploadUrl(file, metadata);
  const { status } = await putFileToStorage(url, file);

  return { fileName, status };
}

export async function getVideos() {
  if (!isFirebaseConfigured || !getVideosFunction) {
    throw new Error("Firebase functions is not initialized.");
  }

  const response = await getVideosFunction({});
  return response.data;
}
