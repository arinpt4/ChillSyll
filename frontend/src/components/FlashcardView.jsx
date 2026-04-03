import { useState, useEffect, useCallback, useMemo } from 'react'
import { Shuffle, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import ReactMarkdown from 'react-markdown'

function shuffleArray(arr) {
  const shuffled = [...arr]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}

export default function FlashcardView({ studyGuide, topicGuides }) {
  const [flashcards, setFlashcards] = useState(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [selectedTopics, setSelectedTopics] = useState(() => new Set())
  const [currentIndex, setCurrentIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [confidence, setConfidence] = useState(new Map())
  const [filterTopic, setFilterTopic] = useState('all')
  const [error, setError] = useState(null)

  const allTopicNames = useMemo(() => {
    return (topicGuides || []).map(tg => tg.topic?.name).filter(Boolean)
  }, [topicGuides])

  const allCards = useMemo(() => {
    if (!flashcards) return []
    return flashcards.flatMap((group, gi) =>
      group.cards.map((card, ci) => ({
        ...card,
        topic_name: group.topic_name,
        globalIndex: `${gi}-${ci}`,
      }))
    )
  }, [flashcards])

  const filteredCards = useMemo(() => {
    if (filterTopic === 'all') return allCards
    return allCards.filter(c => c.topic_name === filterTopic)
  }, [allCards, filterTopic])

  const card = filteredCards[currentIndex] || null

  const stats = useMemo(() => {
    let got_it = 0, kinda = 0, nope = 0
    for (const v of confidence.values()) {
      if (v === 'got_it') got_it++
      else if (v === 'kinda') kinda++
      else if (v === 'nope') nope++
    }
    return { got_it, kinda, nope }
  }, [confidence])

  const topicsInCards = useMemo(() => {
    if (!flashcards) return []
    return [...new Set(flashcards.map(g => g.topic_name))]
  }, [flashcards])

  const handleKeyDown = useCallback((e) => {
    if (!flashcards || filteredCards.length === 0) return
    if (e.key === 'ArrowLeft') {
      setFlipped(false)
      setCurrentIndex(prev => Math.max(0, prev - 1))
    } else if (e.key === 'ArrowRight') {
      setFlipped(false)
      setCurrentIndex(prev => Math.min(filteredCards.length - 1, prev + 1))
    } else if (e.key === ' ') {
      e.preventDefault()
      setFlipped(prev => !prev)
    }
  }, [flashcards, filteredCards.length])

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  const toggleTopic = (name) => {
    setSelectedTopics(prev => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  const handleGenerate = async () => {
    if (selectedTopics.size === 0) return
    setIsGenerating(true)
    setError(null)
    try {
      const selectedTGs = topicGuides.filter(tg => selectedTopics.has(tg.topic?.name))
      const res = await fetch('/api/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          course_title: studyGuide?.course_title || '',
          topics: selectedTGs.map(tg => ({
            name: tg.topic?.name || '',
            summary: tg.summary || '',
            key_concepts: tg.key_concepts || [],
          })),
        }),
      })
      if (!res.ok) throw new Error(`Server error: ${res.status}`)
      const data = await res.json()
      setFlashcards(data.topics || data.flashcards || data)
      setCurrentIndex(0)
      setFlipped(false)
      setConfidence(new Map())
      setFilterTopic('all')
    } catch (err) {
      setError(err.message)
    } finally {
      setIsGenerating(false)
    }
  }

  const handleShuffle = () => {
    if (!flashcards) return
    const shuffledGroups = flashcards.map(group => ({
      ...group,
      cards: shuffleArray(group.cards),
    }))
    setFlashcards(shuffleArray(shuffledGroups))
    setCurrentIndex(0)
    setFlipped(false)
  }

  const handleConfidence = (level) => {
    setConfidence(prev => {
      const next = new Map(prev)
      next.set(currentIndex, level)
      return next
    })
    if (currentIndex < filteredCards.length - 1) {
      setTimeout(() => {
        setFlipped(false)
        setCurrentIndex(prev => prev + 1)
      }, 300)
    }
  }

  const handleFilterChange = (topic) => {
    setFilterTopic(topic)
    setCurrentIndex(0)
    setFlipped(false)
  }

  // Generate screen
  if (!flashcards) {
    return (
      <div style={{ maxWidth: 600, margin: '0 auto', padding: '2.5rem 2rem' }}>
        <h2 style={{
          fontSize: '1.4rem', fontWeight: 700, color: '#1A202C',
          fontFamily: 'Fraunces, Georgia, serif', marginBottom: '0.5rem',
        }}>
          Generate Flashcards
        </h2>
        <p style={{ color: '#4A5568', fontSize: '0.9rem', marginBottom: '1.5rem', lineHeight: 1.6 }}>
          Select the topics you want to study, then generate flashcards.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: '1.5rem' }}>
          {allTopicNames.map((name) => (
            <label key={name} style={{
              display: 'flex', alignItems: 'center', gap: 10,
              background: selectedTopics.has(name) ? 'rgba(74, 122, 181, 0.06)' : '#F7FAFC',
              border: `1px solid ${selectedTopics.has(name) ? '#4A7AB5' : '#E2E8F0'}`,
              borderRadius: 10, padding: '12px 16px', cursor: 'pointer',
              transition: 'all 0.15s',
            }}>
              <input
                type="checkbox"
                checked={selectedTopics.has(name)}
                onChange={() => toggleTopic(name)}
                style={{ accentColor: '#4A7AB5', width: 16, height: 16 }}
              />
              <span style={{ color: '#1A202C', fontSize: '0.9rem', fontWeight: 500 }}>{name}</span>
            </label>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            onClick={() => {
              if (selectedTopics.size === allTopicNames.length) {
                setSelectedTopics(new Set())
              } else {
                setSelectedTopics(new Set(allTopicNames))
              }
            }}
            style={{
              background: 'none', border: '1px solid #E2E8F0', borderRadius: 8,
              padding: '8px 16px', color: '#4A5568', fontSize: '0.85rem',
              cursor: 'pointer',
            }}
          >
            {selectedTopics.size > 0 && selectedTopics.size === allTopicNames.length ? 'Deselect All' : 'Select All'}
          </button>

          <button
            onClick={handleGenerate}
            disabled={isGenerating || selectedTopics.size === 0}
            style={{
              background: isGenerating || selectedTopics.size === 0 ? '#CBD5E0' : '#4A7AB5',
              color: '#FFFFFF', border: 'none', borderRadius: 10,
              padding: '10px 24px', fontSize: '0.95rem', fontWeight: 600,
              cursor: isGenerating || selectedTopics.size === 0 ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', gap: 8,
              transition: 'background 0.2s',
            }}
          >
            {isGenerating && <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />}
            {isGenerating ? 'Generating...' : 'Generate Flashcards'}
          </button>
        </div>

        {error && (
          <p style={{ color: '#E05252', fontSize: '0.85rem', marginTop: '1rem' }}>{error}</p>
        )}

        <style>{`
          @keyframes spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    )
  }

  // Study UI
  return (
    <div style={{ maxWidth: 700, margin: '0 auto', padding: '2rem 1.5rem' }}>
      {/* Topic filter pills */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: '1.25rem',
        justifyContent: 'center',
      }}>
        <button
          onClick={() => handleFilterChange('all')}
          style={{
            background: filterTopic === 'all' ? '#4A7AB5' : '#F7FAFC',
            color: filterTopic === 'all' ? '#FFFFFF' : '#4A5568',
            border: `1px solid ${filterTopic === 'all' ? '#4A7AB5' : '#E2E8F0'}`,
            borderRadius: 20, padding: '6px 14px', fontSize: '0.8rem',
            fontWeight: 500, cursor: 'pointer', transition: 'all 0.15s',
          }}
        >
          All ({allCards.length})
        </button>
        {topicsInCards.map((topic) => {
          const count = allCards.filter(c => c.topic_name === topic).length
          return (
            <button
              key={topic}
              onClick={() => handleFilterChange(topic)}
              style={{
                background: filterTopic === topic ? '#4A7AB5' : '#F7FAFC',
                color: filterTopic === topic ? '#FFFFFF' : '#4A5568',
                border: `1px solid ${filterTopic === topic ? '#4A7AB5' : '#E2E8F0'}`,
                borderRadius: 20, padding: '6px 14px', fontSize: '0.8rem',
                fontWeight: 500, cursor: 'pointer', transition: 'all 0.15s',
              }}
            >
              {topic} ({count})
            </button>
          )
        })}
      </div>

      {/* Stats bar */}
      <div style={{
        display: 'flex', justifyContent: 'center', gap: 20, marginBottom: '1.5rem',
        fontSize: '0.8rem', color: '#94A3B8',
      }}>
        <span style={{ color: '#4CAF8A', fontWeight: 600 }}>
          Got it: {stats.got_it}
        </span>
        <span style={{ color: '#D4A843', fontWeight: 600 }}>
          Kinda: {stats.kinda}
        </span>
        <span style={{ color: '#E05252', fontWeight: 600 }}>
          Nope: {stats.nope}
        </span>
        <span style={{ color: '#94A3B8' }}>
          Remaining: {filteredCards.length - stats.got_it - stats.kinda - stats.nope}
        </span>
      </div>

      {filteredCards.length === 0 ? (
        <p style={{ textAlign: 'center', color: '#94A3B8', padding: '3rem 0' }}>
          No cards for this filter.
        </p>
      ) : (
        <>
          {/* Topic label */}
          {card && (
            <p style={{
              textAlign: 'center', color: '#94A3B8', fontSize: '0.75rem',
              marginBottom: '0.75rem', fontWeight: 500, letterSpacing: '0.03em',
              textTransform: 'uppercase',
            }}>
              {card.topic_name}
            </p>
          )}

          {/* Flashcard with 3D flip */}
          <div style={{ perspective: '1000px', width: '100%', maxWidth: 600, margin: '0 auto' }}>
            <div
              style={{
                position: 'relative', width: '100%', minHeight: 240,
                transformStyle: 'preserve-3d',
                transition: 'transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
                transform: flipped ? 'rotateY(180deg)' : 'rotateY(0)',
                cursor: 'pointer',
              }}
              onClick={() => setFlipped(!flipped)}
            >
              {/* Front */}
              <div style={{
                position: 'absolute', inset: 0, backfaceVisibility: 'hidden',
                background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 16,
                padding: 32, display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
              }}>
                <p style={{
                  fontSize: '1.15rem', color: '#1A202C', fontWeight: 500,
                  textAlign: 'center', margin: 0, lineHeight: 1.6,
                }}>
                  {card?.front}
                </p>
              </div>
              {/* Back */}
              <div style={{
                position: 'absolute', inset: 0, backfaceVisibility: 'hidden',
                transform: 'rotateY(180deg)',
                background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 16,
                padding: 32, display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
                overflow: 'auto',
              }}>
                <div style={{ fontSize: '1rem', color: '#4A5568', textAlign: 'center', lineHeight: 1.7 }}>
                  <ReactMarkdown>{card?.back || ''}</ReactMarkdown>
                </div>
              </div>
            </div>
          </div>

          {/* Flip hint */}
          {!flipped && (
            <p style={{
              textAlign: 'center', color: '#CBD5E0', fontSize: '0.75rem',
              marginTop: '0.75rem',
            }}>
              Click card or press Space to flip
            </p>
          )}

          {/* Confidence buttons - visible after flip */}
          <div style={{
            display: 'flex', justifyContent: 'center', gap: 10, marginTop: '1.25rem',
            opacity: flipped ? 1 : 0,
            transform: flipped ? 'translateY(0)' : 'translateY(8px)',
            transition: 'opacity 0.3s, transform 0.3s',
            pointerEvents: flipped ? 'auto' : 'none',
          }}>
            <button
              onClick={(e) => { e.stopPropagation(); handleConfidence('got_it') }}
              style={{
                background: confidence.get(currentIndex) === 'got_it' ? '#4CAF8A' : 'rgba(76, 175, 138, 0.1)',
                color: confidence.get(currentIndex) === 'got_it' ? '#FFFFFF' : '#4CAF8A',
                border: '1px solid #4CAF8A', borderRadius: 8,
                padding: '8px 20px', fontSize: '0.85rem', fontWeight: 600,
                cursor: 'pointer', transition: 'all 0.15s',
              }}
            >
              Got it
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); handleConfidence('kinda') }}
              style={{
                background: confidence.get(currentIndex) === 'kinda' ? '#D4A843' : 'rgba(212, 168, 67, 0.1)',
                color: confidence.get(currentIndex) === 'kinda' ? '#FFFFFF' : '#D4A843',
                border: '1px solid #D4A843', borderRadius: 8,
                padding: '8px 20px', fontSize: '0.85rem', fontWeight: 600,
                cursor: 'pointer', transition: 'all 0.15s',
              }}
            >
              Kinda
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); handleConfidence('nope') }}
              style={{
                background: confidence.get(currentIndex) === 'nope' ? '#E05252' : 'rgba(224, 82, 82, 0.1)',
                color: confidence.get(currentIndex) === 'nope' ? '#FFFFFF' : '#E05252',
                border: '1px solid #E05252', borderRadius: 8,
                padding: '8px 20px', fontSize: '0.85rem', fontWeight: 600,
                cursor: 'pointer', transition: 'all 0.15s',
              }}
            >
              Nope
            </button>
          </div>

          {/* Navigation */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: 16, marginTop: '1.5rem',
          }}>
            <button
              onClick={() => { setFlipped(false); setCurrentIndex(prev => Math.max(0, prev - 1)) }}
              disabled={currentIndex === 0}
              style={{
                background: 'none', border: '1px solid #E2E8F0', borderRadius: 8,
                padding: '8px 12px', cursor: currentIndex === 0 ? 'not-allowed' : 'pointer',
                opacity: currentIndex === 0 ? 0.4 : 1,
                display: 'flex', alignItems: 'center',
                transition: 'opacity 0.15s',
              }}
            >
              <ChevronLeft size={18} color="#4A5568" />
            </button>

            <span style={{ color: '#4A5568', fontSize: '0.9rem', fontWeight: 500, minWidth: 60, textAlign: 'center' }}>
              {currentIndex + 1} / {filteredCards.length}
            </span>

            <button
              onClick={() => { setFlipped(false); setCurrentIndex(prev => Math.min(filteredCards.length - 1, prev + 1)) }}
              disabled={currentIndex === filteredCards.length - 1}
              style={{
                background: 'none', border: '1px solid #E2E8F0', borderRadius: 8,
                padding: '8px 12px',
                cursor: currentIndex === filteredCards.length - 1 ? 'not-allowed' : 'pointer',
                opacity: currentIndex === filteredCards.length - 1 ? 0.4 : 1,
                display: 'flex', alignItems: 'center',
                transition: 'opacity 0.15s',
              }}
            >
              <ChevronRight size={18} color="#4A5568" />
            </button>

            <button
              onClick={handleShuffle}
              title="Shuffle cards"
              style={{
                background: 'none', border: '1px solid #E2E8F0', borderRadius: 8,
                padding: '8px 12px', cursor: 'pointer',
                display: 'flex', alignItems: 'center',
                transition: 'border-color 0.15s',
              }}
            >
              <Shuffle size={16} color="#4A5568" />
            </button>
          </div>

          {/* Back to generate */}
          <div style={{ textAlign: 'center', marginTop: '2rem' }}>
            <button
              onClick={() => { setFlashcards(null); setConfidence(new Map()) }}
              style={{
                background: 'none', border: 'none', color: '#94A3B8',
                fontSize: '0.8rem', cursor: 'pointer', textDecoration: 'underline',
              }}
            >
              Generate new set
            </button>
          </div>
        </>
      )}
    </div>
  )
}
