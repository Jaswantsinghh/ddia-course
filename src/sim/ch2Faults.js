// Lesson 2.3 simulator: a small service made of parts. Requests go user → load balancer → app
// server → disk. Each block of data lives on two disks. Parts can be crashed one by one, all
// faults can be injected at random ("chaos"), and a bad config can be pushed to every app server
// at once or to one server first. The service has a target: at least 95% of the last 40 requests
// succeed. A part breaking is a fault; the service missing its target is a failure.
import { create } from 'zustand'

export const WINDOW = 40
export const TARGET = 0.95
export const BLOCKS = { A: ['d1', 'd2'], B: ['d2', 'd3'], C: ['d3', 'd4'], D: ['d4', 'd1'] }

const initial = () => ({
  lbs: [{ id: 'lb-1', up: true, power: 1 }],
  apps: ['a1', 'a2', 'a3'].map((id) => ({ id, up: true, bad: false })),
  disks: ['d1', 'd2', 'd3', 'd4'].map((id) => ({ id, up: true })),
  packets: [],          // { key, lb, app, disk, block, status, at: 'lb'|'app'|'disk'|null }
  recent: [],           // last WINDOW statuses
  faults: 0,            // parts that broke
  failures: 0,          // times the service as a whole dropped below its target
  failing: false,
  okSinceFault: 0,
  diskFaultSurvived: false,
  lbFailure: false,
  standbySurvived: 0,
  allAppsFail: false,   // the hunt ended by breaking all three app servers (3 faults, not one)
  chaos: false, chaosKills: 0, chaosOk: 0, chaosBad: 0,
  powerOut: false,      // the shared power strip under both load balancers is off
  powerFound: false, powerFixed: false, chaosOkAfterFix: 0, chaosKillsAfterFix: 0, chaosBadAfterFix: 0,
  doubleLoss: false,
  rollout: 'none',      // none | everywhere | canary | checking | caught | rolledback
  rolloutErrors: { everywhere: null, canary: null }, // failed requests caused by each kind of push
  everywhereBroke: false,
  canaryCaught: false,
  caughtNote: false,   // shown on stage for a few seconds after the canary check fires
  term: [],
  busy: false,
})

let gen = 0
let pk = 1
let chaosGen = 0

const label = (id) => (id.startsWith('lb') ? `load balancer ${id}` : id.startsWith('a') ? `app server ${id}` : `disk ${id}`)

