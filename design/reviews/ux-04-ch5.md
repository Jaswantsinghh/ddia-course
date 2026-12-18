# UX review 04: Chapter 5 (5.1 to 5.4)

Reviewer: Mira (principal product designer). Scope: `compatibility`, `binary-encoding`, `writer-reader`, `dataflow`. I walked every step of each lesson in Chrome at 1568×779. I tried wrong answers first and pressed buttons out of order where a step has more than one. I also read the step scripts, sims, stages and `Ch5Stage.css`.

Screenshots: `SS/` = `C:\Users\jaswa\AppData\Local\Temp\claude-chrome-screenshots-hC0Iaz\`

Not covered: I did not resize to 1280×720 or 390×844. Three other reviewers share the same Chrome window, so resizing it would have broken their sessions. The mobile notes below come from reading the CSS (`@media (max-width: 900px)` in `Ch5Stage.css`), not from seeing it. The player/home reviewer should check those sizes.

---

## 1. Verdict

**Overall: 6.5 / 10** (craft 6.5, clarity 6.5, learning design 7).

Chapter 5 teaches the right ideas in the right order. It is honest about failure: a note gets lost silently, old weights get misread as money, a customer gets charged twice. The sims are real: byte counts are computed from real encodings, and the varint maths is correct. Wrong-order clicks mostly get a guard message and never break the sim. That base is strong. Three things hold it back:

1. **The stage forgets what the lesson asks you to compare.** 5.1's "Object in memory" panel and 5.3's "Reader's schema" panel each show only the latest result. So "v1 skips, v2 defaults" and "reader A works, reader B fails" are never on screen side by side, even though those comparisons are the point of the steps. Panels also carry stale state into later steps (5.1's memory panel still shows "s3 · v1 code" after s3 is upgraded). And every done screen freezes on the broken state, not the fixed one.
2. **The decisive moment is told, not shown.** Five lessons-worth of payoff lives in card prose or in a terminal line that gets truncated:
   - 5.1: the encode step never shows encoding.
   - 5.2: the rename step's "identical bytes" has no visual proof, and the JSON old-record problem the card describes is never staged.
   - 5.3: the byte-by-byte misread is only described in the next card.
   - 5.4: the idempotent replay appears only as a truncated shell line.

   Wrong-order guards also print only to the shell, about 900px from where the learner clicked.
3. **Craft and legibility in the bytes views:**
   - Group labels run into each other ("tag 1 · text7 bytes"PX-4471"").
   - The key payoff text is truncated ("90 ← the old we…").
   - Markdown lists render as literal "- " lines.
   - Learning-critical labels use `--text-3` at 10–11px, which is about 3.5:1 on `--cell`.
   - Large empty areas: the bottom 60% of 5.2's bytes panel, all of 5.3's "Where" view, and 5.4's RPC panels.

Spending one memorable moment per lesson on these points (section 4, batch C) would move the chapter to about 8.5.

---

## 2. Lesson by lesson

### 5.1 Compatibility: old code meets new data · **7 / 10**

**Keep**
- The three-panel model (servers → object in RAM → table on disk) is the right mental model. It makes "decode, change, encode, write back" visible.
- The trap step is the best moment in the chapter. Nothing errors, the note is just gone, the "Delivery notes lost" meter turns rose, and the shell says "nothing reported an error".
- The wrong-answer feedback in "Where did the note go?" points back at evidence ("Look at which server wrote PX-4471 last"). That is good tutoring.
- Meters show "—" until the first event, per the house rule.

**Findings**

**[P1] Two reads, one slot: the comparison disappears**
- Where: step 4 "Old code reads new data, new code reads old", `Memory` in `Ch5CompatStage.jsx`.
- Evidence: `SS/screenshot-1797507839738-84.jpg` (after the v2 read) and `-85.jpg` (after the v1 read, the v2 result is gone).
- Principle: comparison needs juxtaposition, not memory. Step 5 then asks the learner to name *two different reasons* that are no longer on screen.
- **Proposal:** keep both decoded objects. In `ch5Compat.js`, change `memory` to `memories: { [server]: {...} }`, keyed by server. In `Memory`, render up to two `.c5-obj` cards stacked, each headed "s2 · v1 code" or "s1 · v2 code", with the newest on top at full opacity and the older one at `opacity: .7`. Clear `memories` in `upgradeNext` for the upgraded server, which also fixes the stale-object bug.
- Acceptance: in steps 4–5 the learner sees the v1 card ("not understood: note") and the v2 card ("note "" default") at the same time.

**[P1] "Watch the middle panel… then it encodes it" shows no encoding**
- Where: step 3 "Write a record old code has never seen".
- Evidence: `-74.jpg`, `-75.jpg`. The object appears in RAM and the record appears on disk. Nothing in between.
- Principle: if the card names a process and says "watch", the stage must show that process. Otherwise the learner learns to stop watching.
- **Proposal:** in `addNote`, add a 450ms `encoding: true` phase between memory and db. During it, render a one-line byte strip under the object in `Memory` (`.c5-encstrip`: 12 grey 6px cells sliding right with `x: 0 → 24`, amber border only on the newest cell). Under reduced motion, show the strip statically for the same duration. Also mark the new field: give `.c5-field` an `is-new` class when `m.ver === 2 && f === 'note'` (mint left border 2px plus a "new in v2" small tag).
- Acceptance: a learner can point to the moment the object became bytes. The `note` row in RAM is visibly the new thing.

**[P1] The prediction prompt has no commitment, and the stage already gives the answer away**
- Where: step 6 "Let old code update a new record" ("guess what it will look like afterwards") and the quiz in step 7.
- Evidence: `-91.jpg` (the label "what v1 can't see" sits on the note), `-95.jpg` (the shell and stage spell out the answer before the quiz).
- Principle: predict → observe → explain only works if the prediction is recorded before observing. As built, the step-7 quiz tests whether you can read the shell ("wrote 3 fields · the note is gone").
- **Proposal:** move the quiz *before* the action. Make step 6 a `choice` step: "A v1 server will update PX-4471's status. What will the note look like afterwards?" Options: "unchanged" / "gone" / "the update is refused". Then make step 7 the `do` step that runs it, with the explain text as the card body afterwards. Remove `markNote`'s "what v1 can't see" label until after the run.
- Acceptance: the learner commits to a prediction with nothing on screen revealing the answer.

**[P1] Three-button fix with a hidden required order**
- Where: step 8 "Keep what you don't understand".
- Evidence: `-106.jpg` and `-107.jpg`. "mark…" with no note prints only "wrote 3 fields" (a silent no-op). Restore then mark without the fix loses the note again and the meter climbs to 2, with no hint that the switch was skipped.
- Principle: when order matters, show the order, or make every order teach something.
- **Proposal:** (a) Number the step: put "1 · 2 · 3" in the `cmd-p` slot (allow an `n` field on actions in `Lesson.jsx`; render `n` in place of `$`). (b) In `updateStatus`, when `!('note' in stored) && s.lost` (no note on the record), refuse with a warn: "PX-4471 has no note to protect: restore it first". When `!s.keepUnknown && 'note' in stored && s.lost >= 1`, keep the behaviour but change the output to "…the note is gone again: the v1 decoder still drops unknown fields".
- Acceptance: every wrong order produces a line that names the next correct action.

**[P2] The success moment is under-celebrated, and the cost meter keeps the spotlight**
- Where: step 8 after the fix.
- Evidence: `-110.jpg`. The third meter reads "Delivery notes lost **2**" with "since the fix, notes survive". The only success signal is a small mint line in RAM.
- **Proposal:** once `kept ≥ 1`, swap the third meter for "Notes kept by v1" with value `kept` and class `is-ok` (mint top border; add `.meter.is-ok` to `Stage.css`). On the DB record, show `<small>survived a v1 write</small>` next to note in mint for 2s. Show the kept *value*, not only the field name: "kept aside, untouched: note = "leave with neighbour…"".
- Acceptance: the frame after the fix reads as a win at a glance.

**[P2] Rose used for a successful read**
- Where: step 4, v1 read. The "not understood, so not in the object: note" box uses `.c5-unknown` with a rose dashed border, but the card says "Both reads worked".
- Principle: rose means cost or danger. Here it tells the learner something broke when nothing did.
- **Proposal:** use `.c5-unknown` with a neutral `var(--line-3)` dashed border by default. Use rose only when `m.changed` exists and `!m.keeping` (the write-back case).
- Acceptance: rose appears only in steps 6–7.

**[P2] Stale memory panel and a static rollback quiz**
- Evidence: `-116.jpg`. "s3 · v1 code" is still shown after all servers run v2. In `-122.jpg` the done frame still shows the old object and "notes lost 2".
- **Proposal:** clear `memory` in `upgradeNext`. For the "Rolling back" quiz, add `stage: { rollback: true }`. That draws s1 with a dashed border and the "v1" badge plus `<small>rolled back</small>`, so the question is staged.
- Acceptance: no panel shows a server version that doesn't exist.

**[P2] The v2 delta is invisible on server cards**
- Evidence: `-70.png`. v1 and v2 cards differ only by a brighter badge border, and ", note" sits in grey text.
- **Proposal:** in `Servers`, render the known-fields string as tokens and wrap `note` in `<b className="c5-delta">` (colour `var(--text)`, 1px underline `var(--line-3)`). Badge: v2 gets `background: var(--cell)` plus `color: var(--text)`.
- Acceptance: you can tell which servers know about notes without reading the badge.

**[P3] "Roll out to the rest" is busywork.** Two clicks, nothing learned. Either fold it into step 9's quiz ("upgrade the rest, then answer") or give it a beat: after the last upgrade, note in the shell "keep-unknown is still on in the v1 build you might roll back to". That sets up the rollback quiz.

### 5.2 Binary encodings: same record, fewer bytes · **6.5 / 10**

**Keep**
- Byte-by-byte encoding with a live count is a great idea, and 66 vs 25 lands well in the meters.
- The varint maths line ("124 + 17×128 = 2,300") is accurate and generous.
- Tag reuse silently turning weight into money is a vivid failure, and the wrong-order guard ("change the schema first") works.

**Findings**

**[P1] Byte-group labels collide and distort the byte layout**
- Where: "Field tags" row, `.c5-group small { white-space: nowrap }` in `Ch5Stage.css`.
- Evidence: `SS/screenshot-1797508128444-141.png`. "tag 1 · text7 bytes"PX-4471"" reads as one string, and the 1-byte key `0a` takes about 90px because its label sets the width.
- Principle: in a lesson about counting bytes, visual width must follow byte count. Labels must not merge.
- **Proposal:** make the label not set the width. Add `.c5-group { min-width: 0 } .c5-group small { max-width: 100%; white-space: normal; line-height: 1.25; overflow-wrap: anywhere }`. Split key labels into two lines in `encodeBinary`: `label: 'tag 1', sub: 'text'`, rendered as `<small>{label}<br/>{sub}</small>`. Add `gap: 4px 6px` between groups inside `.c5-item` and keep `12px` between items.
- Acceptance: each byte cell keeps its 25px width whatever its label says, and no two labels touch.

**[P1] The rename step argues a JSON problem the stage never shows**
- Where: step 5 "Rename a field".
- Evidence: `-155.jpg`. The card says old JSON records "still say weightGrams, so new code looking for massGrams won't find it". The stage simply re-encodes the one record with the new name, so JSON looks fine. "identical after the rename" is 11px `--text-3`.
- Principle: show the claim, or don't make it.
- **Proposal:** on `rename`, keep the pre-rename JSON as `oldJson` and render a second, dimmed JSON row labelled "a record written last year". Outline its `weightGrams` cells in rose with `<small>new code looks for massGrams: not found</small>`. For binary, briefly flash the tag-2 key byte with a mint outline (600ms) and change the header to "binary · 0 bytes changed" in `--text`.
- Acceptance: the asymmetry (JSON breaks, binary doesn't) is visible without reading the card.

**[P1] Payoff text truncated**
- Where: step 7, decoded old record.
- Evidence: `-169.png`: "90 ← the old we…".
- **Proposal:** in `.c5-decoded .c5-sf`, set `grid-template-columns: 34px minmax(0,1fr) minmax(0,1.4fr)` and allow `white-space: normal` on the last span. Put "← the old weight" on its own line as `<small>`.
- Acceptance: the full sentence is visible at 1280px.

**[P1] Step 3 front-loads five new terms before the first click**
- Where: "Encode it with field tags" (binary encoding, Protobuf, tag number, key byte, length, value, hexadecimal: three paragraphs).
- Evidence: `-140.jpg`.
- Principle: just-in-time definitions. The hex note matters only once a hex byte is on screen.
- **Proposal:** cut the card to the first paragraph plus "Compare the two sizes in the meters". After encoding, show the hex explanation as a stage callout pinned to the first key byte (`.c5-callout`, 11.5px `--text-2`, 1px `--line-3` border, a caret pointing at `0a`): "Shown in hex: 0a is tag 1 · text, not ten."
- Acceptance: the card body is 60 words or fewer, and the hex note appears next to the byte it explains.

**[P2] Field names are the dimmest cells**
- Where: JSON row, `.c5-cell.is-name { color: var(--text-3) }`.
- Evidence: `-132.png`.
- Principle: the card says "notice which bytes are field names". The thing to notice should get the emphasis, not lose it.
- **Proposal:** `.c5-cell.is-name { color: var(--text-2); background: var(--rose-wash); border-bottom: 2px solid var(--rose) }`. Also wrap cells per token (group by `field`+`part` into `.c5-tok { display:inline-flex; gap:4px }`) so `weightGrams` never breaks across lines.
- Acceptance: the 30 name bytes jump out, and no token is split across lines.

**[P2] Varint bits detached from the bytes, and the legend is wrong**
- Evidence: `-148.png`, `-150.png`. "bold = another byte follows", but the last byte's bold bit is 0. The seven payload bits are dim grey.
- **Proposal:** render each byte's 8 bits directly under its cell inside the varint group (`.c5-bitcol`, 9.5px mono). Show the continuation bit in `--text` at weight 700 and the payload bits in `--text-2`. Legend: "first bit: 1 = another byte follows · 0 = last byte". Use a neutral highlight for the weight group (`--line-3` top border), not cyan: cyan means data in motion.
- Acceptance: each bit sits under the byte it belongs to, and the legend is true for every byte.

**[P2] Weight buttons have no selected state, and byte growth doesn't animate**
- Evidence: `-151.jpg`. You can't see which weight is current, and going from 1 to 3 bytes just snaps.
- **Proposal:** render the three weight actions as a segmented control (`kind: 'segment'`, see batch A4) with `aria-pressed`. Wrap varint value cells in `<AnimatePresence>` with `initial={{ width: 0, opacity: 0 }}` and a 180ms ease-out. Under reduced motion, a 1px amber outline flash with no width animation.
- Acceptance: the current weight is visibly pressed, and new bytes visibly arrive.

**[P2] "Old records misread: all"**
- Where: step 7 third meter.
- Principle: meters show numbers. "all" also overclaims from one decode.
- **Proposal:** make `decodeOld` decode three seeded "last year" records (`oldBins`). Meter: `3 / 3` with sub "decoded with no error · all wrong".
- Acceptance: the meter is numeric and backed by what the learner saw.

**[P2] The rose accent on "decode an old record" gives the outcome away**
- Evidence: `-159.jpg`. This breaks the house rule "command buttons never give away an answer".
- **Proposal:** drop `accent: 'rose'` from that action and from 5.3's "decode with a guessed field order". Keep rose accents only for actions that inject a fault the learner has chosen ("the reply gets lost", "email service crashes").
- Acceptance: no command's colour predicts its result.

**[P3] Quiz tests recall of the previous card.** "Remove it and never reuse its tag" restates step 6. A transfer question would test the idea: "Old code reads a record written with a new tag 4 it has never seen. What happens?" (skips it: forward compatibility). Keep the current one as the explain.

**[P3] Done frame shows the corrupted schema.** On `done`, apply a resolved stage: `stage: { resolved: true }` renders tag 2 as `reserved` (strikethrough, `--text-3`) and `insuredPence` as tag 4.

### 5.3 Writer's and reader's schema: two schemas, one record · **6 / 10**

**Keep**
- The three-panel layout (writer / bytes / reader with "came from") is the clearest diagram of schema resolution I've seen in a course.
- The "came from: data / default / alias of stops / nowhere" column is excellent. Keep it.
- The crash explanation ("7 read as a weight… P is 80…") is accurate and memorable.

**Findings**

**[P0-adjacent P1] The misread is described, never shown**
- Where: steps 3–4.
- Evidence: `-194.png`. The reader shows "weightGrams 7 · guessed" and then "decoding failed: wanted 80 bytes of text". The bytes panel keeps the *writer's* labels ("7 bytes", ""PX-4471"") during a decode that supposedly has no writer's schema, which contradicts "nothing in the bytes says which value is which".
- Principle: this is the lesson's one memorable moment. Show it on the bytes.
- **Proposal:** for `key === 'noSchema'`, have `decodeAvro` return a trace: `[{ at, len, as: 'weightGrams = 7' }, { at: 1, as: 'length = 80 ("P")' }, { overrun: 80 - 21 }]`. In `Bytes`, while `result.raw` exists, replace group labels with the reader's interpretation in rose. Animate a 2px cyan cursor across the cells (120ms per byte, reduced motion: jump). After the last byte, draw a dashed rose bracket that runs past the panel edge, labelled "wanted 80 bytes · 21 left".
- Acceptance: with the card hidden, a learner can explain the crash from the stage.

**[P1] One reader at a time hides the rule the lesson is about**
- Where: steps 5–6, `Reader` in `Ch5SchemasStage.jsx`.
- Evidence: `-200.jpg` → `-201.jpg` (B's failure vanishes when A decodes). By step 7 ("The rules") the stage shows only reader D.
- Principle: the rule ("defaults make evolution safe") is a pattern *across* readers. Show the pattern.
- **Proposal:** add a results ledger under the reader panel (`.c5-ledger`). One row per reader tried: `A · v1 + note` | `note ← default` | mint "decoded"; `B · + insuredPence` | `insuredPence ← nowhere` | rose "failed". 11.5px mono, one line each, newest at the bottom, max 6 rows (it fits the current empty half of the panel). Step 7 sets `stage: { focus: 'ledger' }`.
- Acceptance: at step 7, every claim in the rules card can be pointed at a ledger row.

**[P1] Step 6 packs three ideas and needs a parenthetical patch**
- Where: "Fewer fields, a new name, and old code" covers reader C (removal), reader D (alias) and the old reader (forward compatibility), plus "(It has no note; that was reader A.)".
- Evidence: `-208.jpg`.
- Principle: one idea per step. The parenthetical is a sign the step is overloaded.
- **Proposal:** split it into 6a "Fewer fields and a new name" (C, D) and 6b "Old code, newer data" (the old reader), with its own one-line card: "Now flip it: newer code stopped writing the weight. Can v1 still read it?" Update the quiz text "In step 6" to name the scenario instead of the number ("When v1 read the record written without the weight…").
- Acceptance: each `do` step has two actions or fewer and no parenthetical clarifications.

**[P1] Naming collision: "C" is both a reader and a writer**
- Evidence: `-208.jpg`. The writer subtitle reads "newer code (C), no weight" and the reader header "v1, on data written by C", while "Reader C" is a different variant.
- **Proposal:** rename `WRITER_C.name` to `'v2'` and its label to "v2 (newer code), no weight". Change `READERS.oldReader.name` to `'v1, reading v2 data'`.
- Acceptance: each letter refers to exactly one thing.

**[P1] "Where does the writer's schema come from?" is a slide, not a sim**
- Evidence: `SS/screenshot-1797508377967-215.jpg`. Three text cards, each about 75% empty, under meters left over from reader D.
- Principle: no dead space. Each step should change the system.
- **Proposal:** make it a `do` step with three actions ("write 1,000 records to a file", "store a row in the database", "open a connection"). Each updates one card with a small visual: a file header plus a stack of 1,000 records (counter); a row `[v4] 25 bytes` with a cyan line to a registry table row `v4 → schema`; a handshake line. A shared meter, "Copies of the schema sent", shows `1` against "1,000 records". Hide the decode meters in this view (`Meters` gets `view`).
- Acceptance: each card has one live element, and no meter shows unrelated state.

**[P2] A correct answer marked "not quite"**
- Where: quiz, option A.
- Evidence: `-218.png`. The option is flagged "✕ NOT QUITE" but its explanation begins "That would work".
- Principle: don't punish a true statement. It teaches learners that the quiz is about guessing the author.
- **Proposal:** change option A to something actually wrong: "Giving weightGrams a default in the *new* writer's schema" (the default has to be on the reader's side). Why: "The writer no longer has the field; it's v1, the reader, that needs to fill the gap."
- Acceptance: every wrong option's feedback starts with why it fails.

**[P2] Encode is instant here and animated in 5.2.** That is inconsistent for the same job. Reuse the 5.2 cursor write (55ms per byte) so the 23 vs 25 bytes are felt. Also tie bytes to schema rows: hovering or focusing a writer row outlines its byte groups (`data-field` on groups, `:has()` or state).

**[P2] "Decodes that failed" mixes the deliberate guess with real readers.** Count only `READERS` that use the writer's schema: exclude `noSchema` from `failed` and from the denominator, and label the meter "Readers that failed".

### 5.4 Dataflow: who reads your bytes later? · **6.5 / 10**

**Keep**
- The database sweep (rows read one by one in cyan, defaults filled with a dashed outline) is calm and clear, and the meters (6/6, 10 filled, 0 rewritten) agree with the shell.
- "unknown, not 0 g" is a genuinely senior point, well made.
- The RPC request and reply lanes with a ✕ "reply lost" are the right abstraction. The duplicate charge row in rose lands.
- Guards are thorough ("not yet: switch the idempotency key on first", "crash the email service first").

**Findings**

**[P1] The idempotent replay, the lesson's resolution, is invisible on stage**
- Where: step 8 "Make the retry safe".
- Evidence: `SS/screenshot-1797508749638-254.jpg`. The payments ledger is unchanged, and the shell line is truncated: "…returned the first result · no new …".
- Principle: the fix must be as visible as the bug was.
- **Proposal:** in `send`, when `seen`, push a non-charge entry `{ order, key, replay: true }` to a new `ledgerEvents` list. Render it in `RpcView` as `.c5-charge.is-replay` (mint dashed border, text "retry · key pay-3 → first result returned", `<b>no charge</b>`). Make the "Retries made safe" meter mint (`is-ok`), not cyan.
- Acceptance: after the safe retry, the payments panel shows a mint row next to order 3's single charge.

**[P1] The "Was order 2 paid?" quiz lets the learner see what the checkout can't**
- Where: step 6.
- Evidence: `-233.jpg`. The payments ledger plainly shows "£24 · order 2" while the question asks for the checkout's point of view.
- Principle: perspective-taking questions need the stage to take that perspective.
- **Proposal:** on this step add `stage: { veil: 'payments' }`. Cover the payments panel with `--ink-1` at 85% opacity, `backdrop-filter: blur(3px)`, and the centred text "the checkout can't see this side". Remove the veil on `verdict === 'right'` (pass `revealed` through `show`).
- Acceptance: during the question the learner has exactly the checkout's information, and the reveal is a small "aha".

**[P1] A timeout you can't feel**
- Where: step 5, lost reply.
- Evidence: `-227.jpg`, `-228.jpg`, `-229.jpg`. "waiting for a reply…" flips to "timed out" after 900ms with no sense of a clock.
- **Proposal:** on `.c5-call.is-waiting`, add a 2px bottom progress bar (`.c5-call::after`, width 0 → 100% over the wait time, `--text-3`). Raise the wait to 1,400ms. When it times out, the bar ends at full width and the label changes. Reduced motion: the bar is replaced by a static "timeout in 1.4s" label.
- Acceptance: a learner can describe "it waited, then gave up".

**[P1] "Name it: Brokers, and versions on the wire" is three topics on one stage**
- Evidence: `-263.jpg`. Decoupling (shown) plus RPC server/client upgrade order (not shown) plus durable execution (not shown, not in the recap, not quizzed).
- Principle: every term should be anchored in something the learner did. Orphan terms are noise.
- **Proposal:** keep paragraph 1. Move paragraph 2 to the end of the RPC section as a short info step with `view: 'rpc'` and the server panel labelled "v2" and the checkout "v1". Cut durable execution, or turn it into one recap bullet with a link to a later chapter. **DECISION NEEDED** if durable execution must stay for book coverage.
- Acceptance: every bold term in 5.4 has a stage element on screen when it is introduced.

**[P1] Done screen breaks the house rule and dead-ends a CTA**
- Evidence: the DOM read at the done step: title "Chapter 5, taken apart." (house rule: done headlines start "You …"). The body says "Star or watch the repo on GitHub", but there is no link.
- **Proposal:** title "You followed your bytes through three journeys." Add an `extra` button to the done step (`{ label: 'Watch on GitHub', href: '<repo url>' }`), rendered as `btn btn-ghost` in `card-foot`.
- Acceptance: the title starts "You", and the CTA is clickable.

**[P2] The silent no-op "restart the email service" before any crash**
- Evidence: `-258.jpg` (no shell line). `setEmail` returns `false` with no message when `s.emailUp === up`.
- **Proposal:** in `setEmail`, when `up && s.emailUp`, call `pushTerm('restart the email service', 'it\'s already running: crash it first', 'warn')`.
- Acceptance: every click produces visible feedback.

**[P2] Amber for timeouts and warnings breaks colour semantics**
- Where: `.c5-call.is-timeout`, `.meter.is-warn`, `.term-warn` (shared). Amber means disk and writes.
- **Proposal:** add a neutral warning style: `.c5-call.is-timeout { border-color: var(--line-3) } .c5-call.is-timeout b { color: var(--text) }` plus a "⏱" glyph. In 5.4, reserve rose for the double charge. The shared `.term-warn` question is covered in section 3.
- Acceptance: amber in 5.4 appears only on the broker's stored messages (they are on disk).

**[P2] Data rows reorder and duplicate states are ambiguous**
- Evidence: `-242.jpg`. Retrying order 2 moves it below order 1 (`calls.filter(...)` then append). In the DB view, a stored `""` and a default `""` differ only by a faint dashed outline (`-222.png`).
- **Proposal:** in `send`, update calls in place (`map`) when the order already exists. For default cells, render `<i>""</i><small> default</small>` and drop the outline. Use the `c5-key-default` legend chip in the header, not at the bottom of a mostly empty panel.
- Acceptance: rows never jump, and default values are labelled.

**[P2] Dead space in RPC and broker views; the broker's "empty" ghost slots**
- Evidence: `-225.jpg` (checkout and payments about 85% empty), `-255.jpg` (four "empty" slots break the "no ghost grids" rule).
- **Proposal:** make `.c5-rpc` `align-items: start` with panels `min-height: 0; height: auto` and centre the wire on the row group. Or better, grow the ledger rows to 14px text and 12px padding to fill the space with meaning. In the broker, delete `QUEUE_SLOTS` and render a single "nothing waiting" line when the queue is empty.
- Acceptance: no panel is more than 50% empty after its first event.

**[P2] v5 adds no column.** Today's code is "v5" and expects the same five columns v4 already wrote, so the learner wonders what changed. Make v5 add one column (`deliveredBy`, default `unknown`) so the 2026 row also gets a fill, or call today's code "v4".

**[P3] There is no chapter close.** 5.4 is the end of Chapter 5 but the done screen looks like any other lesson. Add a chapter-complete strip: four ticks for 5.1–5.4, with each lesson's one-line takeaway. That gives a sense of completion and spaced recall.

---

## 3. Cross-cutting patterns (fix once, in shared code)

1. **Markdown lists render as literal "- " and "1." lines** (`Rich` in `Lesson.jsx` has no list support).
   - Evidence: `SS/screenshot-1797507824642-80.png`. Wrapped lines also don't hang-indent.
   - Affects 5.1 (2 steps) and 5.3 (4 steps), plus bTree, ch1Derived, ch1OltpOlap, ch3Graph and lsmTree.
   - Fix: in `Rich`, treat a paragraph whose lines all start with `- ` or `\d+\. ` as `<ul>`/`<ol>`. Add `.card-body ul, .card-body ol { margin: 0; padding-left: 1.1em } .card-body li { margin: 4px 0 } .card-body li::marker { color: var(--text-3) }`.
2. **Feedback lands in the shell, far from the click.** Every guard ("not yet: …") and every payoff line is printed only in the bottom-left terminal, while the learner's eye is on the card at right. Payoff lines are cut by `.term-o { white-space: nowrap; text-overflow: ellipsis }`.
   - Fix (a): in `Lesson.jsx`, after `runAction`, compare `db.term.at(-1)?.id` with the id before the click. If the new line has `tone === 'warn'`, render it under the actions as `.act-note` (12.5px `--text`, 1px `--line-3` left border, `role="status"`), and clear it on the next action.
   - Fix (b): `.term-l:last-child .term-o { white-space: normal }` so the newest output line never truncates.
3. **Single-slot result panels plus stale state across steps** (5.1 memory, 5.3 reader, done frames).
   - Pattern fix: any panel that shows "the result of the last action" in a step comparing actions should keep a short history (2–6 items), newest emphasised.
   - Add a per-step `stage.resolved` (or `enter` seed) for done steps so the final frame is the fixed system, not the broken one.
4. **Configuration actions dressed as commands.** "v1: keep unknown fields" and "checkout: send an idempotency key" are state switches, rendered as one-shot `$` commands in violet. Violet means RAM, which fits the decoder but not the key.
   - Fix: add `kind: 'toggle'` actions in `Lesson.jsx`, rendered as a labelled switch (`role="switch"`, `aria-checked`). Track 28×16px, thumb mint when on. Drop the accent colour.
   - Learners then see a setting that *stays on*, which is the mental model.
5. **No running state on the clicked command.** While `db.busy`, every button drops to `opacity .45` and the one that is running looks the same as the rest. In 5.4 the busy period is about 2.3s, and my retry click during it was swallowed silently.
   - Fix: track `runningIdx` in `Lesson.jsx` and give that button `.is-running` (cyan left border 2px, `cmd-k` shows a 3-dot pulse, `aria-busy="true"`). Keep the others at `.45`.
6. **Contrast of small labels.** `--text-3` (#5f7394) is 3.51:1 on `--cell` (#0f1d33) and 3.87:1 on panels (#0a1322). It is used at 10–11.5px for content the learner needs: byte-group labels, `c5-from`, `meter-s`, `c5-tfoot`, panel subtitles. That fails WCAG 2.2 AA 1.4.3.
   - Fix: add `--text-3-strong: #7a8fb0` (5.1:1 on `--cell`, 5.6:1 on panels) and use it for every Ch5 label that carries information: `.c5-group small`, `.c5-from`, `.c5-th`, `.c5-tfoot`, `.c5-sf.is-h`, `.c5-slot-h`, `.c5-decoded-h`, `.c5-note`. Keep `--text-3` for pure decoration.
