// Lesson 4.2 — Sorted files: SSTables & the LSM-tree.
// Original explanations; concepts follow DDIA (2nd ed.) Chapter 4, "Log-Structured Storage".
import { useLSM } from '../sim/lsm'
import LsmStage from '../stage/LsmStage'

const put = (k, v) => ({ label: `put ${k} ${v}`, run: (db) => db.put(k, v), once: true })
const get = (k) => ({ label: `get ${k}`, run: (db) => db.getKey(k) })
const batch = (pairs, accent) => ({
  label: `put ${pairs.map(([k, v]) => `${k} ${v}`).join(', ')}`,
  once: true,
  accent,
  run: (db) => db.putMany(pairs),
})

const SST = { mode: 'sstable' }

// the three batches the learner writes in "Fill it up" and "Keep writing"; a deep link into a later
// step seeds them so the stage matches what the step talks about
const B1 = [['banana', 12], ['fig', 7], ['apple', 30], ['cherry', 5]]
const B2 = [['kiwi', 9], ['apple', 28], ['grape', 14], ['lemon', 3]]
const B3 = [['mango', 21], ['fig', 0], ['plum', 6], ['banana', 15]]
const seed = (...bs) => (db) => db.seedSegments(bs)
const LSM = { mode: 'lsm' }

