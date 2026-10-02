import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import SiteLayout from '../components/SiteLayout.jsx'

function VideosPage() {
  const [videos, setVideos] = useState([])
  const [results, setResults] = useState([])
  const [topic, setTopic] = useState('dna-storage-basics')
  const [searchMessage, setSearchMessage] = useState('')
  const [isSearching, setIsSearching] = useState(false)

  useEffect(() => {
    fetch('http://localhost:4000/api/videos')
      .then((response) => response.json())
      .then((data) => setVideos(data.videos || []))
      .catch(() => setVideos([]))

    fetch('http://localhost:4000/api/videos/search?topic=dna-storage-basics')
      .then((response) => response.json())
      .then((data) => setResults(data.results || []))
      .catch(() => setResults([]))
  }, [])

  const searchYouTube = async (event) => {
    event.preventDefault()
    setIsSearching(true)
    setSearchMessage('')
    try {
      const response = await fetch(`http://localhost:4000/api/videos/search?topic=${encodeURIComponent(topic)}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to search YouTube.')
      setResults(data.results || [])
    } catch (error) {
      setResults([])
      setSearchMessage(error.message)
    } finally {
      setIsSearching(false)
    }
  }

  return (
    <SiteLayout>
      <main className="subpage videos-page">
        <p className="eyebrow">Watch and explore</p>
        <h1>Visual explanations for a new kind of memory.</h1>
        <p className="subpage-intro">Watch scholar-led explainers, interviews, and research summaries from YouTube and Cloudflare Stream.</p>
        <form className="video-search" onSubmit={searchYouTube}>
          <select value={topic} onChange={(event) => setTopic(event.target.value)} aria-label="Choose a DNA storage topic">
            <option value="dna-storage-basics">DNA storage basics</option>
            <option value="encoding-decoding">Encoding and decoding</option>
            <option value="synthesis-sequencing">Synthesis and sequencing</option>
            <option value="error-correction">Error correction</option>
            <option value="archival-storage">Archival storage</option>
            <option value="research-breakthroughs">Research breakthroughs</option>
          </select>
          <button className="primary-btn" type="submit" disabled={isSearching}>{isSearching ? 'Searching...' : 'Search YouTube'}</button>
        </form>
        {searchMessage && <p className="form-message" role="status">{searchMessage}</p>}
        {results.length > 0 && <section className="search-results featured-shelf"><div className="section-header"><p className="eyebrow">Featured discovery</p><h2>Start with DNA storage basics</h2><p className="section-copy">A starting shelf from YouTube. Review any video before adding it to the permanent library.</p></div><div className="video-grid">{results.slice(0, 6).map((result) => <article className="video-card" key={result.youtubeId}><img src={result.thumbnailUrl} alt="" /><div className="video-card-copy"><p className="article-meta">{result.channelTitle}</p><h3>{result.title}</h3><p>{result.description}</p><a href={result.youtubeUrl} target="_blank" rel="noreferrer">Review on YouTube</a></div></article>)}</div></section>}
        {videos.length === 0 ? <p className="section-copy">The first videos will appear after editorial review.</p> : (
          <div className="video-grid">
            {videos.map((video) => (
              <article className="video-card" key={video.id}>
                {video.embedUrl ? <iframe src={video.embedUrl} title={video.title} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen /> : <div className="video-placeholder">Video unavailable</div>}
                <div className="video-card-copy">
                  <p className="article-meta">{video.sourceType === 'YOUTUBE' ? 'YouTube' : 'Cloudflare Stream'}</p>
                  <h3>{video.title}</h3>
                  {video.description && <p>{video.description}</p>}
                  <Link to={`/videos/${video.id}`}>Open video</Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </SiteLayout>
  )
}

export default VideosPage
