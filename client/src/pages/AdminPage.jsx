import { useState } from 'react'
import { Link } from 'react-router-dom'
import RichTextEditor from '../components/RichTextEditor.jsx'
import VideoManager from '../components/VideoManager.jsx'
import CommunityManager from '../components/CommunityManager.jsx'
import SiteLayout from '../components/SiteLayout.jsx'

function AdminPage() {
  const [credentials, setCredentials] = useState({ email: '', password: '' })
  const [message, setMessage] = useState('')
  const [scholars, setScholars] = useState([])
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  const login = async (event) => {
    event.preventDefault()
    const response = await fetch('http://localhost:4000/api/auth/login', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(credentials) })
    const data = await response.json()
    if (!response.ok) return setMessage(data.error || 'Unable to sign in.')
    if (data.user.role !== 'ADMIN') return setMessage('This account does not have admin access.')
    const pendingResponse = await fetch('http://localhost:4000/api/admin/scholars/pending', { credentials: 'include' })
    const pendingData = await pendingResponse.json()
    setScholars(pendingData.scholars || [])
    setIsAuthenticated(true)
  }

  const review = async (id, action) => {
    const response = await fetch(`http://localhost:4000/api/admin/scholars/${id}/${action}`, { method: 'PATCH', credentials: 'include' })
    if (!response.ok) return setMessage('Unable to update this application.')
    setScholars((current) => current.filter((scholar) => scholar.id !== id))
  }

  return (
    <SiteLayout>
      <main className="subpage admin-page">
        <p className="eyebrow">Private workspace</p>
        <h1>Editorial control room.</h1>
        <p className="subpage-intro">Approve contributors and publish trustworthy knowledge from one place.</p>
        {!isAuthenticated ? (
          <form className="admin-login-form" onSubmit={login}>
            <label>Email<input type="email" value={credentials.email} onChange={(e) => setCredentials({ ...credentials, email: e.target.value })} required /></label>
            <label>Password<input type="password" value={credentials.password} onChange={(e) => setCredentials({ ...credentials, password: e.target.value })} required /></label>
            <button className="primary-btn" type="submit">Sign in</button>
            {message && <p className="form-message" role="status">{message}</p>}
          </form>
        ) : (
          <div className="admin-workspace">
            <section className="pending-list">
              <div className="section-header"><p className="eyebrow">Applications</p><h2>Pending scholars</h2></div>
              {scholars.length === 0 && <p className="form-message">No pending scholar applications.</p>}
              {scholars.map((scholar) => <article className="pending-card" key={scholar.id}><div><h3>{scholar.name}</h3><p>{scholar.scholarProfile?.institution} · {scholar.scholarProfile?.expertise}</p>{scholar.scholarProfile?.verificationProof && <a href={scholar.scholarProfile.verificationProof} target="_blank" rel="noreferrer">View verification profile</a>}</div><div className="review-actions"><button className="primary-btn" onClick={() => review(scholar.id, 'approve')}>Approve</button><button className="secondary-btn" onClick={() => review(scholar.id, 'reject')}>Reject</button></div></article>)}
            </section>
            <RichTextEditor />
            <VideoManager />
            <CommunityManager />
            <Link className="back-link" to="/">Return to public site</Link>
          </div>
        )}
      </main>
    </SiteLayout>
  )
}

export default AdminPage
