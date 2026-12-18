// Lesson 1.1: two kinds of work — operational (OLTP) vs analytical (OLAP) systems.
// Original explanations; concepts follow DDIA (2nd ed.) Chapter 1, "Operational Versus Analytical Systems".
import { useWork } from '../sim/ch1Workload'
import Ch1WorkloadStage from '../stage/Ch1WorkloadStage'

export const oltpOlap = {
  id: 'oltp-olap',
  store: useWork,
  Stage: Ch1WorkloadStage,
  chapter: 1,
  num: '1.1',
  title: 'OLTP vs OLAP: two kinds of work',
  blurb: 'The app’s database and the analyst’s questions want opposite things. Watch one slow the other down, then split them apart.',
  minutes: 11,
  steps: [
    {
      kind: 'info',
      eyebrow: 'Welcome',
      title: 'How this course works',
      body: `This course follows the book *Designing Data-Intensive Applications*. Instead of reading about databases, you'll **poke at small live ones** and watch what happens.\n\nWhen you reach your first command, a short tour points out the parts of the screen. After that, the **?** at the top right replays it any time.\n\nOne idea runs through this whole first chapter: **every choice in data systems is a trade-off**. You win something and you pay for it somewhere else.`,
      stage: { quiet: true },
      enter: (db) => db.reset(),
    },
    {
      kind: 'info',
      eyebrow: 'Meet the shop',
      title: 'A database that never sleeps',
      body: `This is the **orders database** of a small grocery chain with four stores: **N**orth, **S**outh, **E**ast and **W**est.\n\nThe dots at the top are five shoppers using the app. When one sends a request, their dot lights up, and the order they touch flashes: cyan when they **look it up**, amber when they **change** it.\n\nWatch the line under the table. It shows **latency**: how long each customer waits for an answer, in milliseconds. Right now it's low and calm.`,
    },
    {
      kind: 'do',
      eyebrow: 'Point queries',
      title: 'Be a customer',
      body: `Do what the app does all day: fetch one order, then edit another.\n\nEvery order has a **key**, a unique label used to find it (here, its number, like #12). Each request goes straight to **one row by its key**. That's called a **point query**. The app runs millions of them, and every one has to be quick, because a person is waiting.`,
      actions: [
        { label: 'get order #12', run: (db) => db.userGet(12) },
        { label: 'update order #7 → $64', run: (db) => db.userUpdate(7, 64), once: true, accent: 'amber' },
      ],
      goal: (s) => s.userManual >= 2,
      goalText: 'Run both requests',
    },
    {
      kind: 'choice',
      eyebrow: 'A different question',
      title: 'Enter the analyst',
      body: `Management asks: **what was the total revenue of each store?** How many rows does the database have to read to answer that?`,
      options: [
        { t: 'Four: one saved total per store', why: 'There\'s no row that holds a store\'s total. Totals don\'t exist until something adds up the orders.' },
        { t: 'Every order the shop has ever taken', ok: true },
        { t: 'Only orders changed since the last report', why: 'That works if someone kept running totals, but nobody did. From scratch, the answer needs every order.' },
      ],
      explain: `Right. A report like this **reads everything** and boils it down to a few numbers (a sum, a count, an average). That's an **aggregate**. It's the opposite shape of a point query: few queries, each one huge.`,
    },
    {
      kind: 'do',
      eyebrow: 'Collision',
      title: 'Run the report on the live database',
      body: `Let the analyst run their report straight on the database the customers are using right now. Engineers call that the **production** database.\n\nWatch the **latency line** and the **slow requests** meter while the scan sweeps through the table.`,
      actions: [{ label: 'run revenue report on the live db', run: (db) => db.report('oltp') }],
      goal: (s) => s.analystRuns >= 1 && s.slow > 0,
      goalText: 'Run the report and see what customers feel',
    },
    {
      kind: 'info',
      eyebrow: 'Two worlds',
      title: 'OLTP and OLAP',
      body: `You just saw two kinds of work fighting over one machine.\n\n**Running the app (OLTP).** Lots of tiny reads and writes by key, from customers. The data is the *current* state of things.\n\n**Answering questions (OLAP).** A few huge read-only scans that add up many rows, from analysts. The data is the *history* of what happened.\n\nThe acronyms stand for *online transaction processing* and *online analytical processing*. You'll see them everywhere.`,
    },
    {
      kind: 'choice',
      eyebrow: 'The fix',
      title: 'How do you stop the slowdowns?',
      // The number comes from the run the learner just did, so the card always matches the stage.
      get body() {
        const peak = useWork.getState().runs.oltp?.peak
        const felt = peak ? `While one report ran, customers waited up to **${peak} ms** for answers that normally take a few.` : 'While one report ran, customers waited hundreds of milliseconds for answers that normally take a few.'
        return `${felt} They can't wait like that every time someone in finance gets curious. What do most companies do?`
      },
      options: [
        { t: 'Give analysts their own copy of the data', ok: true },
        { t: 'Buy a much bigger server for the database', why: 'It buys time, but a single big report can still eat a whole machine, however large it is.' },
        { t: 'Only allow reports at night, when it\'s quiet', why: 'That helps a little, but analysts need answers during the day, and big companies have no quiet hours.' },
      ],
      explain: `That copy is a **data warehouse**: a separate, read-only database built for big scans. Analysts can hammer it as hard as they like, and the orders database never notices.`,
    },
    {
      kind: 'do',
      eyebrow: 'Data warehouse',
      title: 'Build the warehouse with ETL',
      body: `The copy is filled by a pipeline with three stages:\n\n**Extract**: read the data out of the app's databases.\n**Transform**: clean it up and reshape it for analysis. Watch it spell out store names and add dates.\n**Load**: write it into the warehouse.\n\nThe pipeline also pulls in an **inventory** database and a customer list from the sales team's **CRM** (customer-relationship management) tool. Data that lived in separate systems can now be queried together.`,
      actions: [{ label: 'run ETL', run: (db) => db.etl(), once: true, accent: 'amber' }],
      goal: (s) => s.etlRuns >= 1,
      goalText: 'Load the warehouse',
    },
    {
      kind: 'do',
      eyebrow: 'Data warehouse',
      title: 'Same report, new home',
      body: `Run the identical report, this time **on the warehouse**. The faint line on the latency chart is the spike from the live-database run, kept so you can compare the two.\n\nWarehouses also store data differently inside, which is why the scan is faster too. You'll see how later in the course.`,
      actions: [{ label: 'run revenue report on warehouse', run: (db) => db.report('wh') }],
      goal: (s) => s.whQueries >= 1,
      goalText: 'Run the report on the warehouse',
    },
    {
      kind: 'do',
      eyebrow: 'The price',
      title: 'A copy is always a little behind',
      body: `Here's the trade-off. The warehouse is a **snapshot**. New orders keep arriving in the live database, and the copy doesn't know about them until the pipeline runs again.\n\n1. Place two new orders.\n2. Rerun the report on the warehouse: the totals are **stale** (out of date).\n3. Run ETL again to catch up.`,
      actions: [
        { label: 'new order: West $90', run: (db) => db.newOrder('West', 90), once: true, accent: 'amber' },
        { label: 'new order: North $75', run: (db) => db.newOrder('North', 75), once: true, accent: 'amber' },
        { label: 'report on warehouse', run: (db) => db.report('wh') },
        // Refreshing before the stale report would hide the very thing this step is about.
        { label: 'run ETL', run: (db) => (db.wh && db.wh.version !== db.version && db.staleReports === 0 ? db.notYet('run etl', 'rerun the report on the warehouse first, to see it go stale') : db.etl()), accent: 'amber' },
      ],
      goal: (s) => s.staleReports >= 1 && s.etlRuns >= 2 && s.wh && s.wh.version === s.version,
      goalText: 'See a stale report, then refresh the warehouse',
    },
    {
      kind: 'info',
      eyebrow: 'Relatives',
      title: 'Data lakes and streams',
      body: `Two cousins of the warehouse you'll meet again:\n\n**Data lake.** Some people want the raw files (logs, images, text) rather than tidy tables. A lake is cheap storage that keeps data in whatever form it arrived in.\n\n**Streams.** Running ETL once a night is too slow for some jobs. Sending every change the moment it happens lets analysis react within seconds.`,
    },
    {
      kind: 'choice',
      eyebrow: 'Edge case',
      title: 'When the line blurs',
      body: `A payment app must decide **while the customer is paying** whether a purchase looks like fraud. That means checking lots of their past orders, within a few milliseconds. Which fits best?`,
      options: [
        { t: 'A warehouse report after tonight\'s ETL has run', why: 'By tomorrow morning the money is long gone.' },
        { t: 'A single point query on the customer\'s latest order', why: 'Fraud shows up as a pattern across many orders. One row can\'t reveal it.' },
        { t: 'Fast analytics on fresh data, inside the request', ok: true },
      ],
      explain: `Some systems are built for exactly this: fast analytics on up-to-the-second data, close to the app. *(Examples, you don't need to remember these: ClickHouse, Druid.)* They don't replace the warehouse. They cover the cases where an answer is needed **during** a customer's request.`,
    },
    {
      kind: 'done',
      title: 'You split the workload.',
      body: `Almost every data architecture starts from this split. The rest of the course keeps coming back to it.`,
      recap: [
        'OLTP: many small point reads and writes by key, from customers',
        'OLAP: few huge scans that add up many rows, from analysts',
        'Running both on one machine slows the app down',
        'ETL copies data into a separate warehouse built for analysis',
        'The copy is always a little out of date, and that\'s the trade-off',
      ],
    },
  ],
}
