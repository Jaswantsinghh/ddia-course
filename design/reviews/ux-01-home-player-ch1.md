# UX review 01: Home, lesson player, first-visit tour, Chapter 1 (1.1 to 1.4)

Reviewer: Mira (principal product designer) · Scope: home page (first-time and returning), shared lesson player, first-visit tour, lessons 1.1 `oltp-olap`, 1.2 `derived-data`, 1.3 `cloud-vs-self`, 1.4 `one-node-or-many`, plus keyboard, reduced motion, contrast and viewports for home and player.

Screenshots live in `C:\Users\jaswa\AppData\Local\Temp\claude-chrome-screenshots-hC0Iaz\` (abbreviated below as `SS\`). They are temporary. Copy any you want to keep.

**Test conditions (please read).** Four reviewers drove four tabs of the same origin in one shared Chrome window at once. The shared renderer was badly congested: rAF dropped to 1–15 fps even on a blank `favicon.svg` page, clicks were sometimes dropped, and screenshots often timed out. Another session also resized the shared window (1568×779 → 1707×848), and Chrome would not go narrower than its minimum, so **I could not capture a true 390×844 render**. The mobile findings below come from reading the CSS. Perf numbers are **not attributable** to this app; I flag perf only where the code itself is the risk. I checked every finding marked *verified* in the live app.

---

## 1. Verdict

**Craft 7/10 · Clarity 6.5/10 · Learning design 7/10.**

The core idea is excellent and mostly well executed. A live system on the left, a disciplined step card on the right, and real cause and effect. The 1.1 "run the report on the live DB" moment and the 1.2 "lose the source of truth" moment are genuinely good teaching. The type system (Instrument Serif headlines, Plex body, mono data) is confident, and the semantic palette is mostly respected.

Three things hold it back most:

1. **A broken front door (P0).** Clicking any lesson from the home page gives a permanently blank screen (*verified*, 3 of 3 tries, Start button and map rows). Direct `?lesson=` URLs work. A first-time visitor's very first click fails.
2. **The stage and the card disagree.** The quiz premise contradicts what's on the stage (1.2). Copy numbers don't match the meters (1.1 "300 ms"). A command button reports success for a no-op (1.4 restart). The "compare with last time" step erases the thing to compare (1.1). In a "watch it more than you read" product, this is the most corrosive class of bug.
3. **Low-contrast, low-affordance chrome.** `--text-3` fails AA wherever it carries information: hooks, notes, goals, counters, skip links. Panel and button borders fail non-text contrast. There's no designed focus ring. Quizzes have structural tells: the correct answer is never option A, and 8 of 11 Ch1 quizzes make the correct answer either the longest or the shortest option.

---

## 2. Screen by screen

### 2.1 Home page: 6.5/10

**Keep:** the headline lockup "Data systems, / *drawn apart.*" (the amber italic is the one memorable typographic move on the site). The single primary CTA that names the next lesson. The live log as a hero object that literally demonstrates "append". The honest independence credit.

**[P0] Opening a lesson from Home shows a blank screen forever** *(verified)*
- Where: `src/App.jsx` `AnimatePresence mode="wait"` around `Home`/`Lesson`. Triggered by the Start CTA and by every map row.
- Evidence: `SS\screenshot-1797507820813-79.jpg` (blank blueprint after clicking Start). DOM after 10 s: the `.home` wrapper is still mounted at `opacity:0` and `.lesson` never mounts. No console errors.
- Root cause (*verified by elimination*): `LiveLog`'s `setInterval` keeps adding `motion.div layout` rows inside the exiting `Home` subtree. New presence children mount during the exit, so `mode="wait"` never sees the exit finish. Clearing all intervals on the page before clicking made the same click open the lesson instantly.
- Principle: the first action must never fail. A blank screen with no error is the worst failure state.
- **Proposal:**
  - In `src/home/Home.jsx` `LiveLog`, read `const isPresent = useIsPresent()` (framer-motion) and skip the tick when `!isPresent`. Also clear the interval when the component's parent starts exiting.
  - Belt and braces: in `App.jsx` change `mode="wait"` to `mode="popLayout"` (or `initial={false}` plus a plain crossfade), so the next screen can never be blocked by an exit.
  - Add a smoke test: Home → click 1.1 → `.lesson` present within 1 s.
- Acceptance: from a fresh load, Start and all 23 map rows open their lesson within 600 ms, 10 of 10 tries, with no blank frame longer than 400 ms. This is a strong candidate for the user-reported "doesn't open the first time" bug on GitHub Pages. Please verify there too.

**[P1] Small text fails contrast everywhere it carries meaning**
- Where: `--text-3 #5f7394` on `--ink-1` is **4.12:1**, on card/panel fills **3.65–3.96:1**. Used for `.hero-note` (12px), `.ch-hook` (13.5px), `.lsn-s` "soon", `.arc-tag` (11px), `.credit p` (13px), `.hnav-r`, and in the player for `.goal`, `.cmd-k`, `.tb-count`, `.tour-skip`, `.meter-l`, `.panel-sub`.
- Evidence: computed ratios (§4); `SS\screenshot-1797507743610-57.jpg`.
- Principle: WCAG 2.2 AA 1.4.3, 4.5:1 for text under 18.66px bold or 24px regular.
- **Proposal:** in `src/index.css`, raise `--text-3` to `#7d8fb0` (≈5.6:1 on ink-1, ≥5.0:1 on `#0a1a2c`). Add `--text-4: #5f7394` only for purely decorative text such as offsets in the hero log.
- Acceptance: an axe or Lighthouse contrast audit on `/` and on one lesson reports zero 1.4.3 failures.

