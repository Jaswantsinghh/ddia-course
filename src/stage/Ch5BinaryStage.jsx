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

const fmt = (v) => (Array.isArray(v) ? v.join(', ') : typeof v === 'number' ? v.toLocaleString('en-US') : String(v))

function Schema({ focus }) {
  const schema = useBinary((s) => s.schema)
  const record = useBinary((s) => s.record)
  const decodedOld = useBinary((s) => s.decodedOld)
  const reused = useBinary((s) => s.reused)
  const resolved = useBinary((s) => s.resolved)
  const [first, ...rest] = decodedOld || []
  return (
    <div className={`panel c5-schema ${focus === 'schema' ? 'is-focus' : ''}`}>
      <div className="panel-h">
        <span className="panel-t">Schema</span>
        <span className="panel-sub">each field gets a tag number</span>
      </div>
      <div className="c5-schema-b mono">
        <div className="c5-sf is-h"><span>tag</span><span>field</span><span>{reused ? 'type' : 'value'}</span></div>
        {schema.map((f) => (
          <div key={f.tag} className={`c5-sf ${f.name === 'insuredPence' && !resolved ? 'is-reused' : ''} ${f.reserved ? 'is-reserved' : ''}`}>
            <span className="c5-tag">{f.tag}</span>
            <span>{f.reserved ? <s>{f.name}</s> : f.name}{f.repeated ? '[]' : ''}</span>
            <span>{f.reserved ? 'reserved' : reused ? (f.repeated ? 'list of text' : f.type === 'int' ? 'number' : 'text') : f.repeated ? record[f.name].join(', ') : String(record[f.name])}</span>
          </div>
        ))}
        {first && (
          <div className="c5-decoded">
            <div className="c5-decoded-h">{resolved ? 'last year\'s records, decoded with the fixed schema' : 'last year\'s records, decoded with this schema'}</div>
            {Object.entries(first).map(([k, v]) => (
              <div key={k} className={`c5-sf c5-sf-dec ${k === 'insuredPence' ? 'is-wrong' : ''}`}>
                <span />
                <span>{k}</span>
                <span>{fmt(v)}{k === 'insuredPence' && <small>← the old weight, in grams</small>}</span>
              </div>
            ))}
            {resolved && <div className="c5-sf c5-sf-dec is-fine"><span /><span>insuredPence</span><span>not set<small>old records never had it</small></span></div>}
            {rest.length > 0 && (
              <p className="c5-note">{resolved
                ? <>The other {rest.length} old records decode the same way: tag 2 is skipped, nothing is misread.</>
                : <>{rest.length} more old records: insuredPence = {rest.map((d, i) => <b key={i}>{i ? ', ' : ''}{fmt(d.insuredPence)}</b>)}, each really a weight in grams.</>}</p>
            )}
          </div>
        )}
        {!first && <p className="c5-note">The schema lives in the code on both sides. Only the tag numbers travel in the bytes, so both sides must agree on what each tag means.</p>}
      </div>
    </div>
  )
}

// consecutive bytes of one field name or value form a token that never breaks across lines
function tokens(cells) {
  const out = []
  cells.forEach((c, i) => {
    const last = out[out.length - 1]
    if (last && c.part !== 'punct' && last.part === c.part && last.field === c.field) last.cells.push([c, i])
    else out.push({ part: c.part, field: c.field, cells: [[c, i]] })
  })
  return out
}

function JsonCells({ cells, upto, cursorOn, missing }) {
  return (
    <div className="c5-cells mono">
      {tokens(cells.slice(0, upto)).map((t, ti) => (
        <span key={ti} className={`c5-tok ${missing && t.part === 'name' && t.field === missing ? 'is-missing' : ''}`}>
          {t.cells.map(([c, i]) => <i key={i} className={`c5-cell is-${c.part} ${cursorOn && i === upto - 1 ? 'is-now' : ''}`}>{c.ch}</i>)}
        </span>
      ))}
    </div>
  )
}

