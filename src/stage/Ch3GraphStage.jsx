// Stage for lesson 3.2: a property graph of places and people (left) and the query being run
// (right). Vertices reached by the current query turn cyan, round by round; people found get a
// cyan border; people a fixed-hop query missed get a dashed rose ring. In rules mode every derived
// inside(a, b) fact is drawn as a faint dashed arc, the newest round lit.
import { useEffect, useSyncExternalStore } from 'react'
import { useGraph, V, WITHIN, LIVES, BORN } from '../sim/ch3Graph'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch3Stage.css'

// layout in % of the graph area (wide), and a phone layout with the people row staggered
const WIDE = {
  Europe: [27, 8], Asia: [76, 8],
  Portugal: [15, 30], Spain: [40, 30], Japan: [64, 30], Vietnam: [88, 30],
  Algarve: [26, 49],
  Porto: [10, 66], Faro: [26, 66], Seville: [40, 66], Osaka: [64, 66], Hanoi: [88, 66],
  rin: [5, 89], ola: [15, 89], teo: [26, 89], ken: [64, 89], mai: [88, 89],
}
const NARROW = {
  Europe: [30, 6], Asia: [80, 6],
  Portugal: [16, 27], Spain: [44, 27], Japan: [68, 27], Vietnam: [89, 27],
  Algarve: [28, 46],
  Porto: [9, 64], Faro: [28, 64], Seville: [47, 64], Osaka: [68, 64], Hanoi: [89, 64],
  rin: [6, 84], ola: [14, 94], teo: [30, 86], ken: [66, 88], mai: [89, 88],
}
const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(max-width: 900px)') : null
const subscribe = (fn) => { mq?.addEventListener?.('change', fn); return () => mq?.removeEventListener?.('change', fn) }
const useP = () => (useSyncExternalStore(subscribe, () => !!mq?.matches, () => false) ? NARROW : WIDE)

// a few of the graph's triples; each one names the edge or vertex it lights on hover
const TRIPLES = [
  ['Faro', 'within', 'Algarve'], ['Algarve', 'within', 'Portugal'], ['teo', 'lives in', 'Faro'],
  ['teo', 'born in', 'Osaka'], ['Faro', 'kind', '"city"'], ['teo', 'kind', '"person"'],
]
const N_EDGES = WITHIN.length + LIVES.length + BORN.length
const N_PROPS = Object.keys(V).length
const isHot = (hot, a, b) => !!hot && hot[0] === a && hot[1] === b

// Code with the variable-length marker picked out: "->*" draws its * in cyan.
function Code({ text }) {
  const parts = text.split('->*')
  return (
    <pre className="c3-code mono">
      {parts.map((t, i) => <span key={i}>{t}{i < parts.length - 1 && <>-&gt;<b className="c3-star">*</b></>}</span>)}
    </pre>
  )
}

function Edge({ a, b, kind }) {
  const P = useP()
  const lit = useGraph((s) => s.edgesLit[`${a}>${b}`] || isHot(s.hot, a, b))
  const [x1, y1] = P[a], [x2, y2] = P[b]
  return <line x1={x1} y1={y1} x2={x2} y2={y2} className={`c3-edge c3-edge-${kind} ${lit ? 'is-lit' : ''}`} vectorEffect="non-scaling-stroke" />
}

// one inline label per edge type, at the middle of an example edge
function EdgeLabel({ a, b, text }) {
  const P = useP()
  const [x1, y1] = P[a], [x2, y2] = P[b]
  return <span className="c3-elabel mono" style={{ left: `${(x1 + x2) / 2}%`, top: `${(y1 + y2) / 2}%` }}>{text}</span>
}

// a derived inside(a, b) that skips levels: a curve bowing outward from the straight line
function Arc({ a, b, fresh }) {
  const P = useP()
  const [x1, y1] = P[a], [x2, y2] = P[b]
  const mx = (x1 + x2) / 2 + (x1 < 50 ? -9 : 9), my = (y1 + y2) / 2
  return <path d={`M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}`} className={`c3-arc ${fresh ? 'is-fresh' : ''}`} vectorEffect="non-scaling-stroke" />
}

function Vertex({ id }) {
  const visited = useGraph((s) => s.visited[id])
  const found = useGraph((s) => s.found.includes(id))
  const missed = useGraph((s) => s.missed.includes(id))
  const hot = useGraph((s) => !!s.hot && s.hot.includes(id))
  const [x, y] = useP()[id]
  const kind = V[id].kind
  return (
    <div className={`c3-v c3-v-${kind} ${visited != null ? 'is-on' : ''} ${found ? 'is-found' : ''} ${missed ? 'is-missed' : ''} ${hot ? 'is-hot' : ''}`}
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
          {BORN.map(([a, b]) => <Edge key={a + b} a={a} b={b} kind="born" />)}
          {arcs.map((x) => <Arc key={x.a + x.b} {...x} />)}
        </svg>
        <EdgeLabel a="Algarve" b="Portugal" text="within" />
        <EdgeLabel a="ken" b="Osaka" text="lives in" />
        <EdgeLabel a={BORN[0][0]} b={BORN[0][1]} text="born in" />
        {Object.keys(V).map((id) => <Vertex key={id} id={id} />)}
        <div className="c3-legend mono">
          <span><i className="c3-lg-within" />within</span>
          <span><i className="c3-lg-lives" />lives in</span>
          <span><i className="c3-lg-born" />born in</span>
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
            {TRIPLES.map((t) => {
              const hot = t[1] === 'kind' ? [t[0]] : [t[0], t[2]]
              const on = () => useGraph.setState({ hot })
              const off = () => useGraph.setState({ hot: null })
              return (
                <div key={t.join()} className="c3-triple" tabIndex={0} onMouseEnter={on} onMouseLeave={off} onFocus={on} onBlur={off}
                  aria-label={`${t.join(' ')}: lights it on the graph`}>
                  {t.map((x, i) => <span key={i}>{x}</span>)}
                </div>
              )
            })}
          </div>
          <div className="c3-dim mono c3-note-s">…one three-part sentence per edge or property · point at one to find it on the graph</div>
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
        {show.tables && !q && <EdgeTables />}
        {!q && !show.tables && <div className="c3-empty">Run a query and its pattern appears here.</div>}
        {q && <Code text={q.text} />}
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

function Meters({ triples }) {
  const mode = useGraph((s) => s.mode)
  const hops = useGraph((s) => s.hops)
  const found = useGraph((s) => s.found)
  const missed = useGraph((s) => s.missed)
  const visited = useGraph((s) => s.visited)
  const derived = useGraph((s) => s.derived)
  const rounds = useGraph((s) => s.rounds)
  const fixpoint = useGraph((s) => s.fixpoint)
  if (triples) {
    return (
      <div className="meters">
        <div className="meter">
          <div className="meter-l">Edges</div>
          <div className="meter-n">{N_EDGES}</div>
          <div className="meter-s">one triple each</div>
        </div>
        <div className="meter">
          <div className="meter-l">Properties</div>
          <div className="meter-n">{N_PROPS}</div>
          <div className="meter-s">the kind of each vertex, one triple each</div>
        </div>
        <div className="meter">
          <div className="meter-l">Triples in all</div>
          <div className="meter-n">{N_EDGES + N_PROPS}</div>
          <div className="meter-s">the same graph, as sentences</div>
        </div>
      </div>
    )
  }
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
          <div className="meter-n">{rounds.length ? derived.length : '—'}</div>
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
        <Meters triples={show.triples} />
      </div>
    </div>
  )
}
