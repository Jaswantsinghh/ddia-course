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
// newer code that no longer writes the weight (the writer in the "old code, newer data" case)
export const WRITER_V2 = { name: 'v2', fields: [WRITER.fields[0], WRITER.fields[2]] }
// Each reader is a separate variant of v1 with one change, not a sequence of versions.
export const READERS = {
  same: { name: 'v1 (same as writer)', fields: WRITER.fields },
  noSchema: { name: 'a guess: weight first, as older code listed it', fields: [WRITER.fields[1], WRITER.fields[0], WRITER.fields[2]] },
  note: { name: 'A: v1 + note, default ""', fields: [...WRITER.fields, { name: 'note', type: 'string', default: '' }] },
  insured: { name: 'B: v1 + insuredPence, no default', fields: [...WRITER.fields, { name: 'insuredPence', type: 'long' }] },
  drop: { name: 'C: v1 without weightGrams', fields: WRITER_V2.fields },
  alias: { name: 'D: v1 with stops renamed route', fields: [WRITER.fields[0], WRITER.fields[1], { name: 'route', type: 'array', aliases: ['stops'] }] },
  oldReader: { name: 'v1, reading v2 data', fields: WRITER.fields },
  // the fix for the case above: v1 with a default for the weight (shown on the done screen)
  fixed: { name: 'v1 + a default for weightGrams, reading v2 data', fields: [WRITER.fields[0], { ...WRITER.fields[1], default: null }, WRITER.fields[2]] },
}
// short names for the ledger of readers tried
export const SHORT = { noSchema: 'guess · weight first', note: 'A · + note', insured: 'B · + insuredPence', drop: 'C · − weightGrams', alias: 'D · stops → route', oldReader: 'v1 · v2 data', fixed: 'v1 + default · v2 data' }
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
// If a trace array is given, every read is logged as a span of bytes and what it was taken to be.
export function decodeAvro(bytes, schema, trace) {
  let i = 0
  let field = null
  const readLong = (what = 'number') => {
    const at = i
    let n = 0, mul = 1, b
    do {
      if (i >= bytes.length) throw new Error('ran out of bytes')
      b = bytes[i++]; n += (b & 0x7f) * mul; mul *= 128
    } while (b & 0x80)
    trace?.push({ at, len: i - at, field, what, value: n })
    return n
  }
  const readStr = () => {
    const len = readLong('length')
    if (len < 0 || i + len > bytes.length) {
      trace?.push({ at: i, len: bytes.length - i, field, what: 'overrun', want: len, left: bytes.length - i })
      throw new Error(`wanted ${len} bytes of text, only ${bytes.length - i} left`)
    }
    const s = new TextDecoder().decode(new Uint8Array(bytes.slice(i, i + len)))
    trace?.push({ at: i, len, field, what: 'text', value: s })
    i += len
    return s
  }
  const values = {}
  try {
    for (const f of schema.fields) {
      field = f.name
      if (f.type === 'long') values[f.name] = readLong()
      if (f.type === 'string') values[f.name] = readStr()
      if (f.type === 'array') {
        const n = readLong('count'), arr = []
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
  result: null,          // { rows, error, skipped, trace? }
  decoding: false,
  cursor: null,          // byte index while encoding (55ms a byte) or while the guess walks the bytes
  tried: [],             // reader keys decoded so far
  failed: 0, failedKeys: [],   // real readers only: the deliberate guess isn't counted
  ledger: [],            // one row per reader tried: { key, ok, what }
  where: { file: 0, db: false, conn: false },   // the "where does the writer's schema come from" step
  term: [],
  busy: false,
})
const BYTES_SPAN = 1350    // the guess walks all the bytes in about this long

// one line for the ledger: the field that decided the outcome
function summary(result) {
  const miss = result.rows.find((r) => r.from === 'missing')
  if (miss) return `${miss.name} ← nowhere`
  const d = result.rows.find((r) => r.from === 'default')
  if (d) return `${d.name} ← default`
  const a = result.rows.find((r) => r.from.startsWith('alias'))
  if (a) return `${a.name} ← ${a.from}`
  if (result.skipped.length) return `${result.skipped.join(', ')} skipped`
  return 'all fields from data'
}

let gen = 0
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export const useSchemas = create((set, get) => ({
  ...initial(),
  reset: () => { gen++; set(initial()) },
  pushTerm: (cmd, out, tone = 'ok') => set((s) => ({ term: [...s.term.slice(-5), { id: Math.random(), cmd, out, tone }] })),

  // write the bytes one by one, as in lesson 5.2, so the size is felt
  encode: async () => {
    const s = get()
    if (s.busy || s.groups) return false
    const my = ++gen
    const groups = encodeAvro(WRITER, RECORD)
    const total = avroLen(groups)
    set({ groups, busy: true, cursor: 0 })
    for (let i = 1; i <= total; i++) {
      await wait(55)
      if (my !== gen) return
      set({ cursor: i })
    }
    set({ cursor: null, busy: false })
    get().pushTerm('encode with the writer\'s schema (v1)', `${total} bytes · values only: no names, no tags`)
    return true
  },

  decode: async (key) => {
    const s = get()
    if (s.busy) return false
    if (!s.groups) { get().pushTerm('decode', 'not yet: encode the record first', 'hint'); return false }
    const my = ++gen
    const reader = READERS[key]
    const writer = key === 'oldReader' || key === 'fixed' ? WRITER_V2 : WRITER
    const groups = encodeAvro(writer, RECORD)
    const bytes = groups.flatMap((g) => g.bytes)
    set({ busy: true, decoding: true, readerKey: key, result: null, writerKey: writer.name, groups })
    let result
    if (key === 'noSchema') {
      // no writer's schema: the reader can only walk the bytes with its own idea of the layout.
      // The trace relabels the bytes as the guess reads them, and a cursor walks them.
      const trace = []
      const raw = decodeAvro(bytes, reader, trace)
      result = { rows: reader.fields.map((f) => ({ name: f.name, value: f.name in raw.values ? raw.values[f.name] : null, from: f.name in raw.values ? 'guessed' : 'missing' })), error: raw.error, skipped: [], trace }
      set({ result: { ...result, rows: [], error: null, walking: true }, cursor: 0 })
      const step = BYTES_SPAN / bytes.length
      for (let i = 1; i <= bytes.length; i++) {
        await wait(step)
        if (my !== gen) return
        set({ cursor: i })
      }
      await wait(250)
      if (my !== gen) return
    } else {
      await wait(650)
      if (my !== gen) return
      const { values } = decodeAvro(bytes, writer)
      result = resolve(values, writer, reader)
    }
    const real = key !== 'noSchema'
    const entry = { key, ok: !result.error, what: key === 'noSchema' ? (result.error ? 'ran off the end' : 'misread') : summary(result) }
    set((x) => ({
      busy: false, decoding: false, cursor: null, result,
      tried: x.tried.includes(key) ? x.tried : [...x.tried, key],
      failed: real && result.error && !x.failedKeys.includes(key) ? x.failed + 1 : x.failed,
      failedKeys: real && result.error && !x.failedKeys.includes(key) ? [...x.failedKeys, key] : x.failedKeys,
      ledger: [...x.ledger.filter((l) => l.key !== key), entry].slice(-7),
    }))
    const cmd = key === 'noSchema' ? 'decode with a guessed field order (weight first)' : `decode with reader ${reader.name}`
    if (result.error) get().pushTerm(cmd, `failed: ${result.error}`, 'cost')
    else get().pushTerm(cmd, `ok · ${result.rows.map((r) => `${r.name} from ${r.from}`).join(' · ')}`)
    return true
  },

  // ── where does the reader get the writer's schema? three ways, one action each ──
  writeFile: async () => {
    const s = get()
    if (s.busy || s.where.file) return false
    const my = ++gen
    set({ busy: true })
    for (const n of [1, 10, 100, 400, 1000]) {
      set((x) => ({ where: { ...x.where, file: n } }))
      await wait(120)
      if (my !== gen) return
    }
    set({ busy: false })
    get().pushTerm('write 1,000 records to a file', 'schema written once, in the file header · 1,000 records share it')
    return true
  },
  storeRow: () => {
    const s = get()
    if (s.busy || s.where.db) return false
    set((x) => ({ where: { ...x.where, db: true } }))
    get().pushTerm('store a row in the database', 'row holds [v4] + 25 bytes · the reader looks up v4 in the schema registry')
    return true
  },
  openConn: () => {
    const s = get()
    if (s.busy || s.where.conn) return false
    set((x) => ({ where: { ...x.where, conn: true } }))
    get().pushTerm('open a connection', 'both sides agree on v4 once · every message after that uses it')
    return true
  },

  // jump to a point in the lesson: encoded, after the readers, or the fixed end state
  seed: (what) => {
    gen++
    const s = initial()
    s.groups = encodeAvro(WRITER, RECORD)
    if (what === 'readers' || what === 'fixed') {
      const run = (key) => {
        const writer = key === 'oldReader' || key === 'fixed' ? WRITER_V2 : WRITER
        const bytes = encodeAvro(writer, RECORD).flatMap((g) => g.bytes)
        const r = key === 'noSchema' ? { error: 'wanted 80 bytes of text', rows: [], skipped: [] } : resolve(decodeAvro(bytes, writer).values, writer, READERS[key])
        s.tried.push(key)
        if (r.error && key !== 'noSchema') { s.failed++; s.failedKeys.push(key) }
        s.ledger.push({ key, ok: !r.error, what: key === 'noSchema' ? 'ran off the end' : summary(r) })
        s.readerKey = key; s.result = r; s.writerKey = writer.name
        if (writer !== WRITER) s.groups = encodeAvro(writer, RECORD)
      }
      for (const k of ['noSchema', 'note', 'insured', 'drop', 'alias', 'oldReader']) run(k)
      if (what === 'fixed') {
        run('fixed'); s.where = { file: 1000, db: true, conn: true }
        s.term = [{ id: 1, cmd: 'decode a v2 record with v1 + a default for weightGrams', out: 'ok · weightGrams from its default · parcelId and stops from data', tone: 'ok' }]
      }
    }
    set(s)
  },
}))

if (import.meta.env?.DEV && typeof window !== 'undefined') window.__schemas = useSchemas
