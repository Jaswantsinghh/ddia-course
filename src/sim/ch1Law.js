// Lesson 1.5 simulator: a bike-share app, first as one program and then split into services
// (a request crosses the network once per hop, and a slow service leaves an unknown outcome),
// and the same app's data when one rider asks to be erased (every copy has to be found).
import { create } from 'zustand'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/* ── part 1: one program or many services ── */
export const MODULES = [
  { key: 'accounts', team: 'riders team', does: 'check the rider' },
  { key: 'bikes', team: 'fleet team', does: 'unlock bike 17' },
  { key: 'payments', team: 'billing team', does: 'hold $2' },
  { key: 'receipts', team: 'support team', does: 'send a receipt' },
]

/* ── part 2: where one rider's data lives ── */
export const RIDER = 42
const RIDERS = [
  { id: 17, name: 'Ana P.' },
  { id: 42, name: 'Kofi M.' },
  { id: 58, name: 'Lena S.' },
  { id: 63, name: 'Ravi K.' },
]
const LOG = [
  { n: 1, rider: 17, ev: 'ride 3.1 km' },
  { n: 2, rider: 42, ev: 'ride 1.4 km' },
  { n: 3, rider: 58, ev: 'ride 5.0 km' },
  { n: 4, rider: 42, ev: 'ride 2.2 km' },
  { n: 5, rider: 63, ev: 'ride 0.8 km' },
  { n: 6, rider: 17, ev: 'ride 4.6 km' },
  { n: 7, rider: 42, ev: 'ride 3.3 km' },
  { n: 8, rider: 58, ev: 'ride 1.9 km' },
]
// analytics is derived from the riders table and the ride log: rides per rider
const ridesPer = (riders, log) => riders.map((r) => ({ id: r.id, rides: log.filter((e) => e.rider === r.id).length }))
export const STORE_NAMES = { riders: 'riders table', log: 'ride log', stats: 'analytics copy', backup: 'nightly backup' }

const initial = () => ({
  // services
  split: false, slow: false,
  trace: null,          // { at: module index | null, hop: link index | null, status: 'ok' | 'timeout' }
  last: null,           // { ms, hops, outcome }
  traces: 0, splitTraces: 0, unknown: 0,
  // erasure
  riders: RIDERS.map((r) => ({ ...r })),
  log: LOG.map((e) => ({ ...e })),
  stats: ridesPer(RIDERS, LOG),
  backup: { riders: RIDERS.length, log: LOG.length, holds: true },
  found: false,         // has the learner searched every store for the rider?
  op: null,             // { type: 'find' | 'rewrite' | 'rebuild', store, pos }
  busy: false,
  term: [],
})

/* where the rider still appears, store by store */
export const holding = (s) => ({
  riders: s.riders.filter((r) => r.id === RIDER).length,
  log: s.log.filter((e) => e.rider === RIDER).length,
  stats: s.stats.filter((r) => r.id === RIDER).length,
  backup: s.backup.holds ? 1 + LOG.filter((e) => e.rider === RIDER).length : 0,
})

