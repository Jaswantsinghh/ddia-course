// Lesson 4.6 — The race: LSM-tree vs B-tree.
// Original explanations; concepts follow DDIA (2nd ed.) Chapter 4, "Comparing B-Trees and LSM-Trees".
import { useRace } from '../sim/race'
import RaceStage from '../stage/RaceStage'

const run = (wl, label, accent) => ({ label, run: (db) => db.run(wl), accent })
const ran = (s, wl) => !!s.results[wl] && !s.busy

export const storageRace = {
  id: 'storage-race',
  store: useRace,
  Stage: RaceStage,
  chapter: 4,
  num: '4.6',
  title: 'LSM vs B-tree: the race',
  blurb: 'Same workload, two engines, side by side. Writes, reads, ranges and deletes, and why "it depends" is the honest answer.',
  minutes: 13,
  steps: [
    {
      kind: 'info',
      eyebrow: 'Head to head',
      title: 'Two engines, one disk',
      body: `You've built both storage engines. Now let's race them.\n\nThe lanes on the left run the **same workload** against an LSM-tree and a B-tree, starting from the same 10,000-record table on the same disk. Under each lane, a strip of **disk blocks** lights up wherever that engine reads (cyan) or writes (amber).\n\nThe numbers come from a small, deliberately simple cost model, not a real benchmark. It's tuned to the rules of thumb practitioners use, so the *shape* of each result is right even if the exact figures aren't.`,
      enter: (db) => db.reset(),
    },
    {
      kind: 'choice',
      eyebrow: 'Predict',
      title: 'Round 1: a flood of inserts',
      body: `A thousand new keys arrive in random order. Which engine do you think finishes first?`,
      options: [
        { t: 'The B-tree, since each insert touches just one leaf', why: 'One leaf, but that leaf could be anywhere on disk, and the whole page gets rewritten each time. Run it and watch the disk strip.' },
        { t: 'A dead heat: both write each key to disk once', why: 'Neither writes a key just once. How many times each one does is exactly what this round measures.' },
        { t: 'The LSM-tree: sequential writes', ok: true },
      ],
      explain: `That's the classic prediction: **LSM-trees shine on write-heavy workloads**. Let's see whether the model agrees.`,
    },
    {
      kind: 'do',
      eyebrow: 'Round 1',
      title: 'Run the inserts',
      body: `Run it, and watch the **disk blocks** strip under each lane: where does each engine's writing land? Keep an eye on the pucks, too.\n\nEach strip keeps its trail when its engine finishes.`,
      actions: [run('inserts', 'bench 1,000 random inserts', 'amber')],
      goal: (s) => ran(s, 'inserts'),
      goalText: 'Run the insert workload',
    },
    {
      kind: 'info',
      eyebrow: 'Why it won',
      title: 'Sequential beats random',
      body: `Every disk, old or new, handles a few **large writes to neighbouring blocks** better than many **small writes scattered** all over. A spinning disk has to physically move its head for each scattered write. SSDs have no moving parts, but they still pay a hidden internal cost for scattered small writes.\n\nThe LSM-tree only ever writes whole files from start to end, so its writes are always large and sequential. The B-tree rewrites whichever page a key happens to live in, which could be anywhere.`,
    },
    {
      kind: 'choice',
      eyebrow: 'Write amplification',
      title: 'Where do the LSM-tree’s extra bytes come from?',
      body: `**Write amplification** is the bytes that hit the disk divided by the bytes of data you actually wrote. Here, each 0.1 KiB record cost the LSM-tree about **1.0 KiB** of disk writes (see the scorecard). Where did the other 0.9 KiB come from?`,
      options: [
        { t: 'The Bloom filters stored next to every file', why: 'Bloom filters are tiny: about a byte or so per key. They can\'t account for nine times the record.' },
        { t: 'Rewrites at each flush and compaction', ok: true },
        { t: 'Only its write-ahead log, nothing else', why: 'The log is written once per record. The rest comes later: the memtable flush writes the record again, and every compaction that merges its file writes it once more.' },
      ],
      explain: `Right. A record is written to the log, again when the memtable flushes, and again each time compaction merges its file into a bigger one. Sequential writes, but several of them.`,
    },
    {
      kind: 'choice',
      eyebrow: 'Write amplification',
      title: 'And the B-tree’s?',
      body: `The B-tree wrote about **1.6 KiB** per 0.1 KiB record. What made up most of that?`,
      options: [
        { t: 'A whole 4 KiB page per small change', ok: true },
        { t: 'Its write-ahead log, which logs every byte twice', why: 'The log holds each change once, and it\'s small. The big cost is elsewhere: what has to be written back to the data file.' },
        { t: 'Splitting a page on every single insert', why: 'Splits happen only when a page is full, which is rare. Most inserts just change one page, but that whole page is written back.' },
      ],
      explain: `Both engines pay, in different ways. The LSM-tree rewrites data as files are merged. The B-tree rewrites full pages for tiny changes (here a few inserts share each page write). For typical workloads the LSM-tree comes out lower, partly because its files have no half-empty pages and compress well. Lower write amplification means **more writes per second** from the same disk.`,
    },
    {
      kind: 'info',
      eyebrow: 'The catch',
      title: 'Why the LSM-tree paused',
      body: `New writes keep becoming new SSTables, and compaction merges them in the background on the **same disk**. During a flood of writes, compaction can fall behind, and unmerged files pile up. If the engine kept flushing anyway, every read would have to check more and more files, so reads would get slower and slower.\n\nSo the engine does something blunt: it **pauses incoming writes** until compaction catches up. Slowing the sender down when the receiver can't keep up is called **backpressure** (RocksDB is one engine that does this).\n\nOn average the LSM-tree still won. But a few unlucky writes waited much longer than the rest, a **latency spike**. The B-tree was slower, but steadier.`,
    },
    {
      kind: 'choice',
      eyebrow: 'Predict',
      title: 'Round 2: reads',
      body: `Now a thousand **point lookups** of random existing keys. The LSM-tree has a Bloom filter on every SSTable. Who wins?`,
      options: [
        { t: 'The LSM-tree, thanks to its Bloom filters', why: 'Bloom filters cut wasted reads, but they can\'t make an LSM read cheaper than "go straight to the one page that has it".' },
        { t: 'The B-tree, modestly', ok: true },
        { t: 'The B-tree, by a mile', why: 'Run it and see. With Bloom filters the gap is fairly small.' },
      ],
      explain: `The B-tree has **exactly one place** for each key. An LSM read may have to consult several SSTables, and Bloom filters only make the extra ones cheap, not free.\n\nOne detail before you run it: last lesson, a lookup read **one page per level**. Real databases keep the upper levels, which are few and constantly used, **cached in memory**. So only the leaf page actually comes off the disk, which is why you'll see the B-tree at about one disk read per lookup.`,
    },
    {
      kind: 'do',
      eyebrow: 'Round 2',
      title: 'Lookups and range scans',
      body: `Run both workloads and compare the read patterns in the disk strips.\n\nA hollow cyan block is a **wasted read**: a Bloom filter said "maybe", the file was opened, and the key wasn't there.`,
      actions: [run('reads', 'bench 1,000 point lookups'), run('ranges', 'bench 100 range scans')],
      goal: (s) => ran(s, 'reads') && ran(s, 'ranges'),
      goalText: 'Run both read workloads',
    },
    {
      kind: 'do',
      eyebrow: 'Round 3',
      title: 'Hot keys',
      body: `A thousand updates, all to the same **10 keys**, like a like-counter on a few viral posts.\n\nRemember those cached pages? Predict the result before you run it.`,
      actions: [run('hot', 'bench 1,000 hot-key updates', 'amber')],
      goal: (s) => ran(s, 'hot'),
      goalText: 'Run the hot-key workload',
    },
    {
      kind: 'info',
      eyebrow: 'Round 3',
      title: 'Why it was a tie',
      body: `Both engines soak up repeated overwrites **in memory**. The B-tree's few hot pages stay cached and are only written back now and then. The LSM-tree's memtable takes each update, and a flush writes just the 10 keys. Each writes its log entry per update, and little else.\n\nThere's one difference, on the scorecard: the LSM-tree's **disk space crept up**. Every flush writes the latest versions to a new SSTable, while the older copies sit in older files until compaction throws them away.`,
    },
    {
      kind: 'do',
      eyebrow: 'Round 4',
      title: 'Disk space after deletes',
      body: `Look at **disk space used** on the scorecard: the small | marks show where each engine started, next to the raw data size.\n\nNow delete half the keys, then compare both bars with where they started.`,
      actions: [run('deletes', 'bench delete half the keys', 'rose')],
      goal: (s) => ran(s, 'deletes'),
      goalText: 'Run the delete workload',
    },
    {
      kind: 'choice',
      eyebrow: 'Apply it',
      title: 'Pick an engine',
      body: `You're building a service that ingests **millions of sensor readings per minute**. They're queried occasionally, mostly as "the last hour of readings from sensor X". Range scans, which the B-tree just won. Which engine would you start with?`,
      options: [
        { t: 'An LSM-tree, for the write flood', ok: true },
        { t: 'A B-tree, because the queries are range scans', why: 'The B-tree does win range scans, but here they\'re occasional. Millions of writes a minute is the part that can break the system.' },
        { t: 'It doesn\'t matter at this scale', why: 'At millions of writes a minute, write amplification and random I/O decide whether the disk keeps up at all.' },
      ],
      explain: `Choose for the **dominant** cost. A firehose of writes is the LSM-tree's home turf. The occasional range scan is slower, but affordable. It's even helped here: recent readings live in the newest SSTables, so a "last hour" query only touches a few files. That's why many time-series and logging databases are built on LSM-trees. A database of customer orders, read and updated a few rows at a time, is the classic B-tree case.`,
    },
    {
      kind: 'choice',
      eyebrow: 'The honest answer',
      title: 'Score the rounds',
      body: `The **rounds** row under the lanes shows every winner. Which summary matches it, *and* gives the right reason for each result?`,
      options: [
        { t: 'LSM: inserts and lookups, since Bloom filters make every read free. B-tree: ranges and deletes, since it writes no tombstones', why: 'Check the rounds row: the B-tree won lookups (Bloom filters make wasted reads cheap, not free), and deletes went to the LSM-tree, whose tombstones are tiny and whose compaction reclaims space.' },
        { t: 'B-tree: inserts, since each touches one page. LSM: ranges, since its files are sorted. Everything else: a tie', why: 'One page per insert, but scattered and rewritten whole. That\'s why the B-tree lost Round 1. And sorting doesn\'t save the LSM-tree on ranges: it still has to check every SSTable.' },
        { t: 'LSM: inserts, deletes (sequential writes). B-tree: lookups, ranges (one place per key). Hot keys: tie (both cache them)', ok: true },
      ],
      explain: `So which engine is faster? **It depends on the workload.** LSM-trees lean towards writes, B-trees towards reads, but real results also depend on key and value sizes, how often you overwrite, cache size and hardware. Benchmarks are notoriously sensitive to these details, so test with *your* workload. And it isn't a strict either/or: some engines blend the two, for example several B-trees merged LSM-style.`,
    },
    {
      kind: 'info',
      eyebrow: 'What’s next',
      title: 'A different kind of question',
      body: `Both engines are built for **transactions**: fetch *this* user, update *that* order, a few rows at a time.\n\nBut analysts ask questions like "total revenue per store, per month, over three years", which touch *billions* of rows but only a few columns. For those, storing data row by row is the wrong shape entirely.\n\nNext: **column storage**.`,
    },
    {
      kind: 'done',
      title: 'You ran the race.',
      body: `You know what each engine is good at, and why. More importantly, you know to distrust any benchmark that wasn't run on *your* workload.`,
      recap: [
        'LSM-trees turn writes into large sequential I/O, which is great for write-heavy loads',
        'B-trees give fast, predictable reads and cheap range scans; upper pages stay cached in memory',
        'Write amplification: disk bytes ÷ data bytes. Both engines pay it, B-trees often more',
        'When compaction falls behind, an LSM engine applies backpressure, which causes latency spikes',
        'B-trees fragment after deletes; LSM compaction reclaims space',
        'Always benchmark with your own workload',
      ],
    },
  ],
}