7. **Done-screen "Next" button wraps to two lines** on long titles (`SS/screenshot-1797508055135-122.jpg`, 5.1 → 5.2).
   - Fix: `.card-foot .btn-primary { white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis }`, and use the short title only ("Next: Binary encodings →", split on `:`).
8. **Instant view cuts in 5.4 (db → rpc → broker) and in 5.3 ("where").** Wrap view switches in `<AnimatePresence mode="wait">` with an opacity crossfade (200ms out, 260ms in; reduced motion: none). Show a three-segment journey indicator in the 5.4 stage header: `Database · Service call · Broker`, current segment in `--text`, the others in `--text-3-strong`.
9. **Reduced motion is partial.** `MotionConfig reducedMotion="user"` plus the CSS kill switch cover transforms and transitions. 5.4's packet animates `left`, which is not a transform. Please verify, and convert it to `x` with a percentage of the wire width, or snap it under `useReducedMotion()`. Byte-by-byte writes (setTimeout) still run, which is fine because they carry meaning, but keep the total under 1.5s.
10. **Mobile (not visually verified):** at ≤900px `.c5-link { display: none }` removes the broker's connectors, so the flow becomes three unconnected boxes. `.c5-rpc` puts the wire in a 60px row with lanes positioned absolutely at 40%/60%, so the packets will overlap. Replace hidden links with vertical arrows (`.c5-link` rotated 90°, height 28px), and in the RPC stack draw lanes horizontally inside a 72px band with `top: 30%/70%`.