**[P1] Map arcs leave a 1,400 px dead left column; the arc numeral is invisible**
- Where: `.arc` grid `260px 1fr`. Arc I is 1,679 px tall (measured), and its side label sits only at the top. `.arc-num` is a 1px outline in `--line-3` (≈2.2:1).
- Evidence: `SS\screenshot-1797507743612-59.jpg`.
- Principle: no dead space. Wayfinding should persist while you scroll a long list.
- **Proposal:** `src/home/Home.css`: `.arc-side { position: sticky; top: 24px; align-self: start; }`. Change `.arc-num` to `-webkit-text-stroke: 1.5px var(--text-3)` (or a filled `color: var(--line-3)`).
- Acceptance: while scrolling through Arc I, its numeral and name stay visible, and the numeral reaches ≥3:1 against the background.

**[P1] The returning learner gets no sense of progress on the map**
- Where: `Home.jsx`. Done lessons only swap "start →" for "✓ review". Chapters show no fraction, and the CTA only says "Continue: …".
- Principle: progress you can see is the main retention lever for a self-paced course.
- **Proposal:**
  - Chapter pill: show `2 of 4 done` (sentence case) when any lesson is complete.
  - Add a 2px mint progress hairline under `.ch-row` with width = done/total.
  - Give `.lsn.is-done` a mint `✓` in `.lsn-n` instead of the number.
  - Hero note for returners: `Lesson 1.3 · 11 min · you've finished 2 of 23`.
- Acceptance: with 2 Ch1 lessons in localStorage, the Ch1 card shows "2 of 4 done" plus a 50% bar, and the hero names the next unfinished lesson.

**[P2] Map rows are 23 identical "start →" rows; nothing helps a learner choose**
- **Proposal:** show `l.minutes` right-aligned in `.lsn-s` ("11 min"), and show "start →" only on hover/focus and on the next recommended lesson. Show the lesson `blurb` as a single-line `.lsn-hook` (13px, `--text-3` after the fix) under the title on ≥900px.
- Acceptance: at most one "start" label is visible per chapter at rest, and every row shows a duration.

**[P2] Upper-case labels break the sentence-case rule**
- Where: `.pill` (`4 LESSONS · PLAYABLE`, `SOON`), `.arc-tag` (`ONE MACHINE, DONE WELL`), `.ll-rec` (`REC`), `.done-badge` (`LESSON 1.1 · COMPLETE`), `.fb-h` (`✓ CORRECT` / `✕ NOT QUITE`). All are driven by `text-transform: uppercase` or literal caps.
- **Proposal:** remove `text-transform: uppercase` from `.pill`, `.arc-tag` and `.ll-rec` (Home.css). Change the literals in `Lesson.jsx` to "Lesson 1.1 complete", "Correct", "Not quite". Keep the letter-spacing at ≤.06em once lowercase.
- Acceptance: no uppercase-transformed UI labels remain except the `DISK`/`RAM` medium chips.

**[P2] Map content is invisible until it scrolls into view**
- `whileInView` with `opacity:0` means Ctrl+F, anchor jumps and fast scrolls land on blank cards (`SS\screenshot-1797507762588-64.jpg`, taken right after a scroll: the whole map is missing).
- **Proposal:** animate only `y` (8px), not opacity, or set `initial={false}` when `useReducedMotion()`.
- Acceptance: a screenshot taken immediately after `scrollTo(bottom)` shows every card.

**[P2] The hero CTA reads with a double colon**
- "Start: OLTP vs OLAP: two kinds of work →".
- **Proposal:** use "Start lesson 1.1 →" on the button and keep the title in `.hero-note` ("OLTP vs OLAP: two kinds of work · 11 min · no setup"), or show the title on a second line in the button.
- Acceptance: the button label contains at most one colon.

**[P3] The hero log mixes conventions**
- It renders city/key pairs with a mono comma. Consider labeling the columns once (`offset · key,value`) so the "append" metaphor reads to non-engineers. Also make `.ll-rec` honor reduced motion (it blinks forever).

### 2.2 Lesson player (shared): 7/10

**Keep:** the 440px card column, the segmented progress bar, the eyebrow → serif title → body rhythm, `$`-prefixed command buttons, the goal checkbox that ticks mint, the two-stage quiz (pick → Check) with per-option "why" feedback. The done screen's recap list is exactly right.

