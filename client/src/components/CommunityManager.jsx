import { useEffect, useState } from 'react'

function CommunityManager() {
  const [comments, setComments] = useState([])
  const [subscribers, setSubscribers] = useState([])

  const loadCommunity = async () => {
    const [commentResponse, subscriberResponse] = await Promise.all([
      fetch('http://localhost:4000/api/admin/comments', { credentials: 'include' }),
      fetch('http://localhost:4000/api/admin/newsletter/subscribers', { credentials: 'include' }),
    ])
    const commentData = await commentResponse.json()
    const subscriberData = await subscriberResponse.json()
    if (commentResponse.ok) setComments(commentData.comments || [])
    if (subscriberResponse.ok) setSubscribers(subscriberData.subscribers || [])
  }

  useEffect(() => { loadCommunity() }, [])

  const moderate = async (id, action) => {
    const response = await fetch(`http://localhost:4000/api/admin/comments/${id}/${action}`, { method: 'PATCH', credentials: 'include' })
    if (response.ok) setComments((current) => current.filter((comment) => comment.id !== id))
  }

  return (
    <section className="community-manager">
      <div className="section-header"><p className="eyebrow">Community</p><h2>Moderation and subscribers</h2></div>
      <div className="community-columns">
        <div>
          <h3>Pending comments</h3>
          {comments.length === 0 && <p className="form-message">No comments waiting for review.</p>}
          {comments.map((comment) => <article className="pending-card" key={comment.id}><div><strong>{comment.name}</strong><p>{comment.content}</p><small>{comment.article.title}</small></div><div className="review-actions"><button className="primary-btn" onClick={() => moderate(comment.id, 'approve')}>Approve</button><button className="secondary-btn" onClick={() => moderate(comment.id, 'reject')}>Reject</button></div></article>)}
        </div>
        <div>
          <h3>Newsletter subscribers ({subscribers.length})</h3>
          <div className="subscriber-list">{subscribers.map((subscriber) => <span key={subscriber.id}>{subscriber.email}</span>)}</div>
        </div>
      </div>
    </section>
  )
}

export default CommunityManager
