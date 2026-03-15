import express, { type Request } from 'express';
import { PubSub, Message, Subscription, Topic } from '@google-cloud/pubsub';
import {
  convertVideo,
  deleteThumbnail,
  deleteProcessedVideo,
  deleteRawVideo,
  deleteRawVideoFromBucket,
  downloadRawVideo,
  generateThumbnail,
  setupDirectories,
  uploadProcessedThumbnail,
  uploadProcessedVideo,
} from './storage';
import {
  claimVideoForProcessing,
  markVideoAsFailed,
  markVideoAsProcessed,
} from './firestore';

setupDirectories();

type ProcessingEvent = {
  attributes: Record<string, string>;
  eventType?: string;
  inputFileName: string;
  messageId: string;
  payloadText: string;
  sourceSubscription?: string;
};

type DeadLetterPayload = {
  attemptCount: number;
  errorMessage: string;
  inputFileName: string;
  uid: string;
  videoId: string;
};

type ProcessResult =
  | {
      status: 'completed' | 'skipped';
    }
  | {
      errorMessage: string;
      status: 'retry';
    }
  | {
      payload: DeadLetterPayload;
      status: 'dead-letter';
    };

const app = express();
const pubsub = new PubSub();

const port = Number(process.env.PORT || 3000);
const processingSubscriptionName = process.env.VIDEO_PROCESSING_SUBSCRIPTION;
const deadLetterTopicName = process.env.VIDEO_PROCESSING_DEAD_LETTER_TOPIC;
const maxProcessingAttempts = getPositiveNumber('MAX_PROCESSING_ATTEMPTS', 5);
const maxSubscriberMessages = getPositiveNumber('SUBSCRIBER_MAX_MESSAGES', 1);
const maxSubscriberStreams = getPositiveNumber('SUBSCRIBER_MAX_STREAMS', 1);
const isPullWorkerEnabled = Boolean(processingSubscriptionName);

let workerSubscription: Subscription | null = null;
let healthServer: ReturnType<typeof app.listen> | null = null;
let isShuttingDown = false;

app.use(express.json());

app.get('/healthz', (_req, res) => {
  res.status(200).json({
    deliveryModes: {
      httpPush: true,
      pullWorker: isPullWorkerEnabled,
    },
    maxProcessingAttempts,
    status: 'ok',
    subscription: processingSubscriptionName ?? null,
  });
});

app.post('/process-video', async (req, res) => {
  let processingEvent: ProcessingEvent;

  try {
    processingEvent = parsePushRequest(req);
  } catch (error) {
    console.error('Error parsing Pub/Sub push request:', error);
    res.status(400).send('Invalid Pub/Sub message payload.');
    return;
  }

  const result = await processProcessingEvent(processingEvent);

  switch (result.status) {
    case 'completed':
    case 'skipped':
      res.status(204).send();
      return;
    case 'dead-letter':
      try {
        await publishDeadLetterMessage(processingEvent, result.payload);
        res.status(204).send();
        return;
      } catch (deadLetterError) {
        console.error(
          `Error publishing ${result.payload.videoId} to the dead-letter topic:`,
          deadLetterError,
        );
        res.status(500).send('Dead-letter publish failed.');
        return;
      }
    case 'retry':
      res.status(500).send(result.errorMessage);
      return;
  }
});

app.use((_req, res) => {
  res.status(404).send('Not found.');
});

function getPositiveNumber(name: string, fallbackValue: number) {
  const rawValue = process.env[name];

  if (!rawValue) {
    return fallbackValue;
  }

  const parsedValue = Number(rawValue);

  if (!Number.isInteger(parsedValue) || parsedValue < 1) {
    throw new Error(`${name} must be a positive integer. Received "${rawValue}".`);
  }

  return parsedValue;
}

function getVideoId(fileName: string) {
  const extensionIndex = fileName.lastIndexOf('.');
  return extensionIndex === -1 ? fileName : fileName.slice(0, extensionIndex);
}

function getUidFromVideoId(videoId: string) {
  const separatorIndex = videoId.indexOf('-');
  return separatorIndex === -1 ? videoId : videoId.slice(0, separatorIndex);
}

function toStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object') {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
      .map(([key, recordValue]) => [key, recordValue]),
  );
}

function parseProcessingPayload(
  payloadText: string,
  attributes: Record<string, string>,
  messageId: string,
  sourceSubscription?: string,
) {
  const payload = payloadText ? JSON.parse(payloadText) : {};
  const inputFileName =
    typeof payload.name === 'string' && payload.name.length > 0
      ? payload.name
      : attributes.objectId;

  if (!inputFileName) {
    throw new Error('Missing object name in Pub/Sub message.');
  }

  return {
    attributes,
    eventType:
      typeof payload.eventType === 'string' && payload.eventType.length > 0
        ? payload.eventType
        : attributes.eventType,
    inputFileName,
    messageId,
    payloadText,
    sourceSubscription,
  } satisfies ProcessingEvent;
}

