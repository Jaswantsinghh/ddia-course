// Stage for lesson 4.3: Bloom filters.
//   mode 'filter': one 16-bit filter drawn in SVG; hash beams from the key to its bits.
//   mode 'lsm':    five segments, each with a tiny filter in RAM; reads skip segments.
//   mode 'tune':   false-positive curve vs bits per key + a 1,000-lookup experiment.
//   mode 'tiers':  size-tiered vs leveled compaction diagrams.
import { motion, AnimatePresence } from 'framer-motion'
import { useBloom, M, K, SEG_M, KEY_COLORS, positions, theoryFP, bestK } from '../sim/bloom'
import { Terminal } from './LogStage'
import './Stage.css'
import './LsmStage.css'
import './BloomStage.css'

const spring = { type: 'spring', stiffness: 240, damping: 26 }

/* ───────────────────────── mode: filter ───────────────────────── */
const VW = 1000, CELL = 52, GAP = 8, X0 = (VW - (M * (CELL + GAP) - GAP)) / 2
const cx = (i) => X0 + i * (CELL + GAP) + CELL / 2
const HX = [300, 500, 700], KY = 46, HY = 150, BY = 262

function FilterDiagram() {
  const bits = useBloom((s) => s.bits)
  const op = useBloom((s) => s.op)
  const key = op?.key
  const pos = op?.pos || []
  const isAdd = op?.type === 'add' || op?.type === 'added'
  const reached = op ? (op.type === 'add' || op.type === 'check' ? op.step + 1 : pos.length) : 0
  const tone = isAdd ? 'amber' : op?.type === 'no' ? 'mint' : op?.type === 'fp' ? 'rose' : 'cyan'
  const col = { amber: '#ffb547', cyan: '#5ee6ff', mint: '#6dffb3', rose: '#ff5d8f' }[tone]

  return (
    <svg className="bl-svg" viewBox={`0 0 ${VW} 360`} preserveAspectRatio="xMidYMid meet">
      <defs>
        <filter id="bl-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>

      {/* beams */}
      {key && pos.slice(0, reached).map((p, i) => {
        const zero = op.type === 'no' && op.zeroAt === p
        return (
          <g key={key + op.type.slice(0, 3) + i}>
            <motion.path d={`M ${VW / 2} ${KY + 20} C ${VW / 2} ${HY - 40}, ${HX[i]} ${HY - 60}, ${HX[i]} ${HY - 22}`}
              stroke={col} strokeWidth="2" fill="none" opacity=".9"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.28 }} />
            <motion.path d={`M ${HX[i]} ${HY + 22} C ${HX[i]} ${HY + 70}, ${cx(p)} ${BY - 70}, ${cx(p)} ${BY - 14}`}
              stroke={zero ? '#ff5d8f' : col} strokeWidth="2" fill="none" strokeDasharray={zero ? '5 5' : 'none'}
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.34, delay: 0.18 }} />
          </g>
        )
      })}

      {/* key pill */}
      <AnimatePresence mode="wait">
        {key ? (
          <motion.g key={key + isAdd} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <rect x={VW / 2 - 90} y={KY - 22} width="180" height="44" rx="12" fill="#0f1d33" stroke={col} strokeWidth="1.5" />
            <text x={VW / 2 - 74} y={KY + 5} className="bl-verb">{isAdd ? 'add' : 'check'}</text>
            <text x={VW / 2 + 18} y={KY + 7} className="bl-key" textAnchor="middle" fill={col}>{key}</text>
          </motion.g>
        ) : (
          <motion.text key="idle" x={VW / 2} y={KY + 6} textAnchor="middle" className="bl-idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>an empty filter: every bit is 0</motion.text>
        )}
      </AnimatePresence>

      {/* hash functions */}
      {HX.map((x, i) => {
        const lit = key && i < reached
        return (
          <g key={i}>
            <rect x={x - 46} y={HY - 22} width="92" height="44" rx="22" className={`bl-hash ${lit ? 'is-lit' : ''}`} style={lit ? { stroke: col } : null} />
            <text x={x - 22} y={HY + 5} className="bl-hname">h{['₁', '₂', '₃'][i]}</text>
            <text x={x + 20} y={HY + 6} className="bl-hout" textAnchor="middle" fill={lit ? col : '#2a4a7a'}>{lit ? pos[i] : '·'}</text>
          </g>
        )
      })}

      {/* bit array */}
      {bits.map((who, i) => {
        const on = who.length > 0
        const target = key && pos.slice(0, reached).includes(i)
        let cls = on ? 'is-on' : ''
        if (target) cls += op.type === 'no' && op.zeroAt === i ? ' is-zero' : op.type === 'fp' ? ' is-fp' : isAdd ? ' is-write' : ' is-probe'
        return (
          <g key={i}>
            <rect x={cx(i) - CELL / 2} y={BY - 12} width={CELL} height={64} rx="9" className={`bl-bit ${cls} ${target ? 'is-target' : ''}`} />
            <text x={cx(i)} y={BY + 30} textAnchor="middle" className={`bl-bitv ${on ? 'is-on' : ''}`}>{on ? 1 : 0}</text>
            <text x={cx(i)} y={BY + 76} textAnchor="middle" className="bl-idx">{i}</text>
            {/* who set this bit */}
            {who.map((k, j) => (
              <motion.circle key={k} cx={cx(i) - (who.length - 1) * 6 + j * 12} cy={BY - 26} r="4.5" fill={KEY_COLORS[k] || '#9fb0cc'}
                initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring} />
            ))}
            {op?.type === 'no' && op.zeroAt === i && <text x={cx(i)} y={BY - 22} textAnchor="middle" className="bl-x">✕</text>}
          </g>
        )
      })}
    </svg>
  )
}

