import { Link, NavLink } from 'react-router-dom'
import NewsletterForm from './NewsletterForm.jsx'
import dnaLogo from '../assets/dna-logo.png'

function SiteLayout({ children }) {
  return (
    <div className="page-shell">
      <header className="topbar">
        <Link className="brand-wrap" to="/">
          <img className="brand-mark" src={dnaLogo} alt="DNA as Data Storage logo" />
          <span className="brand-name">DNA as Data Storage</span>
        </Link>
        <nav className="nav">
          <NavLink to="/about">About</NavLink>
          <NavLink to="/learn">Learn</NavLink>
          <NavLink to="/articles">Articles</NavLink>
          <NavLink to="/videos">Videos</NavLink>
          <NavLink to="/scholars">For scholars</NavLink>
          <NavLink to="/research">Research Lab</NavLink>
          <NavLink to="/admin">Admin</NavLink>
        </nav>
      </header>
      {children}
      <NewsletterForm />
    </div>
  )
}

export default SiteLayout
