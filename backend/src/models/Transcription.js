import mongoose from 'mongoose';

const SegmentSchema = new mongoose.Schema(
  {
    idx: { type: Number, required: true },
    start: { type: Number, required: true },
    end: { type: Number, required: true },
    text: { type: String, required: true }
  },
  { _id: false }
);

const TranscriptionSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ['queued', 'processing', 'succeeded', 'failed'],
      default: 'queued',
      index: true
    },
    fileHash: { type: String, index: true },
    cloudinary: {
      publicId: { type: String, required: true },
      secureUrl: { type: String, required: true },
      bytes: { type: Number },
      durationSec: { type: Number },
      originalFilename: { type: String }
    },
    transcriptText: { type: String, default: '' },
    segments: { type: [SegmentSchema], default: [] },
    errorMessage: { type: String, default: '' }
  },
  { timestamps: true }
);

export const Transcription =
  mongoose.models.Transcription || mongoose.model('Transcription', TranscriptionSchema);

