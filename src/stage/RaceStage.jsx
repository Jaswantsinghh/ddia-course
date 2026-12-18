// Stage for lesson 4.6: two lanes (LSM-tree vs B-tree) racing the same workload,
// each with a strip of disk blocks showing where its I/O lands, plus a scorecard.
import { motion, AnimatePresence } from 'framer-motion'
import { useRace, WORKLOADS, START_SPACE } from '../sim/race'
import { Terminal } from './LogStage'
import './Stage.css'
import './RaceStage.css'

const NAME = { lsm: 'LSM-tree', bt: 'B-tree' }
const TAG = { lsm: 'append · merge in background', bt: 'pages · overwrite in place' }

function Lane({ id }) {
  const L = useRace((s) => s.lanes[id])
  const running = useRace((s) => s.running)
  const last = useRace((s) => s.last)
  const wl = running || last
  return (
    <div className={`race-lane race-${id} ${L.stall ? 'is-stall' : ''} ${L.place === 1 ? 'is-first' : ''}`}>
      <div className="race-lane-h">
        <span className="race-name">{NAME[id]}</span>
        <span className="race-tag mono">{TAG[id]}</span>
        <span className="race-status mono">
          <AnimatePresence mode="wait">
            {L.stall ? (
              <motion.span key="stall" className="race-stall" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>⏸ writes paused: compaction catching up</motion.span>
            ) : L.place ? (
              <motion.span key="place" className={`race-place race-place-${L.place}`} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }}>
                {L.place === 1 ? 'Finished first' : 'Finished'}
              </motion.span>
            ) : running ? (
              <motion.span key="ops" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{L.ops.toLocaleString()} ops</motion.span>
            ) : <span key="idle" className="race-idle">ready</span>}
          </AnimatePresence>
        </span>
      </div>
      <div className="race-track">
        <div className="race-fill" style={{ width: `${L.p * 100}%` }} />
        <div className="race-puck" style={{ left: `${L.p * 100}%` }} />
        <div className="race-finish" />
      </div>
      <div className="race-disk">
        {L.cells.map((c, i) => (
          <i key={i} className={c.t ? `race-c-${c.t}` : ''} style={{ opacity: c.t ? (c.frozen ? 0.6 : 0.25 + c.h * 0.75) : 1 }} />
        ))}
      </div>
      <div className="race-disk-l mono">
        <span>disk blocks</span>
        {wl && <span className="race-io">{ioNote(id, wl)}</span>}
      </div>
    </div>
  )
}

function ioNote(id, wl) {
  const io = WORKLOADS[wl].io
  if (io === 'write' || io === 'delete') return id === 'lsm' ? 'big sequential writes (+ compaction)' : 'small random page writes'
  if (io === 'read') return id === 'lsm' ? 'Bloom filters skip most SSTables' : 'upper pages cached in RAM: only the leaf is read'
  if (io === 'range') return id === 'lsm' ? 'must check every SSTable and merge' : 'walk neighbouring leaves'
  return id === 'lsm' ? 'overwrites absorbed by the memtable' : 'overwrites absorbed by cached pages'
}

function Track() {
  const running = useRace((s) => s.running)
  const last = useRace((s) => s.last)
  const wl = running || last
  return (
    <div className="panel race-panel">
      <div className="panel-h">
        <span className="panel-t">{wl ? WORKLOADS[wl].label : 'pick a workload'}</span>
        <span className="panel-sub">same machine · same disk · same data</span>
        {running && <span className="scanning ch4-live">running<b>…</b></span>}
      </div>
      <div className="race-lanes">
        <Lane id="lsm" />
        <Lane id="bt" />
      </div>
      <Rounds />
      <div className="race-legend mono">
        <span><i className="race-c-w" /> write</span><span><i className="race-c-r" /> read</span>
        <span><i className="race-c-compact" /> compaction</span><span><i className="race-c-fp" /> wasted read (Bloom false positive)</span>
        <span><i className="race-c-stall" /> stalled</span>
      </div>
    </div>
  )
}

// Every round's result stays on the stage, so a summary can be answered from the screen.
const ROUND_ORDER = ['inserts', 'reads', 'ranges', 'hot', 'deletes']
function Rounds() {
  const results = useRace((s) => s.results)
  const running = useRace((s) => s.running)
  return (
    <div className="race-rounds" aria-label="Results of every round">
      <div className="race-rounds-h mono">rounds</div>
      {ROUND_ORDER.map((wl) => {
        const r = results[wl]
        return (
          <div key={wl} className={`race-round ${running === wl ? 'is-running' : ''}`}>
            <span className="race-round-n mono">{WORKLOADS[wl].short}</span>
            <b className="race-round-w">{r ? (r.winner === 'tie' ? 'tie' : NAME[r.winner]) : '—'}</b>
            <span className="race-round-m mono">{r ? (r.winner === 'tie' ? `within ${Math.round((r.ratio - 1) * 100)}%` : `by ${r.ratio.toFixed(1)}×`) : running === wl ? 'running…' : 'not run'}</span>
          </div>
        )
      })}
    </div>
  )
}

