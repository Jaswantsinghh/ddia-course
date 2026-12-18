// Lesson 2.4: scalability (describing load, scaling up vs out, linear scaling, principles) and
// maintainability (operability, simplicity, evolvability). Original explanations; concepts follow
// DDIA (2nd ed.) Chapter 2, "Scalability" and "Maintainability". Last lesson of Chapter 2.
import { useScale } from '../sim/ch2Scale'
import Ch2ScaleStage from '../stage/Ch2ScaleStage'

export const scaling = {
  id: 'scaling',
  store: useScale,
  Stage: Ch2ScaleStage,
  chapter: 2,
  num: '2.4',
  title: 'Scalability: what happens when the load doubles?',
  blurb: 'Keep doubling the traffic. Buy bigger machines until there are none left to buy, then switch to many small ones and compare the bill.',
  minutes: 12,
  steps: [
    {
      kind: 'info',
      eyebrow: 'A better question',
      title: '"Does it scale?" has no answer',
      body: `People say a system "scales" or "doesn't scale". On its own that means nothing. A useful version is specific: **if the load grows in this particular way, what are our options, and when do we hit a wall?**\n\nSo first, describe today's load. Here a **service**, a program that answers requests over the network, gets **60 requests a second** on one small machine and answers in about **50 ms**. The goal is to stay under **100 ms**.\n\nThe chart shows response time as traffic grows. It's the waiting-in-line effect from lesson 2.2: flat at first, then shooting up as the machine fills.`,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'Grow',
      title: 'Double the traffic',
      body: `Your app is a hit. Double the traffic, then double it again.\n\nWatch the dot on the chart, and the line of waiting requests under the machine. What happens once the dot passes the wall?`,
      actions: [
        { label: 'double the traffic', run: (db) => db.double(), accent: 'rose' },
      ],
      goal: (s) => s.mult >= 4 && s.sawOverload,
      get goalText() {
        const s = useScale.getState()
        return s.mult >= 4 && s.sawOverload
          ? 'Done: past capacity, more requests arrive than it can finish, so the line never empties'
          : 'Reach 4× today\'s traffic'
      },
    },
    {
      kind: 'do',
      eyebrow: 'Scale up',
      title: 'Buy a bigger machine',
      body: `The simplest fix: move to a machine with more cores. That's **scaling up**, also called **vertical scaling**. No code changes, one machine to look after.\n\nBuy bigger until you're back under the goal. Keep an eye on the cost per 100 requests a second.`,
      // opened directly: start at the traffic the previous step reached
      enter: (db) => { if (db.mult < 4) db.setMult(4) },
      actions: [
        { label: 'buy a bigger machine', run: (db) => db.bigger(), accent: 'amber' },
      ],
      goal: (s) => s.upHealthyAt4,
      goalText: 'Get back under 100 ms at 4× traffic',
    },
    {
      kind: 'do',
      eyebrow: 'The ceiling',
      title: 'Keep growing',
      body: `Growth continues: double to 8×, then 16×. Buy bigger again.\n\nWatch the **cost per 100 req/s** as you go up. Does each size give you capacity at the same price? Is there a limit?`,
      actions: [
        { label: 'double the traffic', run: (db) => db.double(), accent: 'rose' },
        { label: 'buy a bigger machine', run: (db) => db.bigger(), accent: 'amber' },
      ],
      goal: (s) => s.upMaxedAt16,
      get goalText() {
        return useScale.getState().upMaxedAt16
          ? 'Done: each size up cost more than twice as much, and there\'s no bigger machine'
          : 'Reach 16× on the largest machine'
      },
    },
    {
      kind: 'do',
      eyebrow: 'Scale out',
      title: 'Use many small machines',
      body: `Switch to small, cheap machines behind a load balancer, each with its own CPU, memory and disk. That's **scaling out** (also called horizontal scaling, or a shared-nothing design).\n\nAdd machines until you're under the goal at 16×. Scaling out is *nearly linear*: double the machines and you get almost double the capacity. Not quite double, because each machine spends a little effort coordinating with the others.`,
      enter: (db) => { if (db.mult < 16) db.setMult(16) },
      actions: [
        { label: 'switch to small machines', run: (db) => db.scaleOut(), once: true, accent: 'amber' },
        { label: 'add 4 machines', run: (db) => db.addNodes(4) },
        { label: 'add 1', run: (db) => db.addNodes(1) },
        { label: 'remove 1', run: (db) => db.addNodes(-1) },
      ],
      goal: (s) => s.outHealthyAt16,
      goalText: 'Get under 100 ms at 16× traffic',
    },
    {
      kind: 'choice',
      eyebrow: 'The catch',
      title: 'So why not always scale out?',
      body: `Small machines handled 16× for less per 100 req/s than the largest machine (both are on the cost meter). Look at the small machines: each one keeps its own slice of the data (the amber tag). What's the catch?`,
      options: [
        { t: 'Small machines cost more for every request they handle', why: "Check the cost meter: per request, they were cheaper here, and that's common." },
        { t: 'A single load balancer can only spread traffic over a few machines', why: 'One load balancer can spread traffic over hundreds of machines.' },
        { t: 'The data must be split, and machines talk over a network', ok: true },
      ],
      explain: `This simulation is generous: the machines are interchangeable. Real ones hold **data**. You have to decide which machine keeps what, and the machines must coordinate over a network, with every problem from lesson 1.4: crashes, cut cables, unknown outcomes. If one machine is enough, it's usually the simpler choice.`,
    },
    {
      kind: 'choice',
      eyebrow: 'Check yourself',
      title: 'Same bytes, same design?',
      stage: { shapes: true },
      body: `System A handles 100,000 requests a second of 1 KB each. System B handles 3 requests a minute of 2 GB each. Both move about 100 MB a second. Should they be built the same way?`,
      options: [
        { t: 'No: the load\'s shape differs', ok: true },
        { t: 'Yes: same data rate, same design', why: 'A spends its effort on handling huge numbers of tiny requests. B spends it on moving and storing a few huge files. The bottlenecks are different.' },
        { t: 'Only if they use the same database', why: 'The choice of database follows from the shape of the load, not the other way around.' },
      ],
      explain: `Describing load means more than one number: request counts, sizes, read/write mix, peaks, and the extreme cases, like the celebrity from lesson 2.1.`,
    },
    {
      kind: 'info',
      eyebrow: 'Rules of thumb',
      title: 'No magic scaling sauce',
      stage: { shapes: true },
      body: `**There's no one-size-fits-all scalable design.** As the last question showed, the shape of the load matters as much as its size.\n\n**Expect to redesign at every 10×.** A design that's right for today's load probably won't survive ten times more. Planning further ahead than that is mostly guessing.\n\n**Split into parts that can work independently**, and **don't build complexity you don't need yet**. Five services are simpler than fifty.`,
    },
    {
      kind: 'info',
      eyebrow: 'The long run',
      title: 'Most of the cost comes later',
      body: `Most of what software costs isn't building it. It's **keeping it going**: fixing bugs, keeping it running, adapting it to new needs. That work is called **maintenance**. Three goals keep it bearable:\n\n**Operability**: easy to run. Good monitoring, sensible defaults, and being able to take any one machine down, which is what fault tolerance in lesson 2.3 gave you.\n**Simplicity**: easy for a new engineer to understand. Use well-known patterns and good **abstractions**, which hide messy detail behind a clean surface. SQL is one: you ask for rows without knowing how they sit on disk.\n**Evolvability**: easy to change, because requirements always change.`,
    },
    {
      kind: 'choice',
      eyebrow: 'Your call',
      title: 'Moving to a new database',
      body: `Your team is moving to a new database. Which plan keeps the system easiest to change if something goes wrong?`,
      options: [
        { t: 'Switch everything over one weekend, then delete the old one', why: "Fast, but there's no way back. If the new database misbehaves on Monday, you're stuck with it." },
        { t: 'Run both, shift traffic in steps, keep a way back', ok: true },
        { t: 'Wait until the old database actually breaks, then move quickly', why: "Then you'd be migrating in a hurry, under pressure, which is the riskiest time to do it." },
      ],
      explain: `What makes change scary is **irreversibility**. A step you can undo is a cheap experiment; one you can't is a bet. The gradual rollout from lesson 2.3 is the same idea.`,
    },
    {
      kind: 'done',
      title: 'Chapter 2, taken apart.',
      body: `That's Chapter 2: describe the load and the performance precisely, expect faults, grow one order of magnitude at a time, and keep things simple enough to change. Next, Chapter 3: the shapes data can take (documents, tables, graphs, event logs and grids of numbers) and how to ask each one questions.`,
      recap: [
        'Scalability is a question about specific growth, not a label',
        'Scaling up is simple but costs more than linearly and hits a ceiling',
        'Scaling out can be nearly linear, but the data must be split across machines',
        'Expect to redesign at each 10× of load',
        'Operability, simplicity and evolvability keep the long-run cost down',
      ],
    },
  ],
}
