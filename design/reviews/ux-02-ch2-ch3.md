# UX review 02: Chapter 2 and Chapter 3 lessons

Reviewer: Mira (principal product designer) · Scope: lessons 2.1–2.4 and 3.1–3.4, walked step by step as a learner on the dev server (`localhost:5180`) at 1568×779 (screenshot frame). I also checked 1280×720 and 390-wide by loading lessons inside sized iframes, because `resize_window` had no effect on the maximized window. The home page, the player shell and Chapter 1 belong to review 01. I flag player-level issues here only where a Chapter 2 or 3 stage behaves differently.

Screenshot paths are in `C:\Users\jaswa\AppData\Local\Temp\claude-chrome-screenshots-hC0Iaz\`. Below I cite each one by its numeric suffix, for example `…-319.jpg` = `screenshot-1797511709269-319.jpg`. The full filenames are in the index at the end.

Coverage notes:
- I walked every step of 2.1, 2.2, 2.3, 3.1 and 3.3 in order (3.3's last three steps were checked from code).
- 2.4: I walked steps 0–5 live. Steps 6–11 are a quiz, three info cards, a quiz and the done screen, so I read them from the card text and the script.
- 3.2: steps 0–4 live, plus 5 and 6 opened directly. The quiz at step 7 was read from code.
- 3.4: steps 0–4 and 6 live. Steps 5, 7 and 8 were read from code.
- The Chrome renderer stalled for long periods during the session (screenshots and clicks timed out, even on a static SVG). It hit every tab, so I can't pin it on one lesson. See C11.

---

## 1. Verdict

**Overall: 7/10.** Craft 7, clarity 6.5, learning design 7.5.

The core idea works. In almost every lesson there's a moment where the stage makes a concept click better than prose could:
- the sorted percentile bars snapping into a curve (2.2)
- two million copies draining out of the queue (2.1)
- the single load balancer going red (2.3)
- rows vs documents lighting up side by side (3.1)
- the "impossible things" a wrong-order replay produces (3.3)
- one index turning a million-row scan into 50,000 fetches (3.4)

Those moments are Apple-grade. What lets them down is everything around them.

The three things that hold Chapters 2–3 back most:

1. **The stage often doesn't show the thing the step is about.** Steps name a concept that the stage never draws:
   - "Block A is unavailable": down disks drop their block labels (2.3).
   - "Both load balancers share one power strip": the strip is 9.5px text inside a card (2.3).
   - "The line never empties": there's no queue drawn (2.4).
   - "Uses an index": no index is ever drawn (3.1, 3.4).
   - "Rules, shown on the right": the right panel shows the previous query until you press the button (3.2).
   - "Watch each rating land in its cell": nothing travels (3.4).

   State also goes stale between steps: a red "failing" lamp after everything was repaired, an old spiky chart under "the pauses are gone", rename meters during a search. These contradict the card.
2. **Answers leak before the learner works for them.**
   - Cards narrate the result before the action ("The Faults meter goes up. The Failures meter doesn't move", "it took just 2 reads", "costs more than twice as much").
   - The fix button is on screen before the weakness is found (2.3 chaos).
   - The puzzle's answer is the first button (2.3 hunt).
   - The shell prints the next quiz's answer (3.2: "missed teo: lives 3 hops away").
   - In **6 of 10 Chapter 2 quizzes the correct option is the longest**, which breaks a house rule.
3. **Layout robustness.**
   - At 390px wide, the 2.1, 2.3 and 3.2 stages collapse into an unreadable strip (P0).
   - At 1280px the 3.2 query pattern is clipped exactly at the `*` the card asks you to look at, and the 2.1 follower counts are cut off.
   - In every Ch2/Ch3 stage, the shell grows as you act, which shrinks the stage and makes it jump.

---

## 2. Lesson by lesson

### 2.1 Fan-out: pay when you post, or when you read? · 7.5/10

**Keep.** The cast of twelve plus nova, the posts table, and three meters that map one-to-one to the trade-off (copies per post, reads per open, queue backlog). The nova moment is the best in the chapter: 2,000,000 in rose, a draining bar, chips arriving in mailboxes "at random points" (`…-102.jpg`, `…-103.jpg`). The mixed-mode result ("1 read of the stored timeline + 1 read of the celebrity shelf · 18 ms") lands the idea exactly.

Findings:

- **[P0] The stage collapses at 390px.** Where: all steps. The "Who sees whose posts" panel shrinks to its header and no people are visible (`…-319.jpg`, left pane). Principle: the stage *is* the lesson, and a phone learner gets nothing. **Proposal:** in `src/stage/Ch2Stage.css` `@media (max-width: 900px)`, give the timeline grid a floor: `.c2-tl-top { grid-template-rows: minmax(360px, auto) auto; }`, set `.c2-tl` to `min-height: 360px`, and switch the people grid to `grid-template-columns: repeat(3, 1fr)` with 4 rows. Let `.lesson-stage` scroll vertically on phones (`overflow-y: auto`), not clip. **Done when** all 12 people, nova and the posts table are visible and tappable at 390×844.
- **[P1] Follower counts truncate at 1280px and are hidden under 900px.** Where: person cards, `.c2-person-h small` (`ellipsis`, and `display:none` at ≤900px) (`…-322.jpg`). The step-1 text depends on "kai follows ten accounts" and step 4 on "ana, who has the most followers". Principle: data the text relies on must never be the thing that's cut. **Proposal:** split the line into two rows in `Ch2TimelineStage.jsx:47`: `<small>follows {n}</small><small>{m} follower{m===1?'':'s'}</small>`. Remove the `display:none` at 900px and use 10px with no ellipsis. **Done when** every card shows both numbers in full at 1280×720 and 390×844.
- **[P1] Reads aren't attributed.** Where: step 1, "open kai's timeline" (`…-68.jpg`). The meter jumps to 10, but the stage never shows *which* ten accounts were read. Kai's card just glows. The lesson's central cost goes unseen. **Proposal:** in `Ch2TimelineStage.jsx`, during `load(name)` light the outline of each followed card in sequence (cyan, about 60ms stagger) and draw a short cyan tick from each to the Home timeline panel. Reuse the existing read-packet animation, aimed at the followed cards. **Done when** opening kai's timeline visibly touches exactly 10 cards (nova included) before the panel fills.
- **[P1] Fan-out is named but never drawn.** Where: step 4 "Fan-out and materialized timelines", `stage: { pin: 'ana' }` (`…-92.jpg`). Only the meter changes. **Proposal:** when `show.pin` is set, draw 7 amber hairlines from ana's card to her followers' cards (use `followersOf('ana')`) and badge each follower's mailbox chip. **Done when** step 4 shows ana's 7 outgoing lines and the count matches the "Copies made by ana's post: 7" meter.
- **[P2] The legend is covered by the selected card's glow.** Where: step 7 onward, `.c2-legend` (absolute, bottom-right) under lea's card (`…-112.png`). **Proposal:** move the legend into the panel header (`.panel-h`, right side, replacing the "build on read" label, which can move into the legend line), or give `.c2-grid` `padding-bottom: 22px`. **Done when** no card state overlaps the legend.
- **[P2] The stale timeline panel survives a mode switch.** Where: step 3, after "switch to copy-on-post", the right panel still shows kai's *pull-mode* timeline ("10 reads, 66 ms") (`…-83.jpg`). **Proposal:** `setMode()` in `src/sim/ch2Timeline.js` should clear `opened`, so the panel returns to its empty state with the new mode's hint. **Done when** switching modes empties the Home timeline panel.
- **[P2] The card spoils its own result.** Where: step 7, "and it took just **2 reads**". **Proposal:** rewrite the body as "…Then open anyone's timeline. How many reads did it take?" and add a `doneText` line shown under the goal once it's met ("2 reads: the stored timeline and the shelf"). See C4. **Done when** the number first appears on the meter, not in the card.
- **[P2] nova's post is written twice.** Where: hybrid mode (`…-112.png`). "Celebrity shelf #7 nova" *and* "Posts table #7 nova" both list it, and the meter says "plus 1 write to the posts table" while the shell says "stored on the celebrity shelf, copied nowhere". Is it one write or two? **Proposal:** show the shelf as a *view* over the posts table (an indented sub-list labelled "celebrity posts (read from the posts table)"), or make the shell say "1 write to the posts table, tagged celebrity". **Done when** the shell, the meter and the stage agree on the count.
- **[P2] Grammar: "1 followers".** Where: jon, kai, lea (`…-52.jpg`). Fixed by the pluralisation in the P1 above.
- **[P2] The shell's first line is clipped mid-row.** Where: `.term-b` (`justify-content: flex-end; overflow: hidden`) (`…-112.png`). See C1.
- **[P2] Two quizzes break the "never the longest" rule.** Step 6: correct option is 68 characters against 55 and 42. Step 8: 37 against 18 and 30. **Proposal** (`src/lessons/ch2Timelines.js`):
  - Step 6: shorten the correct option to "Store celebrity posts apart; merge them on read" (47). Lengthen A to "Skip copying to some followers so the delivery queue stays short" (63).
  - Step 8: correct option becomes "Copy on post" (12). Distractors: "Build on read: it's simpler" and "The mixed approach, to be safe".

  **Done when** the lint in C5 passes.
- **[P3] The empty-state hint advertises a command that doesn't exist.** Step 0's Home timeline panel says "`$ open ana`, or click any card", but no step offers "open ana". See C3.

### 2.2 Percentiles: the slow requests are the ones that matter · 8.5/10

**Keep.** The best lesson in my scope. "Line them up" is a perfect cause-and-effect animation (`…-134.jpg`, `…-135.png`). Pauses flip the tail to rose while the median barely moves (`…-144.jpg`). The 1/10/50-call page experiment lands tail amplification without a formula (`…-173.jpg`). The axes are labelled, the meters are relevant, the pacing is right.

Findings:

- **[P1] The step after the pauses contradicts its chart.** Where: step 6 "Make the server busier" says "The pauses are gone", but the chart still shows the previous rose-tailed spike data with p99 1518 ms (`…-154.jpg`). **Proposal:** in `src/lessons/ch2Percentiles.js` step 6 `enter`, also call `db.clearBars()` (add it to `src/sim/ch2Latency.js`: empty `reqs` and keep `sorted`). The chart then shows its empty state, "`$ send 100 requests` at 30% busy". **Done when** step 6 opens on an empty chart and the meters show "—".
- **[P1] "Which number jumps?" needs memory, not eyes.** Where: step 3. The learner has to remember that the average was 121 before the pauses and is 173 now. **Proposal:** add a `prev` sub-line to the meters. In `Ch2LatencyStage.jsx` Meters, keep the values from the last batch before `setSpikes(true)` in the store (`baseline`), and render `meter-s` as "was 121 ms" with a ↑ in rose when the change is above 20%. Generalise it as C8. **Done when** after step 3 the average and p99 meters each show their pre-pause value and the median shows a change under 10%.
- **[P2] The quiz numbers don't match the learner's numbers.**
  - Step 4 asks about "average 160 ms, median 95 ms, p99 1,400 ms" while the stage beside it shows 173 / 106 / 1518. Similar-but-different numbers make the learner doubt the stage.
  - Step 9 says "roughly **40%**" while the meter shows whatever the random run gave (38% in my run).

  **Proposal:** make `body` a function of state where the player allows it (`body: (s) => …`), and quote the learner's own medians. Or use clearly different round numbers ("average 300 ms, median 80 ms, p99 2 s") so it reads as a different dashboard. For step 9, say "you just measured about {pct}%". **Done when** no quiz number sits within 25% of a live meter without being that meter.
- **[P2] The shell says "median" before median is defined.** Where: step 1 shell, "average 121 ms · median 112 ms · slowest 346 ms" (`…-129.jpg`), while the median meter still says "explained next". **Proposal:** in `ch2Latency.js` `send()`, print only `average … · slowest …` until `sorted` has been true once. **Done when** the word "median" first appears on step 2.
- **[P2] p99 uses two colours.** The p99 rule line is rose, but the p99 meter number is amber at 346 and rose at 1518 (`…-134.jpg` vs `…-144.jpg`). Amber means disk/writes here. **Proposal:** the p99 meter uses `is-cost` (rose) only above the 1 s marker, and is neutral `--text` otherwise. Never amber. **Done when** amber doesn't appear in this lesson outside "send" (a write-ish action) and the busy marker.
- **[P2] The spiral and the SLO are told, not shown.**
  - Step 7 ("When waiting makes it worse") resets the load to 30%, so the dot drops back to the flat part of the curve while the text says "near full, things spiral" (`…-157.jpg` vs the step-7 capture). Swap the order: call `setLoad(0.3)` in step 8's `enter`, not step 7's, so the dot stays at 95% during the spiral text.
  - Step 10 (SLO): draw the SLO as two horizontal target lines on the chart ("p50 target 200 ms", "p99 target 1 s") via `stage: { slo: true }`, so "objective" has a picture.

  **Done when** step 7 shows the dot at the top of the curve and step 10 shows labelled target lines.
- **[P3] "The tail" has no bracket.** Step 5 could bracket the right 5% of the sorted bars with a label "the tail · slowest 5" and mark p95.
- **[P3] Numeral formatting is inconsistent.** Meters show "1623 ms" and "7201" while cards show "1,400 ms". Use `toLocaleString('en-US')` on all meters, or switch to seconds above 1000 ms ("1.6 s").

### 2.3 Fault tolerance: break it on purpose · 7/10

**Keep.** The topology reads instantly (users → load balancers → app servers → disks with blocks). Red ✕ packets at the failing part are a clear failure signal (`…-198.jpg`). Planting "power strip 1" on lb-1 before chaos is good foreshadowing (`…-207.jpg`). Chaos is genuinely exciting to watch.

Findings:

- **[P0] The diagram is unusable at 390px.** The service diagram is squeezed into a strip about 20px tall with overlapping nodes (`…-319.jpg`, middle pane). The 900px media query also hides `.c2-part small`, which carries "power strip 1", the clue the chaos step depends on. **Proposal:** at ≤900px, lay the four columns out vertically (users → LB row → app row → disk row) with `min-height: 420px` in `.c2-svc`. Keep `.c2-power` visible (10px). **Done when** all parts, their states and their power strips are legible and tappable at 390×844.
- **[P1] The canary comparison is invisible.** Where: step 8. After the all-at-once outage, the rolling 40-request window keeps the lamp red ("below target") and the success meter at 45–63% *during the canary push* (`…-240.jpg`, `…-241.jpg`). To a learner, the canary looks just as bad as pushing everywhere. Separately, the canary's failing moment on a1 lasted under 1.5 s and I missed it. **Proposal:**
  1. `rollback()` in `src/sim/ch2Faults.js` clears `recent` (the window), so the lamp is green before the second try.
  2. Add a per-rollout tally to the meters on this step: "Errors in this rollout: everywhere 31 · canary 2". Show it as a small two-bar comparison in the third meter (`stage: { rollout: true }`).
  3. Hold the canary failure for at least 2.5 s before the automatic rollback, with a "canary check: failing → rolling back" banner (amber, one glow).

  **Done when** the step ends with an on-stage, side-by-side count where canary errors are at most 20% of everywhere errors, and the lamp stays green for the canary run.
- **[P1] "Unavailable, not lost" is never drawn.** Where: step 4 (`…-211.jpg`) and step 1 (`…-190.jpg`). When a disk goes down its card replaces "blocks A + B" with "down", so the learner can't see where block A lived or that it's unreachable. **Proposal:** in `Ch2FaultsStage.jsx`, keep block labels on down disks, dimmed with `text-decoration: line-through`. Add a per-block status row under the disks column: `A B C D` chips, each mint (2 copies up), amber (1 copy up) or rose "unreachable" (0 up). **Done when** breaking d1+d2 turns block A rose "unreachable" while d1/d2 still visibly hold A.
- **[P1] Stale lamp after repair.** Where: steps 3, 5 and 9 open with "repairAll()" but inherit a red lamp and 55–78% success (`…-195.jpg`, step 5 capture). **Proposal:** `repairAll()` resets `recent` when called from a step `enter` (add `repairAll({ fresh: true })`). **Done when** every step that opens with everything repaired shows a green lamp.
- **[P1] The fix button gives the answer away.** Where: step 6 shows "plug lb-2 into its own power strip" before chaos has found anything, and the card says "Watch the load balancers". **Proposal:** add `hidden: (s) => !s.powerFound` support to actions in `Lesson.jsx` (filter `step.actions` by `a.hidden?.(db)`). Use it on the fix action, and drop "Watch the load balancers" from the body. **Done when** the fix appears only after chaos has cut power strip 1.
- **[P1] The hunt's answer is the first button.** Where: step 2, actions ordered "break a load balancer / app server / disk". The diagram also shows only one LB. **Proposal:** order the buttons disk, app server, load balancer, and remove the buttons altogether, so the step says "click parts on the stage". Clicking already works and turns this into real exploration. **Done when** the step's only action is "repair everything" and the goal still detects the SPOF.
- **[P2] The power strip isn't a thing on the stage.** Where: step 6/7 (`…-223.jpg`). The shared cause is 9.5px text. **Proposal:** draw a small "power strip 1" bar under the LB column with two cords to lb-1 and lb-2. When chaos cuts it, the bar and both cords go rose. After the fix, lb-2's cord reroutes to a second bar. **Done when** the cut visibly takes out both LBs through one drawn object.
- **[P2] No progress on time-based goals.** Where: step 6 goal "survive 3 more random faults". It took about 30 s with no feedback. **Proposal:** make `goalText` accept a function: `goalText: (s) => \`Fix the weakness, then survive 3 more random faults (${Math.min(3, s.chaosKillsAfterFix)}/3)\``. **Done when** the goal shows a live counter.
- **[P2] Quiz: correct option is the longest.** Step 9: 65 characters against 45 and 56. **Proposal:** correct option becomes "Review it without blame; fix what let it spread" (47). Lengthen B: "Have everyone test every config change by hand before pushing it" (64).
- **[P2] Spoiler in the step-1 card.** "The **Faults** meter goes up. The **Failures** meter doesn't move." becomes "Watch the **Faults** and **Failures** meters. Which one moves?" See C4.
- **[P3] The truncated shell line hides the key outcome.** The canary check line "…rollout stopped, a1 rolled back, a2 and a3 …" is ellipsized (`…-241.jpg`). Fixed by C1's wrap.

