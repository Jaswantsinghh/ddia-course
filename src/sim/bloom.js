// Bloom filter simulator for lesson 4.3. (Compaction strategies moved to their own lesson: sim/compaction.js.)
//  mode 'filter': one 16-bit filter, 3 hash functions, a tiny SSTable behind it.
//  mode 'lsm':    five segments, each with its own filter in RAM; reads skip segments.
//  mode 'tune':   bits-per-key vs false-positive rate, measured on real filters.
import { create } from 'zustand'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/* FNV-1a with a seed; positions by double hashing, kept distinct for readability */
export function fnv(str, seed = 0) {
  let h = (0x811c9dc5 ^ seed) >>> 0
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12
  return h >>> 0
}
export function positions(key, m, k) {
  const h1 = fnv(key, 0), h2 = (fnv(key, 0x9e3779b9) | 1) >>> 0
  const out = []
  for (let i = 0; i < k; i++) {
    let p = (h1 + i * h2) % m
    while (out.includes(p)) p = (p + 1) % m
    out.push(p)
  }
  return out
}
export const theoryFP = (bpk, k) => Math.pow(1 - Math.exp(-k / bpk), k)
export const bestK = (bpk) => Math.max(1, Math.round(bpk * Math.LN2))

export const M = 16, K = 3
// Keys are told apart by shape, not hue: semantic colours (amber, mint, violet…) mean something else.
export const KEY_GLYPHS = { apple: 'circle', kiwi: 'triangle', plum: 'square', lemon: 'diamond', fig: 'ring' }
export const GLYPH_CHAR = { circle: '●', triangle: '▲', square: '■', diamond: '◆', ring: '○' }

/* five segments for the LSM view, newest first */
export const SEG_M = 24
const SEGS = [
  ['banana', 'grape', 'mango', 'peach'],
  ['cherry', 'fig', 'lemon', 'plum'],
  ['date', 'kiwi', 'lime', 'pear'],
  ['banana', 'guava', 'melon', 'quince'],
  ['apple', 'apricot', 'olive', 'yuzu'],
].map((keys, i) => ({ id: 5 - i, keys, bits: [...new Set(keys.flatMap((k) => positions(k, SEG_M, K)))] }))

const initial = () => ({
  // filter mode
  keys: [],               // keys in the SSTable (and in the filter)
  bits: Array.from({ length: M }, () => []),   // bit i → keys that set it
  // lsm mode
  segs: SEGS,
  filtersOn: false,
  // tune mode
  bpk: 4,
  trial: null,            // { bpk, k, n, fp, cells: Uint8Array-like, shown }
  trials: [],             // [{ bpk, rate }]
  // shared
  op: null,
  busy: false,
  term: [],
  stats: { adds: 0, nos: 0, maybes: 0, fps: 0, lsmReads: [], skips: 0 },
})

