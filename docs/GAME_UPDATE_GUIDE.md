# Game update runbook

What to do when Battlefield 6 updates, in order. The rules behind each step, the traps and what
the commands do inside are in the [reference](GAME_UPDATE_REFERENCE.md), under the same stage
names; each stage here says which part of it must be read. How the rules came about is in the
[guide as it stood on 21 December 2026](archive/GAME_UPDATE_GUIDE_2026-12-21.md).

The work list is what changed in the files. The patch notes are read once, against that list. One page per
update, the **update record** (`docs/updates/<version>.md` in the research repo), holds the results, the
decisions and the final report.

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
  run" in the update record, and continue.
- **Only these stop, a closed list:**
  1. pushing any repository;
  2. deleting anything outside the update's run folder (renaming the Frosty cache is fine);
  3. a commit to any repository other than the Analyzer and the research repo (the KDM bot's
     `main` is a production deploy);
  4. a `guard` failure, or a hotfix-or-new-build result, that Stage 1 does not cover;
  5. anything that needs the operator in the game, or the game closed.

  A hard blocker (the game running when a capture is needed, a Frosty failure nothing here
  explains) halts the run. Anything else on the list is **held**: go on with all work that does
  not depend on it and put the item in the record.
- **One list at the end.** In-game checks go on [IN_GAME_CHECKS.md](IN_GAME_CHECKS.md), held
  decisions in the record's "Held for the operator".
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
  lesson goes in the record's "After the run" section ([Recording](GAME_UPDATE_REFERENCE.md#recording-what-you-learn)).

## Stage 0 — While a build is installed

Once the game files update, an unexported file of the old build is gone. Every client recorded by Stage 1
or 2 is already the baseline of the next update, so this stage only confirms it.

1. `python scripts/frosty-update-run.py stage0` (`<R>`). It says "not needed" when the newest capture is the
   baseline; otherwise it captures one, records it and verifies the build.
2. Read [KNOWN_SITE_DIFFERENCES.md](KNOWN_SITE_DIFFERENCES.md): those are not changes of this update.

**Done when** the baseline holds the watched routes, graph bodies, sight files and multiplayer
copies of the installed client, and `verify` is clean.

## Stage 1 — Identify the new build

The game must be closed.

1. `python scripts/frosty-update-run.py stage1` (`<R>`; `--dry-run` prints every command). It takes
   the update's one capture, compares it with the baseline and writes `stage1-summary.md`.
