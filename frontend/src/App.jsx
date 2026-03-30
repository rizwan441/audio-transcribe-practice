import { useMemo, useRef, useState } from 'react'
import './App.css'

function App() {
  const [file, setFile] = useState(null)
  const [isUploading, setIsUploading] = useState(false)
  const [isDragOver, setIsDragOver] = useState(false)
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const [segments, setSegments] = useState([])
  const [jobId, setJobId] = useState('')
  const [status, setStatus] = useState('')
  const inputRef = useRef(null)

  const backendUrl = useMemo(() => {
    return import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
  }, [])

  function setPickedFile(f) {
    setError('')
    setText('')
    setSegments([])
    setJobId('')
    setStatus('')
    setFile(f || null)
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes)) return ''
    const units = ['B', 'KB', 'MB', 'GB']
    let v = bytes
    let i = 0
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024
      i += 1
    }
    return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
  }

  async function onTranscribe(e) {
    e.preventDefault()
    setError('')
    setText('')
    setSegments([])
    setJobId('')
    setStatus('')

    if (!file) {
      setError('Pick an audio file first.')
      return
    }

    const form = new FormData()
    form.append('audio', file)

    setIsUploading(true)
    try {
      const res = await fetch(`${backendUrl}/api/transcriptions`, {
        method: 'POST',
        body: form
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)

      const newJobId = data.jobId
      setJobId(newJobId || '')
      setStatus(data.status || 'queued')

      // Poll job status until done
      if (!newJobId) throw new Error('Missing jobId from server')
      for (let i = 0; i < 120; i += 1) {
        await new Promise((r) => setTimeout(r, 1500))
        const sres = await fetch(`${backendUrl}/api/transcriptions/${newJobId}`)
        const sdata = await sres.json().catch(() => ({}))
        if (!sres.ok) throw new Error(sdata.error || `Status failed (${sres.status})`)
        setStatus(sdata.status || '')
        if (sdata.status === 'failed') throw new Error(sdata.errorMessage || 'Transcription failed')
        if (sdata.status === 'succeeded') {
          setText(sdata.transcriptText || '')
          setSegments(Array.isArray(sdata.segments) ? sdata.segments : [])
          break
        }
      }
    } catch (err) {
      setError(err?.message || 'Upload failed')
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <>
      <div className="bg">
        <div className="bgBlob blobA" />
        <div className="bgBlob blobB" />
        <div className="bgGrid" />
      </div>

      <main className="page">
        <header className="header">
          <div className="brand">
            <div className="logoMark" aria-hidden="true" />
            <div className="brandText">
              <h1>Audio Transcribe</h1>
              <p className="sub">
                Upload audio → normalize → transcribe → get timestamped segments.
              </p>
            </div>
          </div>

          <div className="meta">
            <span className="pill">
              Backend <code>{backendUrl}</code>
            </span>
            {jobId ? (
              <span className="pill subtle">
                Job <code>{jobId}</code>
              </span>
            ) : null}
            {status ? <span className="pill subtle">Status: {status}</span> : null}
            <span className="pill subtle">WAV 16kHz mono</span>
            <span className="pill subtle">Segments w/ timestamps</span>
          </div>
        </header>

        <section className="card">
          <form onSubmit={onTranscribe} className="form">
            <div
              className={`drop ${isDragOver ? 'dragOver' : ''} ${file ? 'hasFile' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click()
              }}
              onDragEnter={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setIsDragOver(true)
              }}
              onDragOver={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setIsDragOver(true)
              }}
              onDragLeave={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setIsDragOver(false)
              }}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setIsDragOver(false)
                const f = e.dataTransfer?.files?.[0]
                if (f) setPickedFile(f)
              }}
            >
              <input
                ref={inputRef}
                style={{ display: 'none' }}
                type="file"
                accept="audio/*"
                onChange={(e) => setPickedFile(e.target.files?.[0] || null)}
                onClick={(e) => e.stopPropagation()}
              />

              <div className="dropIcon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path
                    d="M12 3v10m0 0 4-4m-4 4-4-4"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <div className="dropText">
                <div className="dropTitle">
                  {file ? 'Ready to transcribe' : 'Drop your audio here'}
                </div>
                <div className="dropSub">
                  {file
                    ? `${file.name} • ${formatBytes(file.size)}`
                    : 'or click to choose a file (MP3, WAV, M4A, AAC, etc.)'}
                </div>
              </div>

              {file ? (
                <button
                  type="button"
                  className="linkBtn"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setPickedFile(null)
                    if (inputRef.current) inputRef.current.value = ''
                  }}
                >
                  Remove
                </button>
              ) : null}
            </div>

            <div className="row">
              <button className="btn primary" type="submit" disabled={isUploading}>
                {isUploading ? 'Transcribing…' : 'Transcribe'}
              </button>
              <button
                className="btn ghost"
                type="button"
                disabled={isUploading || (!text && !segments.length)}
                onClick={() => {
                  setError('')
                  setText('')
                  setSegments([])
                  setJobId('')
                  setStatus('')
                }}
              >
                Clear result
              </button>
              <span className="hint">Max upload: 100MB • Best results: clear speech</span>
            </div>
          </form>

          {error ? <div className="error">{error}</div> : null}
        </section>

        {isUploading ? (
          <section className="card card-pulse">
            <div className="loading">
              <div className="spinner" aria-hidden="true" />
              <div>
                <div className="loadingTitle">
                  {!status ? 'Uploading Audio securely...' :
                    status === 'queued' ? 'You are in the queue...' :
                      'Transcribing with Whisper...'}
                </div>
                <div className="loadingSub">
                  {!status ? 'Sending raw file to Cloudinary before transcription.' :
                    status === 'queued' ? 'Waiting for an available transcription worker.' :
                      'Normalizing audio and running heavy AI models. Almost done!'}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {text ? (
          <section className="card">
            <div className="cardHead">
              <h2>Transcript</h2>
              <button
                className="btn tiny"
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(text)
                  } catch { }
                }}
              >
                Copy
              </button>
            </div>
            <pre className="transcript">{text}</pre>
          </section>
        ) : null}

        {segments.length ? (
          <section className="card">
            <div className="cardHead">
              <h2>Segments</h2>
              <span className="pill subtle">{segments.length} segments</span>
            </div>
            <div className="tableWrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Start</th>
                    <th>End</th>
                    <th>Text</th>
                  </tr>
                </thead>
                <tbody>
                  {segments.map((s, idx) => (
                    <tr key={idx}>
                      <td>{Number(s.start).toFixed(2)}s</td>
                      <td>{Number(s.end).toFixed(2)}s</td>
                      <td>{s.text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        <footer className="footer">
          <span className="footerText">
            Tip: if your file is noisy, try re-exporting as WAV 16kHz mono before uploading.
          </span>
        </footer>
      </main>
    </>
  )
}

export default App
