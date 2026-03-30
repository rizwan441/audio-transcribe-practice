import OpenAI from 'openai';
import fs from 'fs/promises';
import { toFile } from 'openai';

export async function transcribeWavWithTimestamps(wavPath) {
  const groqKey = process.env.GROQ_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;
  
  if (!groqKey && !openAiKey) {
    throw new Error('Missing API Key (Need either GROQ_API_KEY or OPENAI_API_KEY)');
  }

  const apiKey = groqKey || openAiKey;
  const baseURL = groqKey ? "https://api.groq.com/openai/v1" : undefined;
  const model = groqKey ? "whisper-large-v3" : "whisper-1";

  const openai = new OpenAI({ apiKey, baseURL });
  
  // Fix Node fetch connection issues by uploading the file fully into memory
  const fileBuffer = await fs.readFile(wavPath);
  const fileItem = await toFile(fileBuffer, 'audio.wav', { type: 'audio/wav' });

  const response = await openai.audio.transcriptions.create({
    file: fileItem,
    model: model,
    response_format: 'verbose_json'
  });

  return {
    text: response.text || '',
    segments: (response.segments || []).map((s, idx) => ({
      idx,
      start: s.start,
      end: s.end,
      text: s.text
    }))
  };
}

