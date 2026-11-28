import { useEffect, useState } from 'react'
import SiteLayout from '../components/SiteLayout.jsx'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

function ResearchPage() {
  const [auth, setAuth] = useState({ checked: false, authenticated: false })
  const [file, setFile] = useState(null)
  const [experiment, setExperiment] = useState(null)
  const [message, setMessage] = useState('')
  const [isWorking, setIsWorking] = useState(false)

  useEffect(() => {
    fetch(`${API_URL}/api/auth/me`, { credentials: 'include' })
      .then(async (response) => {
        const data = await response.json()
        setAuth({ checked: true, authenticated: response.ok && Boolean(data.user) })
      })
      .catch(() => setAuth({ checked: true, authenticated: false }))
  }, [])

  const validateFile = (selectedFile) => {
    if (!selectedFile) return 'Select a file.'
    if (selectedFile.size > 10 * 1024 * 1024) return 'The maximum upload size is 10 MB.'
    const allowed = /\.(txt|pdf|png|jpg|jpeg|csv|zip)$/i
    if (!allowed.test(selectedFile.name)) return 'Supported formats: TXT, PDF, PNG, JPG, CSV, and ZIP.'
    return ''
  }

  const upload = async (event) => {
    event.preventDefault()
    const validationError = validateFile(file)
    if (validationError) {
      setMessage(validationError)
      return
    }

    setIsWorking(true)
    setMessage('')
    try {
      const formData = new FormData()
      formData.append('file', file)
      const response = await fetch(`${API_URL}/api/research/experiments`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to upload the file.')
      setExperiment(data.experiment)
      setMessage('File uploaded and experiment created.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setIsWorking(false)
    }
  }

  const runAction = async (action) => {
    if (!experiment?.publicId) return
    setIsWorking(true)
    setMessage('')
    try {
      const response = await fetch(`${API_URL}/api/research/experiments/${experiment.publicId}/${action}`, {
        method: 'POST',
        credentials: 'include',
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || `Unable to ${action} the experiment.`)
      setExperiment(data.experiment)
      setMessage(action === 'encode' ? 'DNA encoding completed.' : 'Decoding completed.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setIsWorking(false)
    }
  }

  const downloadRecoveredFile = async () => {
    if (!experiment?.publicId) return
    try {
      const response = await fetch(`${API_URL}/api/research/experiments/${experiment.publicId}/download`, {
        credentials: 'include',
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Unable to download the recovered file.')
      }
      const blob = await response.blob()
      const disposition = response.headers.get('Content-Disposition') || ''
      const match = disposition.match(/filename="([^"]+)"/)
      const downloadName = match?.[1] || `recovered-${experiment.originalFile?.name || 'file'}`
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = downloadName
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(objectUrl)
    } catch (error) {
      setMessage(error.message)
    }
  }

  if (!auth.checked) {
    return <SiteLayout><main className="subpage"><p className="section-copy">Checking authentication...</p></main></SiteLayout>
  }

  if (!auth.authenticated) {
    return <SiteLayout><main className="subpage"><p className="eyebrow">Private research workspace</p><h1>Sign in to run DNA storage experiments.</h1><p className="section-copy">Research experiments require an authenticated account.</p></main></SiteLayout>
  }

  return (
    <SiteLayout>
      <main className="subpage research-page">
        <p className="eyebrow">DNA Encoding Studio</p>
        <h1>Store, encode, and recover a file.</h1>
        <p className="subpage-intro">This milestone provides exact baseline encoding and verified file reconstruction.</p>

        <form className="research-upload" onSubmit={upload}>
          <label>
            Supported file
            <input
              type="file"
              accept=".txt,.pdf,.png,.jpg,.jpeg,.csv,.zip"
              onChange={(event) => setFile(event.target.files?.[0] || null)}
              required
            />
          </label>
          {file && <p className="research-file-meta">{file.name} · {Math.ceil(file.size / 1024)} KB</p>}
          <button className="primary-btn" type="submit" disabled={isWorking}>Upload and create experiment</button>
        </form>

        {message && <p className="form-message" role="status">{message}</p>}

        {experiment && (
          <section className="research-results">
            <div className="research-summary">
              <div><span>Experiment</span><strong>{experiment.publicId}</strong></div>
              <div><span>Status</span><strong>{experiment.status}</strong></div>
              {experiment.originalFile && <div><span>Original SHA-256</span><strong className="hash-value">{experiment.originalFile.sha256}</strong></div>}
            </div>

            <div className="research-actions">
              <button
                className="primary-btn"
                type="button"
                onClick={() => runAction('encode')}
                disabled={isWorking || experiment.encoding?.status === 'COMPLETED'}
              >
                {experiment.encoding?.status === 'COMPLETED' ? 'Encoding complete' : 'Encode DNA'}
              </button>
              <button
                className="secondary-btn"
                type="button"
                onClick={() => runAction('decode')}
                disabled={isWorking || experiment.encoding?.status !== 'COMPLETED'}
              >
                Decode and recover
              </button>
            </div>

            {experiment.encoding?.chunks?.length > 0 && (
              <section className="sequence-panel">
                <div className="section-header">
                  <p className="eyebrow">Generated DNA</p>
                  <h2>{experiment.encoding.sequenceCount} sequence chunk(s)</h2>
                </div>
                <div className="sequence-list">
                  {experiment.encoding.chunks.map((chunk) => (
                    <article className="sequence-card" key={chunk.sequenceId}>
                      <strong>{chunk.sequenceId}</strong>
                      <code>{chunk.sequence || '(empty sequence)'}</code>
                      <small>{chunk.nucleotideLength} nucleotides · {chunk.paddingLength} padding bits</small>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {experiment.recovery && (
              <section className="recovery-panel">
                <p className="eyebrow">Integrity verification</p>
                <h2>{experiment.recovery.success ? 'Exact recovery verified' : 'Recovery failed'}</h2>
                <p>{experiment.recovery.reasonMessage}</p>
                <div className="hash-comparison">
                  <div><span>Original</span><code>{experiment.recovery.originalSha256}</code></div>
                  <div><span>Recovered</span><code>{experiment.recovery.recoveredSha256 || 'Not available'}</code></div>
                </div>
                {experiment.recovery.success && (
                  <button className="primary-btn" type="button" onClick={downloadRecoveredFile}>Download recovered file</button>
                )}
              </section>
            )}
          </section>
        )}
      </main>
    </SiteLayout>
  )
}

export default ResearchPage
