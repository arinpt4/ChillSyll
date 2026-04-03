import { useMemo } from 'react'

function useSnowflakes(count = 80) {
  return useMemo(() =>
    Array.from({ length: count }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 8,
      duration: 6 + Math.random() * 8,
      size: 2 + Math.random() * 4,
      opacity: 0.3 + Math.random() * 0.6,
      drift: -20 + Math.random() * 40,
    }))
  , [count])
}

function useClouds(count = 5) {
  return useMemo(() =>
    Array.from({ length: count }, (_, i) => ({
      id: i,
      top: 3 + Math.random() * 15,
      left: -10 + Math.random() * 100,
      width: 200 + Math.random() * 280,
      opacity: 0.12 + Math.random() * 0.2,
      duration: 45 + Math.random() * 50,
      delay: Math.random() * 25,
    }))
  , [count])
}

// ── Hill system ──
// Each hill layer is defined as dense sample points [x, y].
// We interpolate Y for any X, and build a smooth SVG path from the points.
// Trees sample the SAME data so they sit exactly on the curve.

function sampleHill(fn, xMin, xMax, step) {
  const pts = []
  for (let x = xMin; x <= xMax; x += step) pts.push([x, fn(x)])
  return pts
}

function interpY(pts, px) {
  if (px <= pts[0][0]) return pts[0][1]
  if (px >= pts[pts.length - 1][0]) return pts[pts.length - 1][1]
  for (let i = 0; i < pts.length - 1; i++) {
    if (px >= pts[i][0] && px <= pts[i + 1][0]) {
      const t = (px - pts[i][0]) / (pts[i + 1][0] - pts[i][0])
      return pts[i][1] + t * (pts[i + 1][1] - pts[i][1])
    }
  }
  return pts[0][1]
}

// Build a smooth SVG path from points using Catmull-Rom → cubic bezier
function smoothPath(pts, closeY) {
  if (pts.length < 2) return ''
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(i + 2, pts.length - 1)]
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6
    d += ` C${cp1x},${cp1y} ${cp2x},${cp2y} ${p2[0]},${p2[1]}`
  }
  d += ` L${pts[pts.length - 1][0]},${closeY} L${pts[0][0]},${closeY} Z`
  return d
}

// ── Hill curve functions ──
// Back hills: very gentle, peaks ~320-350
const backHill1Fn = (x) => 420 - 70 * Math.cos((x + 200) * 0.0022) - 30 * Math.sin((x - 100) * 0.004)
const backHill2Fn = (x) => 430 - 50 * Math.cos((x + 400) * 0.0018) - 40 * Math.sin((x + 50) * 0.003)

// Mid hills: more variation, peaks ~420-480
const midHill1Fn = (x) => 520 - 60 * Math.cos((x + 100) * 0.003) - 35 * Math.sin((x - 200) * 0.005) - 20 * Math.cos((x + 500) * 0.002)
const midHill2Fn = (x) => 530 - 50 * Math.cos((x + 300) * 0.0025) - 30 * Math.sin((x - 400) * 0.004)

// Front hills: largest, peaks ~550-640
const frontHill1Fn = (x) => 650 - 60 * Math.cos((x + 50) * 0.0028) - 45 * Math.sin((x - 300) * 0.004) - 25 * Math.cos((x + 600) * 0.002)
const frontHill2Fn = (x) => 660 - 50 * Math.cos((x + 250) * 0.003) - 35 * Math.sin((x - 100) * 0.0035)

// Snow ground
const groundFn = (x) => 760 + Math.sin(x * 0.004) * 12 + Math.sin(x * 0.011) * 8 + Math.cos(x * 0.007) * 6

// Pre-sample all curves
const XMin = -100, XMax = 1700, Step = 15
const backPts1 = sampleHill(backHill1Fn, XMin, XMax, Step)
const backPts2 = sampleHill(backHill2Fn, XMin, XMax, Step)
const midPts1 = sampleHill(midHill1Fn, XMin, XMax, Step)
const midPts2 = sampleHill(midHill2Fn, XMin, XMax, Step)
const frontPts1 = sampleHill(frontHill1Fn, XMin, XMax, Step)
const frontPts2 = sampleHill(frontHill2Fn, XMin, XMax, Step)
const groundPts = sampleHill(groundFn, -80, 1700, 20)

