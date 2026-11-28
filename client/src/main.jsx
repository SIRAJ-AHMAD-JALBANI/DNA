import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import ArticlePage from './pages/ArticlePage.jsx'
import ArticlesPage from './pages/ArticlesPage.jsx'
import StaticPage from './pages/StaticPage.jsx'
import ScholarsPage from './pages/ScholarsPage.jsx'
import AdminPage from './pages/AdminPage.jsx'
import VideosPage from './pages/VideosPage.jsx'
import VideoPage from './pages/VideoPage.jsx'
import ScholarsDirectoryPage from './pages/ScholarsDirectoryPage.jsx'
import ScholarProfilePage from './pages/ScholarProfilePage.jsx'
import ResearchPage from './pages/ResearchPage.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/about" element={<StaticPage type="about" />} />
        <Route path="/learn" element={<StaticPage type="learn" />} />
        <Route path="/videos" element={<VideosPage />} />
        <Route path="/videos/:id" element={<VideoPage />} />
        <Route path="/articles" element={<ArticlesPage />} />
        <Route path="/scholars" element={<ScholarsDirectoryPage />} />
        <Route path="/scholars/apply" element={<ScholarsPage />} />
        <Route path="/scholars/:id" element={<ScholarProfilePage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/research" element={<ResearchPage />} />
        <Route path="/articles/:slug" element={<ArticlePage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
