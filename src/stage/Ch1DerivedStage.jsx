// Stage for lesson 1.2: the system of record on the left, three derived stores on the right,
// connected by a fan of pipelines that carry update pulses.
import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useDerived, drift } from '../sim/ch1Derived'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch1Stage.css'

const TARGETS = ['cache', 'index', 'stats']

function useSize(ref) {
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [ref])
  return size
}

function Source() {
  const source = useDerived((s) => s.source)
  const lost = useDerived((s) => s.lost.source)
  const recovered = useDerived((s) => s.recovered)
  const op = useDerived((s) => s.op)
  return (
    <div className={`panel c1-src ${op?.type === 'write' ? 'is-writing' : ''} ${lost ? 'is-lost' : ''}`}>
      <div className="panel-h">
        <span className="panel-t">System of record</span>
        <span className="panel-sub">the original · every fact once, written here first</span>
      </div>
      <div className="c1-src-body">
        <div className="c1-src-head mono"><span>id</span><span>name</span><span>price</span></div>
        {!lost && source.map((p) => {
          const c = []
          if (op?.type === 'write' && op.id === p.id) c.push('is-new')
          if (op?.type === 'read' && op.step === 'source' && op.id === p.id) c.push('is-read')
          if (op?.type === 'rebuild' && source[op.pos]?.id === p.id) c.push('is-replay')
          return (
            <motion.div key={p.id} layout className={`c1-src-row mono ${c.join(' ')}`} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
              <span className="c1-dim">{p.id}</span><span>{p.name}</span><motion.span key={p.price} initial={{ color: '#ffb547' }} animate={{ color: '#dfe8f7' }} transition={{ duration: 1.2 }}>${p.price}</motion.span>
            </motion.div>
          )
        })}
        {lost && !recovered && (
          <div className="ram-wiped"><div className="static" /><div className="ram-wiped-t">Source lost</div><div className="ram-wiped-s">can the copies bring it back?</div></div>
        )}
        {lost && recovered && recovered.map((r) => (
          <motion.div key={r.id} className={`c1-src-row mono is-recovered ${r.price == null ? 'is-partial' : ''}`} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
            <span className="c1-dim">{r.id}</span><span>{r.name}</span><span>{r.price == null ? '?' : `$${r.price}`}</span>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

function Fan() {
  const ref = useRef(null)
  const { w, h } = useSize(ref)
  const pulses = useDerived((s) => s.pulses)
  const prop = useDerived((s) => s.prop)
  const lost = useDerived((s) => s.lost)
  const op = useDerived((s) => s.op)
  const ys = [h / 6, h / 2, (5 * h) / 6]
  const path = (i) => `M 0 ${h / 2} C ${w * 0.55} ${h / 2}, ${w * 0.45} ${ys[i]}, ${w} ${ys[i]}`
  return (
    <div ref={ref} className={`c1-fan ${prop ? '' : 'is-paused'}`}>
      {w > 0 && (
        <svg width={w} height={h}>
          {TARGETS.map((t, i) => (
            <path key={t} d={path(i)} className={`c1-fan-p ${lost[t] ? 'is-cut' : ''} ${op?.type === 'rebuild' && op.which === t ? 'is-busy' : ''}`} />
          ))}
          {pulses.map((p) => (
            <circle key={p.key} r="5" className="c1-pulse">
              <animateMotion dur="0.7s" fill="freeze" path={path(TARGETS.indexOf(p.to))} />
            </circle>
          ))}
        </svg>
      )}
      {!prop && <div className="c1-fan-tag mono">⏸ paused</div>}
    </div>
  )
}

function Badge({ which }) {
  const s = useDerived()
  const d = drift(s)
  const st = s.lost[which] ? 'lost' : s.op?.type === 'rebuild' && s.op.which === which ? 'rebuilding' : (which === 'cache' ? d.cache.length : d[which]) ? 'stale' : s.lost.source ? 'no source' : 'in sync'
  return <span className={`c1-badge mono c1-badge-${st.replaceAll(' ', '-')}`}>{st}</span>
}

function Derived({ which, title, sub, meet, children }) {
  const lost = useDerived((s) => s.lost[which])
  const op = useDerived((s) => s.op)
  const pulsing = useDerived((s) => s.pulses.some((p) => p.to === which))
  const focus = useDerived((s) => s.focus === which)
  const unmet = useDerived((s) => meet && !s.met.includes(which))
  return (
    <div className={`panel c1-der ${lost ? 'is-lost' : ''} ${pulsing ? 'is-pulse' : ''} ${op?.type === 'rebuild' && op.which === which ? 'is-rebuild' : ''} ${focus ? 'is-focus' : ''} ${unmet ? 'is-unmet' : ''}`}>
      <div className="panel-h c1-der-h">
        <span className="panel-t">{title}</span><span className="panel-sub">{sub}</span><Badge which={which} />
      </div>
      <div className="c1-der-body">
        {lost ? <div className="c1-der-gone mono">✕ dropped</div> : children}
      </div>
    </div>
  )
}

function CacheBody() {
  const s = useDerived()
  const d = drift(s)
  return (
    <div className="c1-kvs">
      {Object.entries(s.cache || {}).map(([id, r]) => (
        <div key={id} className={`c1-kvc mono ${d.cache.includes(+id) ? 'is-stale' : ''} ${s.op?.type === 'read' && s.op.step === 'cache' && s.op.id === +id ? 'is-hit' : ''}`}>
          <span className="c1-dim">{id}</span><span>{r.name}</span><b>${r.price}</b>
        </div>
      ))}
    </div>
  )
}

function IndexBody() {
  const index = useDerived((s) => s.index)
  const op = useDerived((s) => s.op)
  return (
    <div className="c1-words">
      {Object.entries(index || {}).map(([w, ids]) => (
        <span key={w} className={`c1-word mono ${op?.type === 'read' && op.word === w ? 'is-hit' : ''}`}><b>{w}</b>{ids.join(' ')}</span>
      ))}
    </div>
  )
}

function StatsBody() {
  const stats = useDerived((s) => s.stats)
  if (!stats) return null
  return (
    <div className="c1-stats mono">
      <div><span>products</span><b>{stats.count}</b></div>
      <div><span>avg price</span><b>${stats.avg}</b></div>
      <div><span>max price</span><b>${stats.max}</b></div>
    </div>
  )
}

function Meters() {
  const s = useDerived()
  const d = drift(s)
  const inSync = s.lost.source ? 0 : TARGETS.filter((t) => !s.lost[t] && !(t === 'cache' ? d.cache.length : d[t])).length
  return (
    <div className="meters">
      <div className={`meter ${s.lost.source ? 'is-cost' : ''}`}><div className="meter-l">source of truth</div><div className="meter-n">{s.lost.source ? '✕' : s.source.length}<small> {s.lost.source ? 'lost' : 'facts'}</small></div><div className="meter-s">{s.lost.source ? 'the only full copy' : 'authoritative'}</div></div>
      <div className={`meter ${inSync === 3 ? 'is-fast' : 'is-cost'}`}><div className="meter-l">derived in sync</div><div className="meter-n">{inSync}<small> of 3</small></div><div className="meter-s">{inSync === 3 ? 'all agree with source' : 'some disagree or are missing'}</div></div>
      <div className={`meter ${d.total ? 'is-cost' : ''}`}><div className="meter-l">stale values</div><div className="meter-n">{d.total}</div><div className="meter-s">copies that disagree with source</div></div>
    </div>
  )
}

// show.only === 'source': the first step is about the original, so the copies step back.
// show.meet: copies the learner hasn't looked at yet stay dimmed.
export default function Ch1DerivedStage({ show = {} }) {
  const term = useDerived((s) => s.term)
  return (
    <div className="stage c1-root">
      <div className={`stage-top c1-der-top ${show.only === 'source' ? 'is-only-source' : ''}`}>
        <Source />
        <Fan />
        <div className="c1-der-col">
          <Derived which="cache" title="Cache" sub="derived · popular items only" meet={show.meet}><CacheBody /></Derived>
          <Derived which="index" title="Search index" sub="derived · word → ids" meet={show.meet}><IndexBody /></Derived>
          <Derived which="stats" title="Analytics" sub="derived · summary" meet={show.meet}><StatsBody /></Derived>
        </div>
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters />
      </div>
    </div>
  )
}
