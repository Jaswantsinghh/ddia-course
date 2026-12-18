// Lesson 3.3 simulator: a bike-share scheme stored as an append-only event log.
//   write side - commands are checked against the current state, then appended as events
//   read side  - views (read models) derived by folding the events in order
// Views can be thrown away and rebuilt by replaying the log, and new views can be built from old
// events. Replaying in the wrong order produces an impossible view.
import { create } from 'zustand'

export const DOCKS = ['A', 'B', 'C']
export const RIDERS = ['rin', 'teo', 'mai']
const SEED = [
  { type: 'added', bike: 1, dock: 'A' }, { type: 'added', bike: 2, dock: 'A' },
  { type: 'added', bike: 3, dock: 'B' }, { type: 'added', bike: 4, dock: 'B' },
  { type: 'added', bike: 5, dock: 'C' }, { type: 'added', bike: 6, dock: 'C' },
  { type: 'rented', bike: 3, rider: 'rin' }, { type: 'returned', bike: 3, dock: 'B', rider: 'rin' }, // yesterday's ride
]

export const emptyDocks = () => ({ docks: Object.fromEntries(DOCKS.map((d) => [d, []])), out: {}, problems: [] })

// Fold one event into the "bikes at each dock" view. Records a problem instead of crashing when an
// event makes no sense in the current state (which only happens when events arrive out of order).
export function applyDock(v, e) {
  const docks = Object.fromEntries(Object.entries(v.docks).map(([k, b]) => [k, [...b]]))
  const out = { ...v.out }
  const problems = [...v.problems]
  if (e.type === 'added') docks[e.dock].push(e.bike)
  if (e.type === 'rented') {
    const at = Object.keys(docks).find((d) => docks[d].includes(e.bike))
    if (!at) problems.push(`#${e.n}: bike ${e.bike} rented, but it isn't at any dock`)
    else docks[at] = docks[at].filter((b) => b !== e.bike)
    out[e.bike] = e.rider
  }
  if (e.type === 'returned') {
    if (!out[e.bike]) problems.push(`#${e.n}: bike ${e.bike} returned, but nobody had it`)
    delete out[e.bike]
    docks[e.dock].push(e.bike)
  }
  return { docks, out, problems }
}
export function applyRides(v, e) {
  if (e.type !== 'rented') return v
  return { ...v, [e.rider]: (v[e.rider] || 0) + 1 }
}

const initial = () => {
  const log = SEED.map((e, i) => ({ ...e, n: i + 1, seed: true }))
  return {
    log,
    view: log.reduce(applyDock, emptyDocks()),
    rides: null,          // the second view, once built
    replaying: null,      // { view: 'docks' | 'rides', at: n }
    replayed: 0,
    lastCmd: null,        // { text, ok, why }
    lagging: null,        // event number the views haven't caught up with yet
    userEvents: 0, rebuilt: false, ridesBuilt: false, shuffled: false, rejected: 0,
    term: [],
    busy: false,
  }
}

