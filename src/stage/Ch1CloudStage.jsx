// Stage for lesson 1.3. Three modes:
//   spectrum — who builds / who runs each layer, from bespoke to SaaS
//   cost     — a simulated day: owned servers sized for the peak vs on-demand cloud capacity
//   disagg   — compute + local disk in one box vs stateless compute over object storage
import { motion, AnimatePresence } from 'framer-motion'
import { useCloud, SPECTRUM, LAYERS, SHAPES, servers } from '../sim/ch1Cloud'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch1Stage.css'

const spring = { type: 'spring', stiffness: 300, damping: 30 }
const yourShare = (p) => (p ? (p.run.reduce((a, b) => a + b, 0) + (p.built === 'you' ? 1 : 0)) / (LAYERS.length + 1) : 0)

/* ───────────── spectrum ───────────── */
function Spectrum({ pick }) {
  const pos = useCloud((s) => s.pos)
  const p = pos == null ? null : SPECTRUM[pos]
  const v = yourShare(p)
  // On the step that asks you to explore, the five stops are real buttons; elsewhere they're labels.
  const Stop = pick ? 'button' : 'div'
  return (
    <div className="panel c1-spec">
      <div className="panel-h"><span className="panel-t">Who builds it, and who runs it?</span>{pick && <span className="panel-sub">click a point on the spectrum</span>}</div>
      <div className="c1-spec-track" role={pick ? 'radiogroup' : undefined} aria-label={pick ? 'Points on the spectrum' : undefined}>
        <div className="c1-spec-rail mono"><span>do it all yourself</span><span>pay someone else</span></div>
        {SPECTRUM.map((x, i) => (
          <Stop key={x.key} className={`c1-spec-stop ${pos === i ? 'is-on' : ''} ${pick ? 'is-pick' : ''}`}
            {...(pick ? { type: 'button', role: 'radio', 'aria-checked': pos === i, onClick: () => useCloud.getState().pick(i) } : {})}>
            {pos === i && <motion.div layoutId="c1-knob" className="c1-spec-knob" transition={spring} />}
            <b className="mono">{i + 1}</b><span>{x.name}</span>
          </Stop>
        ))}
      </div>
      <div className="c1-spec-main">
        <div className="c1-layers">
          <div className="c1-layers-h mono"><span>Layer</span><span>whose job?</span></div>
          {LAYERS.map((l, i) => {
            const you = p ? p.run[i] === 1 : null
            return (
              <div key={l} className={`c1-layer mono ${you == null ? '' : you ? 'is-you' : 'is-vendor'}`}>
                <span>{l}</span>
                <AnimatePresence mode="wait"><motion.b key={String(you)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>{you == null ? '·' : you ? 'you' : 'vendor'}</motion.b></AnimatePresence>
              </div>
            )
          })}
          <div className={`c1-layer c1-layer-built mono ${p ? (p.built === 'you' ? 'is-you' : 'is-vendor') : ''}`}>
            <span>writing the software</span><b>{p ? p.built : '·'}</b>
          </div>
        </div>
        <div className="c1-spec-side">
          {p ? (
            <>
              <div className="c1-spec-name">{p.name}</div>
              <div className="c1-spec-ex mono">for example: {p.ex}</div>
            </>
          ) : <div className="c1-spec-ex mono">{pick ? 'Click a point on the spectrum above.' : 'No point chosen yet.'}</div>}
          <div className="c1-gauge">
            <div className="c1-gauge-l mono"><span>Your team's share</span><b>{p ? `${Math.round(v * 100)}%` : '—'}</b></div>
            <div className="c1-gauge-t"><motion.i animate={{ width: `${v * 100}%` }} transition={spring} /></div>
            <div className="c1-gauge-s mono"><span>more control</span><span>but also more work</span></div>
          </div>
          <div className="c1-spec-note">Control and work come as a pair: every layer you control is a layer you have to look after.</div>
        </div>
      </div>
    </div>
  )
}

/* ───────────── cost ───────────── */
function CostChart() {
  const shape = useCloud((s) => s.shape)
  const hour = useCloud((s) => s.hour)
  const res = useCloud((s) => s.results[s.shape])
  const load = SHAPES[shape].load
  const W = 480, H = 200, MAX = 110
  const x = (h) => (h / 24) * W
  const y = (v) => H - (v / MAX) * H
  const upto = Math.max(-1, hour)
  const owned = res?.owned ?? servers(Math.max(...load))
  // what the cloud bills: capacity that follows the load, hour by hour
  const lpts = []
  for (let h = 0; h <= upto; h++) lpts.push(`${x(h)},${y(servers(load[h]) * 10)}`, `${x(h + 1)},${y(servers(load[h]) * 10)}`)
  const area = lpts.length ? `${x(0)},${H} ${lpts.join(' ')} ${x(upto + 1)},${H}` : ''
  // idle owned capacity = between the load and the owned line
  const ipts = []
  for (let h = 0; h <= upto; h++) ipts.push(`${x(h)},${y(servers(load[h]) * 10)}`, `${x(h + 1)},${y(servers(load[h]) * 10)}`)
  const idle = ipts.length ? `${x(0)},${y(owned * 10)} ${x(upto + 1)},${y(owned * 10)} ${ipts.slice().reverse().join(' ')}` : ''
  const quiet = load.reduce((m, v, h) => (v < load[m] ? h : m), 0)
  const empty = !res
  return (
    <div className="c1-chart">
      <div className="c1-chart-y mono">servers busy</div>
      <div className="c1-chart-plot">
        {[0, 5, 10].map((n) => <span key={n} className="c1-chart-tick mono" style={{ top: `${(1 - (n * 10) / MAX) * 100}%` }}>{n}</span>)}
        {empty && (
          <div className="c1-chart-empty">
            <div className="c1-chart-empty-t">Run a day to see the bill</div>
          </div>
        )}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <defs>
            <pattern id="c1-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#ff5d8f" strokeOpacity=".45" strokeWidth="2" /></pattern>
          </defs>
          {[20, 40, 60, 80, 100].map((v) => <line key={v} x1="0" x2={W} y1={y(v)} y2={y(v)} className="c1-grid" />)}
          {idle && <polygon points={idle} fill="url(#c1-hatch)" />}
          {area && <polygon points={area} className="c1-load-area" />}
          {upto >= 0 && <line x1="0" x2={W} y1={y(owned * 10)} y2={y(owned * 10)} className="c1-own-line" />}
          {hour >= 0 && hour < 23 && <line x1={x(hour + 1)} x2={x(hour + 1)} y1="0" y2={H} className="c1-cursor" />}
        </svg>
        {upto >= quiet && (owned - servers(load[quiet])) >= 3 && (
          <motion.div className="c1-chart-note mono" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            style={{ left: `${((quiet + 0.5) / 24) * 100}%`, top: `${(1 - ((owned * 10 + servers(load[quiet]) * 10) / 2) / MAX) * 100}%` }}>
            ← paid for, unused
          </motion.div>
        )}
        {upto >= 0 && <div className="c1-chart-own mono" style={{ top: `${(1 - (owned * 10) / MAX) * 100}%` }}>servers you own: {owned}</div>}
      </div>
      <div className="c1-chart-x mono"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
      <div className="c1-chart-leg mono">
        <span><i className="c1-leg-load" />traffic: what the cloud bills you for</span>
        <span><i className="c1-leg-own" />servers you'd own (sized for the busiest hour)</span>
        <span><i className="c1-leg-idle" />owned but idle</span>
      </div>
    </div>
  )
}

function Cost() {
  const shape = useCloud((s) => s.shape)
  const results = useCloud((s) => s.results)
  const r = results[shape]
  const max = r ? Math.max(r.own, r.cloud, 1) : 1
  return (
    <div className="c1-cost-top">
      <div className="panel c1-cost">
        <div className="panel-h"><span className="panel-t">One day of traffic</span><span className="panel-sub mono">{SHAPES[shape].name}</span></div>
        <CostChart />
      </div>
      <div className="panel c1-bill">
        <div className="panel-h"><span className="panel-t">Who pays less?</span></div>
        <div className="c1-bill-body">
          <div className="c1-bill-today">
            {[['own', 'Own servers', '$1.00 per server-hour'], ['cloud', 'Cloud, on demand', '$1.90 per server-hour']].map(([k, l, sub]) => (
              <div key={k} className={`c1-bill-row ${r?.done && ((k === 'own') === (r.own < r.cloud)) ? 'is-win' : ''}`}>
                <div className="c1-bill-l mono"><span>{l}</span><b>{r ? `$${Math.round(r[k])}` : '—'}</b></div>
                <div className="c1-bill-t"><motion.i animate={{ width: r ? `${(r[k] / max) * 100}%` : '0%' }} transition={{ duration: 0.15 }} /></div>
                <div className="c1-bill-s mono">{sub}{r?.done && ((k === 'own') === (r.own < r.cloud)) ? ' · cheaper today' : ''}</div>
              </div>
            ))}
          </div>
          <div className="c1-bill-tbl mono">
            <div className="c1-bill-tbl-h"><span>Day</span><span>own</span><span>cloud</span></div>
            {Object.keys(SHAPES).map((k) => {
              const x = results[k]
              const win = x?.done ? (x.own < x.cloud ? 'own' : 'cloud') : null
              return (
                <div key={k} className={`c1-bill-tbl-r ${k === shape ? 'is-now' : ''}`}>
                  <span>{SHAPES[k].name}</span>
                  <b className={win === 'own' ? 'is-win' : ''}>{x?.done ? `$${Math.round(x.own)}` : '·'}</b>
                  <b className={win === 'cloud' ? 'is-win' : ''}>{x?.done ? `$${Math.round(x.cloud)}` : '·'}</b>
                </div>
              )
            })}
            <div className="c1-bill-tbl-f">Each simulated day you run fills in a row.</div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ───────────── storage / compute separation ───────────── */
function Disagg() {
  const trad = useCloud((s) => s.trad)
  const nodes = useCloud((s) => s.nodes)
  const reading = useCloud((s) => s.reading)
  const files = Array.from({ length: 12 }, (_, i) => i)
  return (
    <div className="c1-dis-top">
      <div className={`panel c1-trad ${trad.up ? '' : 'is-down'}`}>
        <div className="panel-h"><span className="panel-t">Classic: one box</span><span className="panel-sub">compute and disk together</span></div>
        <div className="c1-box">
          <div className="c1-box-cpu mono">CPU <span className="chip chip-violet">RAM</span> does the work</div>
          <div className="c1-box-disk">
            <span className="mono"><span className="chip chip-amber">DISK</span> local disk with the data</span>
            <div className="c1-files">{files.map((f) => <i key={f} />)}</div>
          </div>
          {!trad.up && <div className="ram-wiped"><div className="static" /><div className="ram-wiped-t">Data unreachable</div><div className="ram-wiped-s">the disk is inside the dead machine · restoring a backup</div></div>}
          {trad.up && trad.restored && <div className="c1-box-note mono">Restored from last night's backup. Today's writes are gone.</div>}
        </div>
      </div>
      <div className="panel c1-cn">
        <div className="panel-h"><span className="panel-t">Cloud native: storage and compute apart</span></div>
        <div className="c1-cn-body">
          <div className="c1-cn-row-l mono">Compute nodes (hold no data of their own)</div>
          <div className="c1-cn-nodes">
            <AnimatePresence initial={false}>
              {nodes.map((n) => (
                <motion.div key={n.id} layout className={`c1-node mono ${n.up ? '' : 'is-dead'} ${reading && n.up ? 'is-reading' : ''}`}
                  initial={{ opacity: 0, y: -16, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={spring}>
                  <b>compute-{n.id}</b><span>{n.up ? (reading ? 'reading files' : 'stateless') : '✕ crashed'}</span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
          <div className={`c1-cn-net ${reading ? 'is-on' : ''}`}><span className="mono">network</span></div>
          <div className="c1-bucket">
            <div className="c1-bucket-h mono"><span><span className="chip chip-amber">DISK</span> Object storage</span><span>files copied across many machines</span></div>
            <div className="c1-bucket-disks">
              {Array.from({ length: 6 }, (_, d) => (
                <div key={d} className="c1-bdisk"><div className="c1-files">{files.filter((f) => f % 6 === d || (f + 1) % 6 === d).map((f) => <i key={f} className={reading ? 'is-lit' : ''} />)}</div></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Meters({ mode }) {
  const s = useCloud()
  if (mode === 'spectrum') {
    const p = s.pos == null ? null : SPECTRUM[s.pos]
    const yours = p ? p.run.reduce((a, b) => a + b, 0) : null
    return (
      <div className="meters">
        <div className="meter"><div className="meter-l">layers you run</div><div className="meter-n">{yours ?? '—'}<small> of {LAYERS.length}</small></div><div className="meter-s">{p ? p.name : 'nothing chosen'}</div></div>
        <div className="meter"><div className="meter-l">software written by</div><div className="meter-n">{p ? p.built : '—'}</div><div className="meter-s">who writes the code</div></div>
        <div className="meter"><div className="meter-l">explored</div><div className="meter-n">{s.visited.length}<small> of 5</small></div><div className="meter-s">points on the spectrum</div></div>
      </div>
    )
  }
  if (mode === 'cost') {
    const r = s.results[s.shape]
    return (
      <div className="meters">
        <div className="meter"><div className="meter-l">hour</div><div className="meter-n">{s.hour < 0 ? '—' : String(s.hour + 1).padStart(2, '0')}<small> / 24</small></div><div className="meter-s">{SHAPES[s.shape].name}</div></div>
        <div className={`meter ${r?.idle ? 'is-cost' : ''}`}><div className="meter-l">idle server-hours</div><div className="meter-n">{r ? r.idle : '—'}</div><div className="meter-s">owned, paid for, unused</div></div>
        <div className={`meter ${r?.done ? 'is-win' : ''}`}><div className="meter-l">cheaper today</div><div className="meter-n" style={{ fontSize: 20 }}>{r?.done ? (r.own < r.cloud ? 'own servers' : 'cloud') : '—'}</div><div className="meter-s">{r?.done ? `by $${Math.abs(Math.round(r.own - r.cloud))}` : 'run a day'}</div></div>
      </div>
    )
  }
  const up = s.nodes.filter((n) => n.up).length
  return (
    <div className="meters">
      <div className={`meter ${s.trad.up && !s.trad.restored ? '' : 'is-cost'}`}><div className="meter-l">classic box</div><div className="meter-n" style={{ fontSize: 20 }}>{s.trad.up ? (s.trad.restored ? 'restored' : 'online') : 'restoring'}</div><div className="meter-s">{s.trad.restored ? 'lost writes since the backup' : `crashes: ${s.trad.crashes}`}</div></div>
      <div className="meter"><div className="meter-l">compute nodes</div><div className="meter-n">{up}</div><div className="meter-s">peak {s.scaledMax} · crashes survived {s.cnCrashes}</div></div>
      <div className={`meter ${s.cnCrashes ? 'is-win' : ''}`}><div className="meter-l">files lost (cloud native)</div><div className="meter-n">{s.cnCrashes ? 0 : '—'}</div><div className="meter-s">{s.cnCrashes ? 'object storage kept them' : 'crash a node to find out'}</div></div>
    </div>
  )
}

export default function Ch1CloudStage({ show = {} }) {
  const term = useCloud((s) => s.term)
  const mode = show.mode || 'spectrum'
  return (
    <div className="stage c1-root">
      <div className="stage-top">
        {mode === 'spectrum' && <Spectrum pick={show.pick} />}
        {mode === 'cost' && <Cost />}
        {mode === 'disagg' && <Disagg />}
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters mode={mode} />
      </div>
    </div>
  )
}