**[P1] The Enter key does the wrong thing after any mouse click** *(verified)*
- Where: `Lesson.jsx` keydown handler: `if (e.key !== 'Enter' || e.target.tagName === 'BUTTON') return`.
- After clicking a command or an option, focus stays on that button. Enter then **re-runs the command** or re-picks the option instead of Check/Continue, even though Continue shows a `↵` hint. On the quiz, I clicked C, pressed Enter, and nothing was checked (`SS\screenshot-1797508194838-164.jpg`).
- Every `.cmd` also shows `↵` in `.cmd-k`, so two different things claim the Enter key.
- **Proposal:**
  - Remove the `↵` from `.cmd-k` (show nothing, or "done" when used).
  - In the handler, treat Enter on `.cmd`/`.opt` buttons as "advance" when the step's primary is enabled: `if (e.target.closest('.cmd, .opt') && canContinue) { e.preventDefault(); next() }`.
  - For choices, Enter on an `.opt` should select it and then Check: `setPick(i)` followed by `check()`.
  - Use `Space` for activating a focused command.
- Acceptance: click a command, then press Enter. It continues if the goal is met and is otherwise ignored. Click an option, then press Enter: the answer is checked.

**[P1] Focus is lost on every step change, and screen readers hear nothing**
- After Continue, the old card unmounts and focus falls to `<body>`. There's no `aria-live`, and the new title isn't focused.
- **Proposal:**
  - In `Lesson.jsx`, give `.card-title` `tabIndex={-1}` and focus it in the `[idx]` effect (`ref.current?.focus({ preventScroll: true })`).
  - Wrap the verdict in `role="status"` (`.feedback`).
  - Add `aria-live="polite"` to the goal row so "Run both requests ✓" is announced.
- Acceptance: with NVDA, pressing Continue announces the new step title. A Tab press after Continue lands on the first command of the new step.

**[P1] No designed focus ring; the default ring disappears on the cyan primary**
- Evidence: Chrome's 0.67px `auto` outline only (computed style on `.lsn`); invisible on `.btn-primary` (#5ee6ff).
- **Proposal:** in `src/index.css`, add `:focus-visible { outline: 2px solid var(--cyan); outline-offset: 3px; border-radius: inherit; }` and `.btn-primary:focus-visible { outline-color: var(--text); }`. Remove `outline: none` wherever it's added later.
- Acceptance: Tab through Home and a lesson. Every control shows a ≥2px ring with ≥3:1 contrast against its surroundings.

**[P1] Borders of interactive controls fail non-text contrast**
- `.cmd` border `--line-3 #2a4a7a` on `#0a1628` is 2.0:1. `.opt` border `--line-2` is 1.4:1. `.tb-help` is 1.5:1.
- Principle: WCAG 1.4.11, 3:1 for UI component boundaries.
- **Proposal:** add a token `--line-ui: #3d5f93` (≈3.1:1 on `#0a1628`) and use it for `.cmd`, `.opt`, `.tb-help`, `.back` and `.btn-ghost` borders.
- Acceptance: all control boundaries are ≥3:1.

**[P1] Used and busy commands look identical to unavailable ones**
- `disabled` at opacity .45 covers both "sim is busy" and "you already did this". The "done" tag is 11px `--text-3`.
- **Proposal:**
  - Used: keep full opacity, replace `$` with a mint `✓`, and set the label to `--text-2` with `text-decoration: line-through 1px var(--text-3)`.
  - Busy: show a 2px cyan progress hairline along the bottom of `.actions` while `db.busy`, and keep labels at .7 opacity.
- Acceptance: a learner can tell "done", "wait" and "available" apart without reading the tag.

**[P1] Primary-action travel distance**
- At 1568×779, short steps leave 250–450px of empty card between the last element and Continue (`.card { min-height:100% }` plus `margin-top:auto`). Eye and pointer travel is large, and Continue reads as detached.
- **Proposal:** in `Lesson.css`, change `.card-foot { margin-top: 24px; }` and give it `position: sticky; bottom: 0` with a gradient fade background, so it sits right after the content but stays visible on long steps.
- Acceptance: on every Ch1 step at 1568×779, Continue/Check is within 120px below the last content block or pinned at the bottom of a scrolling card.

**[P2] Done screen hierarchy is inverted**
- At 440px, the foot wraps into "Replay | Copy share link" on row 1 and the primary "Next: Derived data: the original and its copies →" (378px wide) on row 2 (measured). Enter does nothing on the done step.
- **Proposal:**
  - Put the primary first on its own full-width row with the label "Next lesson: 1.2 →" and the title as a 13px caption under it.
  - Put the two ghosts below on one row.
  - Make Enter trigger `onNext`.
  - Replay should confirm nothing but should say "Replay from step 1".
- Acceptance: the primary action is the first focusable element in the done card, and Enter advances.

