// First-visit tour of the lesson screen: a spotlight walks over the parts a learner uses.
// It only ever points at parts that are on screen. On a first visit it waits for the first step
// that has $ commands (an info step has none to explain), then runs once. The "?" button in the
// top bar replays it at any time, skipping or rewording stops whose parts the current step lacks.
// Only Skip, Escape or the last stop's "Got it" mark it as seen; a stray click never does.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

import { markSeen, tourSeen } from './tourSeen'

const has = (sel) => !!document.querySelector(sel)

const STOPS = [
  {
    sel: '.lesson-stage',
    title: () => 'A small, live system',
    body: () => 'Everything on this side is a real simulation of the idea in the lesson. It reacts to what you do, so watch it more than you read.',
  },
  {
    sel: '.lesson-stage .term',
    title: () => 'The shell',
    body: () => 'Each command you run shows up here, with the system’s answer underneath.',
  },
  {
    sel: '.lesson-stage .meters',
    title: () => 'The meters',
    body: () => 'The numbers this lesson is about. Watch them change as you work.',
  },
  {
    sel: '.lesson-side .card',
    title: () => 'Your guide',
    body: () => {
      const parts = ['Read the step here.']
      if (has('.lesson-side .actions .cmd')) parts.push('Buttons that start with $ run a command on the system. Try them in any order.')
      if (has('.lesson-side .options')) parts.push('Pick an answer, then check it.')
      return parts.join(' ')
    },
  },
  {
    sel: '.lesson-side .card-foot .btn-primary',
    title: () => (has('.lesson-side .options') ? 'Check, then continue' : 'Continue'),
    body: () => {
      if (has('.lesson-side .goal')) return 'The box above ticks once you’ve done what the step asks, and that unlocks Continue. Enter works too.'
      if (has('.lesson-side .options')) return 'Check your answer here. Once it’s right, this button moves you on. Enter works too.'
      return 'This moves you to the next step. Enter works too.'
    },
  },
]

// A first visit waits until the current step has commands, so every stop has something real to show.
const READY = '.lesson-side .actions .cmd'
const PAD = 8

