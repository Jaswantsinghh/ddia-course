// Vector-search simulator: a toy 2-D "embedding space" of words in semantic clusters,
// plus keyword search over an inverted index, exact (flat) k-NN, an IVF index with probes,
// and an HNSW layered graph. Pure data + zustand; visuals live in VectorStage.
import { create } from 'zustand'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const K = 3 // neighbours we return

export const GROUPS = {
  fruit: { label: 'fruit', color: '#ffcf7a' },
  drinks: { label: 'drinks', color: '#ff9f80' },
  music: { label: 'music', color: '#d4a5ff' },
  animals: { label: 'animals', color: '#9ef0d0' },
  weather: { label: 'weather', color: '#7fd8ff' },
  vehicles: { label: 'vehicles', color: '#8fb4ff' },
}

const RAW = {
  fruit: [['apple', 18, 24], ['banana', 30, 36], ['mango', 24, 40], ['kiwi', 14, 32], ['cherry', 20, 17], ['grape', 29, 23]],
  drinks: [['juice', 40, 44], ['lemonade', 42, 54], ['milkshake', 47, 50], ['coffee', 52, 58], ['tea', 48, 63]],
  music: [['guitar', 45, 11], ['piano', 54, 13], ['drum', 50, 22], ['violin', 59, 8], ['song', 42, 19]],
  animals: [['cat', 70, 20], ['dog', 77, 28], ['wolf', 86, 23], ['fox', 81, 15], ['horse', 72, 35], ['rabbit', 64, 28]],
  weather: [['rain', 18, 74], ['storm', 26, 81], ['snow', 13, 86], ['cloud', 22, 67], ['sun', 31, 72], ['wind', 10, 77]],
  vehicles: [['car', 75, 68], ['truck', 84, 74], ['bus', 79, 81], ['bicycle', 68, 76], ['scooter', 70, 86], ['train', 88, 63]],
}
export const POINTS = Object.entries(RAW).flatMap(([g, list]) => list.map(([w, x, y]) => ({ w, x, y, g })))
  .map((p, id) => ({ ...p, id }))

export const QUERIES = {
  puppy: { label: 'puppy', x: 74, y: 24 },
  'banana smoothie': { label: 'banana smoothie', x: 36, y: 42 },
  thunder: { label: 'thunder', x: 27, y: 86 },
  'electric bike': { label: 'electric bike', x: 66, y: 81 },
}

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
export const exactTopK = (q, k = K) => [...POINTS].sort((a, b) => dist(q, a) - dist(q, b)).slice(0, k).map((p) => p.id)

/* ── IVF: centroids = k-means over the points (seeded with one point per group) ── */
const GROUP_KEYS = Object.keys(GROUPS)
export const SEEDS = GROUP_KEYS.map((g) => { const p = POINTS.find((p) => p.g === g); return { x: p.x + 9, y: p.y + 7 } })
export function kmeans(seeds, iters = 5) {
  const trail = [seeds.map((c) => ({ ...c }))]
  let cents = seeds.map((c) => ({ ...c }))
  for (let it = 0; it < iters; it++) {
    const sums = cents.map(() => ({ x: 0, y: 0, n: 0 }))
    POINTS.forEach((p) => {
      const c = nearestIdx(cents, p)
      sums[c].x += p.x; sums[c].y += p.y; sums[c].n++
    })
    cents = cents.map((c, i) => (sums[i].n ? { x: sums[i].x / sums[i].n, y: sums[i].y / sums[i].n } : c))
    trail.push(cents.map((c) => ({ ...c })))
  }
  return trail
}
export const nearestIdx = (cents, p) => cents.reduce((best, c, i) => (dist(c, p) < dist(cents[best], p) ? i : best), 0)
export const CENT_TRAIL = kmeans(SEEDS)
export const CENTROIDS = CENT_TRAIL[CENT_TRAIL.length - 1]
export const CELL_OF = POINTS.map((p) => nearestIdx(CENTROIDS, p))

