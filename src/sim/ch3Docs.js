// Lesson 3.1 simulator: one small recipe app stored two ways at once.
//   tables    - normalized: cooks, recipes, ingredients, and a recipe_ingredients join table
//   documents - one self-contained document per recipe, with the cook and ingredient names copied in
// Every action runs against both shapes so the learner can compare the work each one does.
import { create } from 'zustand'

export const COOKS = { mira: 'Mira', tomas: 'Tomás', jo: 'Jo' }
export const COOK_NO = { mira: 1, tomas: 2, jo: 3 }
export const ING_IDS = ['tomato', 'onion', 'garlic', 'egg', 'basil', 'pasta', 'potato', 'chilli']
export const RECIPES = [
  { id: 'r1', title: 'Shakshuka', cook: 'mira', ing: ['tomato', 'onion', 'garlic', 'egg'] },
  { id: 'r2', title: 'Pesto pasta', cook: 'tomas', ing: ['basil', 'garlic', 'pasta'] },
  { id: 'r3', title: 'Tortilla', cook: 'mira', ing: ['egg', 'onion', 'potato'] },
  { id: 'r4', title: 'Bruschetta', cook: 'jo', ing: ['tomato', 'garlic', 'basil'] },
  { id: 'r5', title: 'Aglio e olio', cook: 'tomas', ing: ['pasta', 'garlic', 'chilli'] },
  { id: 'r6', title: 'Patatas bravas', cook: 'jo', ing: ['potato', 'tomato', 'chilli', 'garlic'] },
  { id: 'r7', title: 'Omelette', cook: 'mira', ing: ['egg', 'onion'] },
  { id: 'r8', title: 'Potato salad', cook: 'jo', ing: ['potato', 'egg', 'onion'] },
]
export const SCALE = 200_000 // "imagine the real site" figure used in meter sublines

const initial = () => ({
  ingName: Object.fromEntries(ING_IDS.map((i) => [i, i])),        // the ingredients table
  docs: Object.fromEntries(RECIPES.map((r) => [r.id, {            // the documents (names copied in)
    cook: COOKS[r.cook], ing: r.ing.map((i) => i),
  }])),
  hl: {},          // 'tables:key' | 'docs:id' -> 'read' | 'write'
  ord: {},         // 'tables:key' -> read order (1, 2, …) while a recipe page is assembled
  index: null,     // { ing, recipes: [no], lit } shown while the ingredient search uses its index
  last: null,      // { what, tables: { n, kind, note }, docs: { n, kind, note } }
  result: null,    // { title, items: [string] }
  loaded: false, renamed: false, queried: false,
  term: [],
  busy: false,
})

