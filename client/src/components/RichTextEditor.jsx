import { useRef, useState } from 'react'

const toolbar = [
  ['bold', 'Bold'],
  ['italic', 'Italic'],
  ['formatBlock', 'Heading', 'h2'],
  ['insertUnorderedList', 'Bullets'],
  ['insertOrderedList', 'Numbers'],
  ['blockquote', 'Quote'],
]

function RichTextEditor() {
  const editorRef = useRef(null)
  const [draft, setDraft] = useState({ title: '', excerpt: '' })
  const [message, setMessage] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const runCommand = (command, value) => {
    editorRef.current?.focus()
    document.execCommand(command, false, value)
  }

  const saveArticle = async (event) => {
    event.preventDefault()
    const content = editorRef.current?.innerHTML || ''
    if (editorRef.current?.innerText.trim().length < 50) {
      setMessage('Write at least 50 characters in the article body.')
      return
    }

    setIsSaving(true)
    setMessage('')
    try {
      const response = await fetch('http://localhost:4000/api/articles', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, content }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to save article.')
      setMessage(`Article saved as ${data.article.status.toLowerCase()}.`)
      setDraft({ title: '', excerpt: '' })
      if (editorRef.current) editorRef.current.innerHTML = ''
    } catch (error) {
      setMessage(error.message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <form className="editor-panel" onSubmit={saveArticle}>
      <div>
        <p className="eyebrow">Editorial workspace</p>
        <h3>Write an article</h3>
      </div>
      <input className="editor-title" placeholder="Article title" value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} required />
      <input className="editor-excerpt" placeholder="Short excerpt" value={draft.excerpt} onChange={(event) => setDraft((current) => ({ ...current, excerpt: event.target.value }))} />
      <div className="editor-toolbar" aria-label="Formatting tools">
        {toolbar.map(([command, label, value]) => <button type="button" key={command} onClick={() => runCommand(command, value)}>{label}</button>)}
      </div>
      <div className="editor-body" contentEditable ref={editorRef} role="textbox" aria-label="Article body" data-placeholder="Start writing your article..." />
      <div className="editor-footer">
        <button className="primary-btn" type="submit" disabled={isSaving}>{isSaving ? 'Saving...' : 'Save article'}</button>
        {message && <p className="form-message" role="status">{message}</p>}
      </div>
    </form>
  )
}

export default RichTextEditor