### 2.4 Scalability: what happens when the load doubles? · 6/10

**Keep.** The response-time chart that stretches its axis so the capacity wall stays on screen. Cores filling up rose when overloaded. The cost-per-100 req/s meter, which is exactly the right normalised number. The scale-out payoff ($121 against $250) (`…-270.jpg`).

Findings:

- **[P1] The chart wastes 85% of its width.** Where: steps 0–3 (`…-253.png`). The x-axis is linear from 0 to 1,100 req/s, so the whole curve and the ×1/×2/×4 marks crowd into the left sixth. "capacity 100/s" collides with the "300 ms" y label, ×2 has no label, and there's no axis title. **Proposal:** in `Ch2ScaleStage.jsx` `Chart`, use a log₂ x-scale over the traffic multiples: `x = (rps) => (Math.log2(rps / BASE) + 1) / (Math.log2(XMAX / BASE) + 1) * W`. Label all five ticks (`LABELS = MULTS`). Add an x title "traffic (× today)". Offset `.c2-ch-wl` to `top: 14px` so it clears the y label. **Done when** the ×1–×16 ticks are evenly spaced, the curve occupies at least 50% of the width at every step, and no labels overlap.
- **[P1] "The line never empties" has no line.** Where: steps 1–3. The hardware panel is about 80% dead space (`…-257.jpg`, `…-265.jpg`), and the overload state is one rose sentence. **Proposal:** in the hardware panel's empty area, draw the request queue as a row of small cyan dots that grows while `util ≥ 1` (cap at 40, then "+N" in rose), and drains when capacity exceeds load. This is the same waiting-in-line metaphor as 2.2, now visible. **Done when** doubling past capacity shows a growing queue, and buying enough capacity drains it within about 1 s.
- **[P1] The key comparison needs memory.** Where: step 5 quiz, "Small machines handled 16× for less money than the biggest machine charged". The $250 from the largest machine is gone from the screen. **Proposal:** keep `upCostAt16` in `src/sim/ch2Scale.js` and show it in the cost meter's sub-line while scaling out: "$121 /mo · largest machine was $250". **Done when** at the scale-out goal the cost meter shows both numbers.
- **[P1] Done headline breaks the house rule.** "Chapter 2, taken apart." must start "You …". **Proposal:** "You finished Chapter 2: load, latency, faults and growth." (or "You took Chapter 2 apart."). Same fix needed for 3.4.
- **[P1] Three quizzes have the correct option longest.** 70 against 49 and 45; 38 against 32 and 34; 64 against 59 and 43. **Proposal** (`src/lessons/ch2Scaling.js`):
  - Step 5: correct "The data must be split, and machines talk over a network" (55). Distractor A: "Small machines cost more for every request they handle" (54). Distractor C: "A single load balancer can only spread traffic over a few machines" (66).
  - Step 6: correct "No: the shape differs" (21).
  - Step 10: correct "Run both, shift traffic in steps, keep a way back" (49). Distractor C: "Wait until the old database actually breaks, then move quickly" (62).
