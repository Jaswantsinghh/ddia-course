// Lesson 5.1 simulator: a parcel-tracking app in the middle of a rolling upgrade.
//   three app servers share one database; each runs v1 or v2 of the code
//   v2 adds a field, "note" (a delivery note), which v1 doesn't know about
// When a v1 server updates a record it decodes it into an object in memory, changes one field and
// writes the object back. Unless it keeps fields it doesn't recognise, the note is silently lost.
import { create } from 'zustand'

export const SERVERS = ['s1', 's2', 's3']
const SEED = {
  'PX-4471': { parcel: 'PX-4471', status: 'at depot', weightGrams: 2300 },
  'PX-5180': { parcel: 'PX-5180', status: 'at depot', weightGrams: 640 },
}
export const V1_FIELDS = ['parcel', 'status', 'weightGrams']
export const V2_FIELDS = [...V1_FIELDS, 'note']

const initial = () => ({
  versions: { s1: 1, s2: 1, s3: 1 },
  db: JSON.parse(JSON.stringify(SEED)),
  memories: [],          // newest first, at most 2: { id, server, ver, record, unknown, defaulted, keeping, changed, op }
  encoding: false,       // the newest object is being turned into bytes
  flow: null,            // { server, dir: 'read' | 'write', parcel }
  keepUnknown: false,
  upgrading: null,       // server id currently restarting
  wroteNote: false, oldRead: false, newReadOld: false,
  lost: 0, kept: 0, tries: 0,
  lastLost: null,        // parcel id whose note was lost last
  term: [],
  busy: false,
})

let gen = 0
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
// keep one decoded object per server (newest first, two at most) so two results can be compared
const remember = (list, m) => [{ id: Math.random(), ...m }, ...list.filter((x) => x.server !== m.server)].slice(0, 2)

