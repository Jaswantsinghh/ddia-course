// Lesson 1.2: systems of record vs derived data.
// Original explanations; concepts follow DDIA (2nd ed.) Chapter 1, "Systems of Record and Derived Data".
import { useDerived, drift } from '../sim/ch1Derived'
import Ch1DerivedStage from '../stage/Ch1DerivedStage'

const allInSync = (s) => !s.lost.source && !s.lost.cache && !s.lost.index && !s.lost.stats && drift(s).total === 0

export const derivedData = {
  id: 'derived-data',
  store: useDerived,
  Stage: Ch1DerivedStage,
  chapter: 1,
  num: '1.2',
  title: 'Derived data: the original and its copies',
  blurb: 'One database holds the facts. Caches, search indexes and dashboards are copies you can throw away and rebuild.',
  minutes: 10,
  steps: [
    {
      kind: 'info',
      eyebrow: 'Follow the data',
      title: 'One original',
      body: `A furniture shop keeps its products in one database, on the left. Every fact (this lamp costs $55) is written there **first**, and **only once**.\n\nThat database is the **system of record**, also called the *source of truth*. If anything else ever disagrees with it, this is the one to believe.`,
      stage: { only: 'source' },
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'Follow the data',
      title: 'Meet the copies',
      body: `On the right are three stores built *from* the source. Look at each one: the shell says what it keeps and why.\n\nAll three hold **derived data**: copies of the source, reshaped so that one particular kind of read is fast.`,
      stage: { meet: true },
      actions: [
        { label: 'show cache', run: (db) => db.meet('cache') },
        { label: 'show search index', run: (db) => db.meet('index') },
        { label: 'show analytics', run: (db) => db.meet('stats') },
      ],
      goal: (s) => s.met.length >= 3,
      goalText: 'Look at all three copies',
    },
    {
      kind: 'do',
      eyebrow: 'Writes',
      title: 'Change a price',
      body: `The dashed lines are **pipelines**: jobs that copy each change from the source to the copies.\n\nUpdate the desk lamp. Watch the order: the source changes **first**, then dots travel down the pipelines to the copies that need to know.\n\nThe search index gets no dot. It only stores product *names*, and a price change doesn't touch any.`,
      actions: [{ label: 'update desk lamp → $49', run: (db) => db.update(1, 49), once: true, accent: 'amber' }],
      goal: (s) => s.writes >= 1 && !s.busy,
      goalText: 'Update a price',
    },
    {
      kind: 'do',
      eyebrow: 'Reads',
      title: 'Search the shop',
      body: `Reads are where copies earn their keep. To answer "which products mention *desk*?", the source would have to read every row. The **search index** answers straight away with product ids.\n\nEach product is then fetched from the **cache** if it's there, and from the **source** if not.`,
      actions: [
        { label: 'search "desk"', run: (db) => db.search('desk') },
        { label: 'search "lamp"', run: (db) => db.search('lamp') },
      ],
      goal: (s) => s.reads >= 1 && !s.busy,
      goalText: 'Run a search',
    },
    {
      kind: 'do',
      eyebrow: 'Drift',
      title: 'Break the pipeline',
      body: `Pipelines fail: a job crashes, or someone forgets to update the cache. Pause the pipeline **first**, then make two changes.\n\nThe copies keep answering questions, confidently and wrongly. Their badges turn **stale**, and the **stale values** meter counts how many things in the copies now disagree with the source.`,
      actions: [
        { label: 'pause pipeline', run: (db) => db.setProp(false), once: true, accent: 'rose' },
        // Both changes wait for the pause, so the copies always fall behind (the next quiz depends on it).
        { label: 'update oak desk → $199', run: (db) => (db.prop ? db.notYet("UPDATE products SET price = 199 WHERE name = 'oak desk'", 'pause the pipeline first') : db.update(2, 199)), once: true, accent: 'amber' },
        { label: 'add "desk mat" $25', run: (db) => (db.prop ? db.notYet("INSERT INTO products VALUES ('desk mat', 25)", 'pause the pipeline first') : db.insert('desk mat', 25)), once: true, accent: 'amber' },
      ],
      goal: (s) => !s.prop && drift(s).total >= 2 && !s.busy,
      goalText: 'Make the copies drift from the source',
    },
    {
      kind: 'choice',
      eyebrow: 'Who’s right?',
      title: 'Two prices for one desk',
      // Read the two prices off the stage, so the question always describes what's on screen.
      get body() {
        const s = useDerived.getState()
        const cached = s.cache?.[2]?.price ?? 240
        const real = s.source.find((p) => p.id === 2)?.price ?? 199
        return `A customer buys the oak desk. The product page (served from the cache) says **$${cached}**. The system of record says **$${real}**. What should they be charged?`
      },
      keepStage: true,
      options: [
        { t: '$199, the price in the system of record', ok: true },
        { t: '$240, the price the customer saw on the page', why: 'Showing $240 was a bug: the cache missed an update. The real price is the one in the source.' },
        { t: 'Whichever of the two is lower, to be safe', why: 'Kind, but it\'s not a rule a system can work by. Next time the stale copy might be the cheaper one.' },
      ],
      explain: `When a copy disagrees with the system of record, **the copy is wrong**. That one rule settles every argument. It also tells you how to fix things: throw the copy away and build it again from the source.`,
    },
    {
      kind: 'do',
      eyebrow: 'Disposable',
      title: 'Delete it. Rebuild it.',
      body: `Derived data is a spare copy *on purpose*. You can always recreate it from the source.\n\n1. Drop the search index entirely.\n2. Turn the pipeline back on.\n3. Rebuild every copy by reading the source, row by row.`,
      actions: [
        { label: 'drop search index', run: (db) => db.wipe('index'), once: true, accent: 'rose' },
        { label: 'resume pipeline', run: (db) => db.setProp(true), once: true },
        { label: 'rebuild all from source', run: (db) => db.rebuildAll(), accent: 'amber' },
      ],
      goal: (s) => s.wiped >= 1 && s.prop && allInSync(s) && !s.busy,
      goalText: 'Get all three copies back in sync',
    },
    {
      kind: 'choice',
      eyebrow: 'The other way round',
      title: 'What if you lose the source?',
      body: `If the system of record were destroyed, could you rebuild it from the three copies?`,
      options: [
        { t: 'Yes: the cache holds whole rows, so copy those back', why: 'It holds whole rows, but only for the few popular items. The rest were never cached.' },
        { t: 'Yes: combine all three and nothing is missing', why: 'Combining doesn\'t help when none of them kept the missing facts. The index has no prices, and the summary has only totals.' },
        { t: 'Only partly: each copy kept just its own slice', ok: true },
      ],
      explain: `Each copy kept only the slice it needed for its job: the cache has popular items, the index has words, the summary has totals. Let's see how bad it gets.`,
    },
    {
      kind: 'do',
      eyebrow: 'Disaster',
      title: 'Lose the source of truth',
      body: `Destroy the system of record, then try to rebuild it from the copies.\n\nThe copies' badges change to **no source**: they still answer questions, but there's nothing left to check them against or rebuild them from.`,
      actions: [
        { label: 'drop the system of record', run: (db) => db.loseSource(), once: true, accent: 'rose' },
        { label: 'rebuild source from copies', run: (db) => db.recover(), once: true, accent: 'amber' },
      ],
      goal: (s) => s.recoverTried && !s.busy,
      goalText: 'Attempt the recovery',
    },
    {
      kind: 'info',
      eyebrow: 'The takeaway',
      title: 'It’s a role, not a product',
      body: `The same database software can play either part. A company might run one copy of it as the source of truth, and a second copy of the same software as a cache that it rebuilds every night. **What makes something a source or a copy is how you use it**, not what it's called.\n\nDrawing those arrows (what is copied from what) makes a messy system easy to understand. It also raises a hard question: if someone asks you to *delete their data*, how many copies do you have to track down? We'll come back to that at the end of the course.`,
    },
    {
      kind: 'done',
      title: 'You kept one source of truth.',
      body: `Analytics warehouses, caches and search indexes are all derived data. Later chapters look at the pipelines that keep them up to date.`,
      recap: [
        'The system of record holds each fact once and is written first',
        'Derived data is a spare copy, reshaped so reads are fast',
        'When they disagree, the system of record wins',
        'Lost copies can be rebuilt; a lost source usually can\'t',
        'Source or copy is a role, not a product',
      ],
    },
  ],
}
