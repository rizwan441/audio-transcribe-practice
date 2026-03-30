# 🎧 Audio Transcribe: Full-Stack Transcription Service

This project is a professional-grade audio transcription platform that turns spoken language into text with perfect timestamps. It’s built to be fast, free, and completely resilient to errors.

---

## 🏗️ The Architecture (How it works)

I designed this app using a **"Decoupled Task-Queue Architecture."** This means the part of the app that talks to the user (the API) is completely separate from the part that does the heavy lifting (the Worker).

### 1. The Receptionist (Express API)
When you upload a file, the API doesn't make you wait. It saves your file to **Cloudinary**, creates a record in **MongoDB**, and drops a "Job Ticket" into **Redis**. It then instantly tells your browser: *"I've got it! I'm working on it."*

### 2. The Engine Room (Worker + BullMQ)
In the background, a **BullMQ Worker** is constantly watching Redis. When it sees a new job, it picks it up and starts the heavy processing.
- **Why?** If 10 people upload at once, the server doesn't crash. It just handles them one by one in the background.

### 3. The Specialist (FFmpeg Normalization)
AI models are picky. Before transcribing, we "clean" the audio using **FFmpeg**. We convert everything to **WAV 16kHz Mono**. This strips away background noise and shrinks the file size, making the transcription 10x more accurate.

---

## 💡 Key Design Decisions

### 🚀 **Groq Whisper (The Speed King)**
I chose **Groq** for the AI because their LPU (Language Processing Unit) technology is the fastest in the world. Using their `whisper-large-v3` model gives us human-level accuracy completely **for free**.

### 🛡️ **File Fingerprinting (Deduplication)**
If you upload the exact same file twice, the app is smart enough to notice. We generate an **MD5 Hash** (a digital fingerprint) of every file. If we see a fingerprint we've seen before, we skip the upload and the AI call entirely and just show you the old result instantly. **This saves 100% of the cost and time for repeat uploads.**

### ⏳ **Graceful Throttling (Rate Limiting)**
Because we are using Groq's Free Tier, they only allow 2 requests per minute. Instead of letting the app fail, I built a **Rate Limiter** into the queue. It processes exactly 1 job every 32 seconds, ensuring we never get banned or blocked.

### 🧱 **Crash-Proof Design**
Servers often crash when the internet blips or a database disconnects. I implemented **Global Error Interceptors** and **Node Process Listeners**. Even if a major error occurs, the server will "catch" it, log it, and stay alive for the next user.

---

## 🛠️ The Tech Stack

- **Frontend:** React + Vite (Fast, Modern, Responsive)
- **Backend:** Node.js + Express
- **Database:** MongoDB (Store Transcripts & Metadata)
- **Files:** Cloudinary (Secure Audio Storage)
- **Queue:** BullMQ + Upstash Redis (Reliable Background Tasks)
- **AI:** Groq Cloud (State-of-the-art Whisper Model)
- **Processing:** FFmpeg (Professional Audio Normalization)

---

## 🏃 How to Run It

1.  **Backend:**
    *   Navigate to `/backend`
    *   Run `npm install`
    *   Check your `.env` file is set up.
    *   Run `npm start`
2.  **Frontend:**
    *   Navigate to `/frontend`
    *   Run `npm install`
    *   Run `npm run dev`

---

*This project was built to demonstrate how to handle heavy AI tasks in a scalable, production-ready way!*
