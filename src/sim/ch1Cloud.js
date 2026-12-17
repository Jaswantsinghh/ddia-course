// Lesson 1.3 simulator: the build/buy spectrum, a 24-hour cost race between owned servers
// and pay-as-you-go cloud capacity, and storage/compute separation.
import { create } from 'zustand'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/* ── the spectrum: who builds the software, who runs each layer ── */
export const LAYERS = ['your app', 'adding capacity', 'backups & upgrades', 'running the database', 'operating system updates', 'hardware']
export const SPECTRUM = [
  { key: 'bespoke', name: 'Write it yourself', ex: 'a database you wrote from scratch', built: 'you', run: [1, 1, 1, 1, 1, 1] },
  { key: 'onprem', name: 'Open source, your servers', ex: 'a free open-source database on machines you bought', built: 'vendor', run: [1, 1, 1, 1, 1, 1] },
  { key: 'iaas', name: 'Open source, cloud VM', ex: 'the same database on a rented virtual machine', built: 'vendor', run: [1, 1, 1, 1, 1, 0] },
  { key: 'managed', name: 'Managed cloud database', ex: 'a database the cloud provider runs for you', built: 'vendor', run: [1, 0, 0, 0, 0, 0] },
  { key: 'saas', name: 'Finished product (SaaS)', ex: 'a ready-made app you use in the browser', built: 'vendor', run: [0, 0, 0, 0, 0, 0] },
]

/* ── load shapes: requests per hour, in units where one server handles 10 ── */
const bell = (h, mu, sd) => Math.exp(-((h - mu) ** 2) / (2 * sd * sd))
export const SHAPES = {
  steady: { name: 'steady app', load: Array.from({ length: 24 }, (_, h) => 58 + 6 * Math.sin(h * 0.9)) },
  daily: { name: 'daytime peak', load: Array.from({ length: 24 }, (_, h) => 18 + 66 * bell(h, 14, 3.2)) },
  bursty: { name: 'analytics bursts', load: Array.from({ length: 24 }, (_, h) => ([9, 13, 16].includes(h) ? 94 : 4 + (h % 5))) },
}
export const PRICE = { own: 1.0, cloud: 1.9 }   // $ per server-hour (owned hardware amortized vs on-demand)
export const servers = (load) => Math.ceil(load / 10)

const initial = () => ({
  pos: null, visited: [],
  shape: 'steady', hour: -1, results: {},   // results[shape] = { own, cloud, idle }
  trad: { up: true, crashes: 0 },
  nodes: [{ id: 1, up: true }],
  reading: false, scaledMax: 1, cnCrashes: 0, nextNode: 2,
  op: null,
  busy: false,
  term: [],
})

export const useCloud = create((set, get) => ({
  ...initial(),
  reset: () => set(initial()),
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  pick: (i) => {
    const p = SPECTRUM[i]
    set((s) => ({ pos: i, visited: s.visited.includes(i) ? s.visited : [...s.visited, i] }))
    const yours = p.run.reduce((a, b) => a + b, 0)
    get().pushTerm(`choose "${p.name}"`, `you run ${yours} of ${LAYERS.length} layers · built by ${p.built}`)
  },

  /* run one simulated day: owned servers sized for the peak vs cloud that follows the load */
  runDay: async (shape) => {
    if (get().busy) return
    const load = SHAPES[shape].load
    const owned = servers(Math.max(...load))
    set({ busy: true, shape, hour: -1 })
    let own = 0, cloud = 0, idle = 0
    for (let h = 0; h < 24; h++) {
      own += owned * PRICE.own
      cloud += servers(load[h]) * PRICE.cloud
      idle += owned - servers(load[h])
      set((s) => ({ hour: h, results: { ...s.results, [shape]: { own, cloud, idle, owned, done: false } } }))
      await sleep(150)
    }
    set((s) => ({ busy: false, results: { ...s.results, [shape]: { own, cloud, idle, owned, done: true } } }))
    const win = own < cloud ? 'owning wins' : 'cloud wins'
    get().pushTerm(`simulate --day ${shape}`, `own ${owned} servers: $${Math.round(own)} · cloud on demand: $${Math.round(cloud)} → ${win}`, 'ok')
  },

  /* traditional: compute and storage in one box */
  crashTrad: async () => {
    if (get().busy) return
    set((s) => ({ busy: true, trad: { up: false, crashes: s.trad.crashes + 1 } }))
    get().pushTerm('crash server-1', 'machine gone, and its disk with it · restoring last night\'s backup…', 'warn')
    await sleep(2200)
    set((s) => ({ busy: false, trad: { ...s.trad, up: true, restored: true } }))
    get().pushTerm('restore from backup', 'back online · everything written since last night\'s backup is lost', 'warn')
  },

  /* cloud native: crash a stateless compute node, a fresh one takes its place */
  crashNode: async () => {
    if (get().busy) return
    const victim = get().nodes.find((n) => n.up)
    if (!victim) return
    set((s) => ({ busy: true, nodes: s.nodes.map((n) => (n.id === victim.id ? { ...n, up: false } : n)) }))
    get().pushTerm(`crash compute-${victim.id}`, 'node gone · data untouched in object storage', 'warn')
    await sleep(1100)
    const id = get().nextNode
    set((s) => ({ nodes: [...s.nodes.filter((n) => n.id !== victim.id), { id, up: true }], nextNode: id + 1, cnCrashes: s.cnCrashes + 1 }))
    get().pushTerm('auto-replace', `compute-${id} started in seconds · reads the same files · nothing lost`)
    set({ busy: false })
  },

  scale: async (n) => {
    if (get().busy) return
    set({ busy: true })
    let nodes = get().nodes.filter((x) => x.up)
    let next = get().nextNode
    while (nodes.length < n) { nodes = [...nodes, { id: next++, up: true }]; set({ nodes, nextNode: next }); await sleep(260) }
    while (nodes.length > n) { nodes = nodes.slice(0, -1); set({ nodes }); await sleep(200) }
    set((s) => ({ scaledMax: Math.max(s.scaledMax, n) }))
    if (n > 1) {
      set({ reading: true })
      get().pushTerm(`scale compute → ${n}`, `${n} nodes scanning the files in parallel`)
      await sleep(1800)
      set({ reading: false })
    } else {
      get().pushTerm('scale compute → 1', 'extra nodes handed back · stop paying for them')
    }
    set({ busy: false })
  },
}))

if (import.meta.env?.DEV) window.__cloud = useCloud
