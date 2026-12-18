// Lesson 5.1: rolling upgrades, backward and forward compatibility, and the lost-field bug.
// Original explanations and dataset; concepts follow DDIA (2nd ed.) Chapter 5, introduction
// and "Dataflow Through Databases".
import { useCompat } from '../sim/ch5Compat'
import Ch5CompatStage from '../stage/Ch5CompatStage'

export const compatibility = {
  id: 'compatibility',
  store: useCompat,
  Stage: Ch5CompatStage,
  chapter: 5,
  num: '5.1',
  title: 'Compatibility: old code meets new data',
  blurb: 'Upgrade a parcel-tracking app one server at a time, and catch old code quietly deleting new data.',
  minutes: 10,
  steps: [
    {
      kind: 'info',
      eyebrow: 'The setup',
      title: 'Changing an app that never stops',
      body: `A parcel-tracking app runs on **three servers**, s1 to s3. They all share one **parcels table** on the right.\n\nThe team is shipping **v2** of the code, which adds a delivery **note** ("leave with neighbour"). They can't switch every server off at once: customers are tracking parcels right now.\n\nSo they do a **rolling upgrade**: restart one server on the new version, check it's healthy, then move on to the next. For a while, old and new code run **side by side**, reading and writing the same data.`,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'Start rolling',
      title: 'Upgrade the first server',
      stage: { focus: 'servers' },
      body: `Restart s1 on v2. The other two keep running v1 and keep serving customers.`,
      actions: [
        { label: 'upgrade next server to v2', run: (db) => db.upgradeNext(), once: true },
      ],
      goal: (s) => onV2(s) >= 1,
      goalText: 'Get one server onto v2',
    },
    {
      kind: 'do',
      eyebrow: 'New data',
      title: 'Write a record old code has never seen',
      stage: { focus: 'mem' },
      enter: (db) => { if (onV2(db) < 1) db.upgradeNext() },
      body: `A customer adds a delivery note to parcel PX-4471. Only a v2 server can do that, so s1 handles it.\n\nWatch the middle panel: before anything is stored, the server builds the record as an **object in memory** (RAM). Then it **encodes** it, turning the object into bytes (the strip under the object), and writes those bytes to the table on disk. The table shows the stored record in readable form.`,
      actions: [
        { label: 'add a note to PX-4471', run: (db) => db.addNote(), once: true },
      ],
      goal: (s) => s.wroteNote,
      goalText: 'Store a record with a note',
    },
    {
      kind: 'do',
      eyebrow: 'Both directions',
      title: 'Old code reads new data, new code reads old',
      stage: { focus: 'mem' },
      enter: (db) => { if (!db.wroteNote) db.seed() },
      body: `Now the two versions read each other's records. Turning stored bytes back into an object is called **decoding**.\n\n- A **v1** server reads PX-4471, which has a field v1 has never heard of.\n- The **v2** server reads PX-5180, which was written before notes existed.\n\nRun both. The middle panel keeps both objects, so you can compare them.`,
      actions: [
        { label: 'read PX-4471 on a v1 server', run: (db) => db.read(1, 'PX-4471'), once: true },
        { label: 'read PX-5180 on the v2 server', run: (db) => db.read(2, 'PX-5180'), once: true },
      ],
      goal: (s) => s.oldRead && s.newReadOld,
      goalText: 'Do both reads',
    },
    {
      kind: 'info',
      eyebrow: 'Name it',
      title: 'Backward and forward compatibility',
      enter: (db) => { if (!db.wroteNote) db.seed() },
      body: `Both reads worked, for two different reasons:\n\n- **Backward compatibility**: *newer code can read data written by older code.* v2 found no note on PX-5180 and used a **default** (empty).\n- **Forward compatibility**: *older code can read data written by newer code.* v1 skipped the field it didn't understand.\n\nBackward is usually the easy one: when you write v2, you know what v1 data looks like. Forward is harder, because v1 was written before anyone had imagined v2. And as you're about to see, skipping isn't always enough.`,
    },
    {
      kind: 'choice',
      eyebrow: 'Predict',
      title: 'Old code updates a new record',
      stage: { focus: 'db' },
      enter: (db) => { if (!db.wroteNote) db.seed() },
      body: `The van is loaded. A **v1** server will mark PX-4471 "out for delivery". It decodes the record, changes one field, encodes the object and writes it back.\n\nPX-4471 has a note right now (in the table on the right). What will the note look like after the update?`,
      options: [
        { t: 'Refused: v1 won\'t touch a record with an unknown field', why: 'v1 read PX-4471 a moment ago without complaint. Unknown fields don\'t make it refuse anything.' },
        { t: 'Unchanged: v1 only touches the status', why: 'Look at what a v1 server holds in memory after it decodes PX-4471: is there a slot for the note? The write sends back the whole object.' },
        { t: 'Gone from the record', ok: true },
      ],
      explain: `That's the prediction. Now run it, and watch the middle panel: what v1 holds in memory is exactly what it writes back.`,
    },
    {
      kind: 'do',
      eyebrow: 'The trap',
      title: 'Let old code update a new record',
      stage: { focus: 'mem' },
      enter: (db) => { if (!db.wroteNote) db.seed() },
      body: `Run the update on the v1 server and watch both panels: the object in memory, then the record in the table.`,
      actions: [
        { label: 'mark PX-4471 out for delivery (v1)', run: (db) => db.updateStatus(), once: true },
      ],
      goal: (s) => s.lost >= 1,
      goalText: 'Run the update',
    },
    {
      kind: 'info',
      eyebrow: 'What happened',
      title: 'Where did the note go?',
      stage: { focus: 'mem' },
      enter: (db) => { if (db.lost < 1) db.seed('lost') },
      body: `Nothing crashed and no error was logged, yet the customer's note is gone.\n\nv1 decoded PX-4471 into an object with only the three fields it knows, changed the status, and wrote **that object** back, replacing the whole record. The note was never in memory, so it never made it back to disk.\n\nThis is the nasty side of forward compatibility: reading new data safely isn't enough if old code also **writes it back**.`,
    },
    {
      kind: 'do',
      eyebrow: 'The fix',
      title: 'Keep what you don\'t understand',
      stage: { focus: 'mem' },
      enter: (db) => { if (db.lost < 1) db.seed('lost') },
      body: `Fix the v1 decoder so it **keeps unknown fields** aside and writes them back untouched. The code that decodes records can often do this; you may have to switch it on.\n\nThe fix can't bring back a note that's already gone, so:\n\n1. Switch the fix on.\n2. Restore the note (a support agent retypes it from the customer's email; the status goes back to "at depot").\n3. Run the same update again.`,
      actions: [
        { label: 'v1: keep unknown fields', run: (db) => db.setKeepUnknown(true), once: true },
        { label: 'restore the note on PX-4471', run: (db) => db.restoreNote() },
        { label: 'mark PX-4471 out for delivery (v1)', run: (db) => db.updateStatus() },
      ],
      goal: (s) => s.kept >= 1,
      goalText: 'Update PX-4471 on v1 without losing the note',
    },
    {
      kind: 'do',
      eyebrow: 'Finish the job',
      title: 'Roll out to the rest',
      stage: { focus: 'servers' },
      enter: (db) => { if (db.kept < 1 && db.lost < 1) db.seed('lost') },
      body: `Upgrade the two remaining servers. When the last one restarts, every server knows about notes and the mixed period is over.`,
      actions: [
        { label: 'upgrade next server to v2', run: (db) => db.upgradeNext() },
      ],
      goal: (s) => onV2(s) === 3,
      goalText: 'Get all three servers onto v2',
    },
    {
      kind: 'choice',
      eyebrow: 'Check yourself',
      title: 'Rolling back',
      stage: { focus: 'servers', rollback: true },
      enter: (db) => { if (onV2(db) < 3) db.seed('fixed') },
      body: `v2 has a bug, so you roll s1 back to v1. s1 now has to read the records v2 wrote, notes included. Which property makes that safe?`,
      options: [
        { t: 'Forward compatibility', ok: true },
        { t: 'Backward compatibility', why: 'That\'s new code reading old data. Here it\'s the other way round: s1 runs old code again.' },
        { t: 'Neither: you must migrate the data first', why: 'Rewriting every record would make rollbacks slow and risky. If v1 skips (and keeps) unknown fields, no migration is needed.' },
      ],
      explain: `Old code reading data from newer code is **forward compatibility**. Being able to roll back safely is one of the main reasons to care about it.`,
    },
    {
      kind: 'done',
      title: 'You caught old code deleting new data.',
      // the done frame shows the fixed system: every server on v2, the note kept
      enter: (db) => { if (db.kept < 1 || onV2(db) < 3) db.seed('fixed') },
      body: `Rolling upgrades mean two versions share the same data, in both directions. Next: what those stored bytes actually look like, and why some formats are a fraction of the size.`,
      recap: [
        'Rolling upgrade: servers move to new code one at a time',
        'Backward compatibility: new code reads old data (use defaults)',
        'Forward compatibility: old code reads new data (skip unknown fields)',
        'Old code that writes back can silently drop fields it didn\'t know',
        'Fix: keep unknown fields and write them back untouched',
      ],
    },
  ],
}

function onV2(s) { return Object.values(s.versions).filter((v) => v === 2).length }
