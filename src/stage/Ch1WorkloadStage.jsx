// Stage for lesson 1.1: the app's orders DB (customers + latency line) → ETL pipe → data warehouse (analyst).
import { useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useWork, STORES, SHOPPERS } from '../sim/ch1Workload'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch1Stage.css'

/* latency line: last 48 customer requests. After the report has run on the live database, its
   spike stays behind as a faint line, so a later run can be compared with it. */
function Trace() {
  const lat = useWork((s) => s.lat)
  const ghost = useWork((s) => (s.scan?.where === 'oltp' ? null : s.runs.oltp))
  const W = 300, H = 46, MAX = 300
  const y = (v) => H - Math.min(v, MAX) / MAX * (H - 4) - 2
  const line = (xs) => xs.map((v, i) => `${(i / (xs.length - 1)) * W},${y(v)}`).join(' ')
  const pts = line(lat)
  const now = lat[lat.length - 1]
  const hot = lat.slice(-6).some((v) => v > 60)
  return (
    <div className={`c1-trace ${hot ? 'is-hot' : ''}`}>
      <div className="c1-trace-h mono"><span>Customer wait time (latency)</span><b>{now} ms</b></div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <line x1="0" x2={W} y1={y(60)} y2={y(60)} className="c1-trace-th" />
        {ghost && <polyline points={line(ghost.trace)} className="c1-trace-ghost" />}
        <polygon points={`0,${H} ${pts} ${W},${H}`} className="c1-trace-fill" />
        <polyline points={pts} className="c1-trace-line" />
      </svg>
      <div className="c1-trace-f mono">
        <span>dashed line: 60 ms, where people notice</span>
        {ghost ? <span className="c1-trace-gl">faint line: during the live-db report (peak {ghost.peak} ms)</span> : <span>last 48 requests →</span>}
      </div>
    </div>
  )
}