function parsePullMessage(message: Message) {
  return parseProcessingPayload(
    message.data.toString('utf8'),
    message.attributes,
    message.id,
    processingSubscriptionName,
  );
}

function parsePushRequest(req: Request) {
  const body = req.body;

  if (!body || typeof body !== 'object' || !('message' in body)) {
    throw new Error('Missing Pub/Sub push message envelope.');
  }

  const message = body.message;

  if (!message || typeof message !== 'object' || !('data' in message)) {
    throw new Error('Missing Pub/Sub push data.');
  }

  const base64Data = message.data;

  if (typeof base64Data !== 'string' || base64Data.length === 0) {
    throw new Error('Pub/Sub push message data must be a non-empty base64 string.');
  }

  const payloadText = Buffer.from(base64Data, 'base64').toString('utf8');
  const attributes = toStringRecord('attributes' in message ? message.attributes : undefined);
  const messageIdValue =
    'messageId' in message && typeof message.messageId === 'string'
      ? message.messageId
      : 'message_id' in message && typeof message.message_id === 'string'
        ? message.message_id
        : 'push-request';
  const sourceSubscription =
    'subscription' in body && typeof body.subscription === 'string' ? body.subscription : undefined;

  return parseProcessingPayload(payloadText, attributes, messageIdValue, sourceSubscription);
}

async function cleanupLocalFiles(
  inputFileName: string,
  outputFileName: string,
  thumbnailFileName?: string,
) {
  const cleanupTargets = [
    deleteRawVideo(inputFileName),
    deleteProcessedVideo(outputFileName),
    thumbnailFileName ? deleteThumbnail(thumbnailFileName) : Promise.resolve(),
  ];
  const cleanupResults = await Promise.allSettled(cleanupTargets);

  cleanupResults.forEach((result, index) => {
    if (result.status === 'rejected') {
      const fileName =
        index === 0 ? inputFileName : index === 1 ? outputFileName : thumbnailFileName;
      console.error(`Cleanup error for ${fileName}:`, result.reason);
    }
  });
}

async function publishDeadLetterMessage(event: ProcessingEvent, payload: DeadLetterPayload) {
  if (!deadLetterTopicName) {
    console.warn(
      `Retry limit reached for ${payload.videoId}, but VIDEO_PROCESSING_DEAD_LETTER_TOPIC is not configured.`,
    );
    return;
  }

  const deadLetterTopic: Topic = pubsub.topic(deadLetterTopicName);

  await deadLetterTopic.publishMessage({
    data: Buffer.from(
      JSON.stringify({
        ...payload,
        originalAttributes: event.attributes,
        originalMessageId: event.messageId,
        originalPayload: event.payloadText,
        publishedAt: new Date().toISOString(),
      }),
    ),
    attributes: {
      attemptCount: String(payload.attemptCount),
      originalMessageId: event.messageId,
      sourceSubscription: event.sourceSubscription ?? 'http-push',
      videoId: payload.videoId,
    },
  });

  console.log(`Published ${payload.videoId} to dead-letter topic ${deadLetterTopicName}.`);
}

