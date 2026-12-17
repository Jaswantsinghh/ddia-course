// Stage for lesson 3.2: a property graph of places and people (left) and the query being run
// (right). Vertices reached by the current query turn cyan, round by round; people found get a
// cyan border; people a fixed-hop query missed get a dashed rose ring. In rules mode every derived
// inside(a, b) fact is drawn as a faint dashed arc, the newest round lit.
import { useEffect } from 'react'
import { useGraph, V, WITHIN, LIVES } from '../sim/ch3Graph'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch3Stage.css'

// layout in % of the graph area
const P = {
  Europe: [27, 8], Asia: [76, 8],
  Portugal: [15, 30], Spain: [40, 30], Japan: [64, 30], Vietnam: [88, 30],
  Algarve: [24, 49],
  Porto: [7, 66], Faro: [24, 66], Seville: [40, 66], Osaka: [64, 66], Hanoi: [88, 66],
  rin: [3, 89], ola: [12, 89], teo: [24, 89], ken: [64, 89], mai: [88, 89],
}
const TRIPLES = [['Faro', 'within', 'Algarve'], ['Algarve', 'within', 'Portugal'], ['teo', 'lives in', 'Faro'], ['Faro', 'kind', '"city"'], ['teo', 'kind', '"person"']]

function Edge({ a, b, kind }) {
  const lit = useGraph((s) => s.edgesLit[`${a}>${b}`])
  const [x1, y1] = P[a], [x2, y2] = P[b]
  return <line x1={x1} y1={y1} x2={x2} y2={y2} className={`c3-edge c3-edge-${kind} ${lit ? 'is-lit' : ''}`} vectorEffect="non-scaling-stroke" />
}

// a derived inside(a, b) that skips levels: a curve bowing outward from the straight line
function Arc({ a, b, fresh }) {
  const [x1, y1] = P[a], [x2, y2] = P[b]
  const mx = (x1 + x2) / 2 + (x1 < 50 ? -9 : 9), my = (y1 + y2) / 2
  return <path d={`M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}`} className={`c3-arc ${fresh ? 'is-fresh' : ''}`} vectorEffect="non-scaling-stroke" />
}

function Vertex({ id }) {
  const visited = useGraph((s) => s.visited[id])
  const found = useGraph((s) => s.found.includes(id))
  const missed = useGraph((s) => s.missed.includes(id))
  const [x, y] = P[id]
  const kind = V[id].kind
  return (
    <div className={`c3-v c3-v-${kind} ${visited != null ? 'is-on' : ''} ${found ? 'is-found' : ''} ${missed ? 'is-missed' : ''}`}
      style={{ left: `${x}%`, top: `${y}%` }}>
      <b>{id}</b>
      {kind !== 'person' && <small className="mono">{kind}</small>}
      {visited != null && kind !== 'person' && <i className="c3-v-r mono">{visited}</i>}
    </div>
  )
}

function Graph() {
  const mode = useGraph((s) => s.mode)
  const rounds = useGraph((s) => s.rounds)
  const direct = new Set(WITHIN.map(([a, b]) => `${a}>${b}`))
  const arcs = mode === 'rules'
    ? rounds.flatMap((r, i) => r.facts.filter(([a, b]) => !direct.has(`${a}>${b}`)).map(([a, b]) => ({ a, b, fresh: i === rounds.length - 1 })))
    : []
  return (
    <div className="panel c3-graph">
      <div className="panel-h">
        <span className="panel-t">The graph</span>
        <span className="panel-sub">every box is a vertex, every line an edge</span>
      </div>
      <div className="c3-graph-b">
        <svg className="c3-graph-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
          {WITHIN.map(([a, b]) => <Edge key={a + b} a={a} b={b} kind="within" />)}
          {LIVES.map(([a, b]) => <Edge key={a + b} a={a} b={b} kind="lives" />)}
          {arcs.map((x) => <Arc key={x.a + x.b} {...x} />)}
        </svg>
        {Object.keys(V).map((id) => <Vertex key={id} id={id} />)}
        <div className="c3-legend mono">
          <span><i className="c3-lg-within" />within</span>
          <span><i className="c3-lg-lives" />lives in</span>
          {mode === 'rules'
            ? <span><i className="c3-lg-arc" />derived: inside, skipping levels</span>
            : <span>small number = round it was reached</span>}
        </div>
      </div>
    </div>
  )
}

function EdgeTables() {
  return (
    <div className="c3-etbl mono">
      <div><b>within</b> <small>place · parent</small></div>
      <div className="c3-etbl-rows">{WITHIN.map(([a, b]) => <span key={a}>{a} · {b}</span>)}</div>
      <div><b>lives_in</b> <small>person · city</small></div>
      <div className="c3-etbl-rows">{LIVES.map(([a, b]) => <span key={a}>{a} · {b}</span>)}</div>
    </div>
  )
}

