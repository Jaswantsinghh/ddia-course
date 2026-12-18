// Lesson 3.2: graph-like data models, variable-length paths, recursive SQL and Datalog-style rules.
// Original explanations and dataset; concepts follow DDIA (2nd ed.) Chapter 3,
// "Graph-Like Data Models".
import { useGraph } from '../sim/ch3Graph'
import Ch3GraphStage from '../stage/Ch3GraphStage'

export const graphModels = {
  id: 'graphs',
  store: useGraph,
  Stage: Ch3GraphStage,
  chapter: 3,
  num: '3.2',
  title: 'Graph models: follow the edges',
  blurb: 'Ask a map of places and people a question that tables find awkward, three different ways.',
  minutes: 12,
  steps: [
    {
      kind: 'info',
      eyebrow: 'A different shape',
      title: 'When everything links to everything',
      body: `Some data is mostly **connections**: who knows whom, which road joins which town, which page links to which.\n\nA **graph** stores that directly. Things are **vertices** (the boxes) and connections are **edges** (the lines). Here each vertex has a label (city, country, person…) and each edge has a type: **within** (a place sits inside a bigger place), **lives in** or **born in**. A graph whose vertices and edges carry labels and details like this is called a **property graph**.\n\nThis isn't a tree: teo lives in Faro but was born in Osaka, so one vertex points at two places. And the places aren't all the same depth: Porto sits straight inside Portugal, but Faro is inside the Algarve region, which is inside Portugal.`,
      enter: (db) => db.reset(),
    },
    {
      kind: 'do',
      eyebrow: 'Compare',
      title: 'Who lives in Portugal?',
      body: `A **hop** is following one edge. Ask the question two ways.\n\nFirst with a fixed pattern of exactly two hops: a person who lives in a city that is within Portugal. After it runs, look for anyone ringed in dashed rose.\n\nThen allow **any number** of "within" hops. In the pattern on the right, the \`*\` after "within" means "as many times as needed".`,
      actions: [
        { label: 'who lives in Portugal? (exactly two hops)', run: (db) => db.walk('Portugal', 1) },
        { label: 'who lives in Portugal? (any number of hops)', run: (db) => db.walk('Portugal') },
      ],
      goal: (s) => s.fixedRun && s.anyRun,
      goalText: 'Run both versions',
    },
    {
      kind: 'choice',
      eyebrow: 'Why it missed',
      title: 'What went wrong with the fixed version?',
      body: `The two-hop version found rin and ola, but not teo. Why?`,
      options: [
        { t: 'teo\'s city is one level deeper, inside a region', ok: true },
        { t: 'teo was added to the graph after the query ran', why: 'Nothing changed between the two runs. Same graph, different pattern.' },
        { t: 'The query only returns the first two people it finds', why: 'It returns every match. teo simply didn\'t match a pattern of exactly two hops.' },
      ],
      explain: `Real hierarchies are ragged: some cities sit in regions, some in states, some directly in a country. A pattern with a fixed number of hops can't know the depth in advance. Graph query languages (examples: Cypher, SPARQL) let you write **"within, any number of times"**, called a **variable-length path**, and the database keeps walking until it runs out of edges.`,
    },
    {
      kind: 'do',
      eyebrow: 'Same question, in SQL',
      title: 'Grow the answer round by round',
      stage: { tables: true },
      enter: (db) => db.reset(),
      body: `In tables, each kind of edge becomes a table and each edge a row: **within**(place, parent) and **lives_in**(person, city), shown on the right.\n\nTables can answer "any depth" too, with a **recursive query**: start from Portugal, then repeatedly add every place that is within something already found, until a round adds nothing new. Run it and watch the rounds fill in. It works, but compare how much there is to read with the one-line pattern you just used.`,
      actions: [
        { label: 'run the recursive query', run: (db) => db.sql('Portugal') },
      ],
      goal: (s) => s.sqlRun,
      goalText: 'Run the recursive query',
    },
    {
      kind: 'do',
      eyebrow: 'Rules, not walks',
      title: 'Derive new facts',
      enter: (db) => db.showRules(),
      body: `A third style (example: Datalog) doesn't walk at all. You write two **rules**, shown on the right. Read \`:-\` aloud as "is true if":\n\n1. a is **inside** b if a is within b.\n2. a is inside c if a is within b, and b is inside c.\n\nApply them over and over. Each round derives new **inside** facts from the ones before. When a round adds nothing, you've reached the **fixpoint**: everything that can be derived has been.`,
      actions: [
        { label: 'apply the rules once', run: (db) => db.applyRules() },
      ],
      goal: (s) => s.fixpoint,
      get goalText() {
        const s = useGraph.getState()
        const n = s.mode === 'rules' ? s.rounds.length : 0
        return s.fixpoint ? `Done: fixpoint after ${n} rounds` : `Keep applying until nothing new appears${n ? ` (round ${n} done)` : ''}`
      },
    },
    {
      kind: 'do',
      eyebrow: 'Use them',
      title: 'Who lives anywhere in Europe?',
      enter: (db) => { if (!db.fixpoint) db.seed('fixpoint') },
      body: `Now that every **inside** fact exists, "anywhere in Europe" is no longer a walk. It's a plain lookup: people whose city appears in an inside(…, Europe) fact. The deriving work was paid up front, so every later question is cheap.\n\nRules are like small functions that call each other, and rule 2 calls itself. That's how they handle any depth without knowing it in advance.`,
      actions: [
        { label: 'who lives inside Europe?', run: (db) => db.askInside('Europe') },
      ],
      goal: (s) => s.askedEurope,
      goalText: 'Ask the question',
    },
    {
      kind: 'info',
      eyebrow: 'Two more styles',
      title: 'Triples, and a language that says no',
      stage: { triples: true },
      body: `A **triple-store** keeps the same graph as three-part sentences: *subject, predicate, object*. A few are on the right. Much of the linked data on the web is published this way.\n\n**GraphQL** looks like a graph language but deliberately can't do "any number of hops". Its queries come from apps on strangers' phones, and one deep walk could tie up the whole server.`,
    },
    {
      kind: 'choice',
      eyebrow: 'Check yourself',
      title: 'Which fits best?',
      body: `You're storing a family tree, and the most common question is "is this person a descendant of that one?", where the gap can be any number of generations. Which model fits most naturally?`,
      options: [
        { t: 'A document per family, with children nested inside parents', why: 'Nesting works for a strict tree, but people have two parents, and families merge. The nesting breaks down.' },
        { t: 'A graph, following "parent of" edges as far as needed', ok: true },
        { t: 'A table of people, asked with a fixed number of joins', why: 'Same trap as the two-hop query: you don\'t know how many generations apart they are.' },
      ],
      explain: `"Descendant of" is an edge followed any number of times. Graphs and rule-based languages express that directly; tables can, with recursive queries; documents struggle once things link in more than one direction.`,
    },
    {
      kind: 'done',
      title: 'You followed edges three ways.',
      body: `Walking a pattern, growing a recursive query, and deriving facts with rules all answered the same question. The difference is how naturally each one says "any number of hops". Next: storing what happened instead of what is.`,
      recap: [
        'A graph stores things (vertices) and connections (edges) directly',
        'Variable-length paths handle hierarchies of unknown depth',
        'SQL can do it with a recursive query that grows round by round',
        'Rule languages derive new facts until a fixpoint',
        'GraphQL leaves recursion out on purpose: its callers aren\'t trusted',
      ],
    },
  ],
}
