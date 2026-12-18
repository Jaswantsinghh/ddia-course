// Lesson 3.4: declarative vs imperative queries, query optimizers, and dataframes / arrays.
// Original explanations and dataset; concepts follow DDIA (2nd ed.) Chapter 3 (query languages,
// "DataFrames, Matrices, and Arrays").
import { useQuery } from '../sim/ch3Query'
import Ch3QueryStage from '../stage/Ch3QueryStage'

export const declarative = {
  id: 'declarative',
  store: useQuery,
  Stage: Ch3QueryStage,
  chapter: 3,
  num: '3.4',
  title: 'Declarative queries: say what, not how',
  blurb: 'Race a hand-written loop against a one-line query, then watch the query get faster without anyone touching it.',
  minutes: 10,
  steps: [
    {
      kind: 'info',
      eyebrow: 'Two ways to ask',
      title: 'How, or what?',
      body: `A shop wants every order shipped to **Lisbon**.\n\nOn the left, the **imperative** way: code in *your app* that spells out *how*: go through every order, in this order, and keep the matching ones. The database can only hand it rows one by one, the way it asked.\n\nOn the right, the **declarative** way: a query that only says *what* you want. It doesn't say how to find it; the database decides that for itself.\n\nUnder each one, the orders table is drawn as 100 blocks of rows. The outlined blocks hold the Lisbon orders.`,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'Compare',
      title: 'Run both',
      body: `Run your loop and the query on today's 10,000 orders. Blocks turn cyan as they're read.`,
      actions: [
        { label: 'run your loop', run: (db) => db.run('loop') },
        { label: 'run the query', run: (db) => db.run('query') },
      ],
      goal: (s) => s.runsSmall >= 2 && s.lanes.loop && s.lanes.query,
      goalText: 'Run both on 10,000 orders',
    },
    {
      kind: 'info',
      eyebrow: 'A draw',
      title: 'Same answer, same work',
      body: `Both read all 10,000 rows. With nothing better available, the database had to scan the whole table too, just like your loop.\n\nSo far, declarative buys you nothing. The difference shows up when things change.`,
    },
    {
      kind: 'do',
      eyebrow: 'Things change',
      title: 'Grow the shop, add an index',
      body: `A year later there are **a million** orders. Someone adds an **index** on the city column: a lookup structure that knows which rows belong to which city.\n\nDo both, then run the loop and the query again. Nobody edits either one. Watch the plan line under the query.`,
      actions: [
        { label: 'the shop grows to 1,000,000 orders', run: (db) => db.grow(), once: true, accent: 'amber' },
        { label: 'add an index on city', run: (db) => db.addIndex(), once: true, accent: 'amber' },
        { label: 'run your loop', run: (db) => db.run('loop') },
        { label: 'run the query', run: (db) => db.run('query') },
      ],
      goal: (s) => s.rows === 1_000_000 && s.index && s.runsAfterIndex.loop && s.runsAfterIndex.query,
      goalText: 'Grow, add the index, then run both again',
    },
    {
      kind: 'info',
      eyebrow: 'Name it',
      title: 'The query optimizer',
      enter: (db) => { if (!db.runsAfterIndex.query || !db.runsAfterIndex.loop) db.seed('indexed') },
      body: `The query read **50,000** rows instead of a million, and nobody changed a line of it (third meter). That's 20× fewer rows but about **9× faster**, because fetching a row through an index costs more than reading the next row in a scan.\n\nThe part of the database that picks *how* to answer a query is the **query optimizer**. It looks at what's available (indexes, table sizes, how many cores) and chooses a **plan**. When things change, it can choose a better one. Lesson 2.4 called SQL an abstraction; this is what that buys you.\n\nYour loop can't benefit: it says "check every row, in this order", so that's what it does forever. The more a query leaves unsaid, the more room the database has to be clever, including spreading the work across several machines.`,
    },
    {
      kind: 'choice',
      eyebrow: 'Check yourself',
      title: 'Who benefits?',
      body: `Next year's database version learns to read a table using all 8 cores at once. Without changing any code, whose search gets faster?`,
      options: [
        { t: 'Both: faster software speeds everything up', why: 'The loop asked for one row at a time, in order. The database must respect that, so it can\'t split the loop\'s work across cores.' },
        { t: 'The loop\'s, since it\'s simpler', why: 'Simpler to read, but it fixes the method in place. The database can\'t reorganise work the code has already spelled out.' },
        { t: 'Only the query\'s', ok: true },
      ],
      explain: `The query never said "one row at a time", so the database is free to split the table into 8 parts and read them at once. **Saying what, not how** is what leaves room for improvement.`,
    },
    {
      kind: 'do',
      eyebrow: 'Another shape',
      title: 'Pivot rows into a matrix',
      stage: { view: 'frame' },
      body: `Declarative isn't only SQL. A **dataframe** is a table you transform step by step in code (examples: pandas, R), and many of its steps say *what*: "pivot this", and the library decides how.\n\nMachine-learning code usually wants **numbers in a grid**: a **matrix**, with one row per person and one column per film. Pivot the ratings into one and watch each rating land in its cell.`,
      actions: [
        { label: 'pivot ratings into a matrix', run: (db) => db.pivot(), once: true },
      ],
      goal: (s) => s.pivoted,
      goalText: 'Pivot the ratings',
    },
    {
      kind: 'choice',
      eyebrow: 'Read the grid',
      title: 'What do the dashes mean?',
      stage: { view: 'frame' },
      enter: (db) => { if (!db.pivoted) db.pivot() },
      body: `11 of the 20 cells hold a dash. What should a recommendation model make of them?`,
      options: [
        { t: 'Those people gave those films zero stars', why: 'A zero would be a real rating. The dash means there\'s no rating at all, which is a very different thing.' },
        { t: 'Nothing is known: they haven\'t rated those films', ok: true },
        { t: 'Those cells are errors and the rows should be dropped', why: 'They\'re expected. Each person rates only a few films, so most cells are empty.' },
      ],
      explain: `Real rating matrices are mostly empty (**sparse**): millions of people, millions of items, a handful of ratings each. Guessing the missing cells is exactly what a recommender does. A matrix makes that question easy to state; rows make it awkward.`,
    },
    {
      kind: 'done',
      title: 'Chapter 3, taken apart.',
      body: `That's Chapter 3: documents and tables, graphs, event logs and matrices are all shapes for the same facts, and declarative queries let the database choose how to search each one. Next, Chapter 4 goes under the hood: you'll build a database out of a single file and see how indexes actually work.`,
      recap: [
        'Imperative code says how; declarative queries say what',
        'The query optimizer picks a plan from what\'s available',
        'Add an index and the query speeds up with no code change',
        'Leaving the method unsaid lets the database use many cores',
        'Dataframes and matrices suit analysis and machine learning',
      ],
    },
  ],
}
