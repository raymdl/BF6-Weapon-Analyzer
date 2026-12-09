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
| 2 | **One gate command.** It runs the ten site checks, the checklist site check, the records check, an empty-cell check and a generator-hash check (the mapping file gains the generator's hash), and exits non-zero on any failure. One control per check. Run before the review and before the report. **Built 8 December:** `scripts/frosty-update-gate.py` (research repo). On 2.1.3.0 it passes in 109 seconds and its five controls are caught. Its first real run found two things: the mapping file was stale after the KTS100 rename, and regenerating it left the records check failing until the records were refreshed. A sixth check, the site data validation, was added since it is the push and CI gate. The guide's pointer to the gate is not written yet: 8 December is an update day, and the plan's own rule holds guide edits until the day after. | 3 to 4 h | Done; in the guide (Stage 9 and 10 gates) |
| 2a | **One capture window, then "you can play".** The game must be closed only while Frosty captures. On 2.1.3.0 that was about 55 minutes (install 07:06; three capture passes and two cache builds, 07:19 to 07:55; multiplayer copies and sight files to 08:00), and the icon atlas capture ran separately at 13:34. Change: build the full file list from the new catalog first and capture once on a rebuilt cache; run every Frosty job of the update in that one window (graph bodies, sight files, icon atlases, multiplayer copies); then message the operator that the game can be started while the rest of the run works from saved files. Target about 25 to 30 minutes (estimate). Needs Frosty and the game closed to test. Agreed by the operator 8 December; the polling delay after the install stays as it is. **Built 8 December.** The collector takes `-ExtendBaselineFile` and `-ExtendRulesFile`; `frosty-capture.py --extend-from <previous catalog>` passes them, with the rules in `scripts/update-route-rules.json` (research repo); `frosty-update-run.py stage1` captures that way, and `frosty-update-run.py window --build <new build> --check <check folder>` copies that capture in as the new build's capture, runs graph bodies (IDs from the new `frosty-graph-ids.py`), strings, multiplayer copies, sight files and the atlas page export, and prints `YOU CAN PLAY NOW`. Tested: a replay from the 2.1.2.5 list and catalog on a rebuilt cache gave the same 44,143 routes as the morning's three passes, 44,055 captured with every SHA-256 equal and the same 88 failures, in 14 minutes (19:02 to 19:16; the test folder `reports\onepass-test-2026-12-08` was a duplicate of the capture and was deleted the same evening on the operator's instruction); the derived graph IDs are the build's 298 plus the two added by hand; the comparison no longer counts the 1,785 capture-added routes as missing in the baseline. Not tested live: `window` (dry run only, since 2.1.3.0 already holds each folder) and the copy step; the first real use is the next update, with the guide's separate commands as the fallback. | 4 to 6 h | Done; in the guide (Stages 1 and 2); `window` first live run at the next update |
| 3 | **One way to read a build.** Every maintained script takes `--build` and finds the capture folders itself, in the order the site checks use (main capture, rebuilt-cache capture, multiplayer copies, later folders winning). **Built 8 December.** `scripts/buildpaths.py` (research repo) gives a build's capture folders in one order (capture, rebuilt-cache part, pre-update captures, later captures by date, multiplayer copies last; a folder counts only if its identity file names the build's newest client, which leaves out the Stage 1 check captures and an earlier hotfix client's folders), plus its catalogs, descriptors, strings and file index. The weapon diff, equipment-list diff, registry diff, multi-package scan, visual recoil census, bug rules and vehicle archetypes take `--build` or `--old-build` and `--new-build`; the update extras, the update readers and the site's `frosty-check-all.py` read through it. Replay on the saved pair: the index of 2.1.2.5 is identical to the run's and that of 2.1.3.0 has the same hashes plus the 64 routes captured after the run; the weapon diff, equipment-list diff, registry diff and vehicle archetypes are byte-identical to the morning's outputs; the recoil census differs only in its files-read count; the bug rules and the multi-package scan differ only where the site changed after the morning run (the new weapon added to the identities file and the mapping, checked by rerunning the morning's exact command); the gate passes. Not switched: the sight comparison (it still takes index files, which `buildpaths.py index` writes) and the Stage 1 scripts, which compare a check folder and not a build. | 4 to 6 h | Done |
| 4 | **Runner `stage3` and `lists`.** Raw indexes, the changed-route list, the four change lists with their controls, the always-run scripts, and a summary file per stage. Expected counts for the saved pair stored in the repo, so a script change is tested by one command. **Built 8 December.** `frosty-update-run.py stage3 --old-build <old> --new-build <new> --run <folder>` writes the shared inputs and runs the always-run scripts on the new build and the old one (5 minutes on the saved pair); `lists` runs the four change lists and their three controls and writes `lists-counts.json`; `lists --selftest` replays 2.1.2.5 to 2.1.3.0 into a temporary folder and compares with `scripts/update-expected-2.1.2.5-2.1.3.0.json`. Replay: all four lists and all three controls are byte-identical to the morning's files. The replay found three things: the morning's weapon-diff control command had failed with a usage error and its file was an older one; the first folder order in `buildpaths.py` let an earlier capture replace a pre-update capture (fixed: one date order); and a build is now read as of its newest client only, with multiplayer copies left out of a control whose other side has none. | 3 to 4 h | Done |
| 5 | **Route-coverage ledger.** Each reader writes the routes it read with a verdict. Every changed, added and removed route ends in one of four counted states: decoded, hash-listed only, out of scope by path class, or unclaimed. Any unclaimed route fails the run. A per-build acknowledgements file claims a path group with a written reason. Includes a path-prefix option on the weapon diff so vehicle and gadget routes have a maintained reader. **Built 8 December.** The weapon diff, equipment-list diff, registry diff and sight comparison take `--routes-read <file>`; the weapon diff also takes `--prefix`, `--exclude` and `--include-added`, and `lists` runs it a second time over `common/hardware/` and `common/gameplay/` (`sem-changes-other.tsv`) so vehicles, gadgets, soldier files and new weapon files are opened by a maintained reader. `frosty-update-ledger.py` then gives every route one state and exits 1 on any unclaimed route; `lists` runs it with the generic classes in `scripts/update-scope-rules.json` and the build's `docs/updates/<build>-route-acks.json`. On the saved pair: after the review fixes, 17,517 routes (3,610 changed, 148 changed with no old copy captured, 13,019 added, 740 removed); 2,408 decoded, 358 opened only, 13,221 out of scope by class, 1,530 hash-listed under eleven written acknowledgements, 0 unclaimed; without the acknowledgements file 1,421 are unclaimed and the command fails. The acknowledgements name what the 8 December run did not decode with a maintained reader: 697 UI metadata files and 69 unlock tables (read by run-folder scripts), and about 560 mode, HUD, progression and option files that were only listed. | 5 to 7 h | Done |
| 6 | **Assignment rules.** The generic noise and out-of-scope rules kept as one maintained file with its helpers, plus a small per-build file, for all four lists. **Built 8 December for the weapon diff only.** `scripts/frosty-update-assign.py` holds the rules that need no decoded file (layout defaults, graph re-bakes, offsets, index shifts, and grouping of the same field moving the same way on a family of files), with the build's new layout fields in `docs/updates/<build>-assign-rules.json`; `lists` runs it and writes `assign-start.tsv`. Checks: on the control list all 4,105 rows get the same group and assignment as the morning's hand-rebuilt script; on the 3,371 rows of 2.1.3.0 it settles 620 as noise, 601 of them the same as the morning's final assignment, and the other 19 are noise-kind rows inside the new weapon's own files, which the morning run put in the new-weapon group; no row the morning judged a real change of an existing weapon is called noise. Left with the reader: 190 rows the morning called noise from decoded context (string-id re-pairing), 66 out of scope, and naming the 1,365 groups. **Not done:** the registry, sight and equipment lists. Their assignment scripts mix the generic rules with decoded files and the site's own tables, so lifting them is a rewrite, not a move; left until one more update shows which of their rules repeat. | 3 to 4 h | Done for the weapon diff; the other three lists not done |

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
   allowed and recorded in the checklist. The rule is against a rule per incident on the day
   it happens; a planned review of the whole procedure is not bound by it (operator,
   8 December 2026: the guide, skill and runner references for steps 2 to 6 were written
   that evening on that basis).
3. **The follow-up is bounded:** the "what else changed" output read in full, each new
   weapon through the roster-wide checks, and the community check. More than that is
   research the operator asks for.
4. **The main session integrates the site** by running the generators that write. Workers
   do the new-weapon parts A, B and C as proposals only. Changes to existing weapons and a
   new weapon stay separate steps and commits.

## Considered and dropped

- **A gate check for class and perk text** (8 December). The site's class popup text is
  hand-written in `sim/soldier-classes.js` and no check reads it. Dropped by the operator:
  the wording changes rarely, a perk rework would be in the patch notes, and a miss costs
  one stale sentence. Checked by hand on 2.1.3.0: no class or perk string changed.

## Not settled

- Token cost of any step: no 2.1.3.0 row recorded tokens. The runner should stamp times and
  each worker's final report should give its tokens.
- Who wrote `M\integrate.py` in the 2.1.3.0 run folder was inferred from its place, not
  confirmed.

## Review of the built steps (8 December 2026, evening)

One fresh Fable 5.2 worker read every unpushed change of steps 2 to 6 with none of the build
session's reasoning (about 260k tokens). It confirmed the route extension, the list replay, the
gate and the folder order on the real builds, and found defects that were fixed the same evening:

- **A build made by `window` would have failed the site checks.** The copied capture's catalog
  comes from a rebuilt cache, which gives one file GUID to two assets (1,195 in 2.1.3.0), and the
  multiplayer-copies script and `frosty-check-all.py` both needed a `collection-fresh-cache`
  catalog that such a build did not have. Fixed: `window` keeps the rebuilt-cache catalog as
  `collection-fresh-cache` and takes the loaded-cache catalog in a catalog-only pass (27 seconds,
  run once on 2.1.3.0: 531,177 assets, no shared GUID, as the morning's). The ten site checks pass
  on a scratch build of that shape. Stage 1 no longer compares raw files against a
  `collection-fresh-cache` that holds only a catalog.
- **`buildpaths.py` read almost nothing for a newest client with no archive Head** (the guide's
  template had 0; a hotfix entry had none). Now an error, and the guide asks for the Head. A
  multiplayer-copies folder older than the newest client is left out.
- **`window`:** the copy is made under a temporary name and renamed; the check folder's Head must
  match `BUILD.json`; copied files lose the sealed build's read-only flag; a job whose output is
  there is skipped, so a second run finishes a failed one; a missing toolchain file is flagged;
  the mesh list is taken only from `sight-files-<date>` folders.
- **Ledger:** 148 files changed by the catalog but not held by the old capture were in no list
  (now their own kind of change); added and removed files a reader only opened are "opened only",
  not "decoded"; a decode failure is unclaimed whatever its class; the material-grid curve data
  is no longer filed as geometry.
- **First assignment:** a layout rule is noise only while the field takes one value across its
  class in the list. The control still matches on all 4,105 rows and the 2.1.3.0 counts are
  unchanged.
- **Checks:** the control row counts are compared on every run, not only in the self-test; the
  stored counts now include the ledger and the second diff; the gate prints INCOMPLETE and exits 2
  when a check is skipped, and its self-test fails when a control cannot be built.
- **Claims corrected above:** the unclaimed count without acknowledgements, and which clients a
  build is read from.

Not changed, by decision:

- The weapon diff keys routes by their stored letter case; a route stored in different case in
  two builds would be missed. There are none in the saved pair.
- The graph re-bake and index-shift rules of the first assignment go by file name and field
  alone; a real change inside a graph source shows in the graph-body diff.
- The self-test's fixture is the open build, so a later capture there can move its counts.
- The gate does not check unticked checklist rows (a step not run yet).
- The Stage 1 comparison does not count a failed capture-added route; it is in `capture.txt`.
- `window` has still not run end to end; the copy step is the part never executed.
