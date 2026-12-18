# UX review 03: Chapter 4 (Storage & retrieval), lessons 4.1 to 4.7

Reviewer: Mira (principal product designer). Scope: `simplest-db`, `lsm-tree`, `bloom-filter`, `b-tree`, `storage-race`, `column-storage`, `vector-index`, every step, as a learner. I tried a wrong answer first on every quiz. Player-level checks (keyboard, reduced motion, viewports) only where a Ch4 stage behaves differently.

**How I saw it.** 4.1 and 4.2 were walked in Chrome at 1568×779 with real mouse clicks. The shared Chrome window was frozen by four parallel reviewers (2 fps, screenshot timeouts), so from 4.3 on I walked each lesson in my own headless Chromium (Playwright, real pointer clicks, 1568×779, `ev-tour-seen=1`), plus extra runs at 1280×720 and 390×844 and a keyboard-only run of 4.1.

**Screenshot folders** (temporary, so copy anything you want to keep):
- `C:\Users\jaswa\AppData\Local\Temp\claude-chrome-screenshots-hC0Iaz\`, called **[C]** below
- `C:\Users\jaswa\AppData\Local\Temp\claude\s\524463453476\scratchpad\shots\`, called **[S]** below (sub-folders `1280\` and `390\` hold the viewport runs)

---

## 1. Verdict

| | Score |
|---|---|
| Craft | **7.5 / 10** |
| Clarity | **7.5 / 10** |
| Learning design | **7 / 10** |

Chapter 4 is the strongest teaching in the product. Several moments are reference-quality:
- the RAM→disk laser in 4.1
- the compaction merge in 4.2
- the filter-per-segment grid in 4.3
- the zoomed-out 1,000-key tree in 4.4
- IVF cells and HNSW layers in 4.7

The visual system these lessons set up is right and reusable: panel headers, the meter triad, the shell, the command list with a goal line. What holds the chapter back is not the ideas. It is the edges.

**The three things that most hold it back**

1. **The interaction contract is broken in ways a learner will hit.**
   - The `↵` hint on Continue is false once you've clicked any command: Enter re-runs that command instead. In 4.1 that silently writes duplicate records and corrupts the lesson's story.
   - Goals can be met without doing the thing being taught (4.2 crash-before-write).
   - Goal checkmarks un-tick while an animation runs.
   - On long quiz feedback and on done cards, Continue / Next sits below the fold.
2. **The stage does not always point at the step.**
   - Highlights from the previous step linger into the next one (4.2, 4.3).
   - Quizzes are asked over unrelated leftover state.
   - In 4.5 the winning engine's disk trail vanishes, and the summary quiz asks you to recall five rounds the scorecard no longer shows.
   - About 35–50% of the stage is dead space in 4.1, 4.2, 4.3 (tiers), 4.6 and 4.7.
3. **Legibility and semantics drift.**
   - Small labels use `--text-3` at about 3.9:1 (fails AA).
   - The B-tree and its SVG labels shrink to 7–9 px after growth.
   - Semantic colours are reused as categorical keys (Bloom key dots) and as verdict paint (race bars, vector results).
   - A dozen ALL-CAPS labels break the sentence-case rule.
   - At 390 px wide, 4.4 and 4.7 stack panels on top of each other and become unreadable.

Also systemic: **15 of 27 Chapter 4 quizzes have the correct answer as the longest option.** In 4.5 it is 5 of 5. A learner who notices can pass the chapter without thinking.

---

## 2. Lesson by lesson

### 4.1 Logs & indexes: the simplest database: **8 / 10**

**Keep:**
- The empty-file opener ("An empty file.").
- Byte offsets above each record, and the amber EOF caret.
- The switch from record cards to a dense grid at 2,000 records.
- The RAM-row → disk-cell laser arc for an indexed read, which is the best single interaction in the chapter ([C] `screenshot-1797507958610-117.jpg`).
- The violet recovery sweep after reboot.
- The "last write cost: 2 ops · append + update map" meter.

**[P0] Enter re-runs the last command and corrupts the file**
- **Where:** all `do` steps, worst in step 1 "Write three records".
- **Evidence:** [S] `kb-41-quiz.png`. After clicking the three commands with the mouse, I pressed Enter twice as the Continue button's `↵` suggests. Result: 7 records, three `13,Oslo` and three `42,Lisbon`, still on step 2. Every later card ("key 42 will now exist **twice**") is now false.
- **Principle:** a shortcut hint is a promise. Primary-action keys must not fire a different, destructive action.
- **Proposal:** Batch 1, item 1.1 (player). For this lesson also add `once: true` to the three `set()` actions in step 1 and the `set(42,'Lima')` action in step 4 of `src/lessons/simplestDb.js`. Reads stay repeatable.
- **Accept when:** click the 3 commands, press Enter, and you land on step 3 with exactly 3 records on disk.

**[P1] The canvas redraws forever and reallocates its backing store every frame**
- **Where:** `DenseTape` in `src/stage/LogStage.jsx`, lines 74–147.
- **Evidence:** `c.width = W*dpr; c.height = H*dpr` runs inside `draw()` on every rAF tick. The loop runs while idle. It ignores `prefers-reduced-motion` (the found-cell pulse, the crash shake and the amber "pour" all keep animating). The global `BlueprintBG` adds a second permanent rAF loop. During my Chrome session the renderer froze twice right after clicks in this lesson (CDP timeouts). I can't prove the canvas caused it, but it is the obvious suspect.
- **Principle:** motion must stop when it has nothing to say, and reduced motion must still teach.
- **Proposal:**
  1. Size the canvas only in the `size` effect, not in `draw()`.
  2. Run rAF only while `op.type` is `scan`, `rebuild`, `bulk`, `crash`, or within 1.5 s of `scanDone` / `jumpDone`. Otherwise draw once and stop.
  3. Read `matchMedia('(prefers-reduced-motion: reduce)')`. When it is set: no pulse (static 2 px cyan ring), no shake, bulk cells appear at once, and the scan sweep keeps its timing (it is the lesson) but drops the glow trail.
  4. Read colours from CSS tokens once per effect (`getComputedStyle(document.documentElement).getPropertyValue('--cyan')`) instead of the 9 raw `rgba()` / hex strings.
- **Accept when:**
  - The idle Performance panel shows no rAF callbacks from `LogStage` 2 s after the last op.
  - With reduced motion on, the found cell is static and the scan still sweeps.

**[P1] The quiz answer is the longest option (×2)**
- **Where:** step 3 "User 42 moves house" (B) and step 11 "Nothing is free" (B).
- **Principle:** house rule. Length is a cue that tests the wording, not the idea.
- **Proposal:** in `simplestDb.js`:
  - Step 3: shorten B to **"Lima is appended; Lisbon stays"**, or lengthen A to "The Lisbon line is overwritten in place with the new city".
  - Step 11: B becomes **"Writes now also update the map, which uses RAM"**, and C becomes "Reads can now return out-of-date values for keys that changed".
- **Accept when:** the length check in Batch 2, item 2.6 passes.

**[P1] "Watch the RAM panel" when the RAM panel visibly does nothing**
- **Where:** step 10 "Feel the difference", step 12 "Pull the plug".
- **Evidence:** [C] `screenshot-1797508087963-126.jpg`.
  - Writing `99,Accra` changes RAM from `1,806 keys · ≈84.7 KB` to `1,807 keys · ≈84.7 KB`. The bar does not move.
  - Step 12 promises "watch what it costs to recover", but no meter shows recovery cost.
  - The index (84.7 KB) is about 4× larger than the file it indexes (21.4 KB), because `memKB = keys*48` against 11-byte records. That teaches the opposite of "a small shortcut into the file".
- **Principle:** text numbers must match the meters, and the stage must show the claim.
- **Proposal:** `LogStage.jsx` `RamPanel` + `Meters`, `logdb.js`:
  1. On a write with the index on, flash the touched RAM row amber for 600 ms and show a `+1 key` delta chip next to the key count for 1.5 s.
  2. Add a `lastRecovery` field `{records, ms}` in `restart()`, and show it in the third meter as "last recovery: scanned 4,005 records" in rose while `ram==='rebuilding'` and after.
  3. Make the size honest: either make records realistic (pad values to ~100 B, e.g. "Lisbon, PT, …") or label the RAM footer `≈48 B per entry (key + offset + hash-table overhead)`.
- **Accept when:**
  - Every "watch X" in step 10 and step 12 points at something that visibly changes.
  - RAM KB is smaller than disk KB, or the label explains why it isn't.

**[P2] Superseded records aren't marked**
- **Where:** step 4 onward, `42,Lisbon` after `42,Lima` is appended.
- **Proposal:** in `CardTape`, dim records whose key appears later (`opacity .45`, value struck through in `--text-3`), with a tooltip "shadowed by @26".
- **Accept when:** after step 4, the Lisbon card reads as stale without any text.

**[P2] The read-scan punchline is invisible at 2,000 records**
- **Where:** step 6.
- **Evidence:** [C] `screenshot-1797507886694-100.jpg`. The match is cell #4 in the top-left corner. The idea that the read had to keep scanning 2,000 more records isn't drawn.
- **Proposal:** when `scanDone` and `lastMatch < n-1`, draw a thin cyan bracket from the match to the last cell with the label "found at #4 · still read 2,000 more to be sure".
- **Accept when:** a first-time viewer can say why the scan didn't stop.

**[P2] The laser crosses the DISK chip**
- **Evidence:** [C] `screenshot-1797507969513-119.png`.
- **Proposal:** in `Laser`, start the second control point below the panel header: `${geo.x2 - 40} ${Math.max(geo.y2 - 120, headerBottom + 8)}`. Or route the curve under `.panel-h` by giving `.panel-h` `position: relative; z-index: 2; background: var(--ink-2)`.

**[P2] The shell shows a blinking caret but isn't an input**
- **Where:** `Terminal` in `LogStage.jsx`. The same pattern repeats in every Ch4 stage.
- **Principle:** don't show an affordance you don't honour.
- **Proposal:** replace `.term-caret` with a static, dimmed `▍` and `aria-hidden`. Or make it focusable and accept the step's commands (DECISION NEEDED: a real input is a bigger feature).

**[P2] Ghost lines in the empty-file state**
- **Where:** step 0, three `.is-ghost` rows.
- **Principle:** house rule "no ghost grids / filler".
- **Proposal:** delete the `[2,3,4].map` ghost rows in `LogStage.jsx` line 364. The caret and the line "every write will land at the end" carry it.

**[P3] "MEMORY LOST" is uppercase**
- **Proposal:** change to "Memory lost" (`LogStage.jsx` line 185, `LsmStage.jsx` line 95).

---

### 4.2 LSM-trees: sort, buffer, merge: **8 / 10**

**Keep:**
- Sparse-index descent with the block lifting out ([C] `screenshot-1797508189036-163.jpg`).
- The memtable that sorts as you insert in any order.
- WAL chips.
- Newest→oldest segment order with a labelled axis.
- Per-segment ✕ marks on a miss.
- The compaction merge with a "being written" segment, winners flying and stale copies struck in rose. This is the memorable moment ([C] `screenshot-1797508639820-235.jpg`).
- The tombstone that stops a read.

**[P0] The crash step can be passed without seeing recovery, and can't be retried**
- **Where:** step 9 "Crash with unflushed writes".
- **Evidence:** [C] `screenshot-1797508370609-212.jpg` and `-213.jpg`. Pressing `kill -9 && restart` first replays 0 writes. It is `once`, so it is now spent. Then `put peach 4` satisfies `crashes>0 && mem has peach`. The goal ticks "Write peach and olive, then crash and recover" even though olive was never written and nothing was recovered.
- **Principle:** a goal must require the evidence of the concept. A one-shot action must not be spendable in the wrong order.
- **Proposal:** in `lsmTree.js` step 9:
  - Goal: `s.crashes > 0 && s.lastReplay >= 2 && !s.busy`. Have `crash()` in `src/sim/lsm.js` store `lastReplay: wal.length`.
  - Make the kill action refuse (return `false`, so the player keeps it available) when `get().mem.length === 0`, and `pushTerm('kill -9', 'nothing unflushed to lose yet: write peach and olive first', 'warn')`.
- **Accept when:**
  - Kill before writing does nothing visible except a shell hint, and stays available.
  - Continue only unlocks after a replay of at least 2 writes.

**[P1] The previous step's highlight carries into the next step**
- **Where:** step 1→2 (the kiwi block stays lifted) and step 2→3 (the range stays highlighted under the "Now try writing to it" quiz).
- **Evidence:** [C] `screenshot-1797508207428-167.jpg` and the step 3 screenshot.
- **Proposal:** Batch 1, item 1.5 (`settle()` on step change).
- **Accept when:** every step opens with no highlight unless that step's `enter` sets one.

**[P1] Range reads painted amber, and the meter ignores them**
- **Where:** step 2.
- **Evidence:** `LsmStage.css:22` `.kv.is-range { border-color: var(--amber) }`. The "last lookup read" meter goes back to "—" after a 5-record range.
- **Principle:** cyan = reads. Meters must reflect the action just taken.
- **Proposal:**
  - Change `.kv.is-range` to `var(--cyan)` / `#5ee6ff1a` (see DECISION in §5 about the tokens file's "amber = matches" comment).
  - Have `range()` in `sim/lsm.js` set `lastRead: { mode: 'range', n: 5 }` and render "5 records · 1 seek + read forward".
