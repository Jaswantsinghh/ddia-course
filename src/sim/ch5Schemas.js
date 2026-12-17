// Lesson 5.3 simulator: an Avro-style encoding, where the bytes hold values only (no names, no tags).
//   writer's schema - the schema the record was encoded with
//   reader's schema - the schema the decoding code expects
// Decoding walks the bytes using the WRITER's schema, then fields are matched to the reader's
// schema by name (or alias). Reader fields with no match get their default, or decoding fails.
import { create } from 'zustand'

export const WRITER = {
  name: 'v1',
  fields: [
    { name: 'parcelId', type: 'string' },
    { name: 'weightGrams', type: 'long' },
    { name: 'stops', type: 'array' },
  ],
}
// newer code that no longer writes the weight (the writer in the "old reader, new data" case)
export const WRITER_C = { name: 'C', fields: [WRITER.fields[0], WRITER.fields[2]] }
// Each reader is a separate variant of v1 with one change, not a sequence of versions.
export const READERS = {
  same: { name: 'v1 (same as writer)', fields: WRITER.fields },
  noSchema: { name: 'a guess: weight first, as older code listed it', fields: [WRITER.fields[1], WRITER.fields[0], WRITER.fields[2]] },
  note: { name: 'A: v1 + note, default ""', fields: [...WRITER.fields, { name: 'note', type: 'string', default: '' }] },
  insured: { name: 'B: v1 + insuredPence, no default', fields: [...WRITER.fields, { name: 'insuredPence', type: 'long' }] },
  drop: { name: 'C: v1 without weightGrams', fields: WRITER_C.fields },
  alias: { name: 'D: v1 with stops renamed route', fields: [WRITER.fields[0], WRITER.fields[1], { name: 'route', type: 'array', aliases: ['stops'] }] },
  oldReader: { name: 'v1, on data written by C', fields: WRITER.fields },
}
const RECORD = { parcelId: 'PX-4471', weightGrams: 2300, stops: ['Leeds', 'York'] }

const utf8 = (s) => [...new TextEncoder().encode(s)]
function varint(n) {
  const out = []
  do { let b = n & 0x7f; n = Math.floor(n / 128); if (n) b |= 0x80; out.push(b) } while (n)
  return out
}
// Real Avro also zigzag-encodes these numbers (doubling them so negatives fit); this model keeps
// plain varints so lengths read the same as in lesson 5.2.
const long = (n) => varint(n)

// Encode with the writer's schema. Groups are labelled for the stage; the bytes carry no labels.
export function encodeAvro(schema, rec) {
  const groups = []
  for (const f of schema.fields) {
    const v = rec[f.name]
    if (f.type === 'long') groups.push({ field: f.name, kind: 'value', bytes: long(v), label: String(v) })
    if (f.type === 'string') {
      const b = utf8(v)
      groups.push({ field: f.name, kind: 'len', bytes: long(b.length), label: `${b.length} bytes` })
      groups.push({ field: f.name, kind: 'value', bytes: b, label: `"${v}"`, text: true })
    }
    if (f.type === 'array') {
      groups.push({ field: f.name, kind: 'len', bytes: long(v.length), label: `${v.length} items` })
      for (const s of v) {
        const b = utf8(s)
        groups.push({ field: f.name, kind: 'len', bytes: long(b.length), label: `${b.length} bytes` })
        groups.push({ field: f.name, kind: 'value', bytes: b, label: `"${s}"`, text: true })
      }
      groups.push({ field: f.name, kind: 'end', bytes: [0], label: 'end' })
    }
  }
  return groups
}
export const avroLen = (groups) => groups.reduce((n, g) => n + g.bytes.length, 0)

