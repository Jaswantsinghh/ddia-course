// Lesson 5.2 simulator: one parcel record encoded two ways.
//   JSON   - text; every record repeats every field name
//   binary - tag-based, like Protocol Buffers: each field is written as a key byte (field tag +
//            value type), then the value; numbers are varints, text is length-prefixed
// The byte counts are computed from real encodings, so the meters are exact.
import { create } from 'zustand'

export const BASE_SCHEMA = [
  { tag: 1, name: 'parcelId', type: 'string' },
  { tag: 2, name: 'weightGrams', type: 'int' },
  { tag: 3, name: 'stops', type: 'string', repeated: true },
]
const BASE_RECORD = { parcelId: 'PX-4471', weightGrams: 2300, stops: ['Leeds', 'York'] }

const utf8 = (s) => [...new TextEncoder().encode(s)]

export function varint(n) {
  const out = []
  do { let b = n & 0x7f; n = Math.floor(n / 128); if (n) b |= 0x80; out.push(b) } while (n)
  return out
}

// JSON: one cell per byte, tagged by role so the stage can mark the bytes spent on field names.
export function encodeJson(schema, rec) {
  const cells = []
  const push = (text, part, field) => { for (const b of utf8(text)) cells.push({ b, ch: String.fromCharCode(b), part, field }) }
  push('{', 'punct')
  schema.forEach((f, i) => {
    if (i) push(',', 'punct')
    push(`"${f.name}"`, 'name', f.name)
    push(':', 'punct')
    push(JSON.stringify(rec[f.name]), 'value', f.name)
  })
  push('}', 'punct')
  return cells
}

// Binary: groups of bytes (key, length, value) so the stage can label each group.
export function encodeBinary(schema, rec) {
  const groups = []
  for (const f of schema) {
    const vals = f.repeated ? rec[f.name] : [rec[f.name]]
    for (const v of vals) {
      const wire = f.type === 'int' ? 0 : 2
      groups.push({ kind: 'key', field: f.name, bytes: [(f.tag << 3) | wire], label: `tag ${f.tag} · ${f.type === 'int' ? 'number' : 'text'}` })
      if (f.type === 'int') groups.push({ kind: 'value', field: f.name, bytes: varint(v), label: `${v.toLocaleString('en-US')}` })
      else {
        const body = utf8(v)
        groups.push({ kind: 'len', field: f.name, bytes: varint(body.length), label: `${body.length} bytes` })
        groups.push({ kind: 'value', field: f.name, bytes: body, label: `"${v}"`, text: true })
      }
    }
  }
  return groups
}
export const binLen = (groups) => groups.reduce((n, g) => n + g.bytes.length, 0)

// Decode binary bytes with a schema: the decoder only sees tags, never names.
export function decodeBinary(groups, schema) {
  const out = {}
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i]
    if (g.kind !== 'key') continue
    const tag = g.bytes[0] >> 3
    const f = schema.find((x) => x.tag === tag)
    const val = groups[i + 1].kind === 'len' ? new TextDecoder().decode(new Uint8Array(groups[i + 2].bytes)) : groups[i + 1].bytes.reduceRight((n, b) => n * 128 + (b & 0x7f), 0)
    if (!f) continue
    if (f.repeated) (out[f.name] ||= []).push(val)
    else out[f.name] = val
  }
  return out
}

const initial = () => ({
  schema: BASE_SCHEMA.map((f) => ({ ...f })),
  record: { ...BASE_RECORD, stops: [...BASE_RECORD.stops] },
  json: null,            // cells, once encoded
  bin: null,             // groups, once encoded
  oldBin: null,          // bytes written by the old schema (kept for the tag-reuse step)
  cursor: null,          // { which: 'json' | 'bin', at } while bytes are being written
  weights: [],           // weights tried in the varint step
  renamed: false, renameBytesChanged: null,
  reused: false, decodedOld: null,
  term: [],
  busy: false,
})