**[P2] The step counter and segments duplicate each other, and the segments don't name anything**
- The 13 identical segments plus "03/13" add no information beyond position.
- **Proposal:** add `title`/`aria-label` per segment from `step.eyebrow`. Make done segments clickable (`button`) to review a previous step (read-only replay of its card). Drop `.tb-count` to 11px `--text-2`.
- Acceptance: hovering a segment shows its eyebrow, and clicking a done segment returns to that card.

**[P2] Quiz retry has no memory**
- Picking a new option clears the red state of the wrong one, so learners re-try the same wrong answer.
- **Proposal:** keep a `tried` set. Tried-wrong options get `opacity:.55` plus a rose `✕` in `.opt-l`, and stay disabled.
- Acceptance: after one wrong attempt, that option stays marked and can't be re-checked.

**[P2] The latency line, meters and stage reflow when the shell grows** *(verified in 1.1)*
- The shell height increases with output and squeezes `.stage-top`, so the rows grid and the ETL column jump (`SS\screenshot-1797508158849-152.jpg` vs `…-153.jpg`).
- **Proposal:** in `src/stage/Stage.css`, fix the shell (`.term`) height (e.g. `grid-template-rows: minmax(0,1fr) 148px`) and scroll its log internally, pinned to the bottom.
- Acceptance: running 5 commands causes zero layout shift in the stage panels (CLS 0 for that region).

**[P2] Background cost, from the code (not measurable here)**
- `BlueprintBG.jsx` redraws a full-viewport radial gradient plus the whole grid every frame. `.topbar` and `.lesson-side` sit over it with `backdrop-filter: blur(…)`, which forces a re-blur every frame. Card transitions animate `filter: blur()`.
- **Proposal:**
  - Render the static grid once to an offscreen canvas and blit it.
  - Animate only the packets, at 30 fps.
  - Pause the rAF while a lesson is open (the stage covers 75% of the screen).
  - Replace `backdrop-filter` on `.lesson-side` with an opaque `--ink-1` gradient.
  - Drop `filter` from the card transition (opacity plus 12px y is enough).
- Acceptance: a Performance trace of a 1.1 step on a mid laptop, single tab, holds 60 fps with main-thread idle above 70%.

**[P2] Reduced motion is half-done**
- `index.css` clamps CSS animation durations, and `MotionConfig reducedMotion="user"` disables transforms. But the card still fades with `filter: blur`, `Burst` still fires (opacity), `.grain`/`.ll-rec`/`c1-strain` loops are clamped to 0.01ms (which can produce a flashing final frame), and the sim timing is unchanged.
- **Proposal:**
  - Gate `Burst` on `!useReducedMotion()`.
  - Replace the blur card transition with an opacity-only crossfade.
  - For `c1-strain` (shaking panel), use a static rose border plus "under load" text instead of motion.
  - Keep the sims, because they teach, but make dots move in steps rather than glide.
- Acceptance: with the OS setting on, no element translates, scales or blurs, and every lesson can still be completed with the same information visible.

### 2.3 First-visit tour: 6/10

**Keep:** the five stops are the right five. The spotlight plus side note is clean, arrow keys work, and Escape skips.

**[P1] The tour explains things that aren't on screen yet**
- It runs on 1.1 step 0, an info step. Stop 4 says "Buttons that start with $ run a command", but there are none (`SS\screenshot-1797508112621-133.jpg`). Stop 2 says the shell "suggests what to try", but it shows "# nothing run yet". Stop 3 says meters "show a dash until something happens", but 1.1's meters already read 5 ms and 0 (`SS\screenshot-1797508097898-130.jpg`). Stop 5 explains goal boxes on a step with none.
- Principle: show, don't tell. Coach marks belong at the moment of first use.
- **Proposal:**
  - Convert the tour to **contextual coach marks**: stops 1–3 on first open (stage, shell, meters), stop 4 the first time a `do` step renders (anchored to `.actions .cmd:first-child`), and stop 5 the first time a goal ticks (anchored to `.goal`).
  - Store `ev-tour-seen` per stop (`ev-tip-cmd`, `ev-tip-goal`).
  - Fix the copy: "They show a dash until you act" → "The numbers this lesson is about. Watch them change as you work."
- Acceptance: on a fresh profile, no tip refers to an element that isn't visible at that moment.

**[P1] Two competing primaries at the last stop, and a careless click dismisses it forever**
- Stop 5 places "Start the lesson" (primary) next to the spotlit Continue (also primary) (`SS\screenshot-1797508123609-139.jpg`). Clicking anywhere on the backdrop calls `finish()` → `markSeen()`.
- **Proposal:** make the note's button ghost ("Got it") on the last stop, or let the spotlit Continue itself end the tour. Make a backdrop click advance to the next stop rather than finishing. Only "Skip tour" or Escape should end it.
- Acceptance: a stray backdrop click never permanently skips the tour.

**[P2] The tour is only reachable from 1.1's welcome copy; the "Welcome / How this course works" card duplicates it**
- A learner who starts at 4.1 (the "jump straight to building a database" link) gets the tour but never the welcome card. A learner who starts at 1.1 gets both.
- **Proposal:** remove the "How this course works" info step from `ch1OltpOlap.js`, since the tour and coach marks replace it, and fold "every choice is a trade-off" into the "Meet the shop" step.
- Acceptance: 1.1 has 12 steps, and its first card is about the shop.

