import { MongoClient, ObjectId, GridFSBucket, ServerApiVersion } from 'mongodb';
import dotenv from 'dotenv';
import CONFIG from '../config.js';

dotenv.config();

export const MONGODB_URI = CONFIG.MONGODB_URI || process.env.MONGODB_URI || "mongodb+srv://Wolverwolv:wolv71950f@minehavenutility.ldyo9.mongodb.net/?appName=MinehavenUtility";

let client;
let db;
let gridFSBucket;
let connectingPromise = null;

export async function connectMongo() {
  if (db) return db;
  if (connectingPromise) return connectingPromise;

  connectingPromise = (async () => {
    try {
      if (!client) {
        client = new MongoClient(MONGODB_URI, {
          maxPoolSize: 10,
          minPoolSize: 0,
          maxIdleTimeMS: 15000,
          serverSelectionTimeoutMS: 10000,
          connectTimeoutMS: 10000,
          socketTimeoutMS: 45000,
          retryWrites: true,
          retryReads: true,
          serverApi: {
            version: ServerApiVersion.v1,
            strict: false,
            deprecationErrors: false,
          },
        });
        client.on('error', (err) => {
          console.error('MongoClient background error:', err.message);
        });
      }
      await client.connect();
      db = client.db();
      gridFSBucket = new GridFSBucket(db, { bucketName: 'images' });
      console.log('Bot connected to MongoDB');
      return db;
    } catch (err) {
      db = null;
      gridFSBucket = null;
      throw err;
    } finally {
      connectingPromise = null;
    }
  })();

  return connectingPromise;
}

export function getDb() {
  if (!db) throw new Error('MongoDB not connected yet. Call connectMongo() first');
  return db;
}

export function getGridFSBucket() {
  if (!gridFSBucket) throw new Error('MongoDB not connected yet. Call connectMongo() first');
  return gridFSBucket;
}

async function uploadBufferToGridFS(buffer, filename, metadata, maxRetries = 2) {
  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    let bucket;
    let streamId = null;
    try {
      await connectMongo();
      bucket = getGridFSBucket();

      const id = await new Promise((resolve, reject) => {
        const uploadStream = bucket.openUploadStream(filename, { metadata });
        streamId = uploadStream.id;

        uploadStream.on('finish', () => {
          resolve(uploadStream.id.toString());
        });

        uploadStream.on('error', (err) => {
          reject(err);
        });

        uploadStream.end(buffer);
      });

      return id;
    } catch (err) {
      if (bucket && streamId) {
        await bucket.delete(streamId).catch(() => {});
      }

      const isTransientNetwork =
        err?.name === 'MongoNetworkError' ||
        err?.errorLabelSet?.has?.('ResetPool') ||
        err?.errorLabelSet?.has?.('RetryableWriteError');

      if (isTransientNetwork && attempt <= maxRetries) {
        console.warn(`GridFS upload transient error (attempt ${attempt}/${maxRetries + 1}), refreshing connection and retrying...`, err.message);
        await closeMongo().catch(() => {});
        await new Promise((r) => setTimeout(r, 400 * attempt));
        continue;
      }

      throw err;
    }
  }
  return null;
}

/**
 * Upload an image to MongoDB GridFS from a URL (e.g. Discord attachment URL).
 * Returns the GridFS file ID as a string, or null on failure.
 */
export async function uploadImageToGridFS(imageUrl, filename = 'image.png') {
  try {
    const response = await fetch(imageUrl);
    if (!response.ok) {
      console.error(`Failed to fetch image from URL: ${imageUrl}`);
      return null;
    }

    const contentType = response.headers.get('content-type') || 'image/png';
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const id = await uploadBufferToGridFS(buffer, filename, {
      contentType,
      uploadedAt: new Date(),
    });
    console.log(`Uploaded image to GridFS: ${id}`);
    return id;
  } catch (err) {
    console.error('GridFS Upload Error:', err);
    return null;
  }
}

/**
 * Upload a raw base64 data URI string to GridFS (for migration).
 * Returns the GridFS file ID as a string, or null on failure.
 */
export async function uploadBase64ToGridFS(base64String, filename = 'migrated.png') {
  try {
    let contentType = 'image/png';
    let rawBase64 = base64String;

    if (base64String.includes('data:')) {
      const match = base64String.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        contentType = match[1];
        rawBase64 = match[2];
      }
    }

    const buffer = Buffer.from(rawBase64, 'base64');
    const id = await uploadBufferToGridFS(buffer, filename, {
      contentType,
      uploadedAt: new Date(),
      migrated: true,
    });
    console.log(`Migrated image to GridFS: ${id}`);
    return id;
  } catch (err) {
    console.error('Base64 to GridFS Error:', err);
    return null;
  }
}

/**
 * Delete an image from GridFS by its ID.
 */
export async function deleteImageFromGridFS(fileIdString) {
  try {
    const bucket = getGridFSBucket();
    await bucket.delete(new ObjectId(fileIdString));
    console.log(`Deleted image from GridFS: ${fileIdString}`);
  } catch (err) {
    console.error('GridFS Delete Error:', err);
  }
}

export async function closeMongo() {
  if (client) await client.close();
  client = null;
  db = null;
  gridFSBucket = null;
}

export { ObjectId };
