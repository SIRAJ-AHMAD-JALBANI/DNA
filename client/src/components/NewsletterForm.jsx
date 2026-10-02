import { useState } from 'react'

function NewsletterForm() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setIsSaving(true)
    setMessage('')
    try {
      const response = await fetch('http://localhost:4000/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, consent: true }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to subscribe.')
      setEmail('')
      setMessage('You are subscribed.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="newsletter-band">
      <div>
        <p className="eyebrow">Stay curious</p>
        <h2>Get occasional DNA storage updates.</h2>
      </div>
      <form className="newsletter-form" onSubmit={submit}>
        <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" aria-label="Email address" required />
        <button className="primary-btn" type="submit" disabled={isSaving}>{isSaving ? 'Joining...' : 'Join newsletter'}</button>
        {message && <p className="form-message" role="status">{message}</p>}
      </form>
    </section>
  )
}

export default NewsletterForm