- **[P2] Ghost machines break the no-filler rule.** `Ch2ScaleStage.jsx:50` renders up to 4 dashed `.c2-node.is-ghost` placeholders (`…-267.jpg`, `…-270.jpg`). **Proposal:** delete that line and the `.c2-node.is-ghost` rule. **Done when** only real machines render.
- **[P2] "CPU" chip.** Chips are reserved for the storage medium. **Proposal:** remove the chip from the `.c2-hw` header and keep "One machine · small, 4 cores".
- **[P2] The ceiling is only in the shell.** At the largest size, "this is the largest machine for sale" is printed in the shell while the button stays enabled. **Proposal:** add `disabled: (s) => s.mode === 'up' && s.size === SIZES.length - 1` support to actions (same mechanism as `hidden`), and stamp the machine box with a rose "largest for sale" tag. **Done when** the button shows the disabled state and the stage says why.
- **[P2] Five text-only steps end the lesson.** Steps 6–10 (quiz, three info cards, quiz) leave the stage frozen at the scale-out state. Info cards about operability, simplicity and evolvability with a static chart feel like a lecture after a lab. **Proposal:** merge steps 8–9 into one card. Give 7 ("No magic scaling sauce") a stage: two side-by-side load shapes for the A/B quiz (100k × 1 KB vs 3/min × 2 GB, drawn as many thin bars vs three fat ones). See "Rules I'd change". **Done when** no more than two consecutive steps leave the stage unchanged.
- **[P2] Spoiler in the step-3 card.** "Each size up costs **more than twice as much**…there's no bigger machine" should become "Watch the cost per 100 req/s as you go up. Is there a limit?" See C4.

