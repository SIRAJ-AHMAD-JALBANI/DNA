import { useEffect, useState } from 'react'

const initialState = { title: '', description: '', sourceType: 'YOUTUBE', youtubeUrl: '', cloudflareVideoId: '', thumbnailUrl: '' }

function VideoManager() {
  const [form, setForm] = useState(initialState)
  const [videos, setVideos] = useState([])
  const [message, setMessage] = useState('')

  const loadVideos = async () => {
    const response = await fetch('http://localhost:4000/api/admin/videos', { credentials: 'include' })
    const data = await response.json()
    if (response.ok) setVideos(data.videos || [])
  }

  useEffect(() => { loadVideos() }, [])

  const submit = async (event) => {
    event.preventDefault()
    setMessage('')
    const response = await fetch('http://localhost:4000/api/admin/videos', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const data = await response.json()
    if (!response.ok) return setMessage(data.error || 'Unable to publish video.')
    setForm(initialState)
    setMessage('Video published.')
    loadVideos()
  }

  const archive = async (id) => {
    const response = await fetch(`http://localhost:4000/api/admin/videos/${id}/archive`, { method: 'PATCH', credentials: 'include' })
    if (response.ok) setVideos((current) => current.filter((video) => video.id !== id))
  }

  return (
    <section className="video-manager">
      <div className="section-header"><p className="eyebrow">Video library</p><h2>Add a video</h2></div>
      <form className="video-form" onSubmit={submit}>
        <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
        <label>Source<select value={form.sourceType} onChange={(e) => setForm({ ...form, sourceType: e.target.value })}><option value="YOUTUBE">YouTube</option><option value="CLOUDFLARE">Cloudflare Stream</option></select></label>
        {form.sourceType === 'YOUTUBE' ? <label>YouTube URL<input type="url" placeholder="https://www.youtube.com/watch?v=..." value={form.youtubeUrl} onChange={(e) => setForm({ ...form, youtubeUrl: e.target.value })} required /></label> : <label>Cloudflare Stream video ID<input value={form.cloudflareVideoId} onChange={(e) => setForm({ ...form, cloudflareVideoId: e.target.value })} required /></label>}
        <label>Description<textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <button className="primary-btn" type="submit">Publish video</button>
        {message && <p className="form-message" role="status">{message}</p>}
      </form>
      <div className="admin-video-list">
        {videos.map((video) => <article className="pending-card" key={video.id}><div><h3>{video.title}</h3><p>{video.sourceType} · {video.status}</p></div><button className="secondary-btn" onClick={() => archive(video.id)}>Archive</button></article>)}
      </div>
    </section>
  )
}

export default VideoManager
