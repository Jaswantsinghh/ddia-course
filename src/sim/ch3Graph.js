// Lesson 3.2 simulator: a small property graph of places and people.
//   vertices: continents, countries, a region, cities, people
//   edges:    "within" (place -> bigger place) and "lives in" (person -> city)
// Three ways to ask "who lives somewhere inside X?":
//   walk    - follow edges hop by hop (fixed number of hops, or any number)
//   sql     - a recursive query that grows a working table round by round
//   rules   - Datalog-style rules that derive new "inside" facts until nothing new appears
import { create } from 'zustand'

export const V = {
  Europe: { kind: 'continent' }, Asia: { kind: 'continent' },
  Portugal: { kind: 'country' }, Spain: { kind: 'country' }, Japan: { kind: 'country' }, Vietnam: { kind: 'country' },
  Algarve: { kind: 'region' },
  Porto: { kind: 'city' }, Faro: { kind: 'city' }, Seville: { kind: 'city' }, Osaka: { kind: 'city' }, Hanoi: { kind: 'city' },
  rin: { kind: 'person' }, ola: { kind: 'person' }, teo: { kind: 'person' }, mai: { kind: 'person' }, ken: { kind: 'person' },
}
export const WITHIN = [
  ['Portugal', 'Europe'], ['Spain', 'Europe'], ['Japan', 'Asia'], ['Vietnam', 'Asia'],
  ['Algarve', 'Portugal'], ['Porto', 'Portugal'], ['Faro', 'Algarve'], ['Seville', 'Spain'],
  ['Osaka', 'Japan'], ['Hanoi', 'Vietnam'],
]
export const LIVES = [['rin', 'Porto'], ['ola', 'Porto'], ['teo', 'Faro'], ['mai', 'Hanoi'], ['ken', 'Osaka']]
// one edge a tree can't hold: teo also points at a second place, through a different kind of edge.
// No query below follows it, so every count in the lesson stays the same.
export const BORN = [['teo', 'Osaka']]

const inner = (place) => WITHIN.filter(([, p]) => p === place).map(([c]) => c)
const residents = (place) => LIVES.filter(([, c]) => c === place).map(([p]) => p)

const initial = () => ({
  mode: 'walk',     // walk | sql | rules
  visited: {},      // vertex -> round it was reached
  edgesLit: {},     // 'a>b' -> true
  found: [],        // people found
  missed: [],       // people a fixed-hop walk couldn't reach
  hops: null,
  query: null,      // { label, text }
  rounds: [],       // sql: [{ n, rows: [place] }] · rules: [{ n, facts: [[a,b]] }]
  derived: [],      // rules: all derived inside(a, b) facts
  fixpoint: false,
  fixedRun: false, anyRun: false, sqlRun: false, askedEurope: false,
  hot: null,        // [a, b] or [a]: a triple being hovered, lit on the graph
  term: [],
  busy: false,
})