function Query({ show }) {
  const q = useGraph((s) => s.query)
  const mode = useGraph((s) => s.mode)
  const rounds = useGraph((s) => s.rounds)
  const found = useGraph((s) => s.found)
  if (show.triples) {
    return (
      <div className="panel c3-query">
        <div className="panel-h"><span className="panel-t">The same graph, as triples</span></div>
        <div className="c3-query-b">
          <div className="c3-triples mono">
            <div className="c3-triple is-h"><span>subject</span><span>predicate</span><span>object</span></div>
            {TRIPLES.map((t) => <div key={t.join()} className="c3-triple">{t.map((x, i) => <span key={i}>{x}</span>)}</div>)}
          </div>
          <div className="c3-dim mono c3-note-s">…one three-part sentence per edge or property</div>
        </div>
      </div>
    )
  }
  return (
    <div className="panel c3-query">
      <div className="panel-h">
        <span className="panel-t">{show.tables && !q ? 'The graph, as tables' : q ? q.label : 'Query'}</span>
      </div>
      <div className="c3-query-b">
        {show.tables && <EdgeTables />}
        {!q && !show.tables && <div className="c3-empty"><code>$ who lives in Portugal?</code> Run a query and its pattern appears here.</div>}
        {q && <pre className="c3-code mono">{q.text}</pre>}
        {mode === 'sql' && rounds.length > 0 && (
          <div className="c3-rounds mono">
            {rounds.map((r) => (
              <div key={r.n} className={`c3-round ${r.rows.length ? '' : 'is-end'}`}>
                <span>round {r.n}</span>
                <span>{r.rows.length ? r.rows.join(', ') : 'nothing new → stop'}</span>
              </div>
            ))}
          </div>
        )}
        {mode === 'rules' && rounds.length > 0 && (
          <div className="c3-rounds mono">
            {rounds.map((r) => (
              <div key={r.n} className={`c3-round ${r.facts.length ? '' : 'is-end'}`}>
                <span>round {r.n}</span>
                <span className="c3-facts">{r.facts.length ? r.facts.map(([a, b]) => <i key={a + b}>{a} → {b}</i>) : 'nothing new: fixpoint'}</span>
              </div>
            ))}
          </div>
        )}
        {found.length > 0 && <div className="c3-found mono">found: <b>{found.join(', ')}</b></div>}
      </div>
    </div>
  )
}

function Meters() {
  const mode = useGraph((s) => s.mode)
  const hops = useGraph((s) => s.hops)
  const found = useGraph((s) => s.found)
  const missed = useGraph((s) => s.missed)
  const visited = useGraph((s) => s.visited)
  const derived = useGraph((s) => s.derived)
  const rounds = useGraph((s) => s.rounds)
  const fixpoint = useGraph((s) => s.fixpoint)
  if (mode === 'rules') {
    return (
      <div className="meters">
        <div className={`meter ${fixpoint ? 'is-fast' : ''}`}>
          <div className="meter-l">Rounds to fixpoint</div>
          <div className="meter-n">{fixpoint ? rounds.length : rounds.length ? `${rounds.length}…` : '—'}</div>
          <div className="meter-s">{fixpoint ? 'the last round added nothing' : 'stops when a round adds nothing'}</div>
        </div>
        <div className="meter">
          <div className="meter-l">New facts per round</div>
          <div className="meter-n c3-meter-seq">{rounds.length ? rounds.map((r) => r.facts.length).join(' / ') : '—'}</div>
          <div className="meter-s">each round builds on the last</div>
        </div>
        <div className="meter">
          <div className="meter-l">Inside facts derived</div>
          <div className="meter-n">{derived.length}</div>
          <div className="meter-s">{found.length ? `lookup found ${found.join(', ')}` : 'worked out once, read many times'}</div>
        </div>
      </div>
    )
  }
  const places = Object.keys(visited).filter((v) => V[v].kind !== 'person').length
  const ran = hops != null
  return (
    <div className="meters">
      <div className="meter">
        <div className="meter-l">Hops walked</div>
        <div className="meter-n">{hops ?? '—'}</div>
        <div className="meter-s">{ran ? 'edges followed from the start' : 'no query run yet'}</div>
      </div>
      <div className="meter">
        <div className="meter-l">Places visited</div>
        <div className="meter-n">{ran ? places : '—'}</div>
        <div className="meter-s">{ran ? 'including the starting place' : 'no query run yet'}</div>
      </div>
      <div className={`meter ${missed.length ? 'is-cost' : found.length ? 'is-fast' : ''}`}>
        <div className="meter-l">People found</div>
        <div className="meter-n">{ran ? found.length : '—'}</div>
        <div className="meter-s">{missed.length ? `missed: ${missed.join(', ')}` : found.length ? found.join(', ') : ran ? 'searching…' : 'no answer yet'}</div>
      </div>
    </div>
  )
}

export default function Ch3GraphStage({ show = {} }) {
  const term = useGraph((s) => s.term)
  useEffect(() => () => useGraph.getState().reset(), [])
  return (
    <div className="stage c3-root">
      <div className="stage-top c3-gq">
        <Graph />
        <Query show={show} />
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters />
      </div>
    </div>
  )
}