export const useLaw = create((set, get) => ({
  ...initial(),
  reset: () => set(initial()),
  settle: () => { if (!get().busy) set({ op: null, trace: null }) },
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),
  notYet: (cmd, msg) => { get().pushTerm(cmd, `not yet: ${msg}`, 'hint'); return false },

  /* follow one "rent a bike" request through the app */
  rent: async () => {
    if (get().busy) return
    const { split, slow } = get()
    set({ busy: true })
    let ms = 0
    for (let i = 0; i < MODULES.length; i++) {
      if (i > 0) {
        set({ trace: { at: null, hop: i - 1, status: 'ok' } })
        if (split && slow && MODULES[i].key === 'payments') {
          await sleep(1400)
          set((s) => ({ busy: false, trace: { at: null, hop: i - 1, status: 'timeout' }, unknown: s.unknown + 1, splitTraces: s.splitTraces + 1, traces: s.traces + 1, last: { ms: null, hops: i, outcome: 'unknown' } }))
          get().pushTerm('trace "rent a bike"', 'no reply from payments after 2,000 ms · was the $2 held or not? nobody knows', 'warn')
          return
        }
        await sleep(split ? 420 : 140)
        ms += split ? 28 + Math.round(Math.random() * 8) : 0
      }
      set({ trace: { at: i, hop: null, status: 'ok' } })
      await sleep(320)
      ms += 1
    }
    const hops = split ? MODULES.length - 1 : 0
    set((s) => ({ busy: false, trace: null, traces: s.traces + 1, splitTraces: s.splitTraces + (split ? 1 : 0), last: { ms, hops, outcome: 'ok' } }))
    get().pushTerm('trace "rent a bike"', split
      ? `bike unlocked · ${hops} network hops · ${ms} ms · ${hops} places a reply could get lost`
      : `bike unlocked · ${MODULES.length} function calls inside one program · 0 network hops · ${ms} ms`)
  },

  splitUp: () => {
    if (get().split) return false
    set({ split: true, trace: null })
    get().pushTerm('split the app into 4 services', '4 programs, 4 deploys · each team ships on its own · every call between them now crosses the network')
  },

  slowPayments: () => {
    if (!get().split) return get().notYet('slow down payments', 'split the app first (inside one program, payments is just a function call)')
    set({ slow: true })
    get().pushTerm('slow down payments', 'payments is overloaded · calls to it hang')
  },

  /* look for the rider in every store */
  find: async () => {
    if (get().busy) return
    set({ busy: true })
    for (const store of ['riders', 'log', 'stats', 'backup']) {
      set({ op: { type: 'find', store } })
      await sleep(450)
    }
    const h = holding(get())
    const places = Object.values(h).filter(Boolean).length
    const records = Object.values(h).reduce((a, b) => a + b, 0)
    set({ busy: false, op: null, found: true })
    get().pushTerm(`find rider-${RIDER} everywhere`, `rider-${RIDER} found in ${places} places · ${records} records`)
  },

  deleteRider: () => {
    if (get().busy) return
    if (!get().found) return get().notYet(`DELETE FROM riders WHERE id = ${RIDER}`, `find every copy of rider-${RIDER} first`)
    if (!get().riders.some((r) => r.id === RIDER)) return false
    set((s) => ({ riders: s.riders.filter((r) => r.id !== RIDER) }))
    const left = Object.entries(holding(get())).filter(([, n]) => n).map(([k]) => STORE_NAMES[k])
    get().pushTerm(`DELETE FROM riders WHERE id = ${RIDER}`, `1 row deleted · still holding rider-${RIDER}: ${left.join(', ')}`)
  },

  /* the log is append-only: write a new file without the rider, then swap it in */
  rewriteLog: async () => {
    if (get().busy) return
    if (!get().found) return get().notYet('rewrite ride-log', `find every copy of rider-${RIDER} first`)
    if (!get().log.some((e) => e.rider === RIDER)) return false
    set({ busy: true })
    const old = get().log
    for (let i = 0; i < old.length; i++) { set({ op: { type: 'rewrite', store: 'log', pos: i } }); await sleep(260) }
    const removed = old.filter((e) => e.rider === RIDER).length
    set({ busy: false, op: null, log: old.filter((e) => e.rider !== RIDER) })
    get().pushTerm('rewrite ride-log --without rider-42', `the log can't be edited in place: copied ${old.length - removed} entries to a new file, skipped ${removed}, deleted the old file`)
  },

  rebuildStats: async () => {
    if (get().busy) return
    if (!get().found) return get().notYet('rebuild analytics', `find every copy of rider-${RIDER} first`)
    set({ busy: true })
    const { riders, log } = get()
    for (let i = 0; i < riders.length; i++) { set({ op: { type: 'rebuild', store: 'stats', pos: i } }); await sleep(300) }
    set({ busy: false, op: null, stats: ridesPer(riders, log) })
    const still = riders.some((r) => r.id === RIDER)
    get().pushTerm('rebuild analytics --from riders,ride-log', still
      ? `rebuilt · rider-${RIDER} is still in the riders table, so they're back in the copy`
      : `rebuilt from the source · rider-${RIDER} is gone from the copy`, still ? 'warn' : 'ok')
  },
}))

if (import.meta.env?.DEV) window.__law = useLaw
