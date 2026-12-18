// Stage for lesson 4.8: keyword search over an inverted index (mode 'text'), then a 2-D
// "embedding space" (modes 'space' | 'ivf' | 'hnsw') with flat, IVF and HNSW nearest-neighbour search.
import { useMemo, useSyncExternalStore } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  useVec, POINTS, GROUPS, CENTROIDS, CELL_OF, LAYERS, EDGES, voronoiCell, dist, DOCS, INVERTED, K,
} from '../sim/vectors'
import { Terminal } from './LogStage'
import './Stage.css'
import './VectorStage.css'

const SX = 1.55 // stretch x so the square space fills a wide panel
const X = (x) => x * SX
const spring = { type: 'spring', stiffness: 200, damping: 24 }
const CELLS = CENTROIDS.map((_, i) => voronoiCell(CENTROIDS, i))
const GROUP_CENTERS = Object.keys(GROUPS).map((g) => {
  const ps = POINTS.filter((p) => p.g === g)
  return { g, x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: Math.min(...ps.map((p) => p.y)) - 6 }
})

/* ── label placement: try right / left / above / below each dot and keep the first spot that
   overlaps no dot, no query marker and no label already placed. The query label goes first. ── */
const CHAR_W = 1.62 // ≈ advance of the 2.7-unit mono font
const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0
// phones draw the map ~2.5px per unit, so labels are drawn 1.5× larger there (see VectorStage.css)
const NARROW = '(max-width: 900px)'
const useNarrow = () => useSyncExternalStore(
  (cb) => { const m = window.matchMedia(NARROW); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
  () => window.matchMedia(NARROW).matches, () => false)

function placeLabels(q, f = 1) {
  const dots = POINTS.map((p) => ({ id: p.id, x0: X(p.x) - 2.4, x1: X(p.x) + 2.4, y0: p.y - 2.4, y1: p.y + 2.4 }))
  // the italic group names are fixed: reserve their space first so no dot label lands on them
  const placed = GROUP_CENTERS.map((c) => {
    const w = GROUPS[c.g].label.length * 1.55 * f
    return { x0: X(c.x) - w / 2 - 0.5, x1: X(c.x) + w / 2 + 0.5, y0: c.y - 3 * f, y1: c.y + 0.8 }
  })
  if (q) placed.push({ x0: X(q.x) - 3, x1: X(q.x) + 3, y0: q.y - 3, y1: q.y + 3 })
  // fewest collisions wins (0 = a free spot); ties go to the earlier, more natural candidate
  const hits = (r, self) => dots.filter((d) => d.id !== self && overlaps(r, d)).length + placed.filter((b) => overlaps(r, b)).length
  const best = (cands, mk, self) => cands.reduce((a, c) => { const n = hits(mk(c), self); return n < a.n ? { c, n } : a }, { c: cands[0], n: Infinity }).c
  const box = (x, y, w, h) => ({ x0: x - 0.3, x1: x + w + 0.3, y0: y - h, y1: y + 0.8 })
  const out = { pts: {} }
  if (q) {
    const w = (q.label.length + 2) * 1.85 * f, cx = X(q.x)
    const cands = [[cx - w / 2, q.y - 4.4], [cx - w / 2, q.y + 3.6 + 3 * f], [cx + 3.6, q.y + 1], [cx - 3.6 - w, q.y + 1],
      [cx - w / 2, q.y - 8], [cx - w / 2, q.y + 7 + 3 * f], [cx + 3.6, q.y - 3], [cx - 3.6 - w, q.y - 3], [cx + 3.6, q.y + 5], [cx - 3.6 - w, q.y + 5]]
      .filter(([x]) => x >= -4 && x + w <= X(100) + 6)
    const pick = best(cands, ([x, y]) => box(x, y, w, 3 * f))
    placed.push(box(pick[0], pick[1], w, 3 * f))
    out.q = { x: pick[0], y: pick[1] }
  }
  // dots nearest the query get first choice of spot
  const order = [...POINTS].sort((a, b) => (q ? dist(q, a) - dist(q, b) : a.id - b.id))
  order.forEach((p) => {
    const w = p.w.length * CHAR_W * f, px = X(p.x), h = 2.6 * f
    const cands = [[px + 2.4, p.y + h / 2.6], [px - 2.4 - w, p.y + h / 2.6], [px - w / 2, p.y - 2.8], [px - w / 2, p.y + 2.4 + h],
      [px + 2.4, p.y + 3.4 * f], [px - 2.4 - w, p.y + 3.4 * f], [px + 2.4, p.y - 1.4], [px - 2.4 - w, p.y - 1.4]]
    const pick = best(cands, ([x, y]) => box(x, y, w, h), p.id)
    placed.push(box(pick[0], pick[1], w, h))
    out.pts[p.id] = { x: pick[0], y: pick[1] }
  })
  return out
}

/* ───────────── keyword search ───────────── */
function TextView() {
  const op = useVec((s) => s.op)
  const kw = op && (op.type === 'kw' || op.type === 'kwDone') ? op : null
  const activeTerms = kw ? kw.terms.slice(0, kw.ti + 1) : []
  const result = op?.type === 'kwDone' ? op.result : null
  return (
    <div className="vec-top vec-text">
      <div className="panel vec-docs">
        <div className="panel-h"><span className="chip chip-amber">DISK</span><span className="panel-t">help-centre pages</span><span className="panel-sub">{DOCS.length} documents</span></div>
        <div className="vec-docs-body">
          {DOCS.map((d, i) => {
            const words = d.split(' ')
            const isHit = result?.includes(i)
            const inSome = kw && kw.lists.some((l) => l.includes(i))
            return (
              <div key={i} className={`vec-doc ${isHit ? 'is-hit' : inSome ? 'is-touched' : ''} ${result && result.length === 0 && i === 1 && kw.text.includes('account') ? 'is-wanted' : ''}`}>
                <span className="vec-doc-id mono">#{i}</span>
                <span className="vec-doc-t">
                  {words.map((w, j) => {
                    const t = w.toLowerCase().replace(/\W/g, '')
                    return <span key={j} className={activeTerms.includes(t) ? 'vec-w-hit' : ''}>{w} </span>
                  })}
                </span>
                {result && result.length === 0 && i === 1 && kw.text.includes('account') && <span className="vec-doc-tag mono">What they meant</span>}
              </div>
            )
          })}
        </div>
      </div>
      <div className="panel vec-inv">
        <div className="panel-h"><span className="panel-t">inverted index</span><span className="panel-sub">word → sorted list of pages</span></div>
        <div className="vec-inv-body">
          {INVERTED.map(([t, list]) => {
            const ti = kw ? kw.terms.indexOf(t) : -1
            const on = ti >= 0 && ti <= kw.ti
            const cur = on && op.type === 'kw' && ti === kw.ti
            return (
              <div key={t} className={`vec-post ${on ? 'is-on' : ''} ${cur ? 'is-cur' : ''}`}>
                <span className="vec-post-t mono">{t}</span>
                <span className="vec-post-l">{list.map((d) => <b key={d} className="mono">{d}</b>)}</span>
              </div>
            )
          })}
          {kw && kw.terms.filter((t) => !INVERTED.some(([x]) => x === t)).map((t) => (
            <div key={'x' + t} className="vec-post is-none"><span className="vec-post-t mono">{t}</span><span className="vec-post-l mono">not in any page</span></div>
          ))}
        </div>
        <AnimatePresence>
          {result && (
            <motion.div className={`vec-and mono ${result.length ? 'is-ok' : 'is-miss'}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {kw.lists.map((l, i) => <span key={i}>[{l.join(', ')}]</span>).reduce((a, b, i) => [...a, <em key={'a' + i}>AND</em>, b], []).slice(1)}
              <strong>= [{result.join(', ')}]</strong>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

/* ───────────── the embedding map ───────────── */
function SpaceMap({ mode }) {
  const s = useVec()
  const { q, op, built, cents } = s
  const showCells = mode === 'ivf' && built
  const layer = mode === 'hnsw' ? (op?.type === 'hnsw' ? op.trace[op.step].layer : op?.type === 'result' && op.method === 'hnsw' ? 0 : 2) : null

  // per-point state
  const probes = op?.probes || (op?.type === 'result' && op.method === 'ivf' ? op.probes : null)
  const bestIds = op?.best || (op?.type === 'result' ? op.ids : [])
  const missed = op?.type === 'result' ? op.missed : []
  const hnswTrail = op?.type === 'hnsw' ? op.trace.slice(0, op.step + 1) : op?.type === 'result' && op.trace ? op.trace : null
  const hnswCur = hnswTrail ? hnswTrail[hnswTrail.length - 1] : null
  const pState = (p) => {
    const c = []
    if (mode === 'hnsw' && layer != null && !LAYERS[layer].includes(p.id)) c.push('is-off')
    if (probes && mode === 'ivf' && !probes.includes(CELL_OF[p.id])) c.push('is-off')
    if (op?.type === 'stripe') c.push(op.cands.includes(p.id) ? 'is-cand' : 'is-off')
    if (op?.type === 'flat' && p.id <= op.i) c.push('is-checked')
    if (op?.type === 'ivfScan' && p.id === op.i) c.push('is-cur')
    if (op?.type === 'flat' && p.id === op.i) c.push('is-cur')
    if (bestIds.includes(p.id) && op?.type !== 'stripe') c.push('is-best')
    if (missed.includes(p.id)) c.push('is-missed')
    return c.join(' ')
  }

  const curLine = op?.type === 'flat' ? POINTS[op.i] : op?.type === 'ivfScan' ? POINTS[op.i] : null
  const centLine = op?.type === 'ivfCent' ? CENTROIDS[op.c] : null
  const narrow = useNarrow()
  const labels = useMemo(() => placeLabels(q, narrow ? 1.5 : 1.1), [q, narrow])
  const showLines = q && op?.type !== 'stripe' && op?.type !== 'place' && !(mode === 'hnsw' && op?.type === 'hnsw')

  return (
    <svg className="vec-map" viewBox={`-6 -6 ${X(100) + 12} 112`} preserveAspectRatio="xMidYMid meet">
      <text className="vec-axis" x={X(100)} y={104.5} textAnchor="end">dim 1 →</text>
      <text className="vec-axis" x={-1} y={-2} textAnchor="start">dim 2 ↑</text>
      {/* faint grid */}
      {Array.from({ length: 11 }, (_, i) => (
        <g key={i} className="vec-grid">
          <line x1={X(i * 10)} y1={0} x2={X(i * 10)} y2={100} />
          <line x1={0} y1={i * 10} x2={X(100)} y2={i * 10} />
        </g>
      ))}

      {/* IVF cells */}
      {showCells && CELLS.map((poly, i) => {
        const on = probes?.includes(i)
        return (
          <polygon key={i} className={`vec-cell ${on ? 'is-probe' : ''} ${op?.type === 'ivfCent' && op.c === i ? 'is-cmp' : ''}`}
            points={poly.map(([x, y]) => `${X(x)},${y}`).join(' ')} />
        )
      })}

      {/* group labels */}
      {GROUP_CENTERS.map((c) => (
        <text key={c.g} className="vec-glabel" x={X(c.x)} y={c.y}>{GROUPS[c.g].label[0].toUpperCase() + GROUPS[c.g].label.slice(1)}</text>
      ))}

      {/* 1-D index stripe */}
      <AnimatePresence>
        {op?.type === 'stripe' && (
          <motion.rect key="stripe" className="vec-stripe" x={X(op.x0)} y={-4} width={X(op.x1) - X(op.x0)} height={108}
            initial={{ opacity: 0, scaleY: 0 }} animate={{ opacity: 1, scaleY: 1 }} exit={{ opacity: 0 }} style={{ transformOrigin: 'center' }} />
        )}
      </AnimatePresence>

      {/* HNSW edges for the current layer */}
      {mode === 'hnsw' && layer != null && EDGES[layer].map(([a, b], i) => (
        <line key={layer + '-' + i} className={`vec-edge vec-edge-l${layer}`} x1={X(POINTS[a].x)} y1={POINTS[a].y} x2={X(POINTS[b].x)} y2={POINTS[b].y} />
      ))}

      {/* distance lines */}
      {showLines && centLine && <line className="vec-dline is-cent" x1={X(q.x)} y1={q.y} x2={X(centLine.x)} y2={centLine.y} />}
      {showLines && curLine && <line className="vec-dline is-cur" x1={X(q.x)} y1={q.y} x2={X(curLine.x)} y2={curLine.y} />}
      {showLines && bestIds.map((id) => (
        <line key={'b' + id} className="vec-dline is-best" x1={X(q.x)} y1={q.y} x2={X(POINTS[id].x)} y2={POINTS[id].y} />
      ))}
      {showLines && missed.map((id) => (
        <line key={'m' + id} className="vec-dline is-missed" x1={X(q.x)} y1={q.y} x2={X(POINTS[id].x)} y2={POINTS[id].y} />
      ))}

      {/* HNSW hop trail */}
      {mode === 'hnsw' && hnswTrail && (
        <polyline className="vec-trail" points={hnswTrail.map((t) => `${X(POINTS[t.node].x)},${POINTS[t.node].y}`).join(' ')} />
      )}

      {/* points */}
      {POINTS.map((p) => (
        <g key={p.id} className={`vec-pt ${pState(p)}`}>
          <circle cx={X(p.x)} cy={p.y} r={1.25} />
          <text x={labels.pts[p.id].x} y={labels.pts[p.id].y}>{p.w}</text>
        </g>
      ))}

      {/* HNSW current node */}
      {mode === 'hnsw' && hnswCur && (
        <motion.circle className="vec-hop" r={3.4} initial={false}
          animate={{ cx: X(POINTS[hnswCur.node].x), cy: POINTS[hnswCur.node].y }} transition={spring} />
      )}

      {/* centroids */}
      {mode === 'ivf' && cents && cents.map((c, i) => (
        <motion.g key={i} className={`vec-cent ${probes?.includes(i) ? 'is-probe' : ''}`} initial={false}
          animate={{ x: X(c.x), y: c.y }} transition={{ type: 'spring', stiffness: 90, damping: 16 }}>
          <rect x={-1.7} y={-1.7} width={3.4} height={3.4} transform="rotate(45)" />
        </motion.g>
      ))}

      {/* the query */}
      <AnimatePresence>
        {q && (
          <motion.g key={q.label} className="vec-q" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.6 }}>
            <motion.circle className="vec-q-drop" cx={X(q.x)} cy={q.y} initial={{ r: 22, opacity: 0.9 }} animate={{ r: 2.6, opacity: 0 }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} />
            <circle className="vec-q-ring" cx={X(q.x)} cy={q.y} r={2.6} />
            <circle className="vec-q-dot" cx={X(q.x)} cy={q.y} r={1.2} />
            <text className="vec-q-t" x={labels.q.x} y={labels.q.y}>“{q.label}”</text>
          </motion.g>
        )}
      </AnimatePresence>
    </svg>
  )
}

const SEARCHING = ['stripe', 'flat', 'ivfCent', 'ivfPick', 'ivfScan', 'hnsw', 'kmeans']
const trueTop = (q) => [...POINTS].sort((a, b) => dist(q, a) - dist(q, b)).slice(0, K).map((p) => p.id)

function SidePanel({ mode }) {
  const { q, op, last, built } = useVec()
  const truth = q ? trueTop(q) : []
  const layerNow = op?.type === 'hnsw' ? op.trace[op.step].layer : null
  return (
    <div className="panel vec-side">
      <div className="panel-h"><span className="panel-t">Nearest {K}</span></div>
      <div className="vec-side-body">
        {mode === 'hnsw' && (
          <div className="vec-ladder">
            {[2, 1, 0].map((l) => (
              <div key={l} className={`vec-rung ${layerNow === l ? 'is-on' : ''} ${layerNow != null && l > layerNow ? 'is-past' : ''}`}>
                <span className="mono">L{l}</span>
                <i style={{ width: `${(LAYERS[l].length / LAYERS[0].length) * 100}%` }} />
                <em className="mono">{LAYERS[l].length} nodes</em>
              </div>
            ))}
            <div className="vec-ladder-n mono">Start at the top; drop a layer when no neighbour is closer</div>
          </div>
        )}
        {mode === 'ivf' && (
          <div className="vec-ivfinfo mono">
            {built ? <>6 cells · each vector filed under its nearest <span className="vec-diamond">◆</span> centroid (a group’s centre point)</> : 'Index not built yet'}
          </div>
        )}
        {!q && <div className="vec-empty mono">No query yet</div>}
        {q && !last && <div className="vec-empty mono">Query: “{q.label}”<br />{SEARCHING.includes(op?.type) && op.type !== 'stripe' && op.type !== 'kmeans' ? 'Searching…' : 'Pick a search'}</div>}
        {q && last && (
          <>
            <div className="vec-method mono">{last.method === 'flat' ? 'Flat · exact' : last.method === 'ivf' ? `IVF · probes = ${last.nprobe}` : 'HNSW · approximate'}</div>
            <div className="vec-res-h mono"><span>returned</span><span>distance</span></div>
            <ol className="vec-res">
              {last.ids.map((id, i) => {
                const ok = truth.includes(id)
                return (
                  <motion.li key={id} className={ok ? 'is-true' : 'is-wrong'} title={ok ? 'One of the true 3 nearest' : 'Not one of the true 3 nearest'}
                    initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.08 }}>
                    <span>{POINTS[id].w}</span>
                    {ok ? <i className="vec-ok">✓</i> : <i className="vec-no">✕</i>}
                    <em className="mono">{(dist(q, POINTS[id]) / 100).toFixed(2)}</em>
                  </motion.li>
                )
              })}
            </ol>
            <div className="vec-res-n mono">✓ = one of the true {K} nearest</div>
            {last.missed.length > 0 && (
              <div className="vec-missed mono">Missed: {last.missed.map((id) => POINTS[id].w).join(', ')}<br /><span>closer, but in a cell we didn’t probe</span></div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/* ───────────── meters ───────────── */
const Mt = ({ l, n, small, s, cls = '' }) => (
  <div className={`meter ${cls}`}><div className="meter-l">{l}</div><div className="meter-n">{n}{small && <small> {small}</small>}</div><div className="meter-s">{s}</div></div>
)

function Meters({ mode }) {
  const st = useVec()
  const { op, last } = st
  if (mode === 'text') {
    const r = op?.type === 'kwDone' ? op.result : null
    return (
      <div className="meters">
        <Mt l="pages" n={DOCS.length} s="real engines: billions" />
        <Mt l="terms indexed" n={INVERTED.length} s="each with a posting list" />
        <Mt l="last search" n={r ? r.length : '—'} small={r ? 'results' : ''} s={r ? (r.length ? 'pages containing every word' : 'the right page uses other words') : 'try a search'} cls={r ? (r.length ? 'is-fast' : 'is-cost') : ''} />
      </div>
    )
  }
  const live = op?.type === 'flat' ? op.i + 1 : op?.type === 'hnsw' ? op.trace[op.step].cmps : null
  const cmps = live ?? last?.cmps
  const full = POINTS.length
  return (
    <div className="meters">
      {mode === 'hnsw'
        ? <Mt l="checks at 1 billion vectors" n="≈ 3,000" small="HNSW" s="IVF ≈ 400,000 · flat 1,000,000,000" cls="is-fast" />
        : <Mt l="dimensions" n="2" small="drawn" s="real embeddings: 768 – 3,072" />}
      <Mt l="distance checks" n={cmps ?? '—'} small={cmps ? `of ${full}` : ''}
        s={last ? (last.method === 'flat' ? 'flat: every single vector' : (last.method === 'ivf' ? 'at 1B vectors: ≈ 400,000' : 'at 1B vectors: ≈ 3,000')) : 'per search'}
        cls={cmps == null ? '' : cmps >= full ? 'is-cost' : 'is-fast'} />
      <Mt l="recall" n={last ? `${Math.round(last.recall * 100)}%` : '—'} s={last ? (last.recall < 1 ? `${last.missed.length} true neighbour${last.missed.length > 1 ? 's' : ''} missed` : 'found the true top 3') : 'share of the true top 3 found'}
        cls={last ? (last.recall < 1 ? 'is-cost' : 'is-fast') : ''} />
    </div>
  )
}

export default function VectorStage({ show = {} }) {
  const term = useVec((s) => s.term)
  const mode = show.mode || 'space'
  return (
    <div className={`stage vec-stage vec-m-${mode}`}>
      {mode === 'text' ? <TextView /> : (
        <div className="vec-top vec-space">
          <div className="panel vec-map-panel">
            <div className="panel-h">
              <span className="panel-t">{mode === 'hnsw' ? 'HNSW: layered proximity graphs' : mode === 'ivf' ? 'IVF: the space cut into cells' : 'embedding space'}</span>
              <span className="panel-sub">near = similar meaning · 2 of ~1,000 dimensions</span>
            </div>
            <div className="vec-map-wrap"><SpaceMap mode={mode} /></div>
          </div>
          <SidePanel mode={mode} />
        </div>
      )}
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters mode={mode} />
      </div>
    </div>
  )
}