**[P2] No focus trap or dialog semantics beyond the role**
- Tab escapes behind the overlay.
- **Proposal:** trap focus within `.tour-note` while it's open, and return focus to `.tb-help` (or the first card control) on close.
- Acceptance: Tab cycles only through Skip, Back and Next while the tour is open.

### 2.4 Lesson 1.1 `oltp-olap`: 7.5/10

**Keep:** the collision step is the best moment in the chapter. Rose latency spikes, "report running…", slow-requests counter, 4.2 s readout (`SS\screenshot-1797508244642-180.jpg`). ETL spelled out E/T/L on a vertical pipe. The stale-warehouse badge "1 change behind" and the shell line "← missing the newest orders" are lovely.

- **[P1] "Compare the latency line with last time" is impossible.** Step 8, `ch1OltpOlap.js`. The trace is a rolling window of 48 requests, so the earlier spike has scrolled away before the learner reaches the warehouse step (`SS\screenshot-1797508384940-216.jpg`). **Proposal:** in `Ch1WorkloadStage.jsx`, keep the last OLTP-report trace as a faint `--rose` 35% ghost polyline labeled "during the live-db report". Or add a two-row "report on live db 4.2 s · customers peaked 196 ms" vs "report on warehouse 0.6 s · customers peaked 6 ms" comparison in the analyst panel. Acceptance: on step 8, both runs are visible at once.
- **[P1] Copy numbers don't match the meters.** Step 6 says "Customers can't wait 300 ms". I observed a peak of 196 ms avg and a 114 ms trace (`SS\screenshot-1797508244637-179.jpg`). **Proposal:** interpolate the real peak from the store (`body` as a function of state), or say "hundreds of milliseconds". Acceptance: every number in Ch1 copy equals, or is computed from, a meter value.
- **[P1] The analyst's results for the live-DB report appear inside the "Data warehouse — Not built yet" panel.** This muddles which system answered. **Proposal:** in `Ch1WorkloadStage.jsx`, move the analyst bar chart out of `.c1-wh` into a neutral "Analyst" strip under both panels, tagged "answered by: orders db" or "answered by: warehouse". Acceptance: the analyst output is never visually inside a system that didn't answer it.
- **[P1] Ghost grid filler (house-rule violation).** `.c1-wh-ghost-grid` (56 dashed cells) fills ~45% of the stage for 7 steps. **Proposal:** delete the ghost grid. While the warehouse is unbuilt, collapse the right column to 220px, containing only the analyst strip and a one-line "No warehouse yet." The orders grid then gets the space. Acceptance: no dashed placeholder cells anywhere in 1.1.
- **[P2] The learner's own query is indistinguishable from ambient traffic.** Ambient shoppers flash cyan and amber rows every 260 ms. `#12` was already un-highlighted at +300 ms (`SS\screenshot-1797508158849-152.jpg`). **Proposal:** in `sim/ch1Workload.js`, hold the learner's hit for 1.2 s and draw a `you` tag on the row. Dim ambient flashes to 50% while a learner action is in flight. Acceptance: the row a command touched is the only glowing element for ≥1 s.
- **[P2] New orders placed after the snapshot aren't marked in the orders grid.** **Proposal:** give rows with `id > wh.version` a dashed amber outline plus a "new" micro-label until ETL runs. Acceptance: on step 9 the two new orders are visibly "not in the warehouse".
- **[P2] Quizzes.** Q2 and Q3 put the correct answer as the longest option (house rule); Q1's correct answer is the 11-character "All of them" (reverse tell). See §3.3.
- **[P3]** "CRM" is never expanded (step 7). Use "a customer list from the sales team's CRM (customer-relationship tool)".

### 2.5 Lesson 1.2 `derived-data`: 7.5/10

**Keep:** the one-source, three-copies layout with pipelines. Per-copy `in sync`/`stale`/`no source` badges. The disaster step: partial rows "…lamp… ?" plus `rm -rf /var/lib/products` plus "recovered 3 complete rows · 3 partial" (`SS\screenshot-1797509692171-271.jpg`). This is the memorable moment of the chapter.

