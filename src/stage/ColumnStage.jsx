// Stage for lesson 4.7: one fact table, seen as rows on disk, as column files, as bitmaps,
// sorted into runs, buffered for writes, ANDed in lanes, and rolled up into a cube.
import { motion, AnimatePresence } from 'framer-motion'
import {
  useCols, COLS, HIDDEN_COLS, VAL_BYTES, ROW_BYTES, SCALE, DATES, PRODUCTS, runsOf, rleOf, fmtBytes,
} from '../sim/columns'
import { Terminal } from './LogStage'
import './Stage.css'
import './ColumnStage.css'

const spring = { type: 'spring', stiffness: 240, damping: 28 }
// values are neutral: colour is reserved for meaning (cyan reads and matches, amber disk/writes, violet RAM, rose cost, mint correct)
const N = 'var(--text-2)'
const TINT = { date: N, product: N, store: N, qty: N, price: N }
const fmtV = (c, v) => (c === 'price' ? `$${v.toFixed(2)}` : v)
const QUERY_COLS = ['product', 'qty']

/* ───────────── row-oriented file ───────────── */
function RowFile({ compact = false }) {
  const rows = useCols((s) => s.rows)
  const op = useCols((s) => s.op)
  const scan = op && ['rowscan', 'rowscanDone', 'cmp', 'cmpDone'].includes(op.type) ? op : null
  const hits = scan ? (scan.hits || scan.rowHits) : []
  return (
    <div className={`panel disk col-rowfile ${compact ? 'is-compact' : ''}`}>
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span><span className="panel-t mono">sales.rows</span>
        <span className="panel-sub">row-oriented · each row stored end to end</span>
        {scan && !scan.type.endsWith('Done') && <span className="scanning ch4-live">reading<b>…</b></span>}
      </div>
      <div className="col-strips">
        {rows.map((r, i) => {
          const c = []
          if (scan) {
            if (i === scan.ri) c.push('is-beam')
            else if (i < scan.ri) c.push('is-read')
            if (hits.includes(i)) c.push('is-hit')
          }
          return (
            <div key={r.uid} className={`col-strip ${c.join(' ')}`}>
              {!compact && <span className="col-off mono">@{(i * ROW_BYTES).toLocaleString()}</span>}
              {COLS.map((col) => (
                <span key={col} className={`col-sc col-sc-${col}`} style={{ '--tint': TINT[col] }}>{fmtV(col, r[col])}</span>
              ))}
              <span className="col-tail mono">+{HIDDEN_COLS} more columns</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function RowsView() {
  return <div className="col-top"><RowFile /></div>
}

/* ───────────── column files (shared by compare / sort / write) ───────────── */
function runClass(vals, i) {
  const v = vals[i]
  const s = i === 0 || vals[i - 1] !== v
  const e = i === vals.length - 1 || vals[i + 1] !== v
  return s && e ? '' : s ? 'is-rs' : e ? 'is-re' : 'is-rm'
}

function ColumnFiles({ ns, cellsFor, hot = () => '', runs = false, ver, extraHead, ghost = true, title = 'column files' }) {
  return (
    <div className="panel disk col-files-panel">
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span><span className="panel-t">{title}</span>
        <span className="panel-sub">one file per column · same row order in each{ver ? ` · v${ver}` : ''}</span>
        {extraHead}
      </div>
      <div className="col-files">
        {COLS.map((col) => {
          const cells = cellsFor(col)
          const vals = cells.map((c) => c.v)
          const nRuns = runsOf(vals).length
          const tight = nRuns <= new Set(vals).size // as few runs as distinct values: fully packed
          return (
            <div key={col} className={`col-file ${hot(col, -1)}`} style={{ '--tint': TINT[col] }}>
              <div className="col-fh mono">{col}<span>.col</span></div>
              <div className="col-cells">
                {cells.map((cell, i) => {
                  const rc = runs ? runClass(vals, i) : ''
                  const runLen = rc === 'is-rs' ? vals.slice(i).findIndex((v) => v !== cell.v) : 0
                  return (
                    <motion.div key={cell.uid} layoutId={`${ns}-${cell.uid}-${col}`} layout transition={spring}
                      className={`col-cell ${rc} ${hot(col, i)}`}>
                      <span>{fmtV(col, cell.v)}</span>
                      {rc === 'is-rs' && <em className="col-runx mono">×{runLen < 0 ? vals.length - i : runLen}</em>}
                    </motion.div>
                  )
                })}
              </div>
              {runs && <div className={`col-runs mono ${tight ? 'is-good' : ''}`}>{nRuns} run{nRuns === 1 ? '' : 's'}</div>}
            </div>
          )
        })}
        {ghost && (
          <div className="col-ghost mono" aria-hidden>
            <i /><i /><i />
            <span>+{HIDDEN_COLS}<br />more<br />files</span>
          </div>
        )}
      </div>
    </div>
  )
}

const cellsFromRows = (rows) => (col) => rows.map((r) => ({ uid: r.uid, v: r[col] }))

function CompareView() {
  const rows = useCols((s) => s.rows)
  const op = useCols((s) => s.op)
  const q = op && (op.type === 'cmp' || op.type === 'cmpDone') ? op : null
  const hot = (col, i) => {
    if (!q) return ''
    const used = QUERY_COLS.includes(col)
    if (i === -1) return used ? 'is-used' : 'is-skipped'
    if (!used) return ''
    const c = []
    if (i === q.ci && !q.colDone) c.push('is-beam')
    else if (i < q.ci || q.colDone) c.push('is-read')
    if (q.colHits.includes(i)) c.push('is-hit')
    return c.join(' ')
  }
  return (
    <div className="col-top col-compare">
      <RowFile compact />
      <ColumnFiles ns="cmp" cellsFor={cellsFromRows(rows)} hot={hot}
        extraHead={q && !q.colDone ? <span className="scanning ch4-live">reading 2 files<b>…</b></span> : q ? <span className="col-done mono">done: 2 files read</span> : null} />
    </div>
  )
}

/* ───────────── bitmaps ───────────── */
function BitmapView() {
  const rows = useCols((s) => s.rows)
  const enc = useCols((s) => s.enc)
  const op = useCols((s) => s.op)
  const upto = op?.type === 'bitmap' ? op.i : enc >= 1 ? rows.length : -1
  const rleUpto = op?.type === 'rle' ? op.p : enc >= 2 ? DATES.length : -1
  return (
    <div className="col-top col-bitmap">
      <div className="panel disk col-raw">
        <div className="panel-h"><span className="chip chip-amber">DISK</span><span className="panel-t mono">date.col</span><span className="panel-sub">sorted · raw</span></div>
        <div className="col-raw-cells">
          {rows.map((r, i) => (
            <div key={r.uid} className={`col-cell ${op?.type === 'bitmap' && op.i === i ? 'is-beam' : i < upto ? 'is-read' : ''}`}>
              <span className="col-ri mono">{i}</span><span>{r.date}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="panel disk col-bms">
        <div className="panel-h">
          <span className="chip chip-amber">DISK</span><span className="panel-t">one bitmap per distinct value</span>
          <span className="panel-sub">bit i = 1 if row i has that value</span>
        </div>
        <div className="col-bm-body" style={{ "--n": rows.length }}>
          <div className="col-bm-idx mono"><span />{rows.map((_, i) => <b key={i}>{i}</b>)}</div>
          {DATES.map((p, pi) => {
            const bits = rows.map((r) => (r.date === p ? 1 : 0))
            const rle = rleOf(bits)
            return (
              <div key={p} className="col-bm">
                <div className="col-bm-row">
                  <span className="col-bm-l mono">{p}</span>
                  {bits.map((b, i) => {
                    const shown = i < upto || (op?.type === 'bitmap' && i === op.i)
                    const pop = op?.type === 'bitmap' && op.i === i && b
                    return (
                      <motion.span key={i} className={`col-bit ${shown ? (b ? 'is-1' : 'is-0') : 'is-empty'}`}
                        initial={false} animate={pop ? { scale: [1, 1.5, 1] } : { scale: 1 }}>
                        {shown ? b : ''}
                      </motion.span>
                    )
                  })}
                </div>
                <AnimatePresence>
                  {pi < rleUpto || (op?.type === 'rle' && op.p === pi) ? (
                    <motion.div className="col-rle mono" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                      <span className="col-rle-l">runs</span>
                      {rle.map((n, j) => <span key={j} className={j % 2 ? 'is-one' : 'is-zero'}>{n}</span>)}
                      <span className="col-rle-k">{bits.length} bits → {rle.length} numbers</span>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            )
          })}
          {enc >= 2 && <div className="col-bm-note mono">Counts alternate: zeros, <i>ones</i>, zeros…</div>}
        </div>
      </div>
    </div>
  )
}

/* ───────────── sort order ───────────── */
function SortView() {
  const rows = useCols((s) => s.rows)
  const scr = useCols((s) => s.scr)
  const op = useCols((s) => s.op)
  const cellsFor = (col) => (scr ? scr[col] : rows.map((r) => ({ uid: r.uid, v: r[col] })))
  const probe = op?.type === 'probe' ? op : null
  const hot = (col, i) => (probe && i === probe.k ? 'is-probe' : '')
  return (
    <div className="col-top col-sortv">
      <ColumnFiles ns="sort" cellsFor={cellsFor} hot={hot} runs ghost={false}
        title={scr ? 'columns, each sorted on its own' : 'column files'}
        extraHead={op?.type === 'sorting' || op?.type === 'scrambling' ? <span className="scanning ch4-live">sorting<b>…</b></span> : null} />
      <AnimatePresence>
        {probe && (
          <motion.div className="col-probe" initial={{ opacity: 0, y: 12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}>
            <div className="col-probe-h mono">Row {probe.k}, rebuilt from entry {probe.k} of every column</div>
            <div className="col-probe-row">
              {COLS.map((c) => <span key={c} className="col-sc" style={{ '--tint': TINT[c] }}>{fmtV(c, scr[c][probe.k].v)}</span>)}
            </div>
            <div className="col-probe-v mono">{probe.real ? 'Matches a real sale, by luck' : '✕ No such sale ever happened: the rows are scrambled'}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/* ───────────── writes ───────────── */
function WriteView() {
  const rows = useCols((s) => s.rows)
  const buffer = useCols((s) => s.buffer)
  const op = useCols((s) => s.op)
  const ver = useCols((s) => s.fileVer)
  const q = op?.type === 'wq' || op?.type === 'wqDone' ? op : null
  const hot = (col, i) => {
    if (i === -1) return op?.type === 'flushed' ? 'is-fresh' : q ? (QUERY_COLS.includes(col) ? 'is-used' : '') : ''
    if (!q || !QUERY_COLS.includes(col)) return ''
    if (q.part === 'disk' && i === q.ci) return 'is-beam'
    if (i < q.ci) return 'is-read' + (col === 'product' && rows[i].product === 'kiwi' ? ' is-hit' : '')
    return ''
  }
  return (
    <div className="col-top col-write">
      <div className={`panel ram col-buf ${op?.type === 'flushing' ? 'is-flushing' : ''}`}>
        <div className="panel-h"><span className="chip chip-violet">RAM</span><span className="panel-t">write buffer</span><span className="panel-sub">row-oriented · sorted · {buffer.length} rows</span></div>
        <div className="col-buf-body">
          {buffer.length === 0 && <div className="col-buf-empty mono">empty: new rows land here first</div>}
          {buffer.map((r, bi) => (
            <motion.div key={r.uid} className={`col-strip is-buf ${op?.type === 'put' && op.uid === r.uid ? 'is-new' : ''} ${q?.part === 'mem' && q.bi === bi ? 'is-beam' : ''} ${(q?.part === 'mem' && q.bi >= bi) || q?.part === 'done' ? (r.product === 'kiwi' ? 'is-hit' : 'is-read') : ''}`}
              initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }}>
              {COLS.map((col) => (
                <motion.span key={col} layoutId={`w-${r.uid}-${col}`} layout transition={spring} className="col-sc" style={{ '--tint': TINT[col] }}>{fmtV(col, r[col])}</motion.span>
              ))}
            </motion.div>
          ))}
        </div>
        {op?.type === 'flushing' && <div className="col-flush-tag mono">merging into new column files</div>}
      </div>
      <ColumnFilesWrite rows={rows} hot={hot} ver={ver} />
    </div>
  )
}

// column files where each cell shares a layoutId with the buffer's cells so flushed rows fly in
function ColumnFilesWrite({ rows, hot, ver }) {
  return (
    <ColumnFiles ns="w" cellsFor={cellsFromRows(rows)} hot={hot} ver={ver} ghost={false} title="column files (sorted, compressed)" />
  )
}

/* ───────────── vectorized AND ───────────── */
function AndView() {
  const rows = useCols((s) => s.rows)
  const op = useCols((s) => s.op)
  const ands = useCols((s) => s.ands)
  const a = rows.map((r) => (r.product === 'kiwi' ? 1 : 0))
  const b = rows.map((r) => (r.store === 'S2' ? 1 : 0))
  const chunk = op?.type === 'and' ? op.chunk : op?.type === 'andDone' || ands > 0 ? 99 : -1
  const lines = [
    { l: "product = 'kiwi'", bits: a, cls: 'is-a' },
    { l: "store = 'S2'", bits: b, cls: 'is-b' },
  ]
  return (
    <div className="col-top">
      <div className="panel col-and">
        <div className="panel-h">
          <span className="panel-t">bitwise AND, 4 bits per instruction</span>
          <span className="panel-sub">bit i in every bitmap = row i</span>
        </div>
        <div className="col-and-body">
          {/* every cell has an explicit grid slot, so the moving lane can't reflow the bits */}
          <div className="col-and-grid" style={{ '--n': rows.length }}>
            <span className="col-and-l" style={{ gridRow: 1, gridColumn: 1 }} />
            {rows.map((_, i) => <b key={i} className="col-and-i mono" style={{ gridRow: 1, gridColumn: i + 2 }}>{i}</b>)}
            {lines.map((ln, li) => (
              <FragmentRow key={ln.l} label={ln.l} bits={ln.bits} cls={ln.cls} row={li + 2} />
            ))}
            <span className="col-and-l col-and-op mono" style={{ gridRow: 4, gridColumn: 1 }}>AND</span>
            <span className="col-and-l mono is-r" style={{ gridRow: 5, gridColumn: 1 }}>result</span>
            {rows.map((_, i) => {
              const shown = Math.floor(i / 4) <= chunk
              const v = a[i] & b[i]
              return (
                <motion.span key={i} className={`col-bit col-and-bit ${shown ? (v ? 'is-1 is-res' : 'is-0') : 'is-empty'}`} style={{ gridRow: 5, gridColumn: i + 2 }}
                  initial={false} animate={shown && v ? { scale: [0.4, 1.25, 1] } : { scale: 1 }} transition={{ duration: 0.45 }}>
                  {shown ? v : ''}
                </motion.span>
              )
            })}
            {Array.from({ length: Math.ceil(rows.length / 4) }, (_, g) => (
              <span key={'ins' + g} className={`col-and-ins mono ${chunk === g && op?.type === 'and' ? 'is-on' : ''}`}
                style={{ gridRow: 6, gridColumn: `${g * 4 + 2} / span ${Math.min(4, rows.length - g * 4)}` }}>1 instruction</span>
            ))}
            {op?.type === 'and' && (
              <motion.div className="col-lane" layout transition={spring}
                style={{ gridRow: '2 / 6', gridColumn: `${op.chunk * 4 + 2} / span ${Math.min(4, rows.length - op.chunk * 4)}` }} />
            )}
          </div>
          <div className="col-and-cmp mono">
            <div><b className="is-slow">Row at a time</b> for each row: if product is kiwi, then if store is S2… <em>{rows.length} trips round the loop, 2 guesses each</em></div>
            <div><b className="is-fast">Vectorized</b> one instruction ANDs a whole register of bits <em>{Math.ceil(rows.length / 4)} instructions here · a 512-bit register does 512 rows at once</em></div>
          </div>
        </div>
      </div>
    </div>
  )
}

function FragmentRow({ label, bits, cls, row }) {
  return (
    <>
      <span className={`col-and-l mono ${cls}`} style={{ gridRow: row, gridColumn: 1 }}>{label}</span>
      {bits.map((v, i) => <span key={i} className={`col-bit col-and-bit ${v ? 'is-1' : 'is-0'} ${cls}`} style={{ gridRow: row, gridColumn: i + 2 }}>{v}</span>)}
    </>
  )
}

/* ───────────── data cube ───────────── */
function CubeView() {
  const rows = useCols((s) => s.rows)
  const cube = useCols((s) => s.cube)
  const op = useCols((s) => s.op)
  const scanning = op?.type === 'cube' ? op : null
  const readP = op?.type === 'cubeRead' ? op.p : null
  const tot = (p) => (cube ? DATES.reduce((a, d) => a + cube[d][p], 0) : null)
  const dtot = (d) => (cube ? PRODUCTS.reduce((a, p) => a + cube[d][p], 0) : null)
  return (
    <div className="col-top col-cubev">
      <div className="panel disk col-cube-src">
        <div className="panel-h"><span className="chip chip-amber">DISK</span><span className="panel-t">raw facts</span><span className="panel-sub">{rows.length} rows</span></div>
        <div className="col-cube-rows mono">
          {rows.map((r, i) => (
            <div key={r.uid} className={`col-cube-r ${scanning?.i === i ? 'is-beam' : scanning && i < scanning.i ? 'is-read' : ''}`}>
              <span style={{ color: TINT.date }}>{r.date}</span><span style={{ color: TINT.product }}>{r.product}</span><span>{r.qty}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="panel col-cube">
        <div className="panel-h"><span className="chip chip-amber">DISK</span><span className="panel-t">data cube: SUM(qty)</span><span className="panel-sub">precomputed and stored · date × product</span></div>
        <div className="col-cube-grid">
          <span className="col-cg-corner mono">date \ product</span>
          {PRODUCTS.map((p) => <span key={p} className="col-cg-h mono" style={{ color: TINT.product }}>{p}</span>)}
          <span className="col-cg-h mono is-tot">all</span>
          {DATES.map((d) => (
            <CubeRow key={d} d={d} cube={cube} scanning={scanning} dtot={dtot(d)} />
          ))}
          <span className="col-cg-h mono is-tot">all</span>
          {PRODUCTS.map((p) => (
            <motion.span key={p} className={`col-cg-c is-tot ${readP === p ? 'is-read-hit' : ''}`}
              animate={readP === p ? { scale: [1, 1.12, 1] } : {}}>{cube ? tot(p) : ''}</motion.span>
          ))}
          <span className="col-cg-c is-tot is-grand">{cube ? PRODUCTS.reduce((a, p) => a + tot(p), 0) : ''}</span>
        </div>
        {!cube && <div className="col-cube-empty mono">not built yet</div>}
      </div>
    </div>
  )
}

function CubeRow({ d, cube, scanning, dtot }) {
  return (
    <>
      <span className="col-cg-h mono" style={{ color: TINT.date }}>{d}</span>
      {PRODUCTS.map((p) => {
        const live = scanning && scanning.d === d && scanning.p === p
        return (
          <motion.span key={p + (live ? scanning.i : '')} className={`col-cg-c ${live ? 'is-live' : ''}`}
            initial={live ? { scale: 1.3 } : false} animate={{ scale: 1 }}>
            {cube ? cube[d][p] : ''}
          </motion.span>
        )
      })}
      <span className="col-cg-c is-tot">{cube ? dtot : ''}</span>
    </>
  )
}

/* ───────────── meters ───────────── */
const M = ({ l, n, small, s, cls = '' }) => (
  <div className={`meter ${cls}`}><div className="meter-l">{l}</div><div className="meter-n">{n}{small && <small> {small}</small>}</div><div className="meter-s">{s}</div></div>
)

function Meters({ mode }) {
  const st = useCols()
  const { op, rows } = st
  if (mode === 'rows') {
    const b = op?.rowBytes ?? st.lastRow?.bytes
    return (
      <div className="meters">
        <M l="columns per row" n={COLS.length + HIDDEN_COLS} s={`we draw ${COLS.length}; the query needs 2`} />
        <M l="bytes read" n={b ? fmtBytes(b) : '—'} s={b ? `${Math.round((b / ROW_BYTES))} rows × ${ROW_BYTES} B` : 'run the query'} cls={b ? 'is-cost' : ''} />
        <M l="at 1 billion rows" n={b ? fmtBytes(ROW_BYTES * SCALE) : '—'} s="read to sum one column" cls={b ? 'is-cost' : ''} />
      </div>
    )
  }
  if (mode === 'compare') {
    const q = op && (op.type === 'cmp' || op.type === 'cmpDone') ? op : null
    const rb = q?.rowBytes ?? st.lastRow?.bytes, cb = q?.colBytes ?? st.lastCol?.bytes
    return (
      <div className="meters">
        <M l="row store read" n={rb ? fmtBytes(rb) : '—'} s={rb ? `≈ ${fmtBytes((rb / rows.length) * SCALE)} at 1B rows` : 'every column'} cls={rb ? 'is-cost' : ''} />
        <M l="column store read" n={cb ? fmtBytes(cb) : '—'} s={cb ? `≈ ${fmtBytes(2 * VAL_BYTES * SCALE)} at 1B rows` : 'product + qty only'} cls={cb ? 'is-fast' : ''} />
        <M l="real gap" n={q?.colDone || st.lastCol ? `${Math.round(ROW_BYTES / (2 * VAL_BYTES))}×` : '—'} s="less to read · drawn at 4×" cls={st.lastCol ? 'is-fast' : ''} />
      </div>
    )
  }
  if (mode === 'bitmap') {
    const nums = DATES.reduce((acc, d) => acc + rleOf(rows.map((r) => (r.date === d ? 1 : 0))).length, 0)
    return (
      <div className="meters">
        <M l="distinct dates" n={DATES.length} small={`in ${rows.length} rows`} s="a year of sales: 365 dates, 1B rows" />
        <M l="date column, this table" n={st.enc >= 2 ? nums : st.enc >= 1 ? DATES.length * rows.length : rows.length} small={st.enc >= 2 ? 'numbers' : st.enc >= 1 ? 'bits' : 'values'}
          s={st.enc >= 2 ? '3 bitmaps, a few runs each' : st.enc >= 1 ? `one bit per row, per date` : `${rows.length} dates written out`} cls={st.enc >= 2 ? 'is-fast' : ''} />
        <M l="at 1B rows, 365 dates" n={st.enc >= 2 ? '≈ 9 KB' : st.enc >= 1 ? '46 GB' : '8 GB'}
          s={st.enc >= 2 ? 'run lengths: 3 numbers per date' : st.enc >= 1 ? 'bitmaps alone: bigger than raw!' : 'raw: 8 bytes per row'} cls={st.enc >= 2 ? 'is-fast' : st.enc >= 1 ? 'is-cost' : ''} />
      </div>
    )
  }
  if (mode === 'sort') {
    const cols = st.scr ? Object.fromEntries(COLS.map((c) => [c, st.scr[c].map((x) => x.v)])) : Object.fromEntries(COLS.map((c) => [c, rows.map((r) => r[c])]))
    const dr = runsOf(cols.date).length, pr = runsOf(cols.product).length
    const total = COLS.reduce((a, c) => a + runsOf(cols[c]).length, 0)
    return (
      <div className="meters">
        <M l="date runs (1st sort key)" n={dr} small={`of ${rows.length}`} s={dr <= 3 ? 'one run per day: tiny when encoded' : 'no repeats to squeeze'} cls={dr <= 3 ? 'is-fast' : ''} />
        <M l="product runs (2nd key)" n={pr} small={`of ${rows.length}`} s="later sort keys stay more jumbled" cls={pr < rows.length ? 'is-warn' : ''} />
        <M l="rows intact" n={st.scr ? '✕' : '✓'} s={st.scr ? `${total} runs, but the data is garbage` : 'entry k of each column = row k'} cls={st.scr ? 'is-cost' : 'is-fast'} />
      </div>
    )
  }
  if (mode === 'write') {
    return (
      <div className="meters">
        <M l="rows in buffer" n={st.buffer.length} s="cheap: no files touched" cls={st.buffer.length ? 'is-warn' : ''} />
        <M l="column files" n={`v${st.fileVer}`} s={st.flushes ? 'rewritten in one bulk write' : 'immutable until the next flush'} />
        <M l="rows visible to queries" n={rows.length + st.buffer.length} s="files + buffer, combined" cls="is-fast" />
      </div>
    )
  }
  if (mode === 'and') {
    const matches = rows.filter((r) => r.product === 'kiwi' && r.store === 'S2').length
    return (
      <div className="meters">
        <M l="row-at-a-time loop" n={rows.length} small="iterations" s="each with if-checks the CPU can guess wrong" cls="is-cost" />
        <M l="vectorized" n={Math.ceil(rows.length / 4)} small="instructions" s="no if-checks at all" cls="is-fast" />
        <M l="matching rows" n={st.ands ? matches : '—'} s="kiwi sold at store S2" cls={st.ands ? 'is-fast' : ''} />
      </div>
    )
  }
  // cube
  const scanned = op?.type === 'cube' ? op.i + 1 : st.cube ? rows.length : null
  return (
    <div className="meters">
      <M l="rows scanned to build" n={scanned ?? '—'} s={scanned == null ? 'not built yet' : 'paid once, at write time'} cls={scanned ? 'is-warn' : ''} />
      <M l="cells stored" n={DATES.length * PRODUCTS.length} small="+ totals" s="each new sale must update one" />
      <M l="last query scanned" n={st.cubeReads ? 0 : '—'} small={st.cubeReads ? 'rows' : ''} s={st.cubeReads ? 'read 1 precomputed total' : 'no lookups yet'} cls={st.cubeReads ? 'is-fast' : ''} />
    </div>
  )
}

export default function ColumnStage({ show = {} }) {
  const term = useCols((s) => s.term)
  const mode = show.mode || 'rows'
  const View = { rows: RowsView, compare: CompareView, bitmap: BitmapView, sort: SortView, write: WriteView, and: AndView, cube: CubeView }[mode]
  return (
    <div className={`stage col-stage col-m-${mode}`}>
      <View />
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters mode={mode} />
      </div>
    </div>
  )
}
