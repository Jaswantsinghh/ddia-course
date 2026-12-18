// LSM-tree vs B-tree "race": the same workload run against two engines, side by side.
//
// The numbers come from a deliberately simple, deterministic cost model (not a benchmark).
// It encodes the book's rules of thumb, with made-up but plausible constants:
//
//   record = 0.1 KiB, page = 4 KiB
//   time units:  random 4 KiB page read = 1.0   random 4 KiB page write = 1.4 (SSD GC overhead)
//                sequential I/O        = 0.12 per KiB
//
//   LSM insert   WAL append + memtable flush + ~8 rewrites by leveled compaction ≈ 1.0 KiB written
//                per 0.1 KiB record (write amp ≈ 10), all sequential; compaction also reads its input.
//                Occasional backpressure stalls when compaction falls behind (latency spikes).
//   B-tree insert WAL append + dirty leaf written back (random); write-back coalesces ~3 inserts
//                per page on average, plus occasional splits ⇒ ≈ 1.6 KiB written (write amp ≈ 16).
//                ~30% of leaf pages aren't cached and must be read first.
//   point read   B-tree: inner pages cached, 1 leaf read.  LSM: Bloom filters skip most runs;
//                1 data block + ~1% false positives on each of ~5 runs, plus merge CPU.
//   range scan   (100 keys ≈ 10 KiB) B-tree: 1 descent + ~3 leaf pages via sibling links.
//                LSM: must seek into every sorted run (~6) and merge; Bloom filters can't help.
//   hot updates  (10 keys) both absorb overwrites in memory (buffer pool / memtable) → near tie.
//   deletes      LSM: tiny tombstones, compaction later reclaims space.
//                B-tree: random page rewrites; emptied space stays inside the file (fragmentation).
import { create } from 'zustand'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const CELLS = 48
const REC = 0.1
const RR = 1.0, RW = 1.4, SEQ = 0.12

export const WORKLOADS = {
  inserts: { label: '1,000 random inserts', short: 'random inserts', ops: 1000, io: 'write' },
  reads: { label: '1,000 point lookups', short: 'point lookups', ops: 1000, io: 'read' },
  ranges: { label: '100 range scans', short: 'range scans', ops: 100, io: 'range' },
  hot: { label: '1,000 updates to 10 hot keys', short: 'hot-key updates', ops: 1000, io: 'hot' },
  deletes: { label: 'delete half the keys', short: 'deletes', ops: 0, io: 'delete' },
}

/* per-op cost model → { time, kib (written), reads (page/block reads per op), seqShare } */
function model(engine, wl) {
  if (engine === 'lsm') {
    switch (wl) {
      case 'inserts': case 'deletes': {
        const kib = wl === 'deletes' ? 0.6 : 1.0 // tombstones are smaller than records
        return { time: kib * SEQ + 0.8 * SEQ, kib, reads: 0, seq: 1, stalls: [0.34, 0.68] }
      }
      case 'reads': return { time: 1.0 * RR + 5 * 0.01 * RR + 0.15, kib: 0, reads: 1.05, seq: 0 }
      case 'ranges': return { time: 6 * RR + 10 * SEQ, kib: 0, reads: 6 + 2.5, seq: 0.3 }
      case 'hot': return { time: 0.11 * SEQ + 0.004, kib: 0.11, reads: 0, seq: 1 }
    }
  }
  switch (wl) {
    case 'inserts': case 'deletes':
      return { time: 0.3 * RR + 0.37 * RW + REC * SEQ, kib: REC + 0.37 * 4, reads: 0.3, seq: 0.06 }
    case 'reads': return { time: 1.0 * RR, kib: 0, reads: 1, seq: 0 }
    case 'ranges': return { time: 1 * RR + 3 * RR, kib: 0, reads: 4, seq: 0.4 }
    case 'hot': return { time: REC * SEQ + 0.008, kib: REC + 0.024, reads: 0, seq: 0.9 }
  }
}

let rng = 11
const rand = () => ((rng = (rng * 1103515245 + 12345) % 2147483648) / 2147483648)

const lane = () => ({ p: 0, ops: 0, done: false, place: null, stall: false, heads: 0, cells: Array.from({ length: CELLS }, () => ({ h: 0, t: '' })) })

const BASE = 10000 // records already in the table before the race starts
export const START_SPACE = { lsm: BASE * REC * 0.55, bt: (BASE * REC) / 0.7 }

const initial = () => ({
  lanes: { lsm: lane(), bt: lane() },
  running: null,
  last: null,
  results: {},     // workload → { lsm, bt, winner, ratio }
  score: { lsm: 0, bt: 0, tie: 0 },
  live: BASE,
  space: { lsm: BASE * REC * 0.55, bt: (BASE * REC) / 0.7 },  // KiB on disk (LSM: compressed, packed blocks; B-tree: pages ~70% full)
  btFile: (BASE * REC) / 0.7,                                  // B-tree file never shrinks
  op: null, busy: false, term: [],
})