// Walk the bytes with a schema. With the wrong schema this reads nonsense, or runs off the end.
export function decodeAvro(bytes, schema) {
  let i = 0
  const readLong = () => {
    let n = 0, mul = 1, b
    do {
      if (i >= bytes.length) throw new Error('ran out of bytes')
      b = bytes[i++]; n += (b & 0x7f) * mul; mul *= 128
    } while (b & 0x80)
    return n
  }
  const readStr = () => {
    const len = readLong()
    if (len < 0 || i + len > bytes.length) throw new Error(`wanted ${len} bytes of text, only ${bytes.length - i} left`)
    const s = new TextDecoder().decode(new Uint8Array(bytes.slice(i, i + len)))
    i += len
    return s
  }
  const values = {}
  try {
    for (const f of schema.fields) {
      if (f.type === 'long') values[f.name] = readLong()
      if (f.type === 'string') values[f.name] = readStr()
      if (f.type === 'array') {
        const n = readLong(), arr = []
        if (n < 0 || n > 50) throw new Error(`read a list length of ${n}`)
        for (let k = 0; k < n; k++) arr.push(readStr())
        if (readLong() !== 0) throw new Error('list did not end where expected')
        values[f.name] = arr
      }
    }
    return { values, error: null }
  } catch (e) {
    return { values, error: e.message }
  }
}

// Match the writer's values to the reader's fields by name or alias.
export function resolve(values, writer, reader) {
  const rows = []
  let error = null
  for (const f of reader.fields) {
    const src = writer.fields.find((w) => w.name === f.name || f.aliases?.includes(w.name))
    if (src) rows.push({ name: f.name, value: values[src.name], from: src.name === f.name ? 'data' : `alias of ${src.name}` })
    else if ('default' in f) rows.push({ name: f.name, value: f.default, from: 'default' })
    else { rows.push({ name: f.name, value: null, from: 'missing' }); error ||= `${f.name}: not in the data, and no default` }
  }
  const skipped = writer.fields.filter((w) => !reader.fields.some((f) => f.name === w.name || f.aliases?.includes(w.name))).map((w) => w.name)
  return { rows, error, skipped }
}

const initial = () => ({
  groups: null,
  writerKey: 'v1',
  readerKey: null,
  result: null,          // { rows, error, skipped, raw? }
  decoding: false,
  tried: [],             // reader keys decoded so far
  failed: 0, failedKeys: [],
  term: [],
  busy: false,
})

let gen = 0
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export const useSchemas = create((set, get) => ({
  ...initial(),
  reset: () => { gen++; set(initial()) },
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  encode: () => {
    const s = get()
    if (s.busy || s.groups) return false
    const groups = encodeAvro(WRITER, RECORD)
    set({ groups })
    get().pushTerm('encode with the writer\'s schema (v1)', `${avroLen(groups)} bytes · values only: no names, no tags`)
    return true
  },

  decode: async (key) => {
    const s = get()
    if (s.busy) return false
    if (!s.groups) { get().pushTerm('decode', 'nothing to decode: encode the record first', 'warn'); return false }
    const my = ++gen
    const reader = READERS[key]
    const writer = key === 'oldReader' ? WRITER_C : WRITER
    const groups = encodeAvro(writer, RECORD)
    set({ busy: true, decoding: true, readerKey: key, result: null, writerKey: writer === WRITER_C ? 'C' : 'v1', groups })
    await wait(650)
    if (my !== gen) return
    const bytes = groups.flatMap((g) => g.bytes)
    let result
    if (key === 'noSchema') {
      // no writer's schema: the reader can only walk the bytes with its own idea of the layout
      const raw = decodeAvro(bytes, reader)
      result = { rows: reader.fields.map((f) => ({ name: f.name, value: f.name in raw.values ? raw.values[f.name] : null, from: f.name in raw.values ? 'guessed' : 'missing' })), error: raw.error, skipped: [] }
    } else {
      const { values } = decodeAvro(bytes, writer)
      result = resolve(values, writer, reader)
    }
    set((x) => ({ busy: false, decoding: false, result, tried: x.tried.includes(key) ? x.tried : [...x.tried, key], failed: result.error && !x.failedKeys.includes(key) ? x.failed + 1 : x.failed, failedKeys: result.error && !x.failedKeys.includes(key) ? [...x.failedKeys, key] : x.failedKeys }))
    const cmd = `decode with reader ${reader.name}`
    if (result.error) get().pushTerm(cmd, `failed: ${result.error}`, 'warn')
    else get().pushTerm(cmd, `ok · ${result.rows.map((r) => `${r.name} from ${r.from}`).join(' · ')}`)
    return true
  },

  seed: () => {
    gen++
    const s = initial()
    s.groups = encodeAvro(WRITER, RECORD)
    set(s)
  },
}))

if (import.meta.env?.DEV && typeof window !== 'undefined') window.__schemas = useSchemas