2. **Read [the decision](GAME_UPDATE_REFERENCE.md#hotfix-or-new-build)** and decide. It is never
   automated.
   - **Hotfix:** keep the game closed and run the command below. It records the client and makes this
     capture the baseline of the next update. `--why` explains every path and row the hotfix check lists.
     Then add the row to `docs/updates/README.md`, and run Stage 8 if the hotfix's notes list fixes. The run ends here.

     ```bash
     python scripts/frosty-update-run.py hotfix --check "<Stage 1 check folder>" --label <label> --label-source "<text>" --why "<text>"
     ```
   - **New build:** keep the game closed and run the command below. It creates the new build with its
     `BUILD.json`, the run folder and the [update record](GAME_UPDATE_REFERENCE.md#the-update-record), in
     seconds. `--why` is the decision. Then go straight to Stage 2.

     ```bash
     python scripts/frosty-update-run.py newbuild --check "<Stage 1 check folder>" --label <new> --label-source "<text>" --why "<text>" --patch-notes "<address>"
     ```

**Done when** the client, the comparison counts, the watched values and the decision are recorded
in `BUILD.json`, and `guard` passes on the build in use.

## Stage 2 — Capture the new build

1. `python scripts/frosty-update-run.py window --build <new> --check "<Stage 1 check folder>"`
   (`<R>`). When it prints **`YOU CAN PLAY NOW`** and step 2 needs nothing, tell the operator at once. If it reports a job
   not done, keep the game closed, fix the cause and run it again: it does only what is missing, and moves what an
   unfinished job left to `<datamining>\reports\interrupted`. After the message it records and seals the old build.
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
   (`<R>`, about 5 minutes; the game can run from here on). It runs every scan and the comparison of the
   game logic too.
2. `python scripts/frosty-update-record.py fill --build <new>` (`<R>`). It fills the record's measured parts
   and prints what is still open. Run it again after Stage 7 and before the gate.

There is no Stage 4 or 5: they are the reference's
[decoding and diffing rules](GAME_UPDATE_REFERENCE.md#decoding-and-diffing-rules). Read them before
reading any decoded difference.

## Stage 6 — Read the scans

Stage 3 ran them on both builds. Read, in the run folder:

1. **`update-scans.md`**, the "New" and "Gone" parts and the changed names. Judge each new flag by the
   [scan rules](GAME_UPDATE_REFERENCE.md#stage-6--scans): a bug, intended, or already on the bug list.
2. **`graph-diff.md`**: the diff of every graph under CHANGED and NOT READ. Say what it does for players, or
   that its effect is not known.
3. **`gameplay-values.md`**: how the guns look and feel, the soldier and grenades. `fill` copies it into the record's
   "How it plays"; write there in plain words what a player notices. If a first-person motion program changed,
   recheck the motion formulas from its diff; ask the operator for a clip only when the files cannot settle it.
4. **`stage3-summary.md`**: the multi-package scan against the old build.

**Done when** every new flag and every changed graph has a verdict in the record.

## Stage 7 — Account for every changed row

1. `python scripts/frosty-update-run.py lists --old-build <old> --new-build <new> --run <run folder>`
   (`<R>`). A control marked UNEXPECTED, or an unclaimed file in the ledger, is fixed first.
2. **Read [Stage 7 in the reference](GAME_UPDATE_REFERENCE.md#stage-7--assigning-rows)**, then judge
   every line of the run folder's `to-read.md`: a change row, noise (with its kind), or out of scope.
   It holds new content as one line per item, what players gained and lost, and the changes no script explains.
3. Write the record's change rows from the changed files, with the reach of each change.
4. **Read the patch notes once.** Save them with every line numbered, attach each weapon, attachment and
   soldier line to a change row or to "nothing stored", and set the rest aside by subject
   ([how](GAME_UPDATE_REFERENCE.md#reading-the-patch-notes)).
   **Notes and files can be an update apart**: look at every hit `fill` lists under "Changes announced before this
   update", and before writing "nothing stored" or "unannounced", check the resolved bugs and the updates on either side.
5. Classify every new item as live, switched off or future
   ([availability](GAME_UPDATE_REFERENCE.md#availability-of-new-content)).

**Done when** `fill` lists no unjudged change, no unplaced note line and no earlier announced change to look at, no file is unclaimed, the decoder
is unchanged or validated again, and every contradiction between files and notes is settled by a second, different method.

## Stage 8 — Known issues

1. Recheck every entry of [ATTACHMENT_BUGS.md](ATTACHMENT_BUGS.md) from the bug-rules output of
   Stage 3, change the list where the build differs, and run the script again with `--expect-match`
   until it exits 0. Entries it calls manual need someone in the game. Then recheck the [other lists](GAME_UPDATE_REFERENCE.md#stage-8--known-issue-lists). Record the
   result, "no change" included, at the top of [ATTACHMENT_BUGS_RECHECKS.md](ATTACHMENT_BUGS_RECHECKS.md).
2. Read `update-extras` (written in Stage 3) for what the record says besides weapons.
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

   Its differences are the update's site changes. Each must belong to a change row; one that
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

   Every changed line of `git diff data` belongs to a change row. A `LEFT` line, an availability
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
   `data/provenance/data-status.json` lists with no checks (labels, written bug notes). In the record, mark
   every site value that is computed or inferred, and record the site commit and the results.

**Done when** the gate prints PASS (`<R>`):

```bash
python scripts/frosty-update-gate.py --build "<B>" --site "<A>"
```

## Stage 10 — Independent review

Before the run ends, always. **Read [Stage 10 in the reference](GAME_UPDATE_REFERENCE.md#stage-10--the-review)**
for who, what it is given and its checks. Plant the two controls; a review that misses either is
run again. Fix or answer every finding, regenerate whatever a fixed generator wrote, and run the
gate once more.

## After the Analyzer — Slopfield

Slopfield holds a copy of the Analyzer's data, so any value change means a new copy. In `prototypes/fps-range-prototype`
(its own local git repo):

1. `python tools/update.py --run <run folder>` lists what the build changes: game values typed into the code,
   the guns' firing values, models whose game files changed, guns still to be added, and game logic to read again.
2. Correct the typed values it names. For changed models: `--export` (Battlefield closed), then `--write`. New guns and
   sights also need their entries in `tools/guns.py` and `tools/optics.py`, by hand.
3. `node tools/test.mjs` fires every gun and plays a short bot match. It must print PASSED.
4. Commit there. Publishing needs the operator's word: the match server, when nobody is connected, and the copy at
   `prototypes/firing-range/index.html`.

**Done when** `update.py` exits 0, or what it still names is held in the record.

## The final report

The update record is the report. Write its "In plain English" part last, from its own rows: what changed for
players, what changed on the site, content in the files but switched off, held items and in-game checks. Mark
each statement as confirmed by two routes or resting on one worker. The gate passes only when nothing in the
record is open. After the push, close the run folder with the `bf6-run-cleanup` skill.
