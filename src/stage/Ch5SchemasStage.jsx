// Stage for lesson 5.3: the writer's schema (left), the bytes with no names or tags (middle, DISK),
// and the reader's schema with where each field's value came from (right). While decoding, the
// bytes get the one glow. show.view === 'where' swaps the top for three ways a reader can learn
// the writer's schema.
import { useEffect } from 'react'
import { useSchemas, WRITER, WRITER_C, READERS, avroLen } from '../sim/ch5Schemas'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch5Stage.css'

const hex = (b) => b.toString(16).padStart(2, '0')
const fmtVal = (v) => (v == null ? '—' : Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? `"${v}"` : String(v))
const ORD = ['1st', '2nd', '3rd', '4th']

function Writer({ focus }) {
  const wk = useSchemas((s) => s.writerKey)
  const writer = wk === 'C' ? WRITER_C : WRITER
  return (
    <div className={`panel c5-wr ${focus === 'writer' ? 'is-focus' : ''}`}>
      <div className="panel-h">
        <span className="panel-t">Writer's schema</span>
        <span className="panel-sub">used to encode · {wk === 'C' ? 'newer code (C), no weight' : 'v1'}</span>
      </div>
      <div className="c5-schema-b mono">
        <div className="c5-sf is-h c5-sf-3"><span>order</span><span>field</span><span>type</span></div>
        {writer.fields.map((f, i) => (
          <div key={f.name} className="c5-sf c5-sf-3"><span className="c5-tag">{ORD[i]}</span><span>{f.name}</span><span>{f.type === 'array' ? 'list of text' : f.type === 'long' ? 'number' : 'text'}</span></div>
        ))}
        <p className="c5-note">No field names or tags are written to the bytes. Values follow each other in exactly this order.</p>
      </div>
    </div>
  )
}

