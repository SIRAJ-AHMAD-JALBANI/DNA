import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import SiteLayout from '../components/SiteLayout.jsx'

function ScholarsDirectoryPage() {
  const [scholars, setScholars] = useState([])

  useEffect(() => {
    fetch('http://localhost:4000/api/scholars').then((response) => response.json()).then((data) => setScholars(data.scholars || [])).catch(() => setScholars([]))
  }, [])

  return <SiteLayout><main className="subpage"><p className="eyebrow">The people behind the work</p><h1>Meet the scholars shaping the conversation.</h1><p className="subpage-intro">Explore the researchers and experts contributing clear, trustworthy perspectives on DNA data storage.</p><Link className="secondary-btn apply-link" to="/scholars/apply">Apply to become a scholar</Link>{scholars.length === 0 ? <p className="section-copy">Approved scholar profiles will appear here soon.</p> : <div className="scholar-grid">{scholars.map((scholar) => <article className="scholar-card" key={scholar.id}><span className="scholar-avatar">{scholar.name.charAt(0)}</span><p className="article-meta">{scholar.scholarProfile?.institution || 'Independent researcher'}</p><h3>{scholar.name}</h3><p>{scholar.scholarProfile?.expertise}</p><Link to={`/scholars/${scholar.id}`}>View profile</Link></article>)}</div>}</main></SiteLayout>
}

export default ScholarsDirectoryPage
