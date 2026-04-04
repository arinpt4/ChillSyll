import { useState } from 'react'
import { Clock, ExternalLink, Bookmark, CheckCircle, HelpCircle, RefreshCw } from 'lucide-react'
import QuizPanel from './QuizPanel.jsx'

const TYPE_META = {
  video: { label: 'Video', color: 'var(--badge-video)', bg: 'var(--badge-video-bg)' },
  article: { label: 'Article', color: 'var(--badge-article)', bg: 'var(--badge-article-bg)' },
  practice: { label: 'Practice', color: 'var(--badge-practice)', bg: 'var(--badge-practice-bg)' },
  interactive: { label: 'Interactive', color: 'var(--badge-interactive)', bg: 'var(--badge-interactive-bg)' },
}

function TypeBadge({ type }) {
  const meta = TYPE_META[type?.toLowerCase()] || { label: type || 'Resource', color: 'var(--muted)', bg: 'var(--elevated)' }
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      padding: '0.2rem 0.6rem', borderRadius: '6px',
      fontSize: '0.68rem', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase',
      background: meta.bg, color: meta.color, flexShrink: 0, lineHeight: 1.4,
    }}>
      {meta.label}
    </span>
  )
}

function ResourceCard({ resource, index, bookmarks, completed, onToggleBookmark, onToggleComplete }) {
  const minuteDisplay = resource.est_minutes != null ? Math.round(resource.est_minutes) : null
  const isBookmarked = bookmarks?.has(resource.url)
  const isCompleted = completed?.has(resource.url)

  return (
    <div
      className="animate-slide-up-small tilt-card"
      style={{
        '--i': index,
        display: 'block',
        background: isCompleted ? 'rgba(76, 175, 138, 0.04)' : 'var(--elevated)',
        border: `1px solid ${isCompleted ? '#4CAF8A' : 'var(--border)'}`,
        borderRadius: 12,
        padding: '14px 18px',
        transition: 'border-color 0.2s ease, box-shadow 0.2s ease, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s',
        opacity: isCompleted ? 0.7 : 1,
        position: 'relative',
      }}
      onMouseEnter={(e) => {
        if (!isCompleted) {
          e.currentTarget.style.borderColor = 'rgba(74, 122, 181, 0.4)'
          e.currentTarget.style.boxShadow = '0 4px 16px rgba(74, 122, 181, 0.10)'
          e.currentTarget.style.transform = 'translateY(-2px)'
        }
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = isCompleted ? '#4CAF8A' : 'var(--border)'
        e.currentTarget.style.boxShadow = 'none'
        e.currentTarget.style.transform = 'translateY(0)'
      }}
    >
      {/* Bookmark + Complete icons */}
      <div style={{ position: 'absolute', top: 10, right: 12, display: 'flex', gap: 6, zIndex: 2 }}>
        <button onClick={(e) => { e.stopPropagation(); onToggleBookmark?.(resource.url) }} style={{
          background: 'none', border: 'none', cursor: 'pointer', padding: 2,
          transition: 'transform 0.2s',
        }}
          onMouseDown={e => e.currentTarget.style.transform = 'scale(1.2)'}
          onMouseUp={e => e.currentTarget.style.transform = 'scale(1)'}
        >
          <Bookmark size={15} fill={isBookmarked ? '#4A7AB5' : 'none'} color={isBookmarked ? '#4A7AB5' : '#94A3B8'} />
        </button>
        <button onClick={(e) => { e.stopPropagation(); onToggleComplete?.(resource.url) }} style={{
          background: 'none', border: 'none', cursor: 'pointer', padding: 2,
          transition: 'transform 0.2s',
        }}
          onMouseDown={e => e.currentTarget.style.transform = 'scale(1.2)'}
          onMouseUp={e => e.currentTarget.style.transform = 'scale(1)'}
        >
          <CheckCircle size={15} fill={isCompleted ? '#4CAF8A' : 'none'} color={isCompleted ? '#4CAF8A' : '#94A3B8'} />
        </button>
      </div>

      {/* Content as a link */}
      <a href={resource.url || '#'} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none', display: 'block', paddingRight: '50px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <TypeBadge type={resource.type} />
          <span style={{
            fontWeight: 600, color: 'var(--heading)', fontSize: '0.88rem', flex: 1, minWidth: 0,
            textDecoration: isCompleted ? 'line-through' : 'none',
          }}>
            {resource.title}
          </span>
          {resource.source && (
            <span style={{ color: 'var(--muted)', fontSize: 12, flexShrink: 0 }}>{resource.source}</span>
          )}
          <ExternalLink size={14} color="var(--muted)" style={{ flexShrink: 0 }} />
        </div>
        {resource.why_useful && (
          <p style={{ margin: '8px 0 0 0', color: 'var(--body)', fontSize: 13, lineHeight: 1.6 }}>
            {resource.why_useful}
          </p>
        )}
        {minuteDisplay != null && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 8 }}>
            <Clock size={14} color="var(--muted)" />
            <span style={{ color: 'var(--muted)', fontSize: 12 }}>~{minuteDisplay} min</span>
          </div>
        )}
      </a>
    </div>
  )
}

