// Lesson 3.4 simulator: the same question asked imperatively (a hand-written loop) and
// declaratively (a query the database plans for itself), plus a small ratings table pivoted into a
// matrix (the dataframe / array view of data).
import { create } from 'zustand'

export const CELLS = 100                      // the table drawn as 100 blocks of rows
export const LISBON = [7, 19, 33, 58, 81]     // blocks holding Lisbon orders (5%)
const SHARE = LISBON.length / CELLS
const NS_SCAN = 0.9                           // ms per 1,000 rows checked in a scan
const NS_INDEX = 2                            // ms per 1,000 rows fetched through an index

export const RATINGS = [
  ['rin', 'Dune', 5], ['rin', 'Heat', 3], ['teo', 'Dune', 4], ['teo', 'Alien', 5],
  ['mai', 'Heat', 5], ['mai', 'Up', 4], ['ken', 'Up', 2], ['ken', 'Alien', 3], ['ola', 'Dune', 2],
]
export const USERS = ['rin', 'teo', 'mai', 'ken', 'ola']
export const FILMS = ['Dune', 'Heat', 'Alien', 'Up']

const initial = () => ({
  rows: 10_000,
  index: false,
  lanes: { loop: null, query: null },      // { rows, ms, plan, cells: [block indexes touched] }
  sweep: { loop: null, query: null },      // block reached by the running animation
  runsSmall: 0, runsAfterIndex: { loop: false, query: false },
  ixLit: false,                            // the index entry is being read (lit before the blocks)
  matrix: null,                            // { filled: number } while pivoting / done
  pivoted: false,
  term: [],
  busy: false,
})

let gen = 0
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const fmt = (n) => n.toLocaleString('en-US')

export const useQuery = create((set, get) => ({
  ...initial(),
  reset: () => { gen++; set(initial()) },
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  planFor: () => (get().index ? 'index' : 'scan'),

  run: async (which) => {
    const s = get()
    if (s.busy) return
    const my = ++gen
    const plan = which === 'loop' ? 'loop' : get().planFor()
    const usesIndex = plan === 'index'
    const touched = usesIndex ? LISBON : [...Array(CELLS).keys()]
    const rows = usesIndex ? Math.round(s.rows * SHARE) : s.rows
    const ms = Math.max(1, Math.round((rows / 1000) * (usesIndex ? NS_INDEX : NS_SCAN)))
    set((x) => ({ busy: true, sweep: { ...x.sweep, [which]: -1 }, lanes: { ...x.lanes, [which]: null } }))
    get().pushTerm(
      which === 'loop' ? 'run your loop' : 'run the query',
      which === 'loop' ? `checking all ${fmt(s.rows)} orders, one by one` : `the database chose: ${usesIndex ? 'look up "Lisbon" in the index on city' : 'scan the whole table'}`,
    )
    // an indexed run reads the index first, then fetches the blocks it points at
    if (which === 'query') set({ ixLit: usesIndex })
    if (usesIndex) { await wait(400); if (my !== gen) return }
    const step = usesIndex ? 1 : 4
    for (let i = 0; i < touched.length; i += step) {
      await wait(usesIndex ? 140 : 28)
      if (my !== gen) return
      set((x) => ({ sweep: { ...x.sweep, [which]: touched[Math.min(i + step - 1, touched.length - 1)] } }))
    }
    set((x) => ({
      busy: false,
      sweep: { ...x.sweep, [which]: null },
      lanes: { ...x.lanes, [which]: { rows, ms, plan, cells: touched } },
      runsSmall: x.rows === 10_000 ? x.runsSmall + 1 : x.runsSmall,
      runsAfterIndex: x.index ? { ...x.runsAfterIndex, [which]: true } : x.runsAfterIndex,
    }))
    get().pushTerm(`→ ${fmt(Math.round(s.rows * SHARE))} orders to Lisbon`, `${fmt(rows)} rows ${usesIndex ? 'fetched' : 'checked'} · ${fmt(ms)} ms`)
  },

  grow: () => {
    const s = get()
    if (s.busy || s.rows === 1_000_000) return
    set({ rows: 1_000_000, lanes: { loop: null, query: null }, runsAfterIndex: { loop: false, query: false } })
    get().pushTerm('the shop grows', 'orders table: 1,000,000 rows', 'warn')
  },
  addIndex: () => {
    const s = get()
    if (s.busy || s.index) return
    set({ index: true, lanes: { loop: null, query: null } })
    get().pushTerm('CREATE INDEX ON orders (city)', 'index built · no application code changed')
  },

  pivot: async () => {
    const s = get()
    if (s.busy || s.pivoted) return
    const my = ++gen
    set({ busy: true, matrix: { filled: 0 } })
    get().pushTerm('pivot ratings: one row per person, one column per film', `${RATINGS.length} rows in`)
    for (let i = 1; i <= RATINGS.length; i++) {
      await wait(260)
      if (my !== gen) return
      set({ matrix: { filled: i } })
    }
    set({ busy: false, pivoted: true })
    get().pushTerm('→ a 5 × 4 matrix', `${RATINGS.length} cells filled · ${USERS.length * FILMS.length - RATINGS.length} left empty`)
  },

  seed: (what) => {
    gen++
    const s = initial()
    if (what === 'indexed') {
      s.rows = 1_000_000; s.index = true; s.runsSmall = 2
      s.lanes = {
        loop: { rows: 1_000_000, ms: 900, plan: 'loop', cells: [...Array(CELLS).keys()] },
        query: { rows: 50_000, ms: 100, plan: 'index', cells: LISBON },
      }
      s.runsAfterIndex = { loop: true, query: true }
    }
    set(s)
  },
}))

if (import.meta.env?.DEV && typeof window !== 'undefined') window.__query = useQuery
