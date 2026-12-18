// Stage for lesson 3.1: the same recipes as normalized tables (left) and as documents (right).
// Rows and documents light up as the work happens: cyan = read, amber = written,
// rose dashed outline = opened for nothing.
import { useEffect } from 'react'
import { useDocs, COOKS, COOK_NO, RECIPES, ING_IDS, SCALE } from '../sim/ch3Docs'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch3Stage.css'

const fmt = (n) => n.toLocaleString('en-US')
const ING_NO = Object.fromEntries(ING_IDS.map((i, k) => [i, k + 1]))
const REC_NO = Object.fromEntries(RECIPES.map((r, k) => [r.id, k + 1]))
const GARLIC_SHARE = RECIPES.filter((r) => r.ing.includes('garlic')).length / RECIPES.length

function useHl(key) {
  return useDocs((s) => s.hl[key])
}

function Row({ k, children }) {
  const h = useHl(`tables:${k}`)
  const n = useDocs((s) => s.ord[`tables:${k}`])
  return <div className={`c3-row ${h ? 'is-' + h : ''}`}>{children}{n && <i className="c3-ord mono" aria-label={`read ${n}`}>{n}</i>}</div>
}

function JoinChip({ r, i }) {
  const h = useHl(`tables:ri:${r}:${i}`)
  const n = useDocs((s) => s.ord[`tables:ri:${r}:${i}`])
  return <span className={`c3-pair ${h ? 'is-' + h : ''}`}>{REC_NO[r]}·{ING_NO[i]}{n && <i className="c3-ord mono">{n}</i>}</span>
}

// The index the tables side uses for "which recipes use X?": ingredient → recipe ids.
function IndexPanel() {
  const index = useDocs((s) => s.index)
  if (!index) return null
  return (
    <div className="c3-idx mono">
      <span className="c3-tbl-h">index on ingredient</span>
      <span className="c3-idx-e is-read">{index.ing} → recipes {index.recipes.join(', ')}</span>
    </div>
  )
}

function Tables() {
  const ingName = useDocs((s) => s.ingName)
  return (
    <div className="panel c3-shape">
      <div className="panel-h">
        <span className="panel-t">As tables</span>
        <span className="panel-sub">each fact stored once, linked by id</span>
      </div>
      <div className="c3-tables">
        <div className="c3-tbl">
          <div className="c3-tbl-h mono">recipes</div>
          <div className="c3-tbl-c mono"><span>id</span><span>title</span><span>cook id</span></div>
          {RECIPES.map((r) => (
            <Row key={r.id} k={`recipes:${r.id}`}><span>{REC_NO[r.id]}</span><span>{r.title}</span><span>{COOK_NO[r.cook]}</span></Row>
          ))}
        </div>
        <div className="c3-tbl c3-tbl-col">
          <div className="c3-tbl-h mono">ingredients</div>
          <div className="c3-tbl-c mono"><span>id</span><span>name</span></div>
          {ING_IDS.map((i) => (
            <Row key={i} k={`ing:${i}`}><span>{ING_NO[i]}</span><span>{ingName[i]}</span></Row>
          ))}
        </div>
        <div className="c3-tbl c3-tbl-cooks">
          <div className="c3-tbl-h mono">cooks <small>id · name</small></div>
          <div className="c3-cooks">
            {Object.entries(COOKS).map(([id, n]) => (
              <Row key={id} k={`cooks:${id}`}><span>{COOK_NO[id]}</span><span>{n}</span></Row>
            ))}
          </div>
        </div>
        <IndexPanel />
        <div className="c3-tbl c3-tbl-join">
          <div className="c3-tbl-h mono">recipe_ingredients <small>recipe id · ingredient id</small></div>
          <div className="c3-pairs mono">
            {RECIPES.flatMap((r) => r.ing.map((i) => <JoinChip key={r.id + i} r={r.id} i={i} />))}
          </div>
        </div>
      </div>
    </div>
  )
}

