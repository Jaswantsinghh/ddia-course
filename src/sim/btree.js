// B-tree simulator (B+ tree flavour): fixed-size pages identified by page number,
// keys sorted inside each page, internal pages hold boundaries + child page refs,
// leaves hold the keys and are chained left→right by sibling pointers.
// Capacity is tiny (4 keys per page) so splits happen while you watch.
import { create } from 'zustand'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const CAP = 4

/* ───────────── pure tree helpers (operate on a mutable copy) ───────────── */
const clone = (pages) => {
  const out = {}
  for (const id in pages) {
    const p = pages[id]
    out[id] = { ...p, keys: [...p.keys], kids: p.kids && [...p.kids], vals: p.vals && [...p.vals] }
  }
  return out
}

// child i covers keys k with keys[i-1] <= k < keys[i]
export const childIndex = (page, key) => {
  let i = 0
  while (i < page.keys.length && key >= page.keys[i]) i++
  return i
}

export function findPath(pages, root, key) {
  const path = []
  let id = root
  for (;;) {
    const p = pages[id]
    if (p.leaf) { path.push({ id, slot: p.keys.indexOf(key) }); return path }
    const i = childIndex(p, key)
    path.push({ id, slot: i })
    id = p.kids[i]
  }
}

function insertSorted(page, key, val) {
  let i = 0
  while (i < page.keys.length && page.keys[i] < key) i++
  page.keys.splice(i, 0, key)
  page.vals.splice(i, 0, val)
}

// split an over-full page in two; returns { right, promote }. `linkSibling` false = crash mode
function splitPage(pages, id, meta, linkSibling = true) {
  const p = pages[id]
  const rid = meta.next++
  if (p.leaf) {
    const right = { id: rid, leaf: true, keys: p.keys.slice(2), vals: p.vals.slice(2), next: p.next, from: id, ver: 1 }
    p.keys = p.keys.slice(0, 2); p.vals = p.vals.slice(0, 2); p.ver++
    if (linkSibling) p.next = rid
    pages[rid] = right
    return { right: rid, promote: right.keys[0] }
  }
  const promote = p.keys[2]
  const right = { id: rid, leaf: false, keys: p.keys.slice(3), kids: p.kids.slice(3), from: id, ver: 1 }
  p.keys = p.keys.slice(0, 2); p.kids = p.kids.slice(0, 3); p.ver++
  pages[rid] = right
  return { right: rid, promote }
}

// synchronous insert used by bulk loading (no animation); returns pages written
export function insertSync(pages, meta, key, val) {
  const path = findPath(pages, meta.root, key)
  const leaf = pages[path.at(-1).id]
  if (leaf.keys.includes(key)) { leaf.vals[leaf.keys.indexOf(key)] = val; leaf.ver++; return 1 }
  insertSorted(leaf, key, val); leaf.ver++
  let written = 1
  let level = path.length - 1
  let child = leaf.id
  while (pages[child].keys.length > CAP) {
    const { right, promote } = splitPage(pages, child, meta)
    written += 2
    if (level === 0) {
      const nr = meta.next++
      pages[nr] = { id: nr, leaf: false, keys: [promote], kids: [child, right], from: child, ver: 1 }
      meta.root = nr; written++
      break
    }
    const parent = pages[path[level - 1].id]
    const at = parent.kids.indexOf(child)
    parent.keys.splice(at, 0, promote); parent.kids.splice(at + 1, 0, right); parent.ver++
    written++
    child = parent.id; level--
  }
  return written
}

export function depthOf(pages, root) {
  let d = 1, id = root
  while (!pages[id].leaf) { id = pages[id].kids[0]; d++ }
  return d
}
export const countKeys = (pages) => Object.values(pages).reduce((n, p) => n + (p.leaf && !p.orphan ? p.keys.length : 0), 0)

/* ───────────── seed: root + 4 leaves, one leaf full, root one slot from full ───────────── */
const SEED_VAL = (k) => `v${k}`
function seed() {
  const leaf = (id, keys, next) => ({ id, leaf: true, keys, vals: keys.map(SEED_VAL), next, ver: 1 })
  const pages = {
    1: { id: 1, leaf: false, keys: [30, 60, 80], kids: [2, 3, 4, 5], ver: 1 },
    2: leaf(2, [12, 18, 25], 3),
    3: leaf(3, [30, 41, 47, 52], 4),
    4: leaf(4, [60, 63, 71], 5),
    5: leaf(5, [80, 86, 92, 97], null),
  }
  return { pages, root: 1, next: 6 }
}

// deterministic random keys for bulk loading
let rng = 7
const rand = () => ((rng = (rng * 1103515245 + 12345) % 2147483648) / 2147483648)