- **Accept when:** after a range scan, the cells are cyan and the meter reads 5.

**[P1] Stale values aren't marked on the stage**
- **Where:** steps 6–10. The "stale copies 3" meter counts, but `apple 30` in segment #1 looks as current as `apple 28`.
- **Proposal:** in `LsmStage.jsx`, give any segment entry whose key appears in a newer segment or in the memtable the class `is-shadowed`: value `--text-3`, a 1 px rose strike on the value only, `title="shadowed by #2"`.
- **Accept when:** the stage shows the same three stale entries the meter counts. This also sets up the compaction "struck in red" moment instead of inventing it there.

**[P1] Correct answer is the longest option**
- **Where:** step 7 "Where does a read look?" (B) and step 13 "Why Log-Structured Merge-tree?" (B).
- **Proposal:**
  - Step 7 B: **"Memtable, then newest to oldest; stop at first hit"**.
  - Step 13 B: **"Files are written whole, then merged in the background"**. This also fixes an accuracy slip: "Disk is only ever appended to" contradicts the explanation's "files are only written whole".

**[P2] Cards spoil the observation**
- **Where:** step 8 "Follow the search" says what apple, cherry and olive will do before you press anything.
- **Principle:** predict → observe → explain.
- **Proposal:** body becomes "Run all three and watch the **last read checked** meter. Which one costs the most, and why?" Move the current per-key lines into a short `explain`-style note that appears after `olive` (or into step 10's info card, which already recaps it).

**[P2] Dead space in LSM mode**
- **Where:** steps 4–15. The SSTables panel uses its top third. The WAL panel is mostly empty ([C] `screenshot-1797508279147-192.jpg`).
- **Proposal:**
  - `LsmStage.css`: make the segment row `align-content: center`, and grow `.sst-seg` cells to `min-height: 34px` with `font-size: 13px`.
  - Cap the WAL panel at `max-height: 30%` and let the memtable take the rest.
  - Empty state "no segments yet…" becomes a centred two-line message in the panel, not top-left 11 px text.

**[P2] Pacing**
- Compaction of 10 keys takes about 8 s (`sleep(750)` per contested key in `sim/lsm.js:177`).
- **Proposal:** 750 → 480 ms for contested keys, 380 → 240 ms for clean ones. Keep the stale strike-out at 600 ms so it still reads.

**[P3] Odd example key**
- `banana2` is an odd key for a fruit-stock table.
- **Proposal:** use `blueberry` (it sorts between banana and cherry).

---

### 4.3 Bloom filters: skip files you don't need: **7 / 10**

**Keep:**
- Hash wiring from key → h₁/h₂/h₃ → bits ([S] `b01-mid.png`).
- Who-set-this-bit dots.
- The "definitely not" verdict card and the "file untouched" / "disk read" state on fruits.sst.
- The five-segment grid with a RAM filter above each file, which is outstanding ([S] `b09-apple.png`, `b09-dragon.png`).
- The log-scale FP curve with a live measured dot next to the theory ([S] `b12-10.png`).

**[P1] Semantic colours used as key identities**
- **Where:** steps 1–6. apple = amber, kiwi = mint, plum = violet, in the dots, the legend and the fruits.sst chips. The copy then says "kiwi's bits (green dots)".
- **Evidence:** [S] `b01-done.png`, `b06-wrong.png`.
- **Principle:** house rule. Mint means "correct" everywhere else, and violet means RAM. Here kiwi looks "solved" and plum looks "volatile".
- **Proposal:** `src/sim/bloom.js` `KEY_COLORS` → neutral shapes instead of hues: apple ●, kiwi ▲, plum ■, all `var(--text-2)`. Draw them in `BloomStage.jsx` lines 89, 103 and 143 as tiny SVG glyphs. In step 6 copy, "Look at its bits (green dots)" becomes **"(the ▲ marks)"**.
- **Accept when:** no amber, mint or violet appears in the stage except bits (violet = RAM) and verdicts.

**[P1] The deletes quiz is asked over the wrong picture**
- **Where:** step 6 "What about deletes?". The stage still shows the pear false-positive wiring ([S] `b06-wrong.png`). The card says "look at kiwi's bits".
- **Proposal:** add `enter: (db) => db.focusKey('kiwi')` to step 6 in `bloomFilter.js`, plus a `focusKey` in `sim/bloom.js` that sets `op = { type: 'focus', key }`. In `BloomStage`, draw kiwi's three wires in `--text-2` and outline bit 6 with a 2 px cyan ring labelled "also plum".
- **Accept when:** on entering step 6, only kiwi's bits are emphasised and bit 6 is called out.

**[P1] Correct answer is the longest option (×3)**
- **Where:** steps 5, 6 and 10 (all B).
- **Proposal:**
  - Step 5 B: **"No: its bits were all set and never reset"**.
  - Step 6 B: **"No: other keys share those bits"**.
  - Step 10 B: **"No: a range holds endless possible keys"**.

**[P1] Compaction strategies are a static diagram tacked onto a Bloom lesson**
- **Where:** steps 13–17. Two long info cards (about 100 words each) over a still drawing. No shell, no meters, 40% of the stage empty ([S] `b13.png`).
- **Principle:** every concept in this product is learned by poking. This is the one place in Ch4 where it is read.
- **Proposal (DECISION NEEDED: keep here, or split into its own 4.3b):**
  - Make it a `do` step in `BloomStage.jsx` `tiers` mode: `get k` lights the files a read must open: one per tier (3 for size-tiered) vs L0 + one per level (5 here, but each small).
  - `bench 1,000 writes` counts how many times a record is rewritten (size-tiered ≈3, leveled ≈4). Show both in a meter triad, "tables per read" / "rewrites per record" / "spare disk during merge", so the step 16 catalogue quiz is answered from the screen, not from memory.
- **Accept when:** steps 13–14 have at least one action and three meters, and the bottom 40% is used.

**[P2] Shrinking bits, and the meter placeholder rule**
- **Where:** step 1. Bits shrink and the layout jumps when the legend appears ([S] `b01-mid.png` vs `b01-done.png`). "Answered without disk 0" and "False positives 0" show 0 before any check.
- **Proposal:**
  - Reserve the legend row from the start (`min-height` on `.bl-legend-keys`, empty, `aria-hidden`), or keep the bit size fixed at the smaller value.
  - Event meters show "—" until the first `check`.

**[P2] Cherry check highlights one zero bit while all three are zero**
- **Where:** step 2 ([S] `b02-cherry.png`).
- **Proposal:** mark every 0 bit rose. Keep the ✕ on the first. The verdict line becomes "bits 8, 9, 10 are 0: definitely not".

**[P2] Copy and casing**
- `1 keys × 3 hashes` → "1 key".
- Shell outputs are truncated with "…", hiding the key word "(false positive)": let `.term-o` wrap to 2 lines.
- The verdicts DEFINITELY NOT / FALSE POSITIVE / ADD / CHECK / OFF / ON are uppercase (`.bl-verb` `text-transform`): use sentence case.

**[P2] Sizing panel**
- The 1,000-square grid is a ghost grid before you run it, and "not run yet" and "14 / 1000" are mint, while mint means "correct".
- **Proposal:** before the first run, show "Press run to fire 1,000 lookups" centred, with no grid. The FP count turns rose when greater than 0 and `--text` when 0.
- Add a y-axis label "false-positive rate (log)".

**[P3] Length**
- 18 steps is the longest lesson in the chapter. Steps 5 and 6 are both "Think" quizzes back to back.
- **Proposal:** merge step 5 (false negatives) into step 3's explanation, which brings it to 17.

---

### 4.4 B-trees: one page at a time: **8 / 10**

**Keep:**
- Page-numbered nodes mirrored in a `db.pages` file panel. This is a genuinely clarifying idea ([S] `t00.png`).
- The root→leaf descent path.
- Amber page rewrite on update.
- The split sequence.
- The cascade to a new root.
- The orphan page shown dashed rose in `db.pages` after the power cut ([S] `t11-get.png`).
- The 1,000-key zoom-out with a glowing descent path, a "real 500-way pages: 2 levels" line and `+388 more pages` ([S] `t12-get.png`).

**[P0] At 390 px the `db.pages` panel overlaps the shell and meters**
- **Where:** all steps, 390×844.
- **Evidence:** [S] `390\vp-44-s0.png`. `db.pages` sits on top of the legend, shell and meters, and the text collides.
- **Principle:** a layout must never overlap content at a supported size.
- **Proposal:** Batch 1, item 1.6 (`.lesson-stage` height auto on mobile). In `BTreeStage.css @media (max-width: 900px)`, set `.bt-side` to `flex-direction: column` and `max-height: 160px; overflow: auto`, and give `.bt-canvas` `min-height: 240px`.
- **Accept when:** at 390×844 no two panels overlap on any step.

**[P1] Text drops below legible size as the tree grows**
- **Where:** step 7 onward (3 levels, 9–10 pages).
- **Evidence:** [S] `t07-c.png`, `t11-get.png`. Keys render at about 9 px, page labels ("#3 leaf") at about 7 px, and "not in this leaf · not anywhere" at about 8 px rose. The newly inserted `89` in leaf #7 is the least visible key on screen.
- **Principle:** minimum 11 px for any text a step asks you to read. The thing just changed must be the most visible.
- **Proposal:** in `BTreeStage.jsx`, compute the fit scale. If `scale < 0.85`, switch to a compact node style: page id over the key count, and keys shown only on the path and on changed pages, at 12 px. Draw the inserted key with a 2 px amber ring (the one glow) and full-opacity text.
- **Accept when:** at 1568×779 and 1280×720, every key on the highlighted path and every changed page renders at least 11 px. Check with `getBoundingClientRect` height ≥ 11 on the `<text>`.

**[P1] Meters go stale after the tree changes**
- **Where:** after step 7, "Pages read per lookup: 2 · one per level" stays on screen at depth 3 until a new lookup. In step 1, "try a lookup" stays after a lookup ([S] `t01-mid.png`).
- **Proposal:** in the B-tree meters, when `depth` changes and `lastRead.depth !== depth`, show "—" with "depth changed: look up again". Change the sub-line to "one per level" once `reads>0`.

**[P1] Correct answer is the longest option**
- **Where:** step 2 (B) and step 4 (C, by a lot).
- **Proposal:**
  - Step 2 B: **"Tree depth: one page per level"**.
  - Step 4 C: **"Two half-full leaves, one new boundary"**, and lengthen A or B to compensate.

**[P2] The goal checkbox un-ticks during an animation**
- **Where:** step 12, after loading 1,000 keys, `get a random key` un-ticks "Load 1,000 keys" and disables Continue while the path animates ([S] `t12-get.png`).
- **Proposal:** Batch 1, item 1.2.

**[P2] Copy density**
- Steps 0, 10 and 11 run 100–128 words, and step 11 narrates all three outcomes before you act.
- **Proposal:** step 11 body becomes the three action names plus one-line prompts ("1. Cut the power mid-split. 2. Look for 52. 3. Restart."). Move the explanation of redo-from-log into a short `info` after it, or let the shell line carry it.

**[P3] Emoji in the command label and shell**
- The `⚡` in the command label and `💥` in the shell output break the instrument voice.
- **Proposal:** "power cut mid-split" in rose only.

---

### 4.5 LSM vs B-tree: the race: **6.5 / 10**

**Keep:**
- Two lanes with a disk-block strip under each.
- The "same machine · same disk · same data" framing.
- An honest note that the numbers come from a cost model.
- The scorecard with "| = at start" ghost markers for disk space.
- The scoreboard tally.

**[P1] The race is over before you can watch it, and the winner's evidence disappears**
- **Where:** every `bench` step.
- **Evidence:** [S] `r02-mid2.png`, `r07-ranges.png`. The LSM finishes in about 1.3 s (`VIS=4200` scaled by its share). Its strip then decays to idle, so the frame you are left with shows the B-tree's scattered writes and an empty LSM strip. That reads as "LSM wrote nothing". In ranges it is the reverse: the B-tree's strip is empty.
- **Principle:** after motion ends, the frame must still tell the story. Don't erase the evidence.
- **Proposal:** in `sim/race.js` `run()`:
  - Raise `VIS` from 4200 to 6500 and the minimum lane time from 700 to 1800 ms.
  - When a lane finishes, freeze its `cells` (skip the `paint(..., 'idle')` decay at line 129) and keep them at 60% intensity until the next run.
  - Add a 1-line caption per lane at finish: "2 large sequential writes, 1 compaction" / "214 scattered page writes".
- **Accept when:** 10 s after any bench, both strips still show their I/O pattern.

**[P1] Every quiz in this lesson has the longest option as the answer (5 of 5)**
- **Where:** steps 1, 4, 6, 11 and 12. Steps 4 and 12 are paragraph-length correct answers next to short distractors.
- **Proposal:**
  - Step 4: split it into two quizzes. First "Where do the LSM-tree's extra bytes come from?" (flush + compaction / Bloom filters / WAL only). Then the B-tree version.
  - Step 12: turn it into the scorecard exercise in the next finding, so it needs no options.
  - For the others, cut the correct options to under 45 characters. Step 1: "The LSM-tree: sequential writes". Step 6: "The B-tree, modestly". Step 11: "An LSM-tree".

**[P1] "Score the rounds" asks you to recall five rounds the screen no longer shows**
- **Where:** step 12 ([S] `r12-right.png`). The scorecard shows only `deletes`.
- **Proposal:** in `RaceStage.jsx` `Scorecard`, when every workload has a result, render a 5-row summary instead: round · winner · margin · one-word reason. Make step 12 a `do` step: "Tag each round with its reason", with drag-to-match or one click per row cycling through reason chips. Or keep the choice quiz but show the table.
- **Accept when:** at step 12 every round's winner is visible on the stage.

**[P2] Verdict paint on every bar**
- **Evidence:** [S] `r02.png`. Every scorecard row is mint vs rose, including "disk reads per op 0 vs 0.3" and the disk-space row before any run (B-tree rose at step 0, [S] `r00.png`). The scorecard becomes a wall of red/green, and the pre-run rose reads as a judgement.
- **Proposal:** `RaceStage.css` lines 55–57: bars default to `--text-3`. Only the **total time** row uses mint for the winner. Other rows mark the winner with a small "✓ lower" tag in `--text-2`. Disk space at rest is neutral.
- **Accept when:** at most one mint and zero rose bars on screen when no stall happened.

**[P2] Text-heavy**
- Average body length is 56 words. Steps 5 and 10 run about 114 words and pre-describe the result.
- **Proposal:** cut step 10 to the baseline instruction (2 sentences). Move "fragmented / VACUUM" into the shell output after the run. Step 5 "Why the LSM-tree paused" can be revealed as the caption of the stall moment (an inline callout on the LSM lane while `stall` is true).

**[P2] Text overflow**
- The scorecard footnote "B-tree pages run ~70% full." is clipped by the panel at 1568×779 ([S] `r12-right.png`).
- **Proposal:** `.race-card-b { overflow: auto }`, or drop the footnote after the first run.

---

### 4.6 Column stores: read only what you need: **7.5 / 10**

**Keep:**
- The striped "+95 more columns" tail. It is filler, but it carries meaning, and it is the right call.
- Byte offsets on rows.
- The side-by-side row vs column race with honest "drawn at 4×".
- The sort-each-column-independently trap with a reassembled garbage row ([S] `c06-scr.png`). This is excellent learning design.
- Bitmaps → run lengths.
- The write buffer that merges in queries.
- The cube with edge totals.

**[P1] The AND grid breaks while it animates**
- **Where:** step 11 "Kiwis sold at store S2".
- **Evidence:** [S] `c11-mid.png`. Mid-run, labels jump into the bit rows ("store =" lands mid-row), cells reflow, and "result" floats.
- **Cause:** `ColumnStage.jsx` lines 309–311 put `.col-lane` into the same CSS grid with explicit `gridRow` / `gridColumn`. The auto-placed cells then flow around it.
- **Proposal:** render the lane in an overlay grid instead: wrap it in `<div className="col-and-overlay" style={{'--n': rows.length}}>` with `.col-and-overlay { position: absolute; inset: 0; display: grid; grid-template-columns: inherit; grid-template-rows: repeat(6, auto); pointer-events: none; }`, so it no longer takes part in the cells' auto-placement. Or give every cell an explicit `gridRow`.
- **Accept when:** at every frame of the AND animation, labels and bits stay in their columns.

**[P1] Raw facts overflow into the shell in cube mode**
- **Where:** steps 12–14 at 1568×779.
- **Evidence:** [S] `c12-kiwi.png`. The 17-row list runs past the panel and over the shell header.
- **Proposal:** `.col-raw-cells { overflow: auto; min-height: 0 }`, and give the panel `min-height: 0` in the flex column.
- **Accept when:** no text renders outside its panel at 1568×779 or 1280×720.

**[P1] The row table is clipped at 1280×720 without a cue**
- **Evidence:** [S] `1280\vp-46-s0.png`. The 12th row is cut off. At 390 px only 3 of 12 rows show ([S] `390\vp-46-s0.png`).
- **Proposal:** the row file uses `grid-auto-rows: minmax(0, 1fr)` with a row min of 22 px. When it still doesn't fit, show a bottom fade with "+N rows" (same pattern as `+388 more pages` in 4.4).

**[P2] The buffer query doesn't show what it read**
- **Where:** step 10. After `SUM(qty)`, the shell says "15 from column files + 8 from the buffer" but nothing on the stage lights up ([S] `c10-q.png`).
- **Proposal:** on `queryWrite`, highlight the product and qty columns cyan and the 2 kiwi rows in the buffer cyan, with a "+" join line.

**[P2] "CPU" chip**
- Chips are for storage media only (house rule).
- **Proposal:** remove the chip from `ColumnStage.jsx:286` and keep the panel title. Add a 4-bit bracket over each group of 4 bits (a 1 px `--line-3` under-bracket labelled "1 instruction") so "4 bits per instruction" is visible before you run it.

**[P2] Run counts and mint**
- Run counts under each column in sort mode are mint ("3 runs") even when bad (12 runs).
- **Proposal:** mint only when the runs are at most the distinct values, otherwise `--text-2`.

**[P2] The scramble popover covers the run counts**
- **Evidence:** [S] `c06-scr.png`.
- **Proposal:** anchor the popover at the top of the panel, or lift the counts into the column header.

---

### 4.7 Vector indexes: search by meaning: **8 / 10**

**Keep:**
- The keyword miss on "close my account", with page #1 dashed rose "What they meant" ([S] `v01-close.png`).
- Labelled neighbourhoods.
- The x-only stripe that catches cars next to puppies ([S] `v05-stripe.png`).
- k-means centroids drawn as ◆.
- IVF with the probed cell outlined and a "Missed: banana, mango" card ([S] `v07-probe1.png`).
- The HNSW layer ladder L2/L1/L0 next to the hop path.
- Billion-scale numbers beside toy numbers.

**[P0] At 390 px the inverted index, shell and meters overlap**
- **Evidence:** [S] `390\vp-47-s2.png`. The text is unreadable.
- **Proposal:** Batch 1, item 1.6, plus `VectorStage.css @media (max-width: 900px)`: `.vec-text { grid-template-rows: auto auto }`, and the docs panel `max-height: 180px; overflow: auto`.

**[P1] Returned results are mint even when they are wrong**
- **Where:** step 7.
- **Evidence:** juice, lemonade and milkshake are drawn mint as "found" while recall is 33%.
- **Principle:** mint = correct.
- **Proposal:** in `VectorStage.jsx`, draw returned results cyan (reads). Draw true neighbours that were returned mint. Missed true neighbours stay as the dashed rose rings.
- **Accept when:** in step 7 the three results are cyan, and only step 8's two-probe result shows mint.

**[P1] Label collisions where the lesson's point is made**
- **Where:** step 7, around the query.
- **Evidence:** [S] `v07-probe1.png`. "banana", "mango" and "banana smoothie" overlap, and the "Drinks" region label is hidden. In HNSW, "cat" and "puppy" overlap ([S] `v11.png`).
- **Proposal:** a simple label-avoidance pass in `VectorStage.jsx`. For the query and its 3 to 5 nearest points, try 4 label anchors (E, W, N, S) and take the first that doesn't intersect other label boxes. Region labels drop to 50% opacity when a point label sits under them.
- **Accept when:** no overlapping text in steps 7, 8 and 11.

**[P2] Shell numbers disagree in units**
- **Where:** step 5. `embed("puppy") → [0.74, 0.24]`, then `x between 68 and 80`.
- **Proposal:** use one scale (0.68–0.80). Also label the axes "dim 1 →" and "dim 2 ↑" (house rule: labelled axes).

**[P2] "Nearest 3" says "Searching…" when nothing is searching**
- **Where:** steps 5 and 11 ([S] `v05-stripe.png`, `v11-mid.png` before the run).
- **Proposal:** show "—" with "run a search" until a search actually starts.

**[P2] Done headline breaks the house rule**
- "Chapter 4, taken apart." should start "You…".
- **Proposal:** **"You took Chapter 4 apart."**

**[P2] The "Next" button is clipped on the done card at 1568×779**
- **Evidence:** [S] `v13-done.png`.
- **Proposal:** Batch 1, item 1.3.

---

## 3. Cross-cutting patterns (fix once)

1. **Keyboard and focus contract** (`src/lesson/Lesson.jsx`)
   - After a mouse click on a `.cmd`, focus stays on it. Enter then re-fires it (native button activation), while the global handler bails on `BUTTON`.
   - Enter on a focused quiz option re-selects it but never checks it.
   - Evidence: the 4.1 keyboard run ([S] `kb-41-quiz.png`). The focus ring itself is visible (2 px outline): good.
2. **Goal state is coupled to `busy`.** `goalMet = goal && !db.busy` makes the tick disappear during any animation (4.4 step 12, any repeatable read). Learners read that as "I lost progress".
3. **Primary action below the fold.** `.card-foot` is `margin-top: auto` inside a scrolling `.lesson-side`. Long feedback (4.2 step 13, 4.5 step 12) and done cards (4.7) push Continue / Next off-screen with no cue ([C] `screenshot-1797508848519-259.jpg`).
4. **No settle on step change.** Stores keep `op` highlights across steps (4.2 steps 1→3, 4.3 step 6). Each step should start from a clean frame.
5. **Stale meter sub-lines** ("try a lookup" after a lookup, depth-2 read cost at depth 3, "Searching…" with no search).
6. **Placeholder rule applied inconsistently.** "—" in 4.1 / 4.4 meters, but 0 in 4.3 ("Answered without disk", "False positives") and in 4.5 ("Workloads tried 0 / 5").
7. **Sentence case.** Uppercase in MEMORY LOST, TOMBSTONE, DEFINITELY NOT, FALSE POSITIVE, ADD, CHECK, READING…, SCANNING…, COMPACTING…, OFF / ON, the `LESSON 4.x · COMPLETE` badge and `✓ CORRECT` / `✕ NOT QUITE`. The last two come from the player and are shared with the other reviewers' scope.
8. **Contrast.** `--text-3 #5f7394` is about 3.9:1 on `--ink-2` and 4.1:1 on `--ink-1`. It is used at 11–12.5 px for `.meter-l`, `.panel-sub`, `.cmd-k`, `.de-ln`, `.ram-more` and the SVG labels in every Ch4 stage. That fails AA 4.5:1.
9. **Raw hexes.** Chapter 4 stage CSS holds about 243 hex literals (Stage 35, Lsm 32, Bloom 36, BTree 51, Race 10, Column 47, Vector 32), mostly alpha variants of tokens. The JSX adds 11, and the canvas has its own `rgba()` strings.
10. **Dead space.** Content pinned top-left in large panels: 4.1 card tape, 4.2 SSTables / WAL, 4.3 tiers, 4.6 bitmap and column files, 4.7 help-centre pages. The fix is the same everywhere: vertically centre sparse content, and size cells up when there are few.
11. **Quiz answer length.** 15 of 27 Ch4 quizzes. By lesson: 4.1 2/3, 4.2 2/3, 4.3 3/5, 4.4 2/4, 4.5 5/5, 4.6 1/4, 4.7 0/3.
12. **Pre-narrated outcomes.** Do-step bodies describe what you'll see before you act (4.2 step 8, 4.4 step 11, 4.5 steps 2 and 10). This turns discovery into confirmation.
13. **Mobile (≤900 px).** `.lesson-stage { height: 62dvh }` is fixed, so stages with more content (4.4, 4.7) overflow onto the shell and meters. Commands sit far below the stage, so you press a button and can't see what it did.

### Reuse: what later chapters should copy from Ch4, and what they shouldn't

**Copy:**
- **Panel header anatomy:** medium chip + mono title + mono sub-line + optional right-aligned live state ("scanning…", "file untouched", "done").
- **Meter triad:** a big numeral + unit + one-line meaning, with a rose top-border for cost and cyan for reads.
- **Shell** echoing each action with a cause line ("← read 2 pages: #1 → #4").
- **Command list + goal line**, with `once` + "done" for one-shot actions.
- **Two-representation teaching** (4.4 tree + `db.pages`, 4.6 rows + columns): the strongest pattern in the course.
- **"| = at start" ghost markers** on bars for before/after.
- **Billion-scale echo** next to the toy number ("≈ 400 GB at 1B rows").
- **Trap-then-fix steps** (4.6 scramble, 4.2 "append to sorted file" quiz).

**Don't copy:**
- Per-stage raw hexes.
- Per-stage uppercase labels.
- Ad-hoc canvas loops.
- Mint/rose verdict paint on every bar.
- Semantic hues as categorical keys.

From what I sampled of Ch1–3 and Ch5 stage CSS, these patterns are already reused. The drift items above are being copied too. Fixing them in shared code (Batch 2) stops that.

---

## 4. Proposal for the builder

Ship these in order. Each batch is independently shippable.

### Batch 1: player behaviour (`src/lesson/Lesson.jsx`, `src/lesson/Lesson.css`)

**1.1 Enter means Continue once the goal is met; Enter on an option checks it.**
- In `onKey`:
  - If `canContinue` and `e.target.closest('.cmd')`, call `e.preventDefault()` and then `next()`.
  - If `e.target.closest('.opt')`, select that option (`setPick(index)`), then `check()` on the next tick.
- In `runAction`, after the action resolves, if the step goal is now met, focus the Continue button: `document.querySelector('.card-foot .btn-primary')?.focus({ preventScroll: true })`.
- **Accept when:**
  - 4.1 step 1, clicking 3 commands then pressing Enter advances, with 3 records.
  - On any quiz, Tab to an option + Enter shows feedback.

**1.2 Sticky goals.**
- Add `const [goalSeen, setGoalSeen] = useState(false)`, reset on `idx` change. Set it true when `step.goal(db)` is first true.
- The checkbox renders `goalSeen`. Continue stays `goalSeen && !db.busy`.
- While busy and `goalSeen`, the button label shows "Continue" with a 2 px progress underline, so the learner knows why it is momentarily disabled.
- **Accept when:** 4.4 step 12, `get a random key` never un-ticks the goal.

**1.3 Continue always visible.**
- `.card-foot { position: sticky; bottom: 0; padding: 16px 0 4px; background: linear-gradient(to bottom, transparent, var(--ink-1) 35%); }`
- When feedback appears, `scrollIntoView({ block: 'nearest', behavior: 'smooth' })` the `.feedback` element.
- **Accept when:** at 1568×779 and 1280×720, Continue / Next is fully in view on 4.2 step 13, 4.5 step 12 and the 4.7 done card.

**1.4 Settle on step change.**
- In the `[idx]` effect, call `useStore.getState().settle?.()` before `step.enter`.
- Implement `settle()` in `sim/lsm.js`, `sim/bloom.js`, `sim/btree.js`, `sim/vectors.js`, `sim/columns.js` and `sim/logdb.js`. Each clears transient `op` highlights (`op: null` unless the op is an in-flight animation) and stale "Searching…" flags.
- **Accept when:** the 4.2 step 2 and step 3 openings and the 4.3 step 6 opening show no leftover highlights.

**1.5 Repeatability default.**
- Add a lint in dev: warn if a `do` action whose label starts with `db_set`, `put`, `add`, `insert`, `delete` or `bench` lacks `once` or an explicit `repeat: true`.
- **Accept when:** dev console lists zero warnings for Ch4.

**1.6 Mobile stage height.**
- In `Lesson.css @media (max-width: 900px)`: `.lesson-stage { height: auto; min-height: 62dvh; }`
- In `Stage.css` at the same breakpoint: `.stage-top { min-height: 300px }`, and panels `overflow: hidden`.
- **DECISION NEEDED:** on mobile, show the step's commands in a sticky bottom tray that sits over the stage, so the effect is visible when you press.
- **Accept when:** at 390×844, 4.1 to 4.7 have no overlapping panels on any step.

### Batch 2: tokens and shared stage CSS (`src/index.css`, `src/stage/Stage.css`, all Ch4 stage CSS)

**2.1 Contrast.**
- `--text-3: #5f7394` → `#7286a8` (about 5.1:1 on `--ink-2`, 4.7:1 on `--ink-3`).
- Re-check `.cmd.is-used` (opacity .4), which takes the "done" label well below 3:1. Use `opacity: .6` and colour `--text-3` instead of stacking opacity.
- **Accept when:** axe or Lighthouse reports no contrast failures on 4.1 step 10, 4.4 step 1 and 4.5 step 2.

**2.2 Alpha tokens.**
- Add `--cyan-a06/-a10/-a22/-a40`, the same set for amber / rose / mint / violet, and `--text-a12`, defined with `color-mix(in srgb, var(--cyan) 10%, transparent)`.
- Replace hex literals in `Stage.css`, `LsmStage.css`, `BloomStage.css`, `BTreeStage.css`, `RaceStage.css`, `ColumnStage.css` and `VectorStage.css`.
- The canvas (4.1) and SVG fills read tokens through one helper, `src/stage/tokens.js` → `tok('--cyan')`.
- **Accept when:** `grep -c "#[0-9a-f]\{6\}"` on those files returns at most 10 (dark fills that have no token).

**2.3 Sentence case.**
- Remove `text-transform: uppercase` from `.bl-verb`, `.kv-tomb`, `.sst-bh` and `.scanning`.
- Rewrite literals: "Memory lost", "Tombstone", "Definitely not", "False positive", "Reading…", "Compacting…", "bloom filters on/off".
- **Accept when:** no uppercase-only words remain in Ch4 stages, except SQL keywords and IDs (L0, CPU-less).

**2.4 Meter placeholders.**
- Event-derived meters show "—" until their first event. State meters (on disk, bits set, tree depth) may show 0.
- Apply to the 4.3 "Answered without disk" and "False positives", and the 4.5 "Last margin" (already "—", good).
- See §5 for the rule wording.

**2.5 Legible minimum.**
- Add `--fs-min: 11px` and use it as the floor for stage text.
- SVG stages that scale to fit (4.4 tree, 4.7 space) switch to compact labels when the effective size is under 11 px (see the 4.4 P1 finding).

**2.6 Quiz length check.**
- Add `scripts/check-quizzes.mjs`. It loads every lesson in `src/course.js` and fails when an `ok` option is strictly the longest by more than 4 characters.
- Run it in `npm run build`.
- **Accept when:** it passes for Ch4 after the copy edits in Batches 3–9.

**2.7 Dead-space utility.**
- `.stage-centre { display: grid; align-content: center; }` for panels with sparse content.
- Apply to the 4.1 `.disk-body` when `n ≤ 12`, the 4.2 SSTables row, the 4.3 tiers, the 4.6 bitmap body and the 4.7 docs list.

### Batch 3: 4.1 (`simplestDb.js`, `LogStage.jsx`, `logdb.js`)

1. Add `once: true` to the step 1 and step 4 writes.
2. Canvas performance and reduced-motion rework (P1 above).
3. RAM delta chip, recovery-cost meter, honest RAM size.
4. Shadowed-record dimming.
5. Scan "still read N more" bracket.
6. Laser path clear of the header.
7. Remove the ghost rows.
8. Quiz copy (steps 3 and 11).

### Batch 4: 4.2 (`lsmTree.js`, `LsmStage.jsx/.css`, `lsm.js`)

1. Crash-step goal plus refusal when the memtable is empty.
2. Range reads cyan, and range counted in the meter.
3. Shadowed entries marked before compaction.
4. Step 8 copy (predict, then observe).
5. Dead-space layout.
6. Compaction pacing (750→480 / 380→240 ms).
7. Quiz copy (steps 7 and 13).
8. `banana2` → `blueberry`.

### Batch 5: 4.3 (`bloomFilter.js`, `BloomStage.jsx/.css`, `bloom.js`)

1. Neutral key glyphs instead of amber / mint / violet.
2. Step 6 `focusKey('kiwi')`.
3. Fixed bit size (no jump).
4. All-zero bits marked on a miss.
5. The sizing panel's empty state and colours, plus a y-axis label.
6. Copy and casing fixes.
7. Quiz copy (steps 5, 6 and 10).
8. **DECISION NEEDED:** interactive tiers (or split them into 4.3b).
9. Optional: merge step 5 into step 3.

### Batch 6: 4.4 (`bTree.js`, `BTreeStage.jsx/.css`, `btree.js`)

1. Mobile layout.
2. Compact node mode below scale 0.85, with the inserted key emphasised.
3. Stale-meter handling on a depth change.
4. Step 11 copy trim.
5. Drop the emoji.
6. Quiz copy (steps 2 and 4).

### Batch 7: 4.5 (`storageRace.js`, `RaceStage.jsx/.css`, `race.js`)

1. Longer races (`VIS` 6500, minimum lane time 1800 ms), frozen lane trails, finish captions.
2. Neutral bars with a single mint winner on total time.
3. A five-round summary table on the stage once all have run. Rework step 12 around it.
4. Quiz copy for steps 1, 4 (split), 6 and 11.
5. Steps 5 and 10 copy: move the explanations into stage callouts and shell output.
6. Scorecard overflow.

### Batch 8: 4.6 (`columnStorage.js`, `ColumnStage.jsx/.css`, `columns.js`)

1. AND overlay grid fix.
2. Raw-facts scroll containment.
3. Row-file fit plus a "+N rows" cue at 1280×720 and 390.
4. Buffer-query highlight.
5. Drop the CPU chip and add 4-bit instruction brackets.
6. Run-count colour logic.
7. Scramble popover placement.

### Batch 9: 4.7 (`vectorIndex.js`, `VectorStage.jsx/.css`, `vectors.js`)

1. Mobile layout.
2. Result colours (cyan returned, mint only for true neighbours).
3. Label avoidance.
4. Units and axis labels.
5. "Searching…" only while searching.
6. Done headline "You took Chapter 4 apart."

---

## 5. Rules I'd change

- **Amber's meaning: DECISION NEEDED.**
  - The house rule says amber = disk / writes, but `index.css` documents `--amber` as "disk, durable things, matches", and the stages follow the token file: range hits in 4.2, kiwi/qty matches in 4.6, keys in the inverted index.
  - Pick one meaning. I'd remove "matches": a match is a read result, so it should be cyan.
  - If the owner prefers amber for "the rows that satisfy the predicate", write it into the house rule. Then it stops looking like a violation.
- **Meter placeholder rule.**
  - Reword it to: *"Meters that describe the last event show "—" until it happens. Meters that describe the current state show their true value, including 0."*
  - Today "On disk 0 records" (true) and "False positives 0" (no event yet) look the same.
- **"One glow per frame."** It is right for emphasis, but some Ch4 frames legitimately show a path: a B-tree descent, an HNSW hop chain, cyan filter bits across five segments. Allow *one glowing path* (a connected set) as the single glow.
- **Chips only for the storage medium.** Keep it. It is the reason RAM / DISK reads instantly. Just enforce it: the 4.6 `CPU` chip is the only Ch4 violation.
