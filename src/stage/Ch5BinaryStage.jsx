// Stage for lesson 5.2: the schema (left) and the same record's bytes on disk, as JSON text and as
// a tag-based binary encoding (right). While bytes are being written, the newest byte gets the one
// glow. show.bits reveals the bits of the weight's varint; show.view === 'reuse' swaps the third
// meter for "old records misread".
import { useEffect } from 'react'
import { useBinary, binLen } from '../sim/ch5Binary'
import { Terminal } from './LogStage'
import './Stage.css'
import './Ch5Stage.css'

const hex = (b) => b.toString(16).padStart(2, '0')
const bits = (b) => b.toString(2).padStart(8, '0')

function Schema({ focus }) {
  const schema = useBinary((s) => s.schema)
  const record = useBinary((s) => s.record)
  const decodedOld = useBinary((s) => s.decodedOld)
  const reused = useBinary((s) => s.reused)
  return (
    <div className={`panel c5-schema ${focus === 'schema' ? 'is-focus' : ''}`}>
      <div className="panel-h">
        <span className="panel-t">Schema</span>
        <span className="panel-sub">each field gets a tag number</span>
      </div>
      <div className="c5-schema-b mono">
        <div className="c5-sf is-h"><span>tag</span><span>field</span><span>{reused ? 'type' : 'value'}</span></div>
        {schema.map((f) => (
          <div key={f.tag} className={`c5-sf ${f.name === 'insuredPence' ? 'is-reused' : ''}`}>
            <span className="c5-tag">{f.tag}</span>
            <span>{f.name}{f.repeated ? '[]' : ''}</span>
            <span>{reused ? (f.repeated ? 'list of text' : f.type === 'int' ? 'number' : 'text') : f.repeated ? record[f.name].join(', ') : String(record[f.name])}</span>
          </div>
        ))}
        {decodedOld && (
          <div className="c5-decoded">
            <div className="c5-decoded-h">an old record, decoded with this schema</div>
            {Object.entries(decodedOld).map(([k, v]) => (
              <div key={k} className={`c5-sf ${k === 'insuredPence' ? 'is-wrong' : ''}`}>
                <span />
                <span>{k}</span>
                <span>{Array.isArray(v) ? v.join(', ') : String(v)}{k === 'insuredPence' ? ' ← the old weight' : ''}</span>
              </div>
            ))}
          </div>
        )}
        {!decodedOld && <p className="c5-note">The schema lives in the code on both sides. Only the tag numbers travel in the bytes, so both sides must agree on what each tag means.</p>}
      </div>
    </div>
  )
}

function JsonRow() {
  const json = useBinary((s) => s.json)
  const cursor = useBinary((s) => s.cursor)
  if (!json) return null
  const upto = cursor?.which === 'json' ? cursor.at : json.length
  const names = json.filter((c) => c.part === 'name').length
  return (
    <div className="c5-enc">
      <div className="c5-enc-h"><b>JSON</b><span className="mono">text · {upto} bytes{upto === json.length ? ` · ${names} spent on field names` : ''}</span></div>
      <div className="c5-cells mono">
        {json.slice(0, upto).map((c, i) => (
          <i key={i} className={`c5-cell is-${c.part} ${cursor?.which === 'json' && i === upto - 1 ? 'is-now' : ''}`}>{c.ch}</i>
        ))}
      </div>
    </div>
  )
}

// "1111100 = 124, 0010001 = 17 → 124 + 17×128 = 2300" (lowest 7-bit group comes first)
function varintSum(bytes) {
  const parts = bytes.map((b) => b & 0x7f)
  const each = bytes.map((b) => `${bits(b).slice(1)} = ${b & 0x7f}`).join(', ')
  if (parts.length === 1) return each
  const sum = parts.map((p, i) => (i === 0 ? `${p}` : `${p}×${(128 ** i).toLocaleString('en-US')}`)).join(' + ')
  const total = parts.reduce((n, p, i) => n + p * 128 ** i, 0)
  return `${each} → ${sum} = ${total.toLocaleString('en-US')}`
}

