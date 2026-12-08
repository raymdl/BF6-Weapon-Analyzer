# Update process plan (8 December 2026)

Agreed between the session that reviewed the 2.1.3.0 update and an independent Fable 5.2
reviewer, after the operator asked for a strategic fix in place of rule-per-incident additions.
It replaces the first draft of this file (same day), whose numbers the reviewer corrected.

## What the evidence shows

Checked against the checklists, run folders and commit times of 2.1.2.5 and 2.1.3.0.

- **The run is not long.** The whole 2.1.3.0 run, site integration and review included, took
  about 2.5 hours (install 07:06, close-out commit 09:36). Capture is about 60 minutes of
  that, integration about 45, the review about 25.
- **The follow-up research was asked for; the guide edits were the problem.** The work after
  the run was research the operator requested while away from the game, replying from a
  phone between other work. It spanned about 7.5 hours by commit times, which is elapsed
  time, not working time. The research itself is not a process cost. What went wrong is
  that each finding was turned into a guide rule the same day: 121 lines added in five
  commits. Three of the seven corrections it recorded were to its own first readings, not
  to the run.
- **The guide only grows.** 890 lines after the 10 November rewrite, 1,264 now. The skill,
  the worker briefs and the guide already contradict each other in four places.
- **Scaffolding is rebuilt each run.** Wrapper scripts, the route list, the raw indexes, the
  graph diff and the Stage 6 scan scripts are copied from the last run folder and edited.
  Maintained scripts take their inputs in four different ways, and a run-folder script that
  read one capture folder is how 99 icons were lost.
- **Nothing accounts for changed files.** 3,610 routes changed in 2.1.3.0; the weapon diff
  read 540. No step checks that every changed, added or removed file was read by something.
  The Switchblade, the kill-feed cell and the non-weapon kill-switch rows were all changed
  files no reader claimed.
- **The same things are found twice.** Stage 6 and Stage 8 report the same bug entries, and
  five mechanisms answer "what is offered".
- **Errors that escaped the run** were caught by nothing scripted: 8 records errors, a stale
  mapping file (10 icon links), and a wrong site commit caught only by the review.

## The plan

Six steps plus one added the same evening (2a). Each is useful on its own if an update lands
the next day. Only 2a needs Frosty and the game closed. Steps 2 to 6 are checked by replaying
the saved 2.1.2.5 to 2.1.3.0 pair; 2a is tested live on the installed build.

| # | Step | Size | State |
|---|---|---|---|
| 1 | **Document fixes.** Skill cut to a pointer. Brief K level with guide Stage 10. The unused patch summary and briefs C and D removed. The Interdictor Precision tree moved to bug entry 22. Stage 9 owned by the main session. The same-day research-method rules taken back out of the guide. An edit freeze on update day and a bounded follow-up. | 1 to 2 h | Done 8 December |
| 2 | **One gate command.** It runs the ten site checks, the checklist site check, the records check, an empty-cell check and a generator-hash check (the mapping file gains the generator's hash), and exits non-zero on any failure. One control per check. Run before the review and before the report. | 3 to 4 h | Next |
| 2a | **One capture window, then "you can play".** The game must be closed only while Frosty captures. On 2.1.3.0 that was about 55 minutes (install 07:06; three capture passes and two cache builds, 07:19 to 07:55; multiplayer copies and sight files to 08:00), and the icon atlas capture ran separately at 13:34. Change: build the full file list from the new catalog first and capture once on a rebuilt cache; run every Frosty job of the update in that one window (graph bodies, sight files, icon atlases, multiplayer copies); then message the operator that the game can be started while the rest of the run works from saved files. Target about 25 to 30 minutes (estimate). Needs Frosty and the game closed to test. Agreed by the operator 8 December; the polling delay after the install stays as it is. | 4 to 6 h | After step 2 |
| 3 | **One way to read a build.** Every maintained script takes `--build` and finds the capture folders itself, in the order the site checks use (main capture, rebuilt-cache capture, multiplayer copies, later folders winning). | 4 to 6 h | |
| 4 | **Runner `stage3` and `lists`.** Raw indexes, the changed-route list, the four change lists with their controls, the always-run scripts, and a summary file per stage. Expected counts for the saved pair stored in the repo, so a script change is tested by one command. | 3 to 4 h | |
| 5 | **Route-coverage ledger.** Each reader writes the routes it read with a verdict. Every changed, added and removed route ends in one of four counted states: decoded, hash-listed only, out of scope by path class, or unclaimed. Any unclaimed route fails the run. A per-build acknowledgements file claims a path group with a written reason. Includes a path-prefix option on the weapon diff so vehicle and gadget routes have a maintained reader. | 5 to 7 h | |
| 6 | **Assignment rules.** The generic noise and out-of-scope rules kept as one maintained file with its helpers, plus a small per-build file, for all four lists. | 3 to 4 h | Optional; first to drop |

Total about 23 to 33 hours with 2a.

**Do not run `bf6-run-cleanup` on the 2.1.3.0 run folder until steps 3 to 6 are checked.**
It is the fixture they replay.

## Deferred until one real update has exercised steps 1 to 5

- The Stage 6 scan scripts as maintained scripts with stored baselines, and merging Stage 6
  with the Stage 8 bug list into one defect pass.
- A scripted availability census, and a kill-switch state census in place of the diff.
- Splitting the guide into a runbook and a reference, and moving the incident history.
  When it is done: every old line lands in exactly one new file, checked mechanically; every
  runbook step names the reference section that is mandatory when its inputs changed; briefs
  and scripts that cite guide sections are updated in the same change; and a fresh session
  replays Stages 3 to 8 on the saved pair from the new files as the acceptance test.
- A review of the runbook every third update, exempting guards against rare, costly
  failures (material grids, sealed builds, file-version ordering).

## Standing rules this sets

1. **A lesson becomes, in this order:** a check in the gate command with a control on a
   saved pair; a line in reference material; a guide line only when neither is possible.
2. **No guide, skill or brief edits on update day.** Lessons go in the report's "After the
   run" section and are reviewed in a batch. A script fix needed to finish the run is
   allowed and recorded in the checklist.
3. **The follow-up is bounded:** the "what else changed" output read in full, each new
   weapon through the roster-wide checks, and the community check. More than that is
   research the operator asks for.
4. **The main session integrates the site** by running the generators that write. Workers
   do the new-weapon parts A, B and C as proposals only. Changes to existing weapons and a
   new weapon stay separate steps and commits.

## Not settled

- Token cost of any step: no 2.1.3.0 row recorded tokens. The runner should stamp times and
  each worker's final report should give its tokens.
- Who wrote `M\integrate.py` in the 2.1.3.0 run folder was inferred from its place, not
  confirmed.
