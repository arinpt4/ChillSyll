import { useState, useRef, useEffect, useMemo } from 'react'
import ReactMarkdown from 'react-markdown'
import { MessageCircle, Send, X, ChevronDown } from 'lucide-react'

function TypingIndicator() {
  return (
    <div style={{ display: 'flex', gap: '4px', padding: '4px 0' }}>
      {[0, 1, 2].map(i => (
        <span key={i} style={{
          display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%',
          background: 'var(--accent)',
          animation: `typingDot 1.2s ease-in-out infinite`, animationDelay: `${i * 0.15}s`,
        }} />
      ))}
    </div>
  )
}

export default function ChatPanel({ studyGuide }) {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [isStreaming, setIsStreaming] = useState(false)
  const [hasUnread, setHasUnread] = useState(false)
  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    if (isOpen) { setTimeout(() => inputRef.current?.focus(), 100); setHasUnread(false) }
  }, [isOpen])

  const suggestions = useMemo(() => {
    const topics = studyGuide?.topics || []
    const topicNames = topics.map(t => t.topic?.name || t.name || '')
    const hardestTopic = topics.reduce((a, b) =>
      (a.resources?.length || 0) >= (b.resources?.length || 0) ? a : b, topics[0])
    const hardestName = hardestTopic?.topic?.name || hardestTopic?.name || topicNames[0] || 'this topic'
    const randomName = topicNames[Math.floor(Math.random() * topicNames.length)] || 'a topic'
    return [
      `Explain ${hardestName} like I'm 5`,
      `Give me a practice problem for ${randomName}`,
      `What should I study first?`,
    ]
  }, [studyGuide])

  const sendMessage = async (text) => {
    if (!text.trim() || isStreaming) return
    const userMsg = { role: 'user', content: text.trim() }
    const newMessages = [...messages, userMsg]
    setMessages(newMessages); setInput(''); setIsStreaming(true)
    try {
      const res = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text.trim(), study_guide: studyGuide, conversation_history: newMessages.slice(-20) }),
      })
      if (!res.ok) throw new Error('Chat failed')
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = '', assistantContent = ''
      setMessages(prev => [...prev, { role: 'assistant', content: '' }])
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const parts = buffer.split('\n\n'); buffer = parts.pop()
        for (const part of parts) {
          const dataLine = part.split('\n').find(l => l.startsWith('data: '))
          if (!dataLine) continue
          try {
            const data = JSON.parse(dataLine.slice(6))
            if (data.token) {
              assistantContent += data.token
              setMessages(prev => { const u = [...prev]; u[u.length - 1] = { role: 'assistant', content: assistantContent }; return u })
            }
          } catch {}
        }
      }
      if (!isOpen) setHasUnread(true)
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Sorry, something went wrong. Try again?' }])
    } finally { setIsStreaming(false) }
  }

  const isDisabled = isStreaming || !input.trim()

  return (
    <>
      {/* Floating toggle */}
      <button
        onClick={() => setIsOpen(prev => !prev)}
        style={{
          position: 'fixed', bottom: '24px', right: '24px', zIndex: 1000,
          width: '56px', height: '56px', borderRadius: '50%',
          background: 'var(--accent)', color: '#FFFFFF', border: 'none', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 4px 20px rgba(74, 122, 181, 0.35), 0 2px 8px rgba(0,0,0,0.1)',
          transition: 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease',
        }}
        onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.08)' }}
        onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)' }}
      >
        {isOpen ? <ChevronDown size={24} /> : <MessageCircle size={24} />}
        {hasUnread && !isOpen && (
          <span style={{
            position: 'absolute', top: '2px', right: '2px',
            width: '12px', height: '12px', borderRadius: '50%',
            background: 'var(--green)', border: '2px solid var(--bg)',
          }} />
        )}
      </button>

      {/* Chat window */}
      {isOpen && (
        <div style={{
          position: 'fixed', bottom: '92px', right: '24px', zIndex: 999,
          width: '400px', maxWidth: 'calc(100vw - 48px)', maxHeight: 'calc(100dvh - 120px)',
          borderRadius: '16px', border: '1px solid var(--border)',
          background: 'var(--surface)',
          boxShadow: '0 12px 48px rgba(0, 0, 0, 0.12), 0 0 0 1px rgba(0,0,0,0.04)',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
          animation: 'chatPopIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        }}>
          {/* Header */}
          <div style={{
            padding: '0.85rem 1rem', borderBottom: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            background: 'var(--surface)', flexShrink: 0,
          }}>
            <MessageCircle size={18} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span className="font-display" style={{
              fontSize: '0.95rem', fontWeight: 700, color: 'var(--heading)', flex: 1,
            }}>
              Study Assistant
            </span>
            <button onClick={() => setIsOpen(false)} style={{
              background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer',
              padding: '4px', display: 'flex', borderRadius: '6px', transition: 'color 0.15s, background 0.15s',
            }}
              onMouseEnter={e => { e.currentTarget.style.color = 'var(--heading)'; e.currentTarget.style.background = 'var(--elevated)' }}
              onMouseLeave={e => { e.currentTarget.style.color = 'var(--muted)'; e.currentTarget.style.background = 'none' }}
            >
              <X size={16} />
            </button>
          </div>

          {/* Messages */}
          <div className="feed-scroll" style={{
            flex: 1, padding: '0.75rem 1rem', overflowY: 'auto',
            display: 'flex', flexDirection: 'column', gap: '0.6rem', minHeight: 0,
          }}>
            {messages.length === 0 && (
              <div style={{ padding: '1.5rem 0', textAlign: 'center' }}>
                <MessageCircle size={32} style={{ color: 'var(--border)', margin: '0 auto 0.75rem' }} />
                <p style={{ color: 'var(--muted)', fontSize: '0.85rem', margin: 0 }}>
                  Ask anything about your study guide
                </p>
              </div>
            )}
            {messages.map((msg, i) => {
              const isUser = msg.role === 'user'
              const isTypingPlaceholder = isStreaming && i === messages.length - 1 && msg.role === 'assistant' && !msg.content
              return (
                <div key={i} className={isUser ? 'animate-from-right' : 'animate-from-left'} style={{
                  alignSelf: isUser ? 'flex-end' : 'flex-start',
                  maxWidth: '85%',
                  padding: '0.55rem 0.85rem',
                  borderRadius: isUser ? '12px 12px 2px 12px' : '12px 12px 12px 2px',
                  background: isUser ? 'var(--accent)' : 'var(--elevated)',
                  color: isUser ? '#FFFFFF' : 'var(--heading)',
                  border: isUser ? 'none' : '1px solid var(--border)',
                  fontSize: '0.835rem', lineHeight: 1.6,
                }}>
                  {isTypingPlaceholder ? <TypingIndicator /> : msg.role === 'assistant' ? (
                    <ReactMarkdown components={{
                      code({ inline, children, ...props }) {
                        if (inline) return <code style={{ background: '#1E293B', color: '#E2E8F0', padding: '0.1rem 0.3rem', borderRadius: '4px', fontSize: '0.8rem' }} {...props}>{children}</code>
                        return <pre style={{ background: '#1E293B', color: '#E2E8F0', padding: '0.6rem 0.8rem', borderRadius: '8px', overflow: 'auto', fontSize: '0.8rem', margin: '0.4rem 0' }}><code {...props}>{children}</code></pre>
                      },
                      p({ children }) { return <p style={{ margin: '0.25rem 0' }}>{children}</p> },
                    }}>{msg.content}</ReactMarkdown>
                  ) : msg.content}
                </div>
              )
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggested prompts */}
          {messages.length === 0 && (
            <div style={{ padding: '0 1rem 0.5rem', display: 'flex', gap: '0.4rem', flexWrap: 'wrap', flexShrink: 0 }}>
              {suggestions.map((s, i) => (
                <button key={i} className="shimmer-pill" onClick={() => sendMessage(s)} style={{
                  color: 'var(--accent)',
                  border: '1px solid var(--border)', borderRadius: '20px',
                  padding: '0.3rem 0.7rem', fontSize: '0.72rem', fontFamily: 'inherit',
                  cursor: 'pointer', transition: 'all 0.15s',
                }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'var(--accent)'; e.currentTarget.style.color = '#FFFFFF'; e.currentTarget.style.animation = 'none'; e.currentTarget.style.borderColor = 'var(--accent)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = ''; e.currentTarget.style.color = 'var(--accent)'; e.currentTarget.style.animation = ''; e.currentTarget.style.borderColor = 'var(--border)' }}
                >{s}</button>
              ))}
            </div>
          )}

          {/* Input */}
          <div style={{
            padding: '0.6rem 1rem', borderTop: '1px solid var(--border)',
            display: 'flex', gap: '0.5rem', flexShrink: 0, background: 'var(--surface)',
          }}>
            <input ref={inputRef} type="text" value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(input) } }}
              placeholder="Ask a question..."
              disabled={isStreaming}
              style={{
                flex: 1, padding: '0.5rem 0.75rem',
                background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '8px',
                color: 'var(--heading)', fontSize: '0.835rem', fontFamily: 'inherit', outline: 'none',
                transition: 'border-color 0.15s',
              }}
              onFocus={e => e.target.style.borderColor = 'var(--accent)'}
              onBlur={e => e.target.style.borderColor = 'var(--border)'}
            />
            <button onClick={() => sendMessage(input)} disabled={isDisabled} style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              padding: '0.5rem 0.7rem',
              background: isDisabled ? 'var(--elevated)' : 'var(--accent)',
              color: isDisabled ? 'var(--muted)' : '#FFFFFF',
              border: 'none', borderRadius: '8px',
              cursor: isDisabled ? 'not-allowed' : 'pointer', transition: 'all 0.18s',
            }}>
              <Send size={15} />
            </button>
          </div>
        </div>
      )}
    </>
  )
}
