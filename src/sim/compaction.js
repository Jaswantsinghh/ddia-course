// Compaction strategies simulator (lesson 4.4): the same stream of memtable flushes fed to two
// LSM engines side by side.
//   size-tiered: flushes pile up in tier 0; as soon as a tier holds FANOUT tables of about the same
//                size, they are merged into one table in the next tier. Every table spans all keys.
//   leveled:     flushes land in L0 (tables overlap). When L0 holds L0_LIMIT tables they are merged
//                into L1, which is cut into key ranges that never overlap. When L1 grows past its
//                budget, one of its range files is pushed down into the two L2 files that cover it.
// Sizes are in MB; one flush writes FLUSH_MB. Everything is deterministic, so the numbers on the
// stage are the numbers in the text.
import { create } from 'zustand'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const FLUSH_MB = 4
export const FANOUT = 4          // size-tiered: merge this many same-tier tables
export const L0_LIMIT = 2        // leveled: merge L0 into L1 at this many tables
export const L1_BUDGET = 16      // leveled: MB L1 may hold before a range is pushed to L2
export const L1_RANGES = ['a–f', 'g–m', 'n–s', 't–z']
export const L2_RANGES = ['a–c', 'd–f', 'g–i', 'j–m', 'n–p', 'q–s', 't–v', 'w–z']
const RANGE_OF = (key) => { const c = key[0]; return c <= 'f' ? 0 : c <= 'm' ? 1 : c <= 's' ? 2 : 3 }
export const l2Of = (key) => { const c = key[0]; return ['c', 'f', 'i', 'm', 'p', 's', 'v', 'z'].findIndex((e) => c <= e) }
export const l1Of = RANGE_OF

let UID = 1
const initial = () => ({
  flushes: 0,
  st: { tiers: [[], [], []], written: 0, peak: 0 },          // tiers[t] = [{ id, mb }]
  lv: { l0: [], l1: [0, 0, 0, 0], l2: [0, 0, 0, 0, 0, 0, 0, 0], written: 0, peak: 0, next: 0 },
  op: null,       // { side: 'st'|'lv', type: 'flush'|'merge', … } or { type: 'read', key }
  lastRead: null, // { key, st: n, lv: n }
  busy: false,
  term: [],
})

const total = (st) => st.tiers.flat().reduce((a, t) => a + t.mb, 0)
const lvTotal = (lv) => lv.l0.reduce((a, t) => a + t.mb, 0) + lv.l1.reduce((a, b) => a + b, 0) + lv.l2.reduce((a, b) => a + b, 0)

// Tables a point read must consult (no Bloom filters, worst case: a key that isn't there).
export const stTables = (st) => st.tiers.flat().length
export const lvTables = (lv) => lv.l0.length + (lv.l1.some((x) => x > 0) ? 1 : 0) + (lv.l2.some((x) => x > 0) ? 1 : 0)

