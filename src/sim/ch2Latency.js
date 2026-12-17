// Lesson 2.2 simulator: a service answering requests with varying response times.
// The window keeps the last 100 requests. Knobs: random long pauses (spikes), how busy the server
// is (queueing), and pages that call N backends in parallel and wait for the slowest one.
import { create } from 'zustand'

export const WINDOW = 100
export const SLOW = 1000          // a page is "slow" if it takes at least this many ms
export const SVC_MEAN = 80        // average time the server spends actually working, ms

const expo = () => -Math.log(1 - Math.random())
// time spent working on one request: mostly 45-135 ms, with an occasional slower one
const service = () => 45 + 90 * Math.random() ** 2.2 + (Math.random() < 0.06 ? 100 + Math.random() * 200 : 0)
// waiting in line behind other requests; grows sharply as the server gets busier
const waiting = (busy) => (busy <= 0 ? 0 : SVC_MEAN * (busy / (1 - busy)) * expo())

export function pct(sortedAsc, q) {
  if (!sortedAsc.length) return null
  return sortedAsc[Math.min(sortedAsc.length - 1, Math.max(0, Math.ceil(q * sortedAsc.length) - 1))]
}
export function stats(list) {
  if (!list.length) return null
  const a = list.map((r) => r.ms).sort((x, y) => x - y)
  return {
    mean: Math.round(a.reduce((s, x) => s + x, 0) / a.length),
    p50: pct(a, 0.5), p95: pct(a, 0.95), p99: pct(a, 0.99), max: a[a.length - 1],
  }
}
// expected average response time at a given busyness, for the curve
export const meanAt = (busy) => SVC_MEAN / (1 - Math.min(busy, 0.985))

const initial = () => ({
  view: 'requests',     // 'requests' | 'pages'
  reqs: [],             // { id, ms, pause }
  sorted: false,
  spikes: false,
  load: 0.3,            // how busy the server is, 0..1
  sent: 0, sentWithSpikes: 0, sentVeryBusy: 0,
  fan: 1,
  pages: [],            // { id, ms, calls, slowCalls }
  pagesSent: 0, pagesAtFan: {},
  term: [],
  busy: false,
})

let rid = 1
let gen = 0

export const useLatency = create((set, get) => ({
  ...initial(),
  reset: () => { gen++; set(initial()) },
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  one: () => {
    const s = get()
    const pause = s.spikes && Math.random() < 0.05
    const ms = Math.round(service() + waiting(s.load) + (pause ? 900 + Math.random() * 800 : 0))
    set((x) => ({
      reqs: [...x.reqs, { id: rid++, ms, pause }].slice(-WINDOW),
      sent: x.sent + 1,
      sentWithSpikes: x.sentWithSpikes + (x.spikes ? 1 : 0),
      sentVeryBusy: x.sentVeryBusy + (x.load >= 0.9 ? 1 : 0),
    }))
  },

  send: (n = 100) => {
    const my = ++gen
    set({ busy: true, view: 'requests' })
    let left = n
    const loop = () => {
      if (my !== gen) return
      for (let i = 0; i < 4 && left > 0; i++, left--) get().one()
      if (left > 0) setTimeout(loop, 70)
      else {
        set({ busy: false })
        const st = stats(get().reqs)
        get().pushTerm(`send ${n} requests`, `average ${st.mean} ms · median ${st.p50} ms · slowest ${st.max} ms`, st.p99 > 900 ? 'warn' : 'ok')
      }
    }
    loop()
  },

  sortBars: (on = true) => {
    set({ sorted: on })
    get().pushTerm(on ? 'line them up, fastest to slowest' : 'back to arrival order', on ? 'the median is the bar in the middle' : 'bars in the order they arrived')
  },

  setSpikes: (on) => {
    set({ spikes: on })
    get().pushTerm(on ? 'add random pauses' : 'remove random pauses', on ? '1 request in 20 now freezes for about a second' : 'pauses gone', on ? 'warn' : 'ok')
  },

  setLoad: (load) => {
    set({ load })
    const pc = Math.round(load * 100)
    get().pushTerm(`make the server ${pc}% busy`, load >= 0.9 ? 'requests start queueing behind each other' : `about ${Math.round(meanAt(load))} ms on average`, load >= 0.9 ? 'warn' : 'ok')
  },

  setFan: (fan) => {
    set({ fan, view: 'pages', pages: [] })
    get().pushTerm(`each page now calls ${fan} backend${fan > 1 ? 's' : ''}`, 'a page is only as fast as its slowest call')
  },

  sendPages: (n = 100) => {
    const my = ++gen
    set({ busy: true, view: 'pages', pages: [] })
    let left = n
    const loop = () => {
      if (my !== gen) return
      for (let i = 0; i < 5 && left > 0; i++, left--) {
        const fan = get().fan
        let ms = 0, slowCalls = 0
        for (let c = 0; c < fan; c++) {
          // each backend is calm (30% busy) but has a 1-in-100 hiccup of over a second
          const hic = Math.random() < 0.01
          const t = service() * 0.6 + waiting(0.3) * 0.6 + (hic ? SLOW + Math.random() * 400 : 0)
          if (hic) slowCalls++
          ms = Math.max(ms, t)
        }
        set((x) => ({
          pages: [...x.pages, { id: rid++, ms: Math.round(ms), calls: fan, slowCalls }].slice(-WINDOW),
          pagesSent: x.pagesSent + 1,
          pagesAtFan: { ...x.pagesAtFan, [fan]: (x.pagesAtFan[fan] || 0) + 1 },
        }))
      }
      if (left > 0) setTimeout(loop, 60)
      else {
        set({ busy: false })
        const slow = get().pages.filter((p) => p.ms >= SLOW).length
        get().pushTerm(`load ${n} pages (${get().fan} backend call${get().fan > 1 ? 's' : ''} each)`, `${slow} of ${get().pages.length} pages took over a second`, slow > 20 ? 'warn' : 'ok')
      }
    }
    loop()
  },
}))

if (import.meta.env?.DEV) window.__latency = useLatency
