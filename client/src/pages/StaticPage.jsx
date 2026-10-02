import SiteLayout from '../components/SiteLayout.jsx'

const pageContent = {
  about: {
    eyebrow: 'The platform',
    title: 'A living knowledge platform for DNA data storage.',
    copy: 'DNA as Data Storage brings scholars, researchers, and curious readers together around one question: can biology become part of the future of digital memory? Everything is free to read, with optional support planned for later.',
    blocks: ['Scholar-led writing', 'Research explained clearly', 'Videos for visual learners'],
  },
  learn: {
    eyebrow: 'Start learning',
    title: 'Understand the technology from first principles.',
    copy: 'Begin with the relationship between digital information and biological molecules, then move into encoding, synthesis, sequencing, error correction, cost, and long-term archival use.',
    blocks: ['What is DNA storage?', 'How data is encoded and recovered', 'DNA versus cloud, tape, and disk'],
  },
  videos: {
    eyebrow: 'Watch and explore',
    title: 'Video explainers are coming to the library.',
    copy: 'The video library will combine YouTube explainers with platform-hosted media so readers can learn from interviews, demonstrations, research summaries, and visual walkthroughs.',
    blocks: ['YouTube embeds', 'Cloudflare-hosted videos', 'Scholar interviews'],
  },
}

function StaticPage({ type }) {
  const content = pageContent[type]
  return (
    <SiteLayout>
      <main className="subpage">
        <p className="eyebrow">{content.eyebrow}</p>
        <h1>{content.title}</h1>
        <p className="subpage-intro">{content.copy}</p>
        <div className="feature-grid">
          {content.blocks.map((block) => <div className="feature-card" key={block}><span className="small-label">Focus</span><h3>{block}</h3></div>)}
        </div>
      </main>
    </SiteLayout>
  )
}

export default StaticPage
