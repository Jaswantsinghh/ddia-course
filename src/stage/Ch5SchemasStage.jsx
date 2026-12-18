// Stage for lesson 5.3: the writer's schema (left), the bytes with no names or tags (middle, DISK),
// and the reader's schema with where each field's value came from (right). While decoding, the
// bytes get the one glow. show.view === 'where' swaps the top for three ways a reader can learn
// the writer's schema.
import { useEffect } from 'react'
import { useSchemas, WRITER, WRITER_V2, READERS, SHORT, avroLen } from '../sim/ch5Schemas'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch5Stage.css'

const hex = (b) => b.toString(16).padStart(2, '0')
const fmtVal = (v, from) => (v == null ? (from === 'default' ? 'null' : '—') : Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? `"${v}"` : String(v))
const ORD = ['1st', '2nd', '3rd', '4th']
const printable = (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : null)

function Writer({ focus }) {
  const wk = useSchemas((s) => s.writerKey)
  const encoded = useSchemas((s) => !!s.groups)
  const writer = wk === 'v2' ? WRITER_V2 : WRITER
  return (
    <div className={`panel c5-wr ${focus === 'writer' ? 'is-focus' : ''}`}>
      <div className="panel-h">
        <span className="panel-t">Writer's schema</span>
        <span className="panel-sub">used to encode · {wk === 'v2' ? 'v2 (newer code), no weight' : 'v1'}</span>
      </div>
      <div className="c5-schema-b mono">
        <div className="c5-sf is-h c5-sf-3"><span>order</span><span>field</span><span>type</span></div>
        {writer.fields.map((f, i) => (
          <div key={f.name} className="c5-sf c5-sf-3"><span className="c5-tag">{ORD[i]}</span><span>{f.name}</span><span>{f.type === 'array' ? 'list of text' : f.type === 'long' ? 'number' : 'text'}</span></div>
        ))}
        {/* once the bytes are on screen they make this point themselves; the space goes to them */}
        {!encoded && <p className="c5-note">No field names or tags are written to the bytes. Values follow each other in exactly this order.</p>}
      </div>
    </div>
  )
}

// What the guess took each span of bytes to be, in its own words.
function guessLabel(t, bytes) {
  if (t.what === 'overrun') return `text: wanted ${t.want} bytes, only ${t.left} left`
  if (t.what === 'length') {
    const ch = printable(bytes[t.at])
    return <>length = {t.value}<br />{ch ? `(it's "${ch}")` : 'of text'}</>
  }
  if (t.what === 'text') return `"${t.value}"`
  return <>{t.field} = {t.value}<br />(guessed)</>
}

// on a short stage the bytes panel scrolls: bring the overrun (the payoff) into view
const toEnd = (el) => { const box = el?.closest('.c5-groups'); if (box) box.scrollTop = box.scrollHeight }

function GuessBytes({ bytes, trace, cursor, walking }) {
  const seen = cursor ?? bytes.length
  return (
    <div className="c5-groups c5-groups-col c5-guess mono">
      {trace.map((t, ti) => {
        const over = t.what === 'overrun'
        return (
          <div key={ti} className={`c5-group is-guessed ${over ? 'is-overrun' : ''}`}>
            {over && seen > t.at && <small>{guessLabel(t, bytes)}</small>}
            <div className="c5-gbytes">
              {bytes.slice(t.at, t.at + t.len).map((b, i) => {
                const at = t.at + i
                return <i key={i} className={`c5-cell ${at >= seen ? 'is-unread' : ''} ${walking && at === seen - 1 ? 'is-scan' : ''}`}>{printable(b) && t.what !== 'number' && t.what !== 'length' ? printable(b) : hex(b)}</i>
              })}
              {/* the text it wanted runs past the last byte, and past the panel's edge */}
              {over && !walking && <span className="c5-overrun" ref={toEnd}>→ {t.want - t.left} more bytes wanted · there are none</span>}
            </div>
            {!over && seen > t.at && <small>{guessLabel(t, bytes)}</small>}
          </div>
        )
      })}
    </div>
  )
}

