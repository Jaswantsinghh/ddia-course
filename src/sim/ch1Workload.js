// Lesson 1.1 simulator: an operational (OLTP) orders database serving a steady stream of
// small user requests, an analyst who wants big aggregate reports, and an ETL pipeline into
// a separate data warehouse. User latency is the thing to watch.
import { create } from 'zustand'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const STORES = ['North', 'South', 'East', 'West']
export const SHOPPERS = 5

// deterministic pseudo-random so the shop looks the same every time
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const makeRows = () => {
  seed = 7
  return Array.from({ length: 32 }, (_, i) => ({ id: i + 1, store: STORES[Math.floor(rnd() * 4)], amount: 10 + Math.floor(rnd() * 90) }))
}

const initial = () => ({
  rows: makeRows(),
  hot: [],            // recent point queries: { key, id, kind, who, manual }
  lat: Array(48).fill(4),
  scan: null,         // { where: 'oltp' | 'wh', pos, sums }
  result: null,       // { where, sums, secs, version }
  wh: null,           // { rows, version, inv, crm }
  pipe: null,         // { phase: 'extract' | 'transform' | 'load', pos }
  version: 0,         // bumps on every new order
  busy: false,
  term: [],
  userManual: 0,
  analystRuns: 0,
  whQueries: 0,
  etlRuns: 0,
  slow: 0,            // user requests slower than 60 ms since reset
  newOrders: 0,
  staleReports: 0,
  scanPeak: 0,        // slowest customer request while the current report runs
  runs: {},           // runs[where] = { secs, peak, trace }: the last report on each system, kept for comparison
})

let gen = 0
let hotKey = 1

