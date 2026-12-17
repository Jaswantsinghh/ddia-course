// Stage for lesson 2.1: a follow graph laid out as a grid of people. Each card is that person's
// stored home timeline (or a dashed outline when nothing is stored). Dots fly along the work being
// done: amber for writes (posts, copies), cyan for reads (lookups when a timeline is opened).
import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { useTimeline, NAMES, STAR, STAR_FOLLOWERS, FOLLOWS, followersOf } from '../sim/ch2Timeline'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch2Stage.css'

const COLS = [29, 49.5, 70, 90.5]
const ROWS = [38, 62, 86]
const POS = {
  db: { x: 9, y: 55 },
  [STAR]: { x: 59.75, y: 13 },
  ...Object.fromEntries(NAMES.map((n, i) => [n, { x: COLS[i % 4], y: ROWS[Math.floor(i / 4)] }])),
}
const MODE_LABEL = { pull: 'build on read', push: 'copy on post', hybrid: 'copy on post, celebrities merged on read' }
const fmt = (n) => n.toLocaleString('en-US')

function Flight({ f }) {
  const a = POS[f.from], b = POS[f.to]
  const self = f.from === f.to
  return (
    <motion.i className={`c2-dot c2-dot-${f.kind}`}
      initial={{ left: `${a.x}%`, top: `${a.y - (self ? 6 : 0)}%`, opacity: 0 }}
      animate={{ left: `${b.x}%`, top: `${b.y}%`, opacity: [0, 1, 1, 0] }}
      transition={{ duration: 0.75, ease: 'easeInOut', opacity: { times: [0, 0.1, 0.8, 1], duration: 0.85 } }} />
  )
}

function Person({ name }) {
  const mode = useTimeline((s) => s.mode)
  const box = useTimeline((s) => s.boxes[name])
  const posts = useTimeline((s) => s.posts)
  const last = useTimeline((s) => s.lastLoad)
  const byId = Object.fromEntries(posts.map((p) => [p.id, p]))
  const p = POS[name]
  const stored = mode !== 'pull'
  const open = last?.user === name
  return (
    <button className={`c2-person ${stored ? 'is-stored' : ''} ${open ? 'is-open' : ''} ${FOLLOWS[name].length > 6 ? 'is-heavy' : ''}`}
      style={{ left: `${p.x}%`, top: `${p.y}%` }}
      onClick={() => useTimeline.getState().load(name)} title={`Open ${name}'s home timeline`}>
      <span className="c2-person-h">
        <b>{name}</b>
        <small className="mono">follows {FOLLOWS[name].length + 1} · {followersOf(name).length} followers</small>
      </span>
      {stored && (
        <span className="c2-box">
          {box.length === 0 && <em className="mono">timeline empty</em>}
          {box.slice(0, 6).map((id) => (
            <motion.span key={id} className={`c2-post mono ${byId[id]?.author === STAR ? 'is-star' : ''}`} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
              {(byId[id]?.author || '?')[0]}
            </motion.span>
          ))}
        </span>
      )}
    </button>
  )
}

