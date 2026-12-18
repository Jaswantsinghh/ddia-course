// Lesson 4.3 — Bloom filters. (Compaction strategies are lesson 4.4, compaction.js.)
// Original explanations; concepts follow DDIA (2nd ed.) Chapter 4, "Bloom filters".
import { useBloom } from '../sim/bloom'
import BloomStage from '../stage/BloomStage'

const add = (k) => ({ label: `add ${k}`, run: (db) => db.add(k), once: true, accent: 'amber' })
const check = (k) => ({ label: `check ${k}`, run: (db) => db.check(k) })
const lget = (k) => ({ label: `get ${k}`, run: (db) => db.lsmGet(k) })
// one press = pick the size and run the benchmark, so every press produces a result (any order works)
const bench = (n) => ({ label: `bench ${n} bits per key`, run: async (db) => { if (db.busy) return false; db.setBpk(n); await db.runTrial() } })

const FILTER = { mode: 'filter' }
const LSM = { mode: 'lsm' }
const TUNE = { mode: 'tune' }

export const bloomFilter = {
  id: 'bloom-filter',
  store: useBloom,
  Stage: BloomStage,
  chapter: 4,
  num: '4.3',
  title: 'Bloom filters: skip files you don’t need',
  blurb: 'A few bits per key that can say “definitely not here” and save a disk read.',
  minutes: 9,
  steps: [
    {
      kind: 'info',
      eyebrow: 'The expensive miss',
      title: 'A summary that can say “no”',
      body: `Last lesson, looking up a missing key meant opening **every** segment on disk. We want a tiny summary of each file, small enough to keep in RAM, that can answer one question: *could this key be in here?*\n\nA **Bloom filter** is exactly that. It starts as a row of bits, all **0**, plus a few **hash functions**. Each hash turns a key into a bit position.\n\nThis one has **16 bits** and **3 hashes**. That's two bytes.`,
      stage: FILTER,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'Adding keys',
      title: 'Hash three keys in',
      body: `Adding a key: run it through all three hashes and set those three bits to **1**. That's the whole algorithm.\n\nAdd all three fruits. The small marks above each bit (● apple, ▲ kiwi, ■ plum) show **which keys set it**. Watch for bits that end up shared.`,
      stage: FILTER,
      actions: [add('apple'), add('kiwi'), add('plum')],
      goal: (s) => s.keys.length >= 3 && !s.busy,
      goalText: 'Add apple, kiwi and plum',
    },
    {
      kind: 'do',
      eyebrow: 'Asking',
      title: 'Ask the filter',
      body: `Checking a key uses the **same** three hashes and looks at those bits.\n\nIf **any** bit is 0, no key ever set it, so the key is **definitely not** in the file. We skip the file without reading it.\n\nIf all three are 1, the answer is only **maybe**, and we have to open the file to be sure.\n\nTry both.`,
      stage: FILTER,
      actions: [check('apple'), check('cherry')],
      goal: (s) => s.stats.nos >= 1 && !s.busy,
      goalText: 'Get a “definitely not” answer',
    },
    {
      kind: 'choice',
      eyebrow: 'Think',
      title: 'Why only “maybe”?',
      keepStage: true, // the question is about apple's bits, still drawn from the last step
      body: `\`apple\` came back with all three bits set. Why can't the filter say a confident **yes**?`,
      stage: FILTER,
      options: [
        { t: 'Hash functions sometimes return the wrong position', why: 'Hashes are deterministic: the same key always lands on the same bits. That\'s what makes the "no" answer trustworthy.' },
        { t: 'Those bits might have been set by other keys', ok: true },
        { t: 'Bits fade back to 0 over time', why: 'Nothing ever clears a bit. A filter only gains 1s as keys are added.' },
      ],
      explain: `Right. The filter doesn't store keys, only bits, and many keys share the same bits. A set of three 1s might be a coincidence. Let's catch one.`,
    },
    {
      kind: 'do',
      eyebrow: 'False positives',
      title: 'Catch a false positive',
      body: `\`pear\` was never added. Check it and watch what happens to the file on disk.\n\nWhen all three of a missing key's bits happen to be 1, the filter says **maybe**. We open the file, read it, and find nothing. That's a **false positive**: one wasted disk read, but never a wrong answer.`,
      stage: FILTER,
      actions: [check('pear'), check('lemon')],
      goal: (s) => s.stats.fps >= 1 && !s.busy,
      goalText: 'Trigger a false positive',
    },
    {
      kind: 'choice',
      eyebrow: 'Think',
      title: 'The other kind of mistake',
      body: `A false positive means "said maybe, but the key isn't there". Could a Bloom filter ever make the opposite mistake, a **false negative**: saying "definitely not" about a key that *is* in the file?`,
      stage: FILTER,
      options: [
        { t: 'Yes, about as often as it makes false positives', why: 'Look at how "no" is decided: some bit is 0. Could a key that was added have a 0 in one of its bits?' },
        { t: 'Only when the filter is nearly full', why: 'A full filter makes false positives more likely, not false negatives. "No" still requires a 0 bit that a real key would have set.' },
        { t: 'No: a key\'s bits are set and never reset', ok: true },
      ],
      explain: `Exactly. That one-sided guarantee is the whole point. A "no" is **always** right, so skipping the file is always safe. A "maybe" costs at most one extra read.`,
    },
    {
      kind: 'choice',
      eyebrow: 'Think',
      title: 'What about deletes?',
      body: `Say we want to remove \`kiwi\` from the filter. Look at its bits (the ▲ marks). Can we just set them back to 0?`,
      stage: FILTER,
      enter: (db) => db.focusKey('kiwi'),
      options: [
        { t: 'No: other keys share those bits', ok: true },
        { t: 'Yes, kiwi set them, so kiwi can unset them', why: 'Bit 6 was also set by plum. Clear it and a check for plum hits a 0: "definitely not". That\'s a false negative, which we just said must never happen.' },
      ],
      explain: `Right: kiwi shares bit 6 with plum. A plain Bloom filter can't forget a key. In an LSM-tree that's fine: segments are immutable anyway, and compaction writes a **new** segment with a **fresh** filter built from its keys.`,
    },
    {
      kind: 'info',
      eyebrow: 'Back to the LSM-tree',
      title: 'One filter per segment',
      body: `Here are five SSTables, newest on the left. Each one carries its own small filter (24 bits), loaded into **RAM** when the file is opened.\n\nThe filters are switched **off** for now, so a read behaves like last lesson's.`,
      stage: LSM,
    },
    {
      kind: 'do',
      eyebrow: 'Filters off',
      title: 'Look for a key nobody has',
      body: `\`lychee\` isn't in any segment. Without filters, the read has no choice: it opens each file from newest to oldest and only gives up after the last one.\n\nWatch the **disk reads** meter.`,
      stage: LSM,
      actions: [lget('lychee')],
      goal: (s) => s.stats.lsmReads.some((r) => !r.filtersOn && r.disk === 5),
      goalText: 'Read a missing key with filters off',
    },
    {
      kind: 'do',
      eyebrow: 'Filters on',
      title: 'Now let the filters answer',
      body: `Switch the filters on (or use the toggle on the stage) and run the reads again:\n\n**lychee**: missing everywhere. How many files get opened now?\n**apple**: lives in the oldest file. The four newer filters wave the read past.\n**dragonfruit**: also missing, but one filter is about to be fooled.`,
      stage: LSM,
      actions: [
        { label: 'bloom_filters = on', run: (db) => db.toggleFilters(true), accent: 'violet' },
        lget('lychee'), lget('apple'), lget('dragonfruit'),
      ],
      goal: (s) => s.stats.lsmReads.some((r) => r.filtersOn && r.found == null && r.disk === 0),
      goalText: 'Look up a missing key with zero disk reads',
    },
    {
      kind: 'choice',
      eyebrow: 'Think',
      title: 'And range scans?',
      body: `A query asks for every key from \`grape\` to \`lemon\`. Can the segment filters let it skip files the way point lookups do?`,
      stage: LSM,
      options: [
        { t: 'Yes: check grape and lemon, skip any file where both are missing', why: 'A file could hold `guava` or `kiwi` (both inside the range) without containing grape or lemon themselves.' },
        { t: 'No: a range holds endless possible keys', ok: true },
      ],
      explain: `Correct. A Bloom filter answers questions about **exact keys**, not ranges. Range scans on an LSM-tree still merge through all the segments, which makes them relatively expensive there. Remember that when we pit storage engines against each other later in this chapter.`,
    },
    {
      kind: 'info',
      eyebrow: 'Sizing',
      title: 'How many bits is enough?',
      body: `The false-positive rate depends on how many **bits you spend per key**, and how many hashes you use.\n\nWhy not use lots of hashes? Each extra hash checks one more bit (good), but every key also sets one more bit, so the filter fills up faster (bad). For any budget there's a sweet spot, and the stage picks it for you.\n\nThe curve is the theory. Note the scale: **each grid line down is 10× fewer** false positives. Drag the slider to feel it.`,
      stage: TUNE,
    },
    {
      kind: 'do',
      eyebrow: 'Experiment',
      title: 'Measure it',
      body: `Build a real filter of 400 keys, then fire **1,000 lookups for keys that don't exist**. Every red square is a false positive, meaning a wasted disk read.\n\nBench **4** bits per key, then **10**. The rule of thumb: about **10 bits (just over one byte) per key gives roughly 1%** false positives, and every 5 more bits cut that about tenfold.`,
      stage: TUNE,
      actions: [bench(4), bench(10), bench(15)],
      goal: (s) => s.trials.some((t) => t.bpk <= 5) && s.trials.some((t) => t.bpk >= 10) && !s.busy,
      goalText: 'Bench a small filter (≤5) and a big one (≥10)',
    },
    {
      kind: 'info',
      eyebrow: 'What’s next',
      title: 'Fewer files to ask',
      body: `A filter makes each file cheap to skip, but a read still has to ask **every** file's filter, and a range scan still opens every file.\n\nSo the other lever is **how many files there are**. That's decided by compaction: *which* files get merged, and *when*. Two famous policies make opposite trade-offs, and you'll run them side by side next.`,
      stage: LSM,
    },
    {
      kind: 'done',
      title: 'You taught the LSM-tree to say no.',
      body: `A handful of bits per key, a few hash functions, and a one-sided guarantee: the trick that keeps LSM reads fast.`,
      recap: [
        'A Bloom filter hashes each key to a few bits and sets them; checking reads the same bits',
        'Any 0 bit means “definitely not”, so the file can be skipped safely',
        'All 1s means “maybe”: false positives cost one read, false negatives never happen',
        '~10 bits per key gives ~1% false positives; filters can’t help range scans',
      ],
      stage: TUNE,
    },
  ],
}
