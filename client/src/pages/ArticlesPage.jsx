import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import SiteLayout from '../components/SiteLayout.jsx'

function ArticlesPage() {
  const [articles, setArticles] = useState([])
  const [categories, setCategories] = useState([])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')

  const loadArticles = (search = query, selectedCategory = category) => {
    const params = new URLSearchParams()
    if (search) params.set('q', search)
    if (selectedCategory) params.set('category', selectedCategory)
    fetch(`http://localhost:4000/api/articles?${params}`)
      .then((response) => response.json())
      .then((data) => setArticles(data.articles || []))
      .catch(() => setArticles([]))
  }

  useEffect(() => {
    loadArticles()
    fetch('http://localhost:4000/api/categories').then((response) => response.json()).then((data) => setCategories(data.categories || [])).catch(() => setCategories([]))
  }, [])

  return (
    <SiteLayout>
      <main className="subpage">
        <p className="eyebrow">Published knowledge</p>
        <h1>Articles from the DNA storage community.</h1>
        <p className="subpage-intro">Scholar-written explainers, research perspectives, and practical context for a new kind of digital memory.</p>
        <form className="article-filters" onSubmit={(event) => { event.preventDefault(); loadArticles() }}>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search articles" aria-label="Search articles" />
          <select value={category} onChange={(event) => { setCategory(event.target.value); loadArticles(query, event.target.value) }} aria-label="Filter by category"><option value="">All categories</option>{categories.map((item) => <option value={item.slug} key={item.id}>{item.name}</option>)}</select>
          <button className="primary-btn" type="submit">Search</button>
        </form>
        {articles.length === 0 ? <p className="section-copy">The first articles will appear after editorial review.</p> : (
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
      </main>
    </SiteLayout>
  )
}

export default ArticlesPage
