import { useState, useCallback, useEffect, useMemo } from 'react'
import SyllabusInput from './components/SyllabusInput.jsx'
import SnowScene from './components/SnowScene.jsx'
import StudyGuide from './components/StudyGuide.jsx'
import ChatPanel from './components/ChatPanel.jsx'
import BookmarksView from './components/BookmarksView.jsx'
import FlashcardView from './components/FlashcardView.jsx'
import FlowChartView from './components/FlowChartView.jsx'
import { BookOpen, Bookmark, Layers, GitBranch, FileText } from 'lucide-react'

function ProgressRing({ completed, total, size = 36, stroke = 3 }) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const progress = total > 0 ? completed / total : 0
  const offset = circumference * (1 - progress)
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#E2E8F0" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#4A7AB5" strokeWidth={stroke}
          strokeDasharray={circumference} strokeDashoffset={offset}
          strokeLinecap="round" style={{ transition: 'stroke-dashoffset 0.4s ease' }} />
      </svg>
      <div style={{
        position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '0.55rem', fontWeight: 600, color: '#4A5568', letterSpacing: '-0.02em',
      }}>
        {completed}/{total}
      </div>
    </div>
  )
}

const TABS = [
  { key: 'guide', label: 'Study Guide', icon: BookOpen },
  { key: 'flashcards', label: 'Flashcards', icon: Layers },
  { key: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
  { key: 'flowchart', label: 'Flow Chart', icon: GitBranch },
]

export default function App() {
  // view: 'landing' | 'loading' | 'dashboard'
  const [view, setView] = useState('landing')
  const [parsedSyllabus, setParsedSyllabus] = useState(null)
  const [topicGuides, setTopicGuides] = useState([])
  const [studyGuide, setStudyGuide] = useState(null)
  const [agentEvents, setAgentEvents] = useState([])
  const [error, setError] = useState(null)
  const [depth, setDepth] = useState('steady')
  const [scrollProgress, setScrollProgress] = useState(0)
  const [activeTab, setActiveTab] = useState('guide')

  const [bookmarks, setBookmarks] = useState(new Set())
  const [completed, setCompleted] = useState(new Set())
  const [flowchartData, setFlowchartData] = useState(null)

  // Crossfade opacity controls
  const [landingOpacity, setLandingOpacity] = useState(1)
  const [loadingOpacity, setLoadingOpacity] = useState(0)
  const [dashboardOpacity, setDashboardOpacity] = useState(0)

  const toggleBookmark = useCallback((url) => {
    setBookmarks(prev => { const next = new Set(prev); next.has(url) ? next.delete(url) : next.add(url); return next })
  }, [])
  const toggleComplete = useCallback((url) => {
    setCompleted(prev => { const next = new Set(prev); next.has(url) ? next.delete(url) : next.add(url); return next })
  }, [])

  const totalResources = useMemo(() => topicGuides.reduce((sum, tg) => sum + (tg.resources?.length || 0), 0), [topicGuides])

  useEffect(() => {
    if (view !== 'dashboard') return
    const handleScroll = () => {
      const scrollTop = window.scrollY
      const docHeight = document.documentElement.scrollHeight - window.innerHeight
      setScrollProgress(docHeight > 0 ? scrollTop / docHeight : 0)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [view])

  const handleParsed = useCallback((syllabus) => { setParsedSyllabus(syllabus) }, [])

  const handleReset = useCallback(() => {
    setParsedSyllabus(null); setTopicGuides([]); setStudyGuide(null)
    setAgentEvents([]); setError(null); setActiveTab('guide')
    setBookmarks(new Set()); setCompleted(new Set()); setFlowchartData(null)
    setView('landing'); setLandingOpacity(1); setLoadingOpacity(0); setDashboardOpacity(0)
  }, [])

  const handleRefreshTopic = useCallback((topicName, newTopicGuide) => {
    setTopicGuides(prev => prev.map(tg =>
      tg.topic?.name === topicName ? { ...tg, ...newTopicGuide } : tg
    ))
  }, [])

  const handleRegenerateAll = useCallback(() => {
    if (!parsedSyllabus) return
    handleSubmit({ type: 'regenerate', syllabus: parsedSyllabus })
  }, [parsedSyllabus])

  // Called instantly on button click — shows loading, then parse + generate
  const handleSubmit = useCallback(async (submission) => {
    // INSTANTLY switch to loading screen
    setView('loading')
    setLandingOpacity(0)
    setLoadingOpacity(1)
    setTopicGuides([]); setStudyGuide(null); setAgentEvents([]); setError(null)

    try {
      // Step 1: Parse (skip if regenerating with existing syllabus)
      let parsedData
      if (submission.type === 'regenerate') {
        parsedData = submission.syllabus
      } else {
        let parseRes
        if (submission.type === 'text') {
          parseRes = await fetch('/api/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: submission.text }),
          })
        } else {
          const formData = new FormData()
          formData.append('file', submission.file)
          parseRes = await fetch('/api/parse', { method: 'POST', body: formData })
        }
        if (!parseRes.ok) {
          const err = await parseRes.json().catch(() => ({}))
          throw new Error(err.detail || `Parse failed (${parseRes.status})`)
        }
        parsedData = await parseRes.json()
        setParsedSyllabus(parsedData)
      }

      if (!parsedData.topics || parsedData.topics.length === 0) {
        throw new Error('No topics found in the syllabus.')
      }

      // Step 2: Generate
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...parsedData, depth }),
      })
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}))
        throw new Error(errData.detail || `Server error: ${response.status}`)
      }
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let finalGuide = null
      const allTopicGuides = []
      const syllabusOrder = (parsedData.topics || []).map(t => t.name)

      const processEvents = (text) => {
        buffer += text
        const parts = buffer.split('\n\n'); buffer = parts.pop()
        for (const part of parts) {
          const lines = part.split('\n')
          let eventType = null, dataStr = ''
          for (const line of lines) {
            if (line.startsWith('event: ')) eventType = line.slice(7).trim()
            else if (line.startsWith('data: ')) dataStr += line.slice(6)
          }
          if (!eventType || !dataStr) continue
          let data; try { data = JSON.parse(dataStr) } catch { continue }
          if (eventType === 'topic_complete') {
            const tg = data.topic_guide; if (!tg) continue
            if (!allTopicGuides.some(g => g.topic?.name === tg.topic?.name)) {
              allTopicGuides.push(tg)
            }
          } else if (eventType === 'complete') {
            finalGuide = data.study_guide || data
          } else if (eventType === 'error') {
            throw new Error(data.message || 'An unknown error occurred.')
          }
        }
      }

      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        processEvents(decoder.decode(value, { stream: true }))
      }

      // Sort topics to match syllabus order
      allTopicGuides.sort((a, b) => {
        const ai = syllabusOrder.indexOf(a.topic?.name)
        const bi = syllabusOrder.indexOf(b.topic?.name)
        return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi)
      })

      setTopicGuides(allTopicGuides)
      setStudyGuide(finalGuide)

      // Step 2: Fade loading out, fade dashboard in
      setLoadingOpacity(0)
      setView('dashboard')
      // Small delay for the loading fade-out to start, then fade dashboard in
      setTimeout(() => setDashboardOpacity(1), 50)

    } catch (err) {
      setError(err.message)
      setLoadingOpacity(0)
      setView('dashboard')
      setTimeout(() => setDashboardOpacity(1), 50)
    }
  }, [depth])

  const courseTitle = parsedSyllabus?.course_title || studyGuide?.course_title || 'Your Study Guide'

  return (
    <div style={{ position: 'relative', minHeight: '100dvh', background: '#FFFFFF' }}>

      {/* ── Layer 1: Landing page ── */}
      {(view === 'landing' || view === 'loading') && (
        <div style={{
          position: view === 'landing' ? 'relative' : 'fixed',
          inset: 0, zIndex: 1,
          opacity: view === 'landing' ? 1 : 0,
          pointerEvents: view === 'landing' ? 'auto' : 'none',
          minHeight: '100dvh', overflow: 'hidden',
        }}>
          <SnowScene />
          <div style={{
            position: 'relative', zIndex: 10, minHeight: '100dvh',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem',
          }}>
            <SyllabusInput
              onParsed={handleParsed} parsedSyllabus={parsedSyllabus}
              onGenerate={handleSubmit} depth={depth} onDepthChange={setDepth} onReset={handleReset}
              onSubmit={handleSubmit}
            />
          </div>
        </div>
      )}

      {/* ── Layer 2: Loading screen (white + spinning paper) ── */}
      {(view === 'loading' || (view === 'dashboard' && dashboardOpacity < 1)) && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 2,
          background: '#FFFFFF',
          opacity: loadingOpacity,
          transition: 'opacity 0.15s ease-out',
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: '1.25rem',
          pointerEvents: 'none',
        }}>
          <FileText size={44} color="#94A3B8" style={{ animation: 'spinSlow 2.5s linear infinite' }} />
          <span style={{ color: '#94A3B8', fontSize: '1rem', fontWeight: 500 }}>Building your study guide...</span>
          <span style={{ color: '#CBD5E0', fontSize: '0.8rem' }}>This may take a minute</span>
        </div>
      )}

      {/* ── Layer 3: Dashboard ── */}
      {view === 'dashboard' && (
        <div
          className="theme-dashboard gradient-drift"
          style={{
            position: 'relative', zIndex: 3,
            minHeight: '100dvh', display: 'flex', flexDirection: 'column',
            background: '#F0F4F8',
            opacity: dashboardOpacity,
            transition: 'opacity 0.5s ease-out',
          }}
        >
          <div className="scroll-progress" style={{ transform: `scaleX(${scrollProgress})` }} />

          <header style={{
            position: 'sticky', top: 0, zIndex: 100,
            background: '#FFFFFF', borderBottom: '1px solid #E2E8F0',
            boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
            height: 56, display: 'flex', alignItems: 'center', padding: '0 1.5rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', maxWidth: 1100, margin: '0 auto', width: '100%' }}>
              <span className="font-display" onClick={handleReset} style={{
                fontSize: '1.2rem', fontWeight: 700, letterSpacing: '-0.03em', color: '#1A202C', cursor: 'pointer', flexShrink: 0,
              }}>
                ChillSyll
              </span>
              <nav style={{ display: 'flex', gap: '0.35rem', flex: 1, justifyContent: 'center' }}>
                {TABS.map(tab => {
                  const isTabActive = activeTab === tab.key
                  const Icon = tab.icon
                  return (
                    <button key={tab.key} onClick={() => setActiveTab(tab.key)} style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                      padding: '0.4rem 0.9rem',
                      background: isTabActive ? '#4A7AB5' : 'transparent',
                      color: isTabActive ? '#FFFFFF' : '#4A5568',
                      border: 'none', borderRadius: 999,
                      fontSize: '0.8rem', fontWeight: 500, fontFamily: 'inherit', cursor: 'pointer',
                      transition: 'all 0.2s ease',
                    }}
                      onMouseEnter={e => { if (!isTabActive) e.currentTarget.style.background = '#F0F4F8' }}
                      onMouseLeave={e => { if (!isTabActive) e.currentTarget.style.background = 'transparent' }}
                    >
                      <Icon size={14} />
                      {tab.label}
                    </button>
                  )
                })}
              </nav>
              <ProgressRing completed={completed.size} total={totalResources} />
            </div>
          </header>

          <main style={{ flex: 1, paddingBottom: '2rem' }}>
            {error && (
              <div style={{
                padding: '0.875rem 1rem', margin: '1.5rem auto', maxWidth: 900,
                background: '#FFFFFF', borderLeft: '3px solid #E05252', borderRadius: 8,
                fontSize: '0.875rem', color: '#4A5568',
              }}>
                <strong>Error:</strong> {error}
              </div>
            )}
            <div style={{ animation: 'fadeIn 0.2s ease-out' }} key={activeTab}>
              {activeTab === 'guide' && (
                <StudyGuide courseTitle={courseTitle} topicGuides={topicGuides} studyGuide={studyGuide}
                  bookmarks={bookmarks} completed={completed} onToggleBookmark={toggleBookmark} onToggleComplete={toggleComplete}
                  onRefreshTopic={handleRefreshTopic} onRegenerateAll={handleRegenerateAll} depth={depth} />
              )}
              {activeTab === 'bookmarks' && (
                <BookmarksView studyGuide={studyGuide} topicGuides={topicGuides}
                  bookmarks={bookmarks} completed={completed} onToggleBookmark={toggleBookmark} onToggleComplete={toggleComplete} />
              )}
              {activeTab === 'flashcards' && (
                <FlashcardView studyGuide={studyGuide} topicGuides={topicGuides} />
              )}
              {activeTab === 'flowchart' && (
                <FlowChartView studyGuide={studyGuide} topicGuides={topicGuides} completed={completed}
                  graphData={flowchartData} setGraphData={setFlowchartData} />
              )}
            </div>
          </main>

          {studyGuide && <ChatPanel studyGuide={studyGuide} />}
        </div>
      )}
    </div>
  )
}
