import 'dotenv/config';
import express from 'express';
import { MongoClient, ObjectId, GridFSBucket, ServerApiVersion } from 'mongodb';
import cors from 'cors';
import path from 'path';

const app = express();

app.use(cors({
  origin: true,
  credentials: true
}));
app.use(express.json());

const mongoUri = process.env.MONGODB_URI || "mongodb+srv://Wolverwolv:wolv71950f@minehavenutility.ldyo9.mongodb.net/?appName=MinehavenUtility";
const mongoClient = new MongoClient(mongoUri, {
  maxPoolSize: 10,
  maxIdleTimeMS: 45000,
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
mongoClient.on('error', (err) => {
  console.error('MongoClient background error:', err.message);
});

let db;
let gridFSBucket;

function connectServerDB(attempt = 1) {
  mongoClient.connect()
    .then(() => {
      console.log('API Server connected to MongoDB');
      db = mongoClient.db();
      gridFSBucket = new GridFSBucket(db, { bucketName: 'images' });
    })
    .catch(err => {
      console.error(`MongoDB connection error (attempt ${attempt}):`, err.message);
      if (attempt < 5) {
        setTimeout(() => connectServerDB(attempt + 1), Math.min(15000, 2000 * attempt));
      }
    });
}
connectServerDB();

// --- Image Serving Endpoint (GridFS) ---
app.get('/api/images/:id', async (req, res) => {
  try {
    if (!db || !gridFSBucket) return res.status(503).json({ error: 'DB connecting...' });

    let fileId;
    try {
      fileId = new ObjectId(req.params.id);
    } catch {
      return res.status(400).json({ error: 'Invalid image ID' });
    }

    // Find the file metadata to get content type
    const files = await db.collection('images.files').find({ _id: fileId }).toArray();
    if (files.length === 0) {
      return res.status(404).json({ error: 'Image not found' });
    }

    const file = files[0];
    const contentType = file.metadata?.contentType || 'image/png';

    // Set headers for caching and content type
    res.set('Content-Type', contentType);
    res.set('Cache-Control', 'public, max-age=31536000, immutable'); // Cache for 1 year
    res.set('Content-Length', file.length);

    // Stream the image from GridFS
    const downloadStream = gridFSBucket.openDownloadStream(fileId);
    downloadStream.on('error', () => {
      res.status(404).json({ error: 'Image not found' });
    });
    downloadStream.pipe(res);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API Routes with Pagination and Lightweight Projection
app.get('/api/projects', async (req, res) => {
  try {
    if (!db) return res.status(503).json({ error: 'DB connecting...' });
    const limit = parseInt(req.query._limit) || 0;
    const skip = parseInt(req.query._skip) || 0;

    // Optimization: Only return the FIRST image for the card list to save bandwidth
    let query = db.collection('projects').find({}, {
      projection: {
        title: 1,
        type: 1,
        description: 1,
        stats: 1,
        createdAt: 1,
        images: { $slice: 1 } // Only get the first image
      }
    }).sort({ createdAt: -1 });

    if (skip > 0) query = query.skip(skip);
    if (limit > 0) query = query.limit(limit);

    const projects = await query.toArray();
    res.json(projects);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// New route to get FULL details (all images) for a specific project
app.get('/api/projects/:id', async (req, res) => {
  try {
    if (!db) return res.status(503).json({ error: 'DB connecting...' });
    const project = await db.collection('projects').findOne({ _id: new ObjectId(req.params.id) });
    if (!project) return res.status(404).json({ error: 'Not found' });
    res.json(project);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/reviews', async (req, res) => {
  try {
    if (!db) return res.status(503).json({ error: 'DB connecting...' });
    const limit = parseInt(req.query._limit) || 0;
    const skip = parseInt(req.query._skip) || 0;
    let query = db.collection('reviews').find().sort({ createdAt: -1 });
    if (skip > 0) query = query.skip(skip);
    if (limit > 0) query = query.limit(limit);
    const reviews = await query.toArray();
    res.json(reviews);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

const distPath = path.join(process.cwd(), 'dist');
app.use(express.static(distPath));
app.get(/.*/, (req, res) => res.sendFile(path.join(distPath, 'index.html')));

const PORT = process.env.PORT || 25649;
app.listen(PORT, () => console.log(`API Server running on port ${PORT}`));
