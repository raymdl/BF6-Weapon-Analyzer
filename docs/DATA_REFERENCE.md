# Live data reference

[Documentation index](README.md) · [Sources](DATA_SOURCES.md) · [Stat ladders](STAT_LADDERS.md)

The runtime JSON uses degrees for angles, metres for range/spotting,
metres/second for velocity, seconds for reload/recoil duration, and milliseconds
for handling ladders. Indices and tier shifts are unitless. Schema files cover
selected fields; the cross-file [validator](../scripts/validate-data.mjs) and
consuming modules define the remaining contracts.

Stored precision (operator rule, 28 September 2026): data files keep the full source
precision of every value that has a Frosty source; only UI display rounds. A stored
value passes when it parses to the same float32 as its source (the shortest
round-trip decimal is fine). A converted or derived value passes when it matches the
float32 result: it parses back to the same float32 after inverting the conversion, or
equals the formula on the float32 operands within float32 resolution. The
[L107 audit](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-2026-09-28-L107-precision-audit.json)
lists the leaves that do not pass; the beyond-float32 ones were fixed on 28 September. Tier indices,
counts and other integers must be equal to the source.

## File ownership

| File | Shape and consumer |
|---|---|
| [weapons.json](../data/weapons.json) | Ordered array of 69 base weapon records; UI, attachment resolver, simulation. IDs join all per-weapon maps. `description` supplies plain-text tooltips on weapon buttons and comparison names; it does not affect calculations. |
| [attachments.json](../data/attachments.json) | Seven ordered catalogs plus availability, ergonomics and magazine maps; loadout/attachment/share modules. |
| [attachment-tooltips.json](../data/attachment-tooltips.json) | Runtime description dictionary and `byWeapon[weaponId][slot][attachmentId]` lookup keys; loadout UI only. Covers all 3,456 non-optic choices, including 26 approved game-panel transcriptions and 45 choices whose missing string ID an approved panel resolves, plus 69 Iron Sights choices and 2,141 individual-optic choices (41 optics sharing the game's 16 class descriptions, filled by `scripts/optic-tooltips.py`). |
| [attachment-names.json](../data/attachment-names.json) | Reference only; not loaded by the UI. The names the game shows for every non-optic attachment, `byWeapon[weaponId][slot][attachmentId]` with the site's ids (3,453 choices at 2.1.3.0; `unnamed` lists the 3 with no single name record). Written by `scripts/frosty-attachment-tooltips.py --names-out` from each weapon's AAM records and the English string table, text as the files store it (`5 mW Red`, `480mm Factory`). The UI keeps its own names, by type for barrels and ammo. |
| [projectile-lifetimes.json](../data/projectile-lifetimes.json) | Reference only; not loaded by the UI. `projectiles[route].timeToLiveS`: how long each of the 70 `ballistics.json` projectiles stays in flight, in seconds, read from its `PD_*` file (2.1.3.0: 0.5 s pellets, 2 s most bullets, 3 s DMRs, 6 s sniper rifles, 7 s VSSM). `byWeapon[weaponId]`: `base` (the projectile the weapon fires), `ammo[ammoId]` (the projectile with each ammunition, 366 selections) and `magazines[magId]` (a magazine with its own projectile: the ELR-40 Single Shot). Written by `scripts/frosty-ammo.py --lifetimes-out`; its `--check` compares the file. Drag and gravity stay in `ballistics.json`. |
| [sight-previews.json](../data/sight-previews.json) | Written by `scripts/build-sight-previews.mjs`; loadout UI only. `width` and `height` (280 × 210, the size every drawing is shown at), `optics` (sight ids with a drawing in `assets/sights/optic/<id>.svg`) and `irons[weaponId]` (iron-sight ids with a drawing in `assets/sights/iron/<weaponId>.svg`, or `<weaponId>__<sight id>.svg` for a second iron sight). A sight not listed shows its tooltip without a drawing; the page loads without this file. See [MAINTENANCE.md](../MAINTENANCE.md#regenerate-sight-drawings). |
| [weapon_attributes.json](../data/weapon_attributes.json) | Runtime `generatedFrom` (the build whose files produced the tables, 1.4.3.0), `generatedNote` (which weapons were read at later builds and what was re-read since) and provenance names; per-weapon Precision `tables` with `base` keys and `rows`, `shotgunDispersion` angles, and `mobilityInputs` exceptions. Consumed by `sim/weapon-attributes.js`; `shotgunDispersion` is also joined onto each shotgun as `pelletDispersion` for the sprays' pellet cone. Contains no screenshot scores. See [the model](WEAPON_ATTRIBUTES_MODEL.md). |
| [weapon-role-tags.json](../data/weapon-role-tags.json) | Reference only; not loaded by the UI. Frosty role tags for all 69 weapons in three groups (`style`, `range`, `firing`), each `{id, text}` with the English string id. When primary UI records disagree, an in-game panel selects the tag and `panelEvidence` records it (Mini Scout range); otherwise a group is `null` with a `conflicts` entry. `records` lists every source record. Checked and written by `scripts/frosty-weapons.py`. |
| [ammo.json](../data/ammo.json) | Ordered `AMMO` catalog and `WEAPON_AMMO` availability, effects, velocity treatments and projectile overrides. |
| [balance_tables.json](../data/balance_tables.json) | Ordered stat arrays, geometric factors, per-weapon bases and damage-policy maps. |
| [recoil_decay.json](../data/recoil_decay.json) | `RECOIL_DEC`, `RECOIL_DEC_TEXP`, `RECOIL_DEC_EXP` retained legacy maps. Current simulation requires explicit per-aim groups and does not use these maps as fallbacks. |
| [ballistics.json](../data/ballistics.json) | Generated Frosty projectile gravity/drag, with explicit base and ammo selections for all 69 weapons. |
| [hit_zones.json](../data/hit_zones.json) | Generated by `scripts/frosty-hit-zones.py`: per-weapon protection index, projectile material, and headshot/limb multipliers for every available ammo. `source.generatedFrom` is the build whose files produced the values (1.4.3.0); `source.generatedNote` lists the weapons read at later builds, and `source.evidence` names the 1.4.3.0 trace the 63 launch weapons came from. |
| [reload-exceptions.json](../data/reload-exceptions.json) | Maintenance-only animation overrides, screenshot exceptions, composed-loadout evidence and derived counts. Runtime values are already promoted into magazine records. |
| [live-baseline.json](../data/provenance/live-baseline.json) | Maintenance-only source identity, roster and acceptance policy. |
| [data-status.json](../data/provenance/data-status.json) | One row per data file section: `generatedFrom` (build whose files produced the values, or `null` when integrated by hand) and `verifiedThrough` (last build on which the section's generator checks passed, or `null` with a `reason` when no check covers it). Written only by `scripts/frosty-check-all.py --stamp`. The page footer reads `allChecksPassed` from it. |

Tooltip keys normally identify Frosty English strings. Keys beginning with
`screenshot:` identify a reviewed weapon/slot/attachment panel, not a recovered
localization ID. The full mapping report retains the original source pointers,
missing string IDs, screenshot hashes, and the `screenshot-verified` status.
The runtime file contains text and lookups, not raw images or mechanics overrides.

## Weapon record

| Fields | Meaning / use |
|---|---|
| `id`, `name`, `cls`, `cal` | Stable join key, displayed name (in-game spelling from Frosty localization; see [weapon display names](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/UI_TEXT.md#weapon-names)), class and caliber. Class drives menus, some policy and presentation. |
| `rpm`, `fireMode`, `burstRounds`, `burstRpm`, `burstBurstsPerMinute` | Precise fire timing inputs. Display RPM may be rounded separately. Burst fields describe within/between-burst cadence; DB-12 uses them for its two-round pump cycle. Bolt and single-round pump `rpm` is the effective Frosty manual-cycle rate. |
| `mag`, `tacRld`, `emptyRld`, `reloadSpeed` | Base ammunition capacity and reload data. `mag` can include a chambered round; selected magazine capacity overrides it. `tacRld` is composed by the reload resolver; for shell-fed shotguns it is one shell with start and end delays. `emptyRld` takes the same reload-speed factors as the tactical reload (none is derived for a magazine with a captured tactical override) and shows in the Tac Reload tooltip; `reloadSpeed` is retained and not multiplied in. |
| `bulletVel` | Base projectile velocity. There is no stored ADS-time field; ADS time comes only from the indexed ADS table. |
| `worldSpot`, `minimapSpot` | Base spot-on-fire ranges in metres, in-world and on the minimap, before the muzzle, barrel and ammunition factors. |
| `recoilV`, `recoilDir`, `recoilVar` | Effective flat ADS amount and legacy direction/variation fields. `recoilV` already includes the base amount exponent. |
| `recoilIncAds` | Flat ADS per-shot increment. |
| `recoil.ads`, `recoil.hip` | Raw per-aim recoil groups described below. |
| `spread`, `spreadDyn` | Per-context bounds and per-aim growth/recovery parameters described below. All four `spread` `[min, max]` pairs are required; there is no fallback maximum. |
| `dmg`, `pellets` | Ordered range/damage curve and optional pellet count; damage is per pellet when pellets are present. |
| `damageStatus`, `damageSource`, `provenance` | Acceptance label, the Frosty projectile curve that supplies `dmg`, and field-level/historical evidence. These do not certify all model behavior. |

Recoil groups contain `dir`, `amount`, `amountMult`, `amountExp`, `dirVar`,
`dirVarMult`, `dirVarExp`, `decExp`, `decTimeExp`, `decOffset`, and `decFactor`.
The simulator consumes these for amount/variation and per-axis recovery.
`duration` supplies the time over which each impulse is delivered, with recovery
active during delivery. Muzzle overrides and ergonomic additions change that time.
All 138 base aim-state durations in the current 69-weapon dataset are 0.025
seconds (the 63 weapons of September 2026 were checked against Frosty, the four
Season 5 weapons read from 2.1.1.0, the NSW4 from 2.1.2.0, the Mk 1 Mod 0
from 2.1.3.0); this is not a global simulator constant.
`decNorm` and `shootingDecScale` remain retained without separate native norm or
shooting-state behavior. See [recoil and spread](RECOIL_SPREAD_MODEL.md).

`spreadDyn.ads` and `.hip` contain `inc`; `firingCoef`, `firingExp`, `firingOffset`;
and `notFiringCoef`, `notFiringExp`, `notFiringOffset`. The simulator uses these for
per-shot growth and inter-shot recovery. `idleTime`, `idleCoef`, `idleExp`,
`idleOffset` and `firstShotMul` are retained, not independently executed.
Impact sampling uses `r = spread * U ** distExp` for the selected aim state.
Optional `distExpMove` overrides the exponent while moving (Interdictor ADS: 0.67).

## Attachment and ammunition record fields

Barrel `adsTimeTierModByWeapon[weaponId]` values are generated from linked Frosty
WB animation/FOV ADS modifiers; the live barrels hold 246 per-weapon entries. Both VSSM barrels have zero
WB ADS contribution. The regular VSSM barrel's separate GS +1 index binding
does not match its WB modifier route; these routes are not added together.
The [generated barrel evidence](../reference-data/provenance/frosty-barrel-ads-generated.json)
predates 2.1.1.0: its 234 source records (233 unique selections) cover the 63 weapons
of September 2026, not the four Season 5 weapons, whose values were read from raw
2.1.1.0 files. See it for those values and the earlier [`frosty-barrel-ads-2026-09-13.json`](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-barrel-ads-2026-09-13.json) (research repo) for both routes.
Grip and laser `frostyModifiers[weaponId]` override shared fields after selection.
Magazine modifiers remain in each weapon's magazine records.

Catalog entries use `id`, `name`, `pts` where applicable, and optional `noEffect`,
`assumed`, or `assumedFields` annotations. Assumption annotations control disclosure without disabling effects. Ammo point costs come from each
weapon's availability map. Supported effect families are:

| Fields | Consumer / semantics |
|---|---|
| `adsRecoilTierMod`, `hipRecoilTierMod`, `adsRecoilVariationTierMod`, `hipRecoilVariationTierMod` | Integer exponent changes, separated by aim state. |
| `adsRecoilDecayMult`, `hipRecoilDecayMult` | Recovery-factor multipliers for the selected aim state. Smooth uses 1.2, with 1.728 for mapped Bolt selections, within the assumed recovery equation. |
| Muzzle `weaponOverrides[weaponId]` | Per-weapon fields merged over the selected muzzle record before effect composition. Contains source recoil amount and duration/recovery exceptions; does not change the shared catalog or base weapon. |
| `recoilDecreaseTimeExponentAdd` | Muzzle addition to `decTimeExp` in both aim states, after any ergonomic exponent override. The 19 mapped Smooth Bolt selections use -0.5. |
| Ergonomic `weaponOverrides[weaponId]` | Per-weapon fields merged before composition. Five traced burst weapons add `recoilDurationAdd: -0.0006` seconds after the muzzle duration override. |
| `adsSpreadDecayBoost` | Muzzle adjustment to the ADS firing recovery offset. |
| `hipSpreadIncMult`, `hipSpreadFiringDecCoefMult`, `hipSpreadFiringDecOffsetMult`, `hipSpreadNotFiringDecOffsetMult` | Light/combo-light factors: 0.666667, 1.837117, 0.666667, 0.666667. Affect hipfire only; selected light and laser factors multiply. |
| `hipSpreadIdleDecOffsetMult` | Retained light source operand 0.666667; no idle-state simulation consumes it. |
| `hipSpreadTierMod`, `movingAdsSpreadTierMod` | Source-array index shifts; signs and participating slots are specified in the ladder guide. |
| Grip `deployed` (`recoilTierMod`, `adsSpreadK`, `hipSpreadTierMod`) | Bipod and grip pod packages applied only in the Mounted stance; a per-weapon `frostyModifiers[weaponId].deployed` block replaces the catalog default. See the [Mounted stance](RECOIL_SPREAD_MODEL.md#mounted-stance-deployed-bipod-and-grip-pods). |
| `adsSpreadIncMult`, `adsSpreadFiringDecCoefMult`, `adsSpreadFiringDecOffsetMult`, `adsSpreadNotFiringDecOffsetMult` | Source ADS-only Heavy-type barrel factors: 0.666667, 1.837117, 0.666667, 0.666667. Increment precision is retained. Explicit not-firing fields are required. |
| `adsSpreadDynOverride`, `hipSpreadDynOverride` | Field-wise dynamics replacement; ergo overrides win over ammo on the ADS branch. |
| `adsTimeTierMod`, `adsTimeTierShift`, `adsMoveSpeedTierShift`, `sprintRecoveryTierShift`, `deployTimeTierShift` | Handling coordinates. `TierMod` and `TierShift` must not be assumed to share a sign convention. |
| `velTierMod`, `velMult` | Barrel velocity: tier field takes precedence; multiplier is compatibility fallback only when tier is absent. |
| `reloadSpeedTier`, `reloadSpeedMult`, `tacRldOverrideMs` | Magazine factor index, ergonomic multiplier, or direct tactical-animation time. |
| `setsFireModeAuto`, `setsFireModeBurst`, `autoRpm` | Receiver/ergonomic fire-mode selection; burst overrides are also supported by the resolver. |
| `semiAuto` | Ergonomic effects applied only while the selected fire mode is semi-automatic (Match Trigger): `adsRecoilTierMod`, `hipRecoilTierMod`, `recoilDecreaseFactorMult`, `spreadIncMult`. |
| `recoilDurationOverride`, `recoilDurationAdd` | Seconds of impulse delivery. Selected Smooth source overrides duration to 0.05 or 0.066667, then ergonomics adds its adjustment; the result clamps at zero. Recovery acts during delivery. Native operation/order remain model assumptions. |
| `visualRecoil`, `laserVisible` | Qualitative/display behavior; no separate camera, sway, visibility or aim-assist simulation. `laserVisible` is true when the game file names a laser beam effect for other players. |
| `suppressor`, `worldSpotMult`, `minimapSpotMult` | Suppression selection and multiplicative spot-on-fire range factors. Zero is meaningful. |
| `weaponSwayMult` | Muzzle/magazine sway amount factor, displayed relative to the bare weapon; no camera sway simulation. Barrels and iron sights use per-weapon `weaponSwayMultByWeapon`. |
| `utilities` | Label → value map of non-numeric capabilities (e.g. `"Fire while Sprinting": "Yes"`), shown as green chips in Attachment Effects. |
| `collateralMult`, `healthRegenDelayAddS` | Legacy collateral fallback and source regeneration-delay addition. All supported collateral values instead resolve through the generated per-weapon map. No penetration/regen event simulation. |

`SIGHTS` holds Iron Sights, then five hidden legacy categories (`legacy: true`) kept
at their positions for old share links, then the individual optics. An old link's
category loads the weapon's lowest-magnification optic of that category. Each optic
has its in-game `name`, the legacy `category` whose cost and effects it shares,
`pts`, `magnification` and, for variable optics, `magnificationRange` (the label
range; `magnification` is its high end, an assumption). Fixed optics zoom to their UI
label; iron sights zoom 1.50×. The Soldier Target zoom defaults to `magnification`.
`scripts/frosty-individual-optics.py` generates the optics, each weapon's
`WEAPON_ATTS[id].sight` list and the optic prerequisites of `accessory` rules from
the optic mapping, the compatibility report and the research repo's optic names
([evidence](../reference-data/provenance/frosty-individual-optics-2026-10-21.json)).

`WEAPON_ATTS[id]` supplies category ID arrays, `barrelDef`, optional `sightPoints`,
and explicit `slots` with accepted attachment types and, where a slot offers any, its physical
rail (`mount`: `bottom`, `left`, `right` or `top`). Shared rails store a typed
`atts.rail = { type, id }` selection or `null`; category lists retain their own
attachment types. `scripts/frosty-attachment-compatibility.py` generates these
slots from root-listed Frosty ability branches. Optional `dependencies` contain
`{ slot, attachment, requiresAny: [{ slot, attachment }] }` records generated
from equipment dependency IDs. At least one listed prerequisite must be selected;
otherwise the dependent choice is removed from the menu and normalized loadout.
The former combined-slot flags are no longer used. `WEAPON_ERGO[id].avail` supplies
selectable ergonomics. `WEAPON_MAG[id]` supplies `def`, ordered `mags`, `defAds`,
`defAms`, `sprintRecoveryBaseIndex`, `deployBaseIndex`, and `deployTimeTable`.
Magazine `descriptionMismatch` records observed behavior, evidence and recheck
conditions when text conflicts with the current model; it does not apply a modifier.
Magazine records add capacity `mag`, handling effects, reload fields, and optional
`suspectedGameBug` evidence; the latter records expected and observed behavior while preserving the observed
value.

`WEAPON_AMMO[id]` supplies default `def`, ammo-ID → point-cost object `ammo`,
per-ammo `effectOverrides`, `projectileOverrides`, and `velocityTreatments`.
Projectile overrides can replace `pellets` and `dmg`. Velocity treatment
`subsonic-tier` uses `subsonicVelocityTier`; absolute treatment records use
`subsonicVelocityMps`. Retained display/evidence annotations do not add another
velocity multiplication. See [attachment composition](ATTACHMENT_MODEL.md).

## Generated selection maps

`hit_zones.source.generatedFrom` (1.4.3.0) is the build whose files produced the values;
`source.generatedNote` lists what was read at later builds. `ballistics.json` and
`weapon_attributes.json` carry `generatedFrom` the same way. The
build each section was last checked against is kept apart, in
[data-status.json](../data/provenance/data-status.json) (`verifiedThrough`), and only a passing
generator check can set it.

`hit_zones.weapons[id]` stores the base protection index, projectile material,
headshot and limb multipliers. Its `ammo[ammoId]` supplies the selected pair of
multipliers. Coverage is 69 weapons / 366 ammo choices. Null ammo selects the explicit weapon base. Missing weapon/ammo records or
non-finite multipliers are validation errors, not generic 1.34 head / 1 limb
defaults. Scripts throw; the browser reports the error and marks dependent results unavailable. Removed M60/M121 A2 Lightweight options do not have generated entries.

`ballistics.weapons[id]` maps `base` and `ammo[ammoId]` to keys in
`ballistics.projectiles`. Each of the 70 projectile records has `guid`,
`gravityMps2` and `dragPerMeter`. The source object records the attachment-trace
name/hash and projectile XML hashes. These are maps, not positional arrays.
All supported ammo selections have a projectile; missing selection data returns
an unavailable model instead of global coefficients.

`COLLATERAL_MULT_OVERRIDE[id][ammoId]` stores the exact generated multiplier,
covering 69 weapons and 364 of the 366 selections (the M357 Trait's Penetration and Frangible have no entry). The name is retained for compatibility.

## Complete live array inventory

`[id]` denotes a map key and `[]` an array element. Repeated instances share a
contract. This inventory covers runtime `data/` and its metadata arrays; historical
research outputs and frozen site copies are excluded. Scalar maps follow the table.

| Array path | Element / order contract | Active use |
|---|---|---|
| `weapons.json: []` | Weapon records with unique IDs. | Roster/UI iteration; joins use IDs. |
| `weapons[].fixedZero` | Metres; only on a DMR or sniper rifle that stores a single zero distance. | Locks the Soldier Target zero selector for that weapon. |
| `weapons[].dmg[]` | `{r,d,source?}` ordered nondecreasing ranges; duplicates encode discontinuities. | Damage, BTK, TTK, target damage. Never deduplicate equal ranges. |
| `weapons[].spread.adsStand[]`, `.adsMove[]`, `.hipStand[]`, `.hipMove[]` | Exactly `[minimum, maximum]` in degrees. | Selected aim/stance bounds; effective minima may be replaced by ladders. |
| `attachments: SIGHTS[]`, `MUZZLES[]`, `BARRELS[]`, `GRIPS[]`, `LASERS[]`, `LIGHTS[]`, `ERGOS[]` | Ordered ID-bearing catalogs. At 2.1.3.0: 50, 18, 12, 51, 9, 5, 14 entries respectively. | Selection and positional share tokens; preserve existing order. |
| `WEAPON_ATTS[id].sight[]`, `.muzzle[]`, `.barrel[]`, `.grip[]`, `.laser[]`, `.light[]` | Allowed catalog IDs, possibly empty. | Availability and menu order/filtering; empty is not an unknown numeric zero. |
| `WEAPON_ERGO[id].avail[]` | Allowed ergonomic IDs. | Selection validation. |
| `ammo: AMMO[]` | Ordered catalog, 16 entries at 2.1.3.0. | Selection, effects and positional share tokens. |
| `WEAPON_AMMO[id].projectileOverrides[ammo].dmg[]` | Same curve contract as weapon damage; eight curves at review. | Four shotguns' 00-buck/slug overrides. |
| `WEAPON_MAG[id].mags[mag].projectileOverride` | Bullet a magazine fires in place of the weapon's: `route` (key in `ballistics.json` `projectiles`), `dmg[]`, `headshot`, `limb`, `collateralMult` per ammo (`null` = not known). One entry at review. | ELR-40 Single Shot. Takes precedence over the ammunition's damage curve, hit zones, collateral and drag. |
| `RELOAD_SPEED_MULTIPLIERS[]` | Three exact named reload factors. | Direct factor lookup; no extrapolated powers. |
| `HIP_SPREAD_TABLE[]` | Eighteen source rows, seven named/hashed numeric columns each. | First two columns select hip minima; other five retained. |
| `MOVING_ACC_TIERS[]` | Seven source-ordered moving-ADS minima. | Index lookup. |
| `ADS_SPD_TIERS[]` | Eight source-ordered ADS-in durations. | Index lookup, milliseconds. |
| `ADS_MOVE_TIERS[]` | Twelve source-ordered movement fractions, including repeated rows. | Index lookup; round only on display. |
| `SOLDIER_EFFECTS` | `sniperSwayPenalty` factor, one field set per soldier class id, and `steadyAim.mountedRecoilTierMod`. `recon.rpmByWeapon` is each bolt-action rifle's fire rate with Recon's faster bolt, which replaces the weapon's `rpm`. | Class weapon traits and the Steady Aim perk ([soldier-classes.js](../sim/soldier-classes.js)); signs as in the attachment catalog. |
| `DRAW_TIME_TABLES.sprint[]` | Twelve source-ordered durations. | Sprint recovery, milliseconds. |
| `DRAW_TIME_TABLES.primary.deploy[]`, `.undeploy[]` | Twelve entries each, common selected coordinate. | Primary draw/holster timing. |
| `DRAW_TIME_TABLES.sidearm.deploy[]`, `.undeploy[]` | Fifteen entries each, including repeated early rows. | Sidearm-table draw/holster timing. |
| `live-baseline.sources[]` | Source identity/version/evidence records. | Maintenance provenance, not runtime loading. |
| `live-baseline.dataPolicy.allowedDamagePointSources[]`, `.estimatedWeaponIds[]` | Allowed source labels and estimated-roster ID list. | Cross-file validation; estimated list is currently empty. |
| `weapons[].provenance.frosty.fields[]` | Frosty-sourced field-name lists. | Evidence/disclosure maintenance, not automatic field replacement. |
| `weapons[].provenance.measured.displayedDamageEndpoints[]` | Observed range/damage records. | Retained measurement evidence; not substituted for exact runtime curves. |
| `weapons[].provenance.notes[]` | Narrative notes. | Evidence only. Older notes can describe superseded behavior. |

## Scalar maps and derived arrays

The balance maps `RECOIL_MULT`, `HIP_SPREAD_BASE_INDEX`,
`HIP_SPREAD_BASE_INDEX_OVERRIDES`, and `COLLATERAL_MULT_OVERRIDE` are keyed lookups,
not positional ladders. `VELOCITY_LADDER` and `HEALTH_REGEN_DELAY_S` are scalars.
`COLLATERAL_MULT_OVERRIDE` contains 364 of the 366 supported weapon/ammo pairs,
checked and written by the research repo's `scripts/frosty-material-grid-read.py` from the material grids.
It sums the source base and shifts, clamps to table indices 0..9,
and retains source precision. Screenshot comparisons use two decimal places.
The [ladder guide](STAT_LADDERS.md) and [damage guide](DAMAGE_BALLISTICS.md) explain
how these participate. `ballistics.projectiles` stores source coefficients, not flight-time arrays.

`WEAPON_MAG[id].mags` is an object whose **key order determines share tokens**.
`WEAPON_AMMO[id].ammo` maps IDs to costs. Preserve these structures and magazine
key order for compatibility.

Code also creates arrays for recoil `{x,y}` points, pre-shot spread, sampled impact
zones, chart distance samples, and BTK table distances. These arrays are computed at runtime. UI arrays for class order, magnifications,
zero distances, spread-shot presets and target zone geometry are maintained
presentation/model settings in [ui/app.js](../ui/app.js) and
[sim/target.js](../sim/target.js); they have no datamined-ladder provenance. The fixed share-field order
and token catalogs are documented in [architecture](ARCHITECTURE.md).

`weaponSwayMult` stores source muzzle/magazine amount factors; barrels and iron
sights use `weaponSwayMultByWeapon`. The UI displays their combined percentage
change from the bare weapon. Camera sway is excluded.
