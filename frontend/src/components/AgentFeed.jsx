import { useEffect, useRef } from 'react'

function SpinnerChar() {
  const chars = ['|', '/', '\u2014', '\\']
  const ref = useRef(null)
  const frame = useRef(0)

  useEffect(() => {
    const id = setInterval(() => {
      frame.current = (frame.current + 1) % chars.length
      if (ref.current) ref.current.textContent = chars[frame.current]
    }, 120)
    return () => clearInterval(id)
  }, [])

  return (
    <span
      ref={ref}
      aria-hidden="true"
      style={{
        display: 'inline-block',
        width: '1ch',
        color: 'var(--accent)',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      |
    </span>
  )
}

export default function AgentFeed({ events }) {
  const bottomRef = useRef(null)

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [events.length])

  const allDone = events.length > 0 && events.every(e => e.done)

  return (
    <div
      style={{
        background: 'var(--feed-bg)',
        border: '1px solid var(--feed-border)',
        borderRadius: '12px',
        overflow: 'hidden',
        marginBottom: '2rem',
      }}
    >
      {/* Feed header */}
      <div
        style={{
          padding: '0.6rem 1.1rem',
          borderBottom: '1px solid var(--feed-border)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
        }}
      >
        <span
          style={{
            fontSize: '0.65rem',
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: 'var(--muted)',
            fontWeight: 600,
            fontFamily: 'inherit',
          }}
        >
          Agent Log
        </span>

        {/* Pulsing dot */}
        {events.length > 0 && (
          <span
            className={allDone ? undefined : 'animate-pulse-dot'}
            style={{
              display: 'inline-block',
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: 'var(--green)',
              flexShrink: 0,
            }}
          />
        )}

        {events.length > 0 && (
          <span
            style={{
              fontSize: '0.65rem',
              color: 'var(--muted)',
              fontFamily: 'monospace',
            }}
          >
            {events.length} event{events.length !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {/* Feed body */}
      <div
        className="feed-scroll"
        style={{
          maxHeight: '320px',
          overflowY: 'auto',
          padding: '0.75rem 1.1rem',
          fontFamily: 'ui-monospace, "Cascadia Code", "Fira Code", monospace',
          fontSize: '0.78rem',
          lineHeight: 1.65,
          color: 'var(--feed-text)',
        }}
      >
        {events.length === 0 ? (
          <span
            style={{
              color: 'var(--muted)',
              fontStyle: 'italic',
            }}
          >
            Waiting for topics...
          </span>
        ) : (
          events.map((event, i) => (
            <div
              key={`${event.topic}-${event.step}-${i}`}
              className="animate-from-left"
              style={{
                '--i': i,
                display: 'flex',
                gap: '0.6rem',
                alignItems: 'flex-start',
                marginBottom: '0.2rem',
              }}
            >
              {/* Status icon */}
              <span
                style={{
                  flexShrink: 0,
                  minWidth: '1ch',
                }}
              >
                {event.done ? (
                  <span className="animate-scale-in" style={{ color: 'var(--green)' }}>
                    &#x2713;
                  </span>
                ) : (
                  <SpinnerChar />
                )}
              </span>

              {/* Topic name */}
              <span
                style={{
                  color: 'var(--heading)',
                  flexShrink: 0,
                  maxWidth: '160px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={event.topic}
              >
                {event.topic}
              </span>

              {/* Separator */}
              <span style={{ color: 'var(--muted)', flexShrink: 0 }}>
                &#x2014;
              </span>

              {/* Message */}
              <span
                style={{
                  color: event.done ? 'var(--muted)' : 'var(--feed-text)',
                  wordBreak: 'break-word',
                }}
              >
                {event.message}
              </span>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
