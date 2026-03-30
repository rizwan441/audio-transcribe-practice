import { config } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
config({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../.env') });
import cors from 'cors';
import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import crypto from 'crypto';
import { connectDb } from './db.js';
import { Transcription } from './models/Transcription.js';
import { getTranscriptionQueue } from './queue.js';
import { initCloudinary } from './services/cloudinary.js';

const app = express();
app.use(cors({
  origin: '*', // Allow access from literally anywhere
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['*']
}));

const PORT = Number(process.env.PORT || 3001);

const uploadsDir = path.resolve(process.cwd(), 'uploads');

async function ensureDirs() {
  await fs.mkdir(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    try {
      await ensureDirs();
      cb(null, uploadsDir);
    } catch (e) {
      cb(e);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '');
    cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 } // 100MB
});

function normalizeToWav16kMono({ inputPath, outputPath }) {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .outputOptions([
        '-ac 1', // mono
        '-ar 16000' // 16kHz
      ])
      .toFormat('wav')
      .on('end', resolve)
      .on('error', reject)
      .save(outputPath);
  });
}

app.get('/health', (req, res) => {
  res.json({ ok: true });
});

app.post('/api/transcriptions', upload.single('audio'), async (req, res) => {
  const uploaded = req.file?.path;
  if (!uploaded) return res.status(400).json({ error: 'No file uploaded (field name must be "audio")' });

  try {
    await connectDb();

    // Check if exactly identical audio file already exists in our DB
    const fileBuffer = await fs.readFile(uploaded);
    const fileHash = crypto.createHash('md5').update(fileBuffer).digest('hex');

    const existingDoc = await Transcription.findOne({ fileHash }).lean();
    if (existingDoc) {
      console.log(`[Deduplication] Bypassing upload! Served existing transcript for audio (MD5: ${fileHash})`);
      await fs.unlink(uploaded).catch(() => {});
      return res.json({ 
        jobId: existingDoc._id.toString(), 
        status: existingDoc.status, 
        cloudinaryUrl: existingDoc.cloudinary.secureUrl 
      });
    }

    const cloudinary = initCloudinary();

    // Cloudinary treats audio under "video" APIs.
    const result = await cloudinary.uploader.upload(uploaded, {
      resource_type: 'video',
      folder: 'audio_transcribe'
    });

    const doc = await Transcription.create({
      status: 'queued',
      fileHash: fileHash,
      cloudinary: {
        publicId: result.public_id,
        secureUrl: result.secure_url,
        bytes: result.bytes,
        durationSec: result.duration,
        originalFilename: req.file?.originalname
      }
    });

    const queue = getTranscriptionQueue();

    await queue.add(
      'transcribe',
      { transcriptionId: doc._id.toString() },
      {
        attempts: 4,
        backoff: { type: 'exponential', delay: 5000 }
      }
    );

    res.json({ jobId: doc._id.toString(), status: doc.status, cloudinaryUrl: doc.cloudinary.secureUrl });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to create transcription job' });
  } finally {
    try {
      await fs.unlink(uploaded);
    } catch {}
  }
});

app.get('/api/transcriptions/:id', async (req, res) => {
  try {
    await connectDb();
    const doc = await Transcription.findById(req.params.id).lean();
    if (!doc) return res.status(404).json({ error: 'Not found' });

    res.json({
      jobId: doc._id.toString(),
      status: doc.status,
      errorMessage: doc.errorMessage || '',
      transcriptText: doc.transcriptText || '',
      segments: doc.segments || [],
      cloudinary: doc.cloudinary
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to load job' });
  }
});

// --- GLOBAL EXPRESS ERROR HANDLER ---
app.use((err, req, res, next) => {
  console.error('\x1b[31m[Express Global Error]:\x1b[0m', err.stack || err.message || err);
  
  if (res.headersSent) {
    return next(err);
  }
  
  res.status(500).json({ error: 'Internal Server Error' });
});

// --- NODE PROCESS CRASH PROTECTION ---
process.on('uncaughtException', (err) => {
  console.error('\x1b[31m[CRITICAL] Uncaught Exception preventing crash:\x1b[0m', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('\x1b[31m[CRITICAL] Unhandled Promise Rejection preventing crash:\x1b[0m', reason);
});

app.listen(PORT, async () => {
  await ensureDirs();
  console.log(`Backend running on http://localhost:${PORT}`);
  console.log(`Worker has been started internally!`);
});

// Start the worker completely internally so a separate terminal is not needed!
import './worker.js';
