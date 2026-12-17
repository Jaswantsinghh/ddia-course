// First-visit tour of the lesson screen: a spotlight walks over the five parts a learner uses.
// Runs once, the first time any lesson opens; the "?" button in the top bar replays it.
import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

import { markSeen } from './tourSeen'

const STOPS = [
  {
    sel: '.lesson-stage',
    title: 'A small, live system',
    body: 'Everything on this side is a real simulation of the idea in the lesson. It reacts to what you do, so watch it more than you read.',
  },
  {
    sel: '.lesson-stage .term',
    title: 'The shell',
    body: 'Each command you run shows up here with the system’s answer. Before you start, it suggests what to try.',
  },
  {
    sel: '.lesson-stage .meters',
    title: 'The meters',
    body: 'The numbers this lesson is about. They show a dash until something happens, then they change as you work.',
  },
  {
    sel: '.lesson-side .card',
    title: 'Your guide',
    body: 'Read the step here. Buttons that start with $ run a command on the system. Questions appear here too.',
  },
  {
    sel: '.lesson-side .card-foot .btn-primary',
    title: 'Continue',
    body: 'When a step has a goal, its box ticks once you’ve done it, and that unlocks Continue. Enter works too.',
  },
]

const PAD = 8

export default function Tour({ open, onClose }) {
  const [i, setI] = useState(0)
  const [box, setBox] = useState(null)
  const stops = STOPS

  const finish = useCallback(() => { markSeen(); setI(0); onClose() }, [onClose])

  // Measure the current target; skip any stop whose part isn't on screen (e.g. a narrow phone layout).
  const measure = useCallback(() => {
    const el = document.querySelector(stops[i].sel)
    const r = el && el.getBoundingClientRect()
    if (!r || r.width < 4 || r.height < 4) { setBox(null); return false }
    setBox({ x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 })
    return true
  }, [i, stops])

  useLayoutEffect(() => {
    if (!open) return
    if (!measure()) {
      if (i < stops.length - 1) setI(i + 1)
      else finish()
    }
  }, [open, i, measure, finish, stops.length])

  useEffect(() => {
    if (!open) return
    const onResize = () => measure()
    // Capture phase, so the lesson's own Enter-to-continue doesn't fire under the tour.
    const onKey = (e) => {
      if (!['Enter', 'Escape', 'ArrowRight', 'ArrowLeft', ' '].includes(e.key)) return
      e.preventDefault(); e.stopImmediatePropagation()
      if (e.key === 'Escape') finish()
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1))
      else if (i < stops.length - 1) setI(i + 1)
      else finish()
    }
    addEventListener('resize', onResize)
    addEventListener('keydown', onKey, true)
    return () => { removeEventListener('resize', onResize); removeEventListener('keydown', onKey, true) }
  }, [open, i, measure, finish, stops.length])

  if (!open) return null
  const s = stops[i]
  const last = i === stops.length - 1

  // Put the note beside the spotlight: to its right if it fits, else to its left, else above or below.
  // Clamped to the viewport.
  const W = 320, vw = innerWidth, vh = innerHeight
  let nx = 0, ny = 0
  if (box) {
    const right = box.x + box.w + 16, left = box.x - W - 16
    if (right + W <= vw - 12) { nx = right; ny = box.y }
    else if (left >= 12) { nx = left; ny = box.y }
    else { nx = box.x + 24; ny = box.y + box.h + 14; if (ny + 190 > vh) ny = box.y - 200 }
    nx = Math.min(Math.max(12, nx), vw - W - 12)
    ny = Math.min(Math.max(12, ny), vh - 240)
  }

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="How the lesson screen works">
      <div className="tour-catch" onClick={finish} />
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
            <h3 className="tour-t">{s.title}</h3>
            <p className="tour-b">{s.body}</p>
            <div className="tour-f">
              {last ? <span /> : <button className="tour-skip" onClick={finish}>Skip tour</button>}
              <div className="tour-nav">
                {i > 0 && <button className="btn btn-ghost" onClick={() => setI(i - 1)}>Back</button>}
                <button className="btn btn-primary" autoFocus onClick={() => (last ? finish() : setI(i + 1))}>
                  {last ? 'Start the lesson' : 'Next'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
