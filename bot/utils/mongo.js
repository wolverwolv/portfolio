import { MongoClient, ObjectId, GridFSBucket } from 'mongodb';
import dotenv from 'dotenv';
import CONFIG from '../config.js';

dotenv.config();

export const MONGODB_URI = CONFIG.MONGODB_URI || process.env.MONGODB_URI || "mongodb+srv://Wolverwolv:wolv71950f@minehavenutility.ldyo9.mongodb.net/?appName=MinehavenUtility";

let client;
let db;
let gridFSBucket;

export async function connectMongo() {
  if (db) return db;
  client = new MongoClient(MONGODB_URI, { maxPoolSize: 10 });
  await client.connect();
  db = client.db();
  gridFSBucket = new GridFSBucket(db, { bucketName: 'images' });
  console.log('Bot connected to MongoDB');
  return db;
}

export function getDb() {
  if (!db) throw new Error('MongoDB not connected yet. Call connectMongo() first');
  return db;
}

export function getGridFSBucket() {
  if (!gridFSBucket) throw new Error('MongoDB not connected yet. Call connectMongo() first');
  return gridFSBucket;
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

    const bucket = getGridFSBucket();

    return new Promise((resolve, reject) => {
      const uploadStream = bucket.openUploadStream(filename, {
        metadata: { contentType, uploadedAt: new Date() }
      });

      uploadStream.on('finish', () => {
        console.log(`Uploaded image to GridFS: ${uploadStream.id}`);
        resolve(uploadStream.id.toString());
      });

      uploadStream.on('error', (err) => {
        console.error('GridFS Upload Error:', err);
        reject(err);
      });

      uploadStream.end(buffer);
    });
  } catch (err) {
    console.error('Image Upload Error:', err);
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
    const bucket = getGridFSBucket();

    return new Promise((resolve, reject) => {
      const uploadStream = bucket.openUploadStream(filename, {
        metadata: { contentType, uploadedAt: new Date(), migrated: true }
      });

      uploadStream.on('finish', () => {
        console.log(`Migrated image to GridFS: ${uploadStream.id}`);
        resolve(uploadStream.id.toString());
      });

      uploadStream.on('error', (err) => {
        console.error('GridFS Migration Error:', err);
        reject(err);
      });

      uploadStream.end(buffer);
    });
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
