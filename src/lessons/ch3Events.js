// Lesson 3.3: event sourcing, views (read models), replay, ordering and CQRS.
// Original explanations and dataset; concepts follow DDIA (2nd ed.) Chapter 3,
// "Event Sourcing and CQRS".
import { useEvents } from '../sim/ch3Events'
import Ch3EventsStage from '../stage/Ch3EventsStage'

export const eventSourcing = {
  id: 'event-sourcing',
  store: useEvents,
  Stage: Ch3EventsStage,
  chapter: 3,
  num: '3.3',
  title: 'Event sourcing: store what happened, not what is',
  blurb: 'Run a bike-share scheme from a log of events, then delete its views and rebuild them from history.',
  minutes: 11,
  steps: [
    {
      kind: 'info',
      eyebrow: 'A different idea',
      title: 'Keep the history, not just the latest state',
      body: `Most databases store **what is true now**: bike 3 is at dock B. When it moves, the old value is overwritten.\n\nThis bike-share scheme does it differently. It stores **what happened**, as a list of **events**: short records of something that took place, like "bike 3 rented by rin". Events only ever get **appended** (added to the end); none are edited or removed.\n\nOn the left is the **event log**. Its first events (dimmed) set up the bikes and record one ride from yesterday. On the right is a **view**: the current picture, worked out from the log.`,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'Write some history',
      title: 'Rent and return a few bikes',
      body: `Each action is a **command**: a request to do something. If it makes sense, an event is appended to the log and the dock view updates from it.\n\nRun all four and watch new events land at the bottom of the log.`,
      actions: [
        { label: 'rin rents bike 1', run: (db) => db.rent(1, 'rin'), once: true },
        { label: 'return bike 1 at dock C', run: (db) => db.giveBack(1, 'C'), once: true },
        { label: 'teo rents bike 4', run: (db) => db.rent(4, 'teo'), once: true },
        { label: 'return bike 4 at dock A', run: (db) => db.giveBack(4, 'A'), once: true },
      ],
      goal: (s) => s.userEvents >= 4,
      goalText: 'Record four events',
    },
    {
      kind: 'info',
      eyebrow: 'Name it',
      title: 'Event sourcing',
      enter: (db) => { if (db.userEvents < 4) db.seed() },
      body: `Storing the log of events as the source of truth, and working out everything else from it, is called **event sourcing**.\n\nEvents are written in the **past tense** because they're facts: "rented", not "rent". A fact about the past can't become false later, so there's never a reason to edit one.\n\nThe dock view is **derived data**, like the copies in lesson 1.2. That means it's disposable. Let's prove it.`,
    },
    {
      kind: 'do',
      eyebrow: 'Throw it away',
      title: 'Delete the view and replay',
      enter: (db) => { if (db.userEvents < 4) db.seed() },
      body: `Delete the dock view, then rebuild it by **replaying** the log: applying every event again, from #1, in order. The event being applied gets the highlight.\n\nThe result should match what you had before, exactly.`,
      actions: [
        { label: 'delete the dock view and replay', run: (db) => db.replay('docks', 'log'), accent: 'amber' },
      ],
      goal: (s) => s.rebuilt,
      goalText: 'Rebuild the view from the log',
    },
    {
      kind: 'do',
      eyebrow: 'A view nobody planned',
      title: 'Build a new view from old events',
      enter: (db) => { if (db.userEvents < 4) db.seed('rebuilt') },
      body: `The marketing team now asks: **how many rides has each rider taken?** Nobody thought of that when the system was built.\n\nWith only "what is true now", that history would be gone. With a log, you replay it into a brand-new view, and it counts rides from before the view existed.`,
      actions: [
        { label: 'build a new view: rides per rider', run: (db) => db.replay('rides'), once: true },
      ],
      goal: (s) => s.ridesBuilt,
      goalText: 'Build the new view',
    },
    {
      kind: 'do',
      eyebrow: 'Order matters',
      title: 'Replay in the wrong order',
      enter: (db) => { if (db.userEvents < 4) db.seed('rides') },
      body: `What if events were applied in a different order? In real systems that happens when events travel over different network paths, or when two servers each keep a log and the logs are merged.\n\nReplay the dock view with each rent and its return swapped round, and watch the third meter. Then put it right with a normal replay.`,
      actions: [
        { label: 'replay in the wrong order', run: (db) => db.replay('docks', 'shuffled'), accent: 'rose' },
        { label: 'replay in the right order', run: (db) => db.repair() },
      ],
      goal: (s) => s.shuffled && s.view.problems.length === 0 && !s.replaying,
      goalText: 'Break the view with the wrong order, then repair it',
    },
    {
      kind: 'do',
      eyebrow: 'Two sides',
      title: 'Send a command that can\'t happen',
      enter: (db) => { if (db.userEvents < 4) db.seed('rides') },
      body: `Before anything is appended, the **write side** checks the command against the current state. A command can be refused; an event, once written, can't.\n\nLet mai rent bike 2, then let teo try to rent the same bike. Watch the line under the log, and whether a new event appears.`,
      actions: [
        { label: 'mai rents bike 2', run: (db) => db.rent(2, 'mai'), once: true },
        { label: 'teo rents bike 2', run: (db) => db.rent(2, 'teo') },
      ],
      // either order works: whoever rents bike 2 first is accepted, the other is refused
      goal: (s) => s.rejected >= 1 && s.log.some((e) => e.type === 'rented' && e.bike === 2 && !e.seed),
      goalText: 'Get one command accepted and one refused',
    },
    {
      kind: 'info',
      eyebrow: 'Name it',
      title: 'CQRS, and the costs',
      body: `Splitting the system into a **write side** (check commands, append events) and a **read side** (views shaped for each question) is called **CQRS**: *command query responsibility segregation*. Each view can be stored in whatever shape its question likes best.\n\nThe costs are real. Views update a moment after the event: you saw the dock view say "catching up" after each command, and a reader in that moment sees old data. Every rebuild re-reads the whole log (the **Events replayed** meter), and a real log holds millions. And if someone asks you to **delete their personal data**, an append-only log makes that genuinely hard.`,
    },
    {
      kind: 'choice',
      eyebrow: 'Check yourself',
      title: 'A mistake in the log',
      body: `One event in the log says teo rented bike 4, but it was actually rin. The views have already used it. What's the event-sourcing way to fix it?`,
      options: [
        { t: 'Edit that event so it says rin', why: 'Tempting, but views and reports already used the old version, and now history quietly says something different from what they saw.' },
        { t: 'Delete it and append a new one for rin', why: 'Deleting breaks the "only append" rule, and anyone who replays later gets a different story from those who replayed earlier.' },
        { t: 'Append an event that corrects it', ok: true },
      ],
      explain: `Mistakes are fixed the way an accountant fixes a ledger: with a **new entry** that cancels the old one. The log keeps the full story, including the mistake and when it was corrected, and every view can apply the correction when it replays.`,
    },
    {
      kind: 'done',
      title: 'You ran a system from its history.',
      body: `The log is the truth; views are disposable and you can always grow new ones. Next: asking questions without saying how to answer them.`,
      recap: [
        'Events are past-tense facts, only ever appended',
        'Views are derived from the log and can be rebuilt by replaying it',
        'New views can be built from events recorded before they existed',
        'Order matters: replay out of order and the view becomes impossible',
        'CQRS: commands are checked on the write side, views serve the reads',
      ],
    },
  ],
}
