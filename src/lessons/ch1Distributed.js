// Lesson 1.4: distributed vs single-node systems. (Microservices and the law are lesson 1.5.)
// Original explanations; concepts follow DDIA (2nd ed.) Chapter 1, "Distributed Versus Single-Node
// Systems".
import { useNodes } from '../sim/ch1Nodes'
import Ch1NodesStage from '../stage/Ch1NodesStage'

export const oneOrMany = {
  id: 'one-node-or-many',
  store: useNodes,
  Stage: Ch1NodesStage,
  chapter: 1,
  num: '1.4',
  title: 'Distributed systems: one machine or many?',
  blurb: 'Add servers around the world, crash them, cut the cables between them. See what spreading out gives you, and what it costs.',
  minutes: 9,
  steps: [
    {
      kind: 'info',
      eyebrow: 'Single node',
      title: 'One server, the whole world',
      body: `Your app runs on **one machine** in the Americas. Each machine in a system is called a **node**, and this one is named **us-1**. Users everywhere send it requests: the flying dots.\n\nCheck the meters underneath. Nearby users get answers in about 12 ms. Users in Asia wait **more than ten times longer**, because their messages have to cross an ocean and come back.\n\nA system made of several nodes talking over a network is called a **distributed system**.`,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'Single point of failure',
      title: 'Crash the only server',
      body: `One machine is simple, until it breaks. Crash it and watch every request in the world fail (✕). Then bring it back.`,
      actions: [
        // Not once: restarting too soon leaves the goal unmet, so crashing again must stay possible.
        { label: 'crash us-1', run: (db) => db.crash('us-1'), accent: 'rose' },
        { label: 'restart us-1', run: (db) => db.restart('us-1') },
      ],
      goal: (s) => s.outage >= 3 && s.nodes.every((n) => n.up),
      goalText: 'Cause an outage, then recover',
    },
    {
      kind: 'do',
      eyebrow: 'Going global',
      title: 'Put servers near your users',
      body: `Launch a node in **Europe** and one in **Asia**. Each request now goes to the nearest server that's running.\n\nWatch the meters for Europe and Asia drop.`,
      actions: [
        { label: 'launch a node in Europe', run: (db) => db.addNode('eu'), once: true },
        { label: 'launch a node in Asia', run: (db) => db.addNode('asia'), once: true },
      ],
      goal: (s) => s.nodes.some((n) => n.region === 'eu') && s.nodes.some((n) => n.region === 'asia'),
      goalText: 'Run a node on every continent',
    },
    {
      kind: 'choice',
      eyebrow: 'Why distribute?',
      title: 'Name the reason',
      body: `You went from one server to three, and the meters changed. What did *this* change buy, most directly?`,
      options: [
        { t: 'Surviving crashes, thanks to the spare servers', why: 'You haven\'t tested that yet (it\'s next). What the meters showed just now was waiting time.' },
        { t: 'Handling more traffic with three servers', why: 'The traffic didn\'t grow at all. Each request just went somewhere closer.' },
        { t: 'Shorter waits for users who are far from us-1', ok: true },
      ],
      explain: `**Latency.** Signals in cables are fast but not instant, so the only way to be quick everywhere is to *be* everywhere. You also got spare machines as a side effect. Let's test them.`,
    },
    {
      kind: 'do',
      eyebrow: 'Fault tolerance',
      title: 'Crash a server again',
      body: `Crash **us-1** again. This time the other nodes pick up its traffic. American users are slower for a while (their requests travel to Europe), but nobody gets an error.\n\nThat's **fault tolerance**: the system as a whole keeps working when one part fails.`,
      actions: [
        { label: 'crash us-1', run: (db) => db.crash('us-1'), accent: 'rose' },
        // Restarting at once would end the test before any request had been rerouted.
        { label: 'restart us-1', run: (db) => (db.nodes.some((n) => !n.up) && db.survived < 4 ? db.notYet('restart us-1', 'watch a few requests reach the other nodes first') : db.restart('us-1')) },
      ],
      goal: (s) => s.crashes >= 2 && s.survived >= 4,
      goalText: 'Survive a crash with no errors',
    },
    {
      kind: 'info',
      eyebrow: 'More reasons',
      title: 'Other reasons to spread out',
      body: `Faster answers and surviving crashes are the big two. Three more come up all the time:\n\n**Too big for one machine.** The data or the traffic outgrows any single server.\n**Busy hours.** Add machines when it's busy and give them back when it's quiet.\n**The law.** Some countries require data about their residents to stay inside the country. Let's try that one.`,
    },
    {
      kind: 'do',
      eyebrow: 'The law',
      title: 'Keep European data in Europe',
      body: `Turn on a **data residency** rule: requests from European users may only be handled by servers in Europe. The Europe zone gets a border.\n\nLet a few requests through. Then crash **eu-1**: European requests can't go to America any more, so they're refused (⊘). A legal rule can beat engineering convenience.`,
      actions: [
        { label: 'turn on EU residency rule', run: (db) => db.setResidency(true), once: true },
        { label: 'crash eu-1', run: (db) => db.crash('eu-1'), accent: 'rose' },
        { label: 'restart eu-1', run: (db) => db.restart('eu-1') },
      ],
      goal: (s) => s.residency && s.euLocal >= 3 && s.nodes.find((n) => n.id === 'eu-1')?.up,
      goalText: 'Serve European traffic inside Europe (with eu-1 up)',
    },
    {
      kind: 'info',
      eyebrow: 'The bill',
      title: 'What the network takes away',
      body: `Inside one program, asking for something gives you an answer or an error. Across a network there's a third outcome: **silence**. The reply never comes, and after a while you give up waiting. That's a **timeout**.\n\nAfter a timeout you can't tell what happened. Was the message lost on the way? Did the server crash while working? Or was **the work done, and only the reply lost**? That one uncertainty shapes much of the rest of this course.`,
    },
    {
      kind: 'do',
      eyebrow: 'Partition',
      title: 'Cut the cable',
      body: `Right now no traffic crosses between Europe and the Americas, because each region has its own server. So first crash **us-1**: American requests then have to travel to Europe.\n\nNext, cut the cable between the two regions. When parts of a system can't reach each other, that's called a **network partition**.\n\nRequests leave and never come back (**?**). The **unknown outcome** counter in the corner counts them. For each one, nobody knows whether it happened.`,
      actions: [
        { label: 'crash us-1', run: (db) => db.crash('us-1'), accent: 'rose' },
        { label: 'cut the Europe ↔ Americas cable', run: (db) => db.cut('eu', 'us'), accent: 'rose' },
        { label: 'repair cables & restart everything', run: (db) => db.restartAll() },
      ],
      goal: (s) => s.unknown >= 3,
      goalText: 'Produce at least 3 unknown outcomes',
    },
    {
      kind: 'choice',
      eyebrow: 'Think about it',
      title: 'Should you retry?',
      body: `A request \`charge card $20\` timed out. The customer is waiting. Is it safe to just send it again?`,
      options: [
        { t: 'Only if the server can tell it\'s a repeat', ok: true },
        { t: 'Yes: no reply means the charge didn\'t happen', why: 'No reply means you *don\'t know*. The charge may have gone through and only the reply was lost.' },
        { t: 'No: never retry anything over a network', why: 'Retries are essential. They just have to be designed so that repeating is harmless.' },
      ],
      explain: `Retrying blindly could charge the customer **twice**. A safe retry needs a way to spot repeats, for example a unique ID on each request that the server remembers. Later chapters come back to this.`,
    },
    {
      kind: 'done',
      title: 'You spread out, and paid for it.',
      body: `Many machines buy shorter waits, survival and room to grow. The bill is a network that can fail in ways one machine never does. Next: when one machine is still the better choice, and the rules that apply to data about people.`,
      recap: [
        'Spread out for shorter waits, surviving crashes, growth, or the law',
        'One server is a single point of failure',
        'A legal rule can beat the fastest route',
        'Over a network, a timeout means "unknown", not "failed"',
        'A retry is only safe if the server can spot a repeat',
      ],
    },
  ],
}
