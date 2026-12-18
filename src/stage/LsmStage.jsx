// Stage for lesson 4.2: a sorted SSTable with a sparse index (mode 'sstable'),
// then the full LSM-tree: memtable + WAL + segments + compaction (mode 'lsm').
import { LayoutGroup, motion, AnimatePresence } from 'framer-motion'
import { useLSM, DEMO_BLOCK } from '../sim/lsm'
import { Terminal } from './LogStage'
import './Stage.css'
import './LsmStage.css'

const spring = { type: 'spring', stiffness: 260, damping: 30 }

/* one key/value row — shared layoutId makes it fly between panels */
function Row({ e, cls = '', title }) {
  return (
    <motion.div layoutId={'e' + e.uid} layout transition={spring} title={title} className={`kv ${e.tomb ? 'is-tomb' : ''} ${e.dead ? 'is-dead' : ''} ${cls}`}>
      <span className="kv-k">{e.key}</span>
      {e.tomb ? <span className="kv-tomb mono">tombstone</span> : <span className="kv-v">{e.value}</span>}
    </motion.div>
  )
}

/* ───────────── mode: sstable (sparse index demo) ───────────── */
function SSTableDemo() {
  const demo = useLSM((s) => s.demo)
  const op = useLSM((s) => s.op)
  const blocks = []
  for (let i = 0; i < demo.length; i += DEMO_BLOCK) blocks.push(demo.slice(i, i + DEMO_BLOCK))
  const sparse = op && (op.type === 'sparse' || op.type === 'sparseDone') ? op : null
  const range = op && (op.type === 'range' || op.type === 'rangeDone') ? op : null

  return (
    <div className="stage-top has-ram">
      <div className="ram-wrap">
        <div className="panel ram">
          <div className="panel-h"><span className="chip chip-violet">RAM</span><span className="panel-t">sparse index</span><span className="panel-sub">first key of each block</span></div>
          <div className="ram-body">
            {blocks.map((b, i) => {
              const hot = sparse && ((sparse.phase === 'index' && sparse.idx === i) || sparse.chosen === i)
              return (
                <div key={i} className={`ram-row ${hot ? 'is-hot' : ''} ${sparse?.chosen === i ? 'is-chosen' : ''}`}>
                  <span className="ram-k">{b[0].key}</span><span className="ram-arrow">→</span><span className="ram-v">block {i} · @{b[0].offset}</span>
                </div>
              )
            })}
            <div className="sparse-note mono">3 keys in memory<br /> instead of 12</div>
          </div>
        </div>
      </div>
      <div className="panel disk">
        <div className="panel-h">
          <span className="chip chip-amber">DISK</span><span className="panel-t mono">fruits.sst</span>
          <span className="panel-sub">{demo.length} records · sorted by key · each key once</span>
        </div>
        <div className="sst-blocks">
          {blocks.map((b, bi) => (
            <div key={bi} className={`sst-block ${sparse?.chosen === bi ? 'is-chosen' : ''} ${sparse && sparse.chosen != null && sparse.chosen !== bi ? 'is-skipped' : ''}`}>
              <div className="sst-bh mono">block {bi} <span>@{b[0].offset}</span></div>
              {b.map((e, j) => {
                const gi = bi * DEMO_BLOCK + j
                const c = []
                if (sparse?.pos === gi && sparse.phase === 'block') c.push('is-beam')
                if (op?.type === 'sparseDone' && op.found === gi) c.push('is-found')
                if (range?.hits.includes(gi)) c.push('is-range')
                return (
                  <div key={e.uid} className={`kv kv-static ${c.join(' ')}`}>
                    <span className="kv-k">{e.key}</span><span className="kv-v">{e.value}</span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        <div className="sst-axis mono"><span>a</span><span className="sst-axis-line" /><span>z</span><em>keys ascending →</em></div>
      </div>
    </div>
  )
}

/* ───────────── mode: lsm ───────────── */
function Memtable() {
  const mem = useLSM((s) => s.mem)
  const cap = useLSM((s) => s.cap)
  const op = useLSM((s) => s.op)
  const probing = (op?.type === 'probe' || op?.type === 'probeDone') && op.where === 'mem'
  const res = probing ? op.result : null
  const crashed = op?.type === 'crash'
  return (
    <div className={`panel ram memtable ${op?.type === 'flushing' ? 'is-flushing' : ''} ${probing ? 'is-probing' : ''} ${res === 'miss' ? 'is-miss' : ''}`}>
      <div className="panel-h">
        <span className="chip chip-violet">RAM</span><span className="panel-t">memtable</span>
        <span className="panel-sub">sorted · {mem.length}/{cap}</span>
        {res === 'miss' && <span className="miss-x mono">✕ not here</span>}
      </div>
      <div className="mt-body">
        {crashed && (
          <div className="ram-wiped"><div className="static" /><div className="ram-wiped-t">Memory lost</div><div className="ram-wiped-s">…but every write is also in the WAL</div></div>
        )}
        {!crashed && (
          <>
            {mem.map((e) => <Row key={e.uid} e={e} cls={(op?.type === 'probe' || op?.type === 'probeDone') && op.uid === e.uid ? (op.result === 'tomb' ? 'is-tombhit' : 'is-found') : op?.type === 'put' && op.uid === e.uid ? 'is-new' : ''} />)}
            {Array.from({ length: Math.max(0, cap - mem.length) }, (_, i) => <div key={'slot' + i} className="slot" />)}
          </>
        )}
      </div>
      <div className="mt-fill"><div style={{ width: `${(mem.length / cap) * 100}%` }} /></div>
      {op?.type === 'flushing' && <div className="flush-tag mono">full → flushing to disk</div>}
    </div>
  )
}

function Wal() {
  const wal = useLSM((s) => s.wal)
  const op = useLSM((s) => s.op)
  return (
    <div className={`panel wal ${op?.type === 'crash' ? 'is-survivor' : ''}`}>
      <div className="panel-h"><span className="chip chip-amber">DISK</span><span className="panel-t">write-ahead log</span><span className="panel-sub">append-only · for crash recovery</span></div>
      <div className="wal-body">
        {wal.length === 0 && <span className="wal-empty mono">empty, truncated after each flush</span>}
        <AnimatePresence initial={false}>
          {wal.map((e, i) => (
            <motion.span key={e.uid} className={`wal-chip mono ${op?.type === 'replay' && op.idx === i ? 'is-replay' : ''} ${e.tomb ? 'is-tomb' : ''}`}
              initial={{ opacity: 0, scale: 0.6, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, y: 10, transition: { duration: 0.3 } }}>
              {e.tomb ? `del ${e.key}` : `${e.key}=${e.value}`}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}

function Segments() {
  const segs = useLSM((s) => s.segs)
  const merging = useLSM((s) => s.merging)
  const op = useLSM((s) => s.op)
  const order = ['mem', ...segs.map((s) => s.id)]
  const probeIdx = (op?.type === 'probe' || op?.type === 'probeDone') ? order.indexOf(op.where) : -1
  const doneMiss = op?.type === 'probeDone' && op.where == null
  // Same rule as the "stale copies" meter: an entry is stale when a newer segment holds its key.
  const newestSeg = new Map()
  segs.slice().reverse().forEach((sg) => sg.entries.forEach((e) => newestSeg.set(e.key, sg.id)))

  return (
    <div className="panel disk segs-panel">
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span><span className="panel-t">SSTables</span>
        <span className="panel-sub">{segs.length} segment{segs.length === 1 ? '' : 's'} · immutable · reads go newest → oldest</span>
        {op?.type === 'merge' && <span className="scanning ch4-live">compacting<b>…</b></span>}
      </div>
      <div className="lsm-segs">
        {segs.length === 0 && !merging && <div className="lsm-segs-empty mono">no segments yet: they appear when the memtable fills up</div>}
        <AnimatePresence initial={false}>
          {merging && (
            <motion.div key="merge-out" className="seg seg-out" initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: 'auto' }} exit={{ opacity: 0 }}>
              <div className="seg-h mono"><b>merged</b><span>being written</span></div>
              <div className="seg-rows">{merging.entries.map((e) => <Row key={e.uid} e={e} />)}</div>
            </motion.div>
          )}
          {segs.map((sg, i) => {
            const myIdx = i + 1
            const probing = probeIdx === myIdx
            const missed = (probeIdx > myIdx) || (doneMiss) || (probing && op.result === 'miss')
            return (
              <motion.div key={sg.id} layout className={`seg ${probing ? 'is-probing' : ''} ${missed ? 'is-miss' : ''} ${op?.type === 'flushed' && op.id === sg.id ? 'is-fresh' : ''}`}
                initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.35 } }} transition={spring}>
                <div className="seg-h mono">
                  <b>#{sg.id}</b>
                  <span>{segs.length > 1 ? (i === 0 ? 'newest' : i === segs.length - 1 ? 'oldest' : '') : ''}</span>
                  {missed && <span className="miss-x">✕</span>}
                </div>
                <div className="seg-rows">
                  {sg.entries.map((e) => {
                    const c = []
                    if ((op?.type === 'probe' || op?.type === 'probeDone') && op.uid === e.uid) c.push(op.result === 'tomb' ? 'is-tombhit' : 'is-found')
                    if (op?.type === 'merge' && op.key && e.key === op.key && !e.dead) c.push('is-head')
                    const shadow = !e.tomb && !e.dead && !merging && newestSeg.get(e.key) !== sg.id ? newestSeg.get(e.key) : null
                    if (shadow) c.push('is-shadowed')
                    return <Row key={e.uid} e={e} cls={c.join(' ')} title={shadow ? `Stale: shadowed by #${shadow}` : undefined} />
                  })}
                  {sg.entries.length === 0 && <div className="seg-drained mono">drained</div>}
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
      {segs.length > 1 && <div className="lsm-segs-axis mono"><span>← newer</span><span className="sst-axis-line" /><span>older →</span></div>}
    </div>
  )
}

function LsmMeters() {
  const segs = useLSM((s) => s.segs)
  const lastRead = useLSM((s) => s.lastRead)
  const op = useLSM((s) => s.op)
  // stale = copies that a full merge would throw away
  const all = segs.flatMap((s) => s.entries)
  const latest = new Map()
  segs.slice().reverse().forEach((s) => s.entries.forEach((e) => latest.set(e.key, e.uid)))
  const stale = all.filter((e) => latest.get(e.key) !== e.uid || e.tomb).length
  const live = op?.type === 'probe' ? ['mem', ...segs.map((s) => s.id)].indexOf(op.where) + 1 : null
  const checked = live ?? lastRead?.checked
  return (
    <div className="meters">
      <div className="meter"><div className="meter-l">segments on disk</div><div className="meter-n">{segs.length}</div><div className="meter-s">{all.length} entries total</div></div>
      <div className={`meter ${checked == null ? '' : checked >= 4 ? 'is-cost' : 'is-fast'}`}>
        <div className="meter-l">last read checked</div>
        <div className="meter-n">{checked ?? '—'}<small> {checked === 1 ? 'place' : 'places'}</small></div>
        <div className="meter-s">{lastRead ? (lastRead.where == null ? 'missing key: worst case' : lastRead.tomb ? 'hit a tombstone' : `found in ${lastRead.where === 'mem' ? 'memtable' : '#' + lastRead.where}`) : 'no reads yet'}</div>
      </div>
      <div className={`meter ${stale > 0 ? 'is-warn' : ''}`}><div className="meter-l">stale copies</div><div className="meter-n">{stale}</div><div className="meter-s">{stale ? 'overwritten or deleted' : 'nothing wasted'}</div></div>
    </div>
  )
}

function DemoMeters() {
  const op = useLSM((s) => s.op)
  const demo = useLSM((s) => s.demo)
  const range = op?.type === 'range' || op?.type === 'rangeDone' ? op.hits.length : null
  const read = range ?? (op?.type === 'sparseDone' ? (op.found != null ? op.found - op.chosen * DEMO_BLOCK + 1 : null) : op?.type === 'sparse' && op.phase === 'block' ? op.pos - op.chosen * DEMO_BLOCK + 1 : null)
  return (
    <div className="meters">
      <div className="meter"><div className="meter-l">on disk</div><div className="meter-n">{demo.length}<small> records</small></div><div className="meter-s">sorted, no duplicates</div></div>
      <div className="meter is-fast"><div className="meter-l">keys held in RAM</div><div className="meter-n">3<small> of 12</small></div><div className="meter-s">sparse: one per block</div></div>
      <div className={`meter ${read ? 'is-fast' : ''}`}><div className="meter-l">last lookup read</div><div className="meter-n">{read ?? '—'}<small> records</small></div><div className="meter-s">{range != null ? '1 seek, then read forward' : read ? `not ${demo.length}` : 'shows your next lookup'}</div></div>
    </div>
  )
}

export default function LsmStage({ show = {} }) {
  const term = useLSM((s) => s.term)
  const mode = show.mode || 'lsm'
  return (
    <LayoutGroup>
      <div className="stage">
        {mode === 'sstable' ? (
          <SSTableDemo />
        ) : (
          <div className="stage-top has-ram lsm-top">
            <div className="lsm-left">
              <Memtable />
              <Wal />
            </div>
            <Segments />
          </div>
        )}
        <div className="stage-bottom">
          <Terminal term={term} />
          {mode === 'sstable' ? <DemoMeters /> : <LsmMeters />}
        </div>
      </div>
    </LayoutGroup>
  )
}