// Build paths
const backPath1 = smoothPath(backPts1, 1000)
const backPath2 = smoothPath(backPts2, 1000)
const midPath1 = smoothPath(midPts1, 1000)
const midPath2 = smoothPath(midPts2, 1000)
const frontPath1 = smoothPath(frontPts1, 1000)
const frontPath2 = smoothPath(frontPts2, 1000)
const groundPath = smoothPath(groundPts, 1000)

// Tree cluster generator
function generateClusters(clusterDefs, minH, maxH, seed) {
  const trees = []
  let s = seed
  const rng = () => { s = (s * 16807 + 11) % 2147483647; return (s & 0x7fffffff) / 2147483647 }
  for (const { cx, count, spread } of clusterDefs) {
    for (let i = 0; i < count; i++) {
      const offset = (i - count / 2) * (spread / count) + (rng() - 0.5) * spread * 0.4
      trees.push({ x: cx + offset, h: minH + rng() * (maxH - minH) })
    }
  }
  return trees
}

// Tree component
function Tree({ x, baseY, h, fill, opacity = 1 }) {
  const w = h * 0.36
  // Foliage sits above baseY, trunk hangs below into the hill slightly
  const top = baseY - h
  return (
    <g opacity={opacity}>
      <polygon points={`${x},${top + h * 0.6} ${x - w},${baseY} ${x + w},${baseY}`} fill={fill} />
      <polygon points={`${x},${top + h * 0.33} ${x - w * 0.72},${baseY - h * 0.18} ${x + w * 0.72},${baseY - h * 0.18}`} fill={fill} />
      <polygon points={`${x},${top} ${x - w * 0.45},${baseY - h * 0.45} ${x + w * 0.45},${baseY - h * 0.45}`} fill={fill} />
      {h > 15 && <rect x={x - h * 0.04} y={baseY} width={h * 0.08} height={h * 0.15} fill={fill} opacity="0.7" />}
    </g>
  )
}

