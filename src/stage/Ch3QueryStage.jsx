// Stage for lesson 3.4. Two views:
//   query - your loop vs the query, each with the orders table drawn as 100 blocks; blocks the
//           run touches turn cyan (reads), Lisbon blocks are marked; the query shows its plan
//   frame - a ratings table pivoted into a person × film matrix
import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { useQuery, CELLS, LISBON, RATINGS, USERS, FILMS } from '../sim/ch3Query'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch3Stage.css'

const fmt = (n) => n.toLocaleString('en-US')
const LOOP_CODE = `results = []
for order in all_orders():
    if order.city == "Lisbon":
        results.append(order)`
const QUERY_CODE = `SELECT * FROM orders
WHERE city = 'Lisbon';`

function Blocks({ which }) {
  const lane = useQuery((s) => s.lanes[which])
  const sweep = useQuery((s) => s.sweep[which])
  const index = useQuery((s) => s.index)
  const plan = which === 'loop' ? 'loop' : index ? 'index' : 'scan'
  const touched = new Set(
    lane ? lane.cells
      : sweep == null ? []
        : plan === 'index' ? LISBON.filter((c) => c <= sweep)
          : [...Array(sweep + 1).keys()],
  )
  return (
    <div className="c3-blocks">
      {[...Array(CELLS).keys()].map((c) => (
        <i key={c} className={`${touched.has(c) ? 'is-read' : ''} ${LISBON.includes(c) ? 'is-match' : ''} ${sweep === c ? 'is-now' : ''}`} />
      ))}
    </div>
  )
}

// The index the database built on city: each city points at the blocks holding its rows. During an
// indexed run its entries light first, then the blocks they point at.
function IndexBox() {
  const lit = useQuery((s) => s.ixLit)
  return (
    <div className="c3-ix mono">
      <span className="c3-ix-h">index on city</span>
      <span className="c3-ix-e">
        <b>Lisbon →</b>
        {LISBON.map((c) => <i key={c} className={lit ? 'is-lit' : ''} title={`block ${c + 1}`}>{c + 1}</i>)}
      </span>
      <span className="c3-ix-more">(blocks) · Porto → …  Madrid → …</span>
    </div>
  )
}

function Lane({ which }) {
  const lane = useQuery((s) => s.lanes[which])
  const rows = useQuery((s) => s.rows)
  const index = useQuery((s) => s.index)
  const isLoop = which === 'loop'
  const plan = isLoop ? 'check every row, in this order, every time' : index ? 'index lookup on city → fetch matching rows' : 'full table scan → filter city'
  return (
    <div className="panel c3-lane">
      <div className="panel-h">
        <span className="panel-t">{isLoop ? 'Your loop' : 'The query'}</span>
        <span className="panel-sub">{isLoop ? 'imperative: says how' : 'declarative: says what'}</span>
      </div>
      <pre className="c3-code mono">{isLoop ? LOOP_CODE : QUERY_CODE}</pre>
      <div className={`c3-plan mono ${!isLoop && index ? 'is-new' : ''}`}>
        <span>{isLoop ? 'method' : 'plan chosen by the database'}</span>
        <b>{plan}</b>
      </div>
      {!isLoop && index && <IndexBox />}
      <Blocks which={which} />
      <div className="c3-lane-f mono">
        <span>orders table · {fmt(rows)} rows · each block ≈ {fmt(rows / CELLS)} rows</span>
        <span>{lane ? `${fmt(lane.rows)} rows · ${fmt(lane.ms)} ms` : 'not run yet'}</span>
      </div>
    </div>
  )
}

