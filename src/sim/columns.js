// Column-store simulator: one small fact table (12 rows of sales) laid out by row or by column,
// bitmap encoding, sort order + run-length runs, an in-memory write buffer, vectorized bitmap AND,
// and a tiny data cube. Visuals live in ColumnStage; nothing here knows about React.
import { create } from 'zustand'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export const COLS = ['date', 'product', 'store', 'qty', 'price']
export const HIDDEN_COLS = 95            // the "other" columns a real fact table carries
export const VAL_BYTES = 8               // pretend every value is 8 bytes
export const ROW_BYTES = (COLS.length + HIDDEN_COLS) * VAL_BYTES
export const SCALE = 1e9                 // the "imagine a billion rows" multiplier
export const DATES = ['03-01', '03-02', '03-03']
export const PRODUCTS = ['apple', 'banana', 'fig', 'kiwi']
export const PRICE = { apple: 0.5, banana: 0.3, fig: 1.2, kiwi: 0.9 }

let UID = 1
const mkRow = (date, product, store, qty) => ({ uid: UID++, date, product, store, qty, price: PRICE[product] })

const seedRows = () => [
  ['03-02', 'kiwi', 'S2', 3], ['03-01', 'apple', 'S1', 5], ['03-03', 'banana', 'S3', 2],
  ['03-01', 'kiwi', 'S2', 4], ['03-02', 'fig', 'S1', 1], ['03-03', 'kiwi', 'S1', 2],
  ['03-01', 'banana', 'S2', 6], ['03-02', 'apple', 'S3', 3], ['03-03', 'kiwi', 'S2', 1],
  ['03-01', 'fig', 'S3', 3], ['03-02', 'kiwi', 'S2', 5], ['03-01', 'apple', 'S2', 2],
].map((r) => mkRow(...r))

const NEW_ROWS = [
  [['03-01', 'kiwi', 'S1', 2], ['03-03', 'apple', 'S3', 4], ['03-02', 'banana', 'S2', 3]],
  [['03-02', 'kiwi', 'S3', 6], ['03-03', 'fig', 'S2', 2]],
]

export const byDateProduct = (a, b) =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : a.product < b.product ? -1 : a.product > b.product ? 1 : a.uid - b.uid

/** consecutive runs of equal values in a column (what run-length encoding stores) */
export const runsOf = (vals) => {
  const runs = []
  vals.forEach((v) => {
    const last = runs[runs.length - 1]
    if (last && last.v === v) last.n++
    else runs.push({ v, n: 1 })
  })
  return runs
}

/** run lengths of a bitmap, starting with a count of 0s (may be 0) */
export const rleOf = (bits) => {
  const out = []
  let cur = 0, n = 0
  bits.forEach((b) => {
    if (b === cur) n++
    else { out.push(n); cur = b; n = 1 }
  })
  out.push(n)
  return out
}

export const fmtBytes = (b) => {
  const u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  let i = 0
  while (b >= 1000 && i < u.length - 1) { b /= 1000; i++ }
  return `${b >= 100 || i === 0 ? Math.round(b) : b.toFixed(1)} ${u[i]}`
}

const initial = () => ({
  rows: seedRows(),
  scr: null,          // when columns were sorted independently: { [col]: [{ uid, v }] }
  sorted: false,
  enc: 0,             // bitmap mode: 0 raw · 1 bitmaps · 2 + run lengths
  buffer: [],         // write mode: rows waiting in memory (row-oriented, sorted)
  fileVer: 1,
  batch: 0,
  cube: null,         // { [date]: { [product]: sum } }
  op: null,
  busy: false,
  term: [],
  lastRow: null,      // { bytes, sum }
  lastCol: null,
  rowQueries: 0, cmpQueries: 0, encSteps: 0, scrambles: 0, rowSorts: 0,
  inserts: 0, wQueries: 0, flushes: 0, ands: 0, cubeReads: 0,
})