export const useWork = create((set, get) => ({
  ...initial(),

  reset: () => set(initial()),
  /* a command that needs something done first: say so, change nothing, keep the button available */
  notYet: (cmd, msg) => { get().pushTerm(cmd, `not yet: ${msg}`, 'hint'); return false },
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  /* background user traffic — started/stopped by the Stage */
  start: () => {
    const my = ++gen
    const loop = () => { if (my !== gen) return; get().tick(); setTimeout(loop, 260) }
    loop()
  },
  stop: () => { gen++ },

  latencyNow: () => {
    const s = get()
    let ms = 2 + Math.random() * 5
    if (s.scan?.where === 'oltp') ms += 90 + Math.random() * 170
    if (s.pipe?.phase === 'extract') ms += 6 + Math.random() * 14
    return Math.round(ms)
  },

  tick: () => {
    const s = get()
    const row = s.rows[Math.floor(Math.random() * s.rows.length)]
    const kind = Math.random() < 0.72 ? 'get' : 'upd'
    get().touch(row.id, kind, Math.floor(Math.random() * SHOPPERS), false)
  },

  touch: (id, kind, who = -1, manual = true) => {
    const ms = get().latencyNow()
    const key = hotKey++
    set((s) => ({
      hot: [...s.hot.slice(-5), { key, id, kind, who, manual }], lat: [...s.lat.slice(1), ms], slow: s.slow + (ms > 60 ? 1 : 0),
      scanPeak: s.scan ? Math.max(s.scanPeak, ms) : s.scanPeak,
    }))
    // The learner's own request stays lit long enough to find among the shoppers' traffic.
    setTimeout(() => set((s) => ({ hot: s.hot.filter((h) => h.key !== key) })), manual ? 1200 : 650)
    return ms
  },

  /* a user action you trigger yourself */
  userGet: (id) => {
    const ms = get().touch(id, 'get')
    const r = get().rows.find((x) => x.id === id)
    set((s) => ({ userManual: s.userManual + 1 }))
    get().pushTerm(`SELECT * FROM orders WHERE id = ${id}`, `#${id} · ${r.store} · $${r.amount}   ← 1 row · ${ms} ms`)
  },
  userUpdate: (id, amount) => {
    set((s) => ({ rows: s.rows.map((r) => (r.id === id ? { ...r, amount } : r)), userManual: s.userManual + 1, version: s.version + 1 }))
    const ms = get().touch(id, 'upd')
    get().pushTerm(`UPDATE orders SET amount = ${amount} WHERE id = ${id}`, `1 row updated · ${ms} ms`)
  },
  newOrder: (store, amount) => {
    const id = Math.max(...get().rows.map((r) => r.id)) + 1
    set((s) => ({ rows: [...s.rows, { id, store, amount }], version: s.version + 1, newOrders: s.newOrders + 1 }))
    const ms = get().touch(id, 'upd')
    get().pushTerm(`INSERT INTO orders (store, amount) VALUES ('${store}', ${amount})`, `order #${id} created · ${ms} ms`)
  },

  /* the analyst's report: revenue per store, scanning every row */
  report: async (where) => {
    const s0 = get()
    if (s0.busy) return
    if (where === 'wh' && !s0.wh) { get().pushTerm('report --on warehouse', 'not yet: run the ETL first to build the warehouse', 'hint'); return false }
    set({ busy: true, scanPeak: 0 })
    const rows = where === 'wh' ? s0.wh.rows : s0.rows
    const sums = Object.fromEntries(STORES.map((st) => [st, 0]))
    const step = where === 'wh' ? 32 : 95
    for (let i = 0; i < rows.length; i++) {
      sums[rows[i].store] += rows[i].amount
      set({ scan: { where, pos: i, sums: { ...sums } } })
      await sleep(step)
    }
    const secs = where === 'wh' ? 0.6 : 4.2
    const stale = where === 'wh' && s0.wh.version !== get().version
    set((s) => ({
      scan: null, busy: false,
      result: { where, sums, secs, version: where === 'wh' ? s0.wh.version : s.version, stale },
      runs: { ...s.runs, [where]: { secs, peak: s.scanPeak, trace: s.lat.slice() } },
      analystRuns: s.analystRuns + (where === 'oltp' ? 1 : 0),
      whQueries: s.whQueries + (where === 'wh' ? 1 : 0),
      staleReports: s.staleReports + (stale ? 1 : 0),
    }))
    const total = Object.values(sums).reduce((a, b) => a + b, 0)
    get().pushTerm(
      `SELECT store, SUM(amount) FROM orders GROUP BY store${where === 'wh' ? '  -- warehouse' : ''}`,
      `${rows.length} rows scanned · total $${total.toLocaleString()}${where === 'oltp' ? ` · customers waited up to ${get().runs.oltp.peak} ms` : ''}${stale ? '  ← missing the newest orders' : ''}`,
      where === 'oltp' || stale ? 'warn' : 'ok',
    )
  },

  /* extract → transform → load into the warehouse */
  etl: async () => {
    if (get().busy) return
    set({ busy: true })
    const rows = get().rows
    for (let i = 0; i < rows.length; i += 2) { set({ pipe: { phase: 'extract', pos: i } }); await sleep(45) }
    set({ pipe: { phase: 'transform', pos: 0 } }); await sleep(2200)
    const snap = rows.map((r) => ({ ...r }))
    for (let i = 0; i <= snap.length; i += 2) {
      set({ pipe: { phase: 'load', pos: i }, wh: { rows: snap.slice(0, i), version: get().version, inv: Math.round((i / snap.length) * 14), crm: Math.round((i / snap.length) * 10) } })
      await sleep(55)
    }
    set((s) => ({ pipe: null, busy: false, etlRuns: s.etlRuns + 1, wh: { rows: snap, version: s.version, inv: 14, crm: 10 } }))
    get().pushTerm('run etl --from orders,inventory,crm --to warehouse', `loaded ${snap.length} orders + 14 stock rows + 10 customer rows · snapshot v${get().version}`)
  },
}))

if (import.meta.env?.DEV) window.__work = useWork
