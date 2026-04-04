import { useState, useRef, useEffect, useCallback } from 'react'
import { BookOpen, Clock, Layers, RefreshCw } from 'lucide-react'
import TopicCard from './TopicCard.jsx'

/* ── useInView ────────────────────────────────────────────── */
function useInView(threshold = 0.1) {
  const ref = useRef(null)
  const [isVisible, setIsVisible] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) { setIsVisible(true); obs.unobserve(el) }
      },
      { threshold }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [threshold])
  return [ref, isVisible]
}

/* ── useCountUp ───────────────────────────────────────────── */
function useCountUp(target, duration = 1200, startOnView = true) {
  const [value, setValue] = useState(0)
  const [started, setStarted] = useState(!startOnView)
  const [done, setDone] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!startOnView) { setStarted(true); return }
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setStarted(true); obs.unobserve(el) }
    }, { threshold: 0.3 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [startOnView])

  useEffect(() => {
    if (!started || target === 0) return
    const start = performance.now()
    const step = (now) => {
      const elapsed = now - start
      const progress = Math.min(elapsed / duration, 1)
      // ease-out-quart
      const eased = 1 - Math.pow(1 - progress, 4)
      setValue(Math.round(eased * target))
      if (progress < 1) {
        requestAnimationFrame(step)
      } else {
        setDone(true)
      }
    }
    requestAnimationFrame(step)
  }, [started, target, duration])

  return { value, ref, done }
}

/* ── StatCard with animated counting ─────────────────────── */
function StatCard({ icon: Icon, value, label, delay, isFloat }) {
  const numericTarget = isFloat ? Math.floor(parseFloat(value)) : Number(value) || 0
  const decimal = isFloat ? String(value).replace(/^\d+/, '') : ''
  const { value: counted, ref, done } = useCountUp(numericTarget, 1200, true)

  return (
    <div
      ref={ref}
      className={`animate-stat${done ? ' countPulse' : ''}`}
      style={{
        animationDelay: `${delay}s`,
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 14,
        padding: '18px 24px',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 4,
        flex: 1,
      }}
    >
      <Icon size={20} color="var(--accent)" />
      <span style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--heading)', lineHeight: 1 }}>
        {counted}{decimal}
      </span>
      <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)', fontWeight: 600 }}>
        {label}
      </span>
    </div>
  )
}

/* ── Main Component ───────────────────────────────────────── */
export default function StudyGuide({ courseTitle, topicGuides, studyGuide, bookmarks, completed, onToggleBookmark, onToggleComplete, onRefreshTopic, onRegenerateAll, depth }) {
  const totalResources = topicGuides.reduce((sum, tg) => sum + (tg.resources?.length || 0), 0)
  const totalMinutes = topicGuides.reduce((sum, tg) =>
    sum + (tg.resources || []).reduce((s, r) => s + (r.est_minutes || 0), 0), 0)
  const totalHours = totalMinutes > 0 ? (totalMinutes / 60).toFixed(1) : null

  /* ── Parallax scroll for hero title ── */
  const titleRef = useRef(null)
  useEffect(() => {
    if (!courseTitle) return
    let rafId = null
    const onScroll = () => {
      if (rafId) return
      rafId = requestAnimationFrame(() => {
        rafId = null
        if (titleRef.current) {
          const scrollY = window.scrollY
          titleRef.current.style.transform = `translateY(${scrollY * 0.15}px)`
        }
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [courseTitle])

  return (
    <div>
      {/* Hero Section — clean light style with parallax */}
      {courseTitle && (
        <div
          style={{
            background: 'var(--gradient-hero)',
            padding: '3rem 2rem 2.5rem',
            textAlign: 'center',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div style={{
            position: 'absolute', inset: 0,
            background: 'var(--gradient-glow)',
            pointerEvents: 'none',
          }} />
          <div
            ref={titleRef}
            style={{
              position: 'relative',
              zIndex: 1,
              animation: 'springIn 0.7s cubic-bezier(0.22, 1, 0.36, 1) both',
              willChange: 'transform',
            }}
          >
            <h1 style={{
              fontSize: 'clamp(1.5rem, 4vw, 2.2rem)',
              fontWeight: 700,
              color: 'var(--heading)',
              margin: 0,
              fontFamily: 'Fraunces, Georgia, serif',
            }}>
              {courseTitle}
            </h1>
            {studyGuide?.instructor && (
              <p style={{ margin: '8px 0 0 0', color: 'var(--muted)', fontSize: '0.875rem' }}>
                {studyGuide.instructor}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Stats Bar */}
      {studyGuide && (
        <div style={{
          marginTop: -20,
          position: 'relative',
          zIndex: 10,
          display: 'flex',
          justifyContent: 'center',
          gap: 16,
          maxWidth: 600,
          marginLeft: 'auto',
          marginRight: 'auto',
          padding: '0 16px',
        }}>
          <StatCard icon={BookOpen} value={totalResources} label="Resources" delay={0.2} />
          {totalHours && <StatCard icon={Clock} value={totalHours} label="Est. Hours" delay={0.3} isFloat />}
          <StatCard icon={Layers} value={topicGuides.length} label="Topics" delay={0.4} />
        </div>
      )}

      {/* Regenerate All button */}
      {studyGuide && onRegenerateAll && (
        <div style={{ textAlign: 'center', marginTop: 24 }}>
          <button onClick={onRegenerateAll} style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10,
            padding: '8px 18px', fontSize: '0.82rem', fontWeight: 500, color: '#4A5568',
            cursor: 'pointer', boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
            transition: 'all 0.15s',
          }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = '#4A7AB5'; e.currentTarget.style.color = '#4A7AB5' }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = '#E2E8F0'; e.currentTarget.style.color = '#4A5568' }}
          >
            <RefreshCw size={14} /> Regenerate All
          </button>
        </div>
      )}

      {/* Topic List */}
      <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 900, margin: '24px auto 0', padding: '0 2rem' }}>
        {topicGuides.length === 0 ? (
          <div style={{ paddingTop: '1rem', color: 'var(--muted)', fontSize: '0.9rem', fontStyle: 'italic' }}>
            The agent is working...
          </div>
        ) : (
          topicGuides.map((tg, i) => (
            <InViewWrapper key={`${tg.topic?.name || tg.topic}-${i}`} index={i}>
              <TopicCard topicGuide={tg} index={i} bookmarks={bookmarks} completed={completed} onToggleBookmark={onToggleBookmark} onToggleComplete={onToggleComplete} courseTitle={courseTitle} onRefreshTopic={onRefreshTopic} depth={depth} />
            </InViewWrapper>
          ))
        )}
      </div>
    </div>
  )
}

/* ── InViewWrapper — alternating slide directions ─────────── */
function InViewWrapper({ children, index }) {
  const [ref, isVisible] = useInView(0.1)
  const direction = index % 2 === 0 ? 'left' : 'right'
  const className = isVisible
    ? `in-view-visible-${direction}`
    : `in-view-hidden-${direction}`

  return (
    <div ref={ref} className={className} style={{ '--i': index }}>
      {children}
    </div>
  )
}
