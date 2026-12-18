// Lesson 2.3: reliability, faults vs failures, single points of failure, fault injection, hardware
// fault rates, software and human faults, gradual rollouts and blameless postmortems.
// Original explanations; concepts follow DDIA (2nd ed.) Chapter 2, "Reliability and Fault Tolerance".
import { useFaults } from '../sim/ch2Faults'
import Ch2FaultsStage from '../stage/Ch2FaultsStage'

const FIX_POWER = { label: 'plug lb-2 into its own power strip', run: (db) => db.movePower(), once: true, accent: 'amber' }

export const faultTolerance = {
  id: 'fault-tolerance',
  store: useFaults,
  Stage: Ch2FaultsStage,
  chapter: 2,
  num: '2.3',
  title: 'Fault tolerance: break it on purpose',
  blurb: 'Crash disks, find the one part that takes everything down, then let a chaos switch break things at random while users notice nothing.',
  minutes: 13,
  steps: [
    {
      kind: 'info',
      eyebrow: 'Two words',
      title: 'A broken part is not a broken service',
      body: `**Reliable** means a system keeps working correctly even when things go wrong. To be precise about "things going wrong", we use two words:\n\nA **fault** is one part misbehaving: a disk dies, a machine crashes.\nA **failure** is the whole service letting users down: it misses its target.\n\nThis service promises that at least **95% of requests succeed**. Requests flow left to right: through a **load balancer** that spreads them out, to an **app server**, to a **disk**. The stored data is split into four chunks called **blocks** (A to D), and each block is kept on **two** disks.`,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'A fault',
      title: 'Break a disk',
      body: `Break **d2**, using the button or by clicking it. Blocks A and B were on d2, but each also has a copy on another disk. Watch the block row under the disks.\n\nWatch the **Faults** and **Failures** meters too. Which one moves?`,
      actions: [
        { label: 'break disk d2', run: (db) => db.crash('d2'), accent: 'rose' },
        { label: 'repair d2', run: (db) => db.repair('d2') },
      ],
      goal: (s) => s.diskFaultSurvived,
      get goalText() {
        return useFaults.getState().diskFaultSurvived
          ? 'Done: a fault, but no failure. Every block still had a readable copy'
          : 'Keep serving with a disk down'
      },
    },
    {
      kind: 'do',
      eyebrow: 'Hunt',
      title: 'Find the part with no backup',
      body: `Somewhere in this service is a part with no spare. **Click parts on the stage** to break them, **one at a time**, until users start seeing errors (✕) and the lamp turns red. Click a broken part to repair it, or repair everything in between.\n\nA part whose fault alone becomes a failure of the whole system is called a **single point of failure**.`,
      enter: (db) => db.repairAll({ fresh: true }),
      actions: [
        { label: 'repair everything', run: (db) => db.repairAll() },
      ],
      goal: (s) => s.lbFailure || s.allAppsFail,
      goalText: 'Make users see errors',
    },
    {
      kind: 'do',
      eyebrow: 'Add a spare',
      title: 'Give it a backup',
      body: `The weak spot is the **load balancer**: there was only one. (Taking out all three app servers also works, but that's three faults at once.)\n\nAdd a second load balancer. Then break **lb-1**. Where do requests go now, and what does the lamp say?`,
      enter: (db) => db.repairAll({ fresh: true }),
      actions: [
        { label: 'add a second load balancer', run: (db) => db.addStandby(), once: true, accent: 'amber' },
        { label: 'break lb-1', run: (db) => db.crash('lb-1'), accent: 'rose' },
        { label: 'repair lb-1', run: (db) => db.repair('lb-1') },
      ],
      goal: (s) => s.lbs.length > 1 && s.standbySurvived >= 6,
      get goalText() {
        const s = useFaults.getState()
        return s.lbs.length > 1 && s.standbySurvived >= 6 ? 'Done: lb-2 took over, and users noticed nothing' : 'Survive losing lb-1'
      },
    },
    {
      kind: 'do',
      eyebrow: 'Limits',
      title: 'Two faults at once',
      body: `A system that tolerates faults tolerates **a certain number of certain kinds**, never everything. Here every block has two copies, so losing any one disk is fine.\n\nBreak **d1 and d2 together**. Block A lives on exactly those two. Watch block A in the row under the disks, and the labels on d1 and d2.`,
      enter: (db) => db.repairAll({ fresh: true }),
      actions: [
        { label: 'break d1 and d2 together', run: (db) => { db.crash('d1'); db.crash('d2') }, accent: 'rose' },
        { label: 'repair everything', run: (db) => db.repairAll() },
      ],
      goal: (s) => s.doubleLoss,
      get goalText() {
        return useFaults.getState().doubleLoss
          ? 'Done: block A is unavailable, not lost. d1 and d2 still hold it; repair one and it\'s back'
          : 'Make a block unreachable'
      },
    },
    {
      kind: 'choice',
      eyebrow: 'How often?',
      title: 'Ten thousand disks',
      body: `Roughly 2 to 5 in every 100 hard drives die each year. A company runs **10,000** of them. About how often does one die?`,
      enter: (db) => db.repairAll({ fresh: true }),
      options: [
        { t: 'About once a year', why: 'That\'s the odds for *one* disk. With 10,000 of them, it\'s 200 to 500 deaths a year.' },
        { t: 'About once a month', why: 'Too rare. 10,000 × 3% ≈ 300 a year. Divide that by 12 months.' },
        { t: 'About once a day', ok: true },
      ],
      explain: `10,000 × ~3% ≈ 300 a year, close to **one a day**. At scale, hardware faults aren't emergencies, they're Tuesday. Machines crash, memory gets corrupted, a power supply gives out. You can't prevent them, so the system has to expect them.`,
    },
    {
      kind: 'do',
      eyebrow: 'Fault injection',
      title: 'Break things on purpose',
      body: `If faults are routine, test that you survive them. Turn on **chaos**: every two seconds something random breaks (any part, or the power), then gets fixed. Making faults happen on purpose is called **fault injection**, or **chaos engineering**.\n\nChaos will find a weakness the earlier tests missed. When it does, a fix appears here. Apply it, and let chaos run until it has broken three more things.`,
      // the fix only appears once chaos has exposed the shared power strip
      get actions() {
        const s = useFaults.getState()
        const list = [{ label: 'start breaking things at random', run: (db) => db.setChaos(true), once: true, accent: 'rose' }]
        if (s.powerFound || s.powerFixed) list.push(FIX_POWER)
        return list
      },
      goal: (s) => s.powerFixed && s.chaosKillsAfterFix >= 3 && s.chaosOkAfterFix >= 12,
      get goalText() {
        const s = useFaults.getState()
        if (!s.powerFixed) return s.powerFound ? 'Fix the weakness chaos found' : 'Let chaos find a weakness'
        return `Survive 3 more random faults (${Math.min(3, s.chaosKillsAfterFix)}/3)`
      },
    },
    {
      kind: 'info',
      eyebrow: 'Worse than hardware',
      title: 'Faults that hit everything at once',
      body: `Both load balancers were plugged into one power strip, so one fault took out both. A spare that shares a weak spot with the original isn't really a spare. Bugs and people cause the same kind of fault.\n\n**Software faults.** A bug is in every copy of the program, so one unusual input or one odd date can make *every* server fail together. Spares don't help when the spare has the same bug.\n**Human mistakes.** Studies of large services keep finding that **configuration changes** made by operators are a leading cause of outages. People are not careless; changing a running system is just hard.`,
      enter: (db) => { if (db.chaos) db.setChaos(false); db.repairAll({ fresh: true }) },
    },
    {
      kind: 'do',
      eyebrow: 'Rollouts',
      title: 'Push a bad config two ways',
      body: `There's a mistake in a new config file. First push it to **every app server at once** and watch the lamp. Roll it back.\n\nThen push the same file to **one server first**. That server is called the **canary**, after the birds miners once carried to warn of bad air. It gets a small slice of traffic, and an automatic check watches it. Compare the two pushes in the **Errors per rollout** meter.`,
      stage: { rollout: true },
      actions: [
        { label: 'push the config to all servers', run: (db) => db.pushConfig('everywhere'), accent: 'amber' },
        { label: 'roll back', run: (db) => db.rollback() },
        { label: 'push to one server first', run: (db) => db.pushConfig('canary'), accent: 'amber' },
      ],
      goal: (s) => s.everywhereBroke && s.canaryCaught,
      goalText: 'Try both, and let the one-server check catch it',
    },
    {
      kind: 'choice',
      eyebrow: 'After the outage',
      title: 'What should the team do?',
      body: `The all-at-once push caused a real outage. Which follow-up makes the next one least likely?`,
      options: [
        { t: 'Review it without blame; fix what let it spread', ok: true },
        { t: 'Add a second approver for every config change', why: 'A second person reading the same file would likely miss the same mistake, and every change gets slower. Nothing stops the next bad file from reaching every server at once.' },
        { t: 'Have everyone test every config change by hand before pushing it', why: 'Helpful, but it still relies on people never slipping. The system would still let one mistake reach every server at once.' },
      ],
      explain: `This is a **blameless postmortem**. People share every detail because nobody will be punished, so the team learns how it really happened. The fixes are to the system: gradual rollouts, quick rollback, better checks. "Human error" is where an investigation starts, not where it ends.`,
    },
    {
      kind: 'done',
      title: 'You broke it on purpose, and nobody noticed.',
      body: `Faults are certain; failures are optional, up to a limit you choose. Next: what happens when the load itself keeps growing.`,
      recap: [
        'A fault is one part breaking; a failure is the service missing its target',
        'A single point of failure turns one fault into a failure',
        'Tolerance covers a certain number of certain faults, never all',
        'At scale, hardware faults happen daily; inject faults to stay ready',
        'Bugs and config changes hit everything at once: roll out gradually, review without blame',
      ],
    },
  ],
}