function Bytes({ focus }) {
  const groups = useSchemas((s) => s.groups)
  const decoding = useSchemas((s) => s.decoding)
  return (
    <div className={`panel c5-av ${decoding ? 'is-reading' : ''} ${focus === 'bytes' ? 'is-focus' : ''}`}>
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span>
        <span className="panel-t">The bytes</span>
        <span className="panel-sub">{groups ? `${avroLen(groups)} bytes · values only` : 'not encoded yet'}</span>
      </div>
      {!groups && (
        <div className="c5-empty">
          <code>nothing encoded yet</code>
          Encode the parcel with the writer's schema to see its bytes.
        </div>
      )}
      {groups && (
        <div className="c5-groups c5-groups-col mono">
          {groups.map((g, gi) => (
            <div key={gi} className={`c5-group is-${g.kind}`}>
              <div className="c5-gbytes">{g.bytes.map((b, i) => <i key={i} className="c5-cell">{g.text ? String.fromCharCode(b) : hex(b)}</i>)}</div>
              <small>{g.label}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Reader({ focus }) {
  const key = useSchemas((s) => s.readerKey)
  const result = useSchemas((s) => s.result)
  const decoding = useSchemas((s) => s.decoding)
  const reader = key && READERS[key]
  return (
    <div className={`panel c5-rd ${focus === 'reader' ? 'is-focus' : ''}`}>
      <div className="panel-h">
        <span className="panel-t">Reader's schema</span>
        <span className="panel-sub">{reader ? reader.name : 'what the decoding code expects'}</span>
      </div>
      {!reader && (
        <div className="c5-schema-b mono">
          <div className="c5-sf is-h c5-sf-3"><span>field</span><span>value</span><span>came from</span></div>
          {WRITER.fields.map((f) => <div key={f.name} className="c5-slot c5-sf-3"><span>{f.name}?</span><span>not decoded</span><span /></div>)}
          <p className="c5-note">Decode the bytes and each field the reader wants shows where its value came from.</p>
        </div>
      )}
      {reader && (
        <div className="c5-schema-b mono">
          <div className="c5-sf is-h c5-sf-3"><span>field</span><span>value</span><span>came from</span></div>
          {reader.fields.map((f, i) => {
            const row = result?.rows[i]
            return (
              <div key={f.name} className={`c5-sf c5-sf-3 ${row?.from === 'missing' ? 'is-wrong' : ''} ${row?.from === 'guessed' ? 'is-guess' : ''}`}>
                <span>{f.name}</span>
                <span>{decoding ? '…' : fmtVal(row?.value)}</span>
                <span className={`c5-from is-${row?.from?.split(' ')[0]}`}>{decoding ? '' : row?.from === 'missing' ? 'nowhere' : row?.from}</span>
              </div>
            )
          })}
          {result?.skipped?.length > 0 && <p className="c5-note">In the data but not wanted, so skipped: <b>{result.skipped.join(', ')}</b></p>}
          {result && (
            <div className={`c5-verdict ${result.error ? 'is-bad' : 'is-ok'}`}>
              {result.error ? `decoding failed: ${result.error}` : 'decoded'}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const WHERE = [
  { t: 'A big file of records', d: 'Write the writer\'s schema once at the start of the file. A million records share one copy.', ex: 'header: schema v1 → record, record, record…' },
  { t: 'A database, one row at a time', d: 'Rows written years apart use different schemas. Each row stores just a version number, and a schema registry (a small table of every schema version, by number) holds the schemas.', ex: 'row: [v1] 23 bytes · row: [v4] 25 bytes' },
  { t: 'Two services talking', d: 'When the connection opens, both sides agree which schema version to use, then use it for the whole conversation.', ex: 'hello: I speak v4 → ok, v4' },
]
function Where() {
  return (
    <div className="c5-where">
      {WHERE.map((w) => (
        <div key={w.t} className="panel c5-wcard">
          <div className="panel-h"><span className="panel-t">{w.t}</span></div>
          <p>{w.d}</p>
          <code className="mono">{w.ex}</code>
        </div>
      ))}
    </div>
  )
}

function Meters() {
  const groups = useSchemas((s) => s.groups)
  const wk = useSchemas((s) => s.writerKey)
  const result = useSchemas((s) => s.result)
  const tried = useSchemas((s) => s.tried)
  const failed = useSchemas((s) => s.failed)
  const matched = result ? result.rows.filter((r) => r.from === 'data' || r.from.startsWith('alias')).length : null
  return (
    <div className="meters">
      <div className="meter">
        <div className="meter-l">Size without tags</div>
        <div className="meter-n">{groups ? avroLen(groups) : '—'}{groups && <small> bytes</small>}</div>
        <div className="meter-s">{!groups ? 'not encoded yet' : wk === 'C' ? 'newer record, without the weight' : 'vs 25 with tags (5.2) · 66 as JSON'}</div>
      </div>
      <div className="meter">
        <div className="meter-l">Fields matched by name</div>
        <div className="meter-n">{matched ?? '—'}</div>
        <div className="meter-s">{result ? `of ${result.rows.length} the reader wants` : 'nothing decoded yet'}</div>
      </div>
      <div className={`meter ${result?.error ? 'is-cost' : ''}`}>
        <div className="meter-l">Decodes that failed</div>
        <div className="meter-n">{tried.length ? failed : '—'}</div>
        <div className="meter-s">{!tried.length ? 'nothing decoded yet' : `out of ${tried.length} reader${tried.length > 1 ? 's' : ''} tried`}</div>
      </div>
    </div>
  )
}

export default function Ch5SchemasStage({ show = {} }) {
  const term = useSchemas((s) => s.term)
  useEffect(() => () => useSchemas.getState().reset(), [])
  return (
    <div className={`stage c5-root ${show.focus ? 'has-focus' : ''}`}>
      {show.view === 'where' ? <Where /> : (
        <div className="stage-top c5-sch-top">
          <Writer focus={show.focus} />
          <Bytes focus={show.focus} />
          <Reader focus={show.focus} />
        </div>
      )}
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters />
      </div>
    </div>
  )
}
