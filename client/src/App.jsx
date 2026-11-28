import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import RichTextEditor from './components/RichTextEditor.jsx'
import dnaLogo from './assets/dna-logo.png'
import './App.css'

function App() {
  const [formState, setFormState] = useState({
    name: '',
    email: '',
    password: '',
    institution: '',
    expertise: '',
    bio: '',
    verificationProof: '',
  })
  const [formMessage, setFormMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [adminCredentials, setAdminCredentials] = useState({ email: '', password: '' })
  const [adminMessage, setAdminMessage] = useState('')
  const [pendingScholars, setPendingScholars] = useState([])
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false)
  const [articles, setArticles] = useState([])
  const [featuredVideos, setFeaturedVideos] = useState([])

  useEffect(() => {
    fetch('http://localhost:4000/api/articles')
      .then((response) => response.json())
      .then((data) => setArticles(data.articles || []))
      .catch(() => setArticles([]))

    fetch('http://localhost:4000/api/videos/search?topic=dna-storage-basics')
      .then((response) => response.json())
      .then((data) => setFeaturedVideos((data.results || []).slice(0, 3)))
      .catch(() => setFeaturedVideos([]))
  }, [])

  const handleSignup = async (event) => {
    event.preventDefault()
    setIsSubmitting(true)
    setFormMessage('')

    try {
      const response = await fetch('http://localhost:4000/api/auth/register-scholar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formState),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to submit application.')
      setFormMessage('Application submitted. An administrator will review your profile.')
      setFormState({ name: '', email: '', password: '', institution: '', expertise: '', bio: '', verificationProof: '' })
    } catch (error) {
      setFormMessage(error.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const updateField = (event) => {
    setFormState((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  const handleAdminLogin = async (event) => {
    event.preventDefault()
    setAdminMessage('')
    const response = await fetch('http://localhost:4000/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(adminCredentials),
    })
    const data = await response.json()
    if (!response.ok) return setAdminMessage(data.error || 'Unable to sign in.')
    if (data.user.role !== 'ADMIN') return setAdminMessage('This account does not have admin access.')
    setIsAdminAuthenticated(true)
    await loadPendingScholars()
  }

  const loadPendingScholars = async () => {
    const response = await fetch('http://localhost:4000/api/admin/scholars/pending', { credentials: 'include' })
    const data = await response.json()
    if (!response.ok) return setAdminMessage(data.error || 'Unable to load applications.')
    setPendingScholars(data.scholars)
  }

  const updateScholar = async (scholarId, action) => {
    const response = await fetch(`http://localhost:4000/api/admin/scholars/${scholarId}/${action}`, {
      method: 'PATCH',
      credentials: 'include',
    })
    const data = await response.json()
    if (!response.ok) return setAdminMessage(data.error || 'Unable to update scholar.')
    setPendingScholars((current) => current.filter((scholar) => scholar.id !== scholarId))
  }

  const stats = [
    { label: 'Scholars', value: 'Open access' },
    { label: 'Content', value: 'Articles + Videos' },
    { label: 'Model', value: 'Free + support' },
  ]

  const features = [
    'Scholar-written explainers',
    'Research digest and news',
    'Video explainers and interviews',
    'Guest comments and moderation',
    'Newsletter signup for updates',
    'Admin-managed publishing workflow',
  ]

  return (
    <div className="page-shell">
      <header className="topbar">
        <div className="brand-wrap">
          <img className="brand-mark" src={dnaLogo} alt="DNA as Data Storage logo" />
          <span className="brand-name">DNA as Data Storage</span>
        </div>
        <nav className="nav">
          <Link to="/about">About</Link>
          <Link to="/learn">Learn</Link>
          <Link to="/articles">Articles</Link>
          <Link to="/videos">Videos</Link>
          <Link to="/scholars">For scholars</Link>
          <Link to="/research">Research Lab</Link>
          <Link to="/admin">Admin</Link>
        </nav>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">Science + Future technology</p>
            <h1>DNA as the next medium for digital memory.</h1>
            <p className="subtitle">
              Exploring how information can be stored in DNA, why it matters, and what it means for the future of data.
            </p>
            <div className="cta-row">
              <Link className="primary-btn" to="/articles">Explore articles</Link>
              <Link className="secondary-btn" to="/videos">Watch videos</Link>
            </div>
          </div>

          <div className="hero-panel">
            <div className="dna-visual" aria-hidden="true">
              <span className="dna-ring dna-ring-one" />
              <span className="dna-ring dna-ring-two" />
              <img src={dnaLogo} alt="" />
            </div>
            <div className="panel-card">
              <span className="small-label">Why it matters</span>
              <h3>Long-term storage for a data-heavy world</h3>
              <p>
                DNA offers an ultra-dense, durable format for archival data that could complement traditional storage systems.
              </p>
            </div>
          </div>
        </section>

        <section className="stats-row">
          {stats.map((item) => (
            <div key={item.label} className="stat-card">
              <strong>{item.value}</strong>
              <span>{item.label}</span>
            </div>
          ))}
        </section>

        <section className="content-section home-featured">
          <div className="section-header">
            <p className="eyebrow">Start here</p>
            <h2>A first reading and viewing path</h2>
          </div>
          <div className="home-feature-grid">
            {articles[0] && <article className="home-feature-card reading-feature">
              <p className="article-meta">Featured article · {articles[0].category?.name || 'DNA storage'}</p>
              <h3>{articles[0].title}</h3>
              <p>{articles[0].excerpt}</p>
              <Link className="primary-btn" to={`/articles/${articles[0].slug}`}>Read the introduction</Link>
            </article>}
            {featuredVideos[0] && <article className="home-feature-card video-feature">
              <img src={featuredVideos[0].thumbnailUrl} alt="" />
              <div><p className="article-meta">Featured video · {featuredVideos[0].channelTitle}</p><h3>{featuredVideos[0].title}</h3><a href={featuredVideos[0].youtubeUrl} target="_blank" rel="noreferrer">Watch on YouTube</a></div>
            </article>}
          </div>
        </section>

        <section id="about" className="content-section">
          <div className="section-header">
            <p className="eyebrow">What this platform is</p>
            <h2>Accessible knowledge for a complex field</h2>
          </div>
          <p className="section-copy">
            This project is designed to make DNA data storage understandable for students, researchers, and curious readers.
            It brings together scholar-written articles, research summaries, and educational video explainers in one place.
          </p>
        </section>

        <section id="learn" className="content-section split">
          <div>
            <p className="eyebrow">Core focus</p>
            <h2>Learn the basics and the big questions</h2>
          </div>
          <ul className="feature-list">
            {features.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section id="articles" className="content-section articles-section">
          <div className="section-header">
            <p className="eyebrow">Published knowledge</p>
            <h2>Latest articles from the community</h2>
          </div>
          {articles.length === 0 ? (
            <p className="section-copy">The first scholar articles will appear here after editorial review.</p>
          ) : (
            <div className="article-grid">
              {articles.map((article) => (
                <article className="article-card" key={article.id}>
                  <p className="article-meta">{article.category?.name || 'DNA storage'} · By {article.author.name}</p>
                  <h3>{article.title}</h3>
                  <p>{article.excerpt}</p>
                  <Link to={`/articles/${article.slug}`}>Read article</Link>
                </article>
              ))}
            </div>
          )}
        </section>

        <section id="scholars" className="content-section scholar-section">
          <div>
            <p className="eyebrow">Share your expertise</p>
            <h2>Become a contributing scholar</h2>
            <p className="section-copy">
              Submit your academic profile for review. Approved scholars will be able to contribute articles and videos.
            </p>
          </div>
          <form className="scholar-form" onSubmit={handleSignup}>
            <label>Full name<input name="name" value={formState.name} onChange={updateField} required /></label>
            <label>Email<input name="email" type="email" value={formState.email} onChange={updateField} required /></label>
            <label>Password<input name="password" type="password" minLength="8" value={formState.password} onChange={updateField} required /></label>
            <label>Institution<input name="institution" value={formState.institution} onChange={updateField} required /></label>
            <label>Area of expertise<input name="expertise" value={formState.expertise} onChange={updateField} required /></label>
            <label>Academic profile link<input name="verificationProof" type="url" placeholder="ORCID, university, or lab profile" value={formState.verificationProof} onChange={updateField} /></label>
            <label className="wide-field">Short biography<textarea name="bio" minLength="20" maxLength="1200" value={formState.bio} onChange={updateField} required /></label>
            <button className="primary-btn wide-field" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Submitting...' : 'Submit for review'}</button>
            {formMessage && <p className="form-message wide-field" role="status">{formMessage}</p>}
          </form>
        </section>

        <section id="admin" className="content-section admin-section">
          <div>
            <p className="eyebrow">Platform management</p>
            <h2>Admin review desk</h2>
            <p className="section-copy">Review scholar applications before they can publish on the platform.</p>
          </div>
          {!isAdminAuthenticated ? (
            <form className="admin-login-form" onSubmit={handleAdminLogin}>
              <label>Email<input type="email" value={adminCredentials.email} onChange={(event) => setAdminCredentials((current) => ({ ...current, email: event.target.value }))} required /></label>
              <label>Password<input type="password" value={adminCredentials.password} onChange={(event) => setAdminCredentials((current) => ({ ...current, password: event.target.value }))} required /></label>
              <button className="primary-btn" type="submit">Open review desk</button>
              {adminMessage && <p className="form-message" role="status">{adminMessage}</p>}
            </form>
          ) : (
            <div className="pending-list">
              {pendingScholars.length === 0 && <p className="form-message" role="status">No pending scholar applications.</p>}
              {pendingScholars.map((scholar) => (
                <article className="pending-card" key={scholar.id}>
                  <div>
                    <h3>{scholar.name}</h3>
                    <p>{scholar.scholarProfile?.institution} · {scholar.scholarProfile?.expertise}</p>
                    <a href={scholar.scholarProfile?.verificationProof} target="_blank" rel="noreferrer">View verification profile</a>
                  </div>
                  <div className="review-actions">
                    <button className="primary-btn" onClick={() => updateScholar(scholar.id, 'approve')}>Approve</button>
                    <button className="secondary-btn" onClick={() => updateScholar(scholar.id, 'reject')}>Reject</button>
                  </div>
                </article>
              ))}
              {adminMessage && <p className="form-message" role="status">{adminMessage}</p>}
              <RichTextEditor />
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

export default App