export const useCompaction = create((set, get) => ({
  ...initial(),
  reset: () => set(initial()),
  // Called by the player on step change: drop the last action's highlight unless it is still animating.
  settle: () => { if (!get().busy) set({ op: null }) },
  pushTerm: (cmd, out, tone = 'ok') =>
    set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  // One memtable flush, fed to both engines, then each engine's compactions run to completion.
  flushOne: async (pace = 1) => {
    const ms = (n) => sleep(n * pace)
    const s = get()
    let st = { ...s.st, tiers: s.st.tiers.map((t) => t.slice()) }
    let lv = { ...s.lv, l0: s.lv.l0.slice(), l1: s.lv.l1.slice(), l2: s.lv.l2.slice() }
    const id = UID++
    st.tiers[0].push({ id, mb: FLUSH_MB }); st.written += FLUSH_MB
    lv.l0.push({ id: UID++, mb: FLUSH_MB }); lv.written += FLUSH_MB
    set({ st, lv, flushes: s.flushes + 1, op: { type: 'flush' } })
    await ms(380)
    const notes = []

    // size-tiered: merge any tier that has FANOUT tables
    for (let t = 0; t < st.tiers.length; t++) {
      if (st.tiers[t].length < FANOUT) continue
      const inputs = st.tiers[t].map((x) => x.id)
      set({ op: { type: 'merge', side: 'st', tier: t, inputs } })
      await ms(620)
      const mb = st.tiers[t].reduce((a, x) => a + x.mb, 0)
      st = { ...st, tiers: st.tiers.map((x) => x.slice()) }
      st.tiers[t] = []
      if (!st.tiers[t + 1]) st.tiers.push([])
      const out = { id: UID++, mb }
      st.tiers[t + 1].push(out)
      st.written += mb
      st.peak = Math.max(st.peak, mb)   // the inputs stay on disk until the output is complete
      notes.push(`size-tiered: merged ${FANOUT} tier-${t} tables → one ${mb} MB table`)
      set({ st, op: { type: 'merged', side: 'st', out: out.id } })
      await ms(420)
    }

    // leveled: L0 → L1 when L0 is full (every L1 file overlaps L0, so all of L1 is rewritten)
    if (lv.l0.length >= L0_LIMIT) {
      set({ op: { type: 'merge', side: 'lv', level: 0, inputs: lv.l0.map((x) => x.id), ranges: [0, 1, 2, 3] } })
      await ms(620)
      const add = lv.l0.reduce((a, x) => a + x.mb, 0) / L1_RANGES.length
      lv = { ...lv, l0: [], l1: lv.l1.map((x) => x + add) }
      const out = lv.l1.reduce((a, b) => a + b, 0)
      lv.written += out
      lv.peak = Math.max(lv.peak, out)
      notes.push(`leveled: L0 → L1, rewrote all of L1 (${out} MB)`)
      set({ lv, op: { type: 'merged', side: 'lv', level: 1, ranges: [0, 1, 2, 3] } })
      await ms(420)
      // L1 over budget: push its fullest range down into the two L2 files under it
      while (lv.l1.reduce((a, b) => a + b, 0) > L1_BUDGET) {
        const r = lv.l1.indexOf(Math.max(...lv.l1))
        set({ op: { type: 'merge', side: 'lv', level: 1, ranges: [r], into: [2 * r, 2 * r + 1] } })
        await ms(620)
        const moved = lv.l1[r]
        lv = { ...lv, l1: lv.l1.slice(), l2: lv.l2.slice() }
        lv.l1[r] = 0
        lv.l2[2 * r] += moved / 2; lv.l2[2 * r + 1] += moved / 2
        const out2 = lv.l2[2 * r] + lv.l2[2 * r + 1]
        lv.written += out2
        lv.peak = Math.max(lv.peak, out2)
        notes.push(`leveled: L1 ${L1_RANGES[r]} → L2, rewrote ${out2} MB`)
        set({ lv, op: { type: 'merged', side: 'lv', level: 2, ranges: [2 * r, 2 * r + 1] } })
        await ms(420)
      }
    }
    return notes
  },

  flush: async (n = 1) => {
    if (get().busy) return false
    set({ busy: true })
    const pace = n > 1 ? 0.35 : 1
    let merges = 0
    for (let i = 0; i < n; i++) merges += (await get().flushOne(pace)).length
    const s = get()
    set({ busy: false, op: { type: 'idle' } })
    get().pushTerm(n === 1 ? 'flush memtable' : `flush ${n} memtables`,
      `${s.flushes} flushes so far · ${merges} merge${merges === 1 ? '' : 's'} just ran · written to disk: size-tiered ${s.st.written} MB, leveled ${s.lv.written} MB`)
  },

  // A point read: which tables must be consulted in each engine?
  read: async (key) => {
    const s = get()
    if (s.busy) return false
    if (s.flushes === 0) { get().pushTerm(`get ${key}`, 'not yet: flush a memtable first, there are no tables to read', 'hint'); return false }
    set({ busy: true, op: { type: 'read', key } })
    await sleep(900)
    const st = stTables(s.st), lv = lvTables(s.lv)
    set({ busy: false, lastRead: { key, st, lv, t: Date.now() } })
    get().pushTerm(`get ${key}`, `size-tiered checks ${st} table${st === 1 ? '' : 's'} · leveled checks ${lv} (every L0 table, then one per level)`)
  },
}))

export const dataMB = (s) => ({ st: total(s.st), lv: lvTotal(s.lv) })

if (import.meta.env?.DEV) window.__compaction = useCompaction
