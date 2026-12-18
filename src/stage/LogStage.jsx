// The live view of the simplest database: RAM (hash map) ↔ DISK (append-only log).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useDB } from '../sim/logdb'
import { useHint } from '../lesson/hint'
import './Stage.css'

const CARD_LIMIT = 36 // above this many records the tape switches to dense (canvas) mode
export const tapeLayout = { cols: 1, cell: 8, gap: 2, pad: 0 }

/* ───────────── DISK: card mode ───────────── */
function CardTape() {
  const records = useDB((s) => s.records)
  const op = useDB((s) => s.op)
  const ram = useDB((s) => s.ram)
  // A record is stale once a later line holds the same key (the last occurrence wins).
  const newest = useMemo(() => {
    const m = {}
    for (const r of records) m[r.key] = r
    return m
  }, [records])

  const stateOf = (r) => {
    if (!op) return ''
    if (op.type === 'scan' || op.type === 'scanDone') {
      const cls = []
      if (r.i < op.pos) cls.push('is-scanned')
      if (op.type === 'scan' && r.i === op.pos) cls.push('is-beam')
      if (r.key === op.key && r.i <= op.pos) cls.push('is-match')
      if (op.type === 'scanDone' && r.i === op.lastMatch) cls.push('is-found')
      if (op.type === 'scan' && r.i === op.lastMatch) cls.push('is-best')
      return cls.join(' ')
    }
    if (op.type === 'jumpDone' && r.i === op.target) return 'is-found'
    if (op.type === 'rebuild' && r.i <= op.pos) return 'is-indexed' + (r.i === op.pos ? ' is-beam' : '')
    return ''
  }

  return (
    <div className={`tape ${records.length <= 8 ? 'tape-lg' : records.length <= 20 ? 'tape-md' : ''} ${ram === 'wiped' ? 'is-shaken' : ''}`}>
      <AnimatePresence initial={false}>
        {records.map((r) => {
          const newer = newest[r.key] !== r ? newest[r.key] : null
          return (
            <motion.div
              key={r.i}
              data-rec={r.i}
              layout
              className={`rec ${newer ? 'is-stale' : ''} ${stateOf(r)}`}
              title={newer ? `Shadowed by the newer ${r.key} at @${newer.offset}` : undefined}
              initial={{ opacity: 0, y: -34, scale: 0.6, filter: 'brightness(3)' }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: 'brightness(1)' }}
              transition={{ type: 'spring', stiffness: 380, damping: 26 }}
            >
              <span className="rec-off">@{r.offset}</span>
              <span className="rec-k">{r.key}</span>
              <span className="rec-c">,</span>
              <span className="rec-v">{r.value}</span>
              <span className="rec-nl">\n</span>
            </motion.div>
          )
        })}
      </AnimatePresence>
      <motion.div layout className="eof" aria-hidden>
        <span className="eof-caret" />
        <span>EOF</span>
      </motion.div>
    </div>
  )
}

