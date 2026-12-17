// Stage for lesson 4.4: a B-tree of fixed-size pages drawn in SVG (root on top, leaves
// at the bottom, sibling pointers between leaves), a "page file" map of the on-disk
// pages, and the write-ahead log. Big trees switch to a compact drawing.
import { useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useBTree, CAP, depthOf, countKeys } from '../sim/btree'
import { Terminal } from './LogStage'
import './Stage.css'
import './LsmStage.css'
import './BTreeStage.css'

const spring = { type: 'spring', stiffness: 170, damping: 24 }

function dims(compact) {
  return compact
    ? { CW: 7, PAD: 3, HD: 0, CH: 8, H: 14, LV: 64, GAP: 5 }
    : { CW: 36, PAD: 8, HD: 18, CH: 28, H: 56, LV: 132, GAP: 24 }
}

/* lay the tree out: leaves left→right, parents centred over their children */
function layout(pages, root) {
  const levels = []
  let row = [root]
  while (row.length) {
    levels.push(row)
    row = row.flatMap((id) => (pages[id].leaf ? [] : pages[id].kids))
  }
  const leaves = levels.at(-1)
  const orphans = Object.values(pages).filter((p) => p.orphan).map((p) => p.id)
  const compact = leaves.length > 9
  const D = dims(compact)
  const w = (p) => Math.max(CAP, p.keys.length) * D.CW + D.PAD * 2
  const pos = {}
  let x = 0
  const depth = levels.length
  for (const id of [...leaves, ...orphans]) {
    pos[id] = { x, w: w(pages[id]) }
    x += pos[id].w + D.GAP
  }
  const totalW = x - D.GAP
  // zoomed out: stretch the levels so the whole tree keeps a ~16:10 shape instead of a thin strip
  if (compact) D.LV = Math.max(D.LV, (totalW * 0.58) / Math.max(1, depth - 1))
  // full size: stretch levels apart (within limits) so a shallow tree fills the panel instead of a thin band
  else if (depth > 1) D.LV = Math.min(220, Math.max(D.LV, (Math.max(640, totalW + 40) * 0.55 - D.H - 70) / (depth - 1)))
  for (const id of [...leaves, ...orphans]) pos[id].y = (depth - 1) * D.LV
  for (let l = depth - 2; l >= 0; l--) {
    for (const id of levels[l]) {
      const kids = pages[id].kids
      const a = pos[kids[0]], b = pos[kids.at(-1)]
      const cx = (a.x + a.w / 2 + b.x + b.w / 2) / 2
      const pw = w(pages[id])
      pos[id] = { x: cx - pw / 2, y: l * D.LV, w: pw }
    }
  }
  const edges = []
  for (let l = 0; l < depth - 1; l++) {
    for (const id of levels[l]) {
      pages[id].kids.forEach((k, i) => {
        const p = pos[id], c = pos[k]
        const x1 = p.x + D.PAD + i * D.CW, y1 = p.y + D.H
        const x2 = c.x + c.w / 2, y2 = c.y
        const bend = D.LV * 0.4
        edges.push({ id: `${id}-${k}`, from: id, to: k, d: `M ${x1} ${y1} C ${x1} ${y1 + bend} ${x2} ${y2 - bend} ${x2} ${y2}` })
      })
    }
  }
  // fit the drawing to its content so a small tree is drawn large and centred
  const vbW = Math.max(compact ? 0 : 640, totalW + 40)
  const vbH = (depth - 1) * D.LV + D.H + 70
  const shift = (vbW - totalW) / 2
  return { pos, edges, leaves, orphans, depth, compact, D, halo: compact ? vbW / 90 : 0, vb: `${-shift} ${compact ? -vbW / 40 : -46} ${vbW} ${vbH + (compact ? vbW / 40 : 0)}` }
}

