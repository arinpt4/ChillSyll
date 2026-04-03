import { Bookmark, CheckCircle } from 'lucide-react'

export default function BookmarksView({ studyGuide, topicGuides, bookmarks, completed, onToggleBookmark, onToggleComplete }) {
  const groupedBookmarks = []
  for (const tg of topicGuides) {
    const topicName = tg.topic?.name || 'Unknown'
    const bookmarkedResources = (tg.resources || []).filter(r => bookmarks.has(r.url))
    if (bookmarkedResources.length > 0) {
      groupedBookmarks.push({ topicName, resources: bookmarkedResources })
    }
  }

  const totalBookmarked = groupedBookmarks.reduce((s, g) => s + g.resources.length, 0)

  if (totalBookmarked === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '4rem 2rem' }}>
        <Bookmark size={48} color="#CBD5E0" style={{ margin: '0 auto 1rem' }} />
        <p style={{ color: '#94A3B8', fontSize: '1.1rem', margin: '0 0 0.5rem' }}>No bookmarks yet</p>
        <p style={{ color: '#CBD5E0', fontSize: '0.875rem', margin: 0 }}>
          Bookmark resources from your study guide to collect them here.
        </p>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '2rem' }}>
      <p style={{ color: '#94A3B8', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
        {totalBookmarked} bookmarked resource{totalBookmarked !== 1 ? 's' : ''}
      </p>
      {groupedBookmarks.map((group, gi) => (
        <div key={gi} style={{ marginBottom: '2rem' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#1A202C', fontFamily: 'Fraunces, Georgia, serif', marginBottom: '0.75rem' }}>
            {group.topicName}
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {group.resources.map((r, ri) => (
              <div key={ri} style={{
                background: completed.has(r.url) ? 'rgba(76, 175, 138, 0.04)' : '#F7FAFC',
                border: `1px solid ${completed.has(r.url) ? '#4CAF8A' : '#E2E8F0'}`,
                borderRadius: 12, padding: '14px 18px',
                opacity: completed.has(r.url) ? 0.7 : 1,
                transition: 'all 0.2s',
                position: 'relative',
              }}>
                <div style={{ position: 'absolute', top: 12, right: 14, display: 'flex', gap: 8 }}>
                  <button onClick={() => onToggleBookmark(r.url)} style={{
                    background: 'none', border: 'none', cursor: 'pointer', padding: 2,
                  }}>
                    <Bookmark size={16} fill={bookmarks.has(r.url) ? '#4A7AB5' : 'none'} color={bookmarks.has(r.url) ? '#4A7AB5' : '#94A3B8'} />
                  </button>
                  <button onClick={() => onToggleComplete(r.url)} style={{
                    background: 'none', border: 'none', cursor: 'pointer', padding: 2,
                  }}>
                    <CheckCircle size={16} fill={completed.has(r.url) ? '#4CAF8A' : 'none'} color={completed.has(r.url) ? '#4CAF8A' : '#94A3B8'} />
                  </button>
                </div>
                <a href={r.url} target="_blank" rel="noopener noreferrer" style={{
                  display: 'block', fontWeight: 600, color: '#1A202C', fontSize: '0.88rem', paddingRight: '60px',
                  textDecoration: completed.has(r.url) ? 'line-through' : 'none',
                  transition: 'color 0.15s',
                }}
                  onMouseEnter={e => e.currentTarget.style.color = '#4A7AB5'}
                  onMouseLeave={e => e.currentTarget.style.color = '#1A202C'}
                >
                  {r.title}
                </a>
                {r.why_useful && (
                  <p style={{ margin: '6px 0 0', color: '#4A5568', fontSize: '0.8rem', lineHeight: 1.5 }}>{r.why_useful}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
