// Stage for lesson 3.3: the event log (write side, amber: it's what's on disk) and the views
// built from it (read side). During a replay the event being applied gets the one glow.
import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { useEvents, DOCKS, RIDERS, describe, LAG_MS } from '../sim/ch3Events'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch3Stage.css'

function Log() {
  const log = useEvents((s) => s.log)
  const replaying = useEvents((s) => s.replaying)
  const lastCmd = useEvents((s) => s.lastCmd)
  const box = useRef(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const cur = replaying ? el.querySelector('.is-now') : null
    if (cur) el.scrollTop = cur.offsetTop - el.clientHeight / 2
    else el.scrollTop = el.scrollHeight
  }, [log.length, replaying])
  return (
    <div className="panel c3-log">
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span>
        <span className="panel-t">Event log</span>
        <span className="panel-sub">{replaying?.applied ? 'shown in the order being applied' : 'append-only · oldest first'}</span>
      </div>
      <div className="c3-log-b mono" ref={box}>
        {(replaying?.applied ? replaying.applied.map((a) => ({ ...log.find((e) => e.n === a.n), moved: a.moved })) : log).map((e) => (
          <motion.div key={e.n} layout="position" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
            className={`c3-ev ${e.seed ? 'is-seed' : ''} ${replaying?.at === e.n ? 'is-now' : ''} ${e.moved ? 'is-moved' : ''}`}>
            <span className="c3-ev-n">#{e.n}</span>
            <span>{describe(e)}</span>
            {e.moved ? <span className="c3-ev-tag is-moved">⇅ swapped</span> : e.seed ? <span className="c3-ev-tag">earlier</span> : null}
          </motion.div>
        ))}
      </div>
      <div className={`c3-cmd mono ${lastCmd ? (lastCmd.ok ? 'is-ok' : 'is-no') : ''}`}>
        {!lastCmd && <span className="c3-dim">write side: a command like <b>rin rents bike 1</b> is checked, then appended as an event</span>}
        {lastCmd && (
          <>
            <span>{lastCmd.text}</span>
            <b>{lastCmd.ok ? 'accepted → event appended' : `refused: ${lastCmd.why}`}</b>
          </>
        )}
      </div>
    </div>
  )
}

function DockView() {
  const view = useEvents((s) => s.view)
  const replaying = useEvents((s) => s.replaying)
  const lagging = useEvents((s) => s.lagging)
  const dup = (() => {
    const seen = {}, d = new Set()
    for (const k of DOCKS) for (const b of view.docks[k]) { if (seen[b]) d.add(b); seen[b] = 1 }
    for (const b of Object.keys(view.out)) if (seen[b]) d.add(+b)
    return d
  })()
  return (
    <div className={`c3-view ${replaying?.view === 'docks' ? 'is-building' : ''} ${lagging ? 'is-lagging' : ''}`}>
      {lagging && <i key={lagging} className="c3-lagbar" style={{ animationDuration: `${LAG_MS}ms` }} />}
      <div className="c3-view-h">
        <b>Bikes at each dock</b>
        <span className={`mono ${lagging ? 'is-lag' : ''}`}>{replaying?.view === 'docks' ? (replaying.at === 0 ? 'view deleted · replaying from #1' : `rebuilding · at event #${replaying.at}`) : lagging ? `catching up with event #${lagging}…` : 'view · worked out from the log'}</span>
      </div>
      <div className="c3-docks">
        {DOCKS.map((d) => (
          <div key={d} className="c3-dock">
            <span className="c3-dock-n mono">dock {d}</span>
            <div className="c3-bikes">
              {view.docks[d].length === 0 && <span className="c3-dim mono">empty</span>}
              {view.docks[d].map((b, i) => <span key={b + '-' + i} className={`c3-bike mono ${dup.has(b) ? 'is-bad' : ''}`}>{b}</span>)}
            </div>
          </div>
        ))}
        <div className="c3-dock c3-dock-out">
          <span className="c3-dock-n mono">out riding</span>
          <div className="c3-bikes">
            {Object.keys(view.out).length === 0 && <span className="c3-dim mono">nobody</span>}
            {Object.entries(view.out).map(([b, r]) => <span key={b} className={`c3-bike mono is-out ${dup.has(+b) ? 'is-bad' : ''}`}>{b}<small>{r}</small></span>)}
          </div>
        </div>
      </div>
      {view.problems.length > 0 && (
        <div className="c3-problems mono">
          {view.problems.slice(0, 4).map((p) => <div key={p}>{p}</div>)}
          {view.problems.length > 4 && <div>+{view.problems.length - 4} more</div>}
        </div>
      )}
    </div>
  )
}

function RidesView() {
  const rides = useEvents((s) => s.rides)
  const replaying = useEvents((s) => s.replaying)
  if (!rides) return null
  return (
    <div className={`c3-view ${replaying?.view === 'rides' ? 'is-building' : ''}`}>
      <div className="c3-view-h">
        <b>Rides per rider</b>
        <span className="mono">{replaying?.view === 'rides' ? `building · at event #${replaying.at}` : 'new view · built from old events'}</span>
      </div>
      <div className="c3-rides">
        {RIDERS.map((r) => (
          <div key={r} className="c3-ride mono">
            <span>{r}</span>
            <span className="c3-ticks">{Array.from({ length: rides[r] || 0 }, (_, i) => <i key={i} />)}</span>
            <b>{rides[r] || 0}</b>
          </div>
        ))}
      </div>
    </div>
  )
}

function ReadSide() {
  return (
    <div className="panel c3-read">
      <div className="panel-h">
        <span className="panel-t">Read side</span>
        <span className="panel-sub">views, each one worked out from the log</span>
      </div>
      <div className="c3-read-b">
        <DockView />
        <RidesView />
      </div>
    </div>
  )
}

function Meters() {
  const log = useEvents((s) => s.log)
  const replayed = useEvents((s) => s.replayed)
  const rebuilt = useEvents((s) => s.rebuilt)
  const ridesBuilt = useEvents((s) => s.ridesBuilt)
  const shuffled = useEvents((s) => s.shuffled)
  const problems = useEvents((s) => s.view.problems.length)
  const replaying = useEvents((s) => s.replaying)
  const everReplayed = rebuilt || ridesBuilt || shuffled || replaying
  return (
    <div className="meters">
      <div className="meter">
        <div className="meter-l">Events in the log</div>
        <div className="meter-n">{log.length}</div>
        <div className="meter-s">never edited, only added to</div>
      </div>
      <div className="meter">
        <div className="meter-l">Events replayed</div>
        <div className="meter-n">{everReplayed ? replayed : '—'}</div>
        <div className="meter-s">{everReplayed ? 'in the last rebuild' : 'no view rebuilt yet'}</div>
      </div>
      <div className={`meter ${problems ? 'is-cost' : shuffled ? 'is-fast' : ''}`}>
        <div className="meter-l">Impossible things in the dock view</div>
        <div className="meter-n">{shuffled || problems ? problems : '—'}</div>
        <div className="meter-s">{problems ? 'events applied in the wrong order' : shuffled ? 'view matches the log again' : 'nothing replayed yet'}</div>
      </div>
    </div>
  )
}

export default function Ch3EventsStage() {
  const term = useEvents((s) => s.term)
  useEffect(() => () => useEvents.getState().reset(), [])
  return (
    <div className="stage c3-root">
      <div className="stage-top c3-ev-top">
        <Log />
        <ReadSide />
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters />
      </div>
    </div>
  )
}
