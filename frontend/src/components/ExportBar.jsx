import { useState } from 'react'
import { Copy, Check } from 'lucide-react'

function buildMarkdown(studyGuide) {
  const lines = []

  lines.push(`# ${studyGuide.course_title || 'Study Guide'} — Study Guide`)
  lines.push('')

  if (studyGuide.instructor) {
    lines.push(`**Instructor:** ${studyGuide.instructor}`)
    lines.push('')
  }

  const topics = studyGuide.topics || studyGuide.topic_guides || []

  for (const topicEntry of topics) {
    let week = ''
    let name = ''
    let resources = []
    let summary = ''
    let key_concepts = []
    let connections = ''

    if (topicEntry.topic) {
      week = topicEntry.topic.week || ''
      name = topicEntry.topic.name || ''
      resources = topicEntry.resources || []
      summary = topicEntry.summary || ''
      key_concepts = topicEntry.key_concepts || []
      connections = topicEntry.connections || ''
    } else {
      week = topicEntry.week || ''
      name = topicEntry.name || topicEntry.topic || ''
      resources = topicEntry.resources || []
      summary = topicEntry.summary || ''
      key_concepts = topicEntry.key_concepts || []
      connections = topicEntry.connections || ''
    }

    const weekStr = week ? ` (${week})` : ''
    lines.push(`## ${name}${weekStr}`)
    lines.push('')

    if (summary) {
      lines.push(summary)
      lines.push('')
    }

    if (key_concepts.length > 0) {
      lines.push('**Key Concepts:** ' + key_concepts.join(', '))
      lines.push('')
    }

    for (const r of resources) {
      const titlePart = r.url ? `[${r.title}](${r.url})` : r.title
      lines.push(`### ${titlePart}`)

      const meta = [
        r.type ? `Type: ${r.type}` : null,
        r.source ? `Source: ${r.source}` : null,
        r.est_minutes != null ? `~${Math.round(r.est_minutes)} min` : null,
      ]
        .filter(Boolean)
        .join(' | ')

      if (meta) lines.push(meta)
      if (r.why_useful) lines.push(`> ${r.why_useful}`)
      lines.push('')
    }

    if (connections) {
      lines.push(`**Connections:** ${connections}`)
      lines.push('')
    }
  }

  return lines.join('\n')
}

export default function ExportBar({ studyGuide }) {
  const [copied, setCopied] = useState(false)

  const markdown = buildMarkdown(studyGuide)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdown)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = markdown
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        width: '100%',
        zIndex: 50,
        background: 'var(--bg)',
        borderTop: '1px solid var(--border)',
      }}
    >
      <div
        style={{
          maxWidth: '900px',
          margin: '0 auto',
          padding: '0.75rem 2rem',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <button
          onClick={handleCopy}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 20px',
            background: copied ? 'var(--green)' : 'var(--accent)',
            color: 'var(--heading)',
            border: 'none',
            borderRadius: '10px',
            fontSize: '0.875rem',
            fontWeight: 500,
            fontFamily: 'inherit',
            cursor: 'pointer',
            transition: 'all 0.18s var(--ease-out-expo)',
          }}
          onMouseEnter={e => { if (!copied) e.currentTarget.style.opacity = '0.9' }}
          onMouseLeave={e => { e.currentTarget.style.opacity = '1' }}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? 'Copied!' : 'Copy as Markdown'}
        </button>
      </div>
    </div>
  )
}