function Bytes({ focus }) {
  const groups = useSchemas((s) => s.groups)
  const decoding = useSchemas((s) => s.decoding)
  const cursor = useSchemas((s) => s.cursor)
  const key = useSchemas((s) => s.readerKey)
  const result = useSchemas((s) => s.result)
  const guess = key === 'noSchema' && result?.trace
  const total = groups ? avroLen(groups) : 0
  const upto = !guess && cursor != null ? cursor : total
  const starts = groups ? groups.reduce((acc, g, i) => [...acc, i ? acc[i - 1] + groups[i - 1].bytes.length : 0], []) : []
  return (
    <div className={`panel c5-av ${decoding ? 'is-reading' : ''} ${focus === 'bytes' ? 'is-focus' : ''}`}>
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span>
        <span className="panel-t">The bytes</span>
        <span className="panel-sub">{!groups ? 'not encoded yet' : guess ? `${total} bytes · labelled as the guess reads them` : `${upto} bytes · values only`}</span>
      </div>
      {!groups && (
        <div className="c5-empty">
          <code>nothing encoded yet</code>
          Encode the parcel with the writer's schema to see its bytes.
        </div>
      )}
      {groups && guess && <GuessBytes bytes={groups.flatMap((g) => g.bytes)} trace={result.trace} cursor={cursor} walking={!!result.walking} />}
      {groups && !guess && (
        <div className="c5-groups c5-groups-col mono">
          {groups.map((g, gi) => {
            if (starts[gi] >= upto) return null
            const shown = g.bytes.slice(0, upto - starts[gi])
            return (
              <div key={gi} className={`c5-group is-${g.kind}`}>
                <div className="c5-gbytes">{shown.map((b, i) => <i key={i} className={`c5-cell ${cursor != null && starts[gi] + i === upto - 1 ? 'is-now' : ''}`}>{g.text ? String.fromCharCode(b) : hex(b)}</i>)}</div>
                <small>{g.label}</small>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Ledger({ focus }) {
  const ledger = useSchemas((s) => s.ledger)
  if (!ledger.length) return null
  return (
    <div className={`c5-ledger ${focus === 'ledger' ? 'is-focus' : ''}`}>
      <div className="c5-decoded-h">readers tried so far</div>
      {ledger.map((l) => (
        <div key={l.key} className={`c5-lrow ${l.ok ? 'is-ok' : 'is-bad'}`}>
          <span>{SHORT[l.key]}</span><span>{l.what}</span><b>{l.ok ? 'decoded' : 'failed'}</b>
        </div>
      ))}
    </div>
  )
}

function Reader({ focus }) {
  const key = useSchemas((s) => s.readerKey)
  const result = useSchemas((s) => s.result)
  const decoding = useSchemas((s) => s.decoding)
  const reader = key && READERS[key]
  return (
    <div className={`panel c5-rd ${focus === 'reader' || focus === 'ledger' ? 'is-focus' : ''}`}>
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
            const row = decoding ? null : result?.rows[i]
            return (
              <div key={f.name} className={`c5-sf c5-sf-3 ${row?.from === 'missing' ? 'is-wrong' : ''} ${row?.from === 'guessed' ? 'is-guess' : ''}`}>
                <span>{f.name}</span>
                <span>{decoding ? '…' : fmtVal(row?.value, row?.from)}</span>
                <span className={`c5-from is-${row?.from?.split(' ')[0]}`}>{decoding ? '' : row?.from === 'missing' ? 'nowhere' : row?.from}</span>
              </div>
            )
          })}
          {!decoding && result?.skipped?.length > 0 && <p className="c5-note">In the data but not wanted, so skipped: <b>{result.skipped.join(', ')}</b></p>}
          {!decoding && result && (
            <div className={`c5-verdict ${result.error ? 'is-bad' : 'is-ok'}`}>
              {result.error ? `decoding failed: ${result.error}` : 'decoded'}
            </div>
          )}
          <Ledger focus={focus} />
        </div>
      )}
    </div>
  )
}

// Where does the reader get the writer's schema? Each card comes alive when its action runs.
function Where() {
  const w = useSchemas((s) => s.where)
  return (
    <div className="c5-where">
      <div className={`panel c5-wcard ${w.file ? 'is-on' : ''}`}>
        <div className="panel-h"><span className="panel-t">A big file of records</span></div>
        <p>The writer's schema is written once, at the start of the file.</p>
        {w.file > 0 && (
          <div className="c5-wviz mono">
            <div className="c5-wrow is-schema">header · writer's schema v1</div>
            <div className="c5-wstack">{Array.from({ length: Math.min(6, w.file) }, (_, i) => <i key={i} />)}</div>
            <div className="c5-wrow">{w.file.toLocaleString('en-US')} record{w.file > 1 ? 's' : ''} · no schema inside</div>
          </div>
        )}
      </div>
      <div className={`panel c5-wcard ${w.db ? 'is-on' : ''}`}>
        <div className="panel-h"><span className="panel-t">A database, one row at a time</span></div>
        <p>Rows written years apart use different schemas. Each row stores only a version number; a <b>schema registry</b> (a small table of every schema version) holds the schemas.</p>
        {w.db && (
          <div className="c5-wviz mono">
            <div className="c5-wrow"><span className="c5-wver">v4</span> 25 bytes · PX-4471</div>
            <div className="c5-wlink">looks up v4</div>
            <div className="c5-wrow is-schema">registry · v4 → parcelId, weightGrams, stops</div>
          </div>
        )}
      </div>
      <div className={`panel c5-wcard ${w.conn ? 'is-on' : ''}`}>
        <div className="panel-h"><span className="panel-t">Two services talking</span></div>
        <p>When the connection opens, both sides agree on a schema version, then use it for the whole conversation.</p>
        {w.conn && (
          <div className="c5-wviz mono">
            <div className="c5-wrow is-schema">hello: I speak v4 → ok, v4</div>
            <div className="c5-wrow">message · message · message</div>
            <div className="c5-wrow c5-dim">no schema in any message</div>
          </div>
        )}
      </div>
    </div>
  )
}

function Meters({ view }) {
  const groups = useSchemas((s) => s.groups)
  const cursor = useSchemas((s) => s.cursor)
  const wk = useSchemas((s) => s.writerKey)
  const key = useSchemas((s) => s.readerKey)
  const result = useSchemas((s) => s.result)
  const tried = useSchemas((s) => s.tried)
  const failed = useSchemas((s) => s.failed)
  const where = useSchemas((s) => s.where)
  if (view === 'where') {
    const records = where.file + (where.db ? 1 : 0) + (where.conn ? 3 : 0)
    const copies = (where.file ? 1 : 0) + (where.db ? 1 : 0) + (where.conn ? 1 : 0)
    return (
      <div className="meters">
        <div className="meter">
          <div className="meter-l">Records written</div>
          <div className="meter-n">{records ? records.toLocaleString('en-US') : '—'}</div>
          <div className="meter-s">{records ? 'file records, rows and messages' : 'nothing written yet'}</div>
        </div>
        <div className="meter">
          <div className="meter-l">Copies of the schema sent</div>
          <div className="meter-n">{copies || '—'}</div>
          <div className="meter-s">{copies ? 'once per file, version or connection' : 'nothing written yet'}</div>
        </div>
        <div className="meter">
          <div className="meter-l">Ways tried</div>
          <div className="meter-n">{copies || '—'}{copies ? <small> / 3</small> : null}</div>
          <div className="meter-s">{copies === 3 ? 'all three' : 'file · database · connection'}</div>
        </div>
      </div>
    )
  }
  const encoded = groups && cursor == null
  const real = tried.filter((k) => k !== 'noSchema').length
  const showRes = result && !result.walking && key !== 'noSchema'
  const matched = showRes ? result.rows.filter((r) => r.from === 'data' || r.from.startsWith('alias')).length : null
  return (
    <div className="meters">
      <div className="meter">
        <div className="meter-l">Size without tags</div>
        <div className="meter-n">{encoded ? avroLen(groups) : '—'}{encoded && <small> bytes</small>}</div>
        <div className="meter-s">{!encoded ? 'not encoded yet' : wk === 'v2' ? 'v2 record, without the weight' : 'vs 25 with tags (5.2) · 66 as JSON'}</div>
      </div>
      <div className="meter">
        <div className="meter-l">Fields matched by name</div>
        <div className="meter-n">{matched ?? '—'}</div>
        <div className="meter-s">{showRes ? `of ${result.rows.length} the reader wants` : key === 'noSchema' ? 'a guess matches by position' : 'nothing decoded yet'}</div>
      </div>
      <div className={`meter ${showRes && result.error ? 'is-cost' : ''}`}>
        <div className="meter-l">Readers that failed</div>
        <div className="meter-n">{real ? failed : '—'}{real ? <small> / {real}</small> : null}</div>
        <div className="meter-s">{real ? 'readers using the writer\'s schema' : 'no reader tried yet'}</div>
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
        <Meters view={show.view} />
      </div>
    </div>
  )
}