/* ───────────── DISK: dense mode (canvas, thousands of records) ───────────── */
// Draws only while something is moving (a scan, a rebuild, a bulk pour, a crash, a fresh hit),
// then stops. The backing store is sized once per resize, colours come from the CSS tokens,
// and reduced motion keeps the scan sweep (it is the lesson) but drops pulses, shakes and pours.
const rgba = (hex, a) => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16)
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}
function DenseTape() {
  const wrap = useRef(null)
  const cv = useRef(null)
  const [size, setSize] = useState({ w: 600, h: 300 })

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }))
    ro.observe(wrap.current)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const c = cv.current
    const ctx = c.getContext('2d')
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const W = size.w, H = size.h
    c.width = W * dpr; c.height = H * dpr
    c.style.width = W + 'px'; c.style.height = H + 'px'
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const css = getComputedStyle(document.documentElement)
    const tok = (name) => css.getPropertyValue(name).trim()
    const C = { cyan: tok('--cyan'), amber: tok('--amber'), violet: tok('--violet'), line: tok('--line-3'), text: tok('--text') }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const PULSE_MS = 1500
    let raf = 0

    const moving = (op) => {
      if (!op) return false
      if (op.type === 'scan' || op.type === 'rebuild') return true
      if (op.type === 'crash') return !reduce && Date.now() - op.t < 700
      if (op.type === 'bulk') return !reduce && Date.now() - op.t < (useDB.getState().records.length - op.from) * 0.55 + 300
      if (op.type === 'scanDone' || op.type === 'jumpDone') return !reduce && Date.now() - (op.at || 0) < PULSE_MS
      return false
    }

    const draw = () => {
      raf = 0
      const { records, op, ram } = useDB.getState()
      const n = records.length
      // choose a cell size so the whole file fits the panel
      const gap = 2
      let cell = 18
      for (; cell > 3; cell--) {
        const cols = Math.floor((W + gap) / (cell + gap))
        if (Math.ceil(n / cols) * (cell + gap) <= H) break
      }
      const cols = Math.max(1, Math.floor((W + gap) / (cell + gap)))
      Object.assign(tapeLayout, { cols, cell, gap })
      ctx.clearRect(0, 0, W, H)

      const now = performance.now()
      const shake = op?.type === 'crash' && !reduce ? Math.sin(now / 18) * 3 * Math.max(0, 1 - (Date.now() - op.t) / 700) : 0
      const fresh = (op?.type === 'scanDone' || op?.type === 'jumpDone') && !reduce && Date.now() - (op.at || 0) < PULSE_MS
      const pulse = fresh ? 0.5 + 0.5 * Math.sin(now / 160) : 0.5
      const base = rgba(C.line, 0.55)

      for (let i = 0; i < n; i++) {
        const x = (i % cols) * (cell + gap) + shake
        const y = Math.floor(i / cols) * (cell + gap)
        let fill = base
        // pouring-in animation for freshly bulk-loaded records (writes: amber)
        if (op?.type === 'bulk' && i >= op.from && !reduce) {
          const age = Date.now() - op.t - (i - op.from) * 0.55
          if (age < 0) continue
          if (age < 260) fill = rgba(C.amber, 0.35 + 0.65 * (1 - age / 260))
        }
        if (op && (op.type === 'scan' || op.type === 'scanDone')) {
          if (i <= op.pos) fill = rgba(C.cyan, 0.22)
          if (records[i].key === op.key && i <= op.pos) fill = rgba(C.cyan, 0.85) // a match is a read result: cyan
        }
        if (op?.type === 'rebuild' && i <= op.pos) fill = rgba(C.violet, 0.45)
        if (ram === 'wiped') fill = rgba(C.line, 0.35)
        ctx.fillStyle = fill
        ctx.fillRect(x, y, cell, cell)
      }
      // beam
      if (op && (op.type === 'scan' || op.type === 'rebuild')) {
        const i = op.pos
        const x = (i % cols) * (cell + gap), y = Math.floor(i / cols) * (cell + gap)
        ctx.fillStyle = rgba(C.cyan, 0.10)
        ctx.fillRect(0, y - 1, W, cell + 2)
        if (!reduce) { ctx.shadowColor = op.type === 'scan' ? C.cyan : C.violet; ctx.shadowBlur = 14 }
        ctx.fillStyle = C.text
        ctx.fillRect(x - 1, y - 1, cell + 2, cell + 2)
        ctx.shadowBlur = 0
      }
      // found record: pulses briefly, then holds a still ring
      const found = op?.type === 'scanDone' ? op.lastMatch : op?.type === 'jumpDone' ? op.target : null
      if (found != null) {
        const x = (found % cols) * (cell + gap), y = Math.floor(found / cols) * (cell + gap)
        if (fresh) { ctx.shadowColor = C.cyan; ctx.shadowBlur = 10 + 14 * pulse }
        ctx.fillStyle = C.cyan
        ctx.fillRect(x - 1, y - 1, cell + 2, cell + 2)
        ctx.shadowBlur = 0
        ctx.lineWidth = 2
        ctx.strokeStyle = fresh ? rgba(C.cyan, 0.6 * (1 - pulse)) : rgba(C.cyan, 0.7)
        const g = fresh ? 4 + pulse * 4 : 4
        ctx.strokeRect(x - g, y - g, cell + 2 * g, cell + 2 * g)
      }
      // one extra frame after a pulse or shake ends, so the resting frame is the still one
      if (moving(op) || fresh || shake) raf = requestAnimationFrame(draw)
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(draw) }
    kick()
    const unsub = useDB.subscribe(kick)
    return () => { unsub(); cancelAnimationFrame(raf) }
  }, [size])

  return (
    <div ref={wrap} className="dense">
      <canvas ref={cv} data-dense />
    </div>
  )
}

