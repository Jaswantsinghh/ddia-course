// Stage for lesson 4.4: size-tiered vs leveled compaction, fed the same flushes side by side.
// Tables are disk (amber outlines); a merge being written glows amber; a read lights cyan the
// tables it must consult. Under the engines: the shell and a two-column scoreboard.
import { motion, AnimatePresence } from 'framer-motion'
import { useCompaction, stTables, lvTables, dataMB, L1_RANGES, L2_RANGES, l1Of, l2Of, FLUSH_MB } from '../sim/compaction'
import { Terminal } from './LogStage'
import './Stage.css'
import './CompactionStage.css'

const spring = { type: 'spring', stiffness: 300, damping: 30 }
const widthOf = (mb) => 40 + mb * 2.6 // px: a 4 MB flush is small, a 64 MB table is wide

function Table({ label, mb, cls = '', dashed = false, fluid = false }) {
  return (
    <motion.div layout className={`cp-tbl ${dashed ? 'is-l0' : ''} ${fluid ? 'is-fluid' : ''} ${cls}`} style={fluid ? null : { width: widthOf(mb) }}
      initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.25 } }} transition={spring}>
      <span className="cp-tbl-r mono">{label}</span>
      <span className="cp-tbl-mb mono">{Number.isInteger(mb) ? mb : mb.toFixed(1)} MB</span>
    </motion.div>
  )
}

function SizeTiered() {
  const st = useCompaction((s) => s.st)
  const op = useCompaction((s) => s.op)
  const reading = op?.type === 'read'
  const rows = st.tiers.length
  return (
    <div className="panel cp-engine">
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span><span className="panel-t">Size-tiered</span>
        <span className="panel-sub">merge 4 tables of a size into 1</span>
      </div>
      <div className="cp-rows">
        {Array.from({ length: rows }, (_, t) => (
          <div key={t} className="cp-row">
            <span className="cp-row-l mono">tier {t}</span>
            <div className="cp-row-tables">
              <AnimatePresence initial={false}>
                {st.tiers[t].map((x) => {
                  const merging = op?.type === 'merge' && op.side === 'st' && op.inputs.includes(x.id)
                  const fresh = op?.type === 'merged' && op.side === 'st' && op.out === x.id
                  return <Table key={x.id} label="a–z" mb={x.mb} cls={merging ? 'is-merging' : fresh ? 'is-new' : reading ? 'is-read' : ''} />
                })}
              </AnimatePresence>
              {st.tiers[t].length === 0 && <span className="cp-none mono">none</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Leveled() {
  const lv = useCompaction((s) => s.lv)
  const op = useCompaction((s) => s.op)
  const read = op?.type === 'read' ? op.key : null
  const m = op?.side === 'lv' ? op : null
  const cls = (level, r) => {
    if (m?.type === 'merge') {
      if (level === 0 && m.level === 0) return 'is-merging'
      if (level === 1 && m.ranges?.includes(r)) return 'is-merging'
      if (level === 2 && m.into?.includes(r)) return 'is-merging'
    }
    if (m?.type === 'merged' && m.level === level && m.ranges.includes(r)) return 'is-new'
    if (read) {
      if (level === 0) return 'is-read'
      if (level === 1 && l1Of(read) === r) return 'is-read'
      if (level === 2 && l2Of(read) === r) return 'is-read'
    }
    return ''
  }
  const level = (name, files, ranges, n) => (
    <div className="cp-row">
      <span className="cp-row-l mono">{name}</span>
      <div className="cp-row-tables">
        <AnimatePresence initial={false}>
          {files.map((mb, r) => (mb > 0 ? <Table key={ranges[r]} label={ranges[r]} mb={mb} cls={cls(n, r)} fluid /> : null))}
        </AnimatePresence>
        {files.every((mb) => mb === 0) && <span className="cp-none mono">empty</span>}
      </div>
    </div>
  )
  return (
    <div className="panel cp-engine">
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span><span className="panel-t">Leveled</span>
        <span className="panel-sub">L1 and L2 are cut by key range</span>
      </div>
      <div className="cp-rows">
        <div className="cp-row">
          <span className="cp-row-l mono">L0</span>
          <div className="cp-row-tables">
            <AnimatePresence initial={false}>
              {lv.l0.map((x) => <Table key={x.id} label="a–z" mb={x.mb} dashed cls={cls(0, 0)} />)}
            </AnimatePresence>
            {lv.l0.length === 0 && <span className="cp-none mono">none</span>}
          </div>
        </div>
        {level('L1', lv.l1, L1_RANGES, 1)}
        {level('L2', lv.l2, L2_RANGES, 2)}
      </div>
    </div>
  )
}

function Score() {
  const s = useCompaction()
  const data = dataMB(s)
  const flushed = s.flushes * FLUSH_MB
  const wa = (w) => (flushed ? `×${(w / flushed).toFixed(1)}` : '—')
  const peak = (p) => (p ? `${p} MB` : '—')
  const pct = (p, d) => (p && d ? `${Math.round((p / d) * 100)}% of the data` : '')
  const row = (label, sub, a, b, as = '', bs = '') => (
    <div className="cp-sc-row">
      <div className="cp-sc-l"><span>{label}</span><small className="mono">{sub}</small></div>
      <div className="cp-sc-v mono">{a}{as && <small>{as}</small>}</div>
      <div className="cp-sc-v mono">{b}{bs && <small>{bs}</small>}</div>
    </div>
  )
  return (
    <div className="cp-score" role="table" aria-label="Scoreboard">
      <div className="cp-sc-row cp-sc-head mono">
        <span>{s.flushes} flush{s.flushes === 1 ? '' : 'es'} · {flushed} MB written by the app</span><span>size-tiered</span><span>leveled</span>
      </div>
      {row('Tables per read', 'a missing key, no filters', s.flushes ? stTables(s.st) : '—', s.flushes ? lvTables(s.lv) : '—')}
      {row('Disk writes', 'MB written ÷ MB flushed', wa(s.st.written), wa(s.lv.written))}
      {row('Spare disk, biggest merge', 'inputs stay until it finishes', peak(s.st.peak), peak(s.lv.peak), pct(s.st.peak, data.st), pct(s.lv.peak, data.lv))}
    </div>
  )
}

export default function CompactionStage() {
  const term = useCompaction((s) => s.term)
  return (
    <div className="stage">
      <div className="cp-top">
        <SizeTiered />
        <Leveled />
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Score />
      </div>
    </div>
  )
}
