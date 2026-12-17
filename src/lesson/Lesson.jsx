// Guided lesson player: one step at a time, act on the live system, answer, continue.
import { Fragment, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { markComplete } from './progress'
import { useHint } from './hint'
import './Lesson.css'
import Mark from '../home/Mark'
import Tour from './Tour'
import { tourSeen } from './tourSeen'

/* tiny rich-text: **bold**, *italic*, `code`, blank line = paragraph, newline = break */
export function Rich({ text }) {
  const inline = (s, key) =>
    s.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).map((p, i) => {
      if (p.startsWith('**')) return <strong key={key + i}>{p.slice(2, -2)}</strong>
      if (p.startsWith('`')) return <code key={key + i}>{p.slice(1, -1)}</code>
      if (p.startsWith('*') && p.length > 2) return <em key={key + i}>{p.slice(1, -1)}</em>
      return <Fragment key={key + i}>{p}</Fragment>
    })
  return text.split('\n\n').map((para, i) => (
    <p key={i}>{para.split('\n').map((ln, j) => <Fragment key={j}>{j > 0 && <br />}{inline(ln, `${i}-${j}-`)}</Fragment>)}</p>
  ))
}

function Burst() {
  const bits = useMemo(() => Array.from({ length: 46 }, (_, i) => ({
    a: (i / 46) * Math.PI * 2 + Math.random() * 0.3,
    d: 120 + Math.random() * 260,
    c: ['#5ee6ff', '#ffb547', '#a78bfa', '#6dffb3'][i % 4],
    s: 4 + Math.random() * 6,
  })), [])
  return (
    <div className="burst" aria-hidden>
      {bits.map((b, i) => (
        <motion.span key={i} style={{ background: b.c, width: b.s, height: b.s, boxShadow: `0 0 12px ${b.c}` }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{ x: Math.cos(b.a) * b.d, y: Math.sin(b.a) * b.d, opacity: 0, scale: 0.3 }}
          transition={{ duration: 1.4 + Math.random() * 0.6, ease: [0.1, 0.8, 0.2, 1] }} />
      ))}
    </div>
  )
}

