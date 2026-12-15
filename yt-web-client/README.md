# yt-web-client

Next.js 16 frontend for VideoX.

## What It Does

- Initializes Firebase Web SDK from `NEXT_PUBLIC_FIREBASE_*` environment variables
- Supports Google sign-in and sign-out with Firebase Auth
- Shows an upload action in the navbar only for `toanlam01@gmail.com`
- Calls the `generateUploadUrl` Firebase callable in `us-west1`
- Calls the `getVideos` Firebase callable in `us-west1`
- Uploads the selected video directly from the browser to Cloud Storage with the signed URL
- Searches the latest uploads and filters by processing state, saved progress, or notes
- Supports local review notes, text exports, timestamp links, and resumed playback

## Current Routes

- `/` serves the latest uploads from the existing Firestore feed. Search matches titles, descriptions, creators and local notes.
- `/watch?v=processed-example.mp4&t=42` opens a clip at 42 seconds. An explicit start time overrides saved progress, including `t=0`.

## Reviewing a clip

Open a finished video and choose **Add note** to pause and capture the current second. Save with Enter or cancel with Escape. Choose a saved note to seek, edit its text, or copy a link to that moment. **Export** downloads a plain-text list containing the notes and their links. Sharing a timestamp link only includes the video key and time.

Notes and progress belong to this browser profile, including on shared devices. They stay on the device across sign-ins. Clearing site data removes them. When browser storage is unavailable, changes last until reload. Finished videos clear their resume position and keep their notes.

## Prerequisites

- Node.js 20+ recommended
- A Firebase project with Auth enabled for Google sign-in
- The `generateUploadUrl` function deployed in `us-west1`
- CORS enabled on the raw upload bucket using `../utils/gcs-cors.json`

## Environment Setup

Copy `.env.example` to `.env.local` and fill in the Firebase web config:

```bash
cp .env.example .env.local
```

Required values:

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`

Optional:

- `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID`
- `NEXT_PUBLIC_PROCESSED_VIDEO_BUCKET` if your processed output bucket is not `tpl-processed-videos`

If the required values are missing, sign-in and upload attempts will fail fast and surface an error message in the UI.

## Local Development

```bash
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

## Cloud Run Deployment

Build the image from `yt-web-client/`. The Dockerfile expects the Firebase web config as build arguments so the public client bundle is compiled with the right values.

```bash
set -a
source .env.local
set +a

docker build \
  --build-arg NEXT_PUBLIC_FIREBASE_API_KEY \
  --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN \
  --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID \
  --build-arg NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET \
  --build-arg NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID \
  --build-arg NEXT_PUBLIC_FIREBASE_APP_ID \
  --build-arg NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID \
  --build-arg NEXT_PUBLIC_PROCESSED_VIDEO_BUCKET \
  -t us-central1-docker.pkg.dev/$PROJECT_ID/yt-web-client-repo/yt-web-client .
```

Push and deploy:

```bash
docker push us-central1-docker.pkg.dev/$PROJECT_ID/yt-web-client-repo/yt-web-client

gcloud run deploy yt-web-client \
  --image us-central1-docker.pkg.dev/$PROJECT_ID/yt-web-client-repo/yt-web-client \
  --region=us-central1 \
  --allow-unauthenticated \
  --port=8080
```

After the first deploy, add the Cloud Run URL to Firebase Auth authorized domains or Google sign-in will fail.

## GitHub Actions Deployment

The repository now includes a GitHub Actions workflow at `.github/workflows/deploy-yt-web-client.yml`.
Pushes to `main` that touch `yt-web-client/` will build a Linux `amd64` image, push it to Artifact Registry, and deploy `yt-web-client` to Cloud Run using Workload Identity Federation.

## Upload Flow

1. Sign in with Google from the navbar.
2. Open the upload composer, pick a file, and optionally add a title and description.
3. The client requests a signed upload URL from Firebase Functions.
4. The browser performs a direct `PUT` upload to the raw Cloud Storage bucket.
5. The upload is tracked in the activity drawer while the processor creates the final video and a generated thumbnail.

The activity drawer checks for remote jobs on sign-in, drawer changes and returning to a visible tab. During active processing the client waits five seconds between completed checks, backs off to one minute after repeated errors, and skips hidden tabs. Work marked as stalled (10 minutes queued or 30 minutes processing) can be refreshed by reopening the drawer. The activity cache is optional. If a transfer is interrupted, check the library before retrying.

## Current Gaps

- No pagination, ordering, or personalized recommendations in the feed yet
- No progress bar or resumable upload support yet
- Older videos still use the fallback thumbnail until they are reprocessed or backfilled

## Scripts

- `npm run dev`: Start the Next.js dev server
- `npm run build`: Build for production
- `npm run start`: Run the production server
- `npm run lint`: Run ESLint
- `npm test` runs the review, filtering and queue synchronization tests using Node.js 22.13+ with native TypeScript support.