### 3.1 Documents vs tables: one recipe site, two shapes · 8/10

**Keep.** One dataset in two shapes side by side is the clearest data-model comparison I've seen. The rename step makes normalisation visceral: one amber row on the left, five amber documents on the right (`…-280.jpg`). "125,000 docs" is a good extrapolation meter. The tomato search's rose "opened for nothing" outlines are right.

Findings:

- **[P1] The index is used but never shown.** Where: step 6 card says "the tables side jumps straight to the tomato rows using an index (more on that in a moment)", and step 7's correct answer is "(an index)". Nothing on stage is an index. **Proposal:** in `Ch3DocsStage.jsx`, when `query` runs, show a small panel above `recipe_ingredients`: "index on ingredient: tomato → 1, 4, 6". It's cyan (data in motion / the index) and lights before the 3 rows. **Done when** the tomato search lights an index entry first, then the matching link rows.
- **[P2] Quiz answer primed by vocabulary.** Step 7's correct option ends "(an index)", the word the previous card just used. **Proposal:** drop "(an index)" from the option, and let the explanation name it. All three options are about 60–80 characters, so length is fine.
- **[P2] Read order is invisible.** Step 1 lights 10 rows, but not in an order the learner can follow (recipe → cook → link → ingredient). **Proposal:** add tiny cyan order badges (1–10) to rows as they're read, like 3.2's round badges. **Done when** the badges show the join order and their count matches the "10 rows" meter.
- **[P2] Stale third meter.** During the tomato search the third meter still shows the rename's "125,000 docs rewritten" (`…-283.jpg`). **Proposal:** for `query` mode, the third meter becomes "At 200,000 recipes: documents opened per search: 200,000 · rows read: 3 + index". Or hide it (`—`) until relevant. **Done when** every meter on step 6 is about the search.
- **[P2] "Miss one" is told, not tried.** Step 4 says "Miss one, and two recipes disagree". **Proposal:** add an optional action "rename, but miss one document" (rose) that leaves one doc saying "garlic", with a rose "inconsistent" flag on it. **Done when** the learner can see the inconsistency on stage.
- **[P2] Dead space and micro-type in the tables panel.** There's a band of empty space between the tables and `recipe_ingredients` (`…-274.png`; `align-content: space-between` in `.c3-tables`). The link pairs are 10px `text-3` (3.5:1). **Proposal:** `align-content: start` with `gap: 14px`. Pairs at 11px `--text-2`. **Done when** no empty band exceeds 40px and the pairs pass 4.5:1.
- **[P3] Documents never close their braces.** `{ "Shakshuka"` with no closing `}`. Add a closing `}` line in `.c3-doc` (`text-3`).

### 3.2 Graph models: follow the edges · 6.5/10

