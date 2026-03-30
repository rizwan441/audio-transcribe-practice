import { config } from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
config({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../.env') });
import path from 'path';
import fs from 'fs/promises';
import { createWriteStream } from 'fs';
import axios from 'axios';
import crypto from 'crypto';
import { Worker } from 'bullmq';

import { connectDb } from './db.js';
import { getRedisConnection } from './queue.js';
import { Transcription } from './models/Transcription.js';
import { ensureDir, normalizeToWav16kMono } from './services/audio.js';
import { transcribeWavWithTimestamps } from './services/transcribe.js';

const tmpDir = path.resolve(process.cwd(), 'tmp');

async function downloadToFile(url, outPath) {
  const res = await axios.get(url, { responseType: 'stream' });
  await new Promise((resolve, reject) => {
    const writer = createWriteStream(outPath);
    res.data.pipe(writer);
    writer.on('finish', resolve);
    writer.on('error', reject);
  });
}

async function processJob(job) {
  await connectDb();
  await ensureDir(tmpDir);

  const { transcriptionId } = job.data || {};
  if (!transcriptionId) throw new Error('Missing transcriptionId');

  const doc = await Transcription.findById(transcriptionId);
  if (!doc) throw new Error(`Job not found: ${transcriptionId}`);

  if (doc.status === 'succeeded') {
    return { skipped: true };
  }

  doc.status = 'processing';
  doc.errorMessage = '';
  await doc.save();

  const inputPath = path.join(tmpDir, `${Date.now()}-${crypto.randomUUID()}-input`);
  const wavPath = path.join(tmpDir, `${Date.now()}-${crypto.randomUUID()}-16k-mono.wav`);

  try {
    await downloadToFile(doc.cloudinary.secureUrl, inputPath);
    await normalizeToWav16kMono({ inputPath, outputPath: wavPath });

    const { text, segments } = await transcribeWavWithTimestamps(wavPath);

    doc.transcriptText = text;
    doc.segments = segments;
    doc.status = 'succeeded';
    await doc.save();

    return { ok: true, segments: segments.length };
  } catch (e) {
    doc.status = 'failed';
    doc.errorMessage = e?.message || 'Transcription failed';
    await doc.save();
    throw e;
  } finally {
    try {
      await fs.unlink(inputPath);
    } catch {}
    try {
      await fs.unlink(wavPath);
    } catch {}
  }
}

const concurrency = Number(process.env.WORKER_CONCURRENCY || 1);

const redis = getRedisConnection();
try {
  await redis.connect();
} catch {
  console.error('Redis is not reachable. Start Redis and re-run: npm run worker');
  process.exit(1);
}

// Groq Free Tier has a strict 2 RPM limit for Whisper.
// This limits BullMQ automatically to exactly 1 request per 32 seconds (~1.8 RPM)
const workerOptions = { 
  connection: redis, 
  concurrency,
  limiter: {
    max: 1,           // Process 1 job
    duration: 32000   // Every 32 seconds
  }
};

new Worker('transcriptions', processJob, workerOptions);

console.log(`Worker running locally and gracefully throttling API requests (max 1 job per 32s)`);