export const useCompat = create((set, get) => ({
  ...initial(),
  reset: () => { gen++; set(initial()) },
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  // Rolling upgrade: restart the next v1 server on v2, one at a time.
  upgradeNext: async () => {
    const s = get()
    if (s.busy) return false
    const next = SERVERS.find((id) => s.versions[id] === 1)
    if (!next) { get().pushTerm('upgrade next server', 'nothing to do: every server already runs v2', 'hint'); return false }
    const my = ++gen
    set({ busy: true, upgrading: next })
    await wait(700)
    if (my !== gen) return
    // a restarted server has an empty memory: drop the object it held
    set((x) => ({ versions: { ...x.versions, [next]: 2 }, upgrading: null, busy: false, memories: x.memories.filter((m) => m.server !== next) }))
    const v = get().versions
    const n2 = SERVERS.filter((id) => v[id] === 2).length
    get().pushTerm(`upgrade ${next} to v2`, n2 < 3 ? `${n2} of 3 servers on v2 · the others still run v1` : `all 3 servers on v2 · upgrade finished${get().keepUnknown ? ' · keep the keep-unknown fix in the v1 build, in case you roll back' : ''}`)
    return true
  },

  // A v2 server saves a delivery note on a parcel.
  addNote: async (parcel = 'PX-4471', text = 'leave with neighbour at no. 12') => {
    const s = get()
    if (s.busy) return false
    const server = SERVERS.find((id) => s.versions[id] === 2)
    if (!server) { get().pushTerm('add a delivery note', 'not yet: upgrade a server to v2 first (v1 has no note field)', 'hint'); return false }
    if ('note' in s.db[parcel]) { get().pushTerm(`add a note to ${parcel}`, `${parcel} already has its note`, 'hint'); return false }
    const my = ++gen
    const rec = { ...s.db[parcel], note: text }
    // build the object in memory, encode it to bytes, then write the bytes
    set((x) => ({ busy: true, flow: { server, dir: 'write', parcel }, memories: remember(x.memories, { server, ver: 2, record: rec, unknown: [], op: `writes ${parcel}` }) }))
    await wait(550)
    if (my !== gen) return
    set({ encoding: true })
    await wait(650)
    if (my !== gen) return
    set((x) => ({ db: { ...x.db, [parcel]: rec }, flow: null, busy: false, encoding: false, wroteNote: true }))
    get().pushTerm(`${server} (v2): note on ${parcel}`, `wrote 4 fields, including note: "${text}"`)
    return true
  },

  // A server reads a record and shows it. v1 ignores fields it doesn't know (forward compatibility);
  // v2 fills in a default for a field that old records don't have (backward compatibility).
  read: async (ver, parcel) => {
    const s = get()
    if (s.busy) return false
    const server = SERVERS.find((id) => s.versions[id] === ver)
    if (!server) { get().pushTerm(`read ${parcel} on a v${ver} server`, `not yet: no server runs v${ver} right now`, 'hint'); return false }
    const my = ++gen
    const stored = s.db[parcel]
    const known = ver === 1 ? V1_FIELDS : V2_FIELDS
    const record = {}
    for (const f of known) record[f] = f in stored ? stored[f] : f === 'note' ? '' : undefined
    const unknown = Object.keys(stored).filter((f) => !known.includes(f))
    const defaulted = known.filter((f) => !(f in stored))
    set({ busy: true, flow: { server, dir: 'read', parcel } })
    await wait(550)
    if (my !== gen) return
    set((x) => ({ memories: remember(x.memories, { server, ver, record, unknown, defaulted, op: `read ${parcel}` }), flow: null, busy: false }))
    if (ver === 1) {
      set({ oldRead: get().oldRead || unknown.length > 0 })
      get().pushTerm(`${server} (v1): read ${parcel}`, unknown.length ? `ok · skipped ${unknown.length} field it doesn't know: ${unknown.join(', ')}` : 'ok · all fields known')
    } else {
      set({ newReadOld: get().newReadOld || defaulted.length > 0 })
      get().pushTerm(`${server} (v2): read ${parcel}`, defaulted.length ? `ok · ${parcel} has no note, so v2 uses the default: empty` : 'ok · all fields present')
    }
    return true
  },

  // A v1 server marks a parcel "out for delivery": decode → change status → encode → write back.
  updateStatus: async (parcel = 'PX-4471', status = 'out for delivery') => {
    const s = get()
    if (s.busy) return false
    const server = [...SERVERS].reverse().find((id) => s.versions[id] === 1)
    if (!server) { get().pushTerm(`mark ${parcel} ${status}`, 'not yet: no server still runs v1', 'hint'); return false }
    const stored = s.db[parcel]
    // the note is already gone: running the update again would teach nothing
    if (!('note' in stored) && s.lost) { get().pushTerm(`mark ${parcel} ${status} (v1)`, `not yet: ${parcel} has no note to protect · restore the note first`, 'hint'); return false }
    const my = ++gen
    const unknown = Object.keys(stored).filter((f) => !V1_FIELDS.includes(f))
    const record = Object.fromEntries(V1_FIELDS.map((f) => [f, stored[f]]))
    set({ busy: true, flow: { server, dir: 'read', parcel } })
    await wait(550)
    if (my !== gen) return
    const kept = s.keepUnknown ? Object.fromEntries(unknown.map((f) => [f, stored[f]])) : {}
    set((x) => ({ memories: remember(x.memories, { server, ver: 1, record: { ...record, status }, unknown, keeping: s.keepUnknown ? kept : null, changed: 'status', op: `updates ${parcel}` }) }))
    await wait(700)
    if (my !== gen) return
    set({ flow: { server, dir: 'write', parcel } })
    await wait(550)
    if (my !== gen) return
    const written = { ...record, status, ...kept }
    const lostNote = 'note' in stored && !('note' in written)
    set((x) => ({
      db: { ...x.db, [parcel]: written }, flow: null, busy: false, tries: x.tries + 1,
      lost: x.lost + (lostNote ? 1 : 0), kept: x.kept + (!lostNote && 'note' in stored ? 1 : 0),
      lastLost: lostNote ? parcel : x.lastLost,
    }))
    if (lostNote && s.lost) get().pushTerm(`${server} (v1): mark ${parcel} ${status}`, 'wrote 3 fields · the note is gone again: the v1 decoder still drops unknown fields · switch the fix on first', 'cost')
    else if (lostNote) get().pushTerm(`${server} (v1): mark ${parcel} ${status}`, 'wrote 3 fields · the note is gone, and nothing reported an error', 'cost')
    else get().pushTerm(`${server} (v1): mark ${parcel} ${status}`, 'note' in stored ? 'wrote 3 known fields + 1 kept unknown field · note survived' : 'wrote 3 fields')
    return true
  },

  setKeepUnknown: (on) => {
    if (get().busy) return false
    set({ keepUnknown: on })
    get().pushTerm(on ? 'v1 decoder: keep unknown fields' : 'v1 decoder: drop unknown fields', on ? 'fields v1 doesn\'t understand now ride along untouched' : 'unknown fields are thrown away on decode')
    return true
  },
  // the support team retypes the lost note, so the fix can be tried on the same record
  restoreNote: (parcel = 'PX-4471') => {
    const s = get()
    if (s.busy) return false
    if ('note' in s.db[parcel]) { get().pushTerm(`restore the note on ${parcel}`, `${parcel} still has its note: nothing to restore`, 'hint'); return false }
    set((x) => ({ db: { ...x.db, [parcel]: { ...x.db[parcel], note: 'leave with neighbour at no. 12', status: 'at depot' } } }))
    get().pushTerm(`restore the note on ${parcel}`, 'a support agent retyped it from the customer\'s email · status back to "at depot"')
    return true
  },

  // jump straight to a point in the lesson (used by enter() when a learner deep-links or skips)
  seed: (what) => {
    gen++
    const s = initial()
    s.versions = { s1: 2, s2: 1, s3: 1 }
    s.db['PX-4471'] = { ...s.db['PX-4471'], note: 'leave with neighbour at no. 12' }
    s.wroteNote = true
    if (what === 'lost') {
      s.db['PX-4471'] = { parcel: 'PX-4471', status: 'out for delivery', weightGrams: 2300 }
      s.lost = 1; s.tries = 1; s.lastLost = 'PX-4471'; s.oldRead = true; s.newReadOld = true
      s.memories = [{ id: 1, server: 's3', ver: 1, record: { parcel: 'PX-4471', status: 'out for delivery', weightGrams: 2300 }, unknown: ['note'], keeping: null, changed: 'status', op: 'updates PX-4471' }]
    }
    // the end state: the fix is on, the note survived a v1 write, and every server runs v2
    if (what === 'fixed') {
      s.versions = { s1: 2, s2: 2, s3: 2 }
      s.db['PX-4471'] = { parcel: 'PX-4471', status: 'out for delivery', weightGrams: 2300, note: 'leave with neighbour at no. 12' }
      s.lost = 1; s.kept = 1; s.tries = 2; s.keepUnknown = true; s.oldRead = true; s.newReadOld = true
    }
    set(s)
  },
}))

if (import.meta.env?.DEV && typeof window !== 'undefined') window.__compat = useCompat