**Keep.** The ragged hierarchy (Faro sits one level deeper) is a smart, honest motivator for variable-length paths. Round badges on vertices are an elegant way to show breadth-first expansion. The dashed rose ring on teo is a good "you missed this" mark. Three query styles answering one question is strong structure.

Findings:

- **[P0] The `*` the step talks about is clipped.** Where: step 1, "In the pattern on the right, the `*` after 'within' means…". The `.c3-code` pre in the 300px query column clips the pattern to "(person) -[lives in]→ (place) -[within]→" (measured `scrollWidth 364 > clientWidth 273` at a 1707px viewport) (`…-290.jpg`). The `*` and "(Portugal)" are invisible. The recursive SQL is clipped the same way (`…-293.png`). **Proposal:** in `Ch3Stage.css`, make `.c3-query .c3-code { white-space: pre-wrap; overflow-wrap: anywhere; }`. In `ch3Graph.js`, break the pattern onto lines: `(person)\n  -[lives in]-> (place)\n  -[within]->* (Portugal)`. Highlight the `*` in cyan with a `<b>` span. Widen `.c3-gq` to `minmax(0,1fr) 340px`. **Done when** the full pattern and the full SQL are visible without scrolling at 1280×720, and the `*` is visually distinct.
- **[P0] The stage collapses at 390px.** The graph collapses to one row of overlapping vertices (`…-319.jpg`, right pane), because `.c3-graph-b` is `flex:1` with absolute children and no min-height in the single-column layout. **Proposal:** at ≤900px set `.c3-graph-b { min-height: 380px; }` and scale vertex padding down. **Done when** the tree is legible at 390×844.
- **[P1] "Rules, shown on the right" aren't on the right.** Where: step 4 "Derive new facts". Until the first press, the right panel still shows the step-1 empty state "`$ who lives in Portugal?` Run a query and its pattern appears here" (`…-294.jpg`, `…-320.jpg`). The meters still say "Hops walked / Places visited". **Proposal:** step 4's `enter` sets `mode: 'rules', query: { label: 'Rules', text: RULES_TEXT }, rounds: []` (add `db.showRules()` in `ch3Graph.js`). The meters switch to "Rounds to fixpoint / New facts per round / Inside facts derived" with "—". **Done when** the two rules are on screen before the first click.
- **[P1] The data is a tree, which undercuts the lesson.** The opening card says "everything links to everything", but every vertex has exactly one parent and every person one city. A document could store this. **Proposal:** add one cross-link that a tree can't hold, such as a `born in` edge from teo to Osaka, or a `borders` edge Portugal–Spain. Have the step-0 card point at it ("teo was born in Osaka but lives in Faro: two parents, so this isn't a tree"). This also sets up the family-tree quiz ("people have two parents"). **Done when** the step-0 graph has at least one vertex with two incoming or outgoing edges of different types.
- **[P1] The quiz answer is printed before the quiz.**
  - The shell after the two-hop run says "missed teo: lives 3 hops away".
  - The card says "*directly* within Portugal".
  - Step 2 then asks why teo was missed.

  **Proposal:** shell prints only "→ rin, ola · 2 found". The rose ring stays (it shows *that* teo was missed, not *why*). Remove the italics on *directly*. **Done when** nothing on screen states the depth before step 2's answer.
- **[P2] Meters don't follow the mode.** On the triples step (6) the meters read "Hops walked — no query run yet" (`…-295.jpg`). **Proposal:** for `triples`, show "Triples: 15 · one per edge or property · same graph". **Done when** every step's meters describe its own panel.
- **[P2] Triples aren't connected to the graph.** **Proposal:** hovering or focusing a triple lights its edge or vertex on the graph (cyan outline). Make the rows `tabIndex=0`.
- **[P2] Edge types appear only in a 10px legend.** Label one edge of each type inline (mid-edge "within", "lives in", 9px `text-2` on an ink pill), and keep the legend.
- **[P2] Micro-type contrast.** Vertex kinds ("country", "city") are 9px `text-3` (3.5:1 on `--cell`). The legend is 10px `text-3`. See C7.

### 3.3 Event sourcing: store what happened, not what is · 8/10

**Keep.**
- The log/view split, with the DISK chip on the log (the correct chip use).
- Amber glow walking the log during replay (`…-302.jpg`).
- The unplanned "rides per rider" view, including yesterday's ride (`…-306.jpg`).
- Rose "impossible" bikes plus the third meter on the shuffled replay (`…-307.jpg`).
- The refused command with "no event written" (`…-308.jpg`).

This is the most conceptually complete stage in the chapter.

Findings:

- **[P1] "Catching up" is too subtle to be a cost the learner saw.** The step-7 card says "you saw the dock view say 'catching up' after each command". It's a 10.5px header label that flashes amber for a moment. I didn't see it in four commands. **Proposal:** while `lagging`, dim the dock view to 55% opacity and show a 2px amber progress line across the top of `.c3-view` for the lag duration (at least 600 ms). Keep the label. **Done when** a first-time learner can name the lag after step 2.
- **[P2] Count mismatch.** The shuffled replay lists 2 problems (`view.problems.slice(0, 2)`) while the meter says 3 (`…-307.jpg`). **Proposal:** show all problems (cap at 4 and print "+N more"), or make the meter text "3 (2 shown)". **Done when** the listed count equals the meter or says how many are hidden.
- **[P2] The wrong order isn't shown in the log.** During "replay in the wrong order", the log still lists events in canonical order, so the learner can't see *what* was swapped. **Proposal:** during a shuffled replay, render the log in the applied order with the swapped pairs marked by a small rose ⇅ between them. **Done when** the swapped rent/return pairs are visible during the replay.
- **[P2] "Delete the view" never shows an empty view.** **Proposal:** at the start of `replay('docks','log')`, clear the dock view to its empty state for about 400 ms ("view deleted") before rebuilding. **Done when** the learner sees the empty view before it refills.
- **[P2] Example mismatch.** The card says "like 'bike 3 rented by teo'". The seeded log says "bike 3 rented by rin" (`…-298.jpg`). **Proposal:** change the card to "bike 3 rented by rin".
- **[P2] Seeded events are hard to read.** `.c3-ev.is-seed` is `text-3` on `--cell` (3.5:1), which is too faint to read. **Proposal:** keep seeded events distinct with `--text-2` plus an "earlier" tag, not by dimming below AA.
- **[P3] Wasted space in the dock columns.** The columns are full-height but hold two chips each (`…-298.jpg`). **Proposal:** `align-content: start` and cap the dock column height at about 140px so the rides view gets room.

