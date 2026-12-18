// Stage for lesson 2.4: left, the hardware (one machine drawn with its cores, or a row of small
// machines), each lit by how busy it is, with the line of waiting requests drawn under it; right,
// response time plotted against traffic (log₂ axis, one step per doubling) for the current
// hardware, with the target line and a wall where capacity ends. One step swaps the chart for two
// load shapes that move the same bytes.
import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useScale, metrics, rtAt, SIZES, TARGET_MS, BASE } from '../sim/ch2Scale'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch2Stage.css'

const YMAX = 300
const MULTS = [1, 2, 4, 8, 16]
const QCAP = 40
const money = (n) => `$${n.toLocaleString('en-US')}`

// The waiting line: grows while more requests arrive than the hardware can finish, drains after.
function Queue({ over, util }) {
  const [q, setQ] = useState(0)
  useEffect(() => {
    const t = setInterval(() => {
      setQ((n) => (over ? n + Math.max(2, Math.round((util - 1) * 12) + 2) : Math.max(0, n - Math.max(10, Math.ceil(n / 4)))))
    }, 160)
    return () => clearInterval(t)
  }, [over, util])
  return (
    <div className="c2-queue" aria-label={q ? `${q} requests waiting` : 'no requests waiting'}>
      <span className="c2-queue-l mono">{q ? 'waiting in line' : 'line empty'}</span>
      <span className="c2-queue-dots">
        {Array.from({ length: Math.min(q, QCAP) }, (_, i) => <i key={i} />)}
        {q > QCAP && <b className="mono">+{(q - QCAP).toLocaleString('en-US')}</b>}
      </span>
    </div>
  )
}

function Hardware() {
  const s = useScale()
  const m = metrics(s)
  const util = Math.min(1, m.util)
  const over = m.util >= 1
  const lanes = Math.min(5, Math.round(Math.log2(s.mult)) + 1)
  const largest = s.mode === 'up' && s.size === SIZES.length - 1
  return (
    <div className="panel c2-hw">
      <div className="panel-h">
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
            {largest && <span className="c2-maxed mono">largest for sale</span>}
          </motion.div>
        ) : (
          <div className="c2-nodes">
            {Array.from({ length: s.nodes }, (_, i) => (
              <motion.div key={i} className="c2-node" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }}>
                {/* a small fixed wobble per machine: load is never spread perfectly evenly */}
                <span className="c2-node-bar"><i className={over ? 'is-over' : ''} style={{ height: `${Math.max(0, Math.min(100, util * 100 + ((i * 37) % 7) - 3))}%` }} /></span>
                <span className="c2-node-data mono" title={`machine ${i + 1}'s slice of the data`}>#{i + 1}</span>
              </motion.div>
            ))}
          </div>
        )}
        <div className={`c2-busy mono ${over ? 'is-over' : m.util >= 0.8 ? 'is-warn' : ''}`}>
          {m.rps.toLocaleString('en-US')} req/s · {over ? 'more arriving than it can finish' : `${Math.round(m.util * 100)}% busy`}
        </div>
        <Queue over={over} util={m.util} />
      </div>
    </div>
  )
}

function Chart() {
  const s = useScale()
  const m = metrics(s)
  const W = 100, H = 60
  // log₂ traffic axis from ×¼ to at least ×20, stretched so the capacity wall always stays on screen
  const LO = -2
  const HI = Math.log2(Math.max(20, (m.cap * 1.3) / BASE))
  const x = (rps) => ((Math.log2(rps / BASE) - LO) / (HI - LO)) * W
  const y = (ms) => H - Math.min(1, ms / YMAX) * H
  const pts = []
  for (let e = LO; e <= HI; e += 0.02) {
    const r = BASE * 2 ** e
    if (r >= m.cap) break
    const rt = rtAt(r, m.cap)
    pts.push(`${x(r).toFixed(2)},${y(rt).toFixed(2)}`)
    if (rt > YMAX) break // the line leaves the top of the chart here
  }
  const wall = x(m.cap)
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
            {wall < W && <line x1={wall} y1="0" x2={wall} y2={H} className="c2-ch-wall" />}
            {wall < W && <rect x={wall} y="0" width={W - wall} height={H} className="c2-ch-over" />}
            <polyline points={pts.join(' ')} className="c2-ch-line" />
            {MULTS.map((k) => <line key={k} x1={x(BASE * k)} y1={H} x2={x(BASE * k)} y2={H - 2} className="c2-ch-tick" />)}
          </svg>
          <span className="c2-ch-tl mono" style={{ top: `${(y(TARGET_MS) / H) * 100}%` }}>goal: {TARGET_MS} ms</span>
          {wall < W && <span className={`c2-ch-wl mono ${wall < 30 ? 'is-right' : ''}`} style={{ left: `${(wall / W) * 100}%` }}>capacity {m.cap.toLocaleString('en-US')}/s</span>}
          <motion.i className={`c2-ch-dot ${m.healthy ? '' : 'is-bad'}`} animate={{ left: `${(x(m.rps) / W) * 100}%`, top: `${dotY}%` }} transition={{ type: 'spring', stiffness: 200, damping: 24 }} />
          {MULTS.map((k) => <span key={k} className={`c2-ch-x mono ${s.mult === k ? 'is-now' : ''}`} style={{ left: `${(x(BASE * k) / W) * 100}%` }}>×{k}</span>)}
          <span className="c2-ch-xt mono">traffic (× today, each step doubles)</span>
        </div>
      </div>
    </div>
  )
}

// Two systems moving the same 100 MB a second: many tiny requests vs a few huge ones.
function Shapes() {
  return (
    <div className="panel c2-chart">
      <div className="panel-h">
        <span className="panel-t">Same bytes, two shapes</span>
        <span className="panel-sub">each bar is a request · wider = bigger</span>
      </div>
      <div className="c2-shapes">
        <div className="c2-shape">
          <div className="c2-shape-h"><b>A</b><span className="mono">100,000 requests/s · 1 KB each</span></div>
          <div className="c2-shape-bars is-thin">{Array.from({ length: 90 }, (_, i) => <i key={i} />)}</div>
        </div>
        <div className="c2-shape">
          <div className="c2-shape-h"><b>B</b><span className="mono">3 requests/min · 2 GB each</span></div>
          <div className="c2-shape-bars is-fat">{Array.from({ length: 3 }, (_, i) => <i key={i} />)}</div>
        </div>
        <div className="c2-shape-note mono">both move about 100 MB a second</div>
      </div>
    </div>
  )
}

function Meters() {
  const s = useScale()
  const m = metrics(s)
  const per100 = Math.round((m.cost / m.cap) * 100)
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
        <div className="meter-n">{money(per100)}<small> /mo</small></div>
        <div className="meter-s">
          {money(m.cost)} a month in total
          {s.mode === 'out' && s.upPer100At16 != null && <> · largest machine was <span className={s.upPer100At16 > per100 ? 'c2-was-up' : ''}>{money(s.upPer100At16)}</span></>}
        </div>
      </div>
    </div>
  )
}

export default function Ch2ScaleStage({ show = {} }) {
  const term = useScale((s) => s.term)
  return (
    <div className="stage c2-root">
      <div className="stage-top c2-sc-top">
        <Hardware />
        {show.shapes ? <Shapes /> : <Chart />}
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters />
      </div>
    </div>
  )
}
