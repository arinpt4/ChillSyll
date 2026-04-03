import { useState, useRef, useCallback, useEffect } from 'react'
import { Upload, FileText, Sparkles, ArrowRight, Loader2, Plus, X, Clock, Zap, BookOpen } from 'lucide-react'

export default function SyllabusInput({ onParsed, parsedSyllabus, onGenerate, depth, onDepthChange, onReset, onFadeStart }) {
  const [text, setText] = useState('')
  const [isParsing, setIsParsing] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [parseError, setParseError] = useState(null)
  const [isDragging, setIsDragging] = useState(false)
  const [textareaFocused, setTextareaFocused] = useState(false)

  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 50)
    return () => clearTimeout(t)
  }, [])

  const [editTitle, setEditTitle] = useState('')
  const [editInstructor, setEditInstructor] = useState('')
  const [editTopics, setEditTopics] = useState([])

  const fileInputRef = useRef(null)
  const dropZoneRef = useRef(null)

  const prevParsed = useRef(null)
  if (parsedSyllabus && parsedSyllabus !== prevParsed.current) {
    prevParsed.current = parsedSyllabus
    setEditTitle(parsedSyllabus.course_title || '')
    setEditInstructor(parsedSyllabus.instructor || '')
    setEditTopics(
      (parsedSyllabus.topics || []).map((t, i) => ({
        id: i,
        week: t.week || '',
        name: t.name || '',
      }))
    )
  }

  const parseText = async () => {
    if (!text.trim()) return
    onFadeStart?.()
    setIsParsing(true)
    setParseError(null)
    try {
      const res = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || `Parse failed (${res.status})`)
      }
      const data = await res.json()
      onParsed(data)
      // Go straight to generating — no edit step
      if (data.topics && data.topics.length > 0) {
        onGenerate(data)
      }
    } catch (err) {
      setParseError(err.message)
      setIsParsing(false)
    }
  }

  const parseFile = async (file) => {
    onFadeStart?.()
    setIsParsing(true)
    setParseError(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch('/api/parse', { method: 'POST', body: formData })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || `Parse failed (${res.status})`)
      }
      const data = await res.json()
      onParsed(data)
      if (data.topics && data.topics.length > 0) {
        onGenerate(data)
      }
    } catch (err) {
      setParseError(err.message)
    } finally {
      setIsParsing(false)
    }
  }

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) parseFile(file)
    e.target.value = ''
  }

  const handleDragOver = useCallback((e) => { e.preventDefault(); setIsDragging(true) }, [])
  const handleDragLeave = useCallback((e) => {
    e.preventDefault()
    if (dropZoneRef.current && !dropZoneRef.current.contains(e.relatedTarget)) setIsDragging(false)
  }, [])
  const handleDrop = useCallback((e) => {
    e.preventDefault(); setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file && (file.type === 'application/pdf' || file.name.endsWith('.pdf'))) parseFile(file)
    else if (file) setParseError('Please drop a PDF file.')
  }, [])

  const handleTopicChange = (id, field, value) => {
    setEditTopics(prev => prev.map(t => t.id === id ? { ...t, [field]: value } : t))
  }
  const deleteTopic = (id) => setEditTopics(prev => prev.filter(t => t.id !== id))
  const addTopic = () => setEditTopics(prev => [...prev, { id: Date.now(), week: '', name: '' }])
  const handleGenerate = () => {
    setIsGenerating(true)
    onGenerate({
      ...parsedSyllabus,
      course_title: editTitle,
      instructor: editInstructor,
      topics: editTopics.map(({ week, name }) => ({ week, name })),
    })
  }

  // ── FROST GLASS STYLES ───────────────────────────────────────────────────
  const frost = {
    background: 'rgba(255, 255, 255, 0.12)',
    backdropFilter: 'blur(24px) saturate(1.4)',
    WebkitBackdropFilter: 'blur(24px) saturate(1.4)',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    borderRadius: '20px',
    boxShadow: '0 8px 40px rgba(0, 0, 0, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.25)',
  }

  const frostInput = {
    width: '100%',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    borderRadius: '12px',
    padding: '0.5rem 0.75rem',
    fontSize: '0.9rem',
    fontFamily: 'inherit',
    outline: 'none',
    background: 'rgba(255, 255, 255, 0.1)',
    backdropFilter: 'blur(8px)',
    WebkitBackdropFilter: 'blur(8px)',
    color: '#1e293b',
    transition: 'border-color 0.2s, box-shadow 0.2s',
  }

  // ── Input State ──────────────────────────────────────────────────────────
  if (!parsedSyllabus) {
    return (
      <div
        ref={dropZoneRef}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        style={{
          width: '100%',
          maxWidth: '640px',
          margin: '0 auto',
          position: 'relative',
          zIndex: 10,
        }}
      >
        {/* Title */}
        <div style={{
          textAlign: 'center',
          marginBottom: '2rem',
          opacity: mounted ? 1 : 0,
          transform: mounted ? 'translateY(0)' : 'translateY(-20px)',
          transition: 'all 0.8s cubic-bezier(0.16, 1, 0.3, 1)',
        }}>
          <h1
            className="font-display"
            style={{
              fontSize: 'clamp(2.5rem, 6vw, 4rem)',
              fontWeight: 800,
              color: '#f0f4f8',
              margin: '0 0 0.5rem 0',
              textShadow: '0 2px 20px rgba(0,0,0,0.15)',
              letterSpacing: '-0.03em',
              lineHeight: 1,
            }}
          >
            ChillSyll
          </h1>
          <p style={{
            color: 'rgba(240, 244, 248, 0.75)',
            fontSize: '1.05rem',
            margin: 0,
            textShadow: '0 1px 8px rgba(0,0,0,0.1)',
            fontWeight: 400,
          }}>
            Drop your syllabus. Get your study plan.
          </p>
        </div>

        {/* Frosted glass card */}
        <div
          style={{
            ...frost,
            padding: '2rem',
            opacity: mounted ? 1 : 0,
            transform: mounted ? 'translateY(0)' : 'translateY(20px)',
            transition: 'all 0.8s cubic-bezier(0.16, 1, 0.3, 1) 0.15s',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Drag overlay */}
          {isDragging && (
            <div style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(255, 255, 255, 0.25)',
              backdropFilter: 'blur(30px)',
              borderRadius: '20px',
              zIndex: 20,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.75rem',
              border: '2px dashed rgba(255, 255, 255, 0.5)',
              animation: 'fadeIn 0.15s ease-out',
            }}>
              <Upload size={40} color="rgba(30, 41, 59, 0.7)" />
              <span style={{ color: 'rgba(30, 41, 59, 0.8)', fontSize: '1rem', fontWeight: 600 }}>
                Drop your PDF here
              </span>
            </div>
          )}

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste your syllabus here — course schedule, topics, week-by-week breakdown..."
            rows={10}
            onFocus={() => setTextareaFocused(true)}
            onBlur={() => setTextareaFocused(false)}
            style={{
              width: '100%',
              minHeight: '220px',
              padding: '1rem 1.25rem',
              border: `1px solid ${textareaFocused ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.15)'}`,
              borderRadius: '14px',
              fontSize: '0.9rem',
              lineHeight: 1.7,
              outline: 'none',
              background: 'rgba(255, 255, 255, 0.08)',
              color: '#1e293b',
              display: 'block',
              resize: 'vertical',
              fontFamily: 'inherit',
              transition: 'border-color 0.25s, box-shadow 0.25s',
              boxShadow: textareaFocused
                ? '0 0 0 3px rgba(255, 255, 255, 0.15), inset 0 1px 0 rgba(255,255,255,0.1)'
                : 'inset 0 1px 0 rgba(255,255,255,0.08)',
              '::placeholder': { color: 'rgba(30, 41, 59, 0.4)' },
            }}
          />

          {parseError && (
            <div style={{
              marginTop: '0.75rem',
              padding: '0.6rem 0.85rem',
              background: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              borderRadius: '10px',
              fontSize: '0.82rem',
              color: '#991b1b',
              animation: 'slideUp 0.3s ease-out',
            }}>
              {parseError}
            </div>
          )}

          {/* Buttons */}
          <div style={{
            display: 'flex',
            gap: '0.65rem',
            alignItems: 'center',
            flexWrap: 'wrap',
            marginTop: '1rem',
          }}>
            <button
              onClick={parseText}
              disabled={isParsing || !text.trim()}
              style={{
                padding: '0.65rem 1.4rem',
                background: isParsing || !text.trim() ? 'rgba(255,255,255,0.15)' : 'rgba(30, 41, 59, 0.85)',
                color: isParsing || !text.trim() ? 'rgba(30,41,59,0.4)' : '#f0f4f8',
                border: 'none',
                borderRadius: '12px',
                fontSize: '0.875rem',
                fontWeight: 600,
                fontFamily: 'inherit',
                cursor: isParsing || !text.trim() ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                backdropFilter: 'blur(8px)',
                boxShadow: isParsing || !text.trim() ? 'none' : '0 2px 12px rgba(0,0,0,0.15)',
                transition: 'all 0.2s',
              }}
            >
              <><FileText size={15} /> Read Syllabus</>
            </button>

            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isParsing}
              style={{
                padding: '0.65rem 1.2rem',
                background: 'rgba(255, 255, 255, 0.18)',
                color: 'rgba(30, 41, 59, 0.8)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                borderRadius: '12px',
                fontSize: '0.875rem',
                fontWeight: 500,
                fontFamily: 'inherit',
                cursor: isParsing ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                backdropFilter: 'blur(8px)',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.3)'
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.4)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.18)'
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.25)'
              }}
            >
              <Upload size={15} /> Upload PDF
            </button>

            <input ref={fileInputRef} type="file" accept=".pdf" onChange={handleFileChange} style={{ display: 'none' }} />

            <span style={{ fontSize: '0.75rem', color: 'rgba(30, 41, 59, 0.45)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <FileText size={12} /> or drag & drop
            </span>
          </div>
        </div>
      </div>
    )
  }

  // ── Edit State (also frosted) ────────────────────────────────────────────
  return (
    <div style={{
      width: '100%',
      maxWidth: '700px',
      margin: '0 auto',
      position: 'relative',
      zIndex: 10,
    }}>
      <div style={{ ...frost, padding: '2rem' }} className="animate-fade-in">
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1.5rem' }}>
          <FileText size={14} color="rgba(30, 41, 59, 0.6)" />
          <span style={{ fontSize: '0.72rem', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(30, 41, 59, 0.6)', fontWeight: 600 }}>
            Parsed
          </span>
          <div style={{ flex: 1, height: '1px', background: 'rgba(255, 255, 255, 0.2)' }} />
          {onReset && (
            <button
              onClick={onReset}
              style={{ background: 'none', border: 'none', color: 'rgba(30, 41, 59, 0.45)', fontSize: '0.78rem', cursor: 'pointer', fontFamily: 'inherit' }}
              onMouseEnter={e => e.currentTarget.style.color = 'rgba(30, 41, 59, 0.8)'}
              onMouseLeave={e => e.currentTarget.style.color = 'rgba(30, 41, 59, 0.45)'}
            >
              Start over
            </button>
          )}
        </div>

        {/* Course title */}
        <div style={{ marginBottom: '1rem' }}>
          <label style={frostLabel}>Course Title</label>
          <input type="text" value={editTitle} onChange={e => setEditTitle(e.target.value)} style={frostInput}
            onFocus={e => { e.target.style.borderColor = 'rgba(255,255,255,0.45)'; e.target.style.boxShadow = '0 0 0 3px rgba(255,255,255,0.1)' }}
            onBlur={e => { e.target.style.borderColor = 'rgba(255,255,255,0.2)'; e.target.style.boxShadow = 'none' }}
          />
        </div>

        {/* Instructor */}
        <div style={{ marginBottom: '1.5rem' }}>
          <label style={frostLabel}>Instructor</label>
          <input type="text" value={editInstructor} onChange={e => setEditInstructor(e.target.value)} style={frostInput}
            onFocus={e => { e.target.style.borderColor = 'rgba(255,255,255,0.45)'; e.target.style.boxShadow = '0 0 0 3px rgba(255,255,255,0.1)' }}
            onBlur={e => { e.target.style.borderColor = 'rgba(255,255,255,0.2)'; e.target.style.boxShadow = 'none' }}
          />
        </div>

        {/* Topics */}
        <div style={{ marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={frostLabel}>Topics</span>
          <span style={{
            fontSize: '0.68rem', color: 'rgba(30,41,59,0.5)',
            background: 'rgba(255,255,255,0.2)', padding: '2px 8px', borderRadius: '999px', fontWeight: 600,
          }}>{editTopics.length}</span>
        </div>

        <div style={{ borderTop: '1px solid rgba(255,255,255,0.15)', marginBottom: '0.75rem' }}>
          {editTopics.map((topic, i) => (
            <div key={topic.id} style={{
              display: 'grid', gridTemplateColumns: '72px 1fr 32px', gap: '0.4rem', alignItems: 'center',
              borderBottom: '1px solid rgba(255,255,255,0.1)', padding: '0.4rem 0',
            }}>
              <input type="text" value={topic.week} onChange={e => handleTopicChange(topic.id, 'week', e.target.value)}
                placeholder="Wk 1" style={{ ...frostInput, fontSize: '0.75rem', borderColor: 'transparent', padding: '0.3rem 0.4rem' }}
                onFocus={e => e.target.style.borderColor = 'rgba(255,255,255,0.3)'}
                onBlur={e => e.target.style.borderColor = 'transparent'}
              />
              <input type="text" value={topic.name} onChange={e => handleTopicChange(topic.id, 'name', e.target.value)}
                placeholder="Topic name..." style={{ ...frostInput, borderColor: 'transparent', padding: '0.3rem 0.4rem' }}
                onFocus={e => e.target.style.borderColor = 'rgba(255,255,255,0.3)'}
                onBlur={e => e.target.style.borderColor = 'transparent'}
              />
              <button onClick={() => deleteTopic(topic.id)} aria-label="Remove" style={{
                background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(30,41,59,0.35)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '6px', padding: '3px',
              }}
                onMouseEnter={e => { e.currentTarget.style.color = '#dc2626'; e.currentTarget.style.background = 'rgba(220,38,38,0.08)' }}
                onMouseLeave={e => { e.currentTarget.style.color = 'rgba(30,41,59,0.35)'; e.currentTarget.style.background = 'none' }}
              ><X size={15} /></button>
            </div>
          ))}
        </div>

        <button onClick={addTopic} style={{
          background: 'none', border: '1.5px dashed rgba(255,255,255,0.25)', borderRadius: '10px',
          color: 'rgba(30,41,59,0.5)', fontSize: '0.8rem', fontFamily: 'inherit', cursor: 'pointer',
          padding: '0.45rem 1rem', marginBottom: '1.5rem', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem',
        }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.45)'; e.currentTarget.style.color = 'rgba(30,41,59,0.75)' }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.25)'; e.currentTarget.style.color = 'rgba(30,41,59,0.5)' }}
        ><Plus size={14} /> Add topic</button>

        {/* Depth selector */}
        <div style={{ marginBottom: '1.5rem' }}>
          <label style={{ ...frostLabel, marginBottom: '0.6rem' }}>How much time do you have?</label>
          <div style={{ display: 'flex', gap: '0.45rem' }}>
            {[
              { key: 'cramming', label: 'Cramming', sub: '1\u20132 hrs', icon: Zap },
              { key: 'steady', label: 'Steady', sub: '3\u20136 hrs', icon: Clock },
              { key: 'deep_dive', label: 'Deep Dive', sub: '6+ hrs', icon: BookOpen },
            ].map(opt => {
              const active = depth === opt.key
              return (
                <button key={opt.key} onClick={() => onDepthChange(opt.key)} style={{
                  flex: 1, padding: '0.7rem 0.4rem', textAlign: 'center', cursor: 'pointer', fontFamily: 'inherit',
                  background: active ? 'rgba(30, 41, 59, 0.8)' : 'rgba(255, 255, 255, 0.12)',
                  color: active ? '#f0f4f8' : 'rgba(30, 41, 59, 0.65)',
                  border: `1px solid ${active ? 'transparent' : 'rgba(255,255,255,0.15)'}`,
                  borderRadius: '12px',
                  boxShadow: active ? '0 4px 16px rgba(0,0,0,0.15)' : 'none',
                  backdropFilter: 'blur(8px)',
                  transition: 'all 0.2s',
                }}>
                  <opt.icon size={16} style={{ margin: '0 auto 4px', display: 'block', opacity: active ? 1 : 0.5 }} />
                  <div style={{ fontWeight: 600, fontSize: '0.8rem' }}>{opt.label}</div>
                  <div style={{ fontSize: '0.68rem', marginTop: '0.1rem', opacity: 0.7 }}>{opt.sub}</div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Generate */}
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button onClick={handleGenerate} disabled={isGenerating || editTopics.length === 0} style={{
            padding: '0.7rem 1.5rem',
            background: isGenerating || editTopics.length === 0 ? 'rgba(255,255,255,0.15)' : 'rgba(30, 41, 59, 0.85)',
            color: isGenerating || editTopics.length === 0 ? 'rgba(30,41,59,0.4)' : '#f0f4f8',
            border: 'none', borderRadius: '12px', fontSize: '0.875rem', fontWeight: 600, fontFamily: 'inherit',
            cursor: isGenerating || editTopics.length === 0 ? 'not-allowed' : 'pointer',
            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
            boxShadow: isGenerating || editTopics.length === 0 ? 'none' : '0 2px 12px rgba(0,0,0,0.15)',
            transition: 'all 0.2s',
          }}>
            {isGenerating ? (
              <><Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Starting...</>
            ) : (
              <>Generate Study Guide <ArrowRight size={15} /></>
            )}
          </button>
          <span style={{ fontSize: '0.78rem', color: 'rgba(30,41,59,0.4)' }}>
            {editTopics.length} topic{editTopics.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>
    </div>
  )
}

const frostLabel = {
  display: 'block',
  fontSize: '0.68rem',
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
  color: 'rgba(30, 41, 59, 0.5)',
  marginBottom: '0.3rem',
  fontWeight: 600,
}