/* ───────────── RAM: the hash map ───────────── */
function RamPanel() {
  const index = useDB((s) => s.index)
  const indexOn = useDB((s) => s.indexOn)
  const ram = useDB((s) => s.ram)
  const op = useDB((s) => s.op)
  const records = useDB((s) => s.records)
  const lastWrite = useDB((s) => s.lastWrite)
  const recovery = useDB((s) => s.recovery)

  const keys = Object.keys(index)
  const rows = useMemo(() => {
    const pri = [op?.key, '42', '7', '13', '99'].filter((k, i, a) => k && index[k] && a.indexOf(k) === i)
    const recent = keys.filter((k) => !pri.includes(k)).sort((a, b) => index[b].i - index[a].i)
    return [...pri, ...recent].slice(0, 7)
  }, [index, op?.key]) // eslint-disable-line

  // Honest size: each entry holds the key's bytes plus an 8-byte offset (hash-table overhead ignored).
  const memKB = useMemo(() => keys.reduce((b, k) => b + k.length + 8, 0) / 1024, [index]) // eslint-disable-line
  const wrote = op?.type === 'set' && indexOn && ram === 'ok' && lastWrite?.key === op.key ? lastWrite : null

  return (
    <div className={`panel ram ram-${ram}`}>
      <div className="panel-h">
        <span className="chip chip-violet">RAM</span>
        <span className="panel-t">hash map</span>
        <span className="panel-sub">key → byte offset</span>
      </div>
      <div className="ram-body">
        {ram === 'wiped' && (
          <div className="ram-wiped">
            <div className="static" />
            <div className="ram-wiped-t">Memory lost</div>
            <div className="ram-wiped-s">the map lived only in RAM</div>
          </div>
        )}
        {ram !== 'wiped' && !indexOn && <div className="ram-empty">empty: no index yet</div>}
        {ram !== 'wiped' && indexOn && (
          <>
              {rows.map((k) => (
                <motion.div
                  key={k}
                  data-ram-key={k}
                  className={`ram-row ${(op?.type === 'jump' || op?.type === 'jumpDone') && op.key === k ? 'is-hot' : ''} ${wrote?.key === k ? 'is-write' : ''}`}
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                >
                  <span className="ram-k">{k}</span>
                  <span className="ram-arrow">→</span>
                  <span className="ram-v">byte {index[k].offset.toLocaleString()}</span>
                </motion.div>
              ))}
            {keys.length > rows.length && <div className="ram-more">+ {(keys.length - rows.length).toLocaleString()} more keys</div>}
            {(op?.type === 'jump' || op?.type === 'jumpDone') && !index[op.key] && (
              <div className="ram-miss">no entry for “{op.key}”</div>
            )}
          </>
        )}
      </div>
      <div className="ram-foot">
        <div className="membar"><div style={{ width: `${Math.min(100, (keys.length / Math.max(records.length, 1)) * 100)}%` }} /></div>
        <span className="ram-size">
          {keys.length.toLocaleString()} keys · ≈{memKB.toFixed(1)} KB
          {wrote && <b key={wrote.t} className="ram-delta">{wrote.newKey ? '+1 key' : `${wrote.key} re-pointed`}</b>}
        </span>
        <span className="ram-unit">each entry: key + 8-byte offset</span>
        {recovery && (
          <span className={`ram-recovery ${recovery.done ? 'is-done' : ''}`}>
            {recovery.done
              ? `last recovery: scanned all ${recovery.of.toLocaleString()} records`
              : `recovering: scanned ${recovery.records.toLocaleString()} of ${recovery.of.toLocaleString()} records`}
          </span>
        )}
      </div>
    </div>
  )
}