### 3.4 Declarative queries: say what, not how · 7.5/10

**Keep.** Two lanes with code, method/plan and a 100-block table. The plan line changing from "full table scan" to "index lookup" with nobody editing code is exactly the point (`…-313.jpg`). "Lines of code changed: 0 · yet the query is now 9× faster" is a great meter. The pivot to a matrix is a nice close to the chapter.

Findings:

- **[P1] The dots the quiz asks about are nearly invisible.** Step 7 asks "What do the dots mean?", but the empty cells' `·` is `text-3` at about 12px in a large cell (`…-317.png`). **Proposal:** in `.c3-gc.is-gap`, render "—" or "?" at 16px in `--text-2`, and label the cell for screen readers ("no rating"). **Done when** the empty markers read at a glance at 1280×720 and pass 4.5:1.
- **[P1] The index never appears.** "add an index on city" only changes the plan text. **Proposal:** when `index` is true, add a slim column to the query lane: "index: city → blocks", listing "Lisbon → 5 blocks" with 5 cyan ticks. During the indexed run, the ticks light before the blocks. **Done when** the index is a visible object the plan visibly uses.
- **[P1] Done headline breaks the house rule.** "Chapter 3, taken apart." should become "You finished Chapter 3: one set of facts, many shapes."
- **[P2] Match colour collides with read colour.** Lisbon matches turn full cyan, and non-matching read blocks turn dim cyan (`…-312.jpg`). The eye reads "bright = read more". `index.css` assigns amber to "matches". **Proposal:** `.c3-blocks i.is-read.is-match { background: var(--amber-wash); border: 1px solid var(--amber); }`. Read blocks stay dim cyan. **Done when** matches and reads are distinguishable in greyscale.
- **[P2] "Watch each rating land in its cell" — nothing travels.** **Proposal:** animate each rating with framer-motion `layoutId={`r-${i}`}` shared between the row and its cell. Under reduced motion, fade in place. **Done when** each of the 9 ratings visibly moves from its row to its cell.
- **[P2] "Race" eyebrow, but the runs are sequential.** **Proposal:** either rename the eyebrow "Compare", or add "run both" that sweeps both lanes simultaneously.
- **[P3] Empty-state hint doesn't match the button.** "`$ pivot ratings`" vs the button "pivot ratings into a matrix". Use the same string (see C3).

---

## 3. Cross-cutting patterns (fix once in shared code)

- **C1 [P1] The shell grows and shoves the stage.** `.term-b` has `max-height: 150px` but no fixed height, so the bottom row grows from about 60 to 150px over the first few commands. The stage shrinks and every card jumps (seen in 2.1, 2.2, 2.3, 3.1, 3.4). The top line is also cut mid-row. **Proposal** (`src/stage/Stage.css:166`):
  - `.term-b { height: 150px; max-height: none; mask-image: linear-gradient(to bottom, transparent 0, #000 18px); }`
  - `.term-o { white-space: normal; }`, so outcomes wrap instead of ellipsizing. Remove the per-chapter `.c2-root/.c3-root .term-l > div:first-child { white-space: nowrap }` overrides, or keep nowrap only on the command line.

  **Done when** the stage panel height is identical before and after the first five commands in every lesson, and no shell output ends in "…".
- **C2 [P1] Stale state across steps.** Steps inherit visual state that contradicts their card: the 2.3 red lamp after repair, the 2.2 spike chart under "pauses are gone", 2.1's pull-mode timeline after a mode switch, the 3.1 rename meter during the search, the 3.2 query panel on the rules step. **Proposal:** a convention in `src/lessons/*.js` that every step's `enter` puts the stage in the state the card describes. Add one review checklist item: "Read only the card; does the stage, *including meters and shell*, agree?" In sims, add a `fresh` option to repair and reset helpers that clears rolling windows and the last-opened panels.
- **C3 [P2] Empty-state hints that name commands not on this step.** Examples: 2.1 "`$ open ana`", 2.2 "`$ send 100 requests`" on an info step, 3.2 "`$ who lives in Portugal?`" on the rules step, 3.4 "`$ pivot ratings`". **Proposal:** stage empty states read `useHint((s) => s.cmd)` (already set per step in `Lesson.jsx:62`), the same source the shell uses. On info steps with no command, show a neutral description ("Home timeline: opens here"). **Done when** every empty-state command string equals the current step's first action label, or is absent.
- **C4 [P1] Spoilers in cards.** Many `do` cards narrate the outcome before the action. Examples: 2.1 step 7, 2.3 step 1, 2.4 step 3, 3.2 step 1 "*directly*". **Proposal:**
  - A writing rule: `do` bodies end in a prompt or prediction ("Which meter moves?"), never the result.
  - A new optional `doneText` field on `do` steps, rendered in `Lesson.jsx` under the goal when `goalMet`, as `.goal-done` (13px, `--text-2`), so the result is still stated, after the learner earns it.

  **Done when** no `do` body in `src/lessons/ch2*.js` or `ch3*.js` states a number or outcome that the learner's action then produces.
- **C5 [P1] Quiz options: the correct one is the longest in 6 of 10 Ch2 quizzes.** Affected: 2.1 Q2, Q3; 2.3 Q2; 2.4 Q1, Q2, Q3. Ch3 is clean. **Proposal:** add `scripts/lint-lessons.mjs`. It imports `LESSONS` from `src/course.js` and, for every `choice` step, fails if the `ok` option's `t.length` is the strict maximum, or more than 10 characters longer than the median distractor. Run it in `npm run build` (prebuild). Then apply the rewrites listed per lesson. **Done when** the lint passes for all 23 lessons.
- **C6 [P2] Quiz keyboard flow (player-level, felt in every quiz here).** `onKey` ignores Enter when the target is a button. After choosing an option with Tab and Enter, a second Enter re-selects instead of checking. Options are `role="radio"` without arrow-key movement. **Proposal** (`Lesson.jsx`):
  - Roving tabindex on `.opt` (one tab stop), with ArrowUp/ArrowDown to move and select.
  - Enter on a selected option calls `check()`.
  - Keys 1–3 / A–C pick directly.

  **Done when** a quiz can be answered and continued with the keyboard alone: arrows, Enter, Enter.