function BinRow({ showBits }) {
  const bin = useBinary((s) => s.bin)
  const cursor = useBinary((s) => s.cursor)
  const renamed = useBinary((s) => s.renamed)
  const reused = useBinary((s) => s.reused)
  if (!bin) return null
  const total = binLen(bin)
  const upto = cursor?.which === 'bin' ? cursor.at : total
  const starts = bin.reduce((acc, g, i) => [...acc, i ? acc[i - 1] + bin[i - 1].bytes.length : 0], [])
  // key + length + value form one item that never breaks across lines
  const items = []
  bin.forEach((g, gi) => { if (g.kind === 'key') items.push([]); items[items.length - 1].push(gi) })
  return (
    <div className="c5-enc">
      <div className="c5-enc-h"><b>Field tags</b><span className="mono">binary · {upto} bytes{renamed ? ' · identical after the rename' : ''}</span></div>
      <div className="c5-groups mono">
        {items.map((idx) => {
          if (starts[idx[0]] >= upto) return null
          const tag = bin[idx[0]].bytes[0] >> 3
          return (
            <div key={idx[0]} className={`c5-item ${reused && tag === 2 ? 'is-reused' : ''}`}>
              {idx.map((gi) => {
                const g = bin[gi]
                const start = starts[gi]
                if (start >= upto) return null
                const shown = g.bytes.slice(0, upto - start)
                const isWeight = g.kind === 'value' && !g.text && showBits
                return (
                  <div key={gi} className={`c5-group is-${g.kind} ${isWeight ? 'is-varint' : ''}`}>
                    <div className="c5-gbytes">
                      {shown.map((b, i) => (
                        <i key={i} className={`c5-cell ${cursor?.which === 'bin' && start + i === upto - 1 ? 'is-now' : ''}`}>{g.text ? String.fromCharCode(b) : hex(b)}</i>
                      ))}
                    </div>
                    <small>{g.label}</small>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
      {showBits && (() => {
        const w = bin.find((g) => g.kind === 'value' && !g.text)
        return (
          <div className="c5-varint mono">
            <div className="c5-bits">{w.bytes.map((b, i) => <span key={i}><b>{bits(b)[0]}</b>{bits(b).slice(1)}</span>)}<em>the weight's bytes, in bits · bold = "another byte follows"</em></div>
            <div className="c5-sum">{varintSum(w.bytes)}</div>
          </div>
        )
      })()}
    </div>
  )
}

function Bytes({ showBits, focus }) {
  const json = useBinary((s) => s.json)
  const bin = useBinary((s) => s.bin)
  return (
    <div className={`panel c5-bytes ${focus === 'bytes' ? 'is-focus' : ''}`}>
      <div className="panel-h">
        <span className="chip chip-amber">DISK</span>
        <span className="panel-t">The same record, as bytes</span>
        <span className="panel-sub">one cell = one byte</span>
      </div>
      <div className="c5-bytes-b">
        {!json && !bin && (
          <div className="c5-empty">
            <code>nothing encoded yet</code>
            A disk or a network only carries bytes. Encode the record to see how many it takes.
          </div>
        )}
        <JsonRow />
        <BinRow showBits={showBits} />
      </div>
    </div>
  )
}

function Meters({ view }) {
  const json = useBinary((s) => s.json)
  const bin = useBinary((s) => s.bin)
  const cursor = useBinary((s) => s.cursor)
  const decodedOld = useBinary((s) => s.decodedOld)
  const jsonDone = json && cursor?.which !== 'json'
  const binDone = bin && cursor?.which !== 'bin'
  const jl = json?.length, bl = bin && binLen(bin)
  return (
    <div className="meters">
      <div className="meter">
        <div className="meter-l">JSON size</div>
        <div className="meter-n">{jsonDone ? jl : '—'}{jsonDone && <small> bytes</small>}</div>
        <div className="meter-s">{jsonDone ? 'names + values, as text' : 'not encoded yet'}</div>
      </div>
      <div className={`meter ${binDone ? 'is-fast' : ''}`}>
        <div className="meter-l">Binary size</div>
        <div className="meter-n">{binDone ? bl : '—'}{binDone && <small> bytes</small>}</div>
        <div className="meter-s">{binDone ? 'tags + values' : 'not encoded yet'}</div>
      </div>
      {view === 'reuse' ? (
        <div className={`meter ${decodedOld ? 'is-cost' : ''}`}>
          <div className="meter-l">Old records misread</div>
          <div className="meter-n">{decodedOld ? 'all' : '—'}</div>
          <div className="meter-s">{decodedOld ? 'every record written before the change · no error' : 'decode an old record to see'}</div>
        </div>
      ) : (
        <div className="meter">
          <div className="meter-l">Binary is smaller by</div>
          <div className="meter-n">{jsonDone && binDone ? Math.round((1 - bl / jl) * 100) : '—'}{jsonDone && binDone && <small> %</small>}</div>
          <div className="meter-s">{jsonDone && binDone ? `${jl - bl} bytes saved per record` : 'encode both to compare'}</div>
        </div>
      )}
    </div>
  )
}

export default function Ch5BinaryStage({ show = {} }) {
  const term = useBinary((s) => s.term)
  useEffect(() => () => useBinary.getState().reset(), [])
  return (
    <div className={`stage c5-root ${show.focus ? 'has-focus' : ''}`}>
      <div className="stage-top c5-bin-top">
        <Schema focus={show.focus} />
        <Bytes showBits={!!show.bits} focus={show.focus} />
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters view={show.view} />
      </div>
    </div>
  )
}