/* paint disk activity for one tick */
function paint(cells, engine, io, t, stalled) {
  const c = cells.map((x) => ({ h: Math.max(0, x.h - 0.12), t: x.h > 0.12 ? x.t : '' }))
  const hit = (i, type, h = 1) => { const k = ((i % CELLS) + CELLS) % CELLS; c[k] = { h, t: type } }
  const r = () => Math.floor(rand() * CELLS)
  if (engine === 'lsm') {
    if (io === 'write' || io === 'delete') {
      if (stalled) { for (let i = 0; i < 6; i++) hit(t.head + i * 7, 'compact', 0.9) } else { hit(t.head, 'w'); hit(t.head + 1, 'w'); t.head += 2 }
    } else if (io === 'hot') { hit(t.head, 'w', 0.7); if (rand() < 0.5) t.head++ }
    else if (io === 'read') { hit(r(), 'r'); if (rand() < 0.08) hit(r(), 'fp', 0.8) }
    else if (io === 'range') { for (let i = 0; i < 6; i++) hit(i * 8 + Math.floor(rand() * 8), 'r', 0.9) }
  } else {
    if (io === 'write' || io === 'delete') { hit(r(), 'w'); hit(r(), 'w'); if (rand() < 0.4) hit(r(), 'r', 0.6) }
    else if (io === 'hot') { hit(5 + Math.floor(rand() * 3), 'w', 0.5) }
    else if (io === 'read') { hit(r(), 'r') }
    else if (io === 'range') { const s = r(); hit(s, 'r'); hit(s + 1, 'r'); hit(s + 2, 'r', 0.9) }
  }
  return c
}

export const useRace = create((set, get) => ({
  ...initial(),

  reset: () => { rng = 11; set(initial()) },

  pushTerm: (cmd, out, tone = 'ok') =>
    set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  run: async (wl) => {
    if (get().busy) return
    const W = WORKLOADS[wl]
    const ops = wl === 'deletes' ? Math.round(get().live / 2) : W.ops
    const m = { lsm: model('lsm', wl), bt: model('bt', wl) }
    const total = { lsm: m.lsm.time * ops * (m.lsm.stalls ? 1.15 : 1), bt: m.bt.time * ops }
    const slow = Math.max(total.lsm, total.bt)
    // long enough to watch: the slower lane takes ~6.5 s, the faster never less than 1.8 s
    const VIS = 6500, STALL_MS = 520
    const vis = { lsm: Math.max(1800, (VIS * total.lsm) / slow), bt: Math.max(1800, (VIS * total.bt) / slow) }
    set({ busy: true, running: wl, op: { type: 'run', wl }, lanes: { lsm: lane(), bt: lane() } })
    const st = {
      lsm: { p: 0, stallLeft: 0, stalls: [...(m.lsm.stalls || [])], head: 3, finishedAt: null },
      bt: { p: 0, stallLeft: 0, stalls: [], head: 0, finishedAt: null },
    }
    const DT = 60
    let elapsed = 0, first = null
    while (!(st.lsm.finishedAt != null && st.bt.finishedAt != null)) {
      await sleep(DT)
      elapsed += DT
      const lanes = { ...get().lanes }
      for (const e of ['lsm', 'bt']) {
        const t = st[e]
        // a finished lane keeps its I/O trail (frozen at reduced strength) as evidence until the next run
        if (t.finishedAt != null) continue
        let stalled = false
        if (t.stallLeft > 0) { t.stallLeft -= DT; stalled = true }
        else {
          const active = vis[e] - (m[e].stalls ? m[e].stalls.length * STALL_MS : 0)
          t.p = Math.min(1, t.p + DT / active)
          if (t.stalls.length && t.p >= t.stalls[0]) { t.stalls.shift(); t.stallLeft = STALL_MS }
        }
        if (t.p >= 1 && t.stallLeft <= 0) {
          t.finishedAt = elapsed
          if (!first) first = e
        }
        const cells = paint(lanes[e].cells, e, W.io, t, stalled)
        lanes[e] = {
          ...lanes[e], p: t.p, ops: Math.round(t.p * ops), stall: stalled,
          done: t.finishedAt != null, place: t.finishedAt != null ? (first === e ? 1 : 2) : null,
          cells: t.finishedAt != null ? cells.map((c) => (c.t ? { ...c, h: Math.max(c.h, 0.6), frozen: true } : c)) : cells,
        }
      }
      set({ lanes })
    }
    // results
    const res = (e) => ({
      time: total[e], kib: m[e].kib * ops, wa: m[e].kib ? m[e].kib / REC : 0,
      reads: m[e].reads, seq: m[e].seq, stalls: (m[e].stalls || []).length,
    })
    const r = { lsm: res('lsm'), bt: res('bt') }
    const ratio = Math.max(r.lsm.time, r.bt.time) / Math.min(r.lsm.time, r.bt.time)
    const winner = ratio < 1.2 ? 'tie' : r.lsm.time < r.bt.time ? 'lsm' : 'bt'
    // disk space
    let { live, btFile } = get()
    const space = { ...get().space }
    if (wl === 'inserts') { live += ops; btFile = Math.max(btFile, (live * REC) / 0.7); space.lsm = live * REC * 0.55 * 1.12; space.bt = btFile }
    if (wl === 'hot') { space.lsm += ops * REC * 0.8 } // stale versions waiting for compaction
    if (wl === 'deletes') { live -= ops; space.lsm = live * REC * 0.55; space.bt = btFile }
    if (wl === 'reads' || wl === 'ranges') { /* no change */ }
    set({
      busy: false, running: null, last: wl, op: { type: 'done', wl, winner },
      results: { ...get().results, [wl]: { ...r, winner, ratio } },
      score: { ...get().score, [winner]: get().score[winner] + 1 },
      live, btFile, space,
    })
    const name = { lsm: 'LSM-tree', bt: 'B-tree' }
    const extra = wl === 'hot' ? ' · LSM now holds ~1,000 stale versions until compaction'
      : wl === 'deletes' ? ' · LSM compaction dropped the deleted rows · B-tree file did not shrink: the freed slots stay inside its pages (fragmented) until a cleanup job such as VACUUM runs' : ''
    get().pushTerm(`bench ${wl}`, (winner === 'tie' ? `photo finish: within ${Math.round((ratio - 1) * 100)}%` : `${name[winner]} wins by ${ratio.toFixed(1)}×`) + extra)
  },

}))

if (import.meta.env?.DEV && typeof window !== 'undefined') window.__race = useRace
