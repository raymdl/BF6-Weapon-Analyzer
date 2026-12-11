# Data sources and provenance

## September 13 source integration

The current model uses explicit projectile and hit-zone selections for 69 weapons
and 366 ammo choices. Collateral values come from the named ten-row source table
with the operator-confirmed final index clamp. Regeneration uses 5 s plus the
source ammo delay; sway compares supported amount factors against the default
loadout; spotting multiplies source factors against the existing 54/150 m bases.
The spotting bases and native composition remain model assumptions.

Source spread exponents now drive `radius = spread * U ** exponent`: usually 0.5,
with 0.67 for moving ADS on Interdictor. Controller recoil uses 0.95 (2.1.1.0; 0.8836 before) in the
existing platform amount model. The decoded light fields supply all 137
supported light/combination selections.
Selected lights are modeled as active; idle recovery is not simulated.

Reproduction uses [projectile extraction](../scripts/frosty-ballistics.py),
[hit-zone extraction](../scripts/frosty-hit-zones.py), and
[collateral generation](../scripts/frosty-collateral.py). The collateral generator
reads the retained compiled trace, not a new XML export. Source paths, hashes,
field identities and comparison evidence are indexed in
[provenance](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/README.md). The
[Frosty weapon notes](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/WEAPONS.md) record the decisions;
[model limitations](MODEL_LIMITATIONS.md) separates configuration from native proof.


[Documentation index](README.md) · [Data reference](DATA_REFERENCE.md) · [Stat ladders](STAT_LADDERS.md)

## Attachment source generation

Four generators now read current XML operands for barrel ADS, grip/laser/magazine
handling, sniper brake amount steps, and Linear Comp/burst recoil. Retained audits
supply identities and source joins, not replacement numeric values. Generated
reports retain field paths, GUIDs and hashes. The burst review follows nested
fire-mode selectors; field source status and simulation support are separate.

