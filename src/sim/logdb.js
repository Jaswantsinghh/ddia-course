// The world's simplest database, simulated faithfully:
// an append-only log file + an optional in-memory hash index (key → byte offset).
// The visuals read this store; nothing here knows about React components.
import { create } from 'zustand'

const enc = new TextEncoder()
const lineOf = (k, v) => `${k},${v}\n`
const byteLen = (s) => enc.encode(s).length

const CITIES = ['Lisbon', 'Kyoto', 'Oslo', 'Lagos', 'Quito', 'Hanoi', 'Perth', 'Tunis', 'Riga', 'Lima',
  'Accra', 'Seoul', 'Cusco', 'Dakar', 'Bergen', 'Porto', 'Nairobi', 'Turin', 'Busan', 'Malmo', 'Lyon', 'Austin']

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// animate a 0..n sweep over `ms`, calling onTick(pos) each frame
function sweep(n, ms, onTick) {
  // timer-driven (not rAF) so it always completes, even in throttled/background tabs;
  // progress is computed from elapsed time, so a slow tick just jumps further ahead.
  return new Promise((resolve) => {
    const t0 = performance.now()
    const tick = () => {
      const p = Math.min(1, (performance.now() - t0) / ms)
      onTick(Math.min(n - 1, Math.floor(p * n)))
      if (p < 1) setTimeout(tick, 16)
      else resolve()
    }
    tick()
  })
}

const initial = () => ({
  records: [],          // { i, key, value, offset, len }
  bytes: 0,
  index: {},            // key -> { offset, i }
  indexOn: false,
  ram: 'ok',            // 'ok' | 'wiped' | 'rebuilding'
  op: null,             // current animation: see actions
  lastRead: null,       // { key, value, steps, mode, found }
  lastWrite: null,      // { key, value, ops, i }
  term: [],             // terminal lines { cmd, out, tone }
  busy: false,
  restarts: 0,
  bulkLoads: 0,
  recovery: null,       // { records, ms, done } — the cost of the last restart's rebuild
})