let gen = 0
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export const useBinary = create((set, get) => ({
  ...initial(),
  reset: () => { gen++; set(initial()) },
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  // write the bytes out one by one so the learner sees how many there are
  encode: async (which) => {
    const s = get()
    if (s.busy) return false
    const my = ++gen
    const cells = which === 'json' ? encodeJson(s.schema, s.record) : encodeBinary(s.schema, s.record)
    const total = which === 'json' ? cells.length : binLen(cells)
    set({ busy: true, [which]: cells, cursor: { which, at: 0 } })
    const step = which === 'json' ? 22 : 55
    for (let i = 1; i <= total; i++) {
      await wait(step)
      if (my !== gen) return
      set({ cursor: { which, at: i } })
    }
    set({ cursor: null, busy: false })
    if (which === 'json') {
      const names = cells.filter((c) => c.part === 'name').length
      get().pushTerm('encode as JSON', `${total} bytes · ${names} of them are field names`)
    } else get().pushTerm('encode with field tags', `${total} bytes · no field names at all`)
    return true
  },

  setWeight: (w) => {
    const s = get()
    if (s.busy || !s.bin || s.renamed) return false
    const record = { ...s.record, weightGrams: w }
    const bin = encodeBinary(s.schema, record)
    const json = encodeJson(s.schema, record)
    const vb = varint(w).length
    set({ record, bin, json, weights: s.weights.includes(w) ? s.weights : [...s.weights, w] })
    get().pushTerm(`weightGrams = ${w.toLocaleString('en-US')}`, `the number takes ${vb} byte${vb > 1 ? 's' : ''} · record is ${binLen(bin)} bytes`)
    return true
  },

  rename: () => {
    const s = get()
    if (s.busy || s.renamed) return false
    const before = binLen(s.bin)
    const jsonBefore = s.json.length
    const schema = s.schema.map((f) => (f.name === 'weightGrams' ? { ...f, name: 'massGrams' } : f))
    const record = { ...s.record, massGrams: s.record.weightGrams }
    delete record.weightGrams
    const bin = encodeBinary(schema, record)
    const json = encodeJson(schema, record)
    const same = JSON.stringify(bin.map((g) => g.bytes)) === JSON.stringify(s.bin.map((g) => g.bytes))
    set({ schema, record, bin, json, renamed: true, renameBytesChanged: same ? 0 : Math.abs(binLen(bin) - before) || 1 })
    get().pushTerm('rename weightGrams → massGrams', `binary: ${same ? 'identical bytes' : 'bytes changed'} · JSON: ${jsonBefore} → ${json.length} bytes`)
    return true
  },

  // delete the weight field and hand its tag to a new field; then decode an old record
  reuseTag: () => {
    const s = get()
    if (s.busy || s.reused) return false
    const oldBin = s.bin
    const schema = [s.schema[0], { tag: 2, name: 'insuredPence', type: 'int' }, s.schema[2]]
    set({ oldBin, schema, reused: true })
    get().pushTerm('delete massGrams · add insuredPence as tag 2', 'schema saved · old records on disk are unchanged')
    return true
  },
  decodeOld: async () => {
    const s = get()
    if (s.busy) return false
    if (!s.reused) { get().pushTerm('decode an old record', 'nothing to compare yet: change the schema first', 'warn'); return false }
    const my = ++gen
    set({ busy: true, cursor: { which: 'old', at: 0 } })
    await wait(600)
    if (my !== gen) return
    const decodedOld = decodeBinary(s.oldBin, s.schema)
    set({ decodedOld, busy: false, cursor: null })
    get().pushTerm('decode an old record with the new schema', `insuredPence = ${decodedOld.insuredPence} · no error raised`, 'warn')
    return true
  },

  seed: (what) => {
    gen++
    const s = initial()
    s.json = encodeJson(s.schema, s.record)
    s.bin = encodeBinary(s.schema, s.record)
    if (what === 'renamed' || what === 'reused') {
      s.schema = s.schema.map((f) => (f.name === 'weightGrams' ? { ...f, name: 'massGrams' } : f))
      s.record = { parcelId: s.record.parcelId, massGrams: s.record.weightGrams, stops: s.record.stops }
      s.json = encodeJson(s.schema, s.record); s.bin = encodeBinary(s.schema, s.record)
      s.renamed = true; s.renameBytesChanged = 0
    }
    if (what === 'reused') {
      s.oldBin = s.bin
      s.schema = [s.schema[0], { tag: 2, name: 'insuredPence', type: 'int' }, s.schema[2]]
      s.reused = true
      s.decodedOld = decodeBinary(s.oldBin, s.schema)
    }
    set(s)
  },
}))

if (import.meta.env?.DEV && typeof window !== 'undefined') window.__binary = useBinary