The [Frosty attachment notes](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/ATTACHMENTS.md#generated-site-values)
records 233 unique barrel selections, 1,487 handling selections, 16 sniper brake
pairs and 53 Linear Comp/burst pairs. These generated reports date from September 2026
and cover the 63 weapons of that time; the four Season 5 weapons' values were read
from raw 2.1.1.0 files in the update commit (`016013a`). Two belt-box description mismatches remain recorded as possible bugs; their
unsupported spread penalties were removed after matched screenshot review. The
[description mismatch list](ATTACHMENT_BUGS.md) tracks all reviewed text and data conflicts.
The [maintenance workflow](../MAINTENANCE.md#regenerate-attachment-modifiers)
provides the commands. Availability also requires a reviewed site/menu identity.

The [compatibility generator](../scripts/frosty-attachment-compatibility.py)
separately reads physical slot assignments from root-listed ability branches and
prerequisite attachment IDs from `Equipment_*` records. Its
[evidence](../reference-data/provenance/frosty-attachment-compatibility.json)
covers 1,523 offered mount choices and 309 dependency entries: 25 rules map to
offered attachments on five weapons. The 283 Optic Accessory entries become 127
`accessory` rules on 60 weapons. They name individual optics, which are site sight choices
([individual optics](../reference-data/provenance/frosty-individual-optics-2026-10-21.json));
the accessory tooltip lists the weapon's optics that do not allow it. The PP-19 30/53-round screenshots corroborate
the dependency interpretation. Native hashed enum semantics and live overrides
are not inferred. The [Frosty collection records](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/DATA_GRAPH.md#slots-and-prerequisites)
retain asset findings and collection/recheck requirements.

## What the current baseline means

Attachment tooltip text is maintained separately from mechanics. The
[display-name and description audit](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/UI_TEXT.md#current-site-mapping)
covers all 3,456 non-optic choices: Frosty UI descriptions, 26 explicitly approved
game-panel transcriptions, and 45 descriptions whose missing string ID an approved
panel resolves. Panel transcriptions preserve the
original unresolved Frosty pointers and do not populate other weapons. The
[reverse inventory](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/archive/FROSTY_UNMATCHED_WEAPONS_ATTACHMENTS.md) separates
known attachment types, possible matches, and records with no known menu counterpart.

[data/weapon-role-tags.json](../data/weapon-role-tags.json) keeps the three Frosty
loadout role tags for each weapon as reference data. The UI does not load it. The
[UI text notes](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/UI_TEXT.md) records the
source records, the Mini Scout range conflict and the related description findings.

[data/provenance/live-baseline.json](../data/provenance/live-baseline.json) identifies
the accepted live dataset and its source policy. It records 69 weapons and five
source records. The baseline combines fields from multiple sources and versions
along one chain: Sym's JSON v1.4.2.0 for base weapon fields; Frosty 1.4.2.5, the
baseline export adopted on 12 August 2026; Frosty 1.4.3.0, reviewed on 16 September
2026 for changed fields only; Frosty 1.4.3.5, checked on 30 September 2026 with no
site value changed (sealed, no record of its own); and Frosty 2.1.1.0 (Season 5),
reviewed on 13 October 2026 from raw files, the open build. A value keeps the
provenance of the build it was taken from until a later reviewed build changes it.
A build named on a single value is therefore the build it was first read from; the
baseline's `lastVerified` record (build 2.1.1.0, hotfixes checked through 22 October 2026)
says separately which build every site value was last checked against. File-level labels keep the two meanings apart. A file's `generatedFrom`
(`data/hit_zones.json`, `data/ballistics.json`, `data/weapon_attributes.json`,
`data/weapon-role-tags.json`) names the build whose files produced it, with `generatedNote` for
parts read later. `data/provenance/data-status.json` lists every data file section with
`verifiedThrough`, the last build on which its generator checks passed; a section no check covers
reads `null` with the reason. Only `scripts/frosty-check-all.py --stamp` writes that file.
The [data-flow atlas](data-flow/SOURCES.md#source-authority-is-field-specific) draws
the chain and lists each build's state.

| Source record | Scope and evidence | Boundary |
|---|---|---|
| `sym-bf6-json`, data version **1.4.2.0**, data version date **18 AUG 2026** | Recorded baseline for base weapon fields and the former damage curves (now Frosty; see below) from [Sym's BF6 JSON](https://sym.gg/legacy/pages/bf6/data/bf6.json); embedded metadata and full-payload SHA-256 checked against the [recorded September 6 snapshot](../reference-data/provenance/sym-1.4.2.0-interdictor.json). | Verification used a user-supplied full payload on 9 September 2026, not a fresh HTTP retrieval. The data-version date and recorded retrieval date are distinct. |
| `frosty-local-export`, labeled 1.4.2.5 | Baseline adopted 12 August 2026. Reviewed local XML exports, per-weapon/attachment provenance, source arrays, and configuration joins ([integration record](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/archive/FROSTY_INTEGRATION.md)). | Version is a user-supplied export label; source literals and their activation/native arithmetic are separate claims. |
| `frosty-update-1.4.3.0`, reviewed **16 SEP 2026** | Reviewed changes only: Interdictor damage curve, hit-zone material and iron-sight cost; VSSM velocity and recoil ([source comparison](../reference-data/provenance/frosty-1.4.3.0-source-comparison-2026-09-15.json)). The build includes the 16 September hotfix client (1.4.3.1). | Values that did not change keep their 1.4.2.5 provenance. The update does not establish native runtime formulas. |
| `frosty-update-2.1.1.0`, reviewed **13 OCT 2026** | Season 5. Raw before/after comparison of the 63 earlier weapons against 1.4.3.5: SVDM and M39 EMR recoil, the console recoil factor (0.95) and the VSSM 10 Rnd description changed; the Mk 24, ELR-40, Z84M and RSPR were added ([checklist](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/updates/2.1.1.0-checklist.md)). The record carries the bf6.exe hash and Frosty archive Head. | Read from raw files, not an XML export. Unchanged values keep their earlier provenance. Open build. |
| `ea-update-notes`, version 1.3.3.0, `status: historical` | [EA's 1.3.3.0 update notes](https://www.ea.com/games/battlefield/redsec/news/battlefield-6-game-update-1-3-3-0), the declared-mechanics source when the baseline was adopted. | Superseded for current mechanics by the 2.1.1.0 notes below. Notes do not supply every internal coefficient or prove unmentioned fields. |
| `ea-update-notes-2.1.1.0`, version 2.1.1.0 | [EA's 2.1.1.0 (Season 5) update notes](https://www.ea.com/games/battlefield/battlefield-6/news/battlefield-6-game-update-2-1-1-0), checked row by row against the raw data in the research repo's [2.1.1.0 checklist](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/updates/2.1.1.0-checklist.md). | Declared changes only; the raw comparison decides what the site applies. |
| In-game captures and attachment audit | Displayed defaults, point costs, labels, attachment changes, and composed-loadout checks. | Panel rounding, capture version, defaults, identity and composition must be retained. A displayed stat is not automatically an exact internal value. |

The Sym record maps the payload's `info.version` and `info.versionDate` to
`sourceVersion` and the ISO-formatted `sourceVersionDate`. On 9 September 2026,
the complete 327,287-byte user-supplied JSON was hashed without reformatting. Its
SHA-256 exactly matches the full-source hash in the retained September 6 evidence
record; its embedded metadata and entire Interdictor object also match that record.
The payload contains 63 weapon records plus a separate `info` object.

The baseline now records that verified hash, the evidence path, and
`retrievedDate: 2026-09-06`. This retrieval date comes from the existing source
record; the upload verification does not establish a new HTTP retrieval date or
the endpoint's present contents. The retained evidence file contains the Interdictor
extract and full-source hash, rather than a complete copy of the source payload.

The earlier recorded 1.3.3.0 snapshot's 25 July 2026 retrieval date and SHA-256 remain
under `historicalSnapshot`; neither identifies the 1.4.2.0 payload. Source identity
and roster count do not establish that every live value matches Sym or was reimported
from this release; older field-level import notes remain historical provenance.

The baseline's `damageStatus: verified` records project acceptance. Frosty is the
authoritative damage source: every `damageSource` names the Frosty projectile curve
that supplies `dmg`: 62 from 1.4.2.5, the Interdictor from 1.4.3.0, and the Mk 24,
ELR-40, Z84M and RSPR from 2.1.1.0, the NSW4 from 2.1.2.0 and the Mk 1 Mod 0 from 2.1.3.0. The 59 curves formerly labelled Sym were compared with Frosty and
kept their values; the M45A1 keeps an in-game-confirmed step at 75 m
([damage curve review](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-damage-curve-review-2026-09-13.json)).
Weapon display names use the in-game spelling from Frosty localization
([method](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/UI_TEXT.md#weapon-names)).
No weapon is estimated or uses donor values. BROD 3, EF88 and VSSM, which Sym does
not publish, use Frosty 1.4.2.5 values; the four Season 5 weapons, added after the
Sym snapshot, use Frosty 2.1.1.0 values. Fitted attachment effects and source-composition questions remain documented in
field-level provenance and [limitations](MODEL_LIMITATIONS.md). The acceptance
status applies to the data, not validation of every simulation formula.

## Local Frosty export location

The Frosty source and runtime are under
`C:\Users\royal\Documents\BF6 Datamining\FrostyToolsuite-battlefield6`.
There is no second nested `FrostyToolsuite-battlefield6` folder. The runtime
directory is `FrostyEditor\bin\Release\Final` beneath this tools root.

Since 16 September 2026, each data build is a snapshot folder under
`C:\Users\royal\Documents\BF6 Datamining\builds\<build>\` (`xml\`, `capture\`,
`reports\`), managed by `scripts/frosty-build.py` in the [research repo](https://github.com/raymdl/BF6-Frosty-Research) ([Frosty tools](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/TOOLS.md#build-snapshots)).
The 1.4.2.5 XML export root is:

```text
C:\Users\royal\Documents\BF6 Datamining\builds\1.4.2.5\xml
```

It contains `_AF`, `Animations`, `Common`, and `Game`. Frosty asset routes are
unchanged; resolve source-relative XML paths beneath this root. Builds 1.4.3.5
and 2.1.1.0 have no full XML export (1.4.3.5 holds a changed-subset export); the
2.1.1.0 values were read from the raw capture:

```text
C:\Users\royal\Documents\BF6 Datamining\builds\2.1.1.0\capture\collection\raw
```

Its descriptors are `capture\toolchain\SharedTypeDescriptors.ebx` and its catalog
`capture\collection\asset-catalog.json` in the same build folder. Each build's catalog
files (`ebx_manifest.txt`, `ebx_manifest.csv`, `ebx_directories.txt`) are in
`builds\<build>\capture\catalog\`. The folder's `README.md` describes the layout and
maps the old paths.

| Old path | Current path |
|---|---|
| `Frosty Exports\1.4.2.5` (earlier `Frosty`) | `builds\1.4.2.5\xml` |
| `Frosty Exports\1.4.3.0` | `builds\1.4.3.0\xml` |
| `research-1.4.2.5\pre-update` | `builds\1.4.2.5\capture` |
| other `research-1.4.2.5` files | `builds\1.4.2.5\reports` |
| `research-1.4.3.0\post-update` | `builds\1.4.3.0\capture` |
| root `ebx_manifest.*`, `ebx_directories.txt` | `builds\1.4.2.5\capture\catalog` |
| early handoffs, proof-of-concept scripts, `Battlefield 6 Offsets HTML` | `_archive\` |

For analyzer tools that accept the XML export root, use
`--root "../BF6 Datamining/builds/<build>/xml"` from the analyzer repository (for 1.4.3.0,
`builds/1.4.3.0/xml/xml-overlay`). Historical reports and provenance keep their recorded
absolute paths; use the table to locate their inputs without rewriting recorded hashes.
The `frosty-*` generators also read `builds\<build>\capture\collection\raw` directly, with
no XML export: see [raw mode](../MAINTENANCE.md#raw-mode).

The separate `audit_weapon_exports.py` (now in `BF6 Datamining/_archive/poc-2026-09-05/`)
expects `ebx_manifest.txt` inside `--root`. Its historical command requires adaptation
for the split layout; changing only `--root` is insufficient.

## Source-to-runtime flow

```mermaid
flowchart LR
    Inputs["Versioned source JSON / notes / Frosty XML / captures"] --> Review["Identity, units, precision, activation review"]
    Review --> Evidence["reference-data/provenance + attachment audit"]
    Evidence --> Decision{"Approved field or rule?"}
    Decision -->|yes| Live["Reviewed edit to data/"]
    Decision -->|unresolved| History["Retained evidence + current limitations"]
    Live --> Checks["Data validator + focused product tests"]
    Checks --> Browser["Browser fetch → selected build → outputs"]
```

The browser loads committed `data/` files without running source-import scripts.
Research output requires review before promotion. Tests check data consistency
and implemented behavior; they do not measure the game.

## Frosty review pipeline

Frosty game-data knowledge (tools, field meanings, asset links and findings) is in
[`docs/frosty/`](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/README.md). This section covers how that data reaches the site.

[scripts/frosty-configuration.py](../scripts/frosty-configuration.py) reads a supplied
local export and compares configuration without writing live data. Its semantic
entry point is `Common/GameSetup/Tweakables/GameRemixer/GRX_Weapons.xml`.
WB assets identify weapon/projectile configuration; GS assets identify recoil and
spread. Field paths are retained, including zoomed/unzoomed variants.

Attachment tracing follows explicit EBX path/GUID references and selector/progression
joins from active ability-root branches. A nearby asset name, similar numeric value,
or embedded object is insufficient evidence that a modifier is selected. Magazine
identity requires the selector and UI/loadout context, not capacity alone.

Keep source path, object GUID, field path/index, raw literal, decoded value, units,
source version, input hash, and derivation whenever available. Unknown hashed fields
remain unknown. Arrays/structs and empty arrays are excluded from scalar inference.
SDK metadata can justify primitive decoding: signed Int32 hex needs explicit signed
conversion; Single values retain exported decimal precision; booleans require the
literal type. Numeric resemblance alone must not assign signedness or enum meaning.

[research-attachment-modifiers.py](../scripts/research-attachment-modifiers.py)
examines linked effect boundaries. [frosty-sdk-metadata.ps1](../scripts/frosty-sdk-metadata.ps1)
extracts local SDK field-type evidence. Both produce research evidence. Neither runs production calculations or resolves
unverified native behavior.

[frosty-hit-zones.py](../scripts/frosty-hit-zones.py) is the production extractor for
headshot and limb multipliers ([data/hit_zones.json](../data/hit_zones.json)). It reuses
the attachment graph above, reads raw material grids dumped by
[frosty-raw-assets.ps1](../scripts/frosty-raw-assets.ps1), and records input hashes and
per-ammo derivations in a dated `reference-data/provenance/frosty-hit-zones-*.json`
file. The generated file's `source.generatedFrom` is the build of that trace; the last-checked build is in
`data/provenance/data-status.json` (see [What the current baseline means](#what-the-current-baseline-means)). Grid class and field names are stripped; the identification rests on the head
row reproducing every panel headshot value and the limb records reproducing the
checked limb values.

## Important evidence families

| Evidence | Use |
|---|---|
| [Recoil duration audit](../reference-data/provenance/frosty-recoil-duration-audit-2026-09-11.json) | GS base durations for the 63 weapons of 11 September 2026, named registry corroboration where present, four Smooth modifier operands, and 17 weapon–muzzle exceptions. Retains source hashes and the PP-19 Flash Comp mapping gap. |
| [AK4D Heavy analysis](archive/AK4D_HEAVY_BARREL_RECORDING_ANALYSIS_2026-09-11.md) | Basic/Heavy HUD measurements, source ADS factor comparison, and limits on cross-weapon transfer. |
| [Array review](../reference-data/provenance/frosty-array-review-2026-09-09.json) | Source row order, hashed columns, base indices, tier factors, 187 input hashes. Its site-comparison hashes describe the pre-integration snapshot. |
| [Draw-time review](../reference-data/provenance/frosty-draw-time-2026-09-09.json) | Sprint/deploy/undeploy source seconds, exact millisecond tables, base indices and source hashes. |
| [Magazine identity](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-magazine-identity-review-2026-09-07.json) and [model update](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-magazine-model-update-2026-09-07.json) | Mapping decisions, normalization, reviewed handling/reload changes. |
| [Attachment boundary](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-all-attachment-effect-boundary.json) and [approved changes](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-approved-attachment-updates-2026-09-06.json) | Exact linked effects versus implemented/deferred model behavior. |
| [Shotgun ammo](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-shotgun-ammo.json), [ammo drag](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-1.4.2.5-ammo-drag.json) | Pellet/slug curves and projectile coefficients. |
| [Generated ballistics](../data/ballistics.json) and [current hit-zone trace](../reference-data/provenance/frosty-hit-zones-2026-09-15.json) | Current projectile hashes and explicit weapon/ammo selections; generated by `scripts/frosty-ballistics.py`. |
| [Global operand audit](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-global-operands-2026-09-13.json) | Attachment kill-switch defaults, controller bindings, sway/spotting/ADS/regeneration operands and material-table candidates. Values do not establish native composition. |
| [Attachment audit](../reference-data/attachment-audit/README.md) | Canonical screenshot review JSON and derived workbook; raw capture library is local-only. |

The [evidence index](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/README.md) covers the remaining
families. Original narrative investigations are in the [archive](archive/README.md).
Their checkpoint counts and proposed next steps describe the recorded date.
Check current guides before treating those items as unresolved work.

## Promotion and reproducibility rules

Promote only the fields whose identity, units and intended activation are supported.
Preserve distinct range points, source array order, repeated endpoint rows, and literal
precision. Round for presentation only. Review source coefficients and their simulator mappings separately, and identify
both in the diff when they change together.

Compare a candidate against the current default build and the relevant composed
loadouts. Preserve captures that contradict the candidate. Record why an override,
normalized base or fitted constant remains, with its limitations.
Keep the code/data change and its provenance reviewable together.

A clean checkout runs the product and its tests. It cannot reproduce all historical
research without the original XML exports, SDK, screenshots, or ignored local archive.
Retained hashes identify inputs but cannot reproduce missing files. Preserve
historical snapshot hashes when live files change.
