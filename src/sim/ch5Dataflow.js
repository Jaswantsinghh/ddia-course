// Lesson 5.4 simulator: three ways encoded data flows between processes.
//   db     - rows written by many past versions of the code, read by today's version
//   rpc    - a checkout calls a payments service over the network; replies can get lost
//   broker - a parcel service publishes events to a broker; consumers can be down for a while
import { create } from 'zustand'

// ── database: rows written over the years, each tagged with its schema version ──
export const ROWS = [
  { id: 'PX-1022', year: 2021, ver: 1, fields: { parcelId: 'PX-1022', weightGrams: 410 } },
  { id: 'PX-1877', year: 2022, ver: 1, fields: { parcelId: 'PX-1877', weightGrams: 1250 } },
  { id: 'PX-2930', year: 2023, ver: 2, fields: { parcelId: 'PX-2930', weightGrams: 880, note: 'side gate' } },
  { id: 'PX-3361', year: 2024, ver: 3, fields: { parcelId: 'PX-3361', weightGrams: 3020, note: '', signedBy: 'A. Osei' } },
  { id: 'PX-4471', year: 2025, ver: 3, fields: { parcelId: 'PX-4471', weightGrams: 2300, note: 'neighbour', signedBy: '' } },
  { id: 'PX-5180', year: 2026, ver: 4, fields: { parcelId: 'PX-5180', weightGrams: 640, note: '', signedBy: '', co2Grams: 95 } },
]
// what today's code uses when a column is missing; co2Grams has no honest number, so it's unknown
export const DEFAULTS = { note: '', signedBy: '', co2Grams: null }
export const TODAY_FIELDS = ['parcelId', 'weightGrams', 'note', 'signedBy', 'co2Grams']

const initial = () => ({
  // db
  readRows: {},            // id -> { filled: [field names from defaults] }
  readingRow: null,
  rewritten: 0,
  // rpc
  calls: [],               // { order, phase, lost, key, retry, result }
  charges: [],             // { order, key }
  idempotency: false,
  timeouts: 0, duplicates: 0, retriedSafe: 0,
  packet: null,            // { dir: 'req' | 'res', lost, order }
  // broker
  queue: [],               // messages waiting
  delivered: { email: [], analytics: [] },
  emailUp: true,
  published: 0, waitedMax: 0, drained: false, sent: [], crashed: false,
  flying: null,            // { to, msg }
  term: [],
  busy: false,
})

