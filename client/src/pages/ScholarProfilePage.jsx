import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import SiteLayout from '../components/SiteLayout.jsx'

function ScholarProfilePage() {
  const { id } = useParams()
  const [scholar, setScholar] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch(`http://localhost:4000/api/scholars/${id}`).then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Scholar not found.'); return data.scholar }).then(setScholar).catch((requestError) => setError(requestError.message))
  }, [id])

  return <SiteLayout><main className="subpage profile-page"><Link className="back-link" to="/scholars">Back to scholars</Link>{error && <p className="form-message">{error}</p>}{!scholar && !error && <p className="section-copy">Loading profile...</p>}{scholar && <><span className="scholar-avatar large-avatar">{scholar.name.charAt(0)}</span><p className="eyebrow">{scholar.scholarProfile?.institution}</p><h1>{scholar.name}</h1><p className="profile-expertise">{scholar.scholarProfile?.expertise}</p><p className="subpage-intro">{scholar.scholarProfile?.bio}</p><section className="profile-articles"><p className="eyebrow">Published work</p><h2>Articles by {scholar.name}</h2>{scholar.articles.length === 0 ? <p className="section-copy">No published articles yet.</p> : scholar.articles.map((article) => <article className="article-card" key={article.id}><h3>{article.title}</h3><p>{article.excerpt}</p><Link to={`/articles/${article.slug}`}>Read article</Link></article>)}</section></>}</main></SiteLayout>
}

export default ScholarProfilePage
