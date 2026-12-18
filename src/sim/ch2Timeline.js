// Lesson 2.1 simulator: a tiny social network. Twelve people follow each other; one celebrity
// ("nova") is followed by everyone, standing in for millions. Home timelines can be built three ways:
//   pull   - nothing is stored per user; a timeline load looks up every account you follow
//   push   - each post is copied into every follower's stored timeline (fan-out on write)
//   hybrid - push for ordinary accounts, celebrity posts kept apart and merged in on read
import { create } from 'zustand'

export const NAMES = ['ana', 'ben', 'cai', 'dev', 'eli', 'fay', 'gus', 'hal', 'ivy', 'jon', 'kai', 'lea']
export const STAR = 'nova'
export const STAR_FOLLOWERS = 2_000_000
// who each person follows (besides nova, whom everybody follows)
export const FOLLOWS = {
  ana: ['ben', 'cai', 'fay'],
  ben: ['ana', 'dev'],
  cai: ['ana', 'eli', 'gus'],
  dev: ['ben', 'hal'],
  eli: ['cai', 'ivy', 'ana'],
  fay: ['ana', 'jon'],
  gus: ['cai', 'lea'],
  hal: ['dev', 'ana', 'ivy'],
  ivy: ['eli', 'hal'],
  jon: ['fay', 'kai'],
  kai: ['ana', 'ben', 'cai', 'dev', 'eli', 'fay', 'gus', 'hal', 'ivy'],
  lea: ['gus', 'ana'],
}
export const followersOf = (u) => NAMES.filter((n) => FOLLOWS[n].includes(u))
const DRAIN = 40_000 // celebrity deliveries finished per 100 ms tick (on screen)

const initial = () => ({
  mode: 'pull',
  posts: [],            // the posts table: { id, author }
  boxes: Object.fromEntries(NAMES.map((n) => [n, []])), // stored home timelines (post ids)
  shelf: [],            // celebrity posts kept apart (hybrid)
  flights: [],          // { key, from, to, kind: 'read' | 'write' }
  lastPost: null,       // { author, copies }
  copiesBy: {},         // author -> copies made by their latest post
  lastLoad: null,       // { user, lookups, ms, items: [post] }
  writes: 0, lookups: 0,
  loads: 0, pullLoads: 0, pushLoads: 0, hybridLoads: 0, kaiLoaded: false,
  pushPosts: 0, celebPushPosts: 0, celebHybridPosts: 0, hybridLoadsWithStar: 0,
  backlog: 0, peakBacklog: 0,
  reading: [],          // accounts being looked up by the timeline open in progress (pull mode)
  term: [],
  busy: false,
})

let fk = 1
let pid = 1
let drainGen = 0
let readGen = 0

