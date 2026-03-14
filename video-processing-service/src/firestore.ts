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
type VideoStatus = 'processing' | 'processed' | 'failed';

export interface Video {
  id?: string;
  uid?: string;
  filename?: string;
  status?: VideoStatus;
  title?: string;
  description?: string;
}

function getVideoDocument(videoId: string) {
  return firestore.collection(videoCollectionId).doc(videoId);
}

export function markVideoAsProcessed(videoId: string, filename: string) {
  return getVideoDocument(videoId).set(
    {
      filename,
      status: 'processed',
      processingStartedAt: FieldValue.delete(),
    },
    { merge: true },
  );
}

export async function claimVideoForProcessing(videoId: string, uid: string) {
  const videoDocument = getVideoDocument(videoId);

  return firestore.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(videoDocument);
    const status = snapshot.get('status') as Video['status'] | undefined;
    const processingStartedAt = snapshot.get('processingStartedAt');
    const hasActiveProcessingLease =
      status === 'processing' &&
      typeof processingStartedAt === 'number' &&
      processingStartedAt > Date.now() - processingClaimTtlMs;

    if (status === 'processed' || hasActiveProcessingLease) {
      return false;
    }

    transaction.set(
      videoDocument,
      {
        id: videoId,
        uid,
        status: 'processing',
        processingStartedAt: Date.now(),
        filename: FieldValue.delete(),
      },
      { merge: true },
    );

    return true;
  });
}

export function markVideoAsFailed(videoId: string) {
  return getVideoDocument(videoId).set(
    {
      status: 'failed',
      processingStartedAt: FieldValue.delete(),
      filename: FieldValue.delete(),
    },
    { merge: true },
  );
}