function JsonRow({ compact }) {
  const json = useBinary((s) => s.json)
  const oldJson = useBinary((s) => s.oldJson)
  const cursor = useBinary((s) => s.cursor)
  if (!json) return null
  const upto = cursor?.which === 'json' ? cursor.at : json.length
  const names = json.filter((c) => c.part === 'name').length
  return (
    <div className={`c5-enc ${oldJson || compact ? 'is-compact' : ''}`}>
      <div className="c5-enc-h"><b>JSON</b><span className="mono">text · {upto} bytes{upto === json.length ? ` · ${names} spent on field names` : ''}</span></div>
      <JsonCells cells={json} upto={upto} cursorOn={cursor?.which === 'json'} />
      {oldJson && (
        <div className="c5-oldrow">
          <div className="c5-enc-h"><span className="mono">a record written last year, still on disk</span></div>
          <JsonCells cells={oldJson} upto={oldJson.length} missing="weightGrams" />
          <div className="c5-miss mono">new code looks for <b>"massGrams"</b>: not found in this record</div>
        </div>
      )}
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

function BinRow({ showBits, showHex }) {
  const bin = useBinary((s) => s.bin)
  const cursor = useBinary((s) => s.cursor)
  const renamed = useBinary((s) => s.renamed)
  const changed = useBinary((s) => s.renameBytesChanged)
  const flash = useBinary((s) => s.renameFlash)
  const reused = useBinary((s) => s.reused)
  const resolved = useBinary((s) => s.resolved)
  const weight = useBinary((s) => s.record.weightGrams)
  if (!bin) return null
  const total = binLen(bin)
  const upto = cursor?.which === 'bin' ? cursor.at : total
  const starts = bin.reduce((acc, g, i) => [...acc, i ? acc[i - 1] + bin[i - 1].bytes.length : 0], [])
  // key + length + value form one item that never breaks across lines
  const items = []
  bin.forEach((g, gi) => { if (g.kind === 'key') items.push([]); items[items.length - 1].push(gi) })
  return (
    <div className="c5-enc">
      <div className="c5-enc-h"><b>Field tags</b><span className="mono">binary · {upto} bytes</span>{renamed && !reused && <span className={`mono c5-same ${flash ? 'is-flash' : ''}`}>{changed === 0 ? '0 bytes changed by the rename' : 'changed by the rename'}</span>}</div>
      <div className="c5-groups mono">
        {items.map((idx) => {
          if (starts[idx[0]] >= upto) return null
          const tag = bin[idx[0]].bytes[0] >> 3
          return (
            <div key={idx[0]} className={`c5-item ${reused && !resolved && tag === 2 ? 'is-reused' : ''} ${flash && tag === 2 ? 'is-flash' : ''}`}>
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
                    <small>{g.text ? g.label : <>{g.label}{g.sub && <><br />{g.sub}</>}</>}</small>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
      {showHex && upto === total && (
        <div className="c5-callout mono"><b>0a</b> is shown in hex (base 16, 00 to ff). It packs tag 1 and the kind "text" into one byte: it isn't tag 10.</div>
      )}
      {showBits && (() => {
        const w = bin.find((g) => g.kind === 'value' && !g.text)
        return (
          <div className="c5-varint mono">
            <div className="c5-vh">weightGrams is now <b>{weight?.toLocaleString('en-US')}</b> · {w.bytes.length} byte{w.bytes.length > 1 ? 's' : ''}</div>
            <div className="c5-bits">{w.bytes.map((b, i) => <span key={i}><i>byte {i + 1}</i><b>{bits(b)[0]}</b>{bits(b).slice(1)}</span>)}</div>
            <div className="c5-legend">first bit: 1 = another byte follows · 0 = last byte</div>
            <div className="c5-sum">{varintSum(w.bytes)}</div>
          </div>
        )
      })()}
    </div>
  )
}

function Bytes({ showBits, showHex, focus }) {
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
        <JsonRow compact={showBits} />
        <BinRow showBits={showBits} showHex={showHex} />
      </div>
    </div>
  )
}

function Meters({ view }) {
  const json = useBinary((s) => s.json)
  const bin = useBinary((s) => s.bin)
  const cursor = useBinary((s) => s.cursor)
  const decodedOld = useBinary((s) => s.decodedOld)
  const resolved = useBinary((s) => s.resolved)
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
        <div className={`meter ${resolved ? 'is-ok' : decodedOld ? 'is-cost' : ''}`}>
          <div className="meter-l">Old records misread</div>
          <div className="meter-n">{decodedOld ? (resolved ? 0 : decodedOld.length) : '—'}{decodedOld && <small> / {decodedOld.length}</small>}</div>
          <div className="meter-s">{resolved ? 'tag 2 reserved · nothing misread' : decodedOld ? 'decoded with no error · all wrong' : 'decode old records to see'}</div>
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
        <Bytes showBits={!!show.bits} showHex={!!show.hex} focus={show.focus} />
      </div>
      <div className="stage-bottom">
        <Terminal term={term} />
        <Meters view={show.view} />
      </div>
    </div>
  )
}