export const useCols = create((set, get) => ({
  ...initial(),

  reset: () => set(initial()),
  // Called by the player on step change: drop the last action's highlight unless it is still animating.
  settle: () => { if (!get().busy) set({ op: null }) },

  /** put the table into the state a later step expects (sorted, unscrambled) */
  ensureSorted: () => {
    const s = get()
    if (s.sorted && !s.scr) return
    set({ rows: [...s.rows].sort(byDateProduct), scr: null, sorted: true, op: null })
  },

  pushTerm: (cmd, out, tone = 'ok') =>
    set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  /* ── row store: SUM(qty) WHERE product = 'kiwi' ── */
  queryRows: async () => {
    if (get().busy) return
    set({ busy: true })
    const rows = get().rows
    let sum = 0, bytes = 0
    const hits = []
    for (let i = 0; i < rows.length; i++) {
      bytes += ROW_BYTES
      if (rows[i].product === 'kiwi') { sum += rows[i].qty; hits.push(i) }
      set({ op: { type: 'rowscan', ri: i, hits: [...hits], sum, rowBytes: bytes } })
      await sleep(330)
    }
    set({ busy: false, rowQueries: get().rowQueries + 1, lastRow: { bytes, sum }, op: { type: 'rowscanDone', ri: rows.length, hits, sum, rowBytes: bytes } })
    get().pushTerm(`SELECT SUM(qty) FROM sales WHERE product='kiwi'`, `${sum}   ← read ${fmtBytes(bytes)}: all 100 columns of all ${rows.length} rows`, 'warn')
  },

  /* ── both layouts race the same query ── */
  compare: async () => {
    if (get().busy) return
    set({ busy: true })
    const rows = get().rows
    const n = rows.length
    const RATIO = 4 // drawn speed ratio (the real ratio here is 50×)
    let rowSum = 0, colSum = 0, rowBytes = 0, colBytes = 0
    const rowHits = [], colHits = []
    for (let t = 0; t < n * RATIO; t++) {
      const ci = t < n ? t : n
      if (t < n) {
        colBytes += 2 * VAL_BYTES
        if (rows[t].product === 'kiwi') { colSum += rows[t].qty; colHits.push(t) }
      }
      const ri = Math.floor(t / RATIO)
      if (t % RATIO === 0) {
        rowBytes += ROW_BYTES
        if (rows[ri].product === 'kiwi') { rowSum += rows[ri].qty; rowHits.push(ri) }
      }
      set({ op: { type: 'cmp', ri, ci, rowHits: [...rowHits], colHits: [...colHits], rowSum, colSum, rowBytes, colBytes, colDone: t >= n - 1 } })
      await sleep(85)
    }
    set({
      busy: false, cmpQueries: get().cmpQueries + 1,
      lastRow: { bytes: rowBytes, sum: rowSum }, lastCol: { bytes: colBytes, sum: colSum },
      op: { type: 'cmpDone', ri: n, ci: n, rowHits, colHits, rowSum, colSum, rowBytes, colBytes, colDone: true },
    })
    get().pushTerm(`-- same query, both layouts`, `rows: ${fmtBytes(rowBytes)} read · columns: ${fmtBytes(colBytes)} read (${Math.round(rowBytes / colBytes)}× less)`)
  },

  /* ── bitmap encoding of the product column ── */
  encodeBitmaps: async () => {
    const s = get()
    if (s.busy) return false
    if (s.enc >= 1) return
    set({ busy: true })
    for (let i = 0; i < s.rows.length; i++) {
      set({ op: { type: 'bitmap', i } })
      await sleep(260)
    }
    set({ busy: false, enc: 1, encSteps: get().encSteps + 1, op: { type: 'bitmapDone' } })
    get().pushTerm('ENCODE date AS BITMAP', `${DATES.length} distinct dates → ${DATES.length} bitmaps × ${s.rows.length} bits`)
  },

  encodeRle: async () => {
    const s = get()
    if (s.busy) return false
    if (s.enc < 1) { get().pushTerm('-- run-length encode', 'not yet: encode the date column as bitmaps first', 'hint'); return false }
    if (s.enc > 1) return
    set({ busy: true })
    for (let p = 0; p < DATES.length; p++) {
      set({ op: { type: 'rle', p } })
      await sleep(520)
    }
    set({ busy: false, enc: 2, encSteps: get().encSteps + 1, op: { type: 'rleDone' } })
    const nums = DATES.reduce((a, d) => a + rleOf(get().rows.map((r) => (r.date === d ? 1 : 0))).length, 0)
    get().pushTerm('ENCODE bitmaps AS RUN-LENGTH', `${DATES.length * s.rows.length} bits → ${nums} numbers: "how many 0s, then how many 1s…"`)
  },

  /* ── sort order ── */
  scramble: async () => {
    const s = get()
    if (s.busy) return
    set({ busy: true })
    const scr = {}
    COLS.forEach((c) => {
      scr[c] = s.rows.map((r) => ({ uid: r.uid, v: r[c] }))
        .sort((a, b) => (a.v < b.v ? -1 : a.v > b.v ? 1 : a.uid - b.uid))
    })
    set({ scr, sorted: false, op: { type: 'scrambling' } })
    await sleep(1100)
    // put the 2nd stored row back together from the k-th entry of each column
    const k = 1
    const probe = Object.fromEntries(COLS.map((c) => [c, scr[c][k]]))
    const real = s.rows.some((r) => COLS.every((c) => r[c] === probe[c].v))
    set({ busy: false, scrambles: get().scrambles + 1, op: { type: 'probe', k, real } })
    get().pushTerm('-- sort every column on its own', `row ${k} now reads ${COLS.map((c) => probe[c].v).join(' · ')}  ✕ that sale never happened`, 'warn')
  },

  sortRows: async () => {
    const s = get()
    if (s.busy) return
    set({ busy: true })
    if (s.scr) { // undo the damage first: back to whole rows
      set({ scr: null, op: { type: 'unscramble' } })
      await sleep(900)
    }
    const before = runsOf(get().rows.map((r) => r.date)).length
    set({ rows: [...get().rows].sort(byDateProduct), sorted: true, op: { type: 'sorting' } })
    await sleep(1100)
    const after = runsOf(get().rows.map((r) => r.date)).length
    set({ busy: false, rowSorts: get().rowSorts + 1, op: { type: 'sorted' } })
    get().pushTerm('ORDER rows BY date, product', `date column: ${before} runs → ${after} runs · every row still intact`)
  },

  /* ── writes: in-memory row buffer, flushed to new column files ── */
  insert: async () => {
    const s = get()
    if (s.busy || s.batch >= NEW_ROWS.length) return
    set({ busy: true })
    for (const r of NEW_ROWS[s.batch]) {
      const row = mkRow(...r)
      set({ buffer: [...get().buffer, row].sort(byDateProduct), op: { type: 'put', uid: row.uid } })
      get().pushTerm(`INSERT (${r.join(', ')})`, 'ok   ← into the in-memory buffer, not the column files')
      await sleep(480)
    }
    set({ busy: false, batch: s.batch + 1, inserts: get().inserts + 1, op: null })
  },

  queryWrite: async () => {
    if (get().busy) return
    set({ busy: true })
    const { rows } = get()
    let sum = 0
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].product === 'kiwi') sum += rows[i].qty
      set({ op: { type: 'wq', ci: i, part: 'disk' } })
      await sleep(70)
    }
    const fromDisk = sum
    const buf = get().buffer
    for (let i = 0; i < buf.length; i++) {
      if (buf[i].product === 'kiwi') sum += buf[i].qty
      set({ op: { type: 'wq', ci: rows.length, bi: i, part: 'mem' } })
      await sleep(260)
    }
    // keep what the query read lit up: the two column files, their kiwi entries, and the buffer rows
    set({ busy: false, wQueries: get().wQueries + 1, op: { type: 'wqDone', ci: rows.length, bi: buf.length, part: 'done' } })
    get().pushTerm(`SELECT SUM(qty) WHERE product='kiwi'`, `${sum}   ← ${fromDisk} from column files + ${sum - fromDisk} from the buffer`)
  },

  flush: async () => {
    const s = get()
    if (s.busy) return false
    if (!s.buffer.length) { get().pushTerm('flush buffer', 'not yet: INSERT some rows first, the buffer is empty', 'hint'); return false }
    set({ busy: true, op: { type: 'flushing' } })
    await sleep(500)
    const n = s.buffer.length
    set({ rows: [...s.rows, ...s.buffer].sort(byDateProduct), buffer: [], fileVer: s.fileVer + 1, op: { type: 'flushed' } })
    await sleep(1200)
    set({ busy: false, flushes: get().flushes + 1, op: null })
    get().pushTerm('-- flush buffer', `merged ${n} rows → wrote new column files v${s.fileVer + 1} in one go; old files deleted`)
  },

  /* ── vectorized: bitmap AND, 4 lanes at a time ── */
  andBitmaps: async () => {
    if (get().busy) return
    set({ busy: true })
    const n = get().rows.length
    for (let c = 0; c < Math.ceil(n / 4); c++) {
      set({ op: { type: 'and', chunk: c } })
      await sleep(650)
    }
    const hits = get().rows.filter((r) => r.product === 'kiwi' && r.store === 'S2').length
    set({ busy: false, ands: get().ands + 1, op: { type: 'andDone' } })
    get().pushTerm(`WHERE product='kiwi' AND store='S2'`, `${hits} matching rows   ← ${Math.ceil(n / 4)} AND instructions, no per-row branching`)
  },

  /* ── data cube ── */
  buildCube: async () => {
    if (get().busy || get().cube) return
    set({ busy: true })
    const cube = Object.fromEntries(DATES.map((d) => [d, Object.fromEntries(PRODUCTS.map((p) => [p, 0]))]))
    const rows = get().rows
    for (let i = 0; i < rows.length; i++) {
      cube[rows[i].date][rows[i].product] += rows[i].qty
      set({ cube: JSON.parse(JSON.stringify(cube)), op: { type: 'cube', i, d: rows[i].date, p: rows[i].product } })
      await sleep(240)
    }
    set({ busy: false, op: { type: 'cubeDone' } })
    get().pushTerm('-- precompute SUM(qty) by date × product', `${DATES.length * PRODUCTS.length} cells, ${rows.length} rows scanned once`)
  },

  readCube: async (product) => {
    const s = get()
    if (s.busy) return false
    if (!s.cube) { get().pushTerm(`SELECT SUM(qty) WHERE product='${product}'`, 'not yet: build the cube first', 'hint'); return false }
    const total = DATES.reduce((a, d) => a + s.cube[d][product], 0)
    set({ cubeReads: s.cubeReads + 1, op: { type: 'cubeRead', p: product } })
    get().pushTerm(`SELECT SUM(qty) WHERE product='${product}'`, `${total}   ← read 1 precomputed total, scanned 0 rows`)
  },
}))

if (import.meta.env?.DEV && typeof window !== 'undefined') window.__cols = useCols