export const useTimeline = create((set, get) => ({
  ...initial(),
  reset: () => { drainGen++; set(initial()) },
  // called by the player on every step change: drop transient highlights
  settle: () => set({ reading: [] }),
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  fly: (from, to, kind, delay = 0) => {
    const key = fk++
    setTimeout(() => {
      set((s) => ({ flights: [...s.flights.slice(-40), { key, from, to, kind }] }))
      setTimeout(() => set((s) => ({ flights: s.flights.filter((f) => f.key !== key) })), 900)
    }, delay)
  },

  setMode: (mode) => {
    if (get().mode === mode) return
    // the open timeline was built the old way; clear it so the panel doesn't show stale costs
    set({ mode, lastLoad: null })
    const out = {
      pull: 'timelines are built when someone opens the app',
      push: 'every new post is copied into each follower\'s stored timeline',
      hybrid: 'ordinary posts are copied out · celebrity posts stay on their own shelf',
    }[mode]
    get().pushTerm(`switch to ${mode === 'pull' ? 'build-on-read' : mode === 'push' ? 'copy-on-post' : 'copy-on-post, except celebrities'}`, out)
  },

  post: (author) => {
    const s = get()
    const id = pid++
    const p = { id, author }
    const star = author === STAR
    let writes = 1
    set((x) => ({ posts: [p, ...x.posts].slice(0, 40) }))
    if (s.mode === 'pull' || (s.mode === 'hybrid' && star)) {
      if (star && s.mode === 'hybrid') set((x) => ({ shelf: [id, ...x.shelf].slice(0, 6), celebHybridPosts: x.celebHybridPosts + 1 }))
      get().fly(author, 'db', 'write')
      get().pushTerm(`${author} posts #${id}`, star && s.mode === 'hybrid' ? '1 write to the posts table, marked celebrity · copied nowhere' : '1 write · stored once in the posts table', 'ok')
    } else if (!star) {
      const fol = followersOf(author)
      writes = 1 + fol.length
      get().fly(author, 'db', 'write')
      fol.forEach((f, i) => {
        get().fly(author, f, 'write', 120 + i * 90)
        setTimeout(() => set((x) => ({ boxes: { ...x.boxes, [f]: [id, ...x.boxes[f]].slice(0, 8) } })), 900 + i * 90)
      })
      set((x) => ({ pushPosts: x.pushPosts + 1 }))
      get().pushTerm(`${author} posts #${id}`, `1 write + ${fol.length} copies, one into each follower's timeline`, 'ok')
    } else {
      // celebrity under plain fan-out: two million deliveries to queue up
      writes = 1 + STAR_FOLLOWERS
      set((x) => ({ backlog: x.backlog + STAR_FOLLOWERS, peakBacklog: Math.max(x.peakBacklog, x.backlog + STAR_FOLLOWERS), celebPushPosts: x.celebPushPosts + 1, pushPosts: x.pushPosts + 1 }))
      get().fly(author, 'db', 'write')
      get().pushTerm(`${author} posts #${id}`, `1 write + ${STAR_FOLLOWERS.toLocaleString('en-US')} copies queued`, 'warn')
      const order = [...NAMES].sort(() => Math.random() - 0.5)
      const my = ++drainGen
      let delivered = 0
      const step = () => {
        if (my !== drainGen) return
        const b = Math.max(0, get().backlog - DRAIN)
        set({ backlog: b })
        // the twelve on screen get their copy at random points while the queue drains
        const due = Math.floor(((STAR_FOLLOWERS - Math.min(b, STAR_FOLLOWERS)) / STAR_FOLLOWERS) * NAMES.length)
        while (delivered < due) {
          const f = order[delivered++]
          get().fly(STAR, f, 'write')
          setTimeout(() => set((x) => ({ boxes: { ...x.boxes, [f]: [id, ...x.boxes[f]].slice(0, 8) } })), 800)
        }
        if (b > 0) setTimeout(step, 100)
        else get().pushTerm('delivery queue', `all ${STAR_FOLLOWERS.toLocaleString('en-US')} copies of #${id} delivered`, 'ok')
      }
      setTimeout(step, 100)
    }
    const copies = writes - 1
    set((x) => ({ writes: x.writes + writes, lastPost: { author, copies }, copiesBy: { ...x.copiesBy, [author]: copies } }))
  },

  // make sure ana has posted under copy-on-post, for steps that talk about that post
  seedFanout: () => {
    if (get().mode !== 'push') get().setMode('push')
    if (!(get().copiesBy.ana > 0)) get().post('ana')
  },

  load: (user) => {
    const s = get()
    const byId = Object.fromEntries(s.posts.map((p) => [p.id, p]))
    let lookups, items
    if (s.mode === 'pull') {
      const followees = [...FOLLOWS[user], STAR]
      lookups = followees.length
      items = s.posts.filter((p) => followees.includes(p.author))
      followees.forEach((f, i) => get().fly(f, user, 'read', i * 60))
      // light each account as it is looked up, so the learner sees which ones a timeline costs
      set({ reading: followees })
      const my = ++readGen
      setTimeout(() => { if (my === readGen) set({ reading: [] }) }, 1100 + followees.length * 60)
    } else if (s.mode === 'push') {
      lookups = 1
      items = s.boxes[user].map((id) => byId[id]).filter(Boolean)
      get().fly(user, user, 'read')
    } else {
      lookups = 2
      const ids = [...new Set([...s.boxes[user], ...s.shelf])].sort((a, b) => b - a)
      items = ids.map((id) => byId[id]).filter(Boolean)
      get().fly(STAR, user, 'read')
    }
    items = items.sort((a, b) => b.id - a.id).slice(0, 6)
    const ms = Math.round(4 + lookups * 6 + Math.random() * 3)
    const hasStar = items.some((p) => p.author === STAR)
    set((x) => ({
      lookups: x.lookups + lookups,
      loads: x.loads + 1,
      pullLoads: x.pullLoads + (s.mode === 'pull' ? 1 : 0),
      pushLoads: x.pushLoads + (s.mode === 'push' ? 1 : 0),
      hybridLoads: x.hybridLoads + (s.mode === 'hybrid' ? 1 : 0),
      hybridLoadsWithStar: x.hybridLoadsWithStar + (s.mode === 'hybrid' && hasStar ? 1 : 0),
      kaiLoaded: x.kaiLoaded || (user === 'kai' && s.mode === 'pull'),
      lastLoad: { user, lookups, ms, items },
    }))
    const how = s.mode === 'pull' ? `${lookups} accounts looked up and merged` : s.mode === 'push' ? '1 read of the stored timeline' : '1 read of the stored timeline + 1 read of the celebrity shelf'
    get().pushTerm(`open ${user}'s home timeline`, `${how} · ${ms} ms`, lookups > 6 ? 'warn' : 'ok')
  },
}))

if (import.meta.env?.DEV) window.__timeline = useTimeline
