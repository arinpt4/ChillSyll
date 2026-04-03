import { useState, useEffect, useCallback, useMemo } from 'react'
import ReactFlow, {
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  MarkerType,
  Handle,
  Position
} from 'reactflow'
import 'reactflow/dist/style.css'
import dagre from 'dagre'
import { Loader2, RefreshCw } from 'lucide-react'

function TopicNode({ data }) {
  const isCompleted = data.isCompleted
  return (
    <div style={{
      background: '#FFFFFF',
      border: `2px solid ${isCompleted ? '#4CAF8A' : '#E2E8F0'}`,
      borderRadius: 12, padding: '14px 18px',
      boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
      minWidth: 180, maxWidth: 240,
      transition: 'border-color 0.2s, box-shadow 0.2s',
      cursor: 'pointer', position: 'relative',
    }}>
      <Handle type="target" position={Position.Top} style={{ background: '#94A3B8', width: 8, height: 8, border: '2px solid #FFFFFF' }} />
      <Handle type="source" position={Position.Bottom} style={{ background: '#4A7AB5', width: 8, height: 8, border: '2px solid #FFFFFF' }} />
      {isCompleted && (
        <div style={{ position: 'absolute', top: -6, right: -6, background: '#4CAF8A', borderRadius: '50%', width: 18, height: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #FFFFFF' }}>
          <svg width="10" height="10" viewBox="0 0 16 16" fill="none"><path d="M3 8l3.5 3.5L13 5" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </div>
      )}
      <div style={{ fontWeight: 600, fontSize: '0.85rem', color: '#1A202C', lineHeight: 1.3 }}>{data.label}</div>
      {data.week && <div style={{ fontSize: '0.7rem', color: '#94A3B8', marginTop: 4 }}>{data.week}</div>}
    </div>
  )
}

function mapEdge(edge, index) {
  const base = { id: `e-${index}`, source: edge.from, target: edge.to, type: 'smoothstep', animated: false }
  if (edge.relationship === 'builds on') {
    return { ...base, style: { stroke: '#4A7AB5', strokeWidth: 2 }, markerEnd: { type: MarkerType.ArrowClosed, color: '#4A7AB5' } }
  } else if (edge.relationship === 'required for') {
    return { ...base, style: { stroke: '#E05252', strokeWidth: 2 }, markerEnd: { type: MarkerType.ArrowClosed, color: '#E05252' } }
  }
  return { ...base, style: { stroke: '#94A3B8', strokeWidth: 1.5, strokeDasharray: '6 3' } }
}

function parseWeekNumber(weekStr) {
  if (!weekStr) return null
  const match = String(weekStr).match(/(\d+)/)
  return match ? parseInt(match[1], 10) : null
}

function isTopicCompleted(topicName, topicGuides, completed) {
  if (!completed || completed.size === 0) return false
  const guide = topicGuides.find(tg => (tg.topic?.name || tg.name) === topicName)
  if (!guide || !guide.resources?.length) return false
  return guide.resources.every(r => r.url && completed.has(r.url))
}

function Legend() {
  return (
    <div style={{
      position: 'absolute', top: 12, right: 12,
      background: 'rgba(255,255,255,0.95)', border: '1px solid #E2E8F0',
      borderRadius: 10, padding: 12, zIndex: 10, display: 'flex', flexDirection: 'column', gap: 6,
    }}>
      {[
        { color: '#4A7AB5', dashed: false, label: 'Builds on' },
        { color: '#E05252', dashed: false, label: 'Required for' },
        { color: '#94A3B8', dashed: true, label: 'Related to' },
      ].map(row => (
        <div key={row.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <svg width="32" height="12" viewBox="0 0 32 12">
            <line x1="0" y1="6" x2="24" y2="6" stroke={row.color} strokeWidth={row.dashed ? 1.5 : 2} strokeDasharray={row.dashed ? '6 3' : 'none'} />
            {!row.dashed && <polygon points="24,2 32,6 24,10" fill={row.color} />}
          </svg>
          <span style={{ fontSize: '0.72rem', color: '#4A5568', whiteSpace: 'nowrap' }}>{row.label}</span>
        </div>
      ))}
    </div>
  )
}

function InfoPanel({ nodeData, graphData, onClose }) {
  if (!nodeData) return null
  const apiEdges = graphData?.edges || []
  const prerequisites = apiEdges.filter(e => e.to === nodeData.id).map(e => e.from)
  const dependents = apiEdges.filter(e => e.from === nodeData.id).map(e => e.to)

  return (
    <div style={{
      position: 'absolute', top: 12, right: 12, marginTop: 140,
      background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 12,
      padding: 20, maxWidth: 280, zIndex: 20, boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
    }}>
      <button onClick={onClose} style={{ position: 'absolute', top: 10, right: 10, background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: '#94A3B8', fontSize: 16 }} aria-label="Close">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      </button>
      <h3 style={{ margin: '0 0 4px 0', fontSize: '0.95rem', fontWeight: 600, color: '#1A202C', paddingRight: 20 }}>{nodeData.label}</h3>
      {nodeData.week && <div style={{ fontSize: '0.72rem', color: '#94A3B8', marginBottom: 10 }}>{nodeData.week}</div>}
      {nodeData.summary && <p style={{ fontSize: '0.8rem', color: '#4A5568', lineHeight: 1.55, margin: '0 0 12px 0' }}>{nodeData.summary}</p>}
      {prerequisites.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94A3B8', fontWeight: 600, marginBottom: 4 }}>Prerequisites</div>
          <ul style={{ margin: 0, paddingLeft: 16, fontSize: '0.78rem', color: '#4A5568', lineHeight: 1.6 }}>{prerequisites.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </div>
      )}
      {dependents.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94A3B8', fontWeight: 600, marginBottom: 4 }}>Leads to</div>
          <ul style={{ margin: 0, paddingLeft: 16, fontSize: '0.78rem', color: '#4A5568', lineHeight: 1.6 }}>{dependents.map((d, i) => <li key={i}>{d}</li>)}</ul>
        </div>
      )}
    </div>
  )
}

// ── Main Component ──
// `graphData` and `setGraphData` are passed from App.jsx so data persists across tab switches
export default function FlowChartView({ studyGuide, topicGuides, completed, graphData, setGraphData }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [selectedNode, setSelectedNode] = useState(null)
  const [nodes, setNodes, onNodesChange] = useNodesState([])
  const [edges, setEdges, onEdgesChange] = useEdgesState([])
  const nodeTypes = useMemo(() => ({ topic: TopicNode }), [])

  const generate = useCallback(async () => {
    if (!studyGuide) return
    setLoading(true)
    setError(null)
    setSelectedNode(null)
    try {
      const res = await fetch('/api/flowchart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          course_title: studyGuide.course_title,
          topics: (topicGuides || []).map(tg => ({
            name: tg.topic?.name || tg.name,
            summary: tg.summary || '',
            week: tg.topic?.group || tg.topic?.week || tg.week || '',
          }))
        })
      })
      if (!res.ok) throw new Error(`Server returned ${res.status}`)
      const data = await res.json()
      setGraphData(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [studyGuide, topicGuides, setGraphData])

  // Auto-generate on first mount if no cached data
  useEffect(() => {
    if (!graphData && studyGuide && !loading) {
      generate()
    }
  }, []) // only on mount

  // Convert graphData → React Flow nodes/edges using dagre for hierarchical layout
  useEffect(() => {
    if (!graphData) return
    const apiNodes = graphData.nodes || []
    const apiEdges = graphData.edges || []
    const completedSet = completed || new Set()

    const nodeWidth = 200
    const nodeHeight = 60

    // Build dagre graph
    const g = new dagre.graphlib.Graph()
    g.setDefaultEdgeLabel(() => ({}))
    g.setGraph({ rankdir: 'TB', nodesep: 80, ranksep: 120, marginx: 40, marginy: 40 })

    // Add nodes
    apiNodes.forEach(node => {
      g.setNode(node.id, { width: nodeWidth, height: nodeHeight })
    })

    // Add edges
    apiEdges.forEach(edge => {
      g.setEdge(edge.from, edge.to)
    })

    // Run layout
    dagre.layout(g)

    // Build React Flow nodes with dagre positions
    const flowNodes = apiNodes.map(node => {
      const pos = g.node(node.id)
      return {
        id: node.id,
        type: 'topic',
        position: { x: pos.x - nodeWidth / 2, y: pos.y - nodeHeight / 2 },
        data: {
          id: node.id,
          label: node.label || node.name || node.id,
          week: node.week || '',
          summary: node.summary || node.description || '',
          isCompleted: isTopicCompleted(node.label || node.name || node.id, topicGuides || [], completedSet),
        },
      }
    })

    setNodes(flowNodes)
    setEdges(apiEdges.map((e, i) => mapEdge(e, i)))
  }, [graphData, completed, topicGuides, setNodes, setEdges])

  const handleNodeClick = useCallback((_event, node) => { setSelectedNode(node.data) }, [])
  const closePanel = useCallback(() => { setSelectedNode(null) }, [])

  // Loading
  if (loading) {
    return (
      <div style={{ width: '100%', height: 'calc(100vh - 120px)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <Loader2 size={28} color="#4A7AB5" style={{ animation: 'spin 1s linear infinite' }} />
        <span style={{ fontSize: '0.9rem', color: '#94A3B8', fontWeight: 500 }}>Generating topic flow chart...</span>
      </div>
    )
  }

  // Error
  if (error) {
    return (
      <div style={{ width: '100%', height: 'calc(100vh - 120px)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <span style={{ fontSize: '0.9rem', color: '#E05252', fontWeight: 500 }}>Failed to generate flow chart</span>
        <span style={{ fontSize: '0.78rem', color: '#94A3B8' }}>{error}</span>
        <button onClick={generate} style={{
          marginTop: 8, display: 'inline-flex', alignItems: 'center', gap: 6,
          background: '#4A7AB5', color: '#FFFFFF', border: 'none', borderRadius: 8,
          padding: '8px 16px', fontSize: '0.85rem', fontWeight: 500, cursor: 'pointer',
        }}>
          <RefreshCw size={14} /> Try Again
        </button>
      </div>
    )
  }

  // No data yet (shouldn't happen, but safety)
  if (!graphData) return null

  // Graph view
  return (
    <div style={{ width: '100%', height: 'calc(100vh - 120px)', position: 'relative' }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={handleNodeClick}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.15, maxZoom: 0.85 }}
        minZoom={0.2}
        maxZoom={2}
        style={{ background: '#F8FAFC' }}
      >
        <Controls style={{ bottom: 16, left: 16 }} />
        <Background color="#E2E8F0" gap={24} size={1} />
      </ReactFlow>

      {!selectedNode && <Legend />}
      <InfoPanel nodeData={selectedNode} graphData={graphData} onClose={closePanel} />

      {/* Regenerate button — bottom right */}
      <button
        onClick={generate}
        style={{
          position: 'absolute', bottom: 16, right: 16, zIndex: 10,
          display: 'inline-flex', alignItems: 'center', gap: 6,
          background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8,
          padding: '8px 14px', fontSize: '0.78rem', fontWeight: 500, color: '#4A5568',
          cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
          transition: 'all 0.15s',
        }}
        onMouseEnter={e => { e.currentTarget.style.borderColor = '#4A7AB5'; e.currentTarget.style.color = '#4A7AB5' }}
        onMouseLeave={e => { e.currentTarget.style.borderColor = '#E2E8F0'; e.currentTarget.style.color = '#4A5568' }}
      >
        <RefreshCw size={13} /> Regenerate
      </button>
    </div>
  )
}
