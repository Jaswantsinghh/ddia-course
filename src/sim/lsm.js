// LSM-tree simulator: memtable (sorted, in RAM) + write-ahead log (disk) + immutable
// sorted segments (SSTables, newest first) + merge compaction with tombstones.
// Also a standalone "demo" SSTable with a sparse index for the opening steps.
import { create } from 'zustand'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let UID = 1
const mk = (key, value, tomb = false) => ({ uid: UID++, key, value, tomb })
const byKey = (a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)

const DEMO = [
  ['apple', 30], ['banana', 12], ['cherry', 5], ['date', 8],
  ['fig', 7], ['grape', 14], ['kiwi', 9], ['lemon', 3],
  ['mango', 21], ['olive', 11], ['peach', 4], ['plum', 6],
].map(([k, v], i) => ({ ...mk(k, v), offset: i * 16 }))
export const DEMO_BLOCK = 4

const initial = () => ({
  mem: [],
  cap: 4,
  wal: [],
  segs: [],          // newest first: { id, entries }
  merging: null,     // { entries } — output segment while compacting
  nextSeg: 1,
  op: null,
  busy: false,
  lastRead: null,    // { key, value, checked, where, tomb }
  term: [],
  crashes: 0,
  lastReplay: 0,     // writes replayed from the WAL by the last recovery
  compactions: 0,
  ranges: 0,
  demoReads: 0,
})