/** Voronoi cell of centroid i inside the [0,100]² box, by clipping with bisector half-planes */
export function voronoiCell(cents, i) {
  let poly = [[0, 0], [100, 0], [100, 100], [0, 100]]
  const c = cents[i]
  cents.forEach((o, j) => {
    if (j === i) return
    // keep points p with |p-c| <= |p-o|  ⇔  (o-c)·p <= (|o|²-|c|²)/2
    const nx = o.x - c.x, ny = o.y - c.y, d = (o.x ** 2 + o.y ** 2 - c.x ** 2 - c.y ** 2) / 2
    const inside = ([x, y]) => nx * x + ny * y <= d + 1e-9
    const out = []
    poly.forEach((p, k) => {
      const q = poly[(k + 1) % poly.length]
      const pi = inside(p), qi = inside(q)
      if (pi) out.push(p)
      if (pi !== qi) {
        const t = (d - nx * p[0] - ny * p[1]) / (nx * (q[0] - p[0]) + ny * (q[1] - p[1]))
        out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])])
      }
    })
    poly = out
  })
  return poly
}

/* ── HNSW: three layers of proximity graphs ── */
const byName = (w) => POINTS.find((p) => p.w === w).id
export const LAYERS = [
  POINTS.map((p) => p.id),                                                          // L0: everything
  ['apple', 'banana', 'juice', 'coffee', 'piano', 'drum', 'dog', 'fox', 'rain', 'sun', 'car', 'bicycle'].map(byName), // L1
  ['piano', 'dog', 'rain', 'car'].map(byName),                                   // L2: sparse top layer (a subset of L1)
]
const M = [4, 3, 2]
function buildEdges(ids, m) {
  const adj = new Map(ids.map((id) => [id, new Set()]))
  ids.forEach((a) => {
    const near = ids.filter((b) => b !== a).sort((b, c) => dist(POINTS[a], POINTS[b]) - dist(POINTS[a], POINTS[c])).slice(0, m)
    near.forEach((b) => { adj.get(a).add(b); adj.get(b).add(a) })
  })
  return adj
}
export const ADJ = LAYERS.map((ids, l) => buildEdges(ids, M[l]))
export const EDGES = ADJ.map((adj) => {
  const out = []
  adj.forEach((set, a) => set.forEach((b) => { if (a < b) out.push([a, b]) }))
  return out
})
export const ENTRY = LAYERS[2][0]

/** greedy descent through the upper layers, then a small best-first search (ef) on layer 0 */
export function hnswSearch(q, ef = 5) {
  const trace = [] // { layer, node, cmps }
  let cmps = 0
  const d = (id) => { cmps++; return dist(q, POINTS[id]) }
  let cur = ENTRY, curD = d(cur)
  trace.push({ layer: 2, node: cur, cmps })
  for (let l = 2; l >= 1; l--) {
    for (;;) {
      let best = cur, bestD = curD
      ADJ[l].get(cur).forEach((n) => { const dn = d(n); if (dn < bestD) { best = n; bestD = dn } })
      if (best === cur) break
      cur = best; curD = bestD
      trace.push({ layer: l, node: cur, cmps })
    }
    trace.push({ layer: l - 1, node: cur, cmps, descend: true })
  }
  // layer 0: best-first with a result set of size ef
  const visited = new Set([cur])
  let cand = [[curD, cur]]
  let res = [[curD, cur]]
  while (cand.length) {
    cand.sort((a, b) => a[0] - b[0])
    const [cd, c] = cand.shift()
    const worst = res[res.length - 1][0]
    if (cd > worst && res.length >= ef) break
    if (c !== cur || trace[trace.length - 1].node !== c) trace.push({ layer: 0, node: c, cmps })
    ADJ[0].get(c).forEach((n) => {
      if (visited.has(n)) return
      visited.add(n)
      const dn = d(n)
      if (res.length < ef || dn < res[res.length - 1][0]) {
        cand.push([dn, n]); res.push([dn, n]); res.sort((a, b) => a[0] - b[0]); if (res.length > ef) res.pop()
      }
    })
  }
  trace.push({ layer: 0, node: res[0][1], cmps, final: true })
  return { trace, cmps, result: res.slice(0, K).map((r) => r[1]), visited: [...visited] }
}

/* ── keyword search: an inverted index over six help-centre pages ── */
export const DOCS = [
  'Red apples on sale this week',
  'How to cancel your subscription',
  'Update your account password',
  'Green apples vs red apples',
  'Close the app on your phone',
  'Download your invoices',
]
const STOP = new Set(['on', 'this', 'how', 'to', 'your', 'the', 'vs', 'my'])
export const tokens = (s) => s.toLowerCase().split(/\W+/).filter((t) => t && !STOP.has(t))
export const INVERTED = (() => {
  const idx = new Map()
  DOCS.forEach((d, i) => tokens(d).forEach((t) => { if (!idx.has(t)) idx.set(t, []); if (!idx.get(t).includes(i)) idx.get(t).push(i) }))
  return [...idx.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))
})()

