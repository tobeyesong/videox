import express from 'express';
import { PubSub, Message, Subscription, Topic } from '@google-cloud/pubsub';
import {
  convertVideo,
  deleteProcessedVideo,
  deleteRawVideo,
  deleteRawVideoFromBucket,
  downloadRawVideo,
  setupDirectories,
  uploadProcessedVideo,
} from './storage';
import {
  claimVideoForProcessing,
  markVideoAsFailed,
  markVideoAsProcessed,
} from './firestore';

setupDirectories();

const app = express();
const pubsub = new PubSub();

const port = Number(process.env.PORT || 3000);
const processingSubscriptionName = getRequiredEnv('VIDEO_PROCESSING_SUBSCRIPTION');
const deadLetterTopicName = process.env.VIDEO_PROCESSING_DEAD_LETTER_TOPIC;
const maxProcessingAttempts = getPositiveNumber('MAX_PROCESSING_ATTEMPTS', 5);
const maxSubscriberMessages = getPositiveNumber('SUBSCRIBER_MAX_MESSAGES', 1);
const maxSubscriberStreams = getPositiveNumber('SUBSCRIBER_MAX_STREAMS', 1);

let workerSubscription: Subscription | null = null;
let healthServer: ReturnType<typeof app.listen> | null = null;
let isShuttingDown = false;

app.get('/healthz', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    subscription: processingSubscriptionName,
    maxProcessingAttempts,
  });
});

app.use((_req, res) => {
  res.status(404).send('Not found.');
});

function getRequiredEnv(name: string) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable ${name}.`);
  }

  return value;
}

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

async function cleanupLocalFiles(inputFileName: string, outputFileName: string) {
  const cleanupResults = await Promise.allSettled([
    deleteRawVideo(inputFileName),
    deleteProcessedVideo(outputFileName),
  ]);

  cleanupResults.forEach((result, index) => {
    if (result.status === 'rejected') {
      const fileName = index === 0 ? inputFileName : outputFileName;
      console.error(`Cleanup error for ${fileName}:`, result.reason);
    }
  });
}

function getVideoId(fileName: string) {
  const extensionIndex = fileName.lastIndexOf('.');
  return extensionIndex === -1 ? fileName : fileName.slice(0, extensionIndex);
}

function getUidFromVideoId(videoId: string) {
  const separatorIndex = videoId.indexOf('-');
  return separatorIndex === -1 ? videoId : videoId.slice(0, separatorIndex);
}

function parseProcessingMessage(message: Message) {
  const payloadText = message.data.toString('utf8');
  const payload = payloadText ? JSON.parse(payloadText) : {};
  const inputFileName =
    typeof payload.name === 'string' && payload.name.length > 0
      ? payload.name
      : message.attributes.objectId;

  if (!inputFileName) {
    throw new Error('Missing object name in Pub/Sub message.');
  }

  return {
    inputFileName,
    eventType:
      typeof payload.eventType === 'string' && payload.eventType.length > 0
        ? payload.eventType
        : message.attributes.eventType,
  };
}

async function publishDeadLetterMessage(
  message: Message,
  payload: {
    attemptCount: number;
    errorMessage: string;
    inputFileName: string;
    videoId: string;
    uid: string;
  },
) {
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
        originalMessageId: message.id,
        originalAttributes: message.attributes,
        originalPayload: message.data.toString('utf8'),
        publishedAt: new Date().toISOString(),
      }),
    ),
    attributes: {
      sourceSubscription: processingSubscriptionName,
      originalMessageId: message.id,
      attemptCount: String(payload.attemptCount),
      videoId: payload.videoId,
    },
  });

  console.log(`Published ${payload.videoId} to dead-letter topic ${deadLetterTopicName}.`);
}

async function handleProcessingMessage(message: Message) {
  let inputFileName = '';
  let outputFileName = '';
  let videoId = '';
  let uid = '';
  let shouldCleanupLocalFiles = false;
  let attemptCount = 0;

  try {
    const parsedMessage = parseProcessingMessage(message);

    inputFileName = parsedMessage.inputFileName;
    outputFileName = `processed-${inputFileName}`;
    videoId = getVideoId(inputFileName);
    uid = getUidFromVideoId(videoId);

    if (parsedMessage.eventType && parsedMessage.eventType !== 'OBJECT_FINALIZE') {
      console.log(`Skipping ${parsedMessage.eventType} event for ${inputFileName}.`);
      message.ack();
      return;
    }

    const claimResult = await claimVideoForProcessing(videoId, uid, maxProcessingAttempts);
    attemptCount = claimResult.attemptCount;

    if (claimResult.status === 'skipped') {
      if (claimResult.reason === 'exhausted') {
        await publishDeadLetterMessage(message, {
          attemptCount,
          errorMessage: 'Retry limit already exceeded before processing resumed.',
          inputFileName,
          videoId,
          uid,
        });
      }

      console.log(`Skipping ${videoId}: ${claimResult.reason}.`);
      message.ack();
      return;
    }

    shouldCleanupLocalFiles = true;

    console.log(`Processing ${videoId}, attempt ${attemptCount}/${maxProcessingAttempts}.`);

    console.log(`Downloading ${inputFileName}...`);
    await downloadRawVideo(inputFileName);

    console.log(`Converting ${inputFileName}...`);
    await convertVideo(inputFileName, outputFileName);

    console.log(`Uploading ${outputFileName}...`);
    await uploadProcessedVideo(outputFileName);

    await markVideoAsProcessed(videoId, outputFileName);

    await deleteRawVideoFromBucket(inputFileName).catch((storageError) => {
      console.error(`Error deleting raw video ${inputFileName}:`, storageError);
    });

    console.log(`Video processing complete for ${videoId}.`);
    message.ack();
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    console.error(`Error processing ${videoId || inputFileName || message.id}:`, error);

    if (!inputFileName || !videoId) {
      console.error(`Acknowledging malformed Pub/Sub message ${message.id}.`);
      message.ack();
      return;
    }

    if (videoId) {
      await markVideoAsFailed(videoId, errorMessage).catch((firestoreError) => {
        console.error(`Error marking ${videoId} as failed:`, firestoreError);
      });
    }

    if (attemptCount >= maxProcessingAttempts && videoId && inputFileName) {
      try {
        await publishDeadLetterMessage(message, {
          attemptCount,
          errorMessage,
          inputFileName,
          videoId,
          uid,
        });
        message.ack();
        return;
      } catch (deadLetterError) {
        console.error(`Error publishing ${videoId} to the dead-letter topic:`, deadLetterError);
      }
    }

    message.nack();
  } finally {
    if (shouldCleanupLocalFiles && inputFileName && outputFileName) {
      console.log('Cleaning up local files...');
      await cleanupLocalFiles(inputFileName, outputFileName);
    }
  }
}

async function startHealthServer() {
  return new Promise<void>((resolve, reject) => {
    healthServer = app
      .listen(port, () => {
        console.log(`Health server is running at http://localhost:${port}`);
        resolve();
      })
      .on('error', reject);
  });
}

function startWorker() {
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
    void handleProcessingMessage(message);
  });

  console.log(
    `Worker subscribed to ${processingSubscriptionName} with max ${maxSubscriberMessages} in-flight message(s).`,
  );
}

async function shutdown(signal: string) {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  console.log(`Received ${signal}. Shutting down video worker...`);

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
  console.error('Video processing worker failed to start:', error);
  process.exit(1);
});