export default function Tour({ open, onClose }) {
  const [i, setI] = useState(0)
  const [box, setBox] = useState(null)
  // A replay starts at once; a first visit starts when the first step with commands has settled.
  const [ready, setReady] = useState(false)
  // The stops whose parts exist when the tour starts, so "2 of 4" counts only real stops.
  const [stops, setStops] = useState(STOPS)
  const back = useRef(false)   // moving backwards: skip missing stops backwards too
  const start = useCallback(() => { setStops(STOPS.filter((s) => has(s.sel))); setI(0); setReady(true) }, [])

  const close = useCallback((seen) => {
    if (seen) markSeen()
    setI(0); setBox(null); setReady(false); onClose()
    document.querySelector('.tb-help')?.focus({ preventScroll: true })
  }, [onClose])
  const finish = useCallback(() => close(true), [close])
  const go = useCallback((n) => { back.current = n < i; setI(Math.max(0, n)) }, [i])

  // Decide when to start. Polls cheaply until a step with commands has been on screen for two checks.
  useEffect(() => {
    if (!open || ready) return
    if (tourSeen()) { const t = setTimeout(start, 0); return () => clearTimeout(t) }
    let streak = 0
    const id = setInterval(() => {
      streak = has(READY) ? streak + 1 : 0
      if (streak >= 2) start()
    }, 350)
    // Pressing "?" while the tour is waiting starts it right away.
    const onHelp = (e) => { if (e.target instanceof Element && e.target.closest('.tb-help')) start() }
    document.addEventListener('click', onHelp, true)
    return () => { clearInterval(id); document.removeEventListener('click', onHelp, true) }
  }, [open, ready, start])

  const active = open && ready

  // Measure the current target, scrolling it into view on a narrow screen; skip any stop whose
  // part isn't on screen. Titles and bodies are written for what the current step shows.
  const measure = useCallback(() => {
    const s = stops[i]
    const el = document.querySelector(s.sel)
    let r = el && el.getBoundingClientRect()
    if (!r || r.width < 4 || r.height < 4) { setBox(null); return false }
    if (r.top < 0 || r.bottom > innerHeight) {
      el.scrollIntoView({ block: r.height > innerHeight * 0.7 ? 'start' : 'center', behavior: 'instant' })
      r = el.getBoundingClientRect()
    }
    const top = Math.max(r.top, 4), bottom = Math.min(r.bottom, innerHeight - 4)
    setBox({ x: r.left - PAD, y: top - PAD, w: r.width + PAD * 2, h: bottom - top + PAD * 2, title: s.title(), body: s.body() })
    return true
  }, [i, stops])

  useLayoutEffect(() => {
    if (!active) return
    if (!measure()) {
      if (back.current && i > 0) setI(i - 1)
      else if (i < stops.length - 1) setI(i + 1)
      else finish()
    }
  }, [active, i, measure, finish, stops.length])

  useEffect(() => {
    if (!active) return
    const onResize = () => measure()
    // Capture phase, so the lesson's own Enter-to-continue doesn't fire under the tour.
    const onKey = (e) => {
      if (e.key === 'Tab') {
        // Keep keyboard focus inside the note while the tour is open.
        const f = [...document.querySelectorAll('.tour-note button')]
        if (!f.length) return
        e.preventDefault()
        const at = f.indexOf(document.activeElement)
        f[(at + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus()
        return
      }
      if (!['Enter', 'Escape', 'ArrowRight', 'ArrowLeft', ' '].includes(e.key)) return
      // Space and Enter on a focused note button activate that button (Back, Skip).
      if ((e.key === ' ' || e.key === 'Enter') && e.target instanceof Element && e.target.closest('.tour-note button')) {
        e.stopImmediatePropagation()
        return
      }
      e.preventDefault(); e.stopImmediatePropagation()
      if (e.key === 'Escape') finish()
      else if (e.key === 'ArrowLeft') go(i - 1)
      else if (i < stops.length - 1) go(i + 1)
      else finish()
    }
    addEventListener('resize', onResize)
    addEventListener('keydown', onKey, true)
    return () => { removeEventListener('resize', onResize); removeEventListener('keydown', onKey, true) }
  }, [active, i, measure, finish, stops.length, go])

  if (!active) return null
  const last = i === stops.length - 1
  // A click on the dimmed backdrop moves on; it never ends the tour (only Skip, Escape or Got it do).
  const onBackdrop = () => { if (!last) go(i + 1) }

  // Put the note beside the spotlight: to its right if it fits, else to its left, else above or below.
  // Clamped to the viewport.
  const W = Math.min(320, innerWidth - 24), vw = innerWidth, vh = innerHeight
  let nx = 0, ny = 0
  if (box) {
    const right = box.x + box.w + 16, left = box.x - W - 16
    if (right + W <= vw - 12) { nx = right; ny = box.y }
    else if (left >= 12) { nx = left; ny = box.y }
    else {
      nx = box.x + 24
      const below = box.y + box.h + 14
      ny = below + 210 <= vh ? below : box.y - 220 >= 12 ? box.y - 220 : vh - 232
    }
    nx = Math.min(Math.max(12, nx), vw - W - 12)
    ny = Math.min(Math.max(12, ny), vh - 240)
  }

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="How the lesson screen works">
      <div className="tour-catch" onClick={onBackdrop} />
      {box && (
        <motion.div className="tour-spot" initial={false}
          animate={{ left: box.x, top: box.y, width: box.w, height: box.h }}
          transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }} />
      )}
      <AnimatePresence mode="wait">
        {box && (
          <motion.div key={i} className="tour-note" style={{ left: nx, top: ny, width: W }}
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.25, delay: 0.15 }}>
            <div className="tour-n mono">{i + 1} of {stops.length}</div>
            <h3 className="tour-t">{box.title}</h3>
            <p className="tour-b">{box.body}</p>
            <div className="tour-f">
              {last ? <span /> : <button className="tour-skip" onClick={finish}>Skip tour</button>}
              <div className="tour-nav">
                {i > 0 && <button className="btn btn-ghost" onClick={() => go(i - 1)}>Back</button>}
                {/* The last stop spotlights the card's own cyan button, so this one stays quiet. */}
                {last
                  ? <button className="btn btn-ghost tour-done" autoFocus onClick={finish}>Got it</button>
                  : <button className="btn btn-primary" autoFocus onClick={() => go(i + 1)}>Next</button>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
