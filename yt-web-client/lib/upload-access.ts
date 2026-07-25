export const allowedUploaderEmail = "toanlam01@gmail.com";

export function canUploadVideos(email?: string | null) {
  return email?.trim().toLowerCase() === allowedUploaderEmail;
}
