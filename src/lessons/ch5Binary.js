// Lesson 5.2: text vs binary encodings, field tags, varints, renames and tag reuse.
// Original explanations and dataset; concepts follow DDIA (2nd ed.) Chapter 5,
// "Formats for Encoding Data" (JSON and binary variants, Protocol Buffers, field tags).
import { useBinary } from '../sim/ch5Binary'
import Ch5BinaryStage from '../stage/Ch5BinaryStage'

export const binaryEncoding = {
  id: 'binary-encoding',
  store: useBinary,
  Stage: Ch5BinaryStage,
  chapter: 5,
  num: '5.2',
  title: 'Binary encodings: same record, fewer bytes',
  blurb: 'Encode one parcel as JSON and as tagged binary, count every byte, then break it by reusing a tag.',
  minutes: 11,
  steps: [
    {
      kind: 'info',
      eyebrow: 'Objects can\'t travel',
      title: 'Everything becomes bytes',
      body: `In lesson 5.1, servers turned objects into bytes and back. That's **encoding** (object → bytes) and **decoding** (bytes → object). Disks and networks only carry bytes, so every record you store or send gets encoded.\n\nOn the left is a parcel record and its **schema**: a description of which fields a record has and what type each one is. Each field also has a small **tag** number. Hold on to that; it matters soon.`,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'The familiar way',
      title: 'Encode it as JSON',
      stage: { focus: 'bytes' },
      body: `JSON is text: readable by humans, understood by almost every language. Encode the record and watch the bytes land, one cell per byte.\n\nNotice which bytes are **field names** (underlined). They're stored again in every single record.`,
      actions: [
        { label: 'encode as JSON', run: (db) => db.encode('json'), once: true },
      ],
      goal: (s) => s.json && !s.cursor,
      goalText: 'Encode the record as JSON',
    },
    {
      kind: 'do',
      eyebrow: 'The compact way',
      title: 'Encode it with field tags',
      stage: { focus: 'bytes', hex: true },
      enter: (db) => { if (!db.json) db.seed() },
      body: `Now a **binary encoding** like the one **Protocol Buffers** (a format from Google) uses. Instead of writing \`"weightGrams"\`, it writes the field's **tag number**: both sides know from the schema that tag 2 means weightGrams.\n\nEach field becomes a key byte (the tag), then for text a length, then the value. Compare the two sizes in the meters.`,
      actions: [
        { label: 'encode with field tags', run: (db) => db.encode('bin'), once: true, accent: 'amber' },
      ],
      goal: (s) => s.bin && !s.cursor,
      goalText: 'Encode the record with tags',
    },
    {
      kind: 'do',
      eyebrow: 'Small numbers, small bytes',
      title: 'Varints',
      enter: (db) => { if (!db.bin) db.seed() },
      stage: { bits: true, focus: 'bytes' },
      body: `The weight 2,300 took only **2 bytes**. Numbers are stored as **varints** (variable-length integers): each byte carries 7 bits of the number, and its first bit says whether another byte follows. 7 bits hold numbers up to 127; anything bigger needs another byte. The lowest 7 bits come first.\n\nTry a few weights and watch the weight's group and its bits under the bytes.`,
      actions: [
        { label: 'weightGrams = 90', run: (db) => db.setWeight(90) },
        { label: 'weightGrams = 2,300', run: (db) => db.setWeight(2300) },
        { label: 'weightGrams = 70,000', run: (db) => db.setWeight(70000) },
      ],
      goal: (s) => s.weights.length >= 2,
      goalText: 'Try at least two weights',
    },
    {
      kind: 'do',
      eyebrow: 'Evolving the schema',
      title: 'Rename a field',
      stage: { focus: 'schema' },
      enter: (db) => { if (!db.bin) db.seed() },
      body: `The team decides \`weightGrams\` should be called \`massGrams\`. Rename it in the schema and re-encode.\n\nThe disk also holds records written before the rename. Watch what that means for JSON, and for the binary bytes.`,
      actions: [
        { label: 'rename weightGrams → massGrams', run: (db) => db.rename(), once: true },
      ],
      goal: (s) => s.renamed,
      goalText: 'Rename the field',
    },
    {
      kind: 'info',
      eyebrow: 'Name it',
      title: 'The tag is the field',
      stage: { focus: 'bytes' },
      enter: (db) => { if (!db.renamed) db.seed('renamed') },
      body: `The binary bytes didn't change at all. The name only lives in the schema, so renaming is free: old records still say "tag 2", and tag 2 is still the weight. JSON's old records still say \`weightGrams\`, so new code looking for \`massGrams\` doesn't find it.\n\nThe flip side: **the tag number is the field's real identity**. You can add new fields with new tags (old code skips tags it doesn't know, which is forward compatibility). But a tag must never change its meaning.`,
    },
    {
      kind: 'do',
      eyebrow: 'Break it',
      title: 'Reuse a tag number',
      enter: (db) => { if (!db.renamed) db.seed('renamed') },
      stage: { view: 'reuse', focus: 'schema' },
      body: `A year later, nobody needs the weight any more, and the team wants a new field for the insured value in pence. Someone deletes \`massGrams\` and gives its tag, 2, to \`insuredPence\`.\n\nThe disk still holds three records written last year. Change the schema, then decode those old records with it.`,
      actions: [
        { label: 'delete massGrams, add insuredPence as tag 2', run: (db) => db.reuseTag(), once: true },
        { label: 'decode last year\'s records with the new schema', run: (db) => db.decodeOld() },
      ],
      goal: (s) => !!s.decodedOld,
      goalText: 'Decode the old records with the changed schema',
    },
    {
      kind: 'choice',
      eyebrow: 'Check yourself',
      title: 'Removing a field safely',
      enter: (db) => { if (!db.decodedOld) db.seed('reused') },
      stage: { view: 'reuse', focus: 'schema' },
      body: `The decoder read last year's weight as an insurance value, and raised no error. What's the safe way to remove a field from a tag-based schema?`,
      options: [
        { t: 'Renumber the remaining fields to close the gap', why: 'That changes what every existing tag means, so every old record would be misread, not just one field.' },
        { t: 'Remove it and never reuse its tag number', ok: true },
        { t: 'Remove it and give the tag to the next new field', why: 'That\'s exactly what just went wrong: old records still carry that tag with the old meaning.' },
      ],
      explain: `Formats like Protocol Buffers let you mark a removed field's tag as **reserved**. The tool that turns the schema into code then refuses to let anyone use that number again. New fields always get fresh numbers.`,
    },
    {
      kind: 'done',
      title: 'You counted every byte of a record.',
      // the done frame shows the fixed schema: tag 2 reserved, insuredPence on a fresh tag 4
      stage: { view: 'reuse', focus: 'schema' },
      enter: (db) => db.seed('resolved'),
      body: `With field tags, the same parcel took well under half the bytes of JSON. Tags make the bytes small and renames free, as long as a tag never changes meaning. Next: a format with no tags in the bytes at all.`,
      recap: [
        'Encoding turns objects into bytes; decoding turns them back',
        'JSON repeats every field name in every record',
        'Tag-based binary writes a small number instead of the name',
        'Varints: small numbers take fewer bytes',
        'Renaming is free; reusing a tag silently corrupts old data',
      ],
    },
  ],
}
