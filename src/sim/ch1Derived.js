// Lesson 1.2 simulator: one system of record (products) feeding three derived stores:
// a cache of hot items, a search index (word → ids) and an analytics summary.
// Updates propagate as pulses; propagation can be paused, stores wiped and rebuilt,
// and the source itself can be lost.
import { create } from 'zustand'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const SEED = [
  { id: 1, name: 'desk lamp', price: 55 },
  { id: 2, name: 'oak desk', price: 240 },
  { id: 3, name: 'desk chair', price: 130 },
  { id: 4, name: 'floor lamp', price: 80 },
  { id: 5, name: 'bookshelf', price: 160 },
  { id: 6, name: 'reading chair', price: 210 },
]
const HOT = [1, 2, 3]   // the cache only ever holds popular items

export const deriveCache = (src) => Object.fromEntries(src.filter((p) => HOT.includes(p.id)).map((p) => [p.id, { name: p.name, price: p.price }]))
export const deriveIndex = (src) => {
  const idx = {}
  src.forEach((p) => p.name.split(' ').forEach((w) => { (idx[w] ||= []).push(p.id) }))
  return idx
}
export const deriveStats = (src) => ({
  count: src.length,
  avg: Math.round(src.reduce((a, p) => a + p.price, 0) / Math.max(1, src.length)),
  max: Math.max(0, ...src.map((p) => p.price)),
})

const initial = () => ({
  source: SEED.map((p) => ({ ...p })),
  cache: deriveCache(SEED),
  index: deriveIndex(SEED),
  stats: deriveStats(SEED),
  lost: { source: false, cache: false, index: false, stats: false },
  recovered: null,     // after losing the source: rows rebuilt from derived copies
  prop: true,          // is the update pipeline running?
  pulses: [],          // { key, to }
  op: null,            // { type: 'write' | 'read' | 'rebuild', ... }
  busy: false,
  term: [],
  writes: 0, reads: 0, wiped: 0, rebuilds: 0, staleMax: 0, recoverTried: false,
  focus: null,         // the copy being introduced
  met: [],             // copies the learner has looked at
})

const MEET = {
  cache: ['show cache', 'cache: popular items only (3 of 6) · a fast copy, so common reads never touch the source'],
  index: ['show search index', 'search index: word → product ids · finds "desk" without reading every row'],
  stats: ['show analytics', 'analytics: count, average and top price · worked out ahead of time, not per question'],
}

let pulseKey = 1

/* how far each derived store has drifted from the source */
export const drift = (s) => {
  if (s.lost.source) return { cache: [], index: false, stats: false, total: 0 }
  const want = { cache: deriveCache(s.source), index: deriveIndex(s.source), stats: deriveStats(s.source) }
  const cache = s.lost.cache ? [] : Object.keys(want.cache).filter((id) => !s.cache[id] || s.cache[id].price !== want.cache[id].price).map(Number)
  const index = !s.lost.index && JSON.stringify(s.index) !== JSON.stringify(want.index)
  const stats = !s.lost.stats && JSON.stringify(s.stats) !== JSON.stringify(want.stats)
  return { cache, index, stats, total: cache.length + (index ? 1 : 0) + (stats ? 1 : 0) }
}

