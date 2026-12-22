# Game update: new weapons, sight drawings and screenshot import data

Three parts of Stage 9 of the [game update runbook](GAME_UPDATE_GUIDE.md), kept apart because
most updates need none of them. Stage and section references are to the
[reference](GAME_UPDATE_REFERENCE.md) unless a section here is named. Read a section only when its condition holds:

| Section | Applies when |
|---|---|
| Adding a new weapon | The update adds a weapon |
| Sight drawings for new weapons and optics | The update adds a weapon or an optic, or the Stage 7 sight list has a row for a sight the site draws |
| Screenshot import data for new weapons and attachments | The update adds, removes or renames a weapon or attachment, changes a point cost, or changes what a weapon offers |

## Adding a new weapon

Finish the Stage 2 descriptor check and the Stage 7 availability census first.

1. **What the commands create, and what they need.** Give the weapon an identity row in a new
   dated `frosty-weapon-identities-*.json` (the research scripts and update readers read it too), then create its record with
   `python scripts/frosty-weapons.py <RAW> --strings <strings> --write --add <site id>` (`<RAW>`: the
   [raw mode](../MAINTENANCE.md#raw-mode) arguments): every
   field of `data/weapons.json` the game holds, and its role tags. It ends with the fields to write by
   hand (`cal`, `damageStatus`, `damageSource`, `provenance`). Then list what it offers:

   ```bash
   python scripts/frosty-new-weapon-lists.py <RAW> --strings <strings> --self-test
   python scripts/frosty-new-weapon-lists.py <RAW> --strings <strings> --weapon <site id> [--answers <file>] [--write]
   ```

   The self-test treats every current weapon as new and must report 0 wrong. The second command
   matches each attachment, magazine and ammunition record that is offered to a site choice
   (magazines by their card label, "20 FAST" being `20_fast`), prints what it left out and why
   (kill switch on, no ability branch, not in the equipment list), and prints a QUESTION for each
   record it cannot settle. Get the operator's answer to each question and put it in the answers file. `--write` fills the lists
   and adds record names the site has not met to `data-src/attachment-identities.json`; it refuses while a question is open or while the
   weapon is [not released](GAME_UPDATE_REFERENCE.md#availability-of-new-content).
   `frosty-check-all.py --write` then fills the values: costs, effects, handling, magazines,
   projectiles, hit zones, collateral, Precision table, names and texts. Settle everything it still
   reports. When it stops on an offered sight whose UI record is not settled, add an `opticLinkReviews` row
   (pattern: `frosty-attachment-identity-followup-2026-12-08.json`) and run it again. New attachments on existing weapons are only reported by the availability step: add the
   id to the weapon's list, and its record name to `data-src/attachment-identities.json` when that
   does not know it yet.

   **The update readers are a second opinion, for the next new weapon only.** They are older code for the
   same job as the commands. If they find nothing the commands missed, delete them after that weapon, with
   steps 2 to 4 here, except what `frosty-bug-rules.py` imports. One worker each, all reading raw files through
   `scripts/frosty-ebx-decode.py`: A, weapon records; B, ammunition, ballistics, hit zones, damage
   curves, collateral; C, attachments, magazines, optic categories, tooltips, dependencies. The readers are in the research repo under
   `scripts/update-readers/` (see its README): set the build label and a new working folder in
   `settings.json`, run `regnames.py`, then the parts.
2. **Each part proves its method first:** it reproduces the site's values for every existing
   weapon from the new files and names the cause of every mismatch. A method that cannot
   reproduce the roster is not used.
3. **Parts write proposals, not site files,** and the proposals are compared with what the commands
   wrote; a difference is settled in the raw file. Proposals are fragments keyed by target file and JSON path,
   with the route and field of each value, plus what was not found.
4. **The main session checks the proposals against the files**, resolves cross-part
   dependencies (magazine ids, reload exceptions), and integrates.
5. **Site defaults:** basic barrel, standard ammunition, regular magazine, nothing else,
   whatever the in-game default is.
   **Class-keyed site rules.** A new weapon can be built on another class's template. Compare
   it with its class-mates on every site rule that is keyed on weapon class and list each
   exception in the proposal (2.1.3.0: the Mk 1 Mod 0 is a DMR built on the Mk 24's template
   with one fixed 75 m zero). Known class-keyed rule: the zero selector (`isZeroableWeapon()` in
   `ui/app.js`); `frosty-weapons.py` writes the lock for one that stores a single distance.
6. **Rows per weapon:** `data/provenance/live-baseline.json`, and the weapon and ammunition counts in `README.md`
   and `docs/`.
7. **Check in the local site** that each weapon loads with its magazines, ammunition and
   attachments, and compare with the operator's in-game panel where the loadouts match.
8. **Operator list:** menus and default attachments come from the equipment list and the
   weapon files, not from an in-game look. Only what passes Stage 8, "When an in-game check
   is allowed" goes on IN_GAME_CHECKS.md; file values that look like game errors go to
   ATTACHMENT_BUGS.md.
9. **Wiring check, once part C is in the site** (the fire-mode test reads `data/weapons.json`):
   `python -I scripts/frosty-attachment-wiring-check.py --raw <raw root> [--raw <later capture> ...] --descriptors <SharedTypeDescriptors.ebx> --catalog <asset-catalog.json> --new <folders>`
   (usage at the top of the script). It lists attachment effects and gun-sway bindings the new weapons lack or add against the
   roster (bugs 25 and 26). Add findings to the operator list; record confirmed ones in
   ATTACHMENT_BUGS.md as suspected game errors.
10. **Soldier class.** The site applies a class's signature weapon trait by weapon type
    (`sim/soldier-classes.js`, `weaponClass`: assault rifles, SMGs, LMGs, sniper rifles), so a
    new weapon needs no class entry. The `effects` step reads the trait numbers from the weapon
    files (`SOLDIER_EFFECTS` in `data/balance_tables.json`) and reports any weapon that lacks its
    type's trait or carries another. The class and training-path texts come from the in-game Class
    Details screens, so a changed screen is the only signal for them.
11. **KDM stats site name** (held: a commit to the bot repo). The KDM bot takes weapon names
    from `config/bf6-equipment-catalogue.json` in the kdm-discord-bot repo and shows the
    internal code name for any weapon missing there. Add one entry per new weapon:
    `"wp_ar_mrgga": { "name": "Mk 24", "class": "ar" }`.
    - **Name:** the weapon's `name` in this repo's `data/weapons.json` (the in-game name from the
      UI metadata, Stage 7), copied exactly; never typed from memory or taken from GameTools.
    - **Id:** the GameTools id is the stat id in
      `Persistence/StatCategories/StatCategoryTrees/Category_Hardware`: list its `wp_*` strings
      and take the one added for the weapon, whose suffix is the weapon's internal code name
      (NSW4, internal Devgru: `wp_crb_devgru`). The class is the id's prefix. Stat ids can arrive
      builds before the weapon (1.4.3.5 added the four 2.1.1.0 weapons, the NSW4 and the
      unreleased Mk 1 Mod 0, each under its code name). Older ids do not follow it: 46 of the 67
      earlier weapons use other names (`wp_mg_kts100mk8` for Ultimax), so check new ids only.
    - **When:** prepare the entry on release day and hold the commit for the operator. Edit by
      hand (the repo tool takes names from GameTools, which may not have them yet). The commit
      goes on the bot repo `main` (the Mini PC pulls within five minutes). Afterwards compare the
      live `equipment-index.json` with the catalogue for any name still missing. (The 2.1.1.0
      weapons were missed until 18 October.)
12. **Iron-sight drawing.** Once the weapon is in the site data, draw its iron sights
    ("Sight drawings for new weapons and optics" below).
13. **Screenshot import data.** Once the feature is live, refresh the importer's data so the
    weapon and its attachments can be read ("Screenshot import data for new weapons and
    attachments" below).

## Sight drawings for new weapons and optics

The Sight menu shows a drawing of each sight (added 17 November 2026 on 2.1.2.0: 41 optics,
72 iron sights; 73 since the Mk 1 Mod 0, 17 December). A sight without a drawing still works: its tooltip shows the text only. So
this step never blocks the rest of Stage 9, and it runs after the weapon or optic is in
`data/attachments.json`.

1. **Find what needs a drawing.** Run the site script on the current drawing folders; it
   prints one line per sight with no drawing:

   ```bash
   node scripts/build-sight-previews.mjs "<optic svg folder>" "<iron-sight svg folder>"
   ```

   The current folders are `builds\2.1.2.5\reports\optic-redraw-2026-12-07\svg` and
   `builds\2.1.3.0\reports\iron-redraw-2026-12-17\svg` in the datamining folder (the redraw
   of 7 December 2026, after the reticle rework; the iron sights with the Z84M, PW7A2 CQB
   Sights and Mk 1 Mod 0 drawn on 2.1.3.0). The
   script rewrites `assets/sights/` and `data/sight-previews.json`; with unchanged folders
   `git status` stays clean. Expect every new weapon (its iron sights, and a second iron sight if it has one) and every
   new optic. An existing optic added to more weapons needs nothing: an optic has one drawing
   for all weapons.
2. **Move the drawing scripts to the open build, once per build.** They are run-folder
   scripts with the 2.1.2.0 paths written in, and 2.1.2.0 is sealed by then. Copy the script
   folders and their kept inputs into dated folders under the new build's `reports\` and
   change the build paths. The optic scripts are in 2.1.2.5's `optic-redraw-2026-12-07` and still
   read meshes and kept inputs from the sealed 2.1.2.0 folders. The iron-sight scripts are in
   2.1.3.0's `iron-redraw-2026-12-17`, which holds its own inputs; its `README.txt` lists the
   steps for adding or redrawing a sight. Record what had to change in the update
   record's "Decisions made during the run".
3. **Draw** by the recipe in the research repo's
   [sight drawings](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/ATTACHMENTS.md#sight-drawings-2120-17-november-2026)
   section. Each recipe needs FrostyCmd exports of meshes (and for an optic its shader state
   and reticle texture), so `guard` and the one-process rule apply as for any capture.
   - **Iron sights** come from the files alone: outline from the meshes, size from
     MD.Sight.Main and the ADS render FOV (within 5% on all 46 screenshots tested).
   - **An optic's** housing, lens, reticle image, colour, tint, reticle size, line weight
     and red-dot size come from the files since the redraw of 7 December 2026 (`rollout2.py`;
     rules in the research repo's "Optic redraw after the reticle rework" section). Every
     optic is drawn as the view from the aiming eye (eye point, housing, glass and window
     all from the files). Not from the files: the width of the dark ring inside the glass
     edge on round scopes (measured on a screenshot), the lit-centre scale of variables
     with the lens-block flag, and a short list of per-optic choices made on screenshots
     (that section lists them: a mirrored mesh, a hidden mesh piece, which riser, tube
     shading depth).
4. **Operator screenshots, one list at the end.** Put on [IN_GAME_CHECKS.md](IN_GAME_CHECKS.md),
   one row per sight, combined per weapon:
   - every new optic: one aimed screenshot (it sets the dark ring inside the glass edge,
     which the files do not give, so it passes Stage 8, "When an in-game check is
     allowed"; it also checks the housing and reticle drawn from the files: lay the drawing
     over it with `overlay.py` in the optic script folder);
   - a new weapon's iron sights only when the drawing rule fails: the rear sight does not
     land on the sight line (the Z84M and L110 were placed from screenshots), the rule
     picks the wrong rear opening (M60 frame window, SGX wing plates), or the variant
     is ambiguous. `iron_overlay.py` in the iron-sight script folder lays a drawing over
     its screenshot.

   Ask for it aimed down the sight, saved under `reference-data/Optics/Optic screenshots/` as
   `<weapon>_<optic name>.png` (a variable optic adds its zoom, `_<zoom>x`) or under
   `reference-data/Optics/Iron sights/` as `<in-game name>_Iron_Sights.png`. Stored shots are
   converted to WebP: lossless for optics, quality 95 for iron sights. The existing set was
   taken at 2560×1440 with game FOV 103; the same settings keep the measurements comparable. When a screenshot comes back, fit the reticle
   to it, redraw, and remove the row.
5. **Bring the drawings into the site** ([MAINTENANCE.md](../MAINTENANCE.md#regenerate-sight-drawings)):
   run the step 1 command again on the complete folders, check that only the expected "no
   drawing" lines remain, run `node scripts/validate-ship-surface.mjs`, look at each new
   drawing in the Sight menu of the local site, and commit `assets/sights/` and
   `data/sight-previews.json` with the header date.
6. **Existing drawings follow the sight list.** Stage 7's sight list (`sight-changes.tsv`)
   names every sight whose lens block, reticle texture, mesh or eye point changed. Redraw
   those; the rest stand. A changed render FOV shows in the weapon list instead
   (`Field_7768ebf2` on a `WPM_SCP_*` part or a `*_WB`), and changes the drawn size.

Model: the main session or one Sonnet 5.5 worker per sight for the drawing; no Frosty run is
delegated (Workers, "Not delegated"). Check each drawing by eye before it is committed.

## Screenshot import data for new weapons and attachments

The screenshot importer reads a loadout from a screenshot of the game's customisation screen.
It is live on the site (on `main` since late November 2026).
The reader is in `vendor/screenshot-import/` (see its README); its test tooling and test
screenshots stay in the run folder `builds\2.1.2.0\reports\screenshot-import-prototype-2026-11-20`
(datamining folder).

The reader has two data files in `vendor/screenshot-import/`: `import-data.json` (weapons,
choices with points, iron-sight costs, names), built from the site data, and
`icon-features.json` (the icon library), built from the game's icon atlases. They go stale
without failing: a weapon missing from them is "not found", and an attachment with a missing
icon, a changed icon or a changed point cost is read as another attachment or left unread. So
refresh them on every update that adds, removes or renames a weapon or attachment, changes a
point cost, or changes what a weapon offers, not only for new content. Like the sight drawings,
this never blocks the rest of Stage 9. It runs after the site data and the new site-to-game
mapping file are final.

1. **Inputs.** `window` (Stage 2) exported the new build's icon atlas pages into
   `builds\<build>\reports\attachment-icon-atlases-<date>`; decoding them is still by hand and needs no
   Frosty. Copy the `scripts` folder of the latest finished set
   (`builds\2.1.3.0\reports\attachment-icon-atlases-2026-12-08`, 137 pages) into it, change the build and
   multiplayer-copies paths, and run `mp_textures.py`, `decode_all.py` and `decode_ad.py` (not
   `export_textures.py`: `window` did that). `decode_ad.py` must also read `capture\collection-fresh-cache`;
   without it choices whose descriptors moved to `Shared` lose their icon. The set is finished when it holds
   `pages`, `sprites.json` and `ad-refs.json`; until then the importer check fails. This is part of the
   unattended run, not a held item.

   Both scripts take the newest attachment mapping and descriptions files from the research
   repo, so both files must be the new build's ([mapping](GAME_UPDATE_REFERENCE.md#site-to-game-mapping)).
2. **Rebuild:** `frosty-check-all.py --write` compares both files with the site data and the build and
   rewrites them when they differ. By hand, in this order (the data script alone leaves the sight labels out):

   ```bash
   node scripts/build-screenshot-import-data.mjs
   python scripts/build-screenshot-import-icons.py --build "<datamining>/builds/<build>"
   ```

   The first writes `import-data.json` from the site data the way the loadout sidebar lists it
   (`availableAttachments` and its points in `sim/loadout.js`), so the importer offers exactly
   what the site offers, Optic Accessory choices included. It also writes each choice's tile
   label, the short name a hovered tile shows ("CRYO", "20 FAST"): the attachment's `AD_*` asset
   from the mapping's `uiLink.assets`, and that asset's label from the descriptions file. It also
   writes each weapon's rails and the slots on them (`mounts`), which the reader uses for
   empty-slot labels; it stops if a weapon offers a grip, laser or light on a slot with no `mount`.
   The second decodes the AAM records for the optics and the optic accessories (cached per build in
   `.local-archive/screenshot-import-build/`), writes `icon-features.json`, and adds the optics'
   tile labels to `import-data.json`. Optic accessories stay unlabelled (the site's Secondary Optic
   choice covers several). Read the counts each prints.
3. **Check coverage.** The icon script ends with every site choice that has no icon. On 2.1.2.0
   that is one: the M1014 8 Rnd magazine. A choice without an icon is still offered by cost and
   checked by the stat panel, but a new weapon or attachment in that list needs a look at its
   icon link (the mapping's `uiLink.assets`, or the optic's AAM record). Iron sights are in the
   list too. Their icon comes from the weapon's "Iron Sights" AAM record; one named otherwise, or
   a weapon's second irons (M16A4, M4A1, PW7A2, UMG-40), needs a row in the icon script's
   `IRON_AD` or `IRON_SPRITE` table. The reader takes irons by cost where no optic shares it, and
   uses the icon to tell the two sets apart and on the bolt actions, whose optics cost the same.
   The M16A4's two sets share one icon, so its tile reads as the main irons.
   Optic accessories get their icons from the same AAM records (their `OpticAccessory` atlas
   sprites). The reader treats a tile on the accessory spot, right of the sight in the top row,
   as an accessory, and no tile elsewhere as one. On 2.1.2.0 every accessory choice has an icon.
   Two kept test screenshots show an equipped accessory: 43 (L115, Anti-Glare Coating) and 44
   (M16A4, Canted Iron Sights). They have no recorded text reads, so only the `--real` run checks
   them.
4. **Run the reader check** on the kept test screenshots, from the run folder, against the
   site's reader: set `ENGINE` to the site's `vendor/screenshot-import` folder and run
   `node web-scratch/test-recognize.mjs`, then again with `--real`. Screenshots taken before the
   update that show a changed cost or icon no longer read fully; that is expected (the importer
   supports the current game version only), so drop them from the checked set with the reason
   and do not add handling for them.
5. **A new weapon has no test screenshot.** One screenshot of its customisation screen is the
   only check of its header name and icons; put one row per new weapon on
   [IN_GAME_CHECKS.md](IN_GAME_CHECKS.md) and import it on the local site when it comes back.
6. **Commit** the two data files with the header date, as a site change.