const fmt = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : n >= 10 ? Math.round(n).toString() : n.toFixed(n ? 1 : 0))

// Bars are neutral. Only the total-time row paints its winner (mint); other rows tag the lower value.
function Bar({ v, max, best, verdict, label, ghost }) {
  return (
    <div className={`race-bar ${best ? (verdict ? 'is-best' : 'is-lower') : ''}`}>
      <div className="race-bar-t mono"><span>{label}</span>{best && !verdict && <em> ✓ lower</em>}</div>
      <div className="race-bar-track">
        {ghost != null && max > 0 && <span className="race-bar-ghost" style={{ left: `${Math.min(100, (ghost / max) * 100)}%` }} title="at start" />}
        <motion.div className="race-bar-fill" initial={{ width: 0 }} animate={{ width: `${max ? Math.max(3, (v / max) * 100) : 0}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} /></div>
    </div>
  )
}

function Row({ title, lsm, bt, unit, lowerBetter = true, note, ghost, verdict = false }) {
  const max = Math.max(lsm, bt, ghost ? Math.max(ghost.lsm, ghost.bt) : 0)
  const close = Math.max(lsm, bt) === 0 || Math.max(lsm, bt) / Math.max(1e-9, Math.min(lsm, bt)) < 1.2
  const neutral = lowerBetter == null
  const lsmBest = !neutral && !close && (lowerBetter ? lsm < bt : lsm > bt)
  const btBest = !neutral && !close && !lsmBest
  return (
    <div className="race-row">
      <div className="race-row-h"><span>{title}</span>{note && <em className="mono">{note}</em>}</div>
      <Bar v={lsm} max={max} best={lsmBest} verdict={verdict} label={`LSM ${fmt(lsm)}${unit}`} ghost={ghost?.lsm} />
      <Bar v={bt} max={max} best={btBest} verdict={verdict} label={`B-tree ${fmt(bt)}${unit}`} ghost={ghost?.bt} />
    </div>
  )
}

function Scorecard() {
  const last = useRace((s) => s.last)
  const r = useRace((s) => (s.last ? s.results[s.last] : null))
  const space = useRace((s) => s.space)
  const live = useRace((s) => s.live)
  return (
    <div className="panel race-card">
      <div className="panel-h"><span className="panel-t">{last ? WORKLOADS[last].short : 'scorecard'}</span></div>
      <div className="race-card-b">
        {!r && <div className="race-empty mono">Run a workload to fill this in. Shorter bars are better.</div>}
        {r && (
          <motion.div key={last} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="race-rows">
            <Row title="total time" lsm={r.lsm.time} bt={r.bt.time} unit="" note="model units" verdict />
            {(r.lsm.kib > 0 || r.bt.kib > 0) && <Row title="written to disk" lsm={r.lsm.kib} bt={r.bt.kib} unit=" KiB" />}
            {(r.lsm.wa > 0 || r.bt.wa > 0) && <Row title="write amplification" lsm={r.lsm.wa} bt={r.bt.wa} unit="×" note="disk bytes ÷ data bytes" />}
            {(r.lsm.reads > 0 || r.bt.reads > 0) && <Row title="disk reads per op" lsm={r.lsm.reads} bt={r.bt.reads} unit="" />}
          </motion.div>
        )}
        <div className="race-rows race-space">
          <Row title="disk space used" lsm={space.lsm} bt={space.bt} unit=" KiB" note={`raw data ${Math.round(live * 0.1)} KiB · | = at start`} ghost={START_SPACE} lowerBetter={null} />
          <div className="race-space-n mono">LSM files are compressed and packed full; B-tree pages run ~70% full.</div>
        </div>
      </div>
    </div>
  )
}

function RaceMeters() {
  const score = useRace((s) => s.score)
  const results = useRace((s) => s.results)
  const last = useRace((s) => s.last)
  const r = last ? results[last] : null
  const tried = Object.keys(results).length
  return (
    <div className="meters">
      <div className="meter">
        <div className="meter-l">scoreboard</div>
        <div className="meter-n race-score"><span>{score.lsm}</span><small> LSM </small><span>{score.bt}</span><small> B-tree </small><span>{score.tie}</span><small> tie</small></div>
        <div className="meter-s">no engine wins everything</div>
      </div>
      <div className="meter">
        <div className="meter-l">last margin</div>
        <div className="meter-n">{r ? `${r.ratio.toFixed(1)}×` : '—'}</div>
        <div className="meter-s">{r ? (r.winner === 'tie' ? 'too close to call' : `${NAME[r.winner]} ahead`) : 'no runs yet'}</div>
      </div>
      <div className="meter">
        <div className="meter-l">workloads tried</div>
        <div className="meter-n">{tried}<small> / 5</small></div>
        <div className="meter-bar"><div style={{ width: `${(tried / 5) * 100}%` }} /></div>
      </div>
    </div>
  )
}

export default function RaceStage() {
  const term = useRace((s) => s.term)
  return (
    <div className="stage">
      <div className="stage-top race-top">
        <Track />
        <Scorecard />
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <RaceMeters />
      </div>
    </div>
  )
}