async function processProcessingEvent(event: ProcessingEvent): Promise<ProcessResult> {
  let outputFileName = '';
  let thumbnailFileName = '';
  let videoId = '';
  let uid = '';
  let shouldCleanupLocalFiles = false;
  let attemptCount = 0;

  try {
    outputFileName = `processed-${event.inputFileName}`;
    videoId = getVideoId(event.inputFileName);
    uid = getUidFromVideoId(videoId);
    thumbnailFileName = `thumbnail-${videoId}.jpg`;

    if (event.eventType && event.eventType !== 'OBJECT_FINALIZE') {
      console.log(`Skipping ${event.eventType} event for ${event.inputFileName}.`);
      return { status: 'skipped' };
    }

    const claimResult = await claimVideoForProcessing(videoId, uid, maxProcessingAttempts);
    attemptCount = claimResult.attemptCount;

    if (claimResult.status === 'skipped') {
      if (claimResult.reason === 'exhausted') {
        return {
          payload: {
            attemptCount,
            errorMessage: 'Retry limit already exceeded before processing resumed.',
            inputFileName: event.inputFileName,
            uid,
            videoId,
          },
          status: 'dead-letter',
        };
      }

      console.log(`Skipping ${videoId}: ${claimResult.reason}.`);
      return { status: 'skipped' };
    }

    shouldCleanupLocalFiles = true;

    console.log(`Processing ${videoId}, attempt ${attemptCount}/${maxProcessingAttempts}.`);

    console.log(`Downloading ${event.inputFileName}...`);
    await downloadRawVideo(event.inputFileName);

    console.log(`Converting ${event.inputFileName}...`);
    await convertVideo(event.inputFileName, outputFileName);

    console.log(`Uploading ${outputFileName}...`);
    await uploadProcessedVideo(outputFileName);

    let persistedThumbnailFileName: string | undefined;

    try {
      console.log(`Generating ${thumbnailFileName}...`);
      await generateThumbnail(outputFileName, thumbnailFileName);

      console.log(`Uploading ${thumbnailFileName}...`);
      await uploadProcessedThumbnail(thumbnailFileName);
      persistedThumbnailFileName = thumbnailFileName;
    } catch (thumbnailError) {
      console.error(`Thumbnail generation failed for ${videoId}:`, thumbnailError);
    }

    await markVideoAsProcessed(videoId, outputFileName, persistedThumbnailFileName);

    await deleteRawVideoFromBucket(event.inputFileName).catch((storageError) => {
      console.error(`Error deleting raw video ${event.inputFileName}:`, storageError);
    });

    console.log(`Video processing complete for ${videoId}.`);
    return { status: 'completed' };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    console.error(`Error processing ${videoId || event.inputFileName || event.messageId}:`, error);

    if (!videoId) {
      return {
        errorMessage: 'Unable to map the upload to a video document.',
        status: 'retry',
      };
    }

    await markVideoAsFailed(videoId, errorMessage).catch((firestoreError) => {
      console.error(`Error marking ${videoId} as failed:`, firestoreError);
    });

    if (attemptCount >= maxProcessingAttempts) {
      return {
        payload: {
          attemptCount,
          errorMessage,
          inputFileName: event.inputFileName,
          uid,
          videoId,
        },
        status: 'dead-letter',
      };
    }

    return {
      errorMessage,
      status: 'retry',
    };
  } finally {
    if (shouldCleanupLocalFiles && event.inputFileName && outputFileName) {
      console.log('Cleaning up local files...');
      await cleanupLocalFiles(event.inputFileName, outputFileName, thumbnailFileName);
    }
  }
}

async function handlePullMessage(message: Message) {
  let processingEvent: ProcessingEvent;

  try {
    processingEvent = parsePullMessage(message);
  } catch (error) {
    console.error(`Acknowledging malformed Pub/Sub message ${message.id}:`, error);
    message.ack();
    return;
  }

  const result = await processProcessingEvent(processingEvent);

  if (result.status === 'completed' || result.status === 'skipped') {
    message.ack();
    return;
  }

  if (result.status === 'dead-letter') {
    try {
      await publishDeadLetterMessage(processingEvent, result.payload);
      message.ack();
      return;
    } catch (deadLetterError) {
      console.error(
        `Error publishing ${result.payload.videoId} to the dead-letter topic:`,
        deadLetterError,
      );
      message.nack();
      return;
    }
  }

  message.nack();
}

async function startHealthServer() {
  return new Promise<void>((resolve, reject) => {
    healthServer = app
      .listen(port, () => {
        console.log(`Processor service is running at http://localhost:${port}`);
        resolve();
      })
      .on('error', reject);
  });
}

function startWorker() {
  if (!processingSubscriptionName) {
    console.log('VIDEO_PROCESSING_SUBSCRIPTION not set. Running in HTTP push mode only.');
    return;
  }

  workerSubscription = pubsub.subscription(processingSubscriptionName, {
    flowControl: {
      allowExcessMessages: false,
      maxMessages: maxSubscriberMessages,
    },
    streamingOptions: {
      maxStreams: maxSubscriberStreams,
    },
  });

  workerSubscription.on('debug', (debugMessage) => {
    console.warn(`Pub/Sub debug: ${debugMessage.message}`);
  });

  workerSubscription.on('error', (error) => {
    console.error('Pub/Sub subscription error:', error);
  });

  workerSubscription.on('close', () => {
    console.log('Pub/Sub subscription closed.');
  });

  workerSubscription.on('message', (message) => {
    void handlePullMessage(message);
  });

  console.log(
    `Pull worker subscribed to ${processingSubscriptionName} with max ${maxSubscriberMessages} in-flight message(s).`,
  );
}

async function shutdown(signal: string) {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  console.log(`Received ${signal}. Shutting down video processor...`);

  const shutdownResults = await Promise.allSettled([
    workerSubscription?.close(),
    new Promise<void>((resolve, reject) => {
      if (!healthServer) {
        resolve();
        return;
      }

      healthServer.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    }),
  ]);

  shutdownResults.forEach((result) => {
    if (result.status === 'rejected') {
      console.error('Shutdown error:', result.reason);
    }
  });
}

async function main() {
  await startHealthServer();
  startWorker();
}

process.on('SIGINT', () => {
  void shutdown('SIGINT').finally(() => process.exit(0));
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM').finally(() => process.exit(0));
});

void main().catch((error) => {
  console.error('Video processing service failed to start:', error);
  process.exit(1);
});
