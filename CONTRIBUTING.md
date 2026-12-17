# Contributing to Exploded View

By contributing you agree your code is released under MIT and your lesson text
and images under CC BY 4.0 (see `LICENSE` and `LICENSE-CONTENT.md`).

Thanks for helping. Exploded View is an independent, unofficial companion to
*Designing Data-Intensive Applications*. Rule zero: **original work only**.
Never copy text, figures or code listings from the book. Explain in your own
words and draw your own visuals. PRs that reproduce book content will be closed.

## Run it

    npm install
    npm run dev      # opens the course locally
    npm run lint
    npm run build

In dev, `?lesson=<id>&step=<n>` jumps straight to a step.

## Your first lesson

A lesson has four parts. Use 4.1 (`src/lessons/simplestDb.js`) as a template.

1. **Simulator**: `src/sim/<name>.js`. A zustand store that holds all the state
   and the actions the learner triggers (`reset()`, `pushTerm()`, plus your own).
   No React in here. Animate with `setTimeout` steps, not `requestAnimationFrame`,
   so the simulation still finishes in background tabs.
2. **Stage**: `src/stage/<Name>Stage.jsx` (+ `.css`). Reads the store and draws it
   with SVG, DOM or canvas. It receives `show` (the current step's `stage` object)
   to toggle panels. Prefix every CSS class with a short lesson prefix (`bt-`, `c2-`, …).
3. **Script**: `src/lessons/<name>.js` exports
   `{ id, chapter, num, title, blurb, minutes, store, Stage, steps }`. Step kinds:
   - `info`: explanation (`body` supports **bold**, *italic* and `code`)
   - `do`: `actions: [{ label, run(db) }]` plus `goal(state)`, which unlocks Continue
   - `choice`: `options: [{ t, ok?, why? }]` plus `explain`
   - `done`: the recap
   `enter(db)` runs when a step opens (step 1 usually calls `db.reset()`).
4. **Register**: import it in `src/course.js`, add it to `ALL`, and add
   `{ id, num, title }` under its chapter.

## House style

- Titles follow "Term: hook" (e.g. "B-trees: one page at a time").
- Define every term in one plain line the first time it appears.
- Colours carry meaning: cyan = reads, amber = disk / writes, violet = memory,
  rose = cost or danger, mint = correct. Everything else stays neutral.
- One glow per frame, on the element the step is about. Sentence-case labels.
  Chips only for the storage medium (DISK, RAM, CPU).

## Before you open the PR

- `npm run lint && npm run build` pass.
- If you use Claude Code, run the review agents in `.claude/agents/`:
  `student-critic` (reads as a beginner) and `ai-design-detector` (visual review).
- Add a screenshot or short GIF of the lesson to the PR.

## Claiming work

Comment on an issue labelled `lesson` or `good first issue` to claim it.
Propose a new lesson with the "Lesson proposal" issue template.
