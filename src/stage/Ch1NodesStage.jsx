// Stage for lesson 1.4: three regions laid out as ruled columns. Users sit at the top of each
// column, servers below; request packets fly to the nearest live node; cables between regions
// run along the bottom and can be cut; an EU residency rule fences the Europe column.
import { useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNodes, REGIONS, rtt, pair } from '../sim/ch1Nodes'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch1Stage.css'

const KEYS = ['us', 'eu', 'asia']
const COLX = { us: 100 / 6, eu: 50, asia: 500 / 6 }
const USER_Y = 24
const NODE_Y = 52
const CABLE_Y = 68
// cables: [a, b, how far the curve dips below the nodes]
const CABLES = [['us', 'eu', 84], ['eu', 'asia', 84], ['us', 'asia', 96]]

const userPos = (r) => ({ x: COLX[r], y: USER_Y })
function nodePos(nodes, id) {
  const n = nodes.find((x) => x.id === id)
  const same = nodes.filter((x) => x.region === n.region)
  const i = same.indexOf(n)
  return { x: COLX[n.region] + (i - (same.length - 1) / 2) * 11, y: NODE_Y }
}
const cablePath = (a, b, dip) => `M ${COLX[a]} ${CABLE_Y} Q ${(COLX[a] + COLX[b]) / 2} ${dip} ${COLX[b]} ${CABLE_Y}`
const cableMid = (a, b, dip) => ({ x: (COLX[a] + COLX[b]) / 2, y: (CABLE_Y + 2 * dip + CABLE_Y) / 4 })

function Packet({ p, nodes }) {
  const from = userPos(p.from)
  const target = p.to ? nodePos(nodes, p.to) : from
  const mid = { x: (from.x + target.x) / 2, y: (from.y + target.y) / 2 }
  const end = p.status === 'ok' ? target : p.status === 'timeout' ? mid : { x: from.x, y: from.y + 8 }
  const dur = p.status === 'ok' ? Math.min(0.85, Math.max(0.3, p.ms / 200)) : 0.6
  return (
    <motion.div className={`c1-pkt c1-pkt-${p.status}`}
      initial={{ left: `${from.x}%`, top: `${from.y}%`, opacity: 0, scale: 0.6 }}
      animate={{ left: `${end.x}%`, top: `${end.y}%`, opacity: [0, 1, 1, p.status === 'ok' ? 0.9 : 0], scale: 1 }}
      transition={{ duration: dur, ease: 'easeInOut', opacity: { duration: dur + 0.25, times: [0, 0.1, 0.8, 1] } }}>
      {p.status === 'timeout' ? '?' : p.status === 'blocked' ? '⊘' : p.status === 'down' ? '✕' : ''}
    </motion.div>
  )
}