function Network() {
  const mode = useTimeline((s) => s.mode)
  const flights = useTimeline((s) => s.flights)
  const posts = useTimeline((s) => s.posts)
  const shelf = useTimeline((s) => s.shelf)
  const backlog = useTimeline((s) => s.backlog)
  return (
    <div className="panel c2-net">
      <div className="panel-h">
        <span className="panel-t">Who sees whose posts</span>
        <span className="panel-sub">click anyone to open their home timeline</span>
        <span className="c2-note">{MODE_LABEL[mode]}</span>
      </div>
      <div className="c2-net-body">
        <div className="c2-db" style={{ left: `${POS.db.x}%`, top: `${POS.db.y}%` }}>
          <div className="c2-db-h">Posts table</div>
          <div className="c2-db-rows mono">
            {posts.length === 0 && <span className="c2-dim">no posts yet</span>}
            {posts.slice(0, 7).map((p) => (
              <motion.span key={p.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}>
                <b>#{p.id}</b> {p.author}
              </motion.span>
            ))}
          </div>
          {mode === 'hybrid' && (
            <div className="c2-shelf">
              <div className="c2-db-h">Celebrity shelf</div>
              <div className="c2-db-rows mono">
                {shelf.length === 0 ? <span className="c2-dim">empty</span> : shelf.slice(0, 3).map((id) => <span key={id}><b>#{id}</b> nova</span>)}
              </div>
            </div>
          )}
        </div>
        <div className="c2-star" style={{ left: `${POS[STAR].x}%`, top: `${POS[STAR].y}%` }}>
          <b>nova</b>
          <small className="mono">celebrity · {fmt(STAR_FOLLOWERS)} followers, everyone here included</small>
          {backlog > 0 && (
            <span className="c2-backlog mono">
              <span>{fmt(backlog)} copies waiting</span>
              <span className="c2-backlog-bar"><i style={{ width: `${(backlog / STAR_FOLLOWERS) * 100}%` }} /></span>
            </span>
          )}
        </div>
        {NAMES.map((n) => <Person key={n} name={n} />)}
        {flights.map((f) => <Flight key={f.key} f={f} />)}
        <div className="c2-legend mono">
          <span><i className="c2-dot-k c2-dot-write" />write</span>
          <span><i className="c2-dot-k c2-dot-read" />read</span>
        </div>
      </div>
    </div>
  )
}

function Opened() {
  const last = useTimeline((s) => s.lastLoad)
  return (
    <div className="panel c2-opened">
      <div className="panel-h">
        <span className="panel-t">{last ? `${last.user}'s home timeline` : 'Home timeline'}</span>
      </div>
      <div className="c2-opened-b">
        {!last && (
          <div className="c2-opened-empty">
            <span><code>$ open ana</code>, or click any card: you'll see how many reads it takes.</span>
          </div>
        )}
        {last && (
          <>
            <div className="c2-opened-cost mono">
              <span>{last.lookups} {last.lookups === 1 ? 'read' : 'reads'}</span>
              <span>{last.ms} ms</span>
            </div>
            <div className="c2-opened-list">
              {last.items.length === 0 && <span className="c2-dim mono">no posts from anyone they follow yet</span>}
              {last.items.map((p) => (
                <motion.div key={p.id} className={`c2-item ${p.author === STAR ? 'is-star' : ''}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
                  <b>{p.author}</b><span className="mono">post #{p.id}</span>
                </motion.div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Meters({ pin }) {
  const lastPost = useTimeline((s) => s.lastPost)
  const copiesBy = useTimeline((s) => s.copiesBy)
  const lastLoad = useTimeline((s) => s.lastLoad)
  const backlog = useTimeline((s) => s.backlog)
  // a step can pin the first meter to one person's latest post, so the text and the number agree
  const who = pin && copiesBy[pin] != null ? pin : lastPost?.author
  const c = who ? (who === lastPost?.author ? lastPost.copies : copiesBy[who]) : null
  const r = lastLoad?.lookups
  return (
    <div className="meters">
      <div className={`meter ${c == null ? '' : c > 100 ? 'is-cost' : c > 0 ? 'is-warn' : 'is-fast'}`}>
        <div className="meter-l">Copies made by {pin && who === pin ? `${pin}'s post` : 'the last post'}</div>
        <div className="meter-n">{c == null ? '—' : fmt(c)}</div>
        <div className="meter-s">{who ? `posted by ${who} · plus 1 write to the posts table` : 'nobody has posted'}</div>
      </div>
      <div className={`meter ${r == null ? '' : r > 6 ? 'is-cost' : r > 2 ? 'is-warn' : 'is-fast'}`}>
        <div className="meter-l">Reads to open a timeline</div>
        <div className="meter-n">{r ?? '—'}</div>
        <div className="meter-s">{lastLoad ? `${lastLoad.user}'s, in ${lastLoad.ms} ms` : 'no timeline opened'}</div>
      </div>
      <div className={`meter ${backlog > 0 ? 'is-cost' : ''}`}>
        <div className="meter-l">Copies waiting to be delivered</div>
        <div className="meter-n">{lastPost ? fmt(backlog) : '—'}</div>
        <div className="meter-s">{!lastPost ? 'nobody has posted' : backlog > 0 ? 'followers see the post late' : 'queue empty'}</div>
      </div>
    </div>
  )
}

export default function Ch2TimelineStage({ show = {} }) {
  const term = useTimeline((s) => s.term)
  useEffect(() => () => useTimeline.getState().reset(), [])
  return (
    <div className="stage c2-root">
      <div className="stage-top c2-tl-top">
        <Network />
        <Opened />
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters pin={show.pin} />
      </div>
    </div>
  )
}