---

## 4. Proposal for the builder

Ship in this order. Each batch is independently shippable.

### Batch A: shared player (Lesson.jsx, Lesson.css, Stage.css, index.css)
1. **List rendering in `Rich`** (cross-cutting 1). Files: `src/lesson/Lesson.jsx`, `Lesson.css`. Accept: 5.1 step 4 and 5.3 steps 4–7 show real bullets with hanging indent.
2. **Inline action feedback** (cross-cutting 2a) and **wrap the newest shell line** (2b). Files: `Lesson.jsx`, `Lesson.css`, `src/stage/Stage.css`. Accept: every "not yet: …" appears under the buttons, and no newest output line ends in "…".
3. **Running state on the active command** (cross-cutting 5). Files: `Lesson.jsx`, `Lesson.css`. Accept: during a 2s action the clicked command is visibly the busy one.
4. **`toggle` and `segment` action kinds** (cross-cutting 4, and the 5.2 weights). Files: `Lesson.jsx`, `Lesson.css`; update `ch5Compat.js` step 8, `ch5Dataflow.js` step 8, `ch5Binary.js` step 4. Accept: toggles have `role="switch"` and keep their on state, and the weight control shows the current value pressed. **DECISION NEEDED**: this adds a new control type to the player's vocabulary.
5. **`--text-3-strong` token** plus Ch5 adoption (cross-cutting 6). Files: `src/index.css`, `Ch5Stage.css`. Accept: every informational Ch5 label is 4.5:1 or better. **DECISION NEEDED** on whether to raise `--text-3` globally instead.
6. **Meter `is-ok` (mint)**. File: `Stage.css`. Accept: success meters (5.1 notes kept, 5.4 retries made safe) are mint, not cyan.
7. **Done CTA**: no-wrap short "Next" label, plus an optional `extra` link button on done steps. File: `Lesson.jsx`. Accept: the button is one line at 1280px, and 5.4 has a working GitHub link.
8. **Resolved done frames**: support `stage.resolved` on done steps. Files: `Lesson.jsx` (no change needed beyond passing `step.stage`) and each Ch5 stage. Accept: every Ch5 done screen shows the fixed system.