- **[P1] The quiz premise contradicts the stage** *(verified)*. Step 3's commands can be pressed in any order. If you update the oak desk **before** pausing, the cache shows $199. Step 4 then asserts "The product page (served from the cache) says **$240**" while the cache visibly says $199 (`SS\screenshot-1797509515903-268.jpg`, `SS\screenshot-1797509544270-269.jpg`). **Proposal:** in `ch1Derived.js` step 3, make the update and insert commands depend on the pause (`disabled` until `!s.prop`, with a hint "pause the pipeline first"). Also generate step 4's body from state (`cache price` vs `source price`). Acceptance: no order of clicks lets the quiz text disagree with the stage.
- **[P1] Step 0 introduces seven terms in one card** (system of record, source of truth, cache, search index, analytics, derived data, pipeline). **Proposal:** split it. Step 0 covers the source on the left (dim the right column). Step 1 is a new `do` step, "Meet the copies", that highlights each copy as you click `$ show cache` / `$ show index` / `$ show analytics`, defining each in a one-line card caption. The current "Change a price" step then teaches pipelines. Acceptance: no info card defines more than three new terms.
- **[P2] Dead space in the source panel** (≈40% empty below 6 rows) and the analytics tile. **Proposal:** in `Ch1Stage.css`, let `.c1-src-body` distribute rows (`justify-content: space-evenly` or larger 15px rows) and make `.c1-stats b` 28px. Acceptance: no panel at 1568×779 has more than 25% unused height.
- **[P2] On phones the pipelines are hidden** (`.c1-fan { display:none }` under 900px), yet steps 1 and 3 are *about* the pipelines. **Proposal:** under 900px, render a horizontal "→ pipeline → (cache · index · stats)" strip with the same pulse and the paused tag. Acceptance: at 390px the "paused" state and the propagation pulse are visible.
- **[P2] Quizzes.** Both correct answers are the shortest options ("$199", 4 characters; "Only partly", 11 characters).

### 2.6 Lesson 1.3 `cloud-vs-self`: 7/10

**Keep:** the cost chart with "servers you own: 7", the idle hatch, the 24-hour cursor and the comparison table. The shell line "own 7 servers: $168 · cloud on demand: $295 → owning wins" is perfect (`SS\screenshot-1797509888778-276.jpg`). Prices in the copy match the meters ($1.00 / $1.90).

- **[P1] Semantic colour misuse.** "Cheaper today: own servers" is cyan (cyan = data in motion). "Idle server-hours 13" is amber (amber = disk/writes; this is a cost, so it should be rose). The classic server's CPU box is violet (violet = RAM). **Proposal:** in `Ch1CloudStage.jsx`/`Ch1Stage.css`:
  - Winner value → `--mint`, with the winning bill row's bar → mint.
  - Idle → `is-cost` (rose).
  - `.c1-box-cpu` → neutral (`--line-3` border, `--text-2`), with violet reserved for a "RAM" sub-box if needed.
  - Acceptance: every coloured value in 1.3 maps to the house palette.
- **[P2] The spectrum looks clickable on stage but isn't** *(verified)*. The panel subtitle says "pick a point on the spectrum" and the five stops look like tabs, but clicks do nothing. The real controls are five `$ 1. Write it yourself` buttons, which aren't commands at all. **Proposal:** make `.c1-spec-stop` real buttons wired to `db.pick(i)`, and drop the `$` actions for this step. Or keep the actions but relabel them `$ choose 1 · write it yourself`, and change the subtitle to "use the buttons on the right". Acceptance: the affordance and the behaviour match.
- **[P2] Filler.** `.c1-chart-empty` draws a dashed "ghost" steady-day line before any run (house rule: no ghost data). The "Your team's share 0%" gauge shows 0% before any choice (should be "—"). **Proposal:** remove the ghost polyline, keeping only "Run a day to see the bill". Render "—" in the gauge until `visited.length`. Acceptance: no simulated data appears before the first action.
- **[P2] The chart has no y-axis label.** **Proposal:** add "servers busy" at the top-left of `.c1-chart-plot`, plus tick labels 0 / 5 / 10. Acceptance: labelled axes.
- **[P3]** Step 3 "Is the cloud cheaper?" is a 4-paragraph info card defining capacity and server-hour, followed by the chart legend in prose. Move the legend sentences to the chart legend itself, which already exists.

### 2.7 Lesson 1.4 `one-node-or-many`: 6.5/10

**Keep:** three-region map. The crash state (rose server, ✕ per region, "nothing left to serve requests"). Residency fencing. The "unknown outcome" counter. The retry/idempotency quiz is the best question in the chapter.

- **[P1] 14 steps, with the last three being reading** (microservices, startup quiz, GDPR). Pacing collapses after the partition high point. **Proposal:** split into 1.4 "One machine or many?" (steps 0–9, ending on the retry quiz) and a short 1.5 "Microservices and the law" (3–4 steps). If 1.5 must stay in 1.4, move "Data about people" next to the residency step, where it connects to something you just did. **DECISION NEEDED** (course map change). Acceptance: no Ch1 lesson exceeds 12 steps, and no lesson ends with two info cards in a row.
- **[P1] Done title violates the house rule.** "Chapter 1, taken apart." → "You took Chapter 1 apart." (`ch1Distributed.js`).
- **[P2] Commands report success for no-ops** *(verified)*. `$ restart us-1` before any crash prints "us-1 is back online". **Proposal:** in `sim/ch1Nodes.js`, `restart` returns `false` and logs "us-1 is already running" when it's up. Disable restart buttons while the node is up. Acceptance: no command ever prints a state change that didn't happen.
- **[P2] The bottom ~45% of the map is empty, and flying requests are too sparse and small to "watch every request fail"** (`SS\screenshot-1797509909326-279.jpg`, `…-281.jpg`). **Proposal:** in `Ch1NodesStage.jsx`/CSS, move servers to the vertical centre of each column and users to the top third, and draw requests as 9px dots at ~4/s per region. On failure, leave a fading ✕ at the user cluster for 1.5 s, so failures accumulate visibly. Acceptance: in the crash step, at least 6 ✕ marks are visible at once.
- **[P2] The Europe 97 ms meter is amber.** Latency isn't a disk/write. Use neutral, with rose above the 60 ms "people notice" threshold, matching 1.1.
- **[P2] Quizzes.** Q2 and Q3 correct answers are the longest options. Q3 has two "Yes…" options and one "Probably not…", which is a structural tell.

