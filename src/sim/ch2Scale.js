// Lesson 2.4 simulator: one service under growing load, scaled two ways.
//   up  - one machine, swapped for a bigger one (cost grows faster than capacity)
//   out - many small machines behind a load balancer (cost grows about in step with capacity,
//         minus a little capacity lost to coordination between them)
// Response time follows the queueing curve from lesson 2.2: 20 ms of work / (1 - how busy).
import { create } from 'zustand'

export const BASE = 60                    // requests per second at today's load (×1)
export const SVC = 20                     // ms of work per request
export const HEALTHY = 0.8                // above this busyness, waits get long
export const TARGET_MS = 100              // the response-time goal
export const SIZES = [
  { name: 'small', cores: 4, cap: 100, cost: 100 },
  { name: 'medium', cores: 8, cap: 200, cost: 260 },
  { name: 'large', cores: 16, cap: 400, cost: 700 },
  { name: 'largest', cores: 32, cap: 800, cost: 2000 },
]
export const NODE = { cap: 100, cost: 100 }
export const LB_COST = 50
export const MAX_NODES = 24

export function capacity(s) {
  if (s.mode === 'up') return SIZES[s.size].cap
  // each extra node loses 1% of everyone's capacity to coordination
  return Math.round(s.nodes * NODE.cap * (1 - 0.01 * (s.nodes - 1)))
}
export const cost = (s) => (s.mode === 'up' ? SIZES[s.size].cost : s.nodes * NODE.cost + LB_COST)
export const rtAt = (rps, cap) => (rps >= cap ? Infinity : SVC / (1 - rps / cap))
export function metrics(s) {
  const rps = BASE * s.mult
  const cap = capacity(s)
  const util = rps / cap
  const rt = rtAt(rps, cap)
  return { rps, cap, util, rt, cost: cost(s), healthy: util < HEALTHY && rt <= TARGET_MS }
}

const initial = () => ({
  mode: 'up', size: 0, nodes: 1, mult: 1,
  sawOverload: false, upHealthyAt4: false, upMaxedAt16: false, outHealthyAt16: false,
  outCostAt16: null,
  upPer100At16: null,   // cost per 100 req/s of the largest machine at 16×, kept for the scale-out comparison
  term: [], busy: false,
})

export const useScale = create((set, get) => ({
  ...initial(),
  reset: () => set(initial()),
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  check: (cmd) => {
    const s = get()
    const m = metrics(s)
    set({
      sawOverload: s.sawOverload || m.util >= 0.95,
      upHealthyAt4: s.upHealthyAt4 || (s.mode === 'up' && s.mult >= 4 && m.healthy),
      upMaxedAt16: s.upMaxedAt16 || (s.mode === 'up' && s.mult >= 16 && s.size === SIZES.length - 1),
      outHealthyAt16: s.outHealthyAt16 || (s.mode === 'out' && s.mult >= 16 && m.healthy),
      outCostAt16: s.mode === 'out' && s.mult >= 16 && m.healthy ? m.cost : s.outCostAt16,
      upPer100At16: s.mode === 'up' && s.mult >= 16 && s.size === SIZES.length - 1 ? Math.round((m.cost / m.cap) * 100) : s.upPer100At16,
    })
    const what = m.rt === Infinity ? 'overloaded · the queue grows without end' : `${Math.round(m.rt)} ms per request · ${Math.round(m.util * 100)}% busy`
    get().pushTerm(cmd, `${what} · $${m.cost.toLocaleString('en-US')}/month`, m.healthy ? 'ok' : 'warn')
  },

  setMult: (mult) => { set({ mult }); get().check(`traffic ×${mult} (${(BASE * mult).toLocaleString('en-US')} requests/s)`) },
  double: () => { const m = Math.min(16, get().mult * 2); set({ mult: m }); get().check(`double the traffic → ×${m}`) },
  bigger: () => {
    const s = get()
    if (s.mode !== 'up' || s.size >= SIZES.length - 1) { get().pushTerm('buy a bigger machine', 'this is the largest machine for sale', 'warn'); return }
    set({ size: s.size + 1 })
    get().check(`move to a ${SIZES[s.size + 1].name} machine (${SIZES[s.size + 1].cores} cores)`)
  },
  scaleOut: () => {
    if (get().mode === 'out') return
    set({ mode: 'out', nodes: 4 })
    get().check('switch to small machines behind a load balancer (start with 4)')
  },
  addNodes: (n) => {
    const s = get()
    if (s.mode !== 'out') return
    const nodes = Math.max(1, Math.min(MAX_NODES, s.nodes + n))
    set({ nodes })
    get().check(`${n > 0 ? 'add' : 'remove'} ${Math.abs(n)} machine${Math.abs(n) > 1 ? 's' : ''} → ${nodes}`)
  },
}))

if (import.meta.env?.DEV) window.__scale = useScale