export default function Lesson({ lesson, onExit, onNext, nextTitle }) {
  const [copied, setCopied] = useState(false)
  const [tour, setTour] = useState(false)
  // First visit: show the tour once the first card has settled.
  useEffect(() => { if (tourSeen()) return; const t = setTimeout(() => setTour(true), 700); return () => clearTimeout(t) }, [])
  const share = () => {
    const url = `${location.origin}${location.pathname}?lesson=${lesson.id}`
    const text = `I just took apart "${lesson.title}" on Exploded View, a live simulation you poke instead of read:`
    navigator.clipboard?.writeText(`${text} ${url}`).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800) })
  }
  const useStore = lesson.store
  const Stage = lesson.Stage
  const db = useStore()
  const [idx, setIdx] = useState(() => (import.meta.env.DEV ? +new URLSearchParams(location.search).get('step') || 0 : 0))
  const [used, setUsed] = useState({})      // once-only actions used in this step
  const [pick, setPick] = useState(null)    // choice: selected option
  const [verdict, setVerdict] = useState(null) // null | 'right' | 'wrong'
  const step = lesson.steps[idx]
  useEffect(() => {
    const label = step.kind === 'do' ? step.actions?.[0]?.label : null
    useHint.setState({ cmd: label ? label.replace(/^\$\s*/, '') : null })
  }, [step])
  const total = lesson.steps.length

  useEffect(() => {
    step.enter?.(useStore.getState())
    setUsed({}); setPick(null); setVerdict(null)
    if (step.kind === 'done') markComplete(lesson.id)
  }, [idx]) // eslint-disable-line

  const goalMet = step.kind === 'do' ? (step.goal ? step.goal(db) : true) && !db.busy : true
  const canContinue =
    step.kind === 'info' || (step.kind === 'do' && goalMet) || (step.kind === 'choice' && verdict === 'right')

  const next = () => { if (canContinue && idx < total - 1) setIdx(idx + 1) }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Enter' || e.target.tagName === 'BUTTON') return
      if (step.kind === 'choice' && pick != null && verdict !== 'right') return check()
      next()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const check = () => {
    if (pick == null) return
    setVerdict(step.options[pick].ok ? 'right' : 'wrong')
  }

  const runAction = (a, i) => {
    if (db.busy || (a.once && used[i])) return
    const result = a.run(useStore.getState())
    // An action whose sim refused it (returns false, or a promise of false) stays available,
    // so a learner can't get stuck.
    if (!a.once) return
    const mark = (r) => { if (r !== false) setUsed((u) => ({ ...u, [i]: true })) }
    if (result && typeof result.then === 'function') result.then(mark, () => {})
    else mark(result)
  }

  return (
    <div className="lesson">
      <header className="topbar">
        <button className="back" onClick={onExit} aria-label="Back to course">
          <span>←</span> <Mark size={18} /> <span className="back-t">Course</span>
        </button>
        <div className="tb-title">
          <span className="tb-num mono">{lesson.num}</span>
          <span className="tb-name">{lesson.title}</span>
        </div>
        <div className="segs" aria-label={`Step ${idx + 1} of ${total}`}>
          {lesson.steps.map((_, i) => (
            <span key={i} className={i < idx ? 'is-done' : i === idx ? 'is-now' : ''} />
          ))}
        </div>
        <span className="tb-count mono">{String(idx + 1).padStart(2, '0')}/{String(total).padStart(2, '0')}</span>
        <button className="tb-help" onClick={() => setTour(true)} aria-label="Show how this screen works" title="How this screen works">?</button>
      </header>
      <Tour open={tour} onClose={() => setTour(false)} />

      <main className="lesson-main">
        <section className="lesson-stage">
          <Stage show={step.stage || {}} />
        </section>

        <aside className="lesson-side">
          <AnimatePresence mode="wait">
            <motion.div
              key={idx}
              className={`card card-${step.kind}`}
              initial={{ opacity: 0, y: 18, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -12, filter: 'blur(4px)' }}
              transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
            >
              {step.kind === 'done' ? (
                <div className="done">
                  <Burst />
                  <div className="done-badge mono">LESSON {lesson.num} · COMPLETE</div>
                  <h2 className="card-title">{step.title}</h2>
                  <div className="card-body"><Rich text={step.body} /></div>
                  <ul className="recap">
                    {step.recap.map((r, i) => (
                      <motion.li key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.12 }}>
                        <span className="tick">✓</span>{r}
                      </motion.li>
                    ))}
                  </ul>
                  <div className="card-foot">
                    <button className="btn btn-ghost" onClick={() => { setIdx(0) }}>Replay</button>
                    <button className="btn btn-ghost" onClick={share}>{copied ? 'Link copied ✓' : 'Copy share link'}</button>
                    {onNext
                      ? <button className="btn btn-primary" onClick={onNext}>Next: {nextTitle} →</button>
                      : <button className="btn btn-primary" onClick={onExit}>Back to course →</button>}
                  </div>
                </div>
              ) : (
                <>
                  <div className="eyebrow mono">
                    <span className="eb-dot" /> {step.eyebrow}
                  </div>
                  <h2 className="card-title">{step.title}</h2>
                  <div className="card-body"><Rich text={step.body} /></div>

                  {step.kind === 'do' && (
                    <div className="actions">
                      {step.actions.map((a, i) => {
                        const off = db.busy || (a.once && used[i])
                        return (
                          <motion.button
                            key={i}
                            className={`cmd ${a.accent ? 'cmd-' + a.accent : ''} ${a.once && used[i] ? 'is-used' : ''}`}
                            onClick={() => runAction(a, i)}
                            disabled={off}
                            whileTap={{ scale: 0.97 }}
                          >
                            <span className="cmd-p">$</span>
                            <span className="cmd-t">{a.label}</span>
                            <span className="cmd-k">{a.once && used[i] ? 'done' : '↵'}</span>
                          </motion.button>
                        )
                      })}
                    </div>
                  )}

                  {step.kind === 'do' && step.goalText && (
                    <div className={`goal ${goalMet ? 'is-met' : ''}`}>
                      <span className="goal-box">{goalMet ? '✓' : ''}</span>
                      {step.goalText}
                    </div>
                  )}

                  {step.kind === 'choice' && (
                    <div className="options" role="radiogroup">
                      {step.options.map((o, i) => {
                        const state = verdict && pick === i ? (o.ok ? 'is-right' : 'is-wrong') : pick === i ? 'is-picked' : ''
                        return (
                          <button
                            key={i}
                            role="radio"
                            aria-checked={pick === i}
                            className={`opt ${state}`}
                            disabled={verdict === 'right'}
                            onClick={() => { setPick(i); setVerdict(null) }}
                          >
                            <span className="opt-l mono">{String.fromCharCode(65 + i)}</span>
                            <span>{o.t}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  <AnimatePresence>
                    {step.kind === 'choice' && verdict && (
                      <motion.div
                        key={verdict + pick}
                        className={`feedback ${verdict === 'right' ? 'fb-right' : 'fb-wrong'}`}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                      >
                        <div className="fb-in">
                          <div className="fb-h mono">{verdict === 'right' ? '✓ CORRECT' : '✕ NOT QUITE'}</div>
                          <Rich text={verdict === 'right' ? step.explain : step.options[pick].why} />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="card-foot">
                    {step.kind === 'choice' && verdict !== 'right' ? (
                      <button className="btn btn-primary" disabled={pick == null} onClick={check}>Check</button>
                    ) : (
                      <button className="btn btn-primary" disabled={!canContinue} onClick={next}>
                        Continue <span className="kbd">↵</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </aside>
      </main>
    </div>
  )
}