let gen = 0
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export const useDataflow = create((set, get) => ({
  ...initial(),
  reset: () => { gen++; set(initial()) },
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  // ── database ──
  readAll: async () => {
    const s = get()
    if (s.busy) return false
    const my = ++gen
    set({ busy: true, readRows: {} })
    let filled = 0
    for (const r of ROWS) {
      set({ readingRow: r.id })
      await wait(380)
      if (my !== gen) return
      const f = TODAY_FIELDS.filter((k) => !(k in r.fields))
      filled += f.length
      set((x) => ({ readRows: { ...x.readRows, [r.id]: { filled: f } } }))
    }
    set({ busy: false, readingRow: null })
    get().pushTerm('read every parcel with today\'s code (v5)', `${ROWS.length} rows from 4 schema versions · ${filled} values filled from defaults · 0 rows rewritten`)
    return true
  },

  // ── services ──
  pay: async (order, { loseReply = false } = {}) => {
    const s = get()
    if (s.busy) return false
    if (s.calls.some((c) => c.order === order)) { get().pushTerm(`pay for order ${order}`, 'already sent: retry it instead', 'warn'); return false }
    if (order >= 3 && !s.idempotency) { get().pushTerm(`pay for order ${order}`, 'not yet: switch the idempotency key on first', 'warn'); return false }
    return get().send(order, loseReply, false)
  },
  retry: async (order) => {
    const s = get()
    if (s.busy) return false
    if (order >= 3 && !s.idempotency) { get().pushTerm(`retry order ${order}`, 'not yet: switch the idempotency key on first', 'warn'); return false }
    const c = s.calls.find((x) => x.order === order)
    if (!c || c.phase !== 'timeout') { get().pushTerm(`retry order ${order}`, c ? 'nothing to retry: that call already got its answer' : 'nothing to retry: that order was never sent', 'warn'); return false }
    return get().send(order, false, true)
  },
  send: async (order, loseReply, isRetry) => {
    const my = ++gen
    const s = get()
    const key = s.idempotency ? `pay-${order}` : null
    const call = { order, phase: 'sent', lost: loseReply, key, retry: isRetry }
    set((x) => ({ busy: true, calls: [...x.calls.filter((c) => c.order !== order), call], packet: { dir: 'req', order } }))
    await wait(700)
    if (my !== gen) return
    // the server: with a key it has seen before, it returns the earlier result instead of charging
    const seen = key && get().charges.some((c) => c.key === key)
    if (!seen) set((x) => ({ charges: [...x.charges, { order, key }] }))
    const n = get().charges.filter((c) => c.order === order).length
    set({ packet: { dir: 'res', order, lost: loseReply } })
    await wait(700)
    if (my !== gen) return
    if (loseReply) {
      set({ packet: null })
      set((x) => ({ calls: x.calls.map((c) => (c.order === order ? { ...c, phase: 'waiting' } : c)) }))
      await wait(900)
      if (my !== gen) return
      set((x) => ({ busy: false, timeouts: x.timeouts + 1, calls: x.calls.map((c) => (c.order === order ? { ...c, phase: 'timeout' } : c)) }))
      get().pushTerm(`pay for order ${order}: £24`, 'timed out · no reply arrived', 'warn')
      return true
    }
    set((x) => ({
      busy: false, packet: null,
      calls: x.calls.map((c) => (c.order === order ? { ...c, phase: 'ok' } : c)),
      duplicates: isRetry && n > 1 ? x.duplicates + 1 : x.duplicates,
      retriedSafe: isRetry && seen ? x.retriedSafe + 1 : x.retriedSafe,
    }))
    if (isRetry && seen) get().pushTerm(`retry order ${order} (key ${key})`, 'payments: seen this key before → returned the first result · no new charge')
    else if (isRetry) get().pushTerm(`retry order ${order}`, `ok · order ${order} has now been charged ${n} times`, 'warn')
    else get().pushTerm(`pay for order ${order}: £24`, 'ok · charged once')
    return true
  },
  setIdempotency: (on) => {
    if (get().busy) return false
    set({ idempotency: on })
    get().pushTerm('checkout: send an idempotency key with each payment', 'key = the order number, the same on every retry')
    return true
  },

  // ── broker ──
  setEmail: async (up) => {
    const s = get()
    if (s.busy || s.emailUp === up) return false
    if (up && !s.queue.length) { get().pushTerm('restart the email service', 'not yet: publish an event while it\'s down first', 'warn'); return false }
    set({ emailUp: up, crashed: s.crashed || !up })
    get().pushTerm(up ? 'restart the email service' : 'email service crashes', up ? `back up · ${s.queue.length} message${s.queue.length === 1 ? '' : 's'} waiting for it` : 'down · the parcel service carries on regardless', up ? 'ok' : 'warn')
    if (up && s.queue.length) {
      const my = ++gen
      set({ busy: true })
      for (const m of [...s.queue]) {
        set({ flying: { to: 'email', msg: m } })
        await wait(450)
        if (my !== gen) return
        set((x) => ({ queue: x.queue.slice(1), delivered: { ...x.delivered, email: [...x.delivered.email, m] }, flying: null }))
      }
      set({ busy: false, drained: true })
      get().pushTerm('email service catches up', 'every waiting message delivered, in order')
    }
    return true
  },
  publish: async (msg) => {
    const s = get()
    if (s.busy) return false
    if (!s.crashed) { get().pushTerm(`publish "${msg}"`, 'not yet: crash the email service first, to see what the broker does', 'warn'); return false }
    const my = ++gen
    set({ busy: true, published: s.published + 1, sent: [...s.sent, msg], flying: { to: 'broker', msg } })
    await wait(450)
    if (my !== gen) return
    set((x) => ({ flying: { to: 'analytics', msg }, delivered: { ...x.delivered, analytics: [...x.delivered.analytics, msg] } }))
    if (get().emailUp) {
      await wait(350)
      if (my !== gen) return
      set((x) => ({ delivered: { ...x.delivered, email: [...x.delivered.email, msg] } }))
    } else set((x) => ({ queue: [...x.queue, msg], waitedMax: Math.max(x.waitedMax, x.queue.length + 1) }))
    await wait(250)
    if (my !== gen) return
    set({ flying: null, busy: false })
    get().pushTerm(`publish "${msg}"`, get().emailUp ? 'delivered to email and analytics' : `analytics got it · email is down, so the broker holds it (${get().queue.length} waiting)`)
    return true
  },

  seed: (what) => {
    gen++
    const s = initial()
    if (what === 'timeout' || what === 'double') {
      s.calls = [{ order: 1, phase: 'ok' }, { order: 2, phase: what === 'double' ? 'ok' : 'timeout', lost: true, retry: what === 'double' }]
      s.charges = what === 'double' ? [{ order: 1 }, { order: 2 }, { order: 2 }] : [{ order: 1 }, { order: 2 }]
      s.timeouts = 1
      if (what === 'double') s.duplicates = 1
    }
    set(s)
  },
}))

if (import.meta.env?.DEV && typeof window !== 'undefined') window.__dataflow = useDataflow
