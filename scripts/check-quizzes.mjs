// Quiz hygiene check: loads every lesson through Vite (lessons import JSX stages) and inspects
// each `choice` step. Fails (exit 1) when:
//   - the correct option is the longest one (strictly, or tied for longest), or
//   - more than one option is marked ok (or none is).
// Also warns when every quiz in a lesson has its answer at the same letter.
// Usage: npm run check:quizzes
import { createServer } from 'vite'

// Lessons and sims touch a few browser globals at import time; give them inert stand-ins.
const noop = () => {}
const store = new Map()
globalThis.window ??= globalThis
globalThis.localStorage ??= { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
globalThis.matchMedia ??= () => ({ matches: false, addEventListener: noop, removeEventListener: noop })
globalThis.addEventListener ??= noop
globalThis.removeEventListener ??= noop
globalThis.requestAnimationFrame ??= () => 0
globalThis.cancelAnimationFrame ??= noop
globalThis.location ??= { search: '', origin: '', pathname: '/' }
globalThis.innerWidth ??= 1280
globalThis.innerHeight ??= 800

const server = await createServer({
  configFile: new URL('../vite.config.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
})

let errors = 0, warnings = 0
try {
  const { LESSONS, ORDER, ARCS } = await server.ssrLoadModule('/src/course.js')
  const num = {}
  for (const arc of ARCS ?? []) for (const ch of arc.chapters ?? []) for (const l of ch.lessons ?? []) num[l.id] = l.num

  for (const id of ORDER) {
    const lesson = LESSONS[id]
    const label = `${num[id] ?? lesson.num ?? '?'} ${id}`
    const letters = []
    lesson.steps.forEach((step, i) => {
      if (step.kind !== 'choice') return
      const opts = step.options ?? []
      const where = `${label} · step ${i} "${step.title}"`
      const ok = opts.map((o, j) => (o.ok ? j : -1)).filter((j) => j >= 0)
      if (ok.length !== 1) {
        console.log(`ERROR  ${where}: ${ok.length} correct options (expected exactly 1)`)
        errors++
        return
      }
      const c = ok[0]
      letters.push(String.fromCharCode(65 + c))
      const lens = opts.map((o) => o.t.length)
      const max = Math.max(...lens)
      const others = lens.filter((_, j) => j !== c)
      if (lens[c] === max) {
        const tie = others.includes(max) ? ' (tied)' : ''
        console.log(`ERROR  ${where}: correct option ${letters.at(-1)} is the longest${tie} — ${lens[c]} chars vs ${others.join(', ')}`)
        errors++
      }
    })
    if (letters.length >= 2 && new Set(letters).size === 1) {
      console.log(`WARN   ${label}: every quiz answer is ${letters[0]} (${letters.length} quizzes)`)
      warnings++
    }
  }
  const quizzes = ORDER.reduce((n, id) => n + LESSONS[id].steps.filter((s) => s.kind === 'choice').length, 0)
  console.log(`\n${ORDER.length} lessons, ${quizzes} quizzes: ${errors} error(s), ${warnings} warning(s)`)
} finally {
  await server.close()
}
process.exit(errors ? 1 : 0)