export default function TopicCard({ topicGuide, index, bookmarks, completed, onToggleBookmark, onToggleComplete, courseTitle, onRefreshTopic, depth }) {
  const { topic, resources = [], summary, key_concepts, connections } = topicGuide
  const weekLabel = topic?.group || topic?.week || null
  const topicName = topic?.name || (typeof topic === 'string' ? topic : 'Untitled Topic')
  const accentColor = index % 2 === 0 ? 'var(--accent)' : 'var(--accent-light)'
  const [showQuiz, setShowQuiz] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const handleRefresh = async () => {
    if (isRefreshing) return
    setIsRefreshing(true)
    try {
      const res = await fetch('/api/refresh-topic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          course_title: courseTitle || '',
          topic: { name: topic?.name, week: topic?.week, group: topic?.group },
          depth: depth || 'steady',
        }),
      })
      if (!res.ok) throw new Error('Refresh failed')
      const data = await res.json()
      onRefreshTopic?.(topic?.name, data.topic_guide)
    } catch (err) {
      console.error('Refresh failed:', err)
    } finally {
      setIsRefreshing(false)
    }
  }

  return (
    <section
      style={{
        position: 'relative', overflow: 'hidden',
        background: 'var(--surface)', border: '1px solid var(--border)',
        borderRadius: 16, padding: '24px 28px',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
      }}
    >
      {/* Accent stripe */}
      <div style={{
        position: 'absolute', left: 0, top: 0, bottom: 0, width: 3,
        background: accentColor, transformOrigin: 'top',
        animation: 'stripeGrow 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.2s both',
        borderRadius: '3px 0 0 3px',
      }} />

      {/* Refresh button — top right */}
      <button onClick={handleRefresh} disabled={isRefreshing} title="Refresh resources" style={{
        position: 'absolute', top: 16, right: 16, zIndex: 2,
        background: 'none', border: '1px solid var(--border)', borderRadius: 8,
        padding: 6, cursor: isRefreshing ? 'not-allowed' : 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'border-color 0.15s, color 0.15s',
        color: 'var(--muted)',
      }}
        onMouseEnter={e => { if (!isRefreshing) { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.color = 'var(--accent)' } }}
        onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--muted)' }}
      >
        <RefreshCw size={14} style={isRefreshing ? { animation: 'spin 1s linear infinite' } : {}} />
      </button>

      {/* Header */}
      <div style={{ marginBottom: 16, paddingRight: 40 }}>
        {weekLabel && (
          <span style={{
            display: 'inline-block', background: 'rgba(74, 122, 181, 0.12)', color: 'var(--accent)',
            borderRadius: 999, padding: '4px 12px', fontSize: 11, textTransform: 'uppercase',
            letterSpacing: '0.05em', fontWeight: 600, marginBottom: 8,
          }}>{weekLabel}</span>
        )}
        <h2 style={{ fontSize: '1.3rem', fontWeight: 600, color: 'var(--heading)', margin: 0, fontFamily: 'Fraunces, Georgia, serif' }}>
          {topicName}
        </h2>
        {resources.length > 0 && (
          <p style={{ margin: '4px 0 0 0', fontSize: 13, color: 'var(--muted)' }}>
            {resources.length} resource{resources.length !== 1 ? 's' : ''}
          </p>
        )}
      </div>

      {summary && (
        <p style={{ color: 'var(--body)', fontSize: 14, lineHeight: 1.7, marginTop: 12, marginBottom: 16 }}>{summary}</p>
      )}

      {key_concepts && key_concepts.length > 0 && (
        <div style={{ marginTop: '1rem', marginBottom: 16 }}>
          <span style={{ display: 'block', fontSize: '0.7rem', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', fontWeight: 600, marginBottom: 8 }}>
            Key Concepts
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {key_concepts.map((c, i) => (
              <span key={i} style={{
                background: 'var(--elevated)', border: '1px solid var(--border)',
                color: 'var(--heading)', borderRadius: 6, padding: '0.3rem 0.75rem', fontSize: '0.8rem',
              }}>{c}</span>
            ))}
          </div>
        </div>
      )}

      {/* Resources */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {resources.length === 0 ? (
          <p style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>No resources found for this topic.</p>
        ) : (
          resources.map((r, i) => (
            <ResourceCard
              key={`${r.url || r.title}-${i}`}
              resource={r} index={i}
              bookmarks={bookmarks} completed={completed}
              onToggleBookmark={onToggleBookmark} onToggleComplete={onToggleComplete}
            />
          ))
        )}
      </div>

      {connections && (
        <div style={{ marginTop: '1rem' }}>
          <span style={{ display: 'block', fontSize: '0.7rem', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', fontWeight: 600, marginBottom: 8 }}>Connections</span>
          <p style={{ color: 'var(--body)', fontSize: '0.85rem', lineHeight: 1.6, borderLeft: '2px solid var(--accent-secondary)', paddingLeft: '1rem', margin: 0 }}>{connections}</p>
        </div>
      )}

      {/* Quiz me button — at bottom of card */}
      <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
        <button
          onClick={() => setShowQuiz(!showQuiz)}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            padding: '0.4rem 0.85rem',
            background: showQuiz ? 'var(--accent)' : 'transparent',
            color: showQuiz ? '#FFFFFF' : 'var(--accent)',
            border: '1px solid var(--accent)', borderRadius: 8,
            fontSize: '0.78rem', fontWeight: 500, fontFamily: 'inherit',
            cursor: 'pointer', transition: 'all 0.2s',
          }}
        >
          <HelpCircle size={14} />
          {showQuiz ? 'Close Quiz' : 'Quiz me'}
        </button>
      </div>

      {/* Inline Quiz */}
      {showQuiz && (
        <div style={{ marginTop: '1rem' }}>
          <QuizPanel topic={topicGuide} courseTitle={courseTitle} />
        </div>
      )}
    </section>
  )
}