---

## 3. Cross-cutting patterns

### 3.1 Stage and card must never disagree
Found in 1.1 (300 ms), 1.2 ($240 premise), 1.4 (restart no-op), and 1.1 (compare with a vanished trace). **Fix once:**
- Allow `body` to be a function `(state) => string` in `Lesson.jsx` (call `typeof step.body === 'function' ? step.body(db) : step.body`).
- Add `requires` on actions (`disabled` until a predicate holds, with `hint` text shown in `.cmd-k`).
- Add a dev-only assertion that logs when an action's `run` returns `false` but the shell printed a success line.

### 3.2 Colour and contrast tokens
- Raise `--text-3` to `#7d8fb0`.
- Add `--line-ui: #3d5f93` for control borders.
- Add a global `:focus-visible` ring.
- Audit "amber as warning" usages (`.meter.is-warn`, 1.1 "Last report took", 1.3 idle, 1.4 Europe). The palette has no "warning" hue, so warning should be rose (cost) or neutral.

### 3.3 Quiz construction tells
Across 11 Ch1 quizzes:
- The correct answer is **never option A** (positions: C, C, B, B, B, B, B, C, B, B, C).
- 4 of 11 have the correct answer as the **longest** option (1.1 Q2, Q3; 1.4 Q2, Q3), which breaks the house rule.
- 4 of 11 have it as the **shortest** (1.1 Q1, 1.2 Q1, Q2, 1.4 Q1), the reverse tell.
- Only 1.3 is clean.

**Fix:**
- Shuffle option order deterministically per lesson (seeded by `lesson.id + idx`) in `Lesson.jsx`.
- Add a build-time lint, `scripts/lint-quizzes.mjs`, that fails if the correct option is the strict longest **or** strict shortest, or if two distractors share an opening word the correct one lacks.
- Acceptance: the lint passes on all lessons, and A/B/C each hold the correct answer at least 25% of the time across the course.

### 3.4 Filler and empty states
The ghost grid (1.1), ghost line (1.3), and pre-action 0% gauge (1.3) all break "no filler". Empty states should be one sentence plus the action that fills them. The space goes to the parts that are live.

### 3.5 Commands as a selector
1.3's spectrum and 1.4's regions use `$` buttons as radio selectors. Reserve `$` for things the system *does*, and give selection steps a segmented control in the card (`role="radiogroup"`) or clickable stage elements.

---

## 4. Contrast measurements (computed)

| Pair | Ratio | Verdict |
|---|---|---|
| `--text-2` on ink-1 / card | 9.0 / 8.7 | pass |
| `--text-3` on ink-1 | 4.12 | **fail** (small text) |
| `--text-3` on card `#08101d` / cmd `#0a1628` / live chapter `#0a1a2c` | 3.96 / 3.77 / 3.65 | **fail** |
| `--cyan-dim` on ink-1 / cmd | 4.97 / 4.55 | pass, but marginal on `#0a1a2c` (4.40, fail) |
| `--line-3` (control borders) on cmd | 2.04 | **fail** 1.4.11 |
| `--line-2` (option borders) on card | 1.51 | **fail** 1.4.11 |
| `#031016` on `--cyan` (primary label) | 15.6 | pass |
| `--rose` on ink-1 | 6.8 | pass |

Keyboard: the tab order on Home is logical (Start → jump link → map rows). In the player it is Back → help → commands → Continue. The defects are focus loss on step change, an invisible ring, and the Enter conflict (above). Escape works only in the tour.

Viewports: 1568×779 was checked live. 1280×720 and 390×844 could not be rendered (shared window locked at ≥1707 px wide by another session). From the CSS at ≤900px:
- The stage is `62dvh` over the card, so on a 844px phone the card starts at ~520px and Continue is below the fold on every step. Pin `.card-foot` (sticky, see §2.2).
- `.tb-title` is hidden, so the lesson name disappears. Keep `.tb-num` visible.
- 1.2 pipelines are hidden (see §2.5).
- `.tb-help` is 26×26, below the 44×44 target. Pad its hit area to 44 with a pseudo-element.

Please re-run the 390×844 and 1280×720 passes alone before shipping batch B.

---

## 5. Proposal for the builder (ship in order)