- **C7 [P1] Small stage text fails contrast.** `--text-3` (#5f7394) on `--cell` (#0f1d33) is **3.51:1**, used at 8.5–10.5px for follower counts, vertex kinds, legends, axis labels, seeded events and empty-cell dots. **Proposal:** add a token `--text-3s: #7f93b5` to `src/index.css` (5.42:1 on `--cell`, 6.02:1 on `--ink-2`). Use it for all stage micro-text, and raise the floor to 10px (11px for anything the card refers to). Also move `--cell`, `--amber-wash` and `--cyan-wash` out of the per-chapter `.c2-root`/`.c3-root` raw-hex redefinitions into `index.css` tokens. **Done when** no stage text below 14px measures under 4.5:1.
- **C8 [P2] Before/after comparisons rely on memory.** Examples: 2.2 the average before and after the pauses, 2.3 everywhere vs canary, 2.4 scale-up vs scale-out cost, 3.4 the scan vs the index. **Proposal:** a shared `Meter` component in `src/stage/Meter.jsx` (`label, value, unit, sub, prev, tone`). When `prev` is set, `sub` renders as "was {prev}", with an arrow in rose (worse) or mint (better). Each sim stores a `baseline` snapshot at the moment the comparison starts. **Done when** each of those four comparisons shows both values on screen at the moment the card asks about them.
- **C9 [P2] Goals that take time need progress.** Examples: 2.3 chaos (3 faults, about 30 s) and 3.2 "keep applying". **Proposal:** allow `goalText` to be a function of state (`Lesson.jsx:194`: `typeof step.goalText === 'function' ? step.goalText(db) : step.goalText`). **Done when** both goals show counters.
- **C10 [P3] A fast double-click on Continue is swallowed during the card transition** (0.45 s exit, then 0.45 s enter). I lost one step advance twice in 2.4. Debouncing is fine, but consider shortening exit to 0.2 s.
- **C11 [P2] Background rendering cost.**
  - `src/stage/BlueprintBG.jsx` repaints the full-screen gradient, grid, registration crosses and packets every frame, even under `prefers-reduced-motion`. Under reduced motion it only stops moving the packets.
  - The `.grain` overlay animates an SVG `feTurbulence` layer at 200% viewport size.

  During this review the Chrome renderer repeatedly stopped answering for 30–60 s. That hit every tab, including a static SVG, so I can't attribute it to the app, but this background is the obvious suspect for sustained GPU load. **Proposal:**
  - Draw the static layers (gradient, grids, crosses) once to an offscreen canvas and blit it each frame.
  - Under reduced motion, draw once and don't start `requestAnimationFrame`.
  - Pause on `document.hidden`.
  - Replace the animated grain with a static tiled PNG, or drop the animation.

  **Done when** idle CPU/GPU on a lesson page is under 5% in Chrome's task manager, and reduced motion shows zero animation frames.

---

## 4. Proposal for the builder

Ship in this order. Each batch can be released on its own.

### Batch A: shared player and stage plumbing (unblocks the rest)
1. **Fixed-height shell with wrapping output** (C1). Files: `src/stage/Stage.css`, `src/stage/Ch2Stage.css`, `src/stage/Ch3Stage.css`. Done when stage height is stable across commands and no shell line ends in "…".
2. **Action `hidden` and `disabled`, function `goalText`, and `doneText`** (C4, C9; 2.3 fix button, 2.4 ceiling). File: `src/lesson/Lesson.jsx` (filter actions, `disabled` from `a.disabled?.(db)`, render `.goal-done`), plus `Lesson.css` for `.goal-done`. Done when a step can hide, disable and count, and states its result only after the goal is met.
3. **Empty-state hints from `useHint`** (C3). Files: `Ch2TimelineStage.jsx`, `Ch2LatencyStage.jsx`, `Ch3GraphStage.jsx`, `Ch3QueryStage.jsx`. Done when no hint names a command that's absent from the step.
4. **Quiz keyboard flow** (C6). File: `src/lesson/Lesson.jsx`. Coordinate with review 01, which owns the player.
5. **Lint for quiz option length** (C5). File: new `scripts/lint-lessons.mjs`, plus a `prebuild` entry in `package.json`. Done when it fails on the six current offenders.
6. **Micro-text token and contrast floor** (C7). Files: `src/index.css`, then search-and-replace `color: var(--text-3)` at sizes ≤ 10.5px in `Ch2Stage.css` and `Ch3Stage.css`. Done when no stage text below 14px measures under 4.5:1.
7. **Shared `Meter` with `prev`** (C8). Files: new `src/stage/Meter.jsx`, adopted by `Ch2LatencyStage`, `Ch2FaultsStage`, `Ch2ScaleStage`, `Ch3QueryStage`.

### Batch B: responsive floors (P0)
8. **390px layouts** for 2.1, 2.3, 3.2 (and spot-check 2.2, 2.4, 3.1, 3.3, 3.4). Files: `Ch2Stage.css`, `Ch3Stage.css`, `src/stage/Stage.css` (allow vertical scroll in `.lesson-stage` under 900px). Done when every lesson's stage is legible and operable at 390×844 and nothing the card mentions is `display:none`.
9. **3.2 query code wraps** at all widths (`.c3-query .c3-code`, pattern line breaks in `ch3Graph.js`, `*` highlighted). Done when the full pattern and SQL are visible at 1280×720.
10. **2.1 follower counts never truncate** (two-line meta, pluralisation).

### Batch C: copy and rule compliance (fast, low risk)
11. **Quiz rewrites**: 2.1 steps 6 and 8, 2.3 step 9, 2.4 steps 5, 6 and 10 (exact strings in section 2).
12. **Done headlines**: 2.4 and 3.4 start with "You …".
13. **De-spoil `do` cards** using `doneText`: 2.1 step 7, 2.3 step 1, 2.4 step 3, 3.2 step 1 (drop italics on *directly*), and 3.2's shell line "missed teo: lives 3 hops away" becomes "→ rin, ola · 2 found".
14. **Text/stage mismatches**: 3.3 "rented by teo" becomes "rin". 2.2 quiz numbers become live values or clearly different round numbers. 2.2's shell omits the median until step 2. 3.3's problem list matches its meter.
15. **2.4 no-filler and chips**: delete the ghost nodes (`Ch2ScaleStage.jsx:50`, `.c2-node.is-ghost`) and the "CPU" chip.

### Batch D: stale-state fixes (C2)
16. 2.2 step 6 `enter` clears the bars. Step 7 keeps the load at 95% and step 8 resets it.
17. 2.3: `repairAll({fresh})` and `rollback()` clear the rolling window. Every repair-on-enter step opens green.
18. 2.1 `setMode()` clears the opened timeline.
19. 3.1: the third meter is relevant per mode.
20. 3.2: the rules step shows the rules on enter. Meters per mode (rules, triples).

### Batch E: make the stage show the concept (per lesson)
21. **2.1**: attribute reads (light the followed cards), draw ana's 7 fan-out lines on the "Name it" step, fix legend placement, resolve the shelf double-write.
22. **2.2**: tail bracket and p95 on step 5. SLO target lines on step 10. p99 colour is rose or neutral, never amber. Thousands separators.
23. **2.3**:
    - Block status row (A–D mint/amber/rose) with block labels kept on down disks.
    - Drawn power strips.
    - Canary: hold for 2.5 s, banner, per-rollout error tally.
    - The hunt uses stage clicks only.
24. **2.4**:
    - Log₂ x-axis with all ticks and a title, with no label collisions.
    - A drawn request queue in the hardware panel.
    - "Largest machine was $250" in the cost sub-line.
    - At most two consecutive static steps (merge 8 and 9; give step 7 a load-shape picture).
25. **3.1**: an index panel on the tomato search, read-order badges, an optional "miss one document" action, tighter table layout, closing braces.
26. **3.2**: one non-tree edge (**DECISION NEEDED**: which edge, since it changes the dataset and the step-0 copy), inline edge-type labels, triple hover linking.
27. **3.3**: make the lag visible, show the swapped order in the log, a visible "view deleted" beat, readable seeded events.
28. **3.4**: visible empty-cell markers, an index object in the query lane, amber for matches, ratings that travel to their cells, "Race" renamed to "Compare" (or a true simultaneous run).

### Batch F: performance
29. **BlueprintBG and grain** (C11). Files: `src/stage/BlueprintBG.jsx`, `src/index.css` `.grain`. **DECISION NEEDED** if the owner considers the animated grain part of the brand. I'd keep the static texture and drop the motion.

---

## 5. Rules I'd change

- **Add: "Answer-bearing UI appears only after the learner acts."** Today's rule ("command buttons never give away an answer") misses card copy, shell output, fix buttons and the order of buttons. Generalise it to everything on screen: copy, shell, buttons and their order.
- **Add: "No more than two consecutive steps with an unchanged stage."** Info and quiz steps should still nudge the stage: a highlight, a bracket, a target line. 2.4's five-step static ending is where the product feels like a slide deck.
- **Clarify the chip rule.** "Chips only for the storage medium" is right for panel headers, but 2.1's per-post mailbox tokens (`.c2-post`) are data items, not labels, and they work. I'd state it as "header chips only for the storage medium; small data tokens are allowed when each one is a record". That keeps 2.1 compliant and still bans the 2.4 "CPU" chip.
- **Clarify "meters show — until the first event".** It should also hold *per step*: a meter that carries over from a previous step's activity (3.1's rename meter during the search) should reset to "—" or change to the new question.