export const useFaults = create((set, get) => ({
  ...initial(),
  reset: () => { chaosGen++; set(initial()) },
  settle: () => set({ caughtNote: false }),
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  start: () => {
    const my = ++gen
    const loop = () => { if (my !== gen) return; get().tick(); setTimeout(loop, 260) }
    loop()
  },
  stop: () => { gen++; chaosGen++ },

  tick: () => {
    const s = get()
    const block = 'ABCD'[Math.floor(Math.random() * 4)]
    const lbsUp = s.lbs.filter((l) => l.up && !(s.powerOut && l.power === 1))
    const appsUp = s.apps.filter((a) => a.up)
    let status = 'ok', at = null, lb = lbsUp[0]?.id ?? s.lbs[0].id, app = null, disk = null
    if (!lbsUp.length) { status = 'fail'; at = 'lb' }
    else if (!appsUp.length) { status = 'fail'; at = 'app' }
    else {
      // a canary gets only a small slice of traffic; once its check fires it is drained (no traffic)
      const pick = (list) => list[Math.floor(Math.random() * list.length)]
      const good = appsUp.filter((x) => !x.bad), bad = appsUp.filter((x) => x.bad)
      const a = s.rollout === 'checking' && good.length ? pick(good)
        : s.rollout === 'canary' && bad.length && good.length ? (Math.random() < 0.15 ? pick(bad) : pick(good))
        : pick(appsUp)
      app = a.id
      if (a.bad) { status = 'fail'; at = 'app' }
      else {
        const d = BLOCKS[block].map((id) => s.disks.find((x) => x.id === id)).find((x) => x.up)
        if (!d) { status = 'fail'; at = 'disk'; disk = BLOCKS[block][0] }
        else disk = d.id
      }
    }
    const key = pk++
    const recent = [...s.recent.slice(-(WINDOW - 1)), status]
    const okShare = recent.filter((x) => x === 'ok').length / recent.length
    const failingNow = recent.length >= 10 && okShare < TARGET
    const anyDown = s.powerOut || s.lbs.some((l) => !l.up) || s.apps.some((a) => !a.up) || s.disks.some((d) => !d.up)
    set((x) => ({
      packets: [...x.packets.slice(-16), { key, lb, app, disk, block, status, at }],
      recent,
      failing: failingNow,
      failures: x.failures + (failingNow && !x.failing ? 1 : 0),
      okSinceFault: status === 'ok' ? x.okSinceFault + 1 : 0,
      diskFaultSurvived: x.diskFaultSurvived || (status === 'ok' && x.disks.some((d) => !d.up) && x.okSinceFault >= 6),
      lbFailure: x.lbFailure || (status === 'fail' && at === 'lb' && x.lbs.length === 1),
      allAppsFail: x.allAppsFail || (status === 'fail' && at === 'app' && x.apps.every((a) => !a.up)),
      powerFound: x.powerFound || (x.powerOut && status === 'fail' && at === 'lb'),
      chaosOkAfterFix: x.chaos && x.powerFixed && status === 'ok' ? x.chaosOkAfterFix + 1 : x.chaosOkAfterFix,
      chaosBadAfterFix: x.chaos && x.powerFixed && status !== 'ok' ? x.chaosBadAfterFix + 1 : x.chaosBadAfterFix,
      standbySurvived: x.lbs.length > 1 && x.lbs.some((l) => !l.up) && status === 'ok' ? x.standbySurvived + 1 : x.standbySurvived,
      chaosOk: x.chaos && anyDown && status === 'ok' ? x.chaosOk + 1 : x.chaosOk,
      chaosBad: x.chaos && status !== 'ok' ? x.chaosBad + 1 : x.chaosBad,
      doubleLoss: x.doubleLoss || (status === 'fail' && at === 'disk'),
      everywhereBroke: x.everywhereBroke || (x.rollout === 'everywhere' && status === 'fail' && at === 'app'),
      rolloutErrors: (x.rollout === 'everywhere' || x.rollout === 'canary') && status === 'fail' && at === 'app'
        ? { ...x.rolloutErrors, [x.rollout]: (x.rolloutErrors[x.rollout] || 0) + 1 } : x.rolloutErrors,
    }))
    setTimeout(() => set((x) => ({ packets: x.packets.filter((p) => p.key !== key) })), 1200)
    // the canary check: a freshly configured server that keeps erroring stops the rollout
    if (s.rollout === 'canary' && status === 'fail' && at === 'app') get().catchCanary()
  },

  setUp: (id, up, quiet = false) => {
    const kind = id.startsWith('lb') ? 'lbs' : id.startsWith('a') ? 'apps' : 'disks'
    const part = get()[kind].find((p) => p.id === id)
    if (!part || part.up === up) return
    set((s) => ({ [kind]: s[kind].map((p) => (p.id === id ? { ...p, up } : p)), faults: s.faults + (up ? 0 : 1), okSinceFault: up ? s.okSinceFault : 0 }))
    if (!quiet) get().pushTerm(`${up ? 'repair' : 'break'} ${label(id)}`, up ? `${id} is back` : `${id} is down · watching whether users notice`, up ? 'ok' : 'warn')
  },
  crash: (id) => get().setUp(id, false),
  repair: (id) => get().setUp(id, true),
  // fresh: a step opening with everything repaired also starts a new success window, so the lamp
  // doesn't carry a red verdict from the previous step
  repairAll: (opts = {}) => {
    if (opts.fresh) set({ recent: [], failing: false, packets: [] })
    set((s) => ({ powerOut: false, lbs: s.lbs.map((p) => ({ ...p, up: true })), apps: s.apps.map((p) => ({ ...p, up: true })), disks: s.disks.map((p) => ({ ...p, up: true })) }))
    get().pushTerm('repair everything', 'every part is running again')
  },

  breakOne: (kind) => {
    const s = get()
    const part = s[kind].find((p) => p.up)
    if (!part) { get().pushTerm(`break another ${kind === 'lbs' ? 'load balancer' : kind === 'apps' ? 'app server' : 'disk'}`, 'none left running', 'warn'); return }
    get().crash(part.id)
    if (kind === 'apps' && get().apps.every((a) => !a.up)) {
      get().pushTerm('note', 'that took 3 faults at once. Is there a part that fails the service on its own?', 'warn')
    }
  },

  addStandby: () => {
    if (get().lbs.length > 1) return
    // the spare is racked next to lb-1, on the same power strip: nobody notices, until chaos does
    set((s) => ({ lbs: [...s.lbs, { id: 'lb-2', up: true, power: 1 }] }))
    get().pushTerm('add a second load balancer', 'lb-2 takes over whenever lb-1 is down')
  },

  setChaos: (on) => {
    const my = ++chaosGen
    set({ chaos: on })
    get().pushTerm(on ? 'start breaking things at random' : 'stop breaking things', on ? 'every 2 seconds, something random breaks, then is repaired' : 'chaos stopped', on ? 'warn' : 'ok')
    if (!on) return
    let n = 0
    const kill = () => {
      if (my !== chaosGen) return
      const s = get()
      const allUp = !s.powerOut && s.lbs.every((l) => l.up) && s.apps.every((a) => a.up) && s.disks.every((d) => d.up)
      if (allUp) {
        n++
        // any part can be hit, and so can the power strip; if luck hasn't hit the strip by the
        // third round, it gets hit then, so the lesson's weakness always shows up
        const parts = [...s.lbs, ...s.apps, ...s.disks].map((p) => p.id)
        const strip = (!s.powerFound && n >= 3) || Math.random() < 1 / (parts.length + 1)
        if (strip) {
          set((x) => ({ powerOut: true, powerFound: x.powerFound || !x.powerFixed, chaosKills: x.chaosKills + 1, chaosKillsAfterFix: x.chaosKillsAfterFix + (x.powerFixed ? 1 : 0) }))
          get().pushTerm('chaos', s.powerFixed ? 'cut power strip 1 · lb-2 is on strip 2 now' : 'cut power strip 1', 'warn')
          setTimeout(() => { if (my === chaosGen) set({ powerOut: false }) }, 1800)
        } else {
          const id = parts[Math.floor(Math.random() * parts.length)]
          get().setUp(id, false, true)
          set((x) => ({ chaosKills: x.chaosKills + 1, chaosKillsAfterFix: x.chaosKillsAfterFix + (x.powerFixed ? 1 : 0) }))
          get().pushTerm('chaos', `crashed ${label(id)}`, 'warn')
          setTimeout(() => { if (my === chaosGen) get().setUp(id, true, true) }, 1300)
        }
      }
      setTimeout(kill, 2000)
    }
    setTimeout(kill, 400)
  },

  movePower: () => {
    if (get().powerFixed) return
    set((s) => ({ powerFixed: true, chaosOkAfterFix: 0, chaosKillsAfterFix: 0, chaosBadAfterFix: 0, lbs: s.lbs.map((l) => (l.id === 'lb-2' ? { ...l, power: 2 } : l)) }))
    get().pushTerm('plug lb-2 into power strip 2', 'the two load balancers no longer share anything')
  },

  pushConfig: (how) => {
    if (get().rollout === 'checking') return false
    // each rollout is judged on its own requests: start a fresh success window and error tally
    set((s) => ({ recent: [], failing: false, rolloutErrors: { ...s.rolloutErrors, [how]: 0 } }))
    if (how === 'everywhere') {
      set((s) => ({ rollout: 'everywhere', apps: s.apps.map((a) => ({ ...a, bad: true })) }))
      get().pushTerm('push new config to all app servers', 'a1, a2, a3 restarted with the new config', 'warn')
    } else {
      set((s) => ({ rollout: 'canary', apps: s.apps.map((a, i) => ({ ...a, bad: i === 0 })) }))
      get().pushTerm('push new config to a1 only, then wait', 'a1 restarted with the new config · a2, a3 unchanged')
    }
  },
  catchCanary: () => {
    // the check fires: a1 stops getting traffic at once, and is rolled back a moment later
    set({ rollout: 'checking', caughtNote: true, busy: true })
    get().pushTerm('canary check', 'a1 is returning errors · traffic moved off a1, rolling back', 'warn')
    setTimeout(() => {
      set((s) => ({ rollout: 'caught', canaryCaught: true, busy: false, apps: s.apps.map((a) => ({ ...a, bad: false })) }))
      get().pushTerm('canary check', 'rollout stopped · a1 rolled back · a2 and a3 never changed')
      setTimeout(() => set({ caughtNote: false }), 4000)
    }, 2500)
  },
  rollback: () => {
    if (get().rollout === 'checking') return false
    set((s) => ({ rollout: 'rolledback', recent: [], failing: false, apps: s.apps.map((a) => ({ ...a, bad: false })) }))
    get().pushTerm('roll back the config', 'all app servers back on the old config')
  },
}))

if (import.meta.env?.DEV) window.__faults = useFaults