export const lsmTree = {
  id: 'lsm-tree',
  store: useLSM,
  Stage: LsmStage,
  chapter: 4,
  num: '4.2',
  title: 'LSM-trees: sort, buffer, merge',
  blurb: 'Keep the data sorted, buffer writes in memory, merge files in the background. The design behind RocksDB and Cassandra.',
  minutes: 12,
  steps: [
    {
      kind: 'info',
      eyebrow: 'A better file',
      title: 'What if the file were sorted?',
      body: `Last lesson's log was fast to write but had cracks: every key had to live in RAM, and ranges were hopeless.\n\nHere's the same kind of data with two new rules: records are **sorted by key**, and **each key appears once**. (If a key was written twice, only its newest value made it into this file.) A file like this is called a **Sorted String Table**, or **SSTable**. The "string" just means keys are strings of bytes.\n\nThe numbers are how many of each fruit are in stock.\n\nIt's split into small **blocks**. That detail will matter in a moment.`,
      stage: SST,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'Sparse index',
      title: 'Find kiwi without a full index',
      body: `Because the file is sorted, we don't need every key in memory. We keep only the **first key of each block**: a *sparse* index.\n\nTo find \`kiwi\`: it comes after \`fig\` but before \`mango\`, so it must be in block 1. Jump there and scan a handful of records.`,
      stage: SST,
      actions: [{ label: 'get kiwi', run: (db) => db.sparseGet('kiwi') }, { label: 'get plum', run: (db) => db.sparseGet('plum') }],
      goal: (s) => s.demoReads >= 1,
      goalText: 'Look up a key',
    },
    {
      kind: 'do',
      eyebrow: 'Range queries',
      title: 'Ask for a range',
      body: `Sorting has a second gift. "Everything from \`grape\` to \`olive\`" used to mean a separate lookup per key. Now those keys sit **next to each other** on disk: find the start, then read forward.`,
      stage: SST,
      actions: [{ label: 'scan grape..olive', run: (db) => db.range('grape', 'olive') }, { label: 'scan apple..date', run: (db) => db.range('apple', 'date') }],
      goal: (s) => s.ranges >= 1,
      goalText: 'Run a range scan',
    },
    {
      kind: 'choice',
      eyebrow: 'The catch',
      title: 'Now try writing to it',
      body: `A new key, \`blueberry\`, arrives. It belongs between \`banana\` and \`cherry\`. How do we get it into a sorted file?`,
      stage: SST,
      options: [
        { t: 'Append it to the end, like before', why: 'Then the file is no longer sorted, and the sparse index starts lying.' },
        { t: 'Rewrite the whole file with blueberry slotted in', why: 'It would work, but imagine rewriting gigabytes for every single write. Far too slow.' },
        { t: 'Hold new writes in memory for now', ok: true },
      ],
      explain: `Exactly. Sorting is cheap **in memory**, so let RAM absorb the writes. When enough pile up, write them out in one go as a fresh sorted file. Let's build that.`,
    },
    {
      kind: 'info',
      eyebrow: 'The memtable',
      title: 'A sorted buffer in RAM',
      body: `New writes go into the **memtable**: an in-memory structure that stays sorted however you insert.\n\nOurs holds **4** entries. When it's full, it's **flushed**: written to disk as a brand-new SSTable, sorted and **immutable**, never modified again. Then the memtable starts over, empty.\n\nWhy go to this trouble? Disks are fastest when you write one big chunk in a row (**sequential** writes) and slowest with lots of small writes in scattered places (**random** writes). The memtable turns many small writes into one big sequential one.`,
      stage: LSM,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'The memtable',
      title: 'Fill it up',
      body: `Write four fruits in **any order** and watch the memtable keep them sorted. The fourth write fills it, and the whole buffer flies to disk.\n\nEach write also lands in the **write-ahead log**. Hold that thought.`,
      stage: LSM,
      actions: [put('banana', 12), put('fig', 7), put('apple', 30), put('cherry', 5)],
      goal: (s) => s.segs.length >= 1 && !s.busy,
      goalText: 'Fill the memtable until it flushes',
    },
    {
      kind: 'do',
      eyebrow: 'Segments',
      title: 'Keep writing',
      body: `Two more batches. Notice that three fruits get **new values**: \`apple\` (28), \`fig\` (0, sold out) and \`banana\` (15).\n\nOld segments are immutable, so the old values aren't touched. The new ones simply land in newer files.\n\nAlso watch the write-ahead log empty after each flush. Those writes are safe in an SSTable now, so the log no longer needs them.`,
      stage: LSM,
      enter: seed(B1),
      actions: [batch(B2), batch(B3)],
      goal: (s) => s.segs.length >= 3 && !s.busy,
      goalText: 'Write both batches (3 segments on disk)',
    },
    {
      kind: 'choice',
      eyebrow: 'Reading',
      title: 'Where does a read look?',
      body: `\`apple\` now exists twice on disk: **30** in segment #1 and **28** in #2. A read for apple must return 28. In what order should it search?`,
      stage: LSM,
      enter: seed(B1, B2, B3),
      options: [
        { t: 'Memtable, then newest to oldest; stop at a hit', ok: true },
        { t: 'Oldest segment first, since that\'s where data starts', why: 'It would find 30 in #1 and stop. That\'s the stale value.' },
        { t: 'Read every segment and keep the biggest value', why: 'Bigger isn\'t newer. Only position in time decides which value wins.' },
      ],
      explain: `Newest first, stop at the first match. The newest copy of a key always shadows the older ones, so we never need to look further.`,
    },
    {
      kind: 'do',
      eyebrow: 'Reading',
      title: 'Follow the search',
      body: `Run all three and watch the **"last read checked"** meter. Which one costs the most, and why?\n\n(\`olive\` has never been written.)`,
      stage: LSM,
      enter: seed(B1, B2, B3),
      actions: [get('apple'), get('cherry'), get('olive')],
      goal: (s) => s.lastRead && s.lastRead.where == null,
      goalText: 'Look up a key that doesn\'t exist',
    },
    {
      kind: 'do',
      eyebrow: 'Durability',
      title: 'Crash with unflushed writes',
      body: `The memtable lives in RAM, so it disappears in a crash. That's what the **write-ahead log** is for: every write was appended there *first*, on disk. It's the append-only log from lesson 4.1, doing a new job.\n\nWrite two fruits (not enough to flush), then kill the process.`,
      stage: LSM,
      enter: seed(B1, B2, B3),
      actions: [put('peach', 4), put('olive', 11), {
        label: 'kill -9 && restart', once: true, accent: 'rose',
        // Killing with nothing unflushed would prove nothing: refuse (and stay available) until both writes are in.
        run: (db) => {
          if (!['peach', 'olive'].every((k) => db.mem.some((e) => e.key === k))) {
            db.pushTerm('kill -9 && restart', 'not yet: write peach and olive first, so the memtable has something to lose', 'hint')
            return false
          }
          return db.crash()
        },
      }],
      goal: (s) => s.crashes > 0 && s.lastReplay >= 2 && !s.busy,
      goalText: 'Write peach and olive, then crash and recover',
    },
    {
      kind: 'info',
      eyebrow: 'Compaction',
      title: 'Too many files, too much junk',
      body: `Two problems are piling up:\n\n**Reads slow down** as segments multiply, because a miss checks every one.\n**Space is wasted.** Look at the **stale copies** meter: old apples, figs and bananas that no read will ever return.\n\nThe fix is a background **merge**. Because every segment is sorted, merging them is like merging sorted piles of cards: look at the front of every file, always take the smallest key, and when a key appears more than once keep only the **newest**.`,
      stage: LSM,
      enter: seed(B1, B2, B3),
    },
    {
      kind: 'do',
      eyebrow: 'Compaction',
      title: 'Compact the segments',
      body: `Watch the front of each file (the key currently being compared glows). Winners fly into the merged segment. Stale copies get struck out in red and vanish.\n\nThe old segments keep serving reads until the merge finishes. Then they're swapped out in one step.`,
      stage: LSM,
      enter: seed(B1, B2, B3),
      actions: [{ label: 'compact', run: (db) => db.compact(), once: true, accent: 'violet' }],
      goal: (s) => s.compactions >= 1 && !s.busy,
      goalText: 'Merge all segments into one',
    },
    {
      kind: 'do',
      eyebrow: 'Deletes',
      title: 'Delete without erasing',
      body: `Segments are immutable, so you can't erase \`kiwi\` from one. Instead you write a special marker, a **tombstone**, that says "kiwi is gone".\n\n1. **delete kiwi**: a tombstone enters the memtable.\n2. **get kiwi**: the read hits the tombstone first and stops: *not found*.\n3. **flush**, then **compact**: the merge sees the tombstone and drops kiwi for good.`,
      stage: LSM,
      actions: [
        { label: 'delete kiwi', run: (db) => db.del('kiwi'), once: true, accent: 'rose' },
        get('kiwi'),
        {
          label: 'flush memtable', accent: 'amber',
          // an empty memtable has nothing to flush: say so and keep the button
          run: (db) => (db.mem.length ? db.flush() : (db.pushTerm('flush memtable', 'not yet: the memtable is empty. Delete kiwi first.', 'hint'), false)),
        },
        { label: 'compact', run: (db) => db.compact(), accent: 'violet' },
      ],
      goal: (s) => s.compactions >= 2 && !s.busy && !s.segs.some((sg) => sg.entries.some((e) => e.key === 'kiwi')) && !s.mem.some((e) => e.key === 'kiwi'),
      goalText: 'Delete kiwi and compact it away',
    },
    {
      kind: 'choice',
      eyebrow: 'Name it',
      title: 'Why “Log-Structured Merge-tree”?',
      body: `A sorted memtable, a write-ahead log, immutable sorted files, and background merging: this design is called an **LSM-tree**. Which explanation of the name fits what you just did?`,
      stage: LSM,
      options: [
        { t: 'The data is stored as a tree of pages on disk', why: 'You never saw a page tree. Nothing on disk was ever modified, only written whole. (A page tree is the B-tree, coming up next.)' },
        { t: 'Files are written whole, then merged in the background', ok: true },
        { t: 'It was invented for storing the log messages that applications print', why: 'It stores any keys and values. "Log" refers to how it writes, not what it stores.' },
      ],
      explain: `**Log-structured**: files are only written whole and never edited, like the log from lesson 4.1. **Merge**: compaction. The "tree" is the cascade of ever-larger merged files. Google's Bigtable gave us the words *memtable* and *SSTable*, and the design runs inside **RocksDB, Cassandra and HBase** today. Its superpower is turning random writes into big sequential ones.`,
    },
    {
      kind: 'info',
      eyebrow: 'What’s next',
      title: 'The expensive miss',
      body: `Remember \`get olive\` before olive existed? It had to open **every** segment just to learn the key wasn't there. Real databases have dozens of segments and serve millions of those lookups.\n\nWhat if each file came with a tiny, fast summary that could say "**definitely not in here**" without opening it? That's a **Bloom filter**, and it's next.`,
      stage: LSM,
    },
    {
      kind: 'done',
      title: 'You built an LSM-tree.',
      body: `Sorted files, sparse indexes, memtables, flushes, write-ahead logs, compaction and tombstones: the write path of half the databases you use.`,
      recap: [
        'Sorted files allow sparse indexes and fast range scans',
        'Writes buffer in a sorted memtable, then flush as immutable SSTables',
        'Reads go memtable → newest segment → oldest, and stop at the first hit',
        'The write-ahead log makes the memtable crash-safe',
        'Compaction merges segments and drops stale values and tombstones',
      ],
      stage: LSM,
    },
  ],
}