let gen = 0
export const LAG_MS = 700 // how long the views trail the log after each event
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export const useEvents = create((set, get) => ({
  ...initial(),
  reset: () => { gen++; set(initial()) },
  // a new step starts with an empty write-side line, so its own command is the one shown
  settle: () => { if (!get().busy) set({ lastCmd: null }) },
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  // Write side: check the command against the current view, then append an event (or refuse).
  rent: (bike, rider) => {
    const s = get()
    if (s.busy) return
    const text = `${rider} rents bike ${bike}`
    if (s.view.out[bike]) {
      set({ lastCmd: { text, ok: false, why: `bike ${bike} is out with ${s.view.out[bike]}` }, rejected: s.rejected + 1 })
      get().pushTerm(text, `refused: bike ${bike} is out with ${s.view.out[bike]} · no event written`, 'warn')
      return false
    }
    return get().append({ type: 'rented', bike, rider }, text)
  },
  giveBack: (bike, dock) => {
    const s = get()
    if (s.busy) return
    const text = `return bike ${bike} at dock ${dock}`
    if (!s.view.out[bike]) {
      set({ lastCmd: { text, ok: false, why: `bike ${bike} isn't out` }, rejected: s.rejected + 1 })
      get().pushTerm(text, `refused: bike ${bike} isn't out · no event written`, 'warn')
      return false
    }
    return get().append({ type: 'returned', bike, dock, rider: s.view.out[bike] }, text)
  },
  append: (e, text) => {
    const s = get()
    const ev = { ...e, n: s.log.length + 1 }
    // the event is durable at once; the views catch up a moment later (the read side lags)
    set({ log: [...s.log, ev], lastCmd: { text, ok: true }, userEvents: s.userEvents + 1, busy: true, lagging: ev.n })
    get().pushTerm(text, `event #${ev.n} appended: ${describe(ev)}`)
    const my = gen
    setTimeout(() => {
      if (my !== gen) return
      set((x) => ({ view: applyDock(x.view, ev), rides: x.rides ? applyRides(x.rides, ev) : null, busy: false, lagging: null }))
    }, LAG_MS)
    return true
  },

  // Throw a view away and rebuild it by replaying the whole log, one event at a time.
  replay: async (which = 'docks', order = 'log') => {
    const s = get()
    if (s.busy) return
    const my = ++gen
    let events = s.log
    if (order === 'shuffled') events = swapPairs(s.log)
    // during a wrong-order replay the log panel shows the order actually applied
    const applied = order === 'shuffled' ? events.map((e) => ({ n: e.n, moved: !!e.moved })) : null
    set({ busy: true, replaying: { view: which, at: 0, deleted: which === 'docks', applied }, replayed: 0 })
    if (which === 'docks') set({ view: emptyDocks() })
    else set({ rides: {} })
    get().pushTerm(
      which === 'rides' ? 'build a new view: rides per rider' : order === 'shuffled' ? 'replay in the wrong order' : 'delete the dock view and replay the log',
      `reading ${events.length} events from #1`,
      order === 'shuffled' ? 'warn' : 'ok',
    )
    // let the empty view be seen before it refills
    if (which === 'docks') { await wait(600); if (my !== gen) return }
    for (const e of events) {
      await wait(events.length > 12 ? 150 : 220)
      if (my !== gen) return
      set((x) => ({
        replaying: { view: which, at: e.n, applied },
        replayed: x.replayed + 1,
        ...(which === 'docks' ? { view: applyDock(x.view, e) } : { rides: applyRides(x.rides, e) }),
      }))
    }
    const v = get().view
    set((x) => ({
      busy: false, replaying: null,
      rebuilt: x.rebuilt || (which === 'docks' && order === 'log'),
      ridesBuilt: x.ridesBuilt || which === 'rides',
      shuffled: x.shuffled || order === 'shuffled',
    }))
    if (order === 'shuffled') get().pushTerm('check the view', `${v.problems.length} impossible events: the view no longer matches reality`, 'warn')
    else get().pushTerm('check the view', which === 'rides' ? 'built from events recorded before this view existed' : 'same answer as before it was deleted')
  },
  // put the view right again after the wrong-order replay
  repair: () => { if (!get().busy) get().replay('docks', 'log') },

  seed: (what) => {
    gen++
    const s = initial()
    const script = [
      { type: 'rented', bike: 1, rider: 'rin' }, { type: 'returned', bike: 1, dock: 'C', rider: 'rin' },
      { type: 'rented', bike: 4, rider: 'teo' }, { type: 'returned', bike: 4, dock: 'A', rider: 'teo' },
    ]
    for (const e of script) {
      const ev = { ...e, n: s.log.length + 1 }
      s.log.push(ev); s.view = applyDock(s.view, ev); s.userEvents++
    }
    if (what === 'rebuilt' || what === 'rides') s.rebuilt = true
    if (what === 'rides') { s.rides = s.log.reduce(applyRides, {}); s.ridesBuilt = true }
    set(s)
  },
}))

export function describe(e) {
  if (e.type === 'added') return `bike ${e.bike} added at dock ${e.dock}`
  if (e.type === 'rented') return `bike ${e.bike} rented by ${e.rider}`
  return `bike ${e.bike} returned at dock ${e.dock}`
}
// wrong order: every return arrives just before the rental it belongs to
function swapPairs(log) {
  const out = [...log]
  for (let i = 0; i < out.length; i++) {
    const r = out[i]
    if (r.type !== 'returned' || r.moved) continue
    let j = i - 1
    while (j >= 0 && !(out[j].type === 'rented' && out[j].bike === r.bike)) j--
    if (j < 0) continue
    out.splice(i, 1)
    out.splice(j, 0, { ...r, moved: true })
  }
  return out
}

if (import.meta.env?.DEV && typeof window !== 'undefined') window.__events = useEvents