export default function SnowScene() {
  const snowflakes = useSnowflakes(80)
  const clouds = useClouds(5)

  const midTrees = useMemo(() => generateClusters([
    { cx: 50, count: 5, spread: 80 },
    { cx: 200, count: 7, spread: 100 },
    { cx: 380, count: 8, spread: 120 },
    { cx: 550, count: 5, spread: 70 },
    { cx: 720, count: 6, spread: 90 },
    { cx: 900, count: 8, spread: 110 },
    { cx: 1080, count: 5, spread: 75 },
    { cx: 1250, count: 9, spread: 130 },
    { cx: 1420, count: 6, spread: 85 },
    { cx: 1560, count: 5, spread: 70 },
  ], 10, 22, 42), [])

  const frontTreeData = useMemo(() => generateClusters([
    { cx: -20, count: 5, spread: 80 },
    { cx: 120, count: 8, spread: 120 },
    { cx: 280, count: 10, spread: 150 },
    { cx: 440, count: 6, spread: 90 },
    { cx: 580, count: 9, spread: 130 },
    { cx: 740, count: 11, spread: 160 },
    { cx: 920, count: 7, spread: 110 },
    { cx: 1080, count: 8, spread: 120 },
    { cx: 1220, count: 6, spread: 80 },
    { cx: 1370, count: 10, spread: 140 },
    { cx: 1520, count: 7, spread: 100 },
    { cx: 1640, count: 5, spread: 70 },
  ], 28, 55, 137), [])

  const groundTreeData = useMemo(() => {
    const result = []
    for (let i = 0; i < 75; i++) {
      const x = -30 + (i / 75) * 1720
      const h = 48 + Math.sin(i * 2.3) * 16 + Math.cos(i * 1.1) * 12
      result.push({ x, h })
    }
    return result
  }, [])

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      {/* Sky */}
      <div style={{
        position: 'absolute', inset: 0,
        background: `linear-gradient(180deg,
          #1a1f3a 0%, #252d4a 12%, #3a4a6e 28%, #5a7098 48%,
          #7a92b8 62%, #96aece 75%, #b4c8e0 86%, #d0dced 94%, #e2eaf2 100%
        )`,
      }} />

      {/* Haze */}
      <div style={{
        position: 'absolute', top: '10%', left: '10%', width: '80%', height: '40%',
        background: 'radial-gradient(ellipse at center, rgba(150,170,210,0.06) 0%, transparent 70%)',
        filter: 'blur(80px)',
      }} />

      {/* Clouds */}
      {clouds.map(c => (
        <div key={c.id} style={{
          position: 'absolute', top: `${c.top}%`, left: `${c.left}%`,
          width: `${c.width}px`, height: `${c.width * 0.3}px`,
          background: 'radial-gradient(ellipse at center, rgba(200,215,235,0.4) 0%, rgba(200,215,235,0.15) 40%, transparent 70%)',
          borderRadius: '50%', opacity: c.opacity, filter: 'blur(10px)',
          animation: `cloudDrift ${c.duration}s linear infinite`, animationDelay: `${c.delay}s`,
        }} />
      ))}

      {/* Scene SVG */}
      <svg
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      >
        {/* Back hills */}
        <path d={backPath1} fill="#3B4C6B" opacity="0.5" />
        <path d={backPath2} fill="#3F5070" opacity="0.45" />

        {/* Mid hills */}
        <path d={midPath1} fill="#5A6A8A" opacity="0.8" />
        <path d={midPath2} fill="#556585" opacity="0.7" />

        {/* Mid trees — placed on midHill1 curve */}
        {midTrees.map((t, i) => (
          <Tree key={`mt${i}`} x={t.x} baseY={interpY(midPts1, t.x)} h={t.h} fill="#2D3748" opacity={0.7} />
        ))}

        {/* Front hills */}
        <path d={frontPath1} fill="#7A8BA8" opacity="0.9" />
        <path d={frontPath2} fill="#7080A0" opacity="0.8" />

        {/* Front trees — placed on upper slopes of frontHill1, offset up from the curve */}
        {frontTreeData.map((t, i) => {
          const hillY = interpY(frontPts1, t.x)
          // Push trees up onto the slopes — offset by 30-50% of tree height above the curve
          const baseY = hillY - t.h * 0.35
          return <Tree key={`ft${i}`} x={t.x} baseY={baseY} h={t.h} fill={i % 2 === 0 ? '#1A202C' : '#212B3E'} />
        })}

        {/* Snow ground — drawn BEFORE ground trees so trees render on top */}
        <path d={groundPath} fill="#e2e8f0" />

        {/* Ground trees — placed above the snow ground line so they're fully visible */}
        {groundTreeData.map((t, i) => {
          const snowY = interpY(groundPts, t.x)
          // Place tree base above the snow line so trunk + foliage are fully visible
          const baseY = snowY - t.h * 0.1
          return (
            <Tree key={`gt${i}`} x={t.x} baseY={baseY} h={t.h} fill={i % 3 === 0 ? '#1A202C' : i % 3 === 1 ? '#1E2738' : '#151C2B'} />
          )
        })}
      </svg>

      {/* Snow particles */}
      {snowflakes.map(f => (
        <div key={f.id} style={{
          position: 'absolute', top: '-2%', left: `${f.left}%`,
          width: `${f.size}px`, height: `${f.size}px`,
          borderRadius: '50%', background: 'white', opacity: f.opacity,
          animation: `snowfall ${f.duration}s linear infinite`,
          animationDelay: `${f.delay}s`, '--drift': `${f.drift}px`,
          filter: f.size > 4 ? 'blur(1px)' : 'none',
        }} />
      ))}

      {/* Bottom fog */}
      <div style={{
        position: 'absolute', bottom: 0, left: 0, right: 0, height: '8%',
        background: 'linear-gradient(transparent, rgba(226,232,240,0.25))',
      }} />
    </div>
  )
}