const initial = () => {
  const s = seed()
  return {
    pages: s.pages, root: s.root, nextId: s.next,
    op: null, busy: false, term: [], wal: [],
    reads: 0, lastRead: null, writes: 0, lastWrite: null, splits: 0, updates: 0, ranges: 0,
    crashed: null, recoveries: 0, bulked: 0, rootSplits: 0,
  }
}

export const useBTree = create((set, get) => ({
  ...initial(),

  reset: () => { rng = 7; set(initial()) },
  // Called by the player on step change: drop the last action's highlight unless it is still animating
  // (a crash keeps its picture: the orphan page is the state, not a highlight).
  settle: () => { const s = get(); if (!s.busy && !s.crashed) set({ op: null }) },

  pushTerm: (cmd, out, tone = 'ok') =>
    set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),
  pushWal: (txt) => set((s) => ({ wal: [...s.wal.slice(-9), { id: Math.random(), txt }] })),

  /* walk root → leaf, one page per level */
  descend: async (key, ms) => {
    const { pages, root } = get()
    const path = findPath(pages, root, key)
    for (let l = 0; l < path.length; l++) {
      set({ op: { type: 'probe', key, page: path[l].id, slot: path[l].slot, path: path.slice(0, l + 1).map((p) => p.id), leaf: l === path.length - 1 } })
      await sleep(ms)
    }
    return path
  },

  lookup: async (key) => {
    if (get().busy) return
    set({ busy: true })
    if (key == null) { // random existing key (bulk step)
      const leaves = Object.values(get().pages).filter((p) => p.leaf && p.keys.length && !p.orphan)
      const lf = leaves[Math.floor(rand() * leaves.length)]
      key = lf.keys[Math.floor(rand() * lf.keys.length)]
    }
    const path = await get().descend(key, 620)
    const leaf = get().pages[path.at(-1).id]
    const slot = leaf.keys.indexOf(key)
    const found = slot >= 0
    set({ op: { type: found ? 'found' : 'miss', key, page: leaf.id, slot, path: path.map((p) => p.id) }, busy: false, reads: get().reads + 1, lastRead: { key, pages: path.length, found } })
    get().pushTerm(`get ${key}`, `${found ? leaf.vals[slot] : 'not found'}   ← read ${path.length} page${path.length > 1 ? 's' : ''}: ${path.map((p) => '#' + p.id).join(' → ')}`, found ? 'ok' : 'warn')
  },

  update: async (key, val) => {
    if (get().busy) return
    set({ busy: true })
    get().pushWal(`put ${key}=${val}`)
    const path = await get().descend(key, 380)
    const pages = clone(get().pages)
    const leaf = pages[path.at(-1).id]
    const slot = leaf.keys.indexOf(key)
    leaf.vals[slot] = val; leaf.ver++
    set({ pages, op: { type: 'overwrite', key, page: leaf.id, slot }, writes: get().writes + 1, updates: get().updates + 1, lastWrite: { pages: 1, what: 'overwrite' } })
    get().pushTerm(`put ${key} ${val}`, `overwrote page #${leaf.id} in place: a whole page rewritten for one value`)
    await sleep(900)
    set({ busy: false })
  },

  /* animated insert, splitting pages bottom-up as needed. crashAfterSplit: stop before updating the parent */
  insert: async (key, val, { crashAfterSplit = false, logged = false } = {}) => {
    if (get().busy && !logged) return
    set({ busy: true })
    if (!logged) get().pushWal(`put ${key}=${val}`)
    const snapshot = { pages: get().pages, root: get().root, nextId: get().nextId }
    const path = await get().descend(key, 360)
    let pages = clone(get().pages)
    const meta = { root: get().root, next: get().nextId }
    const leaf = pages[path.at(-1).id]
    insertSorted(leaf, key, val); leaf.ver++
    let writes = get().writes + 1, written = 1
    set({ pages, op: { type: 'write', key, page: leaf.id }, writes, lastWrite: { pages: written } })
    await sleep(650)

    let child = leaf.id, level = path.length - 1, splits = 0, grew = false, leafPromote = null
    while (pages[child].keys.length > CAP) {
      set({ op: { type: 'overfull', key, page: child } })
      await sleep(900)
      pages = clone(pages)
      if (crashAfterSplit) {
        // left half + new right page reach disk… then the power goes, before the parent learns about it
        const { right } = splitPage(pages, child, meta, false)
        pages[right].orphan = true
        set({ pages, nextId: meta.next, op: { type: 'split', page: child, right }, writes: writes + 2, lastWrite: { pages: written + 2 } })
        await sleep(900)
        set({ op: { type: 'crashed', page: right, left: child }, crashed: snapshot, busy: false })
        get().pushTerm(`put ${key} ${val}`, `power lost mid-split: page #${right} written, parent #${path[level - 1]?.id ?? '?'} not updated`, 'warn')
        return
      }
      const { right, promote } = splitPage(pages, child, meta)
      writes += 2; written += 2; splits++
      if (leafPromote == null) leafPromote = promote
      set({ pages, nextId: meta.next, op: { type: 'split', page: child, right, promote, leaf: pages[child].leaf }, writes, lastWrite: { pages: written }, splits: get().splits + 1 })
      await sleep(1000)
      pages = clone(pages)
      if (level === 0) {
        const nr = meta.next++
        pages[nr] = { id: nr, leaf: false, keys: [promote], kids: [child, right], from: child, ver: 1 }
        meta.root = nr; writes++; written++; grew = true
        set({ pages, root: nr, nextId: meta.next, op: { type: 'newroot', page: nr, promote }, writes, lastWrite: { pages: written }, rootSplits: get().rootSplits + 1 })
        await sleep(1300)
        break
      }
      const parent = pages[path[level - 1].id]
      const at = parent.kids.indexOf(child)
      parent.keys.splice(at, 0, promote); parent.kids.splice(at + 1, 0, right); parent.ver++
      writes++; written++
      set({ pages, op: { type: 'promote', key: promote, page: parent.id }, writes, lastWrite: { pages: written } })
      await sleep(850)
      child = parent.id; level--
    }
    const fin = findPath(get().pages, get().root, key).at(-1)
    set({ busy: false, op: { type: 'inserted', key, page: fin.id }, lastWrite: { pages: written, what: splits ? 'split' : 'insert' } })
    get().pushTerm(`put ${key} ${val}`,
      grew ? `split cascaded to the root → new root #${get().root}, depth now ${depthOf(get().pages, get().root)}`
        : splits ? `leaf was full → split into two pages, a copy of ${leafPromote} sent up to the parent (${written} pages written)`
          : `inserted into leaf #${fin.id} (1 page written)`)
  },

  /* put 50, then put 55 and lose power halfway through the split */
  crashDemo: async () => {
    if (get().busy) return
    const has50 = findPath(get().pages, get().root, 50).at(-1).slot >= 0
    if (!has50) await get().insert(50, 'v50')
    await get().insert(55, 'v55', { crashAfterSplit: true })
  },

  recover: async () => {
    const s = get()
    if (s.busy) return
    if (!s.crashed) { get().pushTerm('restart', 'not yet: cut the power mid-split first, there is nothing to recover', 'hint'); return false }
    set({ busy: true, op: { type: 'replay' } })
    await sleep(1100)
    // pages restored to the last consistent state, then the logged write is redone in full
    const last = s.wal.at(-1)
    set({ pages: s.crashed.pages, root: s.crashed.root, nextId: s.crashed.nextId, crashed: null, op: { type: 'replay', restored: true } })
    get().pushTerm('restart', `WAL replay: redoing "${last.txt}"`)
    await sleep(700)
    const [k, v] = last.txt.replace('put ', '').split('=')
    await get().insert(+k, v, { logged: true })
    set({ recoveries: get().recoveries + 1 })
  },

  range: async (lo, hi) => {
    if (get().busy) return
    set({ busy: true })
    const path = await get().descend(lo, 480)
    const pages = get().pages
    let id = path.at(-1).id
    const hits = []
    let leaves = 0, prev = null
    while (id != null) {
      const p = pages[id]
      leaves++
      for (const k of p.keys) if (k >= lo && k <= hi) hits.push(k)
      set({ op: { type: 'range', page: id, prev, hits: [...hits], lo, hi } })
      await sleep(700)
      if (!p.keys.length || p.keys.at(-1) >= hi) break
      prev = id; id = p.next
    }
    set({ busy: false, ranges: get().ranges + 1, op: { type: 'rangeDone', hits, lo, hi } })
    get().pushTerm(`scan ${lo}..${hi}`, `${hits.join(', ')}   ← 1 descent + ${leaves} leaves via sibling pointers`)
  },

  bulk: async (n) => {
    if (get().busy) return
    set({ busy: true, op: { type: 'bulk' } })
    const pages = clone(get().pages)
    const meta = { root: get().root, next: get().nextId }
    let w = 0, added = 0
    while (added < n) {
      const k = 1 + Math.floor(rand() * 9998)
      if (findPath(pages, meta.root, k).at(-1).slot >= 0) continue
      w += insertSync(pages, meta, k, `v${k}`); added++
    }
    set({ pages, root: meta.root, nextId: meta.next, writes: get().writes + w })
    await sleep(500)
    const d = depthOf(pages, meta.root)
    set({ busy: false, bulked: get().bulked + n, op: { type: 'bulkDone' } })
    get().pushTerm(`insert ${n} random keys`, `${countKeys(pages)} keys in ${Object.keys(pages).length} pages · depth ${d}`)
  },
}))

if (import.meta.env?.DEV && typeof window !== 'undefined') window.__bt = useBTree
