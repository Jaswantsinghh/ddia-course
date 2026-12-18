// Lesson 1.4 simulator: users in three regions sending requests to one or more server nodes.
// Nodes can be added, crashed and restarted; links between regions can be cut (requests then
// time out with an unknown outcome); an EU data-residency rule can pin EU traffic to EU nodes.
import { create } from 'zustand'

export const REGIONS = {
  us: { name: 'Americas', x: 20, y: 44 },
  eu: { name: 'Europe', x: 50, y: 34 },
  asia: { name: 'Asia', x: 80, y: 50 },
}
const WEIGHT = [['us', 0.4], ['eu', 0.35], ['asia', 0.25]]
const RTT = { 'us-us': 12, 'eu-eu': 12, 'asia-asia': 12, 'eu-us': 90, 'asia-us': 170, 'asia-eu': 150 }
export const rtt = (a, b) => RTT[[a, b].sort().join('-')]
export const pair = (a, b) => [a, b].sort().join('-')

const initial = () => ({
  nodes: [{ id: 'us-1', region: 'us', up: true }],
  cuts: [],
  residency: false,
  packets: [],                 // { key, from, to (node id | null), status, ms }
  lat: { us: [], eu: [], asia: [] },
  recent: [],                  // last 30 statuses
  marks: [],                   // failed requests, left at the users for a moment: { key, region, status }
  crashes: 0, survived: 0, blocked: 0, unknown: 0, euLocal: 0, outage: 0,
  term: [],
  busy: false,
})

let gen = 0
let pk = 1

export const useNodes = create((set, get) => ({
  ...initial(),
  reset: () => set(initial()),
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  start: () => {
    const my = ++gen
    const loop = () => { if (my !== gen) return; get().tick(); setTimeout(loop, 280) }
    loop()
  },
  stop: () => { gen++ },

  route: (region) => {
    const s = get()
    let cands = s.nodes.filter((n) => n.up)
    if (s.residency && region === 'eu') cands = cands.filter((n) => n.region === 'eu')
    if (!cands.length) return { node: null, status: s.residency && region === 'eu' && s.nodes.some((n) => n.up) ? 'blocked' : 'down' }
    // routing picks the nearest live node; it cannot see a cut cable in advance
    const node = cands.reduce((a, b) => (rtt(region, b.region) < rtt(region, a.region) ? b : a))
    if (node.region !== region && s.cuts.includes(pair(region, node.region))) return { node, status: 'timeout' }
    return { node, status: 'ok' }
  },

  tick: () => {
    let r = Math.random(), region = 'us'
    for (const [k, w] of WEIGHT) { if ((r -= w) <= 0) { region = k; break } }
    const { node, status } = get().route(region)
    const ms = status === 'ok' ? Math.round(rtt(region, node.region) * (0.9 + Math.random() * 0.25)) : null
    const key = pk++
    const anyDown = get().nodes.some((n) => !n.up)
    if (status !== 'ok') {
      set((s) => ({ marks: [...s.marks.slice(-17), { key, region, status }] }))
      setTimeout(() => set((s) => ({ marks: s.marks.filter((m) => m.key !== key) })), 1800)
    }
    set((s) => ({
      packets: [...s.packets.slice(-14), { key, from: region, to: node?.id ?? null, status, ms }],
      lat: status === 'ok' ? { ...s.lat, [region]: [...s.lat[region].slice(-7), ms] } : s.lat,
      recent: [...s.recent.slice(-29), status],
      survived: s.survived + (status === 'ok' && anyDown ? 1 : 0),
      blocked: s.blocked + (status === 'blocked' ? 1 : 0),
      unknown: s.unknown + (status === 'timeout' ? 1 : 0),
      outage: s.outage + (status === 'down' ? 1 : 0),
      euLocal: s.euLocal + (status === 'ok' && region === 'eu' && s.residency && node.region === 'eu' ? 1 : 0),
    }))
    setTimeout(() => set((s) => ({ packets: s.packets.filter((p) => p.key !== key) })), 1100)
  },

  addNode: (region) => {
    const n = get().nodes.filter((x) => x.region === region).length + 1
    const id = `${region}-${n}`
    set((s) => ({ nodes: [...s.nodes, { id, region, up: true }] }))
    get().pushTerm(`launch a node in ${REGIONS[region].name}`, `${id} is up · nearby users are now sent to it`)
  },
  /* a command that can't do anything yet: say so, change nothing, keep the button available */
  notYet: (cmd, msg) => { get().pushTerm(cmd, `not yet: ${msg}`, 'hint'); return false },

  crash: (id) => {
    if (!get().nodes.find((n) => n.id === id)?.up) return get().notYet(`crash ${id}`, `${id} is already down`)
    set((s) => ({ nodes: s.nodes.map((n) => (n.id === id ? { ...n, up: false } : n)), crashes: s.crashes + 1, survived: 0 }))
    const left = get().nodes.filter((n) => n.up).length
    get().pushTerm(`crash ${id}`, left ? `${id} down · ${left} node${left > 1 ? 's' : ''} still serving` : `${id} down · nothing left to serve requests`, 'warn')
  },
  restart: (id) => {
    if (get().nodes.find((n) => n.id === id)?.up) return get().notYet(`restart ${id}`, `${id} is already running, so nothing was down`)
    set((s) => ({ nodes: s.nodes.map((n) => (n.id === id ? { ...n, up: true } : n)) }))
    get().pushTerm(`restart ${id}`, `${id} is back online`)
  },
  restartAll: () => {
    const s0 = get()
    if (!s0.cuts.length && s0.nodes.every((n) => n.up)) return get().notYet('repair cables, restart everything', 'every node is running and no cable is cut')
    set((s) => ({ nodes: s.nodes.map((n) => ({ ...n, up: true })), cuts: [] }))
    get().pushTerm('repair cables, restart everything', 'every node up · every cable working')
  },
  setResidency: (on) => {
    set({ residency: on })
    get().pushTerm(on ? 'turn on EU residency rule' : 'turn off EU residency rule', on ? 'EU users\' data may only be stored and served inside the EU' : 'residency rule lifted')
  },
  cut: (a, b) => {
    const k = pair(a, b)
    if (get().cuts.includes(k)) return get().notYet(`cut the cable ${REGIONS[a].name} ↔ ${REGIONS[b].name}`, 'that cable is already cut')
    set((s) => ({ cuts: [...s.cuts, k] }))
    get().pushTerm(`cut the cable ${REGIONS[a].name} ↔ ${REGIONS[b].name}`, 'messages between the two regions now vanish without a trace', 'warn')
  },
}))

if (import.meta.env?.DEV) window.__nodes = useNodes
