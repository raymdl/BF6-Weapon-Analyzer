# Game update runbook

What to do when Battlefield 6 updates, in order. The rules behind each step, the traps and what
the commands do inside are in the [reference](GAME_UPDATE_REFERENCE.md), under the same stage
names; each stage here says which part of it must be read. How the rules came about is in the
[guide as it stood on 21 December 2026](archive/GAME_UPDATE_GUIDE_2026-12-21.md).

The work list is what changed in the files. The patch notes are a watchlist read against it.

Paths used below: `<A>` this repository, where `frosty-check-all.py` runs; `<R>` the
[research repo](https://github.com/raymdl/BF6-Frosty-Research), where every other command here runs;
`<datamining>` the folder that holds `builds/`; `<B>` = `<datamining>/builds/<build>`; `<old>` and
`<new>` the sealed and the new build's label; `<run folder>` a new folder
`<datamining>/reports/weapon-analyzer-research/<date>-update-<new without dots>`; the Stage 1 check
folder is the one `stage1` prints. Start the session with `<A>`, `<R>` and `<datamining>` as its folders.

## Running unattended

One message ("Run the game update process for 2.1.3.0") starts the whole run. Work out where it
is: `guard` passes and the update is not installed, Stage 0; `guard` fails on a new `bf6.exe`,
Stage 1 onward. Carry on to the final report without asking between steps.

- **Choices.** Take the low-risk option, write it and the reason under "Decisions made during the
  run" in the checklist, and continue.
- **Only these stop, a closed list:**
  1. pushing any repository;
  2. deleting anything outside the update's run folder (renaming the Frosty cache is fine);
  3. a commit to any repository other than the Analyzer and the research repo (the KDM bot's
     `main` is a production deploy);
  4. a `guard` failure, or a hotfix-or-new-build result, that Stage 1 does not cover;
  5. anything that needs the operator in the game, or the game closed.

  A hard blocker (the game running when a capture is needed, a Frosty failure nothing here
  explains) halts the run. Anything else on the list is **held**: go on with all work that does
  not depend on it and put the item in the report.
- **One list at the end.** In-game checks go on [IN_GAME_CHECKS.md](IN_GAME_CHECKS.md), held
  decisions in the checklist's "Held for the operator".
- **Commit as you go**, the site and the research repo separately. Never push.

## Ground rules

- **`guard` first**, before any Frosty work: updates install themselves without notice.
- **Every raw capture goes through `<R>/scripts/frosty-capture.py`**, never the collector by hand.
- **One Frosty process at a time.** Check `Get-Process FrostyCmd` before a Frosty step outside
  `frosty-capture.py`; stop it after a failed or stuck export.
- **Never export a level `materialgrid_win32`** with FrostyCmd or the Editor: one reached 52 GB
  and crashed the machine. They are captured raw and read by the bounded reader only.
- **Never write to a sealed build**, and never edit a file under `capture\`.
- **Site values are written by `frosty-check-all.py --write`**, not by hand. What it cannot write,
  it names.
- **In-game names** in everything the operator reads.
- **No edits to this runbook, the reference, the skill or the worker briefs during a run.** A
  lesson goes in the report's "After the run" section ([Recording](GAME_UPDATE_REFERENCE.md#recording-what-you-learn)).

## Stage 0 — While a build is installed

Once the game files update, an unexported file of the old build is gone.

1. `python scripts/frosty-update-run.py stage0` (`<R>`). It stops when the newest capture is
   already the baseline; otherwise it captures one and prints what is left by hand.
   When it stops, still run `record` and `verify`, and do steps 2 and 3.
2. Write `docs/updates/<version>-checklist.md` in `<R>` ([contents](GAME_UPDATE_REFERENCE.md#the-checklist)),
   and the patch-note watchlist once the notes are out.
3. Read [KNOWN_SITE_DIFFERENCES.md](KNOWN_SITE_DIFFERENCES.md): those are not changes of this update.

**Done when** the baseline holds the watched routes, graph bodies, sight files and multiplayer
copies of the installed client, and `verify` is clean.

## Stage 1 — Identify the new build

The game must be closed. If the update arrived without a Stage 0, do its steps 2 and 3 first.

1. `python scripts/frosty-update-run.py stage1` (`<R>`; `--dry-run` prints every command). It takes
   the update's one capture, compares it with the baseline and writes `stage1-summary.md`.
2. **Read [the decision](GAME_UPDATE_REFERENCE.md#hotfix-or-new-build)** and decide. It is never
   automated.
   - **Hotfix:** add the client to the open build as the reference says; run Stage 8 if its notes
     list fixes; report. The run ends here.
   - **New build:** seal the old build, create the new folder and its `BUILD.json`, go on. Compressing
     and verifying the old build waits until the operator can play.

**Done when** the client, the comparison counts, the watched values and the decision are recorded
in `BUILD.json`, and `guard` passes on the build in use.

## Stage 2 — Capture the new build

1. `python scripts/frosty-update-run.py window --build <new> --check "<Stage 1 check folder>"`
   (`<R>`). When it prints **`YOU CAN PLAY NOW`** and step 2 needs nothing, tell the operator at once. If it reports a job
   not done, keep the game closed, fix the cause and run it again: it does only what is missing.
2. **Before that message is passed on, check for new weapons** (a new `AAM_*` map in the catalog
   comparison). For each, capture the descriptors its name list points to that the build does not
   hold, then take the multiplayer copies again
   ([follow-up captures](GAME_UPDATE_REFERENCE.md#stage-2--follow-up-captures)). It needs the game closed.
3. Name the route list for the next update in the `BUILD.json` notes: `capture\raw-routes.txt`, or the
   dated list of a follow-up capture.

**Done when** the only failed routes are files the catalog says were removed, the route
list for the next update is named in `BUILD.json`, and `verify` is clean.

## Stage 3 — What changed

1. `python scripts/frosty-update-run.py stage3 --old-build <old> --new-build <new> --run <run folder>`
   (`<R>`, about 5 minutes; the game can run from here on).
2. Mark each worker step of Stages 6 to 8 "run" or "inputs unchanged" from the
   [table](GAME_UPDATE_REFERENCE.md#stage-3--scale-the-run-to-what-changed). Scripts always run;
   worker time is what is cut.

There is no Stage 4 or 5: they are the reference's
[decoding and diffing rules](GAME_UPDATE_REFERENCE.md#decoding-and-diffing-rules). Read them before
reading any decoded difference.

## Stage 6 — Consistency scans

The scripted ones ran in Stage 3: read `stage3-summary.md` against the previous build's column. Run
the [other scans](GAME_UPDATE_REFERENCE.md#stage-6--scans) whose inputs changed, each with the
previous build as control.

**Done when** every scan ran with its control, or its run-order row says why not.

## Stage 7 — Account for every changed row

1. `python scripts/frosty-update-run.py lists --old-build <old> --new-build <new> --run <run folder>`
   (`<R>`). A control marked UNEXPECTED, or an unclaimed file in the ledger, is fixed first.
2. **Read [Stage 7 in the reference](GAME_UPDATE_REFERENCE.md#stage-7--assigning-rows)**, then judge
   every line of the run folder's `to-read.md`: a checklist row, noise (with its kind), or out of scope.
   It holds new content as one line per item, what players gained and lost, and the changes no script explains.
3. Write the checklist's change rows from the changed files, with the reach of each change.
4. Save the patch notes, number every line, and attach each to a row, to "announced, nothing
   stored" or to out of scope.
5. Classify every new item as live, switched off or future
   ([availability](GAME_UPDATE_REFERENCE.md#availability-of-new-content)).

**Done when** no row is unassigned, no file unclaimed, no note line unaccounted for, every result
cell is filled, changed graph bodies are diffed with a passing control, the decoder is unchanged or
validated again, and every contradiction between files and notes is settled by a second, different method.

## Stage 8 — Known issues

1. Recheck every entry of [ATTACHMENT_BUGS.md](ATTACHMENT_BUGS.md) from the bug-rules output of
   Stage 3, change the list where the build differs, and run the script again with `--expect-match`
   until it exits 0. Entries it calls manual need someone in the game. Then recheck the [other lists](GAME_UPDATE_REFERENCE.md#stage-8--known-issue-lists). Record the
   result, "no change" included, at the top of [ATTACHMENT_BUGS_RECHECKS.md](ATTACHMENT_BUGS_RECHECKS.md).
2. Read `update-extras` (written in Stage 3) for the report's "What else changed" section.
3. If the vehicle archetypes changed, follow
   [vehicle classes](GAME_UPDATE_REFERENCE.md#vehicle-classes-for-the-kdm-bot).

An item goes on IN_GAME_CHECKS.md only by the
[rule for in-game checks](GAME_UPDATE_REFERENCE.md#when-an-in-game-check-is-allowed).

**Done when** every list is rechecked and its statuses are recorded with dates.

## Stage 9 — Update the Analyzer

1. **Compare** (`<A>`):

   ```bash
   python scripts/frosty-check-all.py --build "<B>" --research "<R>"
   ```

   Its differences are the update's site changes. Each must belong to a checklist row; one that
   does not is a missed change or a [known site difference](KNOWN_SITE_DIFFERENCES.md).
2. **New content first,** when there is any: [new weapons, sights and importer data](GAME_UPDATE_NEW_CONTENT.md).
   A new attachment's record name goes into `data-src/attachment-identities.json` before any writer knows it.
3. **Write, then read the result.** The second command (`<R>`) refreshes the site-to-game mapping
   ([what it needs](GAME_UPDATE_REFERENCE.md#site-to-game-mapping)); when it writes a file, run the first again.

   ```bash
   python scripts/frosty-check-all.py --build "<B>" --research "<R>" --write
   python scripts/frosty-update-gate.py --build "<B>" --site "<A>" --write-mapping
   git diff data
   ```

   Every changed line of `git diff data` belongs to a checklist row. A `LEFT` line, an availability
   difference or an override reported STALE, REDUNDANT or UNUSED is a decision: change the site by
   hand, or change the reviewed row in `data-src/overrides*.json`. Repeat until every check passes
   and no section is `UNCHECKED`; then run it once with `--stamp`, the only way the verified-through labels move.
4. **Leftovers and removals.** Remove every override the change makes obsolete, in every file that
   holds one. For every value the diff removes, confirm in the raw file that the game no longer
   stores it ([why](GAME_UPDATE_REFERENCE.md#stage-9--applying-changes)).
5. **Tests and labels.** Run the tests of the changed areas and settle failures by the
   [test rule](GAME_UPDATE_REFERENCE.md#when-a-game-change-breaks-a-test). Update the header date,
   the page description, the provenance of changed weapons and `data/provenance/live-baseline.json`. Look at the changed values in the
   local site.
6. **What no script compares.** Read against the raw file every changed line in a section that
   `data/provenance/data-status.json` lists with no checks (labels, written bug notes). In the checklist, mark
   every site value that is computed or inferred, and record the site commit and the results.

**Done when** the gate prints PASS (`<R>`):

```bash
python scripts/frosty-update-gate.py --build "<B>" --site "<A>"
```

## Stage 10 — Independent review

Before the final report, always. **Read [Stage 10 in the reference](GAME_UPDATE_REFERENCE.md#stage-10--the-review)**
for who, what it is given and its checks. Plant the two controls; a review that misses either is
run again. Fix or answer every finding, regenerate whatever a fixed generator wrote, and run the
gate once more.

## The final report

`docs/updates/<version>-report.md` in `<R>`: what changed on the site; what else changed; content in
the files but switched off; held items; in-game checks; every test removed, updated or skipped; the
cache file that can be deleted; the commits ready to squash and push. Mark each line as confirmed by
two routes or resting on one worker. After the push, close the run folder with the
`bf6-run-cleanup` skill.