export const useDB = create((set, get) => ({
  ...initial(),

  reset: () => set(initial()),
  // Called by the player on step change: drop the last action's highlight unless it is still animating.
  settle: () => { if (!get().busy) set({ op: null }) },

  pushTerm: (cmd, out, tone = 'ok') =>
    set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  // db_set: append one line. If the index is on, also update the map (2 operations).
  dbSet: (key, value) => {
    const s = get()
    if (s.busy) return
    key = String(key)
    const line = lineOf(key, value)
    const rec = { i: s.records.length, key, value, offset: s.bytes, len: byteLen(line) }
    const index = s.indexOn && s.ram === 'ok' ? { ...s.index, [key]: { offset: rec.offset, i: rec.i } } : s.index
    set({
      records: [...s.records, rec],
      bytes: s.bytes + rec.len,
      index,
      lastWrite: { key, value, ops: s.indexOn ? 2 : 1, i: rec.i, t: Date.now(), newKey: s.indexOn && !s.index[key] },
      op: { type: 'set', i: rec.i, key, t: Date.now() },
    })
    get().pushTerm(`db_set ${key} ${value}`, s.indexOn ? `appended @ byte ${rec.offset} · map[${key}] = ${rec.offset}` : `appended @ byte ${rec.offset}`)
  },

  // db_get: with no index, read the WHOLE file (the last match wins).
  // With an index, look up the offset and jump straight to it.
  dbGet: async (key) => {
    const s = get()
    if (s.busy) return
    key = String(key)
    const n = s.records.length
    if (n === 0) return get().pushTerm(`db_get ${key}`, '(empty file)', 'warn')

    if (s.indexOn && s.ram === 'ok') {
      const hit = s.index[key]
      set({ busy: true, op: { type: 'jump', key, target: hit ? hit.i : null, t: Date.now() } })
      await sleep(900)
      const rec = hit ? get().records[hit.i] : null
      set({
        busy: false,
        op: { type: 'jumpDone', key, target: hit ? hit.i : null, at: Date.now() },
        lastRead: { key, value: rec?.value ?? null, steps: hit ? 1 : 0, mode: 'jump', found: hit ? hit.i : null, n, t: Date.now() },
      })
      get().pushTerm(`db_get ${key}`, rec ? `${rec.value}   ← map said byte ${hit.offset}, read 1 record` : 'not found   ← map has no entry, read 0 records', rec ? 'ok' : 'warn')
      return
    }

    // full scan
    const ms = n <= 12 ? 320 * n : Math.min(2600, 900 + n * 0.85)
    let lastMatch = null
    set({ busy: true, op: { type: 'scan', key, pos: 0, lastMatch: null } })
    const recs = s.records
    await sweep(n, ms, (pos) => {
      for (let j = (get().op?.pos ?? 0); j <= pos; j++) if (recs[j].key === key) lastMatch = j
      set({ op: { type: 'scan', key, pos, lastMatch } })
    })
    for (let j = 0; j < n; j++) if (recs[j].key === key) lastMatch = j
    const rec = lastMatch != null ? recs[lastMatch] : null
    set({
      busy: false,
      op: { type: 'scanDone', key, pos: n - 1, lastMatch, at: Date.now() },
      lastRead: { key, value: rec?.value ?? null, steps: n, mode: 'scan', found: lastMatch, n, t: Date.now() },
    })
    get().pushTerm(`db_get ${key}`, rec ? `${rec.value}   ← scanned all ${n.toLocaleString()} records` : `not found   ← scanned all ${n.toLocaleString()} records`, rec ? 'ok' : 'warn')
  },

  // load many random records at once (keys 100–9999 so they never collide with the demo keys)
  bulk: (count) => {
    const s = get()
    if (s.busy) return
    let bytes = s.bytes
    const recs = s.records.slice()
    const index = { ...s.index }
    for (let k = 0; k < count; k++) {
      const key = String(100 + Math.floor(Math.random() * 9900))
      const value = CITIES[Math.floor(Math.random() * CITIES.length)]
      const len = byteLen(lineOf(key, value))
      const rec = { i: recs.length, key, value, offset: bytes, len }
      recs.push(rec)
      if (s.indexOn) index[key] = { offset: bytes, i: rec.i }
      bytes += len
    }
    set({ records: recs, bytes, index, bulkLoads: s.bulkLoads + 1, op: { type: 'bulk', from: s.records.length, t: Date.now() } })
    get().pushTerm(`load ${count.toLocaleString()} records`, `file is now ${recs.length.toLocaleString()} records · ${(bytes / 1024).toFixed(1)} KB`)
  },

  // scan the log once and fill the in-memory map. Used to build the index AND to recover after a restart.
  buildIndex: async (reason = 'build') => {
    const s = get()
    if (s.busy) return
    const recs = s.records
    const n = recs.length
    const t0 = performance.now()
    set({ busy: true, indexOn: true, ram: 'rebuilding', index: {}, op: { type: 'rebuild', pos: 0 },
      ...(reason === 'restart' ? { recovery: { records: 0, of: n, done: false } } : {}) })
    const ms = n <= 12 ? 260 * Math.max(n, 1) : Math.min(2400, 800 + n * 0.8)
    const index = {}
    let done = 0
    if (n > 0) {
      await sweep(n, ms, (pos) => {
        for (let j = done; j <= pos; j++) index[recs[j].key] = { offset: recs[j].offset, i: j }
        done = pos + 1
        set((st) => ({ index: { ...index }, op: { type: 'rebuild', pos },
          ...(reason === 'restart' ? { recovery: { ...st.recovery, records: pos + 1 } } : {}) }))
      })
    }
    for (let j = done; j < n; j++) index[recs[j].key] = { offset: recs[j].offset, i: j }
    set({ busy: false, ram: 'ok', index, op: { type: 'rebuildDone' },
      ...(reason === 'restart' ? { recovery: { records: n, of: n, ms: Math.round(performance.now() - t0), done: true } } : {}) })
    get().pushTerm(reason === 'restart' ? 'recovering index' : 'build index',
      `scanned ${n.toLocaleString()} records → ${Object.keys(index).length.toLocaleString()} keys in RAM`)
  },

  // pull the plug: RAM is wiped, the file on disk survives. Then recover.
  restart: async () => {
    const s = get()
    if (s.busy) return
    set({ busy: true, ram: 'wiped', index: {}, op: { type: 'crash', t: Date.now() }, recovery: { records: 0, of: s.records.length, done: false } })
    get().pushTerm('sudo reboot', 'RAM cleared · database.log intact on disk', 'warn')
    await sleep(1400)
    set({ busy: false })
    await get().buildIndex('restart')
    set((st) => ({ restarts: st.restarts + 1 }))
  },
}))

if (import.meta.env.DEV) window.__db = useDB