/* which page / cell / edge gets which highlight for the current op */
function useMarks(op, pages) {
  const page = {}, cell = {}, edge = {}, tag = {}
  if (!op) return { page, cell, edge, tag }
  const add = (o, k, c) => { o[k] = (o[k] ? o[k] + ' ' : '') + c }
  if (op.path) {
    op.path.forEach((id, i) => {
      add(page, id, i === op.path.length - 1 ? 'is-probe' : 'is-path')
      if (i < op.path.length - 1) add(edge, `${id}-${op.path[i + 1]}`, 'is-path')
    })
  }
  switch (op.type) {
    case 'probe': {
      const p = pages[op.page]
      if (p && !p.leaf) add(edge, `${op.page}-${p.kids[op.slot]}`, 'is-next')
      if (p && p.leaf && op.slot >= 0) add(cell, `${op.page}:${op.slot}`, 'is-found')
      break
    }
    case 'found': add(cell, `${op.page}:${op.slot}`, 'is-found'); tag[op.page] = { t: `found · ${op.path.length} page${op.path.length > 1 ? 's' : ''} read`, c: 'cyan' }; break
    case 'miss': add(page, op.page, 'is-miss'); tag[op.page] = { t: 'not in this leaf → not anywhere', c: 'rose' }; break
    case 'write': case 'inserted': add(page, op.page, 'is-write'); add(cell, `${op.page}:k${op.key}`, 'is-new'); break
    case 'overwrite': add(page, op.page, 'is-write is-rewrite'); add(cell, `${op.page}:${op.slot}`, 'is-new'); tag[op.page] = { t: 'whole page rewritten in place', c: 'amber' }; break
    case 'overfull': add(page, op.page, 'is-overfull'); tag[op.page] = { t: `Full: ${pages[op.page]?.keys.length} keys, room for ${CAP}`, c: 'rose' }; break
    case 'split':
      add(page, op.page, 'is-split'); add(page, op.right, 'is-born')
      tag[op.right] = {
        t: op.promote == null ? 'new page written…' : op.leaf ? `new page · a copy of ${op.promote} goes up` : `new page · ${op.promote} moves up`,
        c: 'amber',
      }
      break
    case 'promote': add(page, op.page, 'is-write'); add(cell, `${op.page}:k${op.key}`, 'is-new'); tag[op.page] = { t: `parent gains boundary ${op.key}`, c: 'amber' }; break
    case 'newroot': add(page, op.page, 'is-newroot'); tag[op.page] = { t: `new root: ${op.promote} moved up, tree grew a level`, c: 'amber' }; break
    case 'crashed': add(page, op.page, 'is-orphan'); add(page, op.left, 'is-miss'); tag[op.page] = { t: 'Orphan: no parent points here', c: 'rose' }; break
    case 'range': case 'rangeDone':
      if (op.page) add(page, op.page, 'is-range')
      if (op.prev) add(edge, `sib-${op.prev}`, 'is-next')
      op.hits.forEach((k) => {
        const p = Object.values(pages).find((pg) => pg.leaf && pg.keys.includes(k))
        if (p) add(cell, `${p.id}:k${k}`, 'is-range')
      })
      break
    default:
  }
  return { page, cell, edge, tag }
}

function Page({ p, at, D, compact, mark, cellMark, tag, origin, halo }) {
  const cls = `bt-page ${p.leaf ? 'is-leaf' : 'is-inner'} ${mark || ''}`
  return (
    <motion.g className={cls} initial={{ x: origin?.x ?? at.x, y: origin?.y ?? at.y, opacity: 0 }} animate={{ x: at.x, y: at.y, opacity: 1 }} transition={spring}>
      {compact && halo > 0 && /is-(probe|path|write|newroot|range)/.test(mark || '') && (
        <circle className="bt-halo" cx={at.w / 2} cy={D.H / 2} r={halo} />
      )}
      <rect className="bt-pg" width={at.w} height={D.H} rx={compact ? 2 : 9} />
      {!compact && (
        <text className="bt-pid" x={D.PAD} y={13}>
          #{p.id}<tspan className="bt-pkind">{p.leaf ? ' leaf' : ''}</tspan>
        </text>
      )}
      {p.keys.map((k, i) => {
        const cm = [cellMark[`${p.id}:${i}`], cellMark[`${p.id}:k${k}`]].filter(Boolean).join(' ')
        return compact ? (
          <rect key={k} className={`bt-cell ${cm}`} x={D.PAD + i * D.CW + 0.5} y={3} width={D.CW - 1.5} height={D.CH} rx={1} />
        ) : (
          <g key={k} transform={`translate(${D.PAD + i * D.CW},${D.HD + 2})`}>
            <rect className={`bt-cell ${cm} ${i >= CAP ? 'is-over' : ''}`} width={D.CW - 4} height={D.CH} rx={6} />
            <text className="bt-key" x={(D.CW - 4) / 2} y={19}>{k}</text>
          </g>
        )
      })}
      {!compact && !p.leaf && p.kids.map((_, i) => (
        <circle key={'pt' + i} className="bt-ptr" cx={D.PAD + i * D.CW - 2} cy={D.H - 4} r={2.6} />
      ))}
      <AnimatePresence>
        {tag && !compact && (
          <motion.g key={tag.t} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <text className={`bt-tag bt-tag-${tag.c}`} x={at.w / 2} y={-10}>{tag.t}</text>
          </motion.g>
        )}
      </AnimatePresence>
    </motion.g>
  )
}