/* ───────────── the laser: RAM row → exact record ───────────── */
function Laser({ host }) {
  const op = useDB((s) => s.op)
  const [geo, setGeo] = useState(null)

  useLayoutEffect(() => {
    if (!op || (op.type !== 'jump' && op.type !== 'jumpDone') || op.target == null) {
      if (op?.type !== 'jumpDone') setGeo(null)
      return
    }
    const measure = () => {
      const h = host.current?.getBoundingClientRect()
      const from = host.current?.querySelector(`[data-ram-key="${op.key}"]`)?.getBoundingClientRect()
      let to = host.current?.querySelector(`[data-rec="${op.target}"]`)?.getBoundingClientRect()
      if (!to) {
        const c = host.current?.querySelector('[data-dense]')?.getBoundingClientRect()
        if (c) {
          const { cols, cell, gap } = tapeLayout
          const x = c.left + (op.target % cols) * (cell + gap) + cell / 2
          const y = c.top + Math.floor(op.target / cols) * (cell + gap) + cell / 2
          to = { left: x, top: y, width: 0, height: 0 }
        }
      }
      if (!h || !from || !to) return setGeo(null)
      const head = host.current?.querySelector('.disk .panel-h')?.getBoundingClientRect()
      setGeo({
        x1: from.right - h.left, y1: from.top + from.height / 2 - h.top,
        x2: to.left + to.width / 2 - h.left, y2: to.top + to.height / 2 - h.top,
        floor: head ? head.bottom - h.top + 8 : 0,
      })
    }
    measure()
    const id = setTimeout(measure, 380) // after layout animations settle
    return () => clearTimeout(id)
  }, [op?.t, op?.type]) // eslint-disable-line

  const showing = geo && op && (op.type === 'jump' || op.type === 'jumpDone')
  const d = geo && `M ${geo.x1} ${geo.y1} C ${geo.x1 + 120} ${geo.y1}, ${geo.x2 - 40} ${Math.max(geo.y2 - 120, geo.floor)}, ${geo.x2} ${geo.y2}`
  return (
    <svg className="laser" aria-hidden>
      <defs>
        <filter id="lz" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <AnimatePresence>
        {showing && (
          <motion.g key={op.t} initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.6 } }} filter="url(#lz)">
            <motion.path d={d} fill="none" style={{ stroke: 'var(--cyan)' }} strokeWidth="2" strokeLinecap="round"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }} />
            <motion.circle r="4"
              initial={{ offsetDistance: '0%' }} animate={{ offsetDistance: '100%' }}
              style={{ offsetPath: `path("${d}")`, fill: 'var(--text)' }} transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }} />
            <circle cx={geo.x1} cy={geo.y1} r="3" style={{ fill: 'var(--violet)' }} />
          </motion.g>
        )}
      </AnimatePresence>
    </svg>
  )
}

/* ───────────── meters ───────────── */
function Meters() {
  const n = useDB((s) => s.records.length)
  const bytes = useDB((s) => s.bytes)
  const lastRead = useDB((s) => s.lastRead)
  const lastWrite = useDB((s) => s.lastWrite)
  const op = useDB((s) => s.op)
  const liveSteps = op?.type === 'scan' ? op.pos + 1 : null
  const steps = liveSteps ?? lastRead?.steps
  const scan = liveSteps != null || lastRead?.mode === 'scan'

  return (
    <div className="meters">
      <div className="meter">
        <div className="meter-l">on disk</div>
        <div className="meter-n">{n.toLocaleString()}<small> records</small></div>
        <div className="meter-s">{bytes < 2048 ? `${bytes} bytes` : `${(bytes / 1024).toFixed(1)} KB`}</div>
      </div>
      <div className={`meter ${steps == null ? '' : scan ? 'is-cost' : 'is-fast'}`}>
        <div className="meter-l">last read touched</div>
        <div className="meter-n">{steps == null ? '—' : steps.toLocaleString()}<small> {steps === 1 ? 'record' : 'records'}</small></div>
        <div className="meter-bar"><div style={{ width: steps == null ? 0 : `${Math.max(1.5, (steps / Math.max(n, 1)) * 100)}%` }} /></div>
      </div>
      <div className={`meter ${lastWrite?.ops === 2 ? 'is-warn' : ''}`}>
        <div className="meter-l">last write cost</div>
        <div className="meter-n">{lastWrite ? lastWrite.ops : '—'}<small> {lastWrite?.ops === 2 ? 'ops' : 'op'}</small></div>
        <div className="meter-s">{!lastWrite ? 'no writes yet' : lastWrite.ops === 2 ? 'append + update map' : 'append only'}</div>
      </div>
    </div>
  )
}