function Doc({ r }) {
  const d = useDocs((s) => s.docs[r.id])
  const h = useHl(`docs:${r.id}`)
  return (
    <div className={`c3-doc mono ${h ? 'is-' + h : ''}`}>
      <div className="c3-doc-t">{'{'} <b>"{r.title}"</b></div>
      <div className="c3-doc-l">cook: "{d.cook}"</div>
      <div className="c3-doc-l c3-doc-ing">ingredients: [{d.ing.map((i, k) => (
        <span key={k} className={i !== r.ing[k] ? 'is-changed' : ''}>"{i}"{k < d.ing.length - 1 ? ', ' : ''}</span>
      ))}] <span className="c3-doc-end">{'}'}</span></div>
    </div>
  )
}

function Documents() {
  const result = useDocs((s) => s.result)
  return (
    <div className="panel c3-shape">
      <div className="panel-h">
        <span className="panel-t">As documents</span>
        <span className="panel-sub">one document per recipe, names copied in</span>
      </div>
      <div className="c3-docs">
        {RECIPES.map((r) => <Doc key={r.id} r={r} />)}
      </div>
      {result && (
        <div className="c3-result mono">
          <b>{result.title}:</b> {result.items.join(', ')}
        </div>
      )}
    </div>
  )
}

// The third meter scales the last job up to a real site.
function AtScale({ last }) {
  const what = last?.what || ''
  if (what.startsWith('rename')) return (
    <div className="meter is-cost">
      <div className="meter-l">The same rename at {fmt(SCALE)} recipes</div>
      <div className="meter-n">{fmt(Math.round(SCALE * GARLIC_SHARE))} <small>docs</small></div>
      <div className="meter-s">rewritten as documents · still 1 row as tables</div>
    </div>
  )
  if (what.startsWith('find')) return (
    <div className="meter is-cost">
      <div className="meter-l">The same search at {fmt(SCALE)} recipes</div>
      <div className="meter-n">{fmt(SCALE)} <small>docs</small></div>
      <div className="meter-s">opened as documents · tables still read 7 rows</div>
    </div>
  )
  return (
    <div className="meter">
      <div className="meter-l">The same job at {fmt(SCALE)} recipes</div>
      <div className="meter-n">{last ? <>1 <small>doc</small></> : '—'}</div>
      <div className="meter-s">{last ? 'one page costs the same at any size' : 'nothing run yet'}</div>
    </div>
  )
}

function Meters() {
  const last = useDocs((s) => s.last)
  const t = last?.tables, d = last?.docs
  // reads: the cheaper side is cyan (a fast read), the dearer side rose. writes: cheaper side stays
  // neutral (cyan means reads), dearer side rose.
  const tone = (a, b, kind) => (a == null || a === b ? '' : a > b ? 'is-cost' : kind === 'read' ? 'is-fast' : '')
  return (
    <div className="meters">
      <div className={`meter ${tone(t?.n, d?.n, t?.kind)}`}>
        <div className="meter-l">Tables: {t ? (t.kind === 'write' ? 'rows written' : 'rows read') : 'rows touched'}</div>
        <div className="meter-n">{t ? t.n : '—'}</div>
        <div className="meter-s">{t ? t.note : 'nothing run yet'}</div>
      </div>
      <div className={`meter ${tone(d?.n, t?.n, d?.kind)}`}>
        <div className="meter-l">Documents: {d ? (d.kind === 'write' ? 'documents written' : 'documents read') : 'documents touched'}</div>
        <div className="meter-n">{d ? d.n : '—'}</div>
        <div className="meter-s">{d ? d.note : 'nothing run yet'}</div>
      </div>
      <AtScale last={last} />
    </div>
  )
}

export default function Ch3DocsStage() {
  const term = useDocs((s) => s.term)
  useEffect(() => () => useDocs.getState().reset(), [])
  return (
    <div className="stage c3-root">
      <div className="stage-top c3-two">
        <Tables />
        <Documents />
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters />
      </div>
    </div>
  )
}
