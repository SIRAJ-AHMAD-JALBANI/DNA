import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import SiteLayout from '../components/SiteLayout.jsx'

function VideoPage() {
  const { id } = useParams()
  const [video, setVideo] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch(`http://localhost:4000/api/videos/${id}`)
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Video not found.')
        return data.video
      })
      .then(setVideo)
      .catch((requestError) => setError(requestError.message))
  }, [id])

  return (
    <SiteLayout>
      <main className="subpage video-detail-page">
        <Link className="back-link" to="/videos">Back to videos</Link>
        {error && <p className="form-message">{error}</p>}
        {!video && !error && <p className="section-copy">Loading video...</p>}
        {video && <>
          <p className="eyebrow">{video.sourceType === 'YOUTUBE' ? 'YouTube' : 'Cloudflare Stream'}</p>
          <h1>{video.title}</h1>
          {video.embedUrl && <iframe className="video-player" src={video.embedUrl} title={video.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />}
          {video.description && <p className="article-lede">{video.description}</p>}
        </>}
      </main>
    </SiteLayout>
  )
}

export default VideoPage
