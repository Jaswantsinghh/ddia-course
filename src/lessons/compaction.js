// Lesson 4.4 — Compaction strategies: size-tiered vs leveled.
// Original explanations and example data; concepts follow DDIA (2nd ed.) Chapter 4, "Compaction strategies".
import { useCompaction } from '../sim/compaction'
import CompactionStage from '../stage/CompactionStage'

export const compaction = {
  id: 'compaction',
  store: useCompaction,
  Stage: CompactionStage,
  chapter: 4,
  num: '4.4',
  title: 'Compaction strategies: which files get merged?',
  blurb: 'Feed the same writes to a size-tiered and a leveled LSM engine, and compare what each pays in reads, writes and spare disk.',
  minutes: 8,
  steps: [
    {
      kind: 'info',
      eyebrow: 'Two policies',
      title: 'Same writes, two engines',
      body: `Every memtable flush adds one more file to disk. Compaction decides **which** files get merged together, and **when**.\n\nOn the stage are two LSM engines that will receive exactly the same flushes, 4 MB each:\n\n**Size-tiered** waits until **4 tables of about the same size** have piled up, then merges them into one table in the next tier.\n**Leveled** drops flushes into **L0**. When L0 holds 2 tables, they're merged into **L1**, which is cut into files by **key range** (\`a–f\`, \`g–m\`…). When L1 outgrows its 16 MB budget, one of its ranges is pushed down into **L2**.`,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'Flushing',
      title: 'Flush four memtables',
      body: `Flush one memtable at a time and watch both engines react. A table being written glows amber.`,
      actions: [{
        label: 'flush memtable',
        accent: 'amber',
        run: (db) => {
          if (db.flushes >= 4) { db.pushTerm('flush memtable', 'that’s four: press Continue for the next batch', 'hint'); return false }
          return db.flush(1)
        },
      }],
      goal: (s) => s.flushes >= 4,
      goalText: 'Flush 4 memtables',
    },
    {
      kind: 'do',
      eyebrow: 'Flushing',
      title: 'Keep the writes coming',
      body: `Send a steady stream: 11 more flushes, 60 MB in total. Then read the scoreboard under the engines.`,
      actions: [{
        label: 'flush 11 more memtables', accent: 'amber',
        run: (db) => (db.flushes >= 15 ? (db.pushTerm('flush 11 more memtables', 'already at 15 flushes: read the scoreboard, then Continue', 'hint'), false) : db.flush(15 - db.flushes)),
      }],
      goal: (s) => s.flushes >= 15,
      goalText: 'Reach 15 flushes',
    },
    {
      kind: 'do',
      eyebrow: 'Reading',
      title: 'Look up a key',
      body: `A point read must ask every table that **could** hold the key (we've left Bloom filters out, to see the raw shape). Look up a key and see which tables light up in each engine.`,
      actions: [{ label: 'get kiwi', run: (db) => db.read('kiwi') }, { label: 'get yuzu', run: (db) => db.read('yuzu') }],
      goal: (s) => s.lastRead != null,
      goalText: 'Read a key',
    },
    {
      kind: 'choice',
      eyebrow: 'Think',
      title: 'Why so many tables?',
      keepStage: true, // the question is about the tables the last read lit up
      body: `Size-tiered had to consult every one of its tables. Leveled consulted one table per level, plus L0. What makes the difference?`,
      options: [
        { t: 'Size-tiered tables are bigger, so each one holds more keys', why: 'Its newest tables are the same 4 MB flushes as leveled\'s. Size isn\'t what forces the extra reads.' },
        { t: 'Any size-tiered table can hold any key', ok: true },
        { t: 'Size-tiered engines never build Bloom filters for their tables', why: 'Both kinds of engine use Bloom filters in practice. We switched them off here for both, to compare the raw shape.' },
      ],
      explain: `Right. Every size-tiered table spans **a–z**, so no table can be ruled out by its key range. Below L0, leveled files never overlap, so exactly one file per level covers \`kiwi\`. Bloom filters soften the gap for point reads, but **range scans** still feel every overlapping table.`,
    },
    {
      kind: 'info',
      eyebrow: 'The write bill',
      title: 'Leveled pays on the way down',
      body: `Now look at the **disk writes** row. Each engine wrote more than the 60 MB the app flushed, because merging rewrites data that's already on disk. This is called **write amplification**.\n\nLeveled wrote far more. Every L0 merge rewrites all of L1 (every L1 file overlaps the new keys), and each push into L2 rewrites the L2 files underneath. A byte gets rewritten again and again on its way down. Size-tiered only rewrites a byte when its whole tier fills up.`,
    },
    {
      kind: 'do',
      eyebrow: 'Space',
      title: 'One more flush',
      body: `Flush one more memtable, then check the bottom row of the scoreboard.`,
      actions: [{
        label: 'flush memtable', accent: 'amber',
        run: (db) => (db.flushes >= 16 ? (db.pushTerm('flush memtable', 'that was the 16th: check the spare disk row, then Continue', 'hint'), false) : db.flush(Math.max(1, 16 - db.flushes))),
      }],
      goal: (s) => s.flushes >= 16,
      goalText: 'Flush the 16th memtable',
    },
    {
      kind: 'choice',
      eyebrow: 'Think',
      title: 'Room to merge',
      body: `A merge can only delete its input tables once the output is complete. How much free disk did size-tiered's last merge need?`,
      options: [
        { t: 'None: the merge rewrites tables in place', why: 'LSM tables are immutable. The merged table is a new file, written while the inputs still exist.' },
        { t: 'A quarter: just one table\'s worth of extra space', why: 'Look at the spare disk row. The output is as big as all four inputs together.' },
        { t: 'About as much as all the data', ok: true },
      ],
      explain: `Exactly. Its 4 × 16 MB merge built a 64 MB table while the old 64 MB still sat on disk: a moment where the engine needs **double** its data size. Leveled merges are small slices, so its worst moment needed far less spare room.`,
    },
    {
      kind: 'choice',
      eyebrow: 'Pick one',
      title: 'A read-heavy product catalog',
      body: `A shop's catalog is updated a few times a day and read millions of times an hour. Which compaction strategy fits?`,
      options: [
        { t: 'Size-tiered, to keep writes cheap', why: 'Writes are rare here, so cheap writes buy little. Meanwhile every read may have to try a table in each tier.' },
        { t: 'Leveled', ok: true },
      ],
      explain: `Leveled. Fewer tables per read matters most when reads dominate, and the extra rewriting costs little when writes are rare.`,
    },
    {
      kind: 'choice',
      eyebrow: 'Pick one',
      title: 'A firehose of sensor readings',
      body: `Ten thousand sensors each report every second. The data is queried now and then, mostly by recent time range. Which strategy fits?`,
      options: [
        { t: 'Size-tiered', ok: true },
        { t: 'Leveled, to keep reads cheap', why: 'Reads are rare here, and leveled would rewrite every reading several times on its way down. That write bill is the bottleneck.' },
      ],
      explain: `Size-tiered. When writes dominate, rewriting each byte fewer times is what keeps the disk keeping up. Many engines let you pick per table, and some mix the two (tiered at the top, leveled below).`,
    },
    {
      kind: 'info',
      eyebrow: 'What’s next',
      title: 'A completely different idea',
      body: `Everything so far has been **log-structured**: never modify a file, only write new ones and merge.\n\nThe most widely used index in the world does the opposite. It splits the disk into fixed-size **pages** and **overwrites them in place**, arranged as a shallow, wide tree. It's in almost every relational database. Next up: the **B-tree**.`,
    },
    {
      kind: 'done',
      title: 'You chose what to merge.',
      body: `Two compaction policies, the same writes, and three bills: tables per read, bytes rewritten, and spare disk.`,
      recap: [
        'Size-tiered merges tables of a similar size: few rewrites, but every table can hold any key',
        'Leveled cuts lower levels by key range: one table per level per read, but more rewriting',
        'Write amplification is disk bytes written ÷ bytes the app wrote',
        'A merge needs free space for its output while its inputs still exist',
      ],
    },
  ],
}