function Oltp({ quiet }) {
  const rows = useWork((s) => s.rows)
  const hot = useWork((s) => s.hot)
  const scan = useWork((s) => s.scan)
  const pipe = useWork((s) => s.pipe)
  const wh = useWork((s) => s.wh)
  const inWh = wh && !pipe ? new Set(wh.rows.map((r) => r.id)) : null
  const shown = quiet ? hot.filter((h) => h.manual) : hot
  const mine = shown.some((h) => h.manual)
  const hotMap = Object.fromEntries(shown.map((h) => [h.id, h]))
  const firing = new Set(shown.filter((h) => !h.manual).map((h) => h.who))
  const scanning = scan?.where === 'oltp'
  return (
    <div className={`panel c1-oltp ${scanning ? 'is-strained' : ''} ${pipe ? 'is-etl' : ''} ${mine ? 'has-mine' : ''}`}>
      <div className="panel-h">
        <span className="panel-t">Orders database</span>
        <span className="panel-sub">used by the app · {rows.length} orders</span>
        {scanning && <span className="c1-busy-tag mono">report running…</span>}
      </div>
      <div className="c1-users mono">
        <span className="c1-users-l">{SHOPPERS} shoppers</span>
        {Array.from({ length: SHOPPERS }, (_, i) => <span key={i} className={`c1-user ${firing.has(i) ? 'is-firing' : ''}`} />)}
        <span className="c1-users-r">{quiet ? 'waiting for you to start' : 'each dot lights up when that shopper sends a request'}</span>
      </div>
      <div className="c1-rows">
        {rows.map((r, i) => {
          const c = []
          const h = hotMap[r.id]
          if (h) c.push(h.kind === 'upd' ? 'is-upd' : 'is-get', h.manual ? 'is-mine' : '')
          if (scanning && i < scan.pos) c.push('is-scanned')
          if (scanning && i === scan.pos) c.push('is-beam')
          if (pipe?.phase === 'extract' && i <= pipe.pos) c.push('is-extracted')
          const fresh = inWh && !inWh.has(r.id)
          if (fresh) c.push('is-fresh')
          return (
            <motion.div key={r.id} className={`c1-row ${c.join(' ')}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              title={fresh ? 'new since the last ETL: not in the warehouse yet' : undefined}>
              <span className="c1-row-id">#{String(r.id).padStart(2, '0')}</span>
              <span className="c1-row-s" title={r.store}>{r.store[0]}</span>
              <span className="c1-row-a">${r.amount}</span>
              {h?.manual && <span className="c1-row-you mono">you</span>}
              {fresh && !h?.manual && <span className="c1-row-new mono">new</span>}
            </motion.div>
          )
        })}
      </div>
      <Trace />
    </div>
  )
}

function Pipe() {
  const pipe = useWork((s) => s.pipe)
  const on = !!pipe
  const phases = [['E', 'extract'], ['T', 'transform'], ['L', 'load']]
  return (
    <div className={`c1-pipe ${on ? 'is-on' : ''}`}>
      <div className="c1-pipe-line">{on && Array.from({ length: 4 }, (_, i) => <i key={i} style={{ animationDelay: `${i * 0.25}s` }} />)}</div>
      {phases.map(([l, p]) => (
        <div key={p} className={`c1-pipe-n mono ${pipe?.phase === p ? 'is-now' : ''}`}>
          <b>{l}</b><span>{p}</span>
        </div>
      ))}
      <div className="c1-pipe-cap mono">ETL</div>
    </div>
  )
}

/* what "transform" does to a row, shown while that phase runs */
function TransformCard() {
  const rows = useWork((s) => s.rows).slice(0, 4)
  return (
    <motion.div className="c1-xform" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
      <div className="c1-xform-h mono">Transform: cleaning up each row</div>
      {rows.map((r, i) => (
        <motion.div key={r.id} className="c1-xform-row mono" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.35 }}>
          <span className="c1-xform-in">#{String(r.id).padStart(2, '0')} {r.store[0]} {r.amount}</span>
          <span className="c1-xform-arr">→</span>
          <span className="c1-xform-out">{r.store} · ${r.amount}.00 · Jan 2026</span>
        </motion.div>
      ))}
      <div className="c1-xform-f mono">…and the same for every row</div>
    </motion.div>
  )
}

function Warehouse() {
  const wh = useWork((s) => s.wh)
  const version = useWork((s) => s.version)
  const scan = useWork((s) => s.scan)
  const pipe = useWork((s) => s.pipe)
  const scanningWh = scan?.where === 'wh'
  const behind = wh ? version - wh.version : 0
  // Before the first ETL there is no warehouse: one honest line, no placeholder cells.
  if (!wh && !pipe) {
    return (
      <div className="panel c1-wh is-none">
        <div className="panel-h"><span className="panel-t">Data warehouse</span></div>
        <div className="c1-wh-none">No warehouse yet. Analysts can only query the app's own database.</div>
      </div>
    )
  }
  return (
    <div className={`panel c1-wh ${scanningWh ? 'is-scanning' : ''}`}>
      <div className="panel-h">
        <span className="panel-t">Data warehouse</span>
        <span className="panel-sub">read-only copy for analysts</span>
        {wh && !pipe && <span className={`c1-fresh mono ${behind ? 'is-stale' : ''}`}>{behind ? `${behind} change${behind > 1 ? 's' : ''} behind` : 'up to date'}</span>}
      </div>
      <div className="c1-wh-body">
        <AnimatePresence mode="wait">
          {pipe?.phase === 'transform' ? (
            <TransformCard key="x" />
          ) : !wh ? (
            <div key="wait" className="c1-wh-none mono">extracting from the orders database…</div>
          ) : (
            <motion.div key="full" className="c1-wh-store" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="c1-wh-grid">
                {wh.rows.map((r, i) => <span key={r.id} className={`c1-cell c1-src-ord ${scanningWh && i <= scan.pos ? 'is-lit' : ''}`} />)}
                {Array.from({ length: wh.inv }, (_, i) => <span key={'i' + i} className="c1-cell c1-src-inv" />)}
                {Array.from({ length: wh.crm }, (_, i) => <span key={'c' + i} className="c1-cell c1-src-crm" />)}
              </div>
              <div className="c1-wh-legend mono"><span><i className="c1-src-ord" />orders</span><span><i className="c1-src-inv" />inventory</span><span><i className="c1-src-crm" />CRM customers</span></div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

/* The analyst's report sits apart from both systems and says which one answered it. */
function Analyst() {
  const scan = useWork((s) => s.scan)
  const result = useWork((s) => s.result)
  const runs = useWork((s) => s.runs)
  const sums = scan ? scan.sums : result?.sums
  const max = sums ? Math.max(1, ...Object.values(sums)) : 1
  const where = scan ? scan.where : result?.where
  const name = (w) => (w === 'oltp' ? 'orders db' : 'warehouse')
  return (
    <div className="panel c1-analyst">
      <div className="c1-analyst-h mono">
        <span>Analyst: revenue by store</span>
        {where && <span className={`c1-answered ${where === 'oltp' ? 'is-live' : ''}`}>{scan ? 'asking' : 'answered by'}: {name(where)}</span>}
      </div>
      {STORES.map((st) => (
        <div key={st} className="c1-bar mono">
          <span className="c1-bar-l">{st}</span>
          <span className="c1-bar-t"><motion.i animate={{ width: sums ? `${(sums[st] / max) * 100}%` : '0%' }} transition={{ duration: 0.15 }} /></span>
          <span className="c1-bar-v">{sums ? `$${sums[st]}` : '—'}</span>
        </div>
      ))}
      <AnimatePresence>{result?.stale && !scan && <motion.div className="c1-stale-note mono" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>Out of date: the newest orders are missing</motion.div>}</AnimatePresence>
      {runs.oltp && runs.wh && (
        <div className="c1-runs mono">
          {['oltp', 'wh'].map((w) => (
            <div key={w} className="c1-run"><span>on the {name(w)}</span><b>{runs[w].secs} s</b><span className={runs[w].peak > 60 ? 'is-cost' : ''}>customers peaked at {runs[w].peak} ms</span></div>
          ))}
        </div>
      )}
    </div>
  )
}

function Meters() {
  const lat = useWork((s) => s.lat)
  const slow = useWork((s) => s.slow)
  const result = useWork((s) => s.result)
  const avg = Math.round(lat.slice(-8).reduce((a, b) => a + b, 0) / 8)
  return (
    <div className="meters">
      <div className={`meter ${avg > 60 ? 'is-cost' : 'is-fast'}`}><div className="meter-l">customer wait</div><div className="meter-n">{avg}<small> ms avg</small></div><div className="meter-s">{avg > 60 ? 'the app feels sluggish' : 'snappy'}</div></div>
      <div className={`meter ${slow ? 'is-cost' : ''}`}><div className="meter-l">slow requests</div><div className="meter-n">{slow}</div><div className="meter-s">waited over 60 ms</div></div>
      <div className={`meter ${result ? (result.where === 'oltp' ? 'is-cost' : 'is-fast') : ''}`}><div className="meter-l">last report took</div><div className="meter-n">{result ? result.secs : '—'}<small> s</small></div><div className="meter-s">{result ? `on ${result.where === 'oltp' ? 'the live db' : 'the warehouse'}` : 'no reports yet'}</div></div>
    </div>
  )
}

export default function Ch1WorkloadStage({ show = {} }) {
  const term = useWork((s) => s.term)
  const built = useWork((s) => !!(s.wh || s.pipe))
  useEffect(() => { useWork.getState().start(); return () => useWork.getState().stop() }, [])
  return (
    <div className="stage c1-root">
      <div className={`stage-top c1-work-top ${built ? '' : 'no-wh'}`}>
        <Oltp quiet={show.quiet} />
        <Pipe />
        <div className="c1-right">
          <Warehouse />
          <Analyst />
        </div>
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters />
      </div>
    </div>
  )
}
