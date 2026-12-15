# yt-api-service

Firebase Functions backend for VideoX.

## Structure

- `functions/`: TypeScript Firebase Functions project
- `firebase.json`: Firebase project + emulator config
- `firestore.rules`: Firestore security rules
- `firestore.indexes.json`: Firestore indexes

## Prerequisites

- `firebase-tools` installed globally
- Logged in with `firebase login`
- Node.js `22.x` recommended for local parity with deploy runtime

## Local Development

```bash
cd yt-api-service/functions
npm install
npm run serve
```

Emulator UI: `http://127.0.0.1:4000`

## Deploy

```bash
cd yt-api-service
firebase deploy --only functions
```

To deploy only the auth user writer:

```bash
cd yt-api-service/functions
npm run deploy:create-user -- --project videox-2a530
```

To deploy only the signed upload URL callable:

```bash
cd yt-api-service/functions
npm run deploy:generate-upload-url -- --project videox-2a530
```

## Auth Trigger Note

- `createUser` uses `firebase-functions/v1` auth trigger syntax intentionally.
- Firebase Auth post-create/post-delete triggers do not currently have a v2 equivalent.
- Console UI now routes function management through Cloud Run, but this auth trigger remains a v1 deployment model.

## Access and feed rollout

The GitHub web workflow does not deploy this service. A merge alone leaves Firebase unchanged.

The upload callable requires the same verified owner email as the web app. The public feed returns presentation fields, excluding stored email addresses and processor diagnostics. Only the matching owner receives a separate UID for their activity drawer. Existing playback keys and IDs can still contain a UID. These changes do not privatize public video files.

The checked-in rules permit a signed-in user to fetch their own profile. All other direct client Firestore access is denied. The web app uses the callable for feed and queue reads. The worker and callable use the Admin SDK. Check for other clients that rely on direct Firestore access before publishing the rules.

### Local checks

From `yt-api-service/`, use Node 22, the Firebase CLI and a local JDK. Run these tests against a fresh emulator. Tests seed synthetic records and refuse a non-loopback Firestore host.

```bash
npm ci --prefix functions
npm test --prefix functions
firebase emulators:exec --project videox-2a530 --only firestore "npm run test:emulator --prefix functions"
```

### Staged release

1. Check the deployment target in `.firebaserc` and preserve the current rules and Functions revision for rollback. Confirm the Google sign-in account has a verified email matching the uploader gate. Leave `VIDEO_FEED_INDEXED` unset initially.
2. With deployment approval, publish only the two callables using `firebase deploy --project videox-2a530 --only functions:generateUploadUrl,functions:getVideos`. Confirm anonymous feed playback, the signed-in owner's queue and the upload restriction. After confirming direct access is unnecessary, publish the rules using `firebase deploy --project videox-2a530 --only firestore:rules`.
3. The default compatibility query projects public fields and reads the collection so clips missing a timestamp stay visible. From `functions/`, `npm run audit:timestamps` checks the default project's videos in pages of 100. Outside an emulator this reads live documents and requires authorized operator credentials. Missing or invalid timestamps produce a nonzero exit. Review costs, back up the collection, and confirm all current writers set numeric millisecond timestamps.
4. Only after approval, run `npm run audit:timestamps -- --apply --project=videox-2a530`. This fills absent timestamps from the existing ID or filename, using zero for undated clips. It never replaces an existing field. A concurrent update stops the pass. Rerun the audit before resuming. Manually review malformed existing values. A repeat dry run must show zero missing and zero invalid records before switching modes.
5. Check that the descending single-field index for `videos.createdAt` is available. Set `VIDEO_FEED_INDEXED=true` in the deployment environment for Functions and redeploy just `functions:getVideos`. It orders by creation time and limits reads to the latest 20 documents. Compare the feed and activity drawer against the prior release. Equal timestamps may sort differently. Uploads created outside the signer without a timestamp will be absent in indexed mode.

### Rollback

Set `VIDEO_FEED_INDEXED=false` and redeploy `functions:getVideos` to restore the compatibility query. The additional timestamps remain compatible. Avoid deleting them during rollback. If the policy rollout fails, restore the previously vetted targeted callable or rules revision after reviewing the broader access it may permit. The worker, web client and stored media require no migration.

## Signed Upload Function

- `generateUploadUrl` is a v2 callable in `us-west1`.
- It requires a verified uploader account and returns a 1-minute v4 signed URL plus the generated file name.
- The raw upload bucket defaults to `tpl-raw-videos`. Override it with the `RAW_VIDEO_BUCKET` environment variable if your bucket name differs.
- Override the default signed URL lifetime with `UPLOAD_URL_TTL_MS` if needed.

## Required GCP Permissions

After deploy, grant the Cloud Functions service account access to the raw upload bucket:

1. Open the `generateUploadUrl` function details and copy its service account email.
2. In Cloud Storage, grant that principal `Storage Object Admin` on the raw videos bucket.
3. In IAM, grant the same principal the `Service Account Token Creator` role.

Without both permissions, signed URL generation will fail even though the function deploys successfully.

## References

- Signed URLs: https://cloud.google.com/storage/docs/access-control/signed-urls
- Create Signed URL: https://cloud.google.com/storage/docs/samples/storage-generate-upload-signed-url-v4#storage_generate_upload_signed_url_v4-nodejs
- Firebase Functions v1 vs v2: https://firebase.google.com/docs/functions/version-comparison
- Cloud Functions v1 vs v2: https://cloud.google.com/functions/docs/concepts/version-comparison