/* ───────────── terminal ───────────── */
// Shared by every stage. Fixed height with internal scroll, so the stage never jumps as output
// grows; long lines wrap; the newest line is always scrolled into view.
export function Terminal({ term }) {
  const hint = useHint((s) => s.cmd)
  const body = useRef(null)
  const last = term[term.length - 1]?.id
  useLayoutEffect(() => {
    const el = body.current
    if (el) el.scrollTop = el.scrollHeight
  }, [last])
  return (
    <div className="term">
      <div className="term-h"><i /><i /><i /><span>shell</span></div>
      <div className="term-b" ref={body} role="log" aria-label="Shell output" tabIndex={0}>
        {term.length === 0 && <div className="term-dim">{hint ? `# try: ${hint}` : '# nothing run yet'}</div>}
        <AnimatePresence initial={false}>
          {term.slice(-12).map((l) => (
            <motion.div key={l.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              onAnimationStart={() => { const el = body.current; if (el) el.scrollTop = el.scrollHeight }} className="term-l">
              <div><span className="term-p">$</span> {l.cmd}</div>
              <div className={`term-o term-${l.tone}`}>{l.out}</div>
            </motion.div>
          ))}
        </AnimatePresence>
        <div><span className="term-p">$</span> <span className="term-caret" /></div>
      </div>
    </div>
  )
}

export default function LogStage({ show = {} }) {
  const host = useRef(null)
  const term = useDB((s) => s.term)
  const n = useDB((s) => s.records.length)
  const bytes = useDB((s) => s.bytes)
  const busy = useDB((s) => s.busy)
  const op = useDB((s) => s.op)

  return (
    <div className="stage" ref={host}>
      <div className={`stage-top ${show.ram ? 'has-ram' : ''}`}>
        <AnimatePresence>
          {show.ram && (
            <motion.div className="ram-wrap" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
              <RamPanel />
            </motion.div>
          )}
        </AnimatePresence>
        <motion.div layout className="panel disk">
          <div className="panel-h">
            <span className="chip chip-amber">DISK</span>
            <span className="panel-t mono">database.log</span>
            <span className="panel-sub">{n.toLocaleString()} lines · {bytes.toLocaleString()} bytes · append-only</span>
            {busy && op?.type === 'scan' && <span className="scanning ch4-live">scanning<b>…</b></span>}
            {n > CARD_LIMIT && op?.type === 'scanDone' && op.lastMatch != null && op.lastMatch < n - 1 && (
              <span className="scan-note">found at record {(op.lastMatch + 1).toLocaleString()} · still read {(n - 1 - op.lastMatch).toLocaleString()} more to be sure</span>
            )}
          </div>
          <div className="disk-body">
            {n === 0 && (
              <div className="disk-empty">
                <div className="de-file mono">
                  <div className="de-row"><span className="de-ln">1</span><span className="eof-caret" /></div>
                </div>
                <div className="de-t">An empty file.</div>
                <div className="de-s mono">0 bytes · every write will land at the end</div>
              </div>
            )}
            {n > 0 && (n <= CARD_LIMIT ? <CardTape /> : <DenseTape />)}
          </div>
        </motion.div>
      </div>
      {(show.meters || show.terminal) && (
        <div className="stage-bottom">
          {show.terminal && <Terminal term={term} />}
          {show.meters && <Meters />}
        </div>
      )}
      <Laser host={host} />
    </div>
  )
}