function Frame() {
  const matrix = useQuery((s) => s.matrix)
  const filled = matrix?.filled ?? 0
  const shown = RATINGS.slice(0, filled)
  const at = (u, f) => shown.find(([a, b]) => a === u && b === f)
  return (
    <div className="stage-top c3-frame">
      <div className="panel c3-ratings">
        <div className="panel-h"><span className="panel-t">Ratings, as rows</span><span className="panel-sub">person · film · stars</span></div>
        <div className="c3-rrows mono">
          {RATINGS.map(([u, f, r], i) => (
            <div key={i} className={`c3-rrow ${i < filled ? 'is-moved' : ''}`}>
              <span>{u}</span><span>{f}</span>
              {/* the rating itself travels to its matrix cell (shared layoutId) */}
              {i < filled ? <span /> : <motion.span layoutId={`rating-${i}`}>{r} ★</motion.span>}
            </div>
          ))}
        </div>
      </div>
      <div className="panel c3-matrix">
        <div className="panel-h"><span className="panel-t">The same data, as a matrix</span><span className="panel-sub">one row per person, one column per film</span></div>
        {!matrix && <div className="c3-empty">Each rating moves to the cell where its person and film meet.</div>}
        {matrix && (
          <div className="c3-grid mono" style={{ gridTemplateColumns: `92px repeat(${FILMS.length}, 1fr)` }}>
            <span className="c3-gh c3-corner">person \ film</span>
            {FILMS.map((f) => <span key={f} className="c3-gh">{f}</span>)}
            {USERS.map((u) => (
              <div key={u} className="c3-grow">
                <span className="c3-gh">{u}</span>
                {FILMS.map((f) => {
                  const hit = at(u, f)
                  const landing = hit && filled < RATINGS.length && hit === shown[shown.length - 1]
                  const gap = !hit && filled === RATINGS.length
                  return (
                    <span key={f} className={`c3-gc ${hit ? 'is-on' : gap ? 'is-gap' : ''} ${landing ? 'is-now' : ''}`}
                      aria-label={hit ? `${u}, ${f}: ${hit[2]} stars` : gap ? `${u}, ${f}: no rating` : undefined}>
                      {hit ? <motion.span layoutId={`rating-${RATINGS.indexOf(hit)}`} transition={{ type: 'spring', stiffness: 260, damping: 28 }}>{hit[2]} ★</motion.span> : gap ? '—' : ''}
                    </span>
                  )
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Meters({ view }) {
  const loop = useQuery((s) => s.lanes.loop)
  const query = useQuery((s) => s.lanes.query)
  const index = useQuery((s) => s.index)
  const matrix = useQuery((s) => s.matrix)
  const pivoted = useQuery((s) => s.pivoted)
  if (view === 'frame') {
    const cells = USERS.length * FILMS.length
    return (
      <div className="meters">
        <div className="meter"><div className="meter-l">Rows in</div><div className="meter-n">{RATINGS.length}</div><div className="meter-s">one per rating</div></div>
        <div className="meter"><div className="meter-l">Matrix cells</div><div className="meter-n">{matrix ? cells : '—'}</div><div className="meter-s">{matrix ? `${USERS.length} people × ${FILMS.length} films` : 'not pivoted yet'}</div></div>
        <div className="meter"><div className="meter-l">Empty cells</div><div className="meter-n">{pivoted ? cells - RATINGS.length : '—'}</div><div className="meter-s">{pivoted ? `out of ${cells}` : 'not pivoted yet'}</div></div>
      </div>
    )
  }
  const ratio = loop && query && loop.rows !== query.rows ? Math.round(loop.ms / query.ms) : null
  return (
    <div className="meters">
      <div className="meter">
        <div className="meter-l">Your loop: rows checked</div>
        <div className={`meter-n ${loop?.rows >= 1e6 ? 'c3-meter-long' : ''}`}>{loop ? fmt(loop.rows) : '—'}</div>
        <div className="meter-s">{loop ? `${fmt(loop.ms)} ms` : 'not run yet'}</div>
      </div>
      <div className={`meter ${query && index ? 'is-fast' : ''}`}>
        <div className="meter-l">The query: rows {query?.plan === 'index' ? 'fetched' : 'checked'}</div>
        <div className="meter-n">{query ? fmt(query.rows) : '—'}</div>
        <div className="meter-s">{query ? `${fmt(query.ms)} ms · ${query.plan === 'index' ? 'used the index' : 'full scan'}` : 'not run yet'}</div>
      </div>
      <div className="meter">
        <div className="meter-l">Lines of code changed</div>
        <div className="meter-n">{index ? 0 : '—'}</div>
        <div className="meter-s">{index ? (ratio ? `yet the query is now ${ratio}× faster` : 'run both again to compare') : 'add the index to see'}</div>
      </div>
    </div>
  )
}

export default function Ch3QueryStage({ show = {} }) {
  const term = useQuery((s) => s.term)
  const view = show.view || 'query'
  useEffect(() => () => useQuery.getState().reset(), [])
  return (
    <div className="stage c3-root">
      {view === 'frame' ? <Frame /> : (
        <div className="stage-top c3-lanes">
          <Lane which="loop" />
          <Lane which="query" />
        </div>
      )}
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters view={view} />
      </div>
    </div>
  )
}