function Tree() {
  const pages = useBTree((s) => s.pages)
  const root = useBTree((s) => s.root)
  const op = useBTree((s) => s.op)
  const L = useMemo(() => layout(pages, root), [pages, root])
  const m = useMarks(op, pages)
  // a new page slides out of the page it was split from (or, for a new root, rises out of the old one)
  const born = {}
  for (const id in L.pos) {
    const f = pages[id].from
    if (f != null && L.pos[f]) born[id] = L.pos[f]
  }
  const { D, compact } = L
  const crashed = op?.type === 'crashed'

  return (
    <div className={`panel bt-tree-panel ${crashed ? 'is-crashed' : ''}`}>
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span><span className="panel-t">B-tree</span>
        <span className="panel-sub">{CAP} keys per page · {L.depth} level{L.depth > 1 ? 's' : ''} · {countKeys(pages)} keys in {Object.keys(pages).length} pages</span>
        {op?.type === 'replay' && <span className="scanning">replaying WAL<b>…</b></span>}
        {compact && <span className="bt-zoom mono">zoomed out · {CAP} keys per page</span>}
      </div>
      <div className="bt-canvas">
        <motion.svg initial={false} animate={{ viewBox: L.vb }} transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }} viewBox={L.vb} preserveAspectRatio="xMidYMid meet" className={`bt-svg ${compact ? 'is-compact' : ''}`}>
          <defs>
            <marker id="bt-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="currentColor" /></marker>
          </defs>
          {L.edges.map((e) => (
            <motion.path key={e.id} className={`bt-edge ${m.edge[e.id] || ''}`} initial={{ d: e.d, opacity: 0 }} animate={{ d: e.d, opacity: 1 }} transition={spring} />
          ))}
          {!compact && L.leaves.slice(0, -1).map((id, i) => {
            const a = L.pos[id], b = L.pos[L.leaves[i + 1]]
            if (pages[id].next !== L.leaves[i + 1]) return null
            const y = a.y + D.H / 2
            return (
              <motion.line key={'sib' + id} className={`bt-sib ${m.edge['sib-' + id] || ''}`} initial={false}
                animate={{ x1: a.x + a.w + 2, x2: b.x - 3, y1: y, y2: y }} transition={spring} markerEnd="url(#bt-arrow)" />
            )
          })}
          {Object.keys(L.pos).map((id) => (
            <Page key={id} p={pages[id]} at={L.pos[id]} D={D} compact={compact} mark={m.page[id]} cellMark={m.cell} tag={m.tag[id]} origin={born[id]} halo={L.halo} />
          ))}
        </motion.svg>
        <AnimatePresence>
          {crashed && (
            <motion.div className="bt-crash" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
              <div className="bt-crash-t mono">Power lost mid-split</div>
              <div className="bt-crash-s">The tree on disk is now inconsistent.</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {!compact && L.depth > 1 && (
        <div className="bt-legend mono">
          <span><i className="bt-lg-edge" /> page reference</span>
          <span><i className="bt-lg-sib" /> sibling pointer</span>
          <span><i className="bt-lg-full" /> page holds {CAP} keys</span>
        </div>
      )}
    </div>
  )
}

