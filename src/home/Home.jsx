import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ARCS, LESSONS, ORDER } from '../course'
import { getCompleted } from '../lesson/progress'
import './Home.css'
import Mark from './Mark'

const CITIES = ['Lisbon', 'Kyoto', 'Oslo', 'Lagos', 'Quito', 'Hanoi', 'Riga', 'Lima', 'Accra', 'Seoul', 'Porto', 'Dakar']

// hero visual: a log that never stops being written to
function LiveLog() {
  const [recs, setRecs] = useState(() => Array.from({ length: 9 }, (_, i) => mk(i)))
  function mk(i) { return { i, k: 10 + Math.floor(Math.random() * 90), v: CITIES[Math.floor(Math.random() * CITIES.length)] } }
  useEffect(() => {
    // Skip ticks while the tab is hidden, so a background tab doesn't pile up work.
    const id = setInterval(() => { if (!document.hidden) setRecs((r) => [...r.slice(-13), mk(r[r.length - 1].i + 1)]) }, 900)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="livelog" aria-hidden>
      <div className="ll-h mono"><span className="chip chip-amber">DISK</span> database.log <span className="ll-rec">● rec</span></div>
      <div className="ll-body">
        {recs.map((r, idx) => (
          <motion.div key={r.i} className={`ll-rec-row mono ${idx === recs.length - 1 ? 'is-new' : ''}`} layout initial={{ opacity: 0, x: 40, filter: 'brightness(3)' }} animate={{ opacity: 1, x: 0, filter: 'brightness(1)' }} transition={{ type: 'spring', stiffness: 300, damping: 28 }}>
            <span className="ll-off">{String(r.i * 9).padStart(5, '0')}</span>
            <span><span className="ll-k">{r.k}</span><span className="ll-c">,</span>{r.v}</span>
          </motion.div>
        ))}
        <div className="ll-eof mono"><span className="eof-caret" /> append →</div>
      </div>
    </div>
  )
}

export default function Home({ onOpen }) {
  const done = getCompleted()
  const total = Object.keys(LESSONS).length
  const nextId = ORDER.find((id) => !done.includes(id)) || ORDER[0]
  const next = LESSONS[nextId]
  const fade = (d) => ({ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { delay: d, duration: 0.7, ease: [0.2, 0.8, 0.2, 1] } })

  return (
    <div className="home">
      <nav className="hnav">
        <div className="brand"><Mark size={26} /> Exploded View</div>
        <div className="hnav-r mono">{done.length ? `${done.length}/${total} lessons complete` : `${total} lessons live`}</div>
      </nav>

      <header className="hero">
        <div className="hero-l">
          <motion.div className="hero-eb" {...fade(0.05)}>An interactive companion to Designing Data-Intensive Applications</motion.div>
          <motion.h1 {...fade(0.15)}>Data systems,<br /><em>drawn apart.</em></motion.h1>
          <motion.p className="hero-p" {...fade(0.3)}>
            Reading about databases only gets you so far. Here you build them, break them, and watch the data move.
            Each lesson is a live system you poke until the idea clicks.
          </motion.p>
          <motion.div className="hero-cta" {...fade(0.45)}>
            <button className="btn btn-primary" onClick={() => onOpen(nextId)}>{done.length ? 'Continue with' : 'Start'} lesson {next.num} →</button>
            <span className="hero-note">
              <span className="hero-note-t">{next.title}</span>
              <span className="mono">~{next.minutes} min · {done.length ? `you’ve finished ${done.length} of ${total}` : 'no setup'}</span>
            </span>
            {nextId !== 'simplest-db' && !done.includes('simplest-db') && (
              <button className="hero-alt" onClick={() => onOpen('simplest-db')}>or jump straight to building a database (4.1) →</button>
            )}
          </motion.div>
        </div>
        <motion.div className="hero-r" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3, duration: 0.9 }}>
          <LiveLog />
        </motion.div>
      </header>

      <section className="map">
        <div className="map-h">
          <h2>The map</h2>
          <p>Four arcs, from one machine to many to the ethics of it all. Chapters with lessons are playable now; the rest are being built in the open, one lesson at a time.</p>
        </div>
        {ARCS.map((arc, ai) => (
          // Only a small rise on reveal, never a fade: cards are readable even before they scroll into
          // view (find in page, anchor jumps, a fast fling to the bottom).
          <motion.div key={arc.id} className="arc" initial={{ y: 14 }} whileInView={{ y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.6, delay: ai * 0.05 }}>
            <div className="arc-side">
              <div className="arc-num">{arc.id}</div>
              <div className="arc-name">{arc.name}</div>
              <div className="arc-tag mono">{arc.tag}</div>
            </div>
            <div className="arc-chapters">
              {arc.chapters.map((ch) => {
                const live = !!ch.lessons
                const playable = live ? ch.lessons.filter((l) => l.id && LESSONS[l.id]) : []
                const doneHere = playable.filter((l) => done.includes(l.id)).length
                const label = !live ? 'soon'
                  : doneHere === playable.length && doneHere ? 'all done'
                  : doneHere ? `${doneHere} of ${playable.length} done`
                  : playable.length === ch.lessons.length ? `${playable.length} lessons` : 'in progress'
                return (
                  <div key={ch.n} className={`ch ${live ? 'is-live' : ''}`}>
                    <div className="ch-row">
                      <span className="ch-n mono">{String(ch.n).padStart(2, '0')}</span>
                      <div className="ch-main">
                        <div className="ch-t">{ch.title}</div>
                        <div className="ch-hook">{ch.hook}</div>
                      </div>
                      <span className={`pill mono ${live ? 'pill-live' : ''} ${doneHere ? 'pill-done' : ''}`}>{label}</span>
                    </div>
                    {doneHere > 0 && (
                      <div className="ch-prog" role="progressbar" aria-label={`Chapter ${ch.n} progress`} aria-valuemin={0} aria-valuemax={playable.length} aria-valuenow={doneHere}>
                        <i style={{ width: `${(doneHere / playable.length) * 100}%` }} />
                      </div>
                    )}
                    {live && (
                      <ol className="lessons">
                        {ch.lessons.map((l) => {
                          const ok = l.id && LESSONS[l.id]
                          const isDone = ok && done.includes(l.id)
                          const isNext = ok && l.id === nextId
                          return (
                            <li key={l.num}>
                              <button className={`lsn ${ok ? 'is-open' : ''} ${isDone ? 'is-done' : ''} ${isNext ? 'is-next' : ''}`} disabled={!ok} onClick={() => ok && onOpen(l.id)}>
                                <span className="lsn-n mono">{isDone ? <span aria-label={`${l.num}, done`}>✓</span> : l.num}</span>
                                <span className="lsn-t">{l.title}</span>
                                <span className="lsn-s mono">
                                  {ok && <span className="lsn-min">{LESSONS[l.id].minutes} min</span>}
                                  <span className="lsn-go">{isDone ? 'review' : ok ? (isNext && done.length ? 'continue →' : 'start →') : 'soon'}</span>
                                </span>
                              </button>
                            </li>
                          )
                        })}
                      </ol>
                    )}
                  </div>
                )
              })}
            </div>
          </motion.div>
        ))}
      </section>

      <footer className="credit">
        <p>
          Concepts follow the structure of <em>Designing Data-Intensive Applications</em> (2nd edition) by Martin Kleppmann and Chris Riccomini (O'Reilly, 2026).
          This is an independent study companion, not affiliated with the authors or publisher. All explanations and visuals are original.
          The book goes far deeper. Read it.
        </p>
        <p><a href="https://github.com/Jaswantsinghh/ddia-course" target="_blank" rel="noreferrer">Star or watch the repo on GitHub</a> to hear when new lessons land.</p>
      </footer>
    </div>
  )
}
