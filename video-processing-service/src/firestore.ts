import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

if (getApps().length === 0) {
  initializeApp({
    credential: applicationDefault(),
  });
}

const firestore = getFirestore();
const videoCollectionId = 'videos';
const processingClaimTtlMs = Number(process.env.PROCESSING_CLAIM_TTL_MS || 15 * 60 * 1000);
type VideoStatus = 'queued' | 'processing' | 'processed' | 'failed';

export type ClaimVideoResult =
  | {
      status: 'claimed';
      attemptCount: number;
    }
  | {
      status: 'skipped';
      reason: 'processing' | 'processed' | 'exhausted';
      attemptCount: number;
    };

export interface Video {
  id?: string;
  uid?: string;
  filename?: string;
  status?: VideoStatus;
  title?: string;
  description?: string;
  createdAt?: number;
  uploaderDisplayName?: string | null;
  uploaderEmail?: string | null;
  uploaderPhotoUrl?: string | null;
  thumbnailFilename?: string;
  processingAttemptCount?: number;
  processingStartedAt?: number;
  lastProcessingError?: string;
}

function getVideoDocument(videoId: string) {
  return firestore.collection(videoCollectionId).doc(videoId);
}

export function markVideoAsProcessed(
  videoId: string,
  filename: string,
  thumbnailFilename?: string,
) {
  return getVideoDocument(videoId).set(
    {
      filename,
      status: 'processed',
      thumbnailFilename: thumbnailFilename ?? FieldValue.delete(),
      processingStartedAt: FieldValue.delete(),
      lastProcessingError: FieldValue.delete(),
    },
    { merge: true },
  );
}

export async function claimVideoForProcessing(
  videoId: string,
  uid: string,
  maxProcessingAttempts: number,
): Promise<ClaimVideoResult> {
  const videoDocument = getVideoDocument(videoId);

  return firestore.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(videoDocument);
    const status = snapshot.get('status') as Video['status'] | undefined;
    const processingStartedAt = snapshot.get('processingStartedAt');
    const currentAttemptCount = snapshot.get('processingAttemptCount');
    const attemptCount =
      typeof currentAttemptCount === 'number' && Number.isFinite(currentAttemptCount)
        ? currentAttemptCount
        : 0;
    const now = Date.now();
    const hasActiveProcessingLease =
      status === 'processing' &&
      typeof processingStartedAt === 'number' &&
      processingStartedAt > now - processingClaimTtlMs;

    if (status === 'processed') {
      return {
        status: 'skipped',
        reason: 'processed',
        attemptCount,
      };
    }

    if (hasActiveProcessingLease) {
      return {
        status: 'skipped',
        reason: 'processing',
        attemptCount,
      };
    }

    if (attemptCount >= maxProcessingAttempts) {
      transaction.set(
        videoDocument,
        {
          status: 'failed',
          processingStartedAt: FieldValue.delete(),
        },
        { merge: true },
      );

      return {
        status: 'skipped',
        reason: 'exhausted',
        attemptCount,
      };
    }

    const nextAttemptCount = attemptCount + 1;

    transaction.set(
      videoDocument,
      {
        id: videoId,
        uid,
        status: 'processing',
        processingAttemptCount: nextAttemptCount,
        processingStartedAt: now,
        filename: FieldValue.delete(),
        thumbnailFilename: FieldValue.delete(),
        lastProcessingError: FieldValue.delete(),
      },
      { merge: true },
    );

    return {
      status: 'claimed',
      attemptCount: nextAttemptCount,
    };
  });
}

export function markVideoAsFailed(videoId: string, errorMessage: string) {
  return getVideoDocument(videoId).set(
    {
      status: 'failed',
      processingStartedAt: FieldValue.delete(),
      filename: FieldValue.delete(),
      thumbnailFilename: FieldValue.delete(),
      lastProcessingError: errorMessage,
    },
    { merge: true },
  );
}