export const useBloom = create((set, get) => ({
  ...initial(),
  reset: () => set(initial()),
  // Called by the player on step change: drop the last action's highlight unless it is still animating.
  settle: () => { if (!get().busy) set({ op: null }) },
  // Draw one key's bits with no action running (used to ask a question about them).
  focusKey: (key) => { if (!get().busy) set({ op: { type: 'focus', key, pos: positions(key, M, K) } }) },
  pushTerm: (cmd, out, tone = 'ok') =>
    set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),
  bump: (k, v = 1) => set((s) => ({ stats: { ...s.stats, [k]: s.stats[k] + v } })),

  /* ── single filter ── */
  add: async (key) => {
    if (get().busy || get().keys.includes(key)) return
    const pos = positions(key, M, K)
    set({ busy: true })
    for (let i = 0; i < K; i++) { set({ op: { type: 'add', key, pos, step: i } }); await sleep(520) }
    const bits = get().bits.map((b, i) => (pos.includes(i) ? [...b, key] : b))
    set({ bits, keys: [...get().keys, key], op: { type: 'added', key, pos } })
    get().bump('adds')
    get().pushTerm(`add ${key}`, `hashes → bits ${pos.join(', ')} set to 1`)
    await sleep(500)
    set({ busy: false })
  },

  check: async (key) => {
    if (get().busy) return
    const pos = positions(key, M, K)
    set({ busy: true })
    let zeroAt = null
    for (let i = 0; i < K; i++) {
      set({ op: { type: 'check', key, pos, step: i } })
      await sleep(560)
      if (get().bits[pos[i]].length === 0) { zeroAt = pos[i]; break }
    }
    if (zeroAt != null) {
      const zeros = pos.filter((p) => get().bits[p].length === 0)
      set({ busy: false, op: { type: 'no', key, pos, zeroAt, zeros } })
      get().bump('nos')
      get().pushTerm(`check ${key}`, `bit ${zeroAt} is 0 → definitely not here. File never opened.${zeros.length > 1 ? ` (bits ${zeros.join(', ')} are all 0)` : ''}`, 'ok')
      return
    }
    // all ones: must open the file to find out
    set({ op: { type: 'maybe', key, pos } })
    get().bump('maybes')
    await sleep(800)
    set({ op: { type: 'verify', key, pos } })
    await sleep(900)
    const there = get().keys.includes(key)
    set({ busy: false, op: { type: there ? 'present' : 'fp', key, pos } })
    if (!there) get().bump('fps')
    get().pushTerm(`check ${key}`, there ? `all 3 bits are 1 → maybe → opened the file: found` : `all 3 bits are 1 → maybe → opened the file: not there (false positive)`, there ? 'ok' : 'warn')
  },

  /* ── LSM read with per-segment filters ── */
  toggleFilters: (on) => { set({ filtersOn: on }); get().pushTerm(`set bloom_filters = ${on ? 'on' : 'off'}`, on ? 'each segment\'s filter is consulted before touching disk' : 'every segment must be opened on disk') },

  lsmGet: async (key) => {
    if (get().busy) return
    set({ busy: true })
    const { segs, filtersOn } = get()
    const trail = [] // per segment: 'skip' | 'read-miss' | 'fp' | 'hit'
    let found = null, disk = 0
    for (let i = 0; i < segs.length; i++) {
      const sg = segs[i]
      const pos = positions(key, SEG_M, K)
      if (filtersOn) {
        set({ op: { type: 'lsm', key, at: i, phase: 'filter', pos, trail: [...trail] } })
        await sleep(520)
        if (!pos.every((p) => sg.bits.includes(p))) { trail.push('skip'); continue }
      }
      disk++
      set({ op: { type: 'lsm', key, at: i, phase: 'disk', pos, trail: [...trail] } })
      await sleep(640)
      if (sg.keys.includes(key)) { trail.push('hit'); found = i; break }
      trail.push(filtersOn ? 'fp' : 'read-miss')
    }
    const skips = trail.filter((t) => t === 'skip').length
    const fps = trail.filter((t) => t === 'fp').length
    set((s) => ({
      busy: false,
      op: { type: 'lsmDone', key, trail, found, disk },
      stats: { ...s.stats, skips: s.stats.skips + skips, fps: s.stats.fps + fps, lsmReads: [...s.stats.lsmReads, { key, disk, filtersOn, found }] },
    }))
    get().pushTerm(`get ${key}`, `${found != null ? `found in #${segs[found].id}` : 'not found'} · ${disk} segment${disk === 1 ? '' : 's'} read from disk${filtersOn ? ` · ${skips} skipped by filters${fps ? ` · ${fps} false positive` : ''}` : ''}`, disk > 2 ? 'warn' : 'ok')
  },

  /* ── tuning ── */
  setBpk: (bpk) => { if (!get().busy) set({ bpk, trial: null }) },

  runTrial: async () => {
    if (get().busy) return
    const bpk = get().bpk, k = bestK(bpk), n = 400, m = bpk * n
    const filter = new Uint8Array(m)
    for (let i = 0; i < n; i++) for (const p of positions('key-' + i, m, k)) filter[p] = 1
    const cells = new Uint8Array(1000)
    let fp = 0
    for (let i = 0; i < 1000; i++) {
      const hit = positions('missing-' + i, m, k).every((p) => filter[p])
      cells[i] = hit ? 1 : 0
      if (hit) fp++
    }
    set({ busy: true, trial: { bpk, k, n, fp, cells, shown: 0 } })
    for (let shown = 50; shown <= 1000; shown += 50) {
      await sleep(70)
      set((s) => ({ trial: { ...s.trial, shown } }))
    }
    set((s) => ({ busy: false, trials: [...s.trials.filter((t) => t.bpk !== bpk), { bpk, rate: fp / 1000 }] }))
    get().pushTerm(`bench --bits-per-key=${bpk} --hashes=${k}`, `${fp} false positives in 1,000 lookups of missing keys (${(fp / 10).toFixed(1)}%)`, fp > 50 ? 'warn' : 'ok')
  },
}))

if (import.meta.env?.DEV) window.__bloom = useBloom