const initial = () => ({
  q: null,            // { label, x, y }
  built: false,       // IVF built
  cents: null,        // current centroid positions (animated while training)
  op: null,
  busy: false,
  term: [],
  last: null,         // { method, ids, cmps, recall, missed, nprobe }
  kwSearches: 0, kwMiss: false, placed: 0, stripes: 0, flats: 0, ivfs: 0, ivfMissSeen: false, ivfFullSeen: false, hnsws: 0,
})

export const useVec = create((set, get) => ({
  ...initial(),

  reset: () => set(initial()),
  // Called by the player on step change: drop in-flight highlights, keep a finished result as evidence.
  settle: () => { const s = get(); if (!s.busy && s.op && s.op.type !== 'result' && s.op.type !== 'kwDone') set({ op: null }) },

  pushTerm: (cmd, out, tone = 'ok') =>
    set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  /** make sure a later step has what it needs (a query placed, IVF built) */
  ensure: ({ query, ivf } = {}) => {
    const s = get()
    const patch = {}
    if (query && !s.q) patch.q = QUERIES[query]
    if (ivf && !s.built) { patch.built = true; patch.cents = CENTROIDS }
    if (Object.keys(patch).length) set(patch)
  },

  /** jump straight to a query, no animation, nothing searched yet */
  focus: (name) => set({ q: QUERIES[name], op: null, last: null }),

  keyword: async (text) => {
    if (get().busy) return
    set({ busy: true })
    const ts = tokens(text)
    const lists = []
    for (let i = 0; i < ts.length; i++) {
      const hit = INVERTED.find(([t]) => t === ts[i])
      lists.push(hit ? hit[1] : [])
      set({ op: { type: 'kw', text, terms: ts, ti: i, lists: [...lists] } })
      await sleep(700)
    }
    const result = lists.reduce((a, l) => a.filter((x) => l.includes(x)))
    const miss = result.length === 0
    set({ busy: false, kwSearches: get().kwSearches + 1, kwMiss: get().kwMiss || miss, op: { type: 'kwDone', text, terms: ts, ti: ts.length, lists, result } })
    get().pushTerm(`search "${text}"`, miss ? `0 results   ← no page contains all of: ${ts.join(', ')}` : `${result.length} results: ${result.map((r) => '#' + r).join(', ')}   ← AND of the posting lists`, miss ? 'warn' : 'ok')
  },

  place: async (name) => {
    if (get().busy) return
    set({ busy: true, q: QUERIES[name], op: { type: 'place' }, last: null })
    await sleep(900)
    set({ busy: false, placed: get().placed + 1, op: null })
    const near = POINTS[exactTopK(QUERIES[name], 1)[0]]
    get().pushTerm(`embed("${name}")`, `→ [${(QUERIES[name].x / 100).toFixed(2)}, ${(QUERIES[name].y / 100).toFixed(2)}]   ← lands next to "${near.w}"`)
  },

  stripe: async () => {
    const { q, busy } = get()
    if (busy || !q) return
    set({ busy: true })
    const x0 = q.x - 6, x1 = q.x + 6
    const cands = POINTS.filter((p) => p.x >= x0 && p.x <= x1).map((p) => p.id)
    set({ op: { type: 'stripe', x0, x1, cands } })
    await sleep(900)
    set({ busy: false, stripes: get().stripes + 1 })
    const off = cands.filter((id) => Math.abs(POINTS[id].y - q.y) > 15).length
    get().pushTerm(`-- 1-D index on the x axis: x between ${Math.round(x0)} and ${Math.round(x1)}`, `${cands.length} candidates, ${off} of them nowhere near "${q.label}"`, 'warn')
  },

  flat: async () => {
    const { q, busy } = get()
    if (busy || !q) return
    set({ busy: true, last: null })
    const best = []
    for (let i = 0; i < POINTS.length; i++) {
      best.push(i); best.sort((a, b) => dist(q, POINTS[a]) - dist(q, POINTS[b])); if (best.length > K) best.pop()
      set({ op: { type: 'flat', i, best: [...best] } })
      await sleep(70)
    }
    const last = { method: 'flat', ids: best, cmps: POINTS.length, recall: 1, missed: [] }
    set({ busy: false, flats: get().flats + 1, last, op: { type: 'result', ...last } })
    get().pushTerm(`nearest 3 to "${q.label}"  -- flat`, `${best.map((i) => POINTS[i].w).join(', ')}   ← exact, after ${POINTS.length} distance checks`)
  },

  buildIvf: async () => {
    if (get().busy || get().built) return
    set({ busy: true })
    for (let i = 0; i < CENT_TRAIL.length; i++) {
      set({ cents: CENT_TRAIL[i], op: { type: 'kmeans', iter: i } })
      await sleep(i === 0 ? 900 : 650)
    }
    set({ busy: false, built: true, cents: CENTROIDS, op: null })
    get().pushTerm('CREATE INDEX … USING ivf (lists = 6)', `k-means: ${CENT_TRAIL.length - 1} rounds → 6 centroids, every vector filed under its nearest one`)
  },

  ivf: async (nprobe) => {
    const { q, busy, built } = get()
    if (busy || !q || !built) return
    set({ busy: true, last: null })
    let cmps = 0
    // 1) compare the query with every centroid
    for (let c = 0; c < CENTROIDS.length; c++) {
      cmps++
      set({ op: { type: 'ivfCent', c, nprobe } })
      await sleep(260)
    }
    const order = CENTROIDS.map((c, i) => i).sort((a, b) => dist(q, CENTROIDS[a]) - dist(q, CENTROIDS[b]))
    const probes = order.slice(0, nprobe)
    set({ op: { type: 'ivfPick', probes, nprobe } })
    await sleep(700)
    // 2) scan only the vectors filed under those cells
    const members = POINTS.filter((p) => probes.includes(CELL_OF[p.id])).map((p) => p.id)
    const best = []
    for (let i = 0; i < members.length; i++) {
      cmps++
      best.push(members[i]); best.sort((a, b) => dist(q, POINTS[a]) - dist(q, POINTS[b])); if (best.length > K) best.pop()
      set({ op: { type: 'ivfScan', probes, i: members[i], best: [...best], nprobe } })
      await sleep(150)
    }
    const exact = exactTopK(q)
    const missed = exact.filter((id) => !best.includes(id))
    const recall = (K - missed.length) / K
    const last = { method: 'ivf', ids: best, cmps, recall, missed, nprobe, probes }
    set({
      busy: false, ivfs: get().ivfs + 1, last, op: { type: 'result', ...last },
      ivfMissSeen: get().ivfMissSeen || missed.length > 0,
      ivfFullSeen: get().ivfFullSeen || (missed.length === 0 && nprobe > 1),
    })
    get().pushTerm(`nearest 3 to "${q.label}"  -- ivf, probes=${nprobe}`,
      `${best.map((i) => POINTS[i].w).join(', ')}   ← ${cmps} checks · recall ${Math.round(recall * 100)}%${missed.length ? ` · missed ${missed.map((i) => POINTS[i].w).join(', ')}` : ''}`,
      missed.length ? 'warn' : 'ok')
  },

  hnsw: async (name) => {
    if (get().busy) return
    const q = name ? QUERIES[name] : get().q
    if (!q) return
    set({ busy: true, q, last: null, op: { type: 'place' } })
    await sleep(500)
    const { trace, cmps, result, visited } = hnswSearch(q)
    for (let i = 0; i < trace.length; i++) {
      set({ op: { type: 'hnsw', step: i, trace, visited } })
      await sleep(trace[i].descend ? 750 : 520)
    }
    const exact = exactTopK(q)
    const missed = exact.filter((id) => !result.includes(id))
    const last = { method: 'hnsw', ids: result, cmps, recall: (K - missed.length) / K, missed }
    set({ busy: false, hnsws: get().hnsws + 1, last, op: { type: 'result', ...last, trace } })
    get().pushTerm(`nearest 3 to "${q.label}"  -- hnsw`, `${result.map((i) => POINTS[i].w).join(', ')}   ← ${cmps} checks, ${trace.filter((t) => !t.descend).length} hops across 3 layers`)
  },
}))

if (import.meta.env?.DEV && typeof window !== 'undefined') window.__vec = useVec