let gen = 0
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export const useGraph = create((set, get) => ({
  ...initial(),
  reset: () => { gen++; set(initial()) },
  settle: () => set({ hot: null }),
  // the rules step opens with its two rules on screen, before anything is applied
  showRules: () => { gen++; set({ ...initial(), term: get().term, mode: 'rules', query: { label: 'Rules', text: RULES_TEXT } }) },
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  // Walk from a place down "within" edges, then across "lives in" edges.
  // maxHops = 1 means: one "within" hop, then residents (the fixed two-hop pattern).
  walk: async (place = 'Portugal', maxHops = Infinity) => {
    if (get().busy) return
    const my = ++gen
    const fixed = maxHops !== Infinity
    set({
      busy: true, mode: 'walk', visited: { [place]: 0 }, edgesLit: {}, found: [], missed: fixed ? [] : get().missed, hops: 0, rounds: [],
      query: fixed
        ? { label: 'Exactly two hops', text: `(person)\n  -[lives in]-> (city)\n  -[within]-> (${place})` }
        : { label: 'Any number of hops', text: `(person)\n  -[lives in]-> (place)\n  -[within]->* (${place})` },
    })
    get().pushTerm(`who lives in ${place}? (${fixed ? 'exactly two hops' : 'any number of hops'})`, 'walking the graph…')
    let frontier = [place]
    const reached = [place]
    let round = 0
    while (frontier.length && round < maxHops) {
      const next = []
      const lit = {}
      for (const f of frontier) for (const c of inner(f)) { next.push(c); lit[`${c}>${f}`] = true }
      if (!next.length) break
      await wait(650)
      if (my !== gen) return
      round++
      set((s) => ({
        visited: { ...s.visited, ...Object.fromEntries(next.map((n) => [n, round])) },
        edgesLit: { ...s.edgesLit, ...lit }, hops: round,
      }))
      reached.push(...next)
      frontier = next
    }
    await wait(650)
    if (my !== gen) return
    const people = reached.flatMap((p) => residents(p))
    const lit = Object.fromEntries(reached.flatMap((p) => residents(p).map((r) => [`${r}>${p}`, true])))
    const all = allInside(place)
    const missed = fixed ? LIVES.filter(([p, c]) => all.includes(c) && !people.includes(p)).map(([p]) => p) : []
    set((s) => ({
      busy: false, found: people, missed, hops: s.hops + 1,
      edgesLit: { ...s.edgesLit, ...lit },
      visited: { ...s.visited, ...Object.fromEntries(people.map((p) => [p, s.hops + 1])) },
      fixedRun: s.fixedRun || fixed, anyRun: s.anyRun || !fixed,
    }))
    // say how many were found, never why someone was missed: that's the next step's question
    get().pushTerm(`→ ${people.join(', ') || 'nobody'}`, `${people.length} found · walked ${get().hops} hops`)
  },

  // The same question as a recursive query: grow a working set of places round by round.
  sql: async (place = 'Portugal') => {
    if (get().busy) return
    const my = ++gen
    set({
      busy: true, mode: 'sql', visited: { [place]: 0 }, edgesLit: {}, found: [], missed: [], hops: 0,
      rounds: [{ n: 0, rows: [place] }],
      query: { label: 'Recursive SQL', text: sqlText(place) },
    })
    get().pushTerm('run the recursive query', 'round 0 starts from ' + place)
    let frontier = [place]
    let n = 0
    for (;;) {
      await wait(800)
      if (my !== gen) return
      n++
      const next = frontier.flatMap(inner)
      set((s) => ({
        rounds: [...s.rounds, { n, rows: next }],
        visited: { ...s.visited, ...Object.fromEntries(next.map((x) => [x, n])) },
        edgesLit: { ...s.edgesLit, ...Object.fromEntries(frontier.flatMap((f) => inner(f).map((c) => [`${c}>${f}`, true]))) },
        hops: n,
      }))
      if (!next.length) break
      frontier = next
    }
    const places = allInside(place).concat(place)
    const people = places.flatMap(residents)
    await wait(600)
    if (my !== gen) return
    set((s) => ({
      busy: false, sqlRun: true, found: people,
      visited: { ...s.visited, ...Object.fromEntries(people.map((p) => [p, n])) },
      edgesLit: { ...s.edgesLit, ...Object.fromEntries(LIVES.filter(([, c]) => places.includes(c)).map(([p, c]) => [`${p}>${c}`, true])) },
    }))
    get().pushTerm(`→ ${people.join(', ')}`, `round ${n} found nothing new, so the query stopped`)
  },

  // Datalog-style: apply both rules once per press; new facts appear each round until none do.
  applyRules: () => {
    const s = get()
    if (s.busy || s.fixpoint) return
    const have = new Set(s.derived.map(([a, b]) => `${a}>${b}`))
    const n = s.rounds.length + 1
    let fresh
    if (n === 1) fresh = WITHIN.map(([a, b]) => [a, b])                    // rule 1: within(a, b) ⇒ inside(a, b)
    else fresh = []
    if (n > 1) {                                                           // rule 2: within(a, b), inside(b, c) ⇒ inside(a, c)
      for (const [a, b] of WITHIN) for (const [b2, c] of s.derived) if (b === b2 && !have.has(`${a}>${c}`) && !fresh.some(([x, y]) => x === a && y === c)) fresh.push([a, c])
    }
    const done = fresh.length === 0
    set({
      mode: 'rules', query: { label: 'Rules', text: RULES_TEXT },
      rounds: [...s.rounds, { n, facts: fresh }],
      derived: [...s.derived, ...fresh], fixpoint: done,
      visited: {}, edgesLit: Object.fromEntries(fresh.map(([a, b]) => [`${a}>${b}`, true])), found: [], missed: [], hops: null,
    })
    get().pushTerm(`apply the rules (round ${n})`, done ? 'nothing new: every fact that can be derived has been' : `${fresh.length} new inside(…) facts`, done ? 'ok' : 'ok')
  },

  // With every inside(…) fact derived, the question becomes a plain lookup.
  askInside: (place = 'Europe') => {
    const s = get()
    if (s.busy || !s.fixpoint) return
    const places = [place, ...s.derived.filter(([, b]) => b === place).map(([a]) => a)]
    const people = LIVES.filter(([, c]) => places.includes(c)).map(([p]) => p)
    set({
      askedEurope: true, found: people, missed: [],
      visited: Object.fromEntries([...places, ...people].map((x) => [x, 1])),
      edgesLit: Object.fromEntries(LIVES.filter(([p]) => people.includes(p)).map(([p, c]) => [`${p}>${c}`, true])),
      query: { label: 'Rules', text: RULES_TEXT + `\n\n?- lives_in(p, c),\n   inside(c, ${place}).` },
    })
    get().pushTerm(`who lives inside ${place}?`, `→ ${people.join(', ')} · read straight from the derived facts`)
  },

  seed: (what) => {
    gen++
    const s = initial()
    if (what === 'fixpoint') {
      s.mode = 'rules'; s.query = { label: 'Rules', text: RULES_TEXT }
      const all = []
      let r = WITHIN.map((x) => x)
      let n = 1
      while (r.length) {
        s.rounds.push({ n, facts: r })
        all.push(...r)
        const have = new Set(all.map(([a, b]) => `${a}>${b}`))
        const next = []
        for (const [a, b] of WITHIN) for (const [b2, c] of all) if (b === b2 && !have.has(`${a}>${c}`) && !next.some(([x, y]) => x === a && y === c)) next.push([a, c])
        r = next; n++
      }
      s.rounds.push({ n, facts: [] })
      s.derived = all; s.fixpoint = true
    }
    set(s)
  },
}))

export const RULES_TEXT = `inside(a, b) :-
    within(a, b).
inside(a, c) :-
    within(a, b),
    inside(b, c).`

function sqlText(place) {
  return `WITH RECURSIVE found(name) AS (
    SELECT '${place}'
  UNION
    SELECT w.place FROM within w
    JOIN found f ON w.parent = f.name
)
SELECT person FROM lives_in
WHERE city IN (SELECT name FROM found);`
}

export function allInside(place) {
  const out = []
  let f = [place]
  while (f.length) { f = f.flatMap(inner); out.push(...f) }
  return out
}

if (import.meta.env?.DEV && typeof window !== 'undefined') window.__graph = useGraph