function KeyLegend() {
  const keys = useBloom((s) => s.keys)
  if (!keys.length) return null
  return <span className="bl-legend-keys mono">{keys.map((k) => <span key={k}><i style={{ background: KEY_COLORS[k] }} />{k}</span>)}</span>
}

function Verdict() {
  const op = useBloom((s) => s.op)
  const map = {
    no: ['mint', 'DEFINITELY NOT', 'a 0 bit means no key ever set it'],
    maybe: ['amber', 'MAYBE…', 'every bit is 1, so we must open the file'],
    verify: ['amber', 'OPENING FILE', 'reading the SSTable from disk'],
    present: ['cyan', 'FOUND', 'the filter was right: it is in the file'],
    fp: ['rose', 'FALSE POSITIVE', 'the bits were set by other keys'],
  }
  const v = op && map[op.type]
  return (
    <AnimatePresence>
      {v && (
        <motion.div key={op.type + op.key} className={`bl-verdict bl-v-${v[0]}`} initial={{ opacity: 0, scale: 0.9, y: -6 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring}>
          <b>{v[1]}</b><span>{v[2]}</span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function FileStrip() {
  const keys = useBloom((s) => s.keys)
  const op = useBloom((s) => s.op)
  const opened = op && ['verify', 'present', 'fp'].includes(op.type)
  return (
    <div className={`panel disk bl-file ${opened ? 'is-open' : ''} ${op?.type === 'fp' ? 'is-fp' : ''}`}>
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span><span className="panel-t mono">fruits.sst</span>
        <span className="panel-sub">the data the filter summarises</span>
        <span className={`bl-io mono ${opened ? 'is-on' : ''}`}>{opened ? '● disk read' : '○ file untouched'}</span>
      </div>
      <div className="bl-file-body">
        {keys.length === 0 && <span className="bl-file-empty mono">empty</span>}
        {keys.map((k) => (
          <motion.div key={k} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className={`kv kv-static bl-fk ${op?.type === 'present' && op.key === k ? 'is-found' : ''} ${op?.type === 'verify' ? 'is-beam' : ''}`}>
            <span className="bl-dot" style={{ background: KEY_COLORS[k] }} /><span className="kv-k">{k}</span>
          </motion.div>
        ))}
        {op?.type === 'fp' && <span className="bl-notthere mono">no “{op.key}” in here</span>}
      </div>
    </div>
  )
}

function FilterMeters() {
  const bits = useBloom((s) => s.bits)
  const stats = useBloom((s) => s.stats)
  const keys = useBloom((s) => s.keys)
  const set = bits.filter((b) => b.length).length
  return (
    <div className="meters">
      <div className="meter"><div className="meter-l">bits set</div><div className="meter-n">{set}<small> / {M}</small></div><div className="meter-s">{keys.length} keys × {K} hashes</div></div>
      <div className={`meter ${stats.nos ? 'is-fast' : ''}`}><div className="meter-l">answered without disk</div><div className="meter-n">{stats.nos}</div><div className="meter-s">“definitely not”</div></div>
      <div className={`meter ${stats.fps ? 'is-cost' : ''}`}><div className="meter-l">false positives</div><div className="meter-n">{stats.fps}</div><div className="meter-s">{stats.fps ? 'wasted one file read' : 'none yet'}</div></div>
    </div>
  )
}

/* ───────────────────────── mode: lsm ───────────────────────── */
function MiniFilter({ bits, probe, verdict }) {
  return (
    <div className={`bl-mini ${verdict ? 'is-' + verdict : ''}`}>
      {Array.from({ length: SEG_M }, (_, i) => (
        <span key={i} className={`${bits.includes(i) ? 'is-on' : ''} ${probe?.includes(i) ? (bits.includes(i) ? 'is-hit' : 'is-zero') : ''}`} />
      ))}
    </div>
  )
}

function LsmView() {
  const segs = useBloom((s) => s.segs)
  const filtersOn = useBloom((s) => s.filtersOn)
  const op = useBloom((s) => s.op)
  const toggle = useBloom((s) => s.toggleFilters)
  const busy = useBloom((s) => s.busy)
  const live = op?.type === 'lsm' ? op : null
  const done = op?.type === 'lsmDone' ? op : null
  const trail = live ? live.trail : done ? done.trail : []

  return (
    <div className="panel disk bl-lsm">
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span><span className="panel-t">5 SSTables</span>
        <span className="panel-sub">newest → oldest · each with a {SEG_M}-bit filter in RAM</span>
        <button className={`bl-toggle ${filtersOn ? 'is-on' : ''}`} onClick={() => toggle(!filtersOn)} disabled={busy} aria-pressed={filtersOn}>
          <span className="bl-toggle-k" /> <span className="mono">bloom filters {filtersOn ? 'ON' : 'OFF'}</span>
        </button>
      </div>
      <div className="bl-lsm-row">
        {segs.map((sg, i) => {
          const t = trail[i]
          const here = live && live.at === i
          const filterPhase = here && live.phase === 'filter'
          const diskPhase = here && live.phase === 'disk'
          const hitKey = t === 'hit' ? (live || done).key : null
          const pos = (live || done) ? positions((live || done).key, SEG_M, K) : null
          const fVerdict = t === 'skip' ? 'no' : (t === 'fp' || t === 'hit') && filtersOn ? 'maybe' : null
          return (
            <div key={sg.id} className={`bl-col ${t ? 'is-' + t : ''} ${here ? 'is-here' : ''}`}>
              <div className={`bl-fbox ${filtersOn ? '' : 'is-off'} ${filterPhase ? 'is-probing' : ''}`}>
                <div className="bl-fbox-h mono"><span className="chip chip-violet">RAM</span> filter #{sg.id}</div>
                <MiniFilter bits={sg.bits} probe={filtersOn && (filterPhase || t) ? pos : null} verdict={fVerdict} />
                <div className="bl-fbox-v mono">
                  {!filtersOn ? 'off' : t === 'skip' ? '✓ definitely not: skip' : fVerdict === 'maybe' ? 'maybe: open file' : filterPhase ? 'checking bits…' : ' '}
                </div>
              </div>
              <motion.div className={`seg bl-seg ${diskPhase ? 'is-reading' : ''}`} animate={t === 'skip' ? { opacity: 0.32, scale: 0.97 } : { opacity: 1, scale: 1 }} transition={spring}>
                <div className="seg-h mono"><b>#{sg.id}</b><span>{i === 0 ? 'newest' : i === segs.length - 1 ? 'oldest' : ''}</span></div>
                <div className="seg-rows">
                  {sg.keys.map((k) => <div key={k} className={`kv bl-k ${hitKey === k ? 'is-found' : ''} ${diskPhase ? 'is-scan' : ''}`}><span className="kv-k">{k}</span></div>)}
                </div>
                <div className="bl-seg-tag mono">
                  {diskPhase ? '● reading from disk' : t === 'skip' ? 'never touched' : t === 'fp' ? '✕ false positive' : t === 'read-miss' ? '✕ read, not here' : t === 'hit' ? '✓ found' : ''}
                </div>
              </motion.div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function LsmMeters() {
  const stats = useBloom((s) => s.stats)
  const op = useBloom((s) => s.op)
  const filtersOn = useBloom((s) => s.filtersOn)
  const last = stats.lsmReads[stats.lsmReads.length - 1]
  const liveDisk = op?.type === 'lsm' ? op.trail.filter((t) => t !== 'skip').length + (op.phase === 'disk' ? 1 : 0) : null
  const disk = liveDisk ?? last?.disk
  return (
    <div className="meters">
      <div className={`meter ${disk == null ? '' : disk > 2 ? 'is-cost' : 'is-fast'}`}>
        <div className="meter-l">disk reads, last get</div><div className="meter-n">{disk ?? '—'}<small> of 5 files</small></div>
        <div className="meter-s">{last ? `${last.key} · filters ${last.filtersOn ? 'on' : 'off'}` : 'no reads yet'}</div>
      </div>
      <div className={`meter ${stats.skips ? 'is-fast' : ''}`}><div className="meter-l">files skipped</div><div className="meter-n">{stats.skips}</div><div className="meter-s">by a “definitely not”</div></div>
      <div className="meter"><div className="meter-l">filter memory</div><div className="meter-n">{(5 * SEG_M) / 8}<small> bytes</small></div><div className="meter-s">{filtersOn ? 'consulted on every read' : 'sitting idle'}</div></div>
    </div>
  )
}

/* ───────────────────────── mode: tune ───────────────────────── */
const CW = 520, CH = 300, PL = 54, PR = 16, PT = 16, PB = 40
const bx = (b) => PL + ((b - 1) / 15) * (CW - PL - PR)
const LOGMIN = -4 // 0.01%
const by = (p) => PT + (Math.log10(Math.max(p, 1e-4)) / LOGMIN) * (CH - PT - PB)

function TuneChart() {
  const bpk = useBloom((s) => s.bpk)
  const trials = useBloom((s) => s.trials)
  const setBpk = useBloom((s) => s.setBpk)
  const busy = useBloom((s) => s.busy)
  const pts = Array.from({ length: 151 }, (_, i) => 1 + i / 10).map((b) => [bx(b), by(theoryFP(b, bestK(b)))])
  const d = 'M ' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L ')
  const p = theoryFP(bpk, bestK(bpk))
  return (
    <div className="panel bl-tune">
      <div className="panel-h"><span className="chip chip-cyan">MODEL</span><span className="panel-t">false-positive rate vs bits per key</span><span className="panel-sub">hashes chosen optimally</span></div>
      <svg className="bl-chart" viewBox={`0 0 ${CW} ${CH}`}>
        {[0, -1, -2, -3, -4].map((e) => (
          <g key={e}>
            <line x1={PL} x2={CW - PR} y1={by(10 ** e)} y2={by(10 ** e)} className="bl-grid" />
            <text x={PL - 8} y={by(10 ** e) + 4} textAnchor="end" className="bl-ax">{['100%', '10%', '1%', '0.1%', '0.01%'][-e]}</text>
          </g>
        ))}
        {[1, 4, 8, 10, 12, 16].map((b) => <text key={b} x={bx(b)} y={CH - PB + 18} textAnchor="middle" className="bl-ax">{b}</text>)}
        <text x={(CW + PL) / 2} y={CH - 4} textAnchor="middle" className="bl-ax">bits per key</text>
        <rect x={bx(10) - 2} y={by(0.01) - 2} width="4" height="4" fill="none" />
        <line x1={PL} x2={CW - PR} y1={by(0.01)} y2={by(0.01)} className="bl-target" />
        <text x={CW - PR - 4} y={by(0.01) - 6} textAnchor="end" className="bl-target-t">1% target</text>
        <path d={d} className="bl-curve" />
        <motion.line x1={bx(bpk)} x2={bx(bpk)} y1={PT} y2={CH - PB} className="bl-cursor" animate={{ x1: bx(bpk), x2: bx(bpk) }} transition={spring} />
        <motion.circle r="7" className="bl-cursor-dot" animate={{ cx: bx(bpk), cy: by(p) }} transition={spring} />
        {trials.map((t) => <motion.circle key={t.bpk} cx={bx(t.bpk)} cy={by(t.rate)} r="5.5" className="bl-trial" initial={{ scale: 0 }} animate={{ scale: 1 }} />)}
      </svg>
      <div className="bl-slider">
        <span className="mono">bits/key</span>
        <input type="range" min="1" max="16" step="1" value={bpk} disabled={busy} onChange={(e) => setBpk(+e.target.value)} aria-label="Bits per key" />
        <b className="mono">{bpk}</b>
        <span className="mono bl-legend"><i className="bl-lg-c" /> theory <i className="bl-lg-t" /> measured</span>
      </div>
    </div>
  )
}

function TrialGrid() {
  const trial = useBloom((s) => s.trial)
  const bpk = useBloom((s) => s.bpk)
  const cells = trial ? Array.from(trial.cells.slice(0, trial.shown)) : []
  const fpSoFar = cells.reduce((a, b) => a + b, 0)
  return (
    <div className="panel bl-trialp">
      <div className="panel-h"><span className="chip chip-amber">BENCH</span><span className="panel-t">1,000 lookups of missing keys</span>
        <span className="panel-sub">{trial ? `${trial.n} keys · ${trial.bpk * trial.n} bits · ${trial.k} hashes` : `filter of 400 keys at ${bpk} bits/key`}</span></div>
      <div className="bl-grid1k">
        {Array.from({ length: 1000 }, (_, i) => <span key={i} className={i < cells.length ? (cells[i] ? 'is-fp' : 'is-no') : ''} />)}
      </div>
      <div className="bl-trial-foot mono">
        <span><i className="bl-sw is-no" /> definitely not: skipped</span>
        <span><i className="bl-sw is-fp" /> false positive: wasted read</span>
        <b className={fpSoFar > 50 ? 'is-bad' : 'is-good'}>{trial ? `${fpSoFar} / ${trial.shown}` : 'not run yet'}</b>
      </div>
    </div>
  )
}

function TuneMeters() {
  const bpk = useBloom((s) => s.bpk)
  const trial = useBloom((s) => s.trial)
  const k = bestK(bpk)
  const done = trial && trial.shown >= 1000
  return (
    <div className="meters">
      <div className="meter"><div className="meter-l">bits per key</div><div className="meter-n">{bpk}<small> → {k} hash{k > 1 ? 'es' : ''}</small></div><div className="meter-s">{(bpk / 8).toFixed(2)} bytes per key</div></div>
      <div className="meter"><div className="meter-l">theory says</div><div className="meter-n">{(theoryFP(bpk, k) * 100).toFixed(bpk >= 12 ? 2 : 1)}<small>%</small></div><div className="meter-s">false positives</div></div>
      <div className={`meter ${done ? (trial.fp > 20 ? 'is-cost' : 'is-fast') : ''}`}><div className="meter-l">measured</div><div className="meter-n">{done ? (trial.fp / 10).toFixed(1) : '—'}<small>%</small></div><div className="meter-s">{done ? `${trial.fp} of 1,000` : 'run the bench'}</div></div>
    </div>
  )
}

/* ───────────────────────── mode: tiers ───────────────────────── */
function Tiers({ focus }) {
  const f = (k) => (focus && focus !== k ? 'is-dim' : focus === k ? 'is-focus' : '')
  return (
    <div className="bl-tiers">
      <div className={`panel bl-tier ${f('size')}`}>
        <div className="panel-h"><span className="chip chip-amber">STRATEGY</span><span className="panel-t">size-tiered</span><span className="panel-sub">cheap writes</span></div>
        <div className="bl-st">
          {[[1, 1, 1, 1], [4, 4], [16]].map((row, r) => (
            <div key={r} className="bl-st-row">
              <span className="bl-st-l mono">tier {r}</span>
              <div className="bl-st-tables">
                {row.map((w, i) => <motion.span key={i} className="bl-tbl" style={{ flexGrow: w }} initial={{ opacity: 0, scaleX: 0.4 }} animate={{ opacity: 1, scaleX: 1 }} transition={{ delay: r * 0.25 + i * 0.08, ...spring }}><i className="mono">a–z</i></motion.span>)}
              </div>
              {r < 2 && <span className="bl-merge mono">↓ merge same-size tables</span>}
            </div>
          ))}
        </div>
        <ul className="bl-tier-notes">
          <li className="is-good">fewest rewrites: great for heavy writes</li>
          <li className="is-bad">every tier covers all keys, so a read checks many tables</li>
          <li className="is-bad">big merges need lots of temporary disk</li>
        </ul>
      </div>
      <div className={`panel bl-tier ${f('level')}`}>
        <div className="panel-h"><span className="chip chip-amber">STRATEGY</span><span className="panel-t">leveled</span><span className="panel-sub">cheap reads</span></div>
        <div className="bl-st">
          {[[['a–z', 'a–z', 'a–z']], [['a–m', 'n–z']], [['a–f', 'g–m', 'n–s', 't–z']], [['a–c', 'd–f', 'g–i', 'j–m', 'n–p', 'q–s', 't–v', 'w–z']]].map(([row], r) => (
            <div key={r} className="bl-st-row">
              <span className="bl-st-l mono">L{r}</span>
              <div className="bl-st-tables">
                {row.map((rg, i) => <motion.span key={i} className={`bl-tbl ${r === 0 ? 'is-l0' : ''}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: r * 0.2 + i * 0.05, ...spring }}><i className="mono">{rg}</i></motion.span>)}
              </div>
              {r === 0 && <span className="bl-merge mono">↓ merge into the matching key range</span>}
            </div>
          ))}
        </div>
        <ul className="bl-tier-notes">
          <li className="is-good">below L0, at most one table per level can hold a key</li>
          <li className="is-good">small, incremental merges; less spare disk</li>
          <li className="is-bad">data is rewritten more often on its way down</li>
        </ul>
      </div>
    </div>
  )
}

export default function BloomStage({ show = {} }) {
  const term = useBloom((s) => s.term)
  const mode = show.mode || 'filter'
  return (
    <div className="stage">
      {mode === 'filter' && (
        <div className="bl-top">
          <div className="panel ram bl-filterp">
            <div className="panel-h"><span className="chip chip-violet">RAM</span><span className="panel-t">Bloom filter</span><span className="panel-sub">{M} bits · {K} hash functions · 2 bytes total</span><KeyLegend /></div>
            <div className="bl-filter-body"><FilterDiagram /><Verdict /></div>
          </div>
          <FileStrip />
        </div>
      )}
      {mode === 'lsm' && <div className="bl-top"><LsmView /></div>}
      {mode === 'tune' && <div className="bl-tune-top"><TuneChart /><TrialGrid /></div>}
      {mode === 'tiers' && <Tiers focus={show.focus} />}
      {mode !== 'tiers' && (
        <div className="stage-bottom">
          <Terminal term={term} />
          {mode === 'filter' ? <FilterMeters /> : mode === 'lsm' ? <LsmMeters /> : <TuneMeters />}
        </div>
      )}
    </div>
  )
}
