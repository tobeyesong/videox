# VideoX Interview Brief

## One-line Pitch

VideoX is a small YouTube-style demo built to showcase direct-to-cloud uploads, asynchronous video processing, and a clean handoff from raw upload to playable output.

## What To Emphasize

- I used Firebase Auth to gate uploads and associate work with a signed-in user.
- I used signed URLs so large video files upload straight from the browser to Cloud Storage instead of passing through the app server.
- I decoupled upload from processing with Pub/Sub so ingest stays fast even when transcoding is slow or bursty.
- I used Cloud Run for the video worker because FFmpeg workloads are uneven and scale better as background jobs than as always-on servers.
- I stored processing metadata in Firestore so the UI can show honest states like `queued`, `processing`, `ready`, and `failed`.
- The frontend is intentionally minimal. The point of the project is the pipeline and the state transitions, not social features.

## End-to-End Flow

1. User signs in with Google through Firebase Auth.
2. The web client calls a Firebase callable to request a short-lived signed upload URL.
3. The browser uploads the raw file directly to the raw Cloud Storage bucket.
4. A Pub/Sub event notifies the processing service that a new upload exists.
5. The Cloud Run worker claims the job, transcodes the video with FFmpeg, and writes the processed output to the processed bucket.
6. Firestore metadata is updated so the UI can display the new state.
7. The web client lists uploads and links ready items to the watch page.

## Why These Choices

### Signed URLs

- Reduce load on the app server
- Better for large file uploads
- Keeps the web app simple

### Pub/Sub

- Decouples user upload latency from processing time
- Buffers bursts of uploads
- Makes retries and failure handling easier

### Cloud Run Worker

- Good fit for bursty transcoding jobs
- Easier to scale than a permanently running VM
- Lets the service stay focused on background work

### Firestore Metadata

- Simple read path for the UI
- Central place to track state transitions
- Easy to extend later with title, description, uploader, and thumbnail metadata

## Tradeoffs To Be Honest About

- This is not a full production YouTube clone.
- The current scope is intentionally narrow: auth, upload, processing, list, and playback.
- The UI is polished enough to explain the system, but it avoids fake features like search, comments, and recommendations.
- The current media pipeline is simple and uses one processed output rather than adaptive streaming.

## Good Interview Soundbites

- "I optimized for architectural clarity, not feature breadth."
- "The hardest part of the project is the stateful pipeline, not rendering a video card."
- "I wanted the UI to stay honest about what the backend actually supports."
- "Direct-to-storage upload plus background processing is the core systems design decision in this project."

## Edge Cases I Can Talk About

- Unauthenticated users should not receive upload capability.
- Processing can fail, so the UI needs a visible failed state instead of hanging forever.
- Duplicate processing messages should not produce duplicate outputs.
- Signed URLs should be short-lived to reduce exposure.
- Background workers need retry strategy and eventual dead-letter handling.

## Natural Next Steps

- Pull-based worker controls and better retry policy
- Dead-letter queue for repeated failures
- Title, description, uploader identity, and thumbnails
- Adaptive streaming and CDN
- Moderation and test coverage
