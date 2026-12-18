// Lesson 2.2: response time vs throughput, mean vs median vs percentiles, queueing, and tail
// latency amplification. Original explanations; concepts follow DDIA (2nd ed.) Chapter 2,
// "Describing Performance" through "Use of Response Time Metrics".
import { useLatency } from '../sim/ch2Latency'
import Ch2LatencyStage from '../stage/Ch2LatencyStage'

export const percentiles = {
  id: 'percentiles',
  store: useLatency,
  Stage: Ch2LatencyStage,
  chapter: 2,
  num: '2.2',
  title: 'Percentiles: the slow requests are the ones that matter',
  blurb: 'Fire a hundred requests, line them up, and find out why "the average" hides the people having the worst time.',
  minutes: 13,
  steps: [
    {
      kind: 'info',
      eyebrow: 'Two numbers',
      title: 'How fast, and how much',
      body: `"Is it fast?" has two separate answers.\n\n**Response time** is how long one person waits, from asking to getting an answer. It's measured in milliseconds (ms).\n**Throughput** is how many requests the system gets through each second.\n\nUsers feel response time. Throughput decides how many servers you pay for. This lesson is about response time, and the surprise is that it isn't one number at all.`,
      stage: { hidePct: true },
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'Measure',
      title: 'Send a hundred requests',
      body: `Send the same request 100 times. Each bar is one request, and its height is how long it took.\n\nSame request, same server, yet the bars don't match. Small things get in the way: another program on the machine, a lost network packet, a brief pause to clean up memory.`,
      stage: { hidePct: true },
      actions: [{ label: 'send 100 requests', run: (db) => db.send(100), accent: 'amber' }],
      goal: (s) => s.reqs.length >= 100,
      goalText: 'Fill the chart with 100 requests',
    },
    {
      kind: 'do',
      eyebrow: 'Line them up',
      title: 'Sort them, fastest to slowest',
      body: `Response times are a spread of values, so describe the spread. Line the bars up from fastest to slowest.\n\nThe bar exactly halfway along is the **median**: half the requests were faster, half slower. Its other name is the **50th percentile**, or **p50**. The bar 99% of the way along is the **p99**: only 1 request in 100 was slower.`,
      actions: [
        { label: 'line them up', run: (db) => db.sortBars(true), once: true },
        { label: 'send 100 more', run: (db) => db.send(100) },
      ],
      goal: (s) => s.sorted && s.reqs.length >= 100,
      goalText: 'Sort the bars',
    },
    {
      kind: 'do',
      eyebrow: 'Outliers',
      title: 'Add a few long pauses',
      body: `Now make 1 request in 20 freeze for about a second. That's the kind of hiccup a busy machine really has. Then send 100 more.\n\nWatch the three meters. Which number jumps, and which barely moves?`,
      actions: [
        { label: 'add random pauses', run: (db) => db.setSpikes(true), once: true, accent: 'rose' },
        { label: 'send 100 requests', run: (db) => db.send(100) },
      ],
      goal: (s) => s.spikes && s.sentWithSpikes >= 100,
      goalText: 'Send 100 requests with pauses on',
    },
    {
      kind: 'choice',
      eyebrow: 'Read the chart',
      title: 'What does a typical user wait?',
      body: `A different service's dashboard shows: **average 300 ms, median 80 ms, p99 2 s**. A friend asks how long a typical visitor waits. What do you say?`,
      options: [
        { t: 'About 300 ms: that\'s the average', why: 'A handful of very slow requests drag the average up. Most people waited less than that; you just saw it on the chart.' },
        { t: 'About 2 seconds, to be safe', why: 'That\'s what the slowest 1 in 100 got. True for them, but not typical.' },
        { t: 'About 80 ms: the median', ok: true },
      ],
      explain: `The **median** is the typical wait: half the visitors got 80 ms or better. The **average** says nothing about how many people actually waited that long. And the **p99** is the story of your unluckiest visitors.`,
    },
    {
      kind: 'info',
      eyebrow: 'The tail',
      title: 'Why care about 1 in 100?',
      stage: { tail: true },
      body: `The slowest requests are called the **tail**, after the tall bars at the right of the sorted chart. They're tempting to ignore. Don't:\n\n**They aren't random people.** Often the slowest requests belong to the users with the most data, like the shopper with years of orders. Those are often your best customers.\n**They add up.** One visit makes many requests. A 1-in-100 problem hits a lot of visits.\n\nTeams usually watch **p95**, **p99** and sometimes **p999** (1 in 1,000). Pushing further, to 1 in 10,000, gets very expensive, because those pauses come from things you can't control.`,
    },
    {
      kind: 'do',
      eyebrow: 'Queueing',
      title: 'Make the server busier',
      stage: { curve: true },
      body: `The pauses are gone. The server starts at **30% busy**. Raise it to 70%, then 95%, sending requests at each level.\n\nThe server doesn't work any slower. But a busy server is usually still on the previous request when a new one arrives, so the new one **waits in line**. Watch the dot climb the curve on the right.`,
      actions: [
        { label: '70% busy', run: (db) => db.setLoad(0.7) },
        { label: '95% busy', run: (db) => db.setLoad(0.95), accent: 'rose' },
        { label: 'send 100 requests', run: (db) => db.send(100), accent: 'amber' },
      ],
      enter: (db) => { if (db.spikes) db.setSpikes(false); db.clearBars() },
      goal: (s) => !s.spikes && s.sentVeryBusy >= 100,
      goalText: 'Send 100 requests at 95% busy',
    },
    {
      kind: 'info',
      eyebrow: 'The spiral',
      title: 'When waiting makes it worse',
      stage: { curve: true },
      keepStage: true,
      body: `Near full, things can spiral. Requests wait so long that users' apps give up and **retry**. Retries are extra requests, so the line grows, so more apps give up. That's a **retry storm**, and a system can stay stuck in it even after the original rush ends.\n\nThe fix, in one line: retry less eagerly, and turn some requests away early rather than let the line grow.`,
    },
    {
      kind: 'do',
      eyebrow: 'Many calls',
      title: 'One page, many backends',
      body: `A real page is rarely one request. Loading it may call many **backend** services, the systems behind the website, in parallel, and the page waits for **the slowest**.\n\nEach backend here is slow only **1 time in 100**. Each button loads 100 pages of that size. Try 1 call per page, then 10, then 50, and watch **Pages over 1 second**.`,
      actions: [
        { label: 'load 100 pages, 1 call each', run: (db) => { db.setFan(1); db.sendPages(100) } },
        { label: 'load 100 pages, 10 calls each', run: (db) => { db.setFan(10); db.sendPages(100) } },
        { label: 'load 100 pages, 50 calls each', run: (db) => { db.setFan(50); db.sendPages(100) } },
      ],
      goal: (s) => (s.pagesAtFan[50] || 0) >= 100 && Object.keys(s.pagesAtFan).length >= 2,
      goalText: 'Load 100 pages at two sizes, one of them 50 calls',
    },
    {
      kind: 'choice',
      eyebrow: 'Do the sum',
      title: '100 calls per page',
      get body() {
        const m = useLatency.getState().slowShareAt[50]
        return `With 50 calls per page you just measured ${m != null ? `**${m}%**` : 'about **40%**'} slow pages. Now a page makes **100** calls, each still slow 1 time in 100. Roughly what share of pages are slow?`
      },
      options: [
        { t: 'About the same share as with 50 calls', why: 'Every extra call is one more chance to hit a slow one, so the share keeps growing.' },
        { t: 'About 63%', ok: true },
        { t: 'Nearly every page: close to 100%', why: 'Close, but not quite: there\'s still a decent chance that all 100 calls are fast.' },
      ],
      explain: `A page is fast only if all 100 calls are fast. The chance of that is 0.99 multiplied by itself 100 times, about **37%**. So about **63%** of pages are slow. The rare slowness of one part becomes the common experience of the whole. That's **tail latency amplification**, and it's why backends are judged by their p99 rather than their average.`,
    },
    {
      kind: 'info',
      eyebrow: 'Writing it down',
      title: 'Targets and promises',
      stage: { slo: true },
      body: `Teams write percentiles into targets (the green lines on the chart). A **service level objective (SLO)** might say: "median under 200 ms, p99 under 1 second, and at least 99.9% of requests succeed."\n\nA **service level agreement (SLA)** is a contract that says what happens if a target is missed, often a refund.`,
    },
    {
      kind: 'done',
      title: 'You stopped trusting the average.',
      body: `Response time is a spread, not a number. Look at the median for the typical case and the high percentiles for the people having a bad day. Next: what happens when parts of the system break.`,
      recap: [
        'Response time is what a user waits; throughput is how much gets done',
        'The median (p50) is the typical wait; the average is pulled by outliers',
        'p95, p99 and p999 describe the tail, often your heaviest users',
        'Busy servers make requests wait in line, and waits climb sharply near full',
        'Many parallel calls turn a rare slow call into a common slow page',
      ],
    },
  ],
}