### Batch B: Chapter 5 correctness and copy (small, safe)
1. 5.4 done title → "You followed your bytes through three journeys." (`ch5Dataflow.js`). This is a house-rule fix.
2. 5.3 rename writer "C" → "v2"; quiz wording no longer says "In step 6"; replace quiz option A (`ch5Schemas.js`, `sim/ch5Schemas.js`).
3. Remove `accent: 'rose'` from 5.2 "decode an old record…" and 5.3 "decode with a guessed field order" (house rule: buttons don't give away answers).
4. 5.4 `setEmail` already-running warning; update calls in place in `send` (`sim/ch5Dataflow.js`).
5. 5.1 `updateStatus` guidance messages for wrong order; numbered fix steps; clear `memory` on upgrade (`sim/ch5Compat.js`, `ch5Compat.js`).
6. 5.2 decoded-row truncation fix; 5.2 meter "3 / 3" with three seeded old records (`Ch5BinaryStage.jsx`, `sim/ch5Binary.js`).
7. 5.4 v5 adds `deliveredBy` (or rename to v4) (`sim/ch5Dataflow.js`, `ch5Dataflow.js`).
8. Rose only for real loss in 5.1 `.c5-unknown`; neutral timeout styling in 5.4 (`Ch5Stage.css`).

Accept: the one-line criteria in each finding above.

### Batch C: the four memorable moments (one per lesson; highest learning payoff)
1. **5.1 predict-then-break**: move the "where did the note go" choice before the v1 update, show encoding in step 3, and keep both decoded objects (`memories`). Files: `ch5Compat.js`, `sim/ch5Compat.js`, `Ch5CompatStage.jsx`, `Ch5Stage.css`.
2. **5.2 the rename that breaks JSON but not binary**: old JSON row with "not found" plus a mint "0 bytes changed" flash, and labels that no longer collide. Files: `sim/ch5Binary.js`, `Ch5BinaryStage.jsx`, `Ch5Stage.css`.
3. **5.3 watch the guess fall off the end**: trace-driven relabelling of bytes in rose plus an overrun bracket, and the results ledger across readers. Files: `sim/ch5Schemas.js`, `Ch5SchemasStage.jsx`, `Ch5Stage.css`.
4. **5.4 the veiled ledger and the visible replay**: veil the payments panel during "Was order 2 paid?", timeout progress bar, mint replay row. Files: `ch5Dataflow.js`, `sim/ch5Dataflow.js`, `Ch5DataflowStage.jsx`, `Ch5Stage.css`.

Accept: for each lesson, a tester who covers the card can explain the core failure from the stage alone.

### Batch D: structure and density
1. Split 5.3 step 6 into "fewer fields and a new name" and "old code, newer data".
2. Make 5.3 "Where does the writer's schema come from?" an interactive three-action step with a "copies of the schema sent" meter; hide unrelated meters in that view.
3. Shorten 5.2 step 3 to 60 words or fewer and move the hex note into a stage callout.
4. Move 5.4's RPC versioning paragraph into the RPC section; cut or relocate durable execution (**DECISION NEEDED**).
5. 5.4 journey indicator plus crossfades between views; remove broker ghost slots; reduce RPC dead space.
6. Chapter-complete strip on the 5.4 done screen (**DECISION NEEDED**: a new done-screen variant).

Accept: no `do` step has more than two concepts, and no stage view is more than 50% empty after its first event.

### Batch E: responsive (after visual verification at 390×844 and 1280×720)
- Vertical connectors in the stacked broker and a fixed RPC lane band (cross-cutting 10). Files: `Ch5Stage.css`. Accept: at 390px every flow still reads left to right or top to bottom, with visible connectors.

---

## 5. Rules I'd change

- **"No ghost grids / filler" vs teaching placeholders.** Ch5 breaks this rule in three places: 5.1's "a v1 object has three slots… empty", 5.3's "parcelId? not decoded" rows, and 5.4's broker "empty" slots. The first two do teach, because they show the *shape* the data will fill, especially "note: no slot in v1". I'd change the rule to: "no placeholders unless the empty shape is itself the lesson; then label it as a shape, never as fake data." Under that rule, 5.1 and 5.3 stay (restyled as `--line-3` outlines with no "empty" text), and the 5.4 slots go.
- **The `.term-warn` amber colour.** The semantic palette leaves no colour for "warning / not yet", so every lesson borrows amber (the disk colour). I propose a sanctioned neutral warning: `--text` plus a `⚠` glyph, with no hue. Hue stays reserved for the five meanings.
- **"Command buttons never give away an answer" should say what accents mean.** Proposed wording: "Accent colour on a command describes what the learner *chooses* to do (inject a fault = rose, write = amber), never what will *result*." That keeps the "reply gets lost" and "email crashes" rose buttons and removes the two decode ones.
