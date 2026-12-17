// Stage for lesson 2.4: left, the hardware (one machine drawn with its cores, or a row of small
// machines), each lit by how busy it is; right, response time plotted against traffic for the
// current hardware, with the target line, today's traffic marked, and a wall where capacity ends.
import { motion } from 'framer-motion'
import { useScale, metrics, rtAt, SIZES, MAX_NODES, TARGET_MS, BASE } from '../sim/ch2Scale'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch2Stage.css'

const YMAX = 300
const MULTS = [1, 2, 4, 8, 16]
const LABELS = [1, 4, 8, 16]
const money = (n) => `$${n.toLocaleString('en-US')}`

function Hardware() {
  const s = useScale()
  const m = metrics(s)
  const util = Math.min(1, m.util)
  const over = m.util >= 1
  const lanes = Math.min(5, Math.round(Math.log2(s.mult)) + 1)
  return (
    <div className="panel c2-hw">
      <div className="panel-h">
        <span className="chip chip-cyan">CPU</span>
        <span className="panel-t">{s.mode === 'up' ? 'One machine' : `${s.nodes} small machines`}</span>
        <span className="panel-sub">{s.mode === 'up' ? `${SIZES[s.size].name}, ${SIZES[s.size].cores} cores` : 'behind a load balancer · each keeps its own slice of the data'}</span>
      </div>
      <div className="c2-hw-b">
        <div className="c2-traffic">
          {Array.from({ length: lanes }, (_, i) => <i key={i} style={{ animationDelay: `${i * 0.17}s`, top: `${12 + i * 17}%` }} />)}
        </div>
        {s.mode === 'up' ? (
          <motion.div layout className="c2-box-m" style={{ width: `${34 + s.size * 16}%` }}>
            <div className="c2-cores" style={{ gridTemplateColumns: `repeat(${Math.min(8, SIZES[s.size].cores)}, 1fr)` }}>
              {Array.from({ length: SIZES[s.size].cores }, (_, i) => (
                <i key={i} className={i < Math.round(util * SIZES[s.size].cores) ? (over ? 'is-over' : 'is-on') : ''} />
              ))}
            </div>
            <span className="mono">{SIZES[s.size].name} · {money(SIZES[s.size].cost)}/mo</span>
          </motion.div>
        ) : (
          <div className="c2-nodes">
            {Array.from({ length: s.nodes }, (_, i) => (
              <motion.div key={i} className="c2-node" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }}>
                {/* a small fixed wobble per machine: load is never spread perfectly evenly */}
                <span className="c2-node-bar"><i className={over ? 'is-over' : ''} style={{ height: `${Math.max(0, Math.min(100, util * 100 + ((i * 37) % 7) - 3))}%` }} /></span>
                <span className="c2-node-data mono" title="this machine's slice of the data">{i + 1}/{s.nodes}</span>
              </motion.div>
            ))}
            {Array.from({ length: Math.min(4, MAX_NODES - s.nodes) }, (_, i) => <div key={'g' + i} className="c2-node is-ghost" />)}
          </div>
        )}
        <div className={`c2-busy mono ${over ? 'is-over' : m.util >= 0.8 ? 'is-warn' : ''}`}>
          {m.rps.toLocaleString('en-US')} req/s · {over ? 'more arriving than it can finish: the line never empties' : `${Math.round(m.util * 100)}% busy`}
        </div>
      </div>
    </div>
  )
}

function Chart() {
  const s = useScale()
  const m = metrics(s)
  const W = 100, H = 60
  // the axis stretches so the capacity wall always stays on screen
  const XMAX = Math.max(1100, Math.ceil((m.cap * 1.15) / 100) * 100)
  const x = (rps) => (rps / XMAX) * W
  const y = (ms) => H - Math.min(1, ms / YMAX) * H
  const pts = []
  for (let r = 0; r < Math.min(XMAX, m.cap); r += 4) {
    const rt = rtAt(r, m.cap)
    pts.push(`${x(r).toFixed(2)},${y(rt).toFixed(2)}`)
    if (rt > YMAX) break // the line leaves the top of the chart here
  }
  const dotY = m.rt === Infinity ? 0 : (y(m.rt) / H) * 100
  return (
    <div className="panel c2-chart">
      <div className="panel-h">
        <span className="panel-t">Response time as traffic grows</span>
        <span className="panel-sub">for the hardware you have now</span>
      </div>
      <div className="c2-chart-b">
        <div className="c2-axis mono"><span>{YMAX} ms</span><span>{YMAX / 2}</span><span>0</span></div>
        <div className="c2-chart-plot">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
            <line x1="0" y1={y(TARGET_MS)} x2={W} y2={y(TARGET_MS)} className="c2-ch-target" />
            {m.cap < XMAX && <line x1={x(m.cap)} y1="0" x2={x(m.cap)} y2={H} className="c2-ch-wall" />}
            {m.cap < XMAX && <rect x={x(m.cap)} y="0" width={W - x(m.cap)} height={H} className="c2-ch-over" />}
            <polyline points={pts.join(' ')} className="c2-ch-line" />
            {MULTS.map((k) => <line key={k} x1={x(BASE * k)} y1={H} x2={x(BASE * k)} y2={H - 2} className="c2-ch-tick" />)}
          </svg>
          <span className="c2-ch-tl mono" style={{ top: `${(y(TARGET_MS) / H) * 100}%` }}>goal: {TARGET_MS} ms</span>
          {m.cap < XMAX && <span className="c2-ch-wl mono" style={{ left: `${(x(m.cap) / W) * 100}%` }}>capacity {m.cap.toLocaleString('en-US')}/s</span>}
          <motion.i className={`c2-ch-dot ${m.healthy ? '' : 'is-bad'}`} animate={{ left: `${(x(m.rps) / W) * 100}%`, top: `${dotY}%` }} transition={{ type: 'spring', stiffness: 200, damping: 24 }} />
          {LABELS.map((k) => <span key={k} className={`c2-ch-x mono ${s.mult === k ? 'is-now' : ''}`} style={{ left: `${(x(BASE * k) / W) * 100}%` }}>×{k}</span>)}
        </div>
      </div>
    </div>
  )
}

function Meters() {
  const s = useScale()
  const m = metrics(s)
  return (
    <div className="meters">
      <div className="meter">
        <div className="meter-l">Traffic</div>
        <div className="meter-n">{m.rps.toLocaleString('en-US')}<small> req/s</small></div>
        <div className="meter-s">×{s.mult} today's load</div>
      </div>
      <div className={`meter ${m.healthy ? 'is-fast' : 'is-cost'}`}>
        <div className="meter-l">Response time</div>
        <div className="meter-n">{m.rt === Infinity ? '∞' : Math.round(m.rt)}<small> ms</small></div>
        <div className="meter-s">{m.healthy ? `within the ${TARGET_MS} ms goal` : m.rt === Infinity ? 'overloaded' : 'too slow, too busy'}</div>
      </div>
      <div className="meter">
        <div className="meter-l">Cost per 100 req/s of capacity</div>
        <div className="meter-n">{money(Math.round((m.cost / m.cap) * 100))}<small> /mo</small></div>
        <div className="meter-s">{money(m.cost)} a month in total</div>
      </div>
    </div>
  )
}

export default function Ch2ScaleStage() {
  const term = useScale((s) => s.term)
  return (
    <div className="stage c2-root">
      <div className="stage-top c2-sc-top">
        <Hardware />
        <Chart />
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters />
      </div>
    </div>
  )
}
