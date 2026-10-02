import { useState } from 'react'
import SiteLayout from '../components/SiteLayout.jsx'

const initialState = { name: '', email: '', password: '', institution: '', expertise: '', bio: '', verificationProof: '' }

function ScholarsPage() {
  const [formState, setFormState] = useState(initialState)
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setIsSubmitting(true)
    setMessage('')
    try {
      const response = await fetch('http://localhost:4000/api/auth/register-scholar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(formState) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to submit application.')
      setMessage('Application submitted. An administrator will review your profile.')
      setFormState(initialState)
    } catch (error) {
      setMessage(error.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <SiteLayout>
      <main className="subpage scholar-page">
        <p className="eyebrow">For scholars</p>
        <h1>Bring your expertise to the conversation.</h1>
        <p className="subpage-intro">Create a scholar profile, submit your academic proof, and contribute articles or videos after approval.</p>
        <form className="scholar-form" onSubmit={submit}>
          <label>Full name<input name="name" value={formState.name} onChange={(e) => setFormState({ ...formState, name: e.target.value })} required /></label>
          <label>Email<input name="email" type="email" value={formState.email} onChange={(e) => setFormState({ ...formState, email: e.target.value })} required /></label>
          <label>Password<input name="password" type="password" minLength="8" value={formState.password} onChange={(e) => setFormState({ ...formState, password: e.target.value })} required /></label>
          <label>Institution<input name="institution" value={formState.institution} onChange={(e) => setFormState({ ...formState, institution: e.target.value })} required /></label>
          <label>Area of expertise<input name="expertise" value={formState.expertise} onChange={(e) => setFormState({ ...formState, expertise: e.target.value })} required /></label>
          <label>Academic profile link<input name="verificationProof" type="url" placeholder="ORCID, university, or lab profile" value={formState.verificationProof} onChange={(e) => setFormState({ ...formState, verificationProof: e.target.value })} /></label>
          <label className="wide-field">Short biography<textarea name="bio" minLength="20" maxLength="1200" value={formState.bio} onChange={(e) => setFormState({ ...formState, bio: e.target.value })} required /></label>
          <button className="primary-btn wide-field" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Submitting...' : 'Submit for review'}</button>
          {message && <p className="form-message wide-field" role="status">{message}</p>}
        </form>
      </main>
    </SiteLayout>
  )
}

export default ScholarsPage
