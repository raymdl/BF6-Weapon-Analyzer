# Documentation index

The guides were reviewed on 13 September 2026 against the data and runtime
modules, including Frosty hit zones, ballistics, collateral, spread distribution,
lights, generated per-weapon modifiers, and shared rails. Update affected guides
when implementation changes. Source-version labels record source identity;
validation limits are documented separately.

The [recoil guide](RECOIL_SPREAD_MODEL.md) covers timed delivery/recovery, Smooth
exceptions, Heavy ADS factors, light hipfire factors, controller scaling and
source-exponent sampling. [Damage and ballistics](DAMAGE_BALLISTICS.md) covers
per-weapon/ammo hit zones, manual-cycle timing, and explicit projectile selection.
The [attachment model](ATTACHMENT_MODEL.md) explains sway percentages, spotting,
regeneration, collateral, typed shared rails, generated handling, sniper brakes,
Linear Comp/burst recoil and belt-box description mismatches. Native arithmetic remains unverified where noted.

The 14 September compatibility update generates physical mount slots and equipment
dependencies from Frosty. See the [user controls](USER_GUIDE.md#build-and-compare-loadouts),
[data contract](DATA_REFERENCE.md), [regeneration commands](../MAINTENANCE.md#regenerate-attachment-modifiers),
and [Frosty data graph](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/DATA_GRAPH.md#slots-and-prerequisites).

The [UI text notes](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/UI_TEXT.md#current-site-mapping)
documents attachment tooltips and the 26 approved panel-text exceptions. The
[unmatched-record inventory](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/archive/FROSTY_UNMATCHED_WEAPONS_ATTACHMENTS.md)
groups extra Frosty records by what is known about their menu identity.

## Folder roles

- `docs/`: live GitHub product and contributor guides.
- Game-data knowledge by topic (field map, data graph, weapons, attachments, UI
  text, tools, open questions) lives in the research repo's
  [`docs/frosty/`](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/README.md), not in this repo.
- `docs/working/`: active investigations and handoffs; keep only current status,
  decisions, open questions, and next actions.
- `docs/archive/`: completed analyses, implementation records, and superseded handoffs.

When work closes, put the accepted behavior in the relevant live guide, carry
any remaining questions into an active handoff, and archive the completed record.

## Choose a guide

| Guide | Audience and scope |
|---|---|
| [Data-flow atlas](data-flow/README.md) | Data sources, import scripts, calculations, assumptions, publishing, and field maintenance, with diagrams. |
| [User guide](USER_GUIDE.md) | Players: controls, comparisons, outputs, and interpretation. |
| [Architecture](ARCHITECTURE.md) | Developers: module ownership, startup, state, URL compatibility, rendering, capture. |
| [Data sources](DATA_SOURCES.md) | Data maintainers: source authority, Frosty review pipeline, provenance, promotion rules. |
| [Data reference](DATA_REFERENCE.md) | Developers/data maintainers: JSON contracts, field meanings, units, all live array families. |
| [Stat ladders](STAT_LADDERS.md) | Model maintainers: complete finite tables, geometric factors, index signs, bounds, examples. |
| [Weapon Attributes model](WEAPON_ATTRIBUTES_MODEL.md) | Research/model maintainers: Hipfire, Precision, Control and Mobility formulas, game naming, source inputs, preview rules and validation limits. Includes the current site integration. |
| [Attachment model](ATTACHMENT_MODEL.md) | Model maintainers: selection, modifier composition, handling, reload, ammo, disclosure. |
| [Frosty game data](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/README.md) | Data maintainers: Frosty exports, field meanings, asset links, source findings and open questions. |
| [Game update runbook](GAME_UPDATE_GUIDE.md) | Maintainers: what to do when the game updates, in order. The [reference](GAME_UPDATE_REFERENCE.md) holds the rules behind each stage; [new content](GAME_UPDATE_NEW_CONTENT.md) covers new weapons, sight drawings and importer data. |
| [Known site differences](KNOWN_SITE_DIFFERENCES.md) | Maintainers: site values known to differ from the game files in two builds, read first on each update. |
| [In-game checks](IN_GAME_CHECKS.md) | Operator: the one running list of things only an in-game look can settle. |
| [Game bugs and mismatches](ATTACHMENT_BUGS.md) | All readers: game data bugs (attachments, weapon stats, stat-panel errors), description errors and fixed site data errors, with evidence and status. |
| [Resolved game bugs](ATTACHMENT_BUGS_RESOLVED.md) | All readers: game bug entries the game has fixed, with the build that fixed them. |
| [Game bug method](ATTACHMENT_BUGS_METHOD.md) | Maintainers: accepted text, scan candidates that are not bugs, and the review method for the game bug list. |
| [Game bug rechecks](ATTACHMENT_BUGS_RECHECKS.md) | Maintainers: the per-build recheck of every game bug entry, newest build first. |
| [Damage and ballistics](DAMAGE_BALLISTICS.md) | Model readers: curves, hit zones, BTK, firing cadence, TTK, drag, trajectory, target limits. |
| [Recoil and spread](RECOIL_SPREAD_MODEL.md) | Model readers: per-shot equations, recovery, sampling, calibration, visual interpretation. |
| [Model limitations](MODEL_LIMITATIONS.md) | All readers: retained-but-unused fields, estimates, unresolved composition and validation gaps. |
| [Maintenance](../MAINTENANCE.md) | Contributors: change procedures, evidence requirements, compatibility and shipping checks. |
| [Tests](TESTS.md) | Contributors: actual checks, their coverage, manual verification and research-tool boundaries. |

## Open research

[Archived GRT-BC corrected pattern review](archive/GRTBC_RECOIL_PATTERN_REVIEW.md) compares
all supplied firing sets against the source model. Burst activation remains unresolved.

[Archived Weapon Attributes release check](archive/WEAPON_ATTRIBUTES_RELEASE_CHECK.md) records
resolved lookup checks and the limits that remain in the published model.

[Active Frosty recoil and spread handoff](working/BF6_RECOIL_SPREAD_RECORDING_HANDOFF.md)
contains current status, remaining source questions, and capture plans. Completed
recording analyses and implementation handoffs are in the
[archive index](archive/README.md), with links back to current guides.

Open Frosty questions are collected in one list:
[Frosty open questions](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/OPEN_QUESTIONS.md).

The [Weapon Attributes model](WEAPON_ATTRIBUTES_MODEL.md) is the current guide for
Hipfire, Precision, Control and Mobility. Completed findings and the A/B capture
plan are in the [archive](archive/README.md#weapon-attributes--21-september-2026).
Remaining native-data questions are in the Frosty open questions page above.

Weapon descriptions, role tags, composite-stat UI assets and setting labels are in
the [UI text notes](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/UI_TEXT.md).

## Authority and historical material

Implementation code and maintained `data/` define current behavior. Source records
document accepted values; historical proposals require confirmation against the
current implementation. Native engine arithmetic remains unverified where stated.

[Archive index](archive/README.md) separates completed implementation records
from dated investigations, with links to their current replacements. Historical records retain their original proposals and superseded checkpoints.
The archive index identifies their status and current replacements.

[Evidence index](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/README.md) locates source snapshots
and review outputs. The [attachment audit](../reference-data/attachment-audit/README.md)
is a separately maintained reference package. Neither is fetched by the browser.
Frozen published sites live in `v1.4.3.1/`, `v1.3.3.0/`, `v1.3.1.0/`, and `v1.2.3.0/`;
local-only capture/migration material is ignored under `.local-archive/`.

## Keeping the documentation focused

Keep the repository README at overview depth. Document each formula in one guide
and link to it elsewhere. Put tables in the ladder/reference guides, controls in
the user guide, and completed work logs in the archive. Retain detailed research
as evidence and document accepted behavior in the current guides.

Use specific function names, inputs, outputs, units, and failure behavior.
Remove promotional language, rhetorical questions, and repeated explanations.
Keep source quotations, measured results, and uncertainty qualifications intact.

When a model changes, update its formula, units, fallback behavior, evidence boundary,
and at least one useful example. Check relative links and headings after moves.
Use GitHub's Markdown and Mermaid rendering without a separate documentation build.
