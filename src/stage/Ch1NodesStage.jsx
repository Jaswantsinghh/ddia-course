// Stage for lesson 1.4: an abstract world map with three user regions, server nodes,
// request packets flying to the nearest live node, cut cables and a residency rule.
import { useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNodes, REGIONS, rtt } from '../sim/ch1Nodes'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch1Stage.css'

const userPos = (r) => ({ x: REGIONS[r].x, y: REGIONS[r].y - 9 })
function nodePos(nodes, id) {
  const n = nodes.find((x) => x.id === id)
  const same = nodes.filter((x) => x.region === n.region)
  const i = same.indexOf(n)
  return { x: REGIONS[n.region].x + (i - (same.length - 1) / 2) * 7, y: REGIONS[n.region].y + 11 }
}

function Packet({ p, nodes }) {
  const from = userPos(p.from)
  const target = p.to ? nodePos(nodes, p.to) : from
  const mid = { x: (from.x + target.x) / 2, y: (from.y + target.y) / 2 }
  const end = p.status === 'ok' ? target : p.status === 'timeout' ? mid : { x: from.x + (target.x - from.x) * 0.15, y: from.y + 4 }
  const dur = p.status === 'ok' ? Math.min(0.85, Math.max(0.25, p.ms / 200)) : 0.6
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
  const fails = recent.filter((x) => x !== 'ok').length
  const links = [['us', 'eu'], ['eu', 'asia'], ['us', 'asia']]
  return (
    <div className="panel c1-map">
      <div className="panel-h">
        <span className="panel-t">Who answers whom</span>
        <span className="panel-sub">{nodes.length} node{nodes.length > 1 ? 's' : ''} · each request goes to the nearest running node</span>
      </div>
      <div className="c1-map-body">
        <div className="c1-map-dots" />
        {Object.entries(REGIONS).map(([k, r]) => (
          <div key={k} className={`c1-zone ${k === 'eu' && residency ? 'is-fenced' : ''}`} style={{ left: `${r.x}%`, top: `${r.y}%` }}>
            <span className="c1-zone-l mono">{r.name}{k === 'eu' && residency ? ': data stays here' : ''}</span>
          </div>
        ))}
        <svg className="c1-map-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
          {links.map(([a, b]) => {
            const cut = cuts.includes([a, b].sort().join('-'))
            return <line key={a + b} x1={REGIONS[a].x} y1={REGIONS[a].y} x2={REGIONS[b].x} y2={REGIONS[b].y} className={`c1-cable ${cut ? 'is-cut' : ''}`} />
          })}
        </svg>
        {links.filter(([a, b]) => cuts.includes([a, b].sort().join('-'))).map(([a, b]) => (
          <motion.div key={'x' + a + b} className="c1-cut mono" initial={{ scale: 0 }} animate={{ scale: 1 }} style={{ x: '-50%', y: '-50%', left: `${(REGIONS[a].x + REGIONS[b].x) / 2}%`, top: `${(REGIONS[a].y + REGIONS[b].y) / 2}%` }}>✕</motion.div>
        ))}
        {Object.keys(REGIONS).map((k) => {
          const p = userPos(k)
          return (
            <div key={k} className="c1-crowd" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
              {Array.from({ length: 5 }, (_, i) => <i key={i} style={{ animationDelay: `${i * 0.27 + k.length * 0.1}s` }} />)}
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
              </motion.div>
            )
          })}
        </AnimatePresence>
        {packets.map((p) => <Packet key={p.key} p={p} nodes={nodes} />)}
        <div className="c1-hud mono">
          <div className={fails ? 'is-bad' : ''}><span>Failed (last 30)</span><b>{fails}</b></div>
          <div className={unknown ? 'is-unknown' : ''}><span>Unknown outcome</span><b>{unknown}</b></div>
        </div>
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
  const recent = useNodes((s) => s.recent)
  return (
    <div className="meters">
      {Object.entries(REGIONS).map(([k, r]) => {
        const xs = lat[k]
        const avg = xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null
        const failing = recent.slice(-6).length && !nodes.some((n) => n.up)
        const best = nodes.filter((n) => n.up).reduce((m, n) => Math.min(m, rtt(k, n.region)), Infinity)
        return (
          <div key={k} className={`meter ${failing ? 'is-cost' : avg == null ? '' : avg > 120 ? 'is-cost' : ''}`}>
            <div className="meter-l">{r.name}: user wait</div>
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
