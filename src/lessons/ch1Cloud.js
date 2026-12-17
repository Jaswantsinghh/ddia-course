// Lesson 1.3: cloud services vs self-hosting, and cloud-native storage/compute separation.
// Original explanations; concepts follow DDIA (2nd ed.) Chapter 1, "Cloud Versus Self-Hosting".
import { useCloud, SPECTRUM } from '../sim/ch1Cloud'
import Ch1CloudStage from '../stage/Ch1CloudStage'

const SPEC = { mode: 'spectrum' }
const COST = { mode: 'cost' }
const DIS = { mode: 'disagg' }

export const cloudVsSelf = {
  id: 'cloud-vs-self',
  store: useCloud,
  Stage: Ch1CloudStage,
  chapter: 1,
  num: '1.3',
  title: 'Cloud vs self-hosted: rent or own?',
  blurb: 'Build or buy, rent or own. Simulate a day of traffic and see when the cloud saves money and when it costs more.',
  minutes: 11,
  steps: [
    {
      kind: 'info',
      eyebrow: 'Build or buy',
      title: 'Somebody has to run it',
      body: `Every database raises two questions: **who writes the software**, and **who keeps it running**?\n\nThe answers sit on a spectrum. At one end you write and run everything yourself. At the other you pay a company (a *vendor*) and only ever see a web page or an API.\n\nThe list on the left marks each layer of the job as **you** (your team does it) or **vendor** (someone you pay does it).`,
      stage: SPEC,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'The spectrum',
      title: 'Walk the spectrum',
      body: `Click through the options. Watch layers switch from **you** to **vendor**, and watch *your team's share* shrink.\n\nA **VM** (virtual machine) is a slice of someone else's computer that you rent. Notice what changes between **your own servers** and a **cloud VM**: only the hardware. You still install updates, take backups and add capacity yourself.`,
      stage: SPEC,
      actions: SPECTRUM.map((p, i) => ({ label: `${i + 1}. ${p.name}`, run: (db) => db.pick(i) })),
      goal: (s) => s.visited.length >= 4,
      goalText: 'Try at least four points',
    },
    {
      kind: 'choice',
      eyebrow: 'Rule of thumb',
      title: 'What should you build yourself?',
      body: `Almost nobody makes their own computer chips. So which things *are* worth doing in-house?`,
      stage: SPEC,
      options: [
        { t: 'Whatever is cheapest to build', why: 'Building is rarely the expensive part. Running and fixing it for years is.' },
        { t: 'What makes your business different from competitors', ok: true },
        { t: 'Everything important, so you never depend on a vendor', why: 'Plenty of important things (email, payroll, databases) are routine. Building them yourself means not building your product.' },
      ],
      explain: `The usual advice: build what's **core** to your business, the thing that makes you different. Buy what's routine. A database engine is routine for a grocery chain, and the whole business for a database company.`,
    },
    {
      kind: 'info',
      eyebrow: 'Money',
      title: 'Is the cloud cheaper?',
      body: `It depends on the **shape of your traffic**.\n\n**Capacity** is how much traffic your servers can handle at once. A **server-hour** is one server running for one hour: the unit you pay for.\n\nIf you own servers, you have to buy enough for your **busiest hour**, then pay for them all day. Cloud capacity can **follow the traffic** up and down, but each server-hour costs more (here, $1.90 against $1.00).\n\nOn the chart, the filled shape is the traffic, which is what the cloud bills you for. The dashed line is the servers you'd own. The red hatching is capacity you **paid for but didn't use**.`,
      stage: COST,
    },
    {
      kind: 'do',
      eyebrow: 'Simulate',
      title: 'A steady day',
      body: `First, a mature app whose traffic barely changes from hour to hour. Run the day and watch the two bills.`,
      stage: COST,
      actions: [{ label: 'simulate a steady day', run: (db) => db.runDay('steady'), accent: 'amber' }],
      goal: (s) => s.results.steady?.done,
      goalText: 'Run the steady day',
    },
    {
      kind: 'do',
      eyebrow: 'Simulate',
      title: 'Spiky days',
      body: `Now an analytics system. It sits almost idle, then an analyst runs a huge query and needs ten machines **right now**, for an hour.\n\nRun it. Then try the daytime-peak day too, and compare all three in the table.`,
      stage: COST,
      actions: [
        { label: 'simulate analytics bursts', run: (db) => db.runDay('bursty'), accent: 'amber' },
        { label: 'simulate a daytime peak', run: (db) => db.runDay('daily') },
      ],
      goal: (s) => s.results.bursty?.done,
      goalText: 'Run the analytics day',
    },
    {
      kind: 'choice',
      eyebrow: 'Verdict',
      title: 'When does owning win?',
      body: `Based on the days you just ran, when is owning your own servers the cheaper choice?`,
      stage: COST,
      options: [
        { t: 'Whenever there\'s a lot of traffic', why: 'The analytics day had the biggest peak of all, and the cloud still won. What matters is how *steady* the traffic is, not how much there is.' },
        { t: 'When traffic stays about the same all day', ok: true },
        { t: 'When traffic jumps between busy and quiet hours', why: 'That\'s the cloud\'s best case: you hand idle machines back instead of paying for them.' },
      ],
      explain: `Steady traffic favors owning. Spiky traffic favors renting. One thing the simulation leaves out is **people**: running a system your team doesn't know means hiring or training someone, and that can cost more than any machine.`,
    },
    {
      kind: 'choice',
      eyebrow: 'The catch',
      title: 'Your cloud database has a bug',
      body: `After the vendor updates their managed database, one of your queries gets 20× slower. What can you do?`,
      stage: COST,
      options: [
        { t: 'Roll back to the previous version', why: 'On a managed service the vendor decides which version runs, not you.' },
        { t: 'Read the server logs and fix it', why: 'You usually can\'t see inside the vendor\'s systems, let alone change them.' },
        { t: 'Report it to the vendor and wait', ok: true },
      ],
      explain: `That's the price of the cloud: **less control**. You can't fix problems yourself, and you wait out outages. Moving to another vendor is often hard because each one works differently. That's called **lock-in**.`,
    },
    {
      kind: 'info',
      eyebrow: 'Cloud native',
      title: 'Splitting storage from compute',
      body: `The cloud also changed how databases are **designed**.\n\nA classic server keeps its data on its own disk. If the machine dies, the data is stuck inside it.\n\nCloud-native systems keep the data in a separate **storage service**, such as an *object store*, which keeps copies of every file on many machines. *(Examples: Amazon S3 for storage; Snowflake and BigQuery are databases built this way.)*\n\nThe machines that do the work are called **nodes**. Here they're **stateless**: they keep nothing they can't afford to lose, because all the data lives in storage. So they can crash, be replaced, or be multiplied for one big query.`,
      stage: DIS,
    },
    {
      kind: 'do',
      eyebrow: 'Cloud native',
      title: 'Crash things and scale things',
      body: `1. Crash the **classic** server. It only comes back by restoring a backup, and anything written since that backup is gone.\n2. Crash a **cloud-native** compute node.\n3. Scale compute up to **4 nodes** for a big scan, then back down to **1**.\n\nThe trade-off: every read now has to travel over the **network**. That's the topic of the next lesson.`,
      stage: DIS,
      actions: [
        { label: 'crash the classic server', run: (db) => db.crashTrad(), once: true, accent: 'rose' },
        { label: 'crash a compute node', run: (db) => db.crashNode(), once: true, accent: 'rose' },
        { label: 'scale compute → 4', run: (db) => db.scale(4), accent: 'amber' },
        { label: 'scale compute → 1', run: (db) => db.scale(1) },
      ],
      goal: (s) => s.trad.crashes >= 1 && s.cnCrashes >= 1 && s.scaledMax >= 4 && s.nodes.length === 1 && !s.busy,
      goalText: 'Crash both, then scale up and back down',
    },
    {
      kind: 'info',
      eyebrow: 'Operations',
      title: 'The ops team doesn’t disappear',
      body: `Moving to the cloud changes the work rather than removing it. Two examples:\n\nBefore, someone noticed a disk was **90% full** and ordered a new one. Now, someone notices the storage bill **doubled since last month** and finds out why.\n\nBefore, someone made a slow query faster. Now, someone makes an expensive query **cheaper**.\n\nSomeone still has to pick services, connect them, keep security up to date and investigate outages. And because cloud vendors put many customers on the same hardware, the vendor has to stop one customer from slowing down the rest.`,
      stage: DIS,
    },
    {
      kind: 'done',
      title: 'You priced the cloud.',
      body: `There's no universal answer, only trade-offs you now know how to weigh. Most companies end up with a mix.`,
      recap: [
        'The spectrum runs from doing everything yourself to paying for a finished service',
        'Owning is cheaper when traffic is steady',
        'Cloud is cheaper when traffic is spiky, because idle capacity goes back',
        'The price of the cloud is control: bugs, outages and lock-in',
        'Cloud-native designs keep data in storage and treat machines as replaceable',
      ],
      stage: DIS,
    },
  ],
}