export const useLSM = create((set, get) => ({
  ...initial(),
  demo: DEMO,

  reset: () => set(initial()),
  // Called by the player on step change: drop the last action's highlight unless it is still animating.
  /** opened straight at a later step (deep link): lay down the segments earlier steps would have written */
  seedSegments: (batches) => {
    const s = get()
    if (s.busy || s.segs.length || s.mem.length) return
    const segs = batches.map((pairs, i) => ({ id: i + 1, entries: pairs.map(([k, v]) => mk(k, v)).sort((a, b) => (a.key < b.key ? -1 : 1)) })).reverse()
    set({ segs, nextSeg: batches.length + 1 })
  },
  settle: () => { if (!get().busy) set({ op: null }) },

  pushTerm: (cmd, out, tone = 'ok') =>
    set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  /* ── demo SSTable: sparse-index lookup ── */
  sparseGet: async (key) => {
    if (get().busy) return
    set({ busy: true })
    const blocks = Math.ceil(DEMO.length / DEMO_BLOCK)
    // 1) walk the sparse index (it's tiny and in memory)
    let b = 0
    for (let i = 0; i < blocks; i++) {
      set({ op: { type: 'sparse', key, phase: 'index', idx: i } })
      await sleep(420)
      if (DEMO[i * DEMO_BLOCK].key <= key) b = i
      else break
    }
    set({ op: { type: 'sparse', key, phase: 'index', idx: b, chosen: b } })
    await sleep(600)
    // 2) scan just that block
    let found = null, read = 0
    for (let j = b * DEMO_BLOCK; j < Math.min(DEMO.length, (b + 1) * DEMO_BLOCK); j++) {
      read++
      set({ op: { type: 'sparse', key, phase: 'block', chosen: b, pos: j } })
      await sleep(380)
      if (DEMO[j].key === key) { found = j; break }
      if (DEMO[j].key > key) break
    }
    set({ busy: false, demoReads: get().demoReads + 1, op: { type: 'sparseDone', key, chosen: b, found } })
    get().pushTerm(`get ${key}`, found != null ? `${DEMO[found].value}   ← index said block ${b}, read ${read} of ${DEMO.length} records` : `not found   ← read ${read} records in block ${b}`)
  },

  range: async (lo, hi) => {
    if (get().busy) return
    set({ busy: true })
    const start = DEMO.findIndex((e) => e.key >= lo)
    const hits = []
    for (let j = start; j < DEMO.length && DEMO[j].key <= hi; j++) {
      hits.push(j)
      set({ op: { type: 'range', lo, hi, hits: [...hits] } })
      await sleep(260)
    }
    set({ busy: false, ranges: get().ranges + 1, op: { type: 'rangeDone', lo, hi, hits } })
    get().pushTerm(`scan ${lo}..${hi}`, `${hits.map((j) => DEMO[j].key).join(', ')}   ← 1 seek, then ${hits.length} records read forward`)
  },

  /* ── LSM writes ── */
  put: async (key, value, tomb = false) => {
    if (get().busy) return
    await get().write(key, value, tomb)
  },
  /** several puts as one action: holds busy for the whole batch so no other write can interleave */
  putMany: async (pairs, gap = 420) => {
    if (get().busy) return false
    for (const [k, v] of pairs) {
      set({ busy: true })
      await get().write(k, v)
      set({ busy: true })
      await sleep(gap)
    }
    set({ busy: false })
  },
  write: async (key, value, tomb = false) => {
    const e = mk(key, value, tomb)
    const s = get()
    const mem = [...s.mem.filter((m) => m.key !== key), e].sort(byKey)
    set({ wal: [...s.wal, e], mem, op: { type: 'put', uid: e.uid, key } })
    get().pushTerm(tomb ? `delete ${key}` : `put ${key} ${value}`, tomb ? 'tombstone → WAL + memtable' : `→ WAL (disk) + memtable (RAM, sorted)`)
    if (mem.length >= s.cap) await get().flush()
  },
  del: (key) => get().put(key, null, true),

  flush: async () => {
    const s = get()
    if (s.mem.length === 0) return
    set({ busy: true, op: { type: 'flushing' } })
    await sleep(700)
    const id = get().nextSeg
    set((st) => ({ segs: [{ id, entries: st.mem }, ...st.segs], mem: [], nextSeg: id + 1, op: { type: 'flushed', id } }))
    await sleep(500)
    set({ wal: [], busy: false })
    get().pushTerm('memtable full → flush', `wrote SSTable #${id} (sorted, immutable) · WAL truncated`)
  },

  /* ── reads: memtable, then newest segment → oldest ── */
  getKey: async (key) => {
    if (get().busy) return
    set({ busy: true })
    const places = [{ where: 'mem' }, ...get().segs.map((sg) => ({ where: sg.id }))]
    let res = null, checked = 0
    for (const p of places) {
      checked++
      set({ op: { type: 'probe', key, where: p.where, result: null } })
      await sleep(520)
      const list = p.where === 'mem' ? get().mem : get().segs.find((sg) => sg.id === p.where).entries
      const hit = list.find((e) => e.key === key)
      set({ op: { type: 'probe', key, where: p.where, result: hit ? (hit.tomb ? 'tomb' : 'hit') : 'miss', uid: hit?.uid } })
      await sleep(hit ? 500 : 300)
      if (hit) { res = { hit, where: p.where }; break }
    }
    const value = res && !res.hit.tomb ? res.hit.value : null
    set({
      busy: false,
      op: { type: 'probeDone', key, where: res?.where ?? null, uid: res?.hit.uid, result: res ? (res.hit.tomb ? 'tomb' : 'hit') : 'miss' },
      lastRead: { key, value, checked, where: res?.where ?? null, tomb: !!res?.hit.tomb, total: places.length, t: Date.now() },
    })
    const where = res ? (res.where === 'mem' ? 'memtable' : `SSTable #${res.where}`) : null
    get().pushTerm(`get ${key}`,
      !res ? `not found   ← checked all ${checked} places` :
        res.hit.tomb ? `deleted   ← tombstone in ${where}, stopped after ${checked}` :
          `${value}   ← found in ${where}, checked ${checked} place${checked > 1 ? 's' : ''}`,
      res && !res.hit.tomb ? 'ok' : 'warn')
  },

  /* ── crash: RAM gone, WAL survives, replay it ── */
  crash: async () => {
    if (get().busy) return
    set({ busy: true, mem: [], op: { type: 'crash', t: Date.now() } })
    get().pushTerm('kill -9 && restart', 'memtable lost · WAL intact on disk', 'warn')
    await sleep(1500)
    const wal = get().wal
    for (let i = 0; i < wal.length; i++) {
      const e = wal[i]
      set((st) => ({ mem: [...st.mem.filter((m) => m.key !== e.key), e].sort(byKey), op: { type: 'replay', idx: i, uid: e.uid } }))
      await sleep(480)
    }
    set((st) => ({ busy: false, crashes: st.crashes + 1, lastReplay: wal.length, op: { type: 'replayDone', n: wal.length } }))
    get().pushTerm('replay WAL', `${wal.length} writes replayed → memtable restored`)
  },

  /* ── compaction: k-way merge of every segment, newest value wins ── */
  compact: async () => {
    const s = get()
    if (s.busy) return
    if (s.segs.length < 2) { get().pushTerm('compact', `not yet: ${s.segs.length} segment on disk, nothing to merge. Flush the memtable first.`, 'hint'); return false }
    set({ busy: true, merging: { entries: [] }, op: { type: 'merge' } })
    const inputs = s.segs.map((sg) => ({ id: sg.id, entries: sg.entries.map((e) => ({ ...e })) })) // newest first
    const view = () => inputs.map((sg) => ({ id: sg.id, entries: sg.entries }))
    let kept = 0, dropped = 0
    await sleep(500)
    while (inputs.some((sg) => sg.entries.length)) {
      const heads = inputs.filter((sg) => sg.entries.length).map((sg) => sg.entries[0])
      const minKey = heads.map((h) => h.key).sort()[0]
      // newest = from the lowest-index (newest) segment
      const owners = inputs.filter((sg) => sg.entries[0]?.key === minKey)
      const winner = owners[0].entries[0]
      const losers = owners.slice(1).map((sg) => sg.entries[0].uid)
      // phase 1: highlight; mark losers dead
      inputs.forEach((sg) => sg.entries.forEach((e) => { if (losers.includes(e.uid)) e.dead = true }))
      if (winner.tomb) winner.dead = true
      set({ segs: view(), op: { type: 'merge', key: minKey, winner: winner.uid, losers } })
      await sleep(losers.length || winner.tomb ? 480 : 240)
      // phase 2: winner flies to output (unless it's a tombstone being retired), losers vanish
      owners.forEach((sg) => sg.entries.shift())
      dropped += losers.length
      if (!winner.tomb) { kept++; set((st) => ({ merging: { entries: [...st.merging.entries, { ...winner, dead: false }] } })) }
      else dropped++
      set({ segs: view(), op: { type: 'merge', key: null } })
      await sleep(260)
    }
    const id = get().nextSeg
    const out = get().merging.entries
    set({ segs: [{ id, entries: out }], merging: null, nextSeg: id + 1, busy: false, compactions: s.compactions + 1, op: { type: 'merged', id } })
    get().pushTerm(`compact ${s.segs.length} segments`, `→ SSTable #${id}: kept ${kept}, discarded ${dropped} stale/deleted`)
  },
}))

if (import.meta.env.DEV) window.__lsm = useLSM
