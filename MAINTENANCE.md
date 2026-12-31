# Maintenance guide

[Documentation index](docs/README.md) · [Data sources](docs/DATA_SOURCES.md) · [Tests](docs/TESTS.md)

Confirm the branch and affected files before editing. Preserve unrelated local
work. Review data/model changes, presentation changes, historical pages, and
reference research separately.

## Routine validation

```sh
node scripts/validate-data.mjs
node scripts/validate-ship-surface.mjs
node scripts/test.mjs
git diff --check
```

CI runs the first three using Node 20, and a push to `main` is published only when they pass. The local server is
`node scripts/serve.mjs` (port 5174), or `serve.bat` on Windows. No dependency
installation is needed for the normal product suite. UI changes also require the
[manual walkthrough](docs/TESTS.md#manual-ui-verification).

## Update weapons, attachments, or calculations

Start with [file ownership and field contracts](docs/DATA_REFERENCE.md).
`weapons.json` owns base records; `attachments.json`, `ammo.json`, and
`balance_tables.json` own selectable effects and shared policies. Generated
`hit_zones.json` and `ballistics.json` resolve weapon/ammo selections to source
multipliers and projectile records. Ballistics requires an explicit selection;
there is no global coefficient fallback. `COLLATERAL_MULT_OVERRIDE` holds a weapon's own
collateral values; without one the ammunition's value for the weapon class applies
(`ammo.json`, `collateralMult`).

Preserve exact curve points and source decimals. Do not replace exact damage
curves with rounded panel observations. Record source version/path/GUID, field,
raw value, units, hash, and derivation where available. Separate confirmed source
literals from their activation and simulator interpretation. Mark fitted or
assumed effects and retain evidence that conflicts with the candidate.

Preserve existing attachment/ammo catalog order and IDs. **Magazine object-key
order also encodes share tokens.** Append compatible additions; use explicit codec
migration and tests for an intentional ordering change. Confirm availability,
combined slots, point totals, default-build normalization, and composed effects.
Apply each modifier only to its supported aim state and stat axis.

For array changes, check [stat ladders](docs/STAT_LADDERS.md): retain all rows,
repeated endpoints, raw precision and unrelated hashed columns. Preserve the
catalog-to-source sign conversion; sum modifiers before one final clamp. Compare
at least a default build, an affected composed build, and a boundary/exception case.
Update the current guide's table/formula/example alongside the data change.

Run checks proportionate to the change: affected focused tests and data validation
for behavior/data edits, with the full product suite before a combined release.
Inspect an affected UI build when presentation changes. Documentation-only edits
need link, formula and example checks rather than a repeated product suite.
Add a test only for a distinct regression not covered more simply.

## Regenerate attachment modifiers

One command compares every value the site takes from the game files with a build, and writes the
ones that differ:

```sh
python scripts/frosty-check-all.py --build "<datamining>/builds/<build>" --research "<BF6 Frosty Research>" [--write] [--stamp]
```

It gives each script its inputs and order; run a single script by hand only to work on it (its usage
is at its top, its arguments are in [raw mode](#raw-mode)). Afterwards read `git diff data`. A data
section with neither a check nor a written reason for having none fails the run.

| Step | Script | Owns |
|---|---|---|
| tooltips, optic-tooltips | `frosty-attachment-tooltips.py`, `optic-tooltips.py` | `attachment-tooltips.json`, `attachment-names.json` |
| availability | `frosty-availability.py` (only checks) | Which weapons are released; what each weapon offers: `WEAPON_ATTS`, `WEAPON_ERGO`, `WEAPON_ACCESSORY`, `WEAPON_MAG` and `WEAPON_AMMO` lists |
| compatibility | `frosty-attachment-compatibility.py` | Shared rails and attachment dependencies |
| individual-optics | `frosty-individual-optics.py` | Optics in `SIGHTS`, each weapon's sight list, accessory prerequisites |
| point-costs | `frosty-point-costs.py` | Every `pts`, magazine and ammunition cost |
| handling | `frosty-attachment-handling.py` | Grip, laser and magazine handling, reload speeds, animation times, `mobilityInputs` |
| effects | `frosty-attachment-effects.py` | Muzzle, barrel, ergonomics, grip, laser, light and sight effects; ADS, movement, draw and sprint ladders |
| barrel-ads | `frosty-barrel-ads.py` | `BARRELS[].adsTimeTierModByWeapon` |
| weapons | `frosty-weapons.py` | `weapons.json`, `weapon-role-tags.json`, per-weapon recoil and spread bases |
| ammo | `frosty-ammo.py` | `ammo.json` effects, `ballistics.json`, `projectile-lifetimes.json` |
| catalog-values | `frosty-catalog-values.py` | Magazine capacity, defaults and own bullets, deployed bipods, ergonomics fire modes, spread and movement tables, Precision tables, shotgun angles |
| material-grids | `frosty-material-grid-read.py` (research repo) | `hit_zones.json`, `COLLATERAL_MULT_OVERRIDE` |
| importer-data, importer-icons | `build-screenshot-import-*` | `vendor/screenshot-import/` lookup files |

**Reviewed differences.** A value the site keeps different from the files is a row in the script's own
`data-src/overrides*.json`, with the reviewed source value, the site value, the reason and the evidence.
Writers keep it. A row is reported `STALE` when the source moved, `REDUNDANT` when site and source
agree and `UNUSED` when it matches nothing; each is reviewed, not silenced.

**Identities.** `data-src/attachment-identities.json` says which game record is which site attachment,
by record name: one line per name for all weapons, the weapons of each choice where a name differs
between weapons, magazines per weapon, and the records that share a choice's name but are not the one
the game offers. `scripts/attachment_identities.py` joins it to the capture for every script, so a known
name needs nothing on a new weapon; an unknown name needs one line. A listed choice with no record, or
an offered record with no listed choice, fails the availability check. For a new weapon,
`scripts/frosty-new-weapon-lists.py` writes the lists and the new names
([steps](docs/GAME_UPDATE_NEW_CONTENT.md#adding-a-new-weapon)). Weapons and optics have dated files in
`reference-data/provenance/` (`frosty-weapon-identities-*`, `frosty-optic-render-fov-*`,
`frosty-optic-names-*`; the newest is read, `scripts/identity_files.py`).

Rules the scripts rely on:

- Point costs run after the optics step, which resets optic `pts`. Barrels, grips, lasers and lights
  hold one cost for every weapon: a per-weapon source cost there stops the run.
- Compatibility reads the Optic Accessory prerequisites from the latest committed individual-optics
  report, so after a new optic run the command twice.
- New optics are appended to `SIGHTS`, so share-link indices stay stable; each weapon's sight list
  and each accessory's `requiresAny` list are in display order (low-end magnification, then name).
- A choice is offered when it has an ability branch, no kill-switch row stored true and an
  `Equipment_<weapon>` entry ([availability](docs/GAME_UPDATE_REFERENCE.md#availability-of-new-content)).
  A difference is a decision: change the list by hand or add an override row.
- Handling reads grip and magazine moving-ADS spread from the GS binding collection
  `Field_2ffeb6ac` only.
- `barrelDef` is a site rule (Basic wherever it is offered), not the in-game default.

After any of these, check replacement, empty selection, point costs, legacy links, prerequisite
changes and weapon switching. Keep positional URL tokens stable.

`scripts/frosty-assumption-review.py` (Linear Comp and burst evidence) is a research tool: `--check`
compares, `--apply` writes. The [Frosty attachment notes](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/ATTACHMENTS.md#generated-site-values)
record accepted mappings and remaining exceptions.

After reviewing compatibility changes, update the
[Frosty asset findings](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/DATA_GRAPH.md#slots-and-prerequisites)
with source hashes, evidence pointers and limits. In the [research repo](https://github.com/raymdl/BF6-Frosty-Research), run
`python scripts/frosty-watchlist-merge.py --datamining <datamining-root>` to review
collection changes, then add `--write` to save them. Preserve earlier findings.

After a game update, list attachment actions that select more than one modifier
package (research repo):

```sh
python scripts/frosty-multi-package-scan.py --build <build>
```

Add `--out <file>` for JSON. Each hit is a candidate for a full trace and an
in-game check; record confirmed cases in
[attachment bugs and mismatches](docs/ATTACHMENT_BUGS.md).

## Regenerate attachment tooltips

The tooltips come from the four-step raw chain in "Regenerate attachment modifiers"
above: `frosty-attachment-tooltips.py` writes every non-optic tooltip and the iron
sights (raw `AD_*` descriptors and the build's strings, joined to site choices
through `data-src/attachment-identities.json`), and `optic-tooltips.py` adds the individual optics
from the generated optic mapping and the individual-optics report and writes
`data/attachment-tooltips.json` (`--out`, CRLF, committed key order). Approved panel
text is enabled explicitly in `panelLinkageInvestigation` of
`reference-data/provenance/frosty-attachment-identity-followup-*.json` and checked
against the original hardware/UI link (and the screenshot hash when the ignored
capture library is present). A row with `status: linked-text-differs-from-panel` may
also replace a linked English string that differs from the live panel; record the
reason and keep the original pointer. Never replace a missing Frosty string ID with
an unrelated ID that has matching text; keep a removed string's old text only through
a `data-src/overrides-tooltips.json` row. An approved panel does resolve its own
missing string ID for every choice whose linked descriptor carries that ID: those
choices get status `panel-resolved-string-id` and the real ID as their key. A new
magazine with no `AAM_*` record links to the one `_MAG_` descriptor in its weapon's UI
folder whose label is its site id. Optic tooltips stop on any optic that resolves to
no string or to more than one (the game describes optics by class, so models of one
magnification share a string). The runtime JSON is part of the ship surface.

## Regenerate sight drawings

Hovering a sight in the Sight menu shows a drawing of it above the description: the
view from behind the sight, 280 × 210 px, made from the game's models and reticle
textures. There is one drawing per optic (`assets/sights/optic/<sight id>.svg`, 41) and
one per weapon for iron sights (`assets/sights/iron/<weapon id>.svg`, or
`<weapon id>__<sight id>.svg` for a weapon's second iron sight; 72).
`data/sight-previews.json` lists which drawings exist; a sight not listed there shows
its tooltip without a drawing, and the page loads without the file.

The drawings are made outside this repository, by run-folder scripts in the datamining
folder; how each part is sourced and how to draw a new sight is in the research repo's
[sight drawings](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/ATTACHMENTS.md#sight-drawings-2120-17-november-2026)
section. Iron-sight drawings are at the same scale as the 1.00x–2.00x optics (0.48 × on-screen size) and show the gun body around the sight; their rules are in that page's "Iron-sight drawings, second version" section. To bring new or changed drawings into the site:

```bash
node scripts/build-sight-previews.mjs "<optic svg folder>" "<iron-sight svg folder>"
```

It empties `assets/sights/`, copies every drawing whose sight is in
`data/attachments.json`, renames optic drawings to the sight id, and rewrites
`data/sight-previews.json`. Both folders must therefore hold the full set, not only
the new drawings. It prints the counts and one line for each sight with no drawing: a
new weapon or optic shows up there until its drawing exists. Afterwards run
`node scripts/validate-ship-surface.mjs`, look at the new drawing in the Sight menu in
the local site, and update the header date in the same commit.

The in-game screenshots the drawings were checked against are in
`reference-data/Optics/` (not committed), stored as WebP: `Iron sights/<in-game name>_Iron_Sights.webp`
(quality 95; a second iron sight is named for the sight, e.g. `UMG40_CQB_Sights.webp`, which
is lossless) and `Optic screenshots/<weapon>_<optic name>.webp` (lossless; the set of
7 December 2026, with earlier shots in `older/`). A replaced iron-sight shot goes to
`Iron sights/older/` with a line in its `README.txt`. The drawing scripts for the current
build are in the datamining folder under `builds/2.1.2.5/reports/optic-redraw-2026-12-07`
and `iron-redraw-2026-12-07` (use the `build_all.py` from
`builds/2.1.3.0/reports/optic-lert-dots-2026-12-31`, which keeps the LERT's small red dots); `overlay.py` and `iron_overlay.py` there lay a drawing over
its screenshot.

## Reload exceptions and provenance

[data/reload-exceptions.json](data/reload-exceptions.json) records animation
identities/timings, screenshot exceptions, and composed-loadout observations.
Keep stable IDs and the evidence fields required by each record type. Runtime
magazine overrides must agree with the register; `validate-data.mjs` checks them
through `scripts/reload-exceptions.mjs`. Keep observed exceptions until a fix is verified.

[data/provenance/live-baseline.json](data/provenance/live-baseline.json) records
current source identity, roster, and policy. Update it when those change. Keep
reviewed source arrays and input hashes in provenance when needed to explain a
mapping or reproduce a comparison; the maintained runtime numeric contract remains
in `data/`. Do not rewrite historical snapshot hashes to match current files.

## Research and reference work

The [attachment audit](reference-data/attachment-audit/README.md) is separate from
CI and the normal suite. Run its validator explicitly when modifying its records:

```sh
node reference-data/attachment-audit/validate-reference.mjs
```

The canonical JSON drives the review workbook. Raw screenshot paths under
`reference-data/attachment-audit/Weapon Attachments/` and `.local-archive/` are
ignored and not guaranteed on another machine. Retain source identity when adding
visually reviewed captures; OCR output alone is not an accepted value.

Frosty tools require the original local exports/SDK. See the
[current export location and layout](docs/DATA_SOURCES.md#local-frosty-export-location).
### Raw mode

Every `frosty-*` generator named in this file also reads the raw capture directly, so no XML
export is needed. Replace `--root <export root>` (or the tooltip generator's `--frosty-root`) with:

```sh
--raw <build>/capture/collection/raw [--raw <later capture>/raw ...] --descriptors <build>/capture/toolchain/SharedTypeDescriptors.ebx --catalog <build>/capture/collection/asset-catalog.json
```

Later `--raw` folders override earlier ones. When a `collection-fresh-cache` capture is overlaid, add
its catalog as a second `--catalog` after the loaded-cache one: the first catalog that lists a file
GUID decides it, because the fresh-cache catalog also lists leftover assets that reuse a live
asset's GUID, and a GUID that the deciding catalog lists twice stops the run when it is
dereferenced. Outputs written this way carry `"sourceForm": "raw"` and hashes of the raw files;
the key names (`sourceXml`, `xmlSha256`) are unchanged. Add `--known-fields-only` to leave out fields the old XML export never showed. `frosty-assumption-review.py` still takes its
identities from a research audit (`--identity-audit`, `reference-data/provenance/*-2026-10-13.json` there).

The configuration comparison still reads an XML export:

```sh
python scripts/frosty-configuration.py --root "PATH_TO_EXPORT" --build-label <build> --out outputs/frosty/review
python scripts/frosty-configuration.test.py
```

The configuration comparison never writes live data. `--include-optics`,
`--sdk-metadata` and `--identities` select optional inputs. Run `--help` on
`scripts/research-attachment-modifiers.py` or `scripts/verify-shotgun-ammo.py` before
using them; do not promote generated candidates automatically. The SDK metadata
PowerShell helper requires `-FrostyDirectory` and `-OutputPath`.

Never open a material grid with FrostyCmd `export-ebx` or the Frosty editor: the decoder can
exhaust memory. The two grids the hit zones and collateral values are read from are captured raw
(`frosty-update-run.py window`, research repo) and read by the `material-grids` step above.

The local FrostyCmd also has `export-strings` (decode a localization language
asset to `id<TAB>text`) and `scan-string-usage` (find string ids in EBX assets under
path prefixes, with level assets skipped and a 12 GB stop). FrostyCmd is not part of
this repository; [this patch](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frostycmd-string-tools-2026-09-13.patch)
adds both commands. See [weapon display names](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/UI_TEXT.md#weapon-names) for
the procedure.

Distribution exponents and light factors have separate source evidence in the
[evidence index](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/README.md). Preserve the Interdictor
moving-ADS exponent and the light target fields. Do not apply the retained idle
light operand until an idle-state model has been reviewed.

## Documentation lifecycle and historical versions

The repository README stays high-level. The [documentation index](docs/README.md)
defines current guides and their audiences. Put accepted formulas/units/fallbacks
in the responsible guide, unresolved evidence in [limitations](docs/MODEL_LIMITATIONS.md),
and completed plans or dated investigations in [docs/archive/](docs/archive/README.md).
Every archived record must have an explicit status and current replacement in the
archive index. Keep unresolved questions identified when archiving a report.

After moving documents, update Markdown links and machine-readable provenance
pointers. Check current document links/anchors, preserve historical evidence bodies,
and label capture references that are available only locally. Existing
Mermaid diagrams render in GitHub; the SVG illustration remains self-contained.

Keep `v1.4.3.1/`, `v1.3.3.0/`, `v1.3.1.0/`, and `v1.2.3.0/` frozen, with their header links and
ship-manifest entries. These published products are distinct from the narrative
research archive. Never make the current runtime import a historical copy.

## Shipping checklist

Review the final diff and scope; run all routine checks. For UI changes verify
responsive layout, keyboard/ARIA behavior, chart resizing, target-image loading,
sharing/capture and popout behavior. For documentation changes check destinations,
formulas/examples, array coverage and diagram syntax. Confirm archive links and
source pointers, and state which checks could not be performed. List numerical changes, evidence decisions, and presentation-only edits separately
in the handoff.