export const useDerived = create((set, get) => ({
  ...initial(),

  reset: () => set(initial()),
  settle: () => { if (!get().busy) set({ focus: null }) },

  /* introduce one derived store */
  meet: (which) => {
    set((s) => ({ focus: which, met: s.met.includes(which) ? s.met : [...s.met, which] }))
    get().pushTerm(...MEET[which])
  },

  /* a command that needs something done first: say so, and change nothing */
  notYet: (cmd, msg) => { get().pushTerm(cmd, `not yet: ${msg}`, 'hint'); return false },
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  pulse: (to) => {
    const key = pulseKey++
    set((s) => ({ pulses: [...s.pulses, { key, to }] }))
    setTimeout(() => set((s) => ({ pulses: s.pulses.filter((p) => p.key !== key) })), 900)
  },

  noteStale: () => { const d = drift(get()); if (d.total > get().staleMax) set({ staleMax: d.total }) },

  /* propagate the current source into one derived store */
  apply: (to) => {
    const s = get()
    if (s.lost[to]) return
    if (to === 'cache') set({ cache: deriveCache(s.source) })
    if (to === 'index') set({ index: deriveIndex(s.source) })
    if (to === 'stats') set({ stats: deriveStats(s.source) })
  },

  write: async (cmd, mutate, targets, id) => {
    if (get().busy || get().lost.source) return
    set({ busy: true })
    set((s) => ({ source: mutate(s.source), op: { type: 'write', id }, writes: s.writes + 1 }))
    await sleep(550)
    if (get().prop) {
      targets.forEach((t) => get().pulse(t))
      await sleep(700)
      targets.forEach((t) => get().apply(t))
      get().pushTerm(cmd, `written to the source of truth → copied to ${targets.join(', ')}`)
    } else {
      get().pushTerm(cmd, 'written to the source of truth · pipeline paused, copies not told', 'warn')
    }
    get().noteStale()
    set({ busy: false, op: null })
  },

  update: (id, price) => {
    const name = get().source.find((p) => p.id === id)?.name
    return get().write(`UPDATE products SET price = ${price} WHERE name = '${name}'`, (src) => src.map((p) => (p.id === id ? { ...p, price } : p)), HOT.includes(id) ? ['cache', 'stats'] : ['stats'], id)
  },
  insert: (name, price) => {
    const id = Math.max(...get().source.map((p) => p.id)) + 1
    return get().write(`INSERT INTO products VALUES ('${name}', ${price})`, (src) => [...src, { id, name, price }], ['index', 'stats'], id)
  },

  setProp: (on) => {
    set({ prop: on })
    get().pushTerm(on ? 'pipeline resume' : 'pipeline pause', on ? 'copies will hear about new writes again (old differences stay)' : 'writes now stop at the source', on ? 'ok' : 'warn')
  },

  search: async (word) => {
    if (get().busy) return
    const s0 = get()
    if (s0.lost.index) return get().pushTerm(`search "${word}"`, 'search index is gone: nothing to search with', 'warn')
    set({ busy: true })
    const ids = s0.index[word] || []
    set({ op: { type: 'read', step: 'index', word } }); await sleep(650)
    const out = []
    for (const id of ids) {
      const hit = !s0.lost.cache && s0.cache[id]
      set({ op: { type: 'read', step: hit ? 'cache' : 'source', word, id } }); await sleep(480)
      const row = hit ? s0.cache[id] : s0.source.find((p) => p.id === id)
      if (row) out.push(`${row.name} $${row.price}${hit ? ' (cache)' : ''}`)
    }
    set((s) => ({ busy: false, op: null, reads: s.reads + 1 }))
    get().pushTerm(`search "${word}"`, out.length ? out.join(' · ') : 'no matches')
  },

  wipe: (which) => {
    if (get().busy) return
    set((s) => ({ lost: { ...s.lost, [which]: true }, wiped: s.wiped + 1, [which]: which === 'stats' ? null : {} }))
    get().pushTerm(`drop ${which === 'index' ? 'search index' : which}`, 'gone. but it was derived, so…', 'warn')
  },

  rebuild: async (which) => {
    if (get().busy || get().lost.source) return
    set({ busy: true })
    const src = get().source
    set((s) => ({ lost: { ...s.lost, [which]: false }, [which]: which === 'stats' ? { count: 0, avg: 0, max: 0 } : {} }))
    for (let i = 1; i <= src.length; i++) {
      set({ op: { type: 'rebuild', which, pos: i - 1 } })
      const part = src.slice(0, i)
      if (which === 'cache') set({ cache: deriveCache(part) })
      if (which === 'index') set({ index: deriveIndex(part) })
      if (which === 'stats') set({ stats: deriveStats(part) })
      await sleep(260)
    }
    set((s) => ({ busy: false, op: null, rebuilds: s.rebuilds + 1 }))
    get().pushTerm(`rebuild ${which === 'index' ? 'search index' : which} --from source`, `replayed ${src.length} rows from the system of record · in sync`)
  },

  rebuildAll: async () => {
    for (const w of ['cache', 'index', 'stats']) await get().rebuild(w)
  },

  loseSource: () => {
    if (get().busy) return
    set((s) => ({ lost: { ...s.lost, source: true }, recovered: null }))
    get().pushTerm('rm -rf /var/lib/products', 'system of record destroyed', 'warn')
  },

  recover: async () => {
    if (get().busy) return
    if (!get().lost.source) return get().notYet('rebuild source --from cache,index,stats', 'the system of record is still here; drop it first')
    set({ busy: true })
    const s = get()
    // the cache kept whole rows, but only for hot items
    const rows = {}
    Object.entries(s.cache || {}).forEach(([id, r]) => { rows[id] = { id: +id, name: r.name, price: r.price, from: 'cache' } })
    // the index knows which ids exist, and a word or two per id, but not prices or exact names
    Object.entries(s.index || {}).forEach(([w, ids]) => ids.forEach((id) => { if (!rows[id]) rows[id] = { id, name: `…${w}…`, price: null, from: 'index' } }))
    const list = Object.values(rows).sort((a, b) => a.id - b.id)
    const out = []
    for (const r of list) { out.push(r); set({ recovered: [...out] }); await sleep(320) }
    const full = list.filter((r) => r.price != null).length
    set({ busy: false, recoverTried: true })
    get().pushTerm('rebuild source --from cache,index,stats', `recovered ${full} complete rows · ${list.length - full} partial · stats hold only totals`, 'warn')
  },
}))

if (import.meta.env?.DEV) window.__derived = useDerived