**Batch A: unblock (ship today)**
1. Fix the Home → Lesson blank screen. Files: `src/home/Home.jsx` (`useIsPresent` guard on `LiveLog`), `src/App.jsx` (`mode="popLayout"` or a non-blocking crossfade). Accept: 10/10 opens from Start and from map rows, no blank frame longer than 400 ms. Also re-test the GitHub Pages "doesn't open first time" report against this fix.
2. Enter-key semantics. File: `src/lesson/Lesson.jsx` keydown handler. Also remove `↵` from `.cmd-k`. Accept: as in §2.2.

**Batch B: shared player and tokens**
3. Contrast tokens (`--text-3`, `--line-ui`) and a global `:focus-visible` ring. Files: `src/index.css`, `src/lesson/Lesson.css`, `src/stage/Stage.css`, `src/home/Home.css`. Accept: zero axe contrast or focus-visible failures on `/` and `?lesson=oltp-olap`.
4. Focus management and live regions on step change. File: `Lesson.jsx`. Accept: NVDA announces each new step title.
5. Command states (used / busy / available) and quiz "tried" memory. Files: `Lesson.jsx`, `Lesson.css`.
6. Card foot placement (sticky, close to content) and done-screen hierarchy (primary first, Enter = next). Files: `Lesson.jsx`, `Lesson.css`.
7. Fixed-height shell, so the stage doesn't reflow. File: `src/stage/Stage.css`.
8. State-aware copy: `body(state)` support, `requires` on actions, and a dev assertion for false success. File: `Lesson.jsx` (+ lesson files using it).
9. Quiz shuffle plus `scripts/lint-quizzes.mjs`. Files: `Lesson.jsx`, new script, `package.json` `"lint:quiz"`.
10. Reduced motion: no `Burst`, no blur transitions, static strain state. Files: `Lesson.jsx`, `Ch1Stage.css`.
11. Background perf: static grid cached, packets at 30 fps, paused in lessons; no `backdrop-filter` over the animated canvas. Files: `BlueprintBG.jsx`, `Lesson.css`. Accept: 60 fps single-tab trace.

**Batch C: tour → coach marks**
12. Contextual tips (stage/shell/meters on open; commands on the first `do` step; goal on the first tick). The backdrop advances rather than dismissing, and the last-stop button is ghost. Fix the copy. Files: `src/lesson/Tour.jsx`, `tourSeen.js`, `Lesson.jsx`. Accept: no tip references an absent element.
13. Remove the 1.1 "How this course works" step and fold its trade-off line into "Meet the shop". File: `src/lessons/ch1OltpOlap.js`.

**Batch D: Home**
14. Sticky arc side and a visible numeral. Progress on the map (chapter fraction, mint hairline, ✓ rows). Durations on rows. One "start" per chapter. Opacity-free reveal. Sentence-case pills. Fix the CTA double colon. Files: `src/home/Home.jsx`, `Home.css`.

**Batch E: per lesson**
15. **1.1:** delete the ghost grid; move the analyst strip out of the warehouse; add a persisted previous-run trace; replace "300 ms" with a real value; hold the learner hit for 1.2 s and tag it "you"; mark post-snapshot orders; expand "CRM"; rebalance Q1–Q3. Files: `ch1OltpOlap.js`, `Ch1WorkloadStage.jsx`, `sim/ch1Workload.js`, `Ch1Stage.css`.
16. **1.2:** gate the drift commands on pause; make the step 4 premise state-derived; split step 0 into a "Meet the copies" `do` step; fill dead panel space; add a mobile pipeline strip; rebalance Q1–Q2. Files: `ch1Derived.js`, `Ch1DerivedStage.jsx`, `Ch1Stage.css`.
17. **1.3:** fix semantic colours (mint winner, rose idle, neutral CPU); make spectrum stops clickable or fix the subtitle; remove the ghost line and the 0% pre-state; add a y-axis label; move legend prose into the legend. Files: `ch1Cloud.js`, `Ch1CloudStage.jsx`, `Ch1Stage.css`.
18. **1.4:** fix the done title to "You took Chapter 1 apart."; make restart refuse when up; re-layout the map and add persistent ✕ marks; make latency colours neutral or rose; rebalance Q2–Q3. **DECISION NEEDED:** split into 1.4 + 1.5 (microservices and the law). Files: `ch1Distributed.js`, `sim/ch1Nodes.js`, `Ch1NodesStage.jsx`, `course.js` (if split).

---

## 6. Rules I'd change

- **"Meters show — until the first event."** Clarify it as "until the first *learner* event". In 1.1 and 1.4 the ambient traffic is the point: a calm 5 ms *before* you act is the baseline that makes the spike legible. Keep ambient meters live, and label the baseline ("baseline 5 ms") so the rule's intent (no fake numbers) holds.
- **Add a rule: "Warning is not a colour."** The palette has no warning hue, and amber keeps drifting into that role. Write it down: thresholds go rose; everything else stays neutral.
- **Add a rule: "Correct answers are neither the longest nor the shortest, and their position is shuffled."** The current rule only covers half of the tell.
