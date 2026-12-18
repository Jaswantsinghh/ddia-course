// Lesson 2.1: home timelines, fan-out, materialized timelines and the celebrity problem.
// Original explanations; concepts follow DDIA (2nd ed.) Chapter 2, "Case Study: Social Network
// Home Timelines".
import { useTimeline } from '../sim/ch2Timeline'
import Ch2TimelineStage from '../stage/Ch2TimelineStage'

export const homeTimelines = {
  id: 'home-timelines',
  store: useTimeline,
  Stage: Ch2TimelineStage,
  chapter: 2,
  num: '2.1',
  title: 'Fan-out: pay when you post, or when you read?',
  blurb: 'Build a social network\'s home timeline two ways, then watch a celebrity with two million followers break one of them.',
  minutes: 12,
  steps: [
    {
      kind: 'info',
      eyebrow: 'The case',
      title: 'Twelve people and a celebrity',
      body: `Here's a tiny social network. People post short messages and follow each other. Everyone also follows **nova**, a celebrity with two million followers.\n\nThe screen everyone opens first is the **home timeline**: the newest posts from everyone you follow. This lesson is about one question: *when* do you do the work of putting that list together?\n\nRight now posts go into one **posts table**, stored once, and nothing else is kept per person.`,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'Build on read',
      title: 'Open a few timelines',
      body: `Let a few people post, then open some timelines. You can also click any card.\n\nTo build a timeline, the database looks up **every account that person follows** and merges their posts. Watch which cards light up cyan, and the **Reads to open a timeline** meter. Then open **kai's**, who follows the most accounts. What does the meter say?`,
      actions: [
        { label: 'ana, ben and cai post', run: (db) => { db.post('ana'); db.post('ben'); db.post('cai') } },
        { label: 'open ben\'s timeline', run: (db) => db.load('ben') },
        { label: 'open kai\'s timeline', run: (db) => db.load('kai') },
      ],
      goal: (s) => s.posts.length >= 3 && s.pullLoads >= 2 && s.kaiLoaded,
      get goalText() {
        const s = useTimeline.getState()
        return s.posts.length >= 3 && s.pullLoads >= 2 && s.kaiLoaded
          ? 'Done: kai\'s timeline took 10 reads, one per account kai follows'
          : 'Post something, then open two timelines, kai\'s included'
      },
    },
    {
      kind: 'choice',
      eyebrow: 'Scale it up',
      title: 'Ten million people, refreshing',
      body: `Now picture the real thing. Ten million people are online, and each one's app rebuilds their timeline **every 5 seconds** to catch new posts. How many timeline builds per second is that?`,
      options: [
        { t: 'About 2 million', ok: true },
        { t: 'About 50 million', why: 'That\'s 10 million × 5. But each person asks once *per* 5 seconds, so you divide by 5, not multiply.' },
        { t: 'About 10 million', why: 'That would be one build per person per second. Each person only asks once every 5 seconds.' },
      ],
      explain: `**10 million ÷ 5 s = 2 million builds a second.** If the average person follows 200 accounts, every build means 200 lookups: **400 million lookups a second**. Building on read gets very expensive when reads are this common.`,
    },
    {
      kind: 'do',
      eyebrow: 'Copy on post',
      title: 'Do the work up front',
      body: `Flip it around. Give every person a **stored timeline**, like a mailbox. When someone posts, copy the post into the mailbox of **each of their followers**.\n\nSwitch over, post as **ana**, who has the most followers, then open a timeline. Opening is now a single read.\n\nOnly posts made *after* the switch get copied, so the older ones don't show up in the mailboxes.`,
      actions: [
        { label: 'switch to copy-on-post', run: (db) => db.setMode('push'), once: true, accent: 'amber' },
        { label: 'ana posts', run: (db) => db.post('ana') },
        { label: 'hal posts', run: (db) => db.post('hal') },
        { label: 'open eli\'s timeline', run: (db) => db.load('eli') },
      ],
      goal: (s) => s.mode === 'push' && s.pushPosts >= 2 && s.pushLoads >= 1,
      goalText: 'Switch, post twice, then open a timeline',
    },
    {
      kind: 'info',
      eyebrow: 'Name it',
      title: 'Fan-out and materialized timelines',
      stage: { pin: 'ana' },
      enter: (db) => db.seedFanout(),
      body: `One post turned into several writes. When one request causes many others, the multiplier is called the **fan-out**. ana's post made 7 copies, one per follower (see the first meter): a fan-out of 7.\n\nThe stored timelines are a **materialized view**: the answer to a query, worked out ahead of time and kept up to date. It's the derived data from lesson 1.2, a copy built from the posts table.\n\nThe trade at real scale, with example figures: say 5,800 posts a second, each copied to 200 followers. That's about **1.2 million copies a second**. A lot, but far less than 400 million lookups. And if posting spikes, the copies can wait in a queue while timelines still open instantly.`,
    },
    {
      kind: 'do',
      eyebrow: 'The celebrity',
      title: 'Let nova post',
      body: `Every follower gets a copy. nova has **two million** followers.\n\nLet nova post and watch the meters. The twelve people here get their copy only when the queue reaches them, at random points along the way.`,
      actions: [
        { label: 'nova posts', run: (db) => db.post('nova') },
      ],
      goal: (s) => s.celebPushPosts >= 1,
      goalText: 'Have nova post while copying on post',
    },
    {
      kind: 'choice',
      eyebrow: 'Your call',
      title: 'What do you do about nova?',
      body: `One post just cost two million writes, and nova's followers saw it late. What's the best fix?`,
      options: [
        { t: 'Skip copying to some followers so the delivery queue stays short', why: 'Those people chose to follow nova. Quietly leaving some of them out means they miss posts they asked to see.' },
        { t: 'Store celebrity posts apart; merge them on read', ok: true },
        { t: 'Go back to building every timeline on read, for everyone', why: 'That brings back the 400 million lookups a second, for everyone, to fix a problem only a few accounts cause.' },
      ],
      explain: `Mix the two. Ordinary posts are copied on post. A celebrity's posts go on a separate **shelf**, and are merged in when a timeline is opened. That's one extra read per timeline instead of millions of writes per post.`,
    },
    {
      kind: 'do',
      eyebrow: 'Both at once',
      title: 'Copy most posts, merge the famous ones',
      body: `Switch to the mixed approach. Let nova post again, then open anyone's timeline. Do both kinds of post show up? How many reads did it take?`,
      actions: [
        { label: 'switch to the mixed approach', run: (db) => db.setMode('hybrid'), once: true, accent: 'amber' },
        { label: 'nova posts', run: (db) => db.post('nova') },
        { label: 'gus posts', run: (db) => db.post('gus') },
        { label: 'open lea\'s timeline', run: (db) => db.load('lea') },
      ],
      goal: (s) => s.mode === 'hybrid' && s.celebHybridPosts >= 1 && s.hybridLoadsWithStar >= 1 && s.backlog === 0,
      get goalText() {
        const s = useTimeline.getState()
        return s.mode === 'hybrid' && s.celebHybridPosts >= 1 && s.hybridLoadsWithStar >= 1 && s.backlog === 0
          ? 'Done: 2 reads, the stored timeline plus the celebrity shelf'
          : 'Post as nova, then open a timeline that shows it'
      },
    },
    {
      kind: 'choice',
      eyebrow: 'Check yourself',
      title: 'Which one helps?',
      body: `A messaging app's group chats have at most 20 people, and messages are read far more often than they're sent. Which approach fits best?`,
      options: [
        { t: 'Build on read: it\'s the simpler design', why: 'Simpler, but every read pays for it, and reads are the common case here.' },
        { t: 'The mixed approach, to be on the safe side', why: 'The shelf exists for accounts with huge fan-out. With at most 20 people there\'s no celebrity to set aside.' },
        { t: 'Copy on post: at most 20 copies', ok: true },
      ],
      explain: `Copying is cheap when the fan-out is small and known, and it makes the frequent operation, reading, as fast as possible. The right answer depends on the **shape of the load**: how often each thing happens, and how lopsided it is.`,
    },
    {
      kind: 'done',
      title: 'You moved the work from reading to writing.',
      body: `Fan-out isn't good or bad. It's a choice about *when* to pay, and the celebrity shows why one choice rarely fits every user. Next: measuring how fast a system really is.`,
      recap: [
        'Build on read: cheap posts, expensive timelines',
        'Copy on post (fan-out): expensive posts, one-read timelines',
        'Stored timelines are a materialized view: derived data kept up to date',
        'A celebrity\'s fan-out can flood a queue; merge their posts on read',
        'Pick by the shape of the load, not by habit',
      ],
    },
  ],
}
