// Guided lesson player: one step at a time, act on the live system, answer, continue.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { markComplete } from './progress'
import { useHint } from './hint'
import './Lesson.css'
import Mark from '../home/Mark'
import Tour from './Tour'
import { tourSeen } from './tourSeen'

/* tiny rich-text: **bold**, *italic*, `code`, blank line = paragraph, newline = break,
   lines starting "- " = bullet list, lines starting "1. " = numbered list */
const BULLET = /^- /
const NUMBER = /^\d+\. /
export function Rich({ text }) {
  const inline = (s, key) =>
    s.split(/(\[[^\]]+\]\(https:\/\/[^)\s]+\)|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).map((p, i) => {
      // [text](https://…) — only https links, always opened in a new tab.
      const link = p.match(/^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/)
      if (link) return <a key={key + i} href={link[2]} target="_blank" rel="noopener noreferrer">{link[1]}</a>
      if (p.startsWith('**')) return <strong key={key + i}>{p.slice(2, -2)}</strong>
      if (p.startsWith('`')) return <code key={key + i}>{p.slice(1, -1)}</code>
      if (p.startsWith('*') && p.length > 2) return <em key={key + i}>{p.slice(1, -1)}</em>
      return <Fragment key={key + i}>{p}</Fragment>
    })
  const out = []
  text.split('\n\n').forEach((para, i) => {
    // Group consecutive list lines into one list; other lines stay a paragraph with <br>s.
    let run = null
    const flush = () => {
      if (!run) return
      const k = `${i}-${out.length}`
      if (run.type === 'p') out.push(<p key={k}>{run.lines.map((ln, j) => <Fragment key={j}>{j > 0 && <br />}{inline(ln, `${k}-${j}-`)}</Fragment>)}</p>)
      else {
        const List = run.type
        out.push(<List key={k}>{run.lines.map((ln, j) => <li key={j}>{inline(ln.replace(run.type === 'ul' ? BULLET : NUMBER, ''), `${k}-${j}-`)}</li>)}</List>)
      }
      run = null
    }
    for (const ln of para.split('\n')) {
      const type = BULLET.test(ln) ? 'ul' : NUMBER.test(ln) ? 'ol' : 'p'
      if (run?.type !== type) { flush(); run = { type, lines: [] } }
      run.lines.push(ln)
    }
    flush()
  })
  return out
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
  const [entered, setEntered] = useState(-1)   // the step whose enter() has run
  const [metStep, setMetStep] = useState(-1)   // the step whose goal has been met (stays met)
  const step = lesson.steps[idx]
  // The stage also learns when the current quiz has been answered correctly (show.revealed),
  // so a stage can hide evidence until then.
  const stageShow = useMemo(() => ({ ...(step.stage || {}), revealed: step.kind === 'choice' && verdict === 'right' }), [step, verdict])
  const sideRef = useRef(null)
  const primaryRef = useRef(null)
  const feedbackRef = useRef(null)
  const moveFocus = useRef(false)  // focus the new step's title once its card mounts
  // The new card mounts after the old one has animated out, so focus it from a ref callback.
  const titleRef = useCallback((node) => {
    if (node && moveFocus.current) { moveFocus.current = false; node.focus({ preventScroll: true }) }
  }, [])
  useEffect(() => {
    const label = step.kind === 'do' ? step.actions?.[0]?.label : null
    useHint.setState({ cmd: label ? label.replace(/^\$\s*/, '') : null })
  }, [step])
  const total = lesson.steps.length

  useEffect(() => {
    // Clear transient highlights left by the previous step (a sim opts in by defining settle();
    // a step that needs the previous picture, e.g. a quiz about it, sets keepStage).
    if (!step.keepStage) useStore.getState().settle?.()
    step.enter?.(useStore.getState())
    setUsed({}); setPick(null); setVerdict(null); setEntered(idx)
    if (sideRef.current) sideRef.current.scrollTop = 0
    if (step.kind === 'done') markComplete(lesson.id)
  }, [idx]) // eslint-disable-line

  // A goal ticks once the sim is idle and the goal holds; after that it stays ticked for this
  // step, even while a later animation runs. Only latched after this step's enter() has run.
  const goalNow = step.kind === 'do' ? (step.goal ? step.goal(db) : true) && !db.busy : true
  if (step.kind === 'do' && entered === idx && goalNow && metStep !== idx) setMetStep(idx)
  const goalMet = goalNow || metStep === idx
  const quizOpen = step.kind === 'choice' && verdict !== 'right'
  const canContinue =
    step.kind === 'info' || (step.kind === 'do' && goalMet) || (step.kind === 'choice' && verdict === 'right')

  const go = (i) => { moveFocus.current = true; setIdx(i) }
  const next = () => { if (canContinue && idx < total - 1) go(idx + 1) }

  const choose = (i) => { setPick(i); setVerdict(null) }
  const check = (i = pick) => {
    if (i == null) return
    setPick(i)
    setVerdict(step.options[i].ok ? 'right' : 'wrong')
  }

  // Keyboard contract: Enter is always the card's primary action (Check, Continue, Next), never
  // a re-run of whatever button was last clicked. Space still activates the focused button.
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      const t = e.target instanceof Element ? e.target : null
      if (t?.closest('input, textarea, select, [contenteditable="true"], .tour')) return
      const opt = t?.closest('.opt')
      // Arrow keys move between quiz options and select (radio group behaviour).
      if (opt && /^Arrow(Up|Down|Left|Right)$/.test(e.key)) {
        e.preventDefault()
        const n = step.options.length
        const j = (+opt.dataset.i + (e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1) + n) % n
        choose(j)
        opt.parentElement.querySelector(`[data-i="${j}"]`)?.focus()
        return
      }
      if (e.key !== 'Enter') return
      // The top bar and the done screen's secondary buttons keep their own Enter.
      if (t?.closest('.topbar, .done-sec')) return
      e.preventDefault()
      if (e.repeat) return
      if (step.kind === 'done') return onNext ? onNext() : onExit()
      if (quizOpen) {
        // Enter on a focused option picks it; Enter again (or on an already-picked option) checks.
        if (opt) return +opt.dataset.i === pick ? check() : choose(+opt.dataset.i)
        return check()
      }
      next()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  // A correct answer disables the options; keep keyboard focus on the card's primary button.
  useEffect(() => {
    if (verdict === 'right' && (!document.activeElement || document.activeElement === document.body || document.activeElement.closest?.('.opt'))) {
      primaryRef.current?.focus({ preventScroll: true })
    }
  }, [verdict])
  const revealFeedback = () => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    feedbackRef.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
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
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {`Step ${idx + 1} of ${total}: ${step.title}`}
      </div>

      <main className="lesson-main">
        <section className="lesson-stage">
          <Stage show={stageShow} />
        </section>

        <aside className="lesson-side" ref={sideRef}>
          <AnimatePresence mode="wait">
            <motion.div
              key={idx}
              className={`card card-${step.kind}`}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.2, 0.8, 0.2, 1] } }}
              exit={{ opacity: 0, y: -10, transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
            >
              {step.kind === 'done' ? (
                <div className="done">
                  <Burst />
                  <div className="done-badge mono">Lesson {lesson.num} · complete</div>
                  <h2 className="card-title" tabIndex={-1} ref={titleRef}>{step.title}</h2>
                  <div className="card-body"><Rich text={step.body} /></div>
                  <ul className="recap">
                    {step.recap.map((r, i) => (
                      <motion.li key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.12 }}>
                        <span className="tick">✓</span>{r}
                      </motion.li>
                    ))}
                  </ul>
                  <div className="card-foot done-foot">
                    {onNext
                      ? <button className="btn btn-primary" ref={primaryRef} onClick={onNext}>
                          <span>Next lesson →</span><span className="done-next-t">{nextTitle}</span>
                        </button>
                      : <button className="btn btn-primary" ref={primaryRef} onClick={onExit}>Back to course →</button>}
                    <div className="done-sec">
                      <button className="btn btn-ghost" onClick={() => { setMetStep(-1); go(0) }}>Replay from step 1</button>
                      <button className="btn btn-ghost" onClick={share}>{copied ? 'Link copied ✓' : 'Copy share link'}</button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="eyebrow mono">
                    <span className="eb-dot" /> {step.eyebrow}
                  </div>
                  <h2 className="card-title" tabIndex={-1} ref={titleRef}>{step.title}</h2>
                  <div className="card-body"><Rich text={step.body} /></div>

                  {step.kind === 'do' && (
                    <div className="actions">
                      {step.actions.map((a, i) => {
                        // hidden / disabled may be booleans or functions of the sim state.
                        const flag = (v) => (typeof v === 'function' ? v(db) : !!v)
                        if (flag(a.hidden)) return null
                        const off = db.busy || (a.once && used[i]) || flag(a.disabled)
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
                            <span className="cmd-k">{a.once && used[i] ? 'done' : ''}</span>
                          </motion.button>
                        )
                      })}
                    </div>
                  )}

                  {step.kind === 'do' && step.goalText && (
                    <div className={`goal ${goalMet ? 'is-met' : ''}`} aria-live="polite">
                      <span className="goal-box">{goalMet ? '✓' : ''}</span>
                      {(() => {
                        // goalText / doneText may be strings or functions of the sim state;
                        // doneText (the result) replaces goalText only once the goal is met.
                        const t = goalMet && step.doneText ? step.doneText : step.goalText
                        return typeof t === 'function' ? t(db) : t
                      })()}
                    </div>
                  )}

                  {step.kind === 'choice' && (
                    <div className="options" role="radiogroup" aria-label="Answers">
                      {step.options.map((o, i) => {
                        const state = verdict && pick === i ? (o.ok ? 'is-right' : 'is-wrong') : pick === i ? 'is-picked' : ''
                        return (
                          <button
                            key={i}
                            role="radio"
                            aria-checked={pick === i}
                            data-i={i}
                            tabIndex={(pick ?? 0) === i ? 0 : -1}
                            className={`opt ${state}`}
                            disabled={verdict === 'right'}
                            onClick={() => choose(i)}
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
                        ref={feedbackRef}
                        role="status"
                        className={`feedback ${verdict === 'right' ? 'fb-right' : 'fb-wrong'}`}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        onAnimationComplete={revealFeedback}
                      >
                        <div className="fb-in">
                          <div className="fb-h mono">{verdict === 'right' ? '✓ Correct' : '✕ Not quite'}</div>
                          <Rich text={verdict === 'right' ? step.explain : step.options[pick].why} />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="card-foot">
                    {/* One element for Check and Continue, so keyboard focus survives the swap. */}
                    <button className="btn btn-primary" ref={primaryRef}
                      disabled={quizOpen ? pick == null : !canContinue}
                      onClick={quizOpen ? () => check() : next}>
                      {quizOpen ? 'Check' : 'Continue'} <span className="kbd" aria-hidden>↵</span>
                    </button>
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
