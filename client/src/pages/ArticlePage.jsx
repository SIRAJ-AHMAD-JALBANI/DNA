import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import DOMPurify from 'dompurify'

function ArticlePage() {
  const { slug } = useParams()
  const [article, setArticle] = useState(null)
  const [error, setError] = useState('')
  const [comment, setComment] = useState({ name: '', email: '', content: '' })
  const [commentMessage, setCommentMessage] = useState('')
  const [isCommenting, setIsCommenting] = useState(false)

  useEffect(() => {
    fetch(`http://localhost:4000/api/articles/${slug}`)
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Article not found.')
        return data.article
      })
      .then(setArticle)
      .catch((requestError) => setError(requestError.message))
  }, [slug])

  const submitComment = async (event) => {
    event.preventDefault()
    setIsCommenting(true)
    setCommentMessage('')
    try {
      const response = await fetch(`http://localhost:4000/api/articles/${article.id}/comments`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(comment) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to submit comment.')
      setComment({ name: '', email: '', content: '' })
      setCommentMessage('Comment submitted for moderation.')
    } catch (requestError) {
      setCommentMessage(requestError.message)
    } finally {
      setIsCommenting(false)
    }
  }

  if (error) {
    return <main className="article-page"><p className="form-message">{error}</p><Link to="/">Return home</Link></main>
  }

  if (!article) {
    return <main className="article-page"><p className="section-copy">Loading article...</p></main>
  }

  return (
    <main className="article-page">
      <Link className="back-link" to="/">Back to DNA as Data Storage</Link>
      <p className="eyebrow">{article.category?.name || 'DNA data storage'}</p>
      <h1>{article.title}</h1>
      <p className="article-byline">By {article.author.name}{article.author.scholarProfile?.institution ? ` · ${article.author.scholarProfile.institution}` : ''}</p>
      {article.excerpt && <p className="article-lede">{article.excerpt}</p>}
      <div className="article-body" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(article.content) }} />
      <section className="comments-section">
        <p className="eyebrow">Join the discussion</p>
        <h2>Comments</h2>
        {article.comments?.length > 0 ? article.comments.map((item) => <article className="comment-card" key={item.id}><strong>{item.name}</strong><p>{item.content}</p></article>) : <p className="section-copy">No comments yet. Start the conversation.</p>}
        <form className="comment-form" onSubmit={submitComment}>
          <input placeholder="Your name" value={comment.name} onChange={(event) => setComment({ ...comment, name: event.target.value })} required />
          <input type="email" placeholder="Your email (not shown publicly)" value={comment.email} onChange={(event) => setComment({ ...comment, email: event.target.value })} required />
          <textarea placeholder="Your comment" value={comment.content} onChange={(event) => setComment({ ...comment, content: event.target.value })} minLength="3" maxLength="1000" required />
          <button className="primary-btn" type="submit" disabled={isCommenting}>{isCommenting ? 'Submitting...' : 'Submit comment'}</button>
          {commentMessage && <p className="form-message" role="status">{commentMessage}</p>}
        </form>
      </section>
    </main>
  )
}

export default ArticlePage