function WorldMap() {
  const nodes = useNodes((s) => s.nodes)
  const packets = useNodes((s) => s.packets)
  const cuts = useNodes((s) => s.cuts)
  const residency = useNodes((s) => s.residency)
  const recent = useNodes((s) => s.recent)
  const unknown = useNodes((s) => s.unknown)
  const marks = useNodes((s) => s.marks)
  const fails = recent.filter((x) => x !== 'ok').length
  return (
    <div className="panel c1-map">
      <div className="panel-h">
        <span className="panel-t">Who answers whom</span>
        <span className="panel-sub">each request goes to the nearest running node</span>
        <span className="c1-hud mono">
          <span className={fails ? 'is-bad' : ''}>failed (last 30) <b>{fails}</b></span>
          <span className={unknown ? 'is-unknown' : ''}>unknown outcome <b>{unknown}</b></span>
        </span>
      </div>
      <div className="c1-map-body">
        <div className="c1-cols">
          {KEYS.map((k) => (
            <div key={k} className={`c1-col ${k === 'eu' && residency ? 'is-fenced' : ''}`}>
              <div className="c1-col-h">{REGIONS[k].name}</div>
              <div className="c1-col-s mono">{k === 'eu' && residency ? 'residency rule: data stays here' : `${k === 'us' ? 40 : k === 'eu' ? 35 : 25}% of users`}</div>
            </div>
          ))}
        </div>
        <svg className="c1-map-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
          {CABLES.map(([a, b, dip]) => (
            <path key={a + b} d={cablePath(a, b, dip)} className={`c1-cable ${cuts.includes(pair(a, b)) ? 'is-cut' : ''}`} />
          ))}
        </svg>
        {CABLES.filter(([a, b]) => cuts.includes(pair(a, b))).map(([a, b, dip]) => {
          const m = cableMid(a, b, dip)
          return <motion.div key={'x' + a + b} className="c1-cut mono" initial={{ scale: 0 }} animate={{ scale: 1 }} style={{ x: '-50%', y: '-50%', left: `${m.x}%`, top: `${m.y}%` }}>✕</motion.div>
        })}
        <div className="c1-cable-l mono" style={{ top: `${CABLE_Y + 9}%` }}>undersea cables</div>
        {KEYS.map((k) => {
          const p = userPos(k)
          return (
            <div key={k} className="c1-crowd" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
              <div className="c1-crowd-dots">{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</div>
              <span className="mono">users</span>
            </div>
          )
        })}
        <AnimatePresence>
          {nodes.map((n) => {
            const p = nodePos(nodes, n.id)
            return (
              <motion.div key={n.id} className={`c1-srv mono ${n.up ? '' : 'is-down'}`} style={{ x: '-50%', y: '-50%' }} initial={{ opacity: 0, scale: 0.4, left: `${p.x}%`, top: `${p.y}%` }} animate={{ opacity: 1, scale: 1, left: `${p.x}%`, top: `${p.y}%` }} transition={{ type: 'spring', stiffness: 260, damping: 22 }}>
                <span className="c1-srv-ic"><i /><i /><i /></span>
                <b>{n.id}</b>
                <small>{n.up ? 'running' : 'crashed'}</small>
              </motion.div>
            )
          })}
        </AnimatePresence>
        {packets.map((p) => <Packet key={p.key} p={p} nodes={nodes} />)}
        {/* failed requests stay at the users for a moment, so a run of failures piles up visibly */}
        <AnimatePresence>
          {marks.map((m) => {
            const u = userPos(m.region)
            const dx = ((m.key * 37) % 11) - 5, dy = 7 + ((m.key * 13) % 5)
            return (
              <motion.span key={m.key} className={`c1-mark mono c1-mark-${m.status}`} style={{ left: `${u.x + dx * 1.1}%`, top: `${u.y + dy}%` }}
                initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                {m.status === 'timeout' ? '?' : m.status === 'blocked' ? '⊘' : '✕'}
              </motion.span>
            )
          })}
        </AnimatePresence>
        <div className="c1-legend mono">
          <span><i className="c1-lg c1-lg-ok" />answered</span>
          <span><i className="c1-lg c1-lg-q">?</i>no reply (timeout)</span>
          <span><i className="c1-lg c1-lg-x">⊘</i>refused by a rule</span>
          <span><i className="c1-lg c1-lg-x">✕</i>no server running</span>
        </div>
      </div>
    </div>
  )
}

function Meters() {
  const lat = useNodes((s) => s.lat)
  const nodes = useNodes((s) => s.nodes)
  return (
    <div className="meters">
      {KEYS.map((k) => {
        const xs = lat[k]
        const avg = xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null
        const failing = !nodes.some((n) => n.up)
        const best = nodes.filter((n) => n.up).reduce((m, n) => Math.min(m, rtt(k, n.region)), Infinity)
        // Same threshold as lesson 1.1: over 60 ms, people notice.
        const tone = failing ? 'is-cost' : avg == null ? '' : avg > 60 ? 'is-cost' : 'is-fast'
        return (
          <div key={k} className={`meter ${tone}`}>
            <div className="meter-l">{REGIONS[k].name}: user wait</div>
            <div className="meter-n">{failing ? '✕' : avg ?? '—'}<small> ms</small></div>
            <div className="meter-s">{best === Infinity ? 'no server reachable' : best <= 12 ? 'server nearby' : `nearest server ~${best} ms away`}</div>
          </div>
        )
      })}
    </div>
  )
}

export default function Ch1NodesStage() {
  const term = useNodes((s) => s.term)
  useEffect(() => { useNodes.getState().start(); return () => useNodes.getState().stop() }, [])
  return (
    <div className="stage c1-root">
      <div className="stage-top">
        <WorldMap />
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters />
      </div>
    </div>
  )
}