/* the database file: pages at fixed slots, overwritten in place */
function PageFile() {
  const pages = useBTree((s) => s.pages)
  const op = useBTree((s) => s.op)
  const ids = Object.keys(pages).map(Number).sort((a, b) => a - b)
  const shown = ids.slice(0, 96)
  const hot = new Set()
  const read = new Set(op?.path || [])
  if (op?.page) hot.add(op.page)
  if (op?.right) hot.add(op.right)
  const writeOp = op && ['write', 'overwrite', 'split', 'promote', 'newroot', 'inserted', 'overfull'].includes(op.type)
  return (
    <div className="panel bt-file">
      <div className="panel-h"><span className="chip chip-amber">DISK</span><span className="panel-t mono">db.pages</span><span className="panel-sub">page n lives at byte n × 4 KiB</span></div>
      <div className={`bt-file-grid ${ids.length > 24 ? 'is-dense' : ''}`}>
        {shown.map((id) => {
          const p = pages[id]
          const c = hot.has(id) ? (writeOp ? 'is-w' : op?.type === 'crashed' && p.orphan ? 'is-orphan' : 'is-r') : read.has(id) ? 'is-r' : ''
          return (
            <motion.div key={id} layout className={`bt-slot mono ${c} ${p.orphan ? 'is-orphan' : ''}`} initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }}>
              {ids.length <= 24 && <><b>#{id}</b><span>{p.leaf ? 'leaf' : 'inner'}</span></>}
            </motion.div>
          )
        })}
        {ids.length > shown.length && <div className="bt-more mono">+{ids.length - shown.length} more pages</div>}
      </div>
    </div>
  )
}

function BtWal() {
  const wal = useBTree((s) => s.wal)
  const op = useBTree((s) => s.op)
  return (
    <div className={`panel bt-wal ${op?.type === 'replay' ? 'is-survivor' : ''}`}>
      <div className="panel-h"><span className="chip chip-amber">DISK</span><span className="panel-t">write-ahead log</span></div>
      <div className="bt-wal-body">
        {wal.length === 0 && <span className="wal-empty mono">every change is logged here before any page is touched</span>}
        <AnimatePresence initial={false}>
          {wal.map((e, i) => (
            <motion.span key={e.id} className={`wal-chip mono ${op?.type === 'replay' && i === wal.length - 1 ? 'is-replay' : ''}`}
              initial={{ opacity: 0, scale: 0.6, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }}>
              {e.txt}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}

// depth the same keys would need with real pages that branch ~500 ways
const realDepth = (n) => { let d = 1, cap = 500; while (cap < n) { cap *= 500; d++ } return d }

function BtMeters() {
  const pages = useBTree((s) => s.pages)
  const root = useBTree((s) => s.root)
  const lastRead = useBTree((s) => s.lastRead)
  const writes = useBTree((s) => s.writes)
  const lastWrite = useBTree((s) => s.lastWrite)
  const op = useBTree((s) => s.op)
  const depth = depthOf(pages, root)
  const n = countKeys(pages)
  const live = op?.type === 'probe' ? op.path.length : null
  const read = live ?? lastRead?.pages
  return (
    <div className="meters">
      <div className="meter">
        <div className="meter-l">tree depth</div>
        <div className="meter-n">{depth}<small> level{depth > 1 ? 's' : ''} · {n.toLocaleString()} keys</small></div>
        <div className="meter-s">with real 500-way pages: {realDepth(n)} level{realDepth(n) > 1 ? 's' : ''}</div>
      </div>
      <div className="meter">
        <div className="meter-l">pages read per lookup</div>
        <div className="meter-n">{read ?? '—'}<small> {read === 1 ? 'page' : 'pages'}</small></div>
        <div className="meter-s">{lastRead ? 'one per level' : 'try a lookup'}</div>
      </div>
      <div className={`meter ${lastWrite?.pages > 1 ? 'is-warn' : ''}`}>
        <div className="meter-l">pages written by last write</div>
        <div className="meter-n">{lastWrite ? lastWrite.pages : '—'}<small> {lastWrite?.pages === 1 ? 'page' : 'pages'}</small></div>
        <div className="meter-s">{writes.toLocaleString()} page writes in total</div>
      </div>
    </div>
  )
}

export default function BTreeStage({ show = {} }) {
  const term = useBTree((s) => s.term)
  return (
    <div className="stage">
      <div className="stage-top bt-top">
        <Tree />
        <div className="bt-side">
          <PageFile />
          {show.wal && <BtWal />}
        </div>
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <BtMeters />
      </div>
    </div>
  )
}