let gen = 0
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export const useDocs = create((set, get) => ({
  ...initial(),
  reset: () => { gen++; set(initial()) },
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),
  mark: (keys, kind) => set((s) => ({ hl: { ...s.hl, ...Object.fromEntries(keys.map((k) => [k, kind])) } })),
  // number each table row in the order it is read, so the join order is visible
  markOrdered: (keys) => set((s) => {
    let n = Object.keys(s.ord).length
    return { hl: { ...s.hl, ...Object.fromEntries(keys.map((k) => [k, 'read'])) }, ord: { ...s.ord, ...Object.fromEntries(keys.map((k) => [k, ++n])) } }
  }),
  // drop highlights when the step changes, so a new step starts from a quiet picture
  settle: () => { if (!get().busy) set({ hl: {}, ord: {} }) },

  // Open one recipe page: everything needed to show it.
  load: async (id = 'r1') => {
    if (get().busy) return
    const my = ++gen
    const r = RECIPES.find((x) => x.id === id)
    set({ busy: true, hl: {}, ord: {}, result: null })
    get().pushTerm(`open recipe "${r.title}"`, 'tables: follow the ids · documents: read one document')
    // documents: one read, done
    get().mark([`docs:${id}`], 'read')
    // tables: recipe row, then its cook, then each join row and each ingredient row
    const steps = [[`recipes:${id}`], [`cooks:${r.cook}`], ...r.ing.map((i) => [`ri:${id}:${i}`, `ing:${i}`])]
    for (const keys of steps) {
      await wait(260)
      if (my !== gen) return
      get().markOrdered(keys.map((k) => `tables:${k}`))
    }
    const n = 2 + r.ing.length * 2
    set({
      busy: false, loaded: true,
      last: {
        what: `open "${r.title}"`,
        tables: { n, kind: 'read', note: `rows from 4 tables` },
        docs: { n: 1, kind: 'read', note: 'everything in one place' },
      },
    })
  },

  // The editor wants every "garlic" to read "fresh garlic".
  rename: async (from = 'garlic', to = 'fresh garlic') => {
    const s0 = get()
    if (s0.busy || s0.renamed) return
    const my = ++gen
    set({ busy: true, hl: {}, ord: {}, result: null })
    get().pushTerm(`rename "${from}" to "${to}"`, 'tables: one row · documents: every recipe that copied the name')
    get().mark([`tables:ing:${from}`], 'write')
    set((s) => ({ ingName: { ...s.ingName, [from]: to } }))
    const hits = RECIPES.filter((r) => r.ing.includes(from))
    for (const r of hits) {
      await wait(320)
      if (my !== gen) return
      get().mark([`docs:${r.id}`], 'write')
      set((s) => ({ docs: { ...s.docs, [r.id]: { ...s.docs[r.id], ing: s.docs[r.id].ing.map((i) => (i === from ? to : i)) } } }))
    }
    set({
      busy: false, renamed: true,
      last: {
        what: `rename "${from}"`,
        tables: { n: 1, kind: 'write', note: 'one row in ingredients' },
        docs: { n: hits.length, kind: 'write', note: `every recipe that copied it` },
      },
    })
  },

  // Which recipes use an ingredient? The question runs "the other way" through the data.
  query: async (ing = 'tomato') => {
    if (get().busy) return
    const my = ++gen
    const hits = RECIPES.filter((r) => r.ing.includes(ing))
    set({ busy: true, hl: {}, ord: {}, result: null, index: { ing, recipes: hits.map((r) => RECIPES.indexOf(r) + 1), lit: true } })
    get().pushTerm(`find recipes that use ${ing}`, 'tables: look it up in the index · documents: open each one')
    // tables: the index on ingredient goes straight to the matching link rows, then their recipes
    setTimeout(() => {
      if (my !== gen) return
      for (const r of hits) get().mark([`tables:ri:${r.id}:${ing}`, `tables:recipes:${r.id}`], 'read')
    }, 350)
    // documents: no way to know which documents mention it without opening them all
    for (const r of RECIPES) {
      await wait(200)
      if (my !== gen) return
      get().mark([`docs:${r.id}`], r.ing.includes(ing) ? 'read' : 'miss')
    }
    const name = get().ingName[ing]
    set({
      busy: false, queried: true,
      result: { title: `Recipes with ${name}`, items: hits.map((r) => r.title) },
      last: {
        what: `find ${ing}`,
        tables: { n: 1 + hits.length * 2, kind: 'read', note: '1 index entry + the matching rows' },
        docs: { n: RECIPES.length, kind: 'read', note: `${RECIPES.length - hits.length} for nothing · ${SCALE.toLocaleString('en-US')} at full size` },
      },
    })
  },

  // dev / step setup: arrive at a step with the earlier work already done
  seed: (what) => {
    gen++
    const s = initial()
    if (what === 'renamed' || what === 'queried') {
      s.ingName.garlic = 'fresh garlic'
      for (const r of RECIPES) s.docs[r.id].ing = s.docs[r.id].ing.map((i) => (i === 'garlic' ? 'fresh garlic' : i))
      s.renamed = true; s.loaded = true
      s.last = {
        what: 'rename "garlic"',
        tables: { n: 1, kind: 'write', note: 'one row in ingredients' },
        docs: { n: 5, kind: 'write', note: 'every recipe that copied it' },
      }
    }
    set(s)
  },
}))

if (import.meta.env?.DEV && typeof window !== 'undefined') window.__docs = useDocs