---

### Screenshot index (all in `C:\Users\jaswa\AppData\Local\Temp\claude-chrome-screenshots-hC0Iaz\`)
- 2.1: `screenshot-1797507690594-52.jpg` (step 0), `screenshot-1797507770583-68.jpg` (kai, 10 reads), `screenshot-1797507838083-83.jpg` (mode switch, stale panel), `screenshot-1797507851214-89.jpg`, `screenshot-1797507870508-92.jpg` (fan-out named, not drawn), `screenshot-1797507888846-102.jpg` and `screenshot-1797507888849-103.jpg` (nova drain), `screenshot-1797507933497-112.png` (legend overlap, shell clip, shelf double), `screenshot-1797507987261-121.jpg` (done)
- 2.2: `screenshot-1797508071449-124.jpg` (empty hint on info step), `screenshot-1797508095769-129.jpg` (median in shell early), `screenshot-1797508113696-134.jpg` and `screenshot-1797508120464-135.png` (sorted), `screenshot-1797508137253-144.jpg` (pauses), `screenshot-1797508160989-154.jpg` (stale chart), `screenshot-1797508184222-158.jpg` (95%), `screenshot-1797508214793-173.jpg` (50 calls)
- 2.3: `screenshot-1797508254226-183.jpg` (step 0), `screenshot-1797508271478-190.jpg` (d2 loses block labels), `screenshot-1797508325368-198.jpg` (SPOF), `screenshot-1797508347425-207.jpg` (power-strip foreshadowing), `screenshot-1797508367731-211.jpg` (block A not shown), `screenshot-1797508510416-223.jpg` (power cut), `screenshot-1797508589415-230.jpg`, `screenshot-1797508653121-239.jpg` (all-at-once), `screenshot-1797508653122-240.jpg` and `screenshot-1797508653123-241.jpg` (canary under a red lamp)
- 2.4: `screenshot-1797508729964-253.png` (x-axis crowding, label collision, dead panel), `screenshot-1797508778595-257.jpg` (overload, no queue), `screenshot-1797509171212-265.jpg` (largest machine), `screenshot-1797509500479-267.jpg` (ghost nodes, CPU chip), `screenshot-1797509550007-270.jpg` (scale-out payoff)
- 3.1: `screenshot-1797509884953-274.png` (layout and micro-type), `screenshot-1797509907788-278.jpg` (open recipe), `screenshot-1797509928766-280.jpg` (rename), `screenshot-1797509974746-283.jpg` (stale meter), `screenshot-1797509980653-284.png`
- 3.2: `screenshot-1797510011233-286.jpg` (tree-only data), `screenshot-1797510028477-288.jpg` and `screenshot-1797510043597-290.jpg` (clipped pattern), `screenshot-1797510083845-293.png` (clipped SQL), `screenshot-1797510083847-294.jpg` (rules not shown), `screenshot-1797511312699-295.jpg` (triples, stale meters), `screenshot-1797511337989-297.jpg`
- 3.3: `screenshot-1797511354785-298.jpg`, `screenshot-1797511415716-302.jpg` (replay), `screenshot-1797511441208-306.jpg` (rides), `screenshot-1797511460134-307.jpg` (2 listed vs meter 3), `screenshot-1797511483397-308.jpg` (refused)
- 3.4: `screenshot-1797511515736-312.jpg` (match vs read colour), `screenshot-1797511546285-313.jpg` (index payoff), `screenshot-1797511573611-317.png` (invisible dots)
- Viewports: `screenshot-1797511709269-319.jpg` (390px: 2.1, 2.3, 3.2 collapse), `screenshot-1797511720216-320.jpg` (3.2 at 1280×720), `screenshot-1797511736224-321.jpg` (2.4 at 1280×720), `screenshot-1797511736225-322.jpg` (2.1 at 1280×720, truncated counts, posts table clipped)
