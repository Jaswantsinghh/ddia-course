// Lesson 1.5: microservices, and data systems and the law (erasure, data minimization).
// Split out of lesson 1.4. Original explanations and example (a bike-share app); concepts follow
// DDIA (2nd ed.) Chapter 1, "Distributed Versus Single-Node Systems" (microservices) and
// "Data Systems, Law, and Society".
import { useLaw, holding } from '../sim/ch1Law'
import Ch1LawStage from '../stage/Ch1LawStage'

const SVC = { mode: 'services' }
const ERASE = { mode: 'erase' }

export const microLaw = {
  id: 'microservices-law',
  store: useLaw,
  Stage: Ch1LawStage,
  chapter: 1,
  num: '1.5',
  title: 'Microservices and the law: costs beyond the code',
  blurb: 'Split one app into services and follow a request across the network. Then try to erase one person from every copy of their data.',
  minutes: 8,
  steps: [
    {
      kind: 'info',
      eyebrow: 'Think twice',
      title: 'One program goes a long way',
      body: `Lesson 1.4 spread one app across the world, and the network sent the bill: failures, timeouts, outcomes nobody knows. A single modern server is enormous, and for many apps one machine is plenty.\n\nThe same question comes up *inside* an app. Here's a bike-share app with four parts, each looked after by a different team. Right now all four live in **one program**.`,
      stage: SVC,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'One program',
      title: 'Follow one rental',
      body: `Trace a "rent a bike" request. Each part does its job and hands over to the next with an ordinary **function call**: no network involved.`,
      stage: SVC,
      actions: [{ label: 'trace "rent a bike"', run: (db) => db.rent() }],
      goal: (s) => s.traces >= 1 && !s.busy,
      goalText: 'Trace a rental',
    },
    {
      kind: 'do',
      eyebrow: 'Microservices',
      title: 'Split it into services',
      body: `**Microservices** split one app into many small programs, each owned and deployed by its own team, that talk to each other over the network.\n\n1. Split the app.\n2. Trace a rental again.\n3. Make payments slow, then trace once more.`,
      stage: SVC,
      actions: [
        { label: 'split the app into 4 services', run: (db) => db.splitUp(), once: true },
        { label: 'trace "rent a bike"', run: (db) => db.rent() },
        { label: 'slow down payments', run: (db) => db.slowPayments(), once: true, accent: 'rose' },
      ],
      goal: (s) => s.split && s.splitTraces >= 1 && s.unknown >= 1 && !s.busy,
      goalText: 'Trace a rental across services, then with payments slow',
    },
    {
      kind: 'info',
      eyebrow: 'Why bother?',
      title: 'A people problem',
      body: `So why do companies split? Look at the **things to deploy** meter. With one program, every team's change ships in the same release, so teams wait for each other. With services, each team ships on its own schedule.\n\nThat's the real benefit: microservices mainly solve a **people** problem, letting many teams work without blocking one another. The technical side gets harder: more network hops, more ways to fail, more things to watch.`,
      stage: SVC,
    },
    {
      kind: 'choice',
      eyebrow: 'Your call',
      title: 'The four-person startup',
      body: `A startup has four engineers and a few thousand users. The CTO wants to split the product into 12 microservices "to be ready for growth". What would you advise?`,
      stage: SVC,
      options: [
        { t: 'Yes: splitting now avoids a painful rewrite later', why: 'They\'d pay the full cost of 12 services today, for growth that may never come. Splitting later is work, but it\'s work you only do if you need it.' },
        { t: 'Keep one app until something really forces a split', ok: true },
        { t: 'Split, as long as each service gets its own database', why: 'That\'s good practice *for* microservices, but it doesn\'t answer whether four people need twelve of them.' },
      ],
      explain: `With four people there's no coordination problem for microservices to solve. They'd just get twelve things to deploy, twelve sets of logs and a lot of network calls. Spread out when something forces you to, not before.`,
    },
    {
      kind: 'info',
      eyebrow: 'Beyond engineering',
      title: 'Data about people',
      body: `One last trade-off isn't technical. Laws like the EU's **GDPR** give people the right to have their data **erased**.\n\nRider 42 has asked the bike-share app to forget them. On the left is everywhere the app keeps data.\n\nThe ride log is **append-only**: new lines only ever go on the end, and old lines are never edited in place, because that makes writing fast and safe. Removing one person from the middle of it is harder than it sounds.`,
      stage: ERASE,
    },
    {
      kind: 'do',
      eyebrow: 'Erasure',
      title: 'Forget rider 42',
      body: `1. Find every copy of rider 42.\n2. Delete them from the riders table.\n3. Rewrite the ride log without them.\n4. Rebuild the analytics copy from the source.\n\nThe nightly backup can't be edited at all. It only clears when old backups are deleted on schedule.`,
      stage: ERASE,
      actions: [
        { label: 'find rider-42 everywhere', run: (db) => db.find(), once: true },
        { label: 'DELETE FROM riders WHERE id = 42', run: (db) => db.deleteRider(), once: true, accent: 'amber' },
        { label: 'rewrite the ride log without rider-42', run: (db) => db.rewriteLog(), once: true, accent: 'amber' },
        { label: 'rebuild analytics from the source', run: (db) => db.rebuildStats(), accent: 'amber' },
      ],
      goal: (s) => { const h = holding(s); return s.found && !h.riders && !h.log && !h.stats && !s.busy },
      goalText: 'Leave rider 42 only in the backup',
    },
    {
      kind: 'choice',
      eyebrow: 'Data minimization',
      title: 'The data nobody uses',
      body: `The app keeps every rider's full GPS trail forever, "in case it's useful one day". Nobody has used it yet. Which change makes the next erasure request easiest?`,
      stage: ERASE,
      keepStage: true,
      options: [
        { t: 'Keep each trail only until the ride is billed', ok: true },
        { t: 'Encrypt every trail and keep them forever', why: 'Encrypted data is still data you hold: it still has to be found and erased, and it can still be demanded by a court.' },
        { t: 'Copy the trails into the warehouse for analysts', why: 'That\'s one more copy to track down the next time someone asks to be forgotten.' },
      ],
      explain: `That's **data minimization**: don't keep what you don't need. Data you never stored can't leak, can't be demanded by a court, and never has to be erased.`,
    },
    {
      kind: 'done',
      title: 'Chapter 1, taken apart.',
      body: `That's Chapter 1: every choice is a trade-off. Spread out when you must, stay simple when you can, and keep only the data you need. Next, Chapter 2: how to say precisely what "fast", "reliable" and "scalable" mean.`,
      recap: [
        'One program goes a long way; split only when something forces you to',
        'Microservices solve a people problem and add network costs',
        'Erasing a person means finding every copy, including append-only files',
        'Backups and derived copies hold data long after the source forgets it',
        'Data you never keep can\'t leak and never needs erasing',
      ],
      stage: ERASE,
    },
  ],
}
