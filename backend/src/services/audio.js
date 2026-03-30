import path from 'path';
import fs from 'fs/promises';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegPath from 'ffmpeg-static';

ffmpeg.setFfmpegPath(ffmpegPath);

export async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true });
}

export function normalizeToWav16kMono({ inputPath, outputPath }) {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .outputOptions(['-ac 1', '-ar 16000'])
      .toFormat('wav')
      .on('end', resolve)
      .on('error', reject)
      .save(outputPath);
  });
}

export function withSafeBasename(filePath) {
  const base = path.basename(filePath);
  return base.replace(/[^a-zA-Z0-9._-]/g, '_');
}

