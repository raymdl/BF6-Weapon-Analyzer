# Attachment and loadout calculations

[Documentation index](README.md) · [Stat ladders](STAT_LADDERS.md) · [Data reference](DATA_REFERENCE.md)

[applyAttachments()](../sim/applyAttachments.js) calculates the effective loadout.
[sim/loadout.js](../sim/loadout.js) supplies defaults, availability, and cost to
both the UI and URL decoder.

## Grip, laser and light slots

Each `WEAPON_ATTS` record defines `slots` separately from its category availability
lists. A shared mount uses `rail: { accepts: ['grip', 'laser', 'light'] }` or
`rail: { accepts: ['laser', 'light'] }`. Separate mounts use their own slot keys,
for example `grip: { accepts: ['grip'] }`. Grips always remain in the `grip`
availability list and `GRIPS` catalog, even when they occupy a shared rail.
Each slot that offers attachments also names its physical rail, `mount`: `bottom`,
`left`, `right` or `top` (`grip: { accepts: ['grip'], mount: 'bottom' }`). The site
does not use it; screenshot import reads an empty rail's in-game label (UNDERBARREL,
RIGHT ACCESSORY) by it.

A shared selection is `atts.rail = { type: 'grip', id: 'canted_stubby' }`;
`null` means empty. The category keys consumed by that rail are absent from the
loadout. Separate mounts retain their existing string selections.
`resolveMountAttachments()` checks slot compatibility and weapon availability,
then merges the weapon-specific modifiers. Effects, point totals, labels and
assumption markers use these resolved records. A combo device is one selection
with one point cost.

`normalizeMountAtts()` converts legacy shared selections from `atts.laser`.
An explicit `rail` value takes priority, including `null`; stale category values
cannot add another attachment. The share codec retains the existing `L`, `R`
and `H` tokens and catalog indices, and converts old links into the new state.
Weapon changes reset the slot selections.

## From selection to effective build

```mermaid
flowchart TD
    Select["Validate weapon-specific selections / defaults"] --> Slots["Resolve combined grip, laser and light slots"]
    Slots --> Ammo["Global ammo + per-weapon effect override"]
    Ammo --> Projectile["Optional pellet / damage-curve replacement"]
    Projectile --> Axes["Compose recoil, spread, handling, reload and velocity"]
    Axes --> Policy["Resolve hit zones, spotting and display tags"]
    Policy --> Build["Return effective build; preserve raw weapon"]
```

The diagram shows dependencies. Each stat axis can be evaluated independently;
the resolver combines its applicable fields once from the base weapon record.

Blank selections have sight, muzzle, barrel, grip, laser, light, ammo, mag and
ergo keys. Weapon defaults supply barrel/ammo/magazine IDs and replace shared
category keys with a typed `rail` selection; neutral laser/light/grip records
fill unused branches. Costs count the actual shared-slot choice once.
Sight costs may be overridden per weapon; ammo costs are per-weapon; magazines
carry their own costs. The UI warns above the game's limit (60 points on a sidearm, 100 on
any other weapon, as its customize screen shows) without rejecting the build.

Physical grip/laser/light slots come from Frosty ability slot categories. Equipment
dependency lists constrain attachment combinations through reviewed source IDs.
`normalizeAttachments` clears invalid dependent choices before effects, points,
and share-link encoding/decoding. The menus filter against the selected loadout
and refresh after a prerequisite changes. For example, PP-19's 53-round magazine
removes grips; magazine-dependent ergonomics use the same rule evaluator.
Source-only secondary sights are recorded in the generator's evidence but are
not added to the site's broader sight categories.

## Modifier composition by axis

| Axis | Current composition |
|---|---|
| ADS recoil amount | Base effective `recoilV` times the per-weapon factor raised to the sum of grip, muzzle, ammo and ergo ADS tiers; rounded to three decimals. |
| ADS variation | Raw ADS `dirVar` times `dirVarMult` raised to base exponent plus muzzle/grip/ergo variation changes; rounded to three decimals. |
| Hip recoil amount / variation | Add supported hip tiers to the raw hip group's exponents. Amount includes ammo; variation comes from muzzle/grip/ergo. The per-aim simulator evaluates the group. |
| Hip minimum spread | Muzzle/barrel/laser/grip/ammo shifts select one source row. Replace standing/moving minima and preserve each maximum. |
| ADS dynamics | Merge raw ADS dynamics, then ammo override, then ergo override. Ergo wins for overlapping fields; ADS barrel increment scaling follows. |
| Hip dynamics | Merge raw hip dynamics with ergonomic hip override, then apply light/combo-light growth and recovery factors. Heavy-barrel ADS modifiers do not alter this branch. |
| Moving ADS minimum | Shared base plus grip/laser/barrel/magazine modifiers selects the moving-spread row. |
| ADS time / movement | Resolve reviewed bases with the axis-specific signed modifier equations in the ladder guide. |
| Sprint / deploy / undeploy | Sum timing effects independently across magazine, grip, ergo, barrel, muzzle, laser, light and ammo; clamp once. Deploy/undeploy share their selected index. |

Barrel ADS steps are generated per weapon in `BARRELS[].adsTimeTierModByWeapon`.
Run `python scripts/frosty-barrel-ads.py --root <Frosty-export-root>` to update them,
or add `--check` to compare the catalog with current XML ([raw mode](../MAINTENANCE.md#raw-mode)
replaces `--root` here and in the two commands below). The generator follows
ability selectors into WB animation/FOV effects and reads the signed index field.
Equal animation/FOV effects count once; no linked effect contributes zero. It
does not use the old comparison's numeric values or combine the separate GS route.
The identity map must cover every supported barrel selection. Conflicting source
values stop generation. [Generated evidence](../reference-data/provenance/frosty-barrel-ads-generated.json)
retains source references and hashes. The current export has 234 source records
for 233 unique selections, because KTS100 Short has two agreeing source records.
M4A1 Basic remains 200 ms; both VSSM barrels remain 250 ms with other defaults.
See the [generated attachment values](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/ATTACHMENTS.md#generated-site-values)
for further source-generation candidates and limits.

Grip handling and laser spread use per-weapon `frostyModifiers` in their catalog
records. The resolver merges these after selecting the normal or combined rail
slot. Magazine handling is generated into the existing per-weapon magazine fields.
QD Grip Pod also carries per-weapon `adsRecoilTierMod: 3` and `hipRecoilTierMod: 3`
on BROD 3, EF88, M16A4, RPK-74M and VSSM, and since 2.1.1.0 on the Mk 24 and Z84M
([bug entry 21](ATTACHMENT_BUGS.md)), matching the Frosty
`amountTier.add = 3` operands; other weapons keep the catalog tier 2.
Control captures of 13 September 2026 confirm tier 3 on the first five
([review](../reference-data/provenance/qd-grip-pod-screenshot-review-2026-09-13.json)).
The handling generator keeps these recoil fields when it regenerates.
Run `python scripts/frosty-attachment-handling.py --root <Frosty-export-root>`;
`--check` compares without writing and `--review` writes evidence only
([raw mode](../MAINTENANCE.md#raw-mode) is also accepted). The current
conversion generates 5,489 fields and three source base indices. All 1,487 handling
selections have source identities, with no deferred fields. Two belt-box description
mismatches are retained as possible game bugs; the
[description mismatch list](ATTACHMENT_BUGS.md) tracks all reviewed
text and data conflicts. AK-205 Underslung Mount is not offered: its only source is
an ability branch without an attachment record, and the game menu omits it.
M60/PW7A2 bases and magazine modifiers are converted together so their calculated
ADS times and movement speeds stay unchanged. The generator stops if a previously generated field loses its
source mapping. The linked review identifies these exceptions and the corrected
CQB/Lightened labels in the older audit.

Attachment effects are specific to an aim state and recovery phase.
Heavy-type barrels use source ADS increment ×0.666667, firing
coefficient ×1.837117 and firing/not-firing offsets ×0.666667. Increment precision
is retained for simulation. AK4D recordings support the ADS reduction; transfer
to other weapons and barrel variants remains source-based. Muzzle ADS recovery
boosts scale the ADS firing offset. Light factors separately scale hipfire
increase, firing coefficient, and firing/not-firing offsets. [Recoil and spread](RECOIL_SPREAD_MODEL.md) explains fallback parameters
and which retained native fields are unused.

Flashlight, Hipfire Taclight, Combo Red and Combo Green use the same source factors
across all 137 supported selections: increase ×0.666667, firing coefficient
×1.837117, and firing/not-firing offsets ×0.666667. A light selected through a
combined slot participates once. Current Frosty slot assignments do not permit
a separate light alongside a combo laser on any offered weapon. The model treats selected
lights as active; native switching and operation order remain unverified. The
idle offset operand is retained but unused. The combo lights' hipfire effect is active.

## Source review of Linear Comp and burst attachments

`scripts/frosty-assumption-review.py --root <Frosty-export-root> --apply` generates
four recoil tier fields for Linear Comp and the three burst attachment records.
Use `--check` to compare without writing; [raw mode](../MAINTENANCE.md#raw-mode) replaces
`--root`. All 53 supported weapon/attachment
pairs are traced from the attachment ability; burst effects additionally follow
the nested fire-mode selector into that weapon's GS bindings.

Linear Comp has amount -1 and variation +3 in ADS and hip. Ordinary Burst Training
and SL9 Burst Mode have net amount 0 and variation +3 in both aims. GRT-BC Burst
Training has net amount +1 and variation +3. These fields are source-backed;
the hip effects do not change the established ADS effects or burst cadence.

[Field evidence](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-assumption-review.json)
records operation, source status, simulation support, XML path, GUID, field path,
raw operand, and hashes separately. The existing burst cadence and the native
recoil/recovery equation are not proved by this modifier trace. `GRM_AutoIdentifier_P00` adds -0.0006 seconds to recoil duration in both aim
states for GRT-BC, SG553R, SL9, PW5A3 and CZ3A1. Per-weapon ergonomic overrides
apply this addition after the selected muzzle duration override.

## Belt-box moving-ADS spread

M240L 75 Rnd has a linked magazine modifier of +1 moving-spread index. With
other spread modifiers absent, minimum moving-ADS spread changes from 0.32 to
0.22 degrees; its 50- and 100-round boxes have no magazine spread shift.
M60 has 50- and 100-round options in the reviewed export, not a 75-round box.

L110 and M123K 200 Rnd apply no moving-ADS spread shift. Matched mid-strafe
screenshots show the same HUD bracket width for 100/200 rounds (13-14 px without
a grip; 17 px with Ribbed Vertical). Neither weapon has a linked magazine spread
operand, so no spread step applies; with no other spread modifiers,
both boxes retain 0.32 degrees.

Their descriptions still state reduced accuracy while moving in ADS. This may be
a game or description bug; a future fix is not confirmed. `descriptionMismatch`
retains the mismatch. Recheck captures and source bindings after game updates
before adding a penalty. The screenshots establish HUD behavior, not exact
projectile angles. [Capture evidence](../reference-data/provenance/belt-box-moving-ads-2026-09-13.json).

Source trace (13 September 2026). L110 is `Minimi` and M123K is `MG4K`. Their
200-round attachments use selector `U_WPM_MAG_200Ext1_556_W50` (`f601eb64-…`).
Its package `WPM_MAG_200Ext1_556_W50` holds only magazine data (200 rounds),
`WME_ADSMoveSpeed_M05`, `WME_ADSTime_FOV_M10`, `WME_ADSTime_Anim_M10`,
`WME_Draw_Deploy_M05` and `WME_Draw_Sprint_M05`. The only GS binding in
`GS_Minimi` and `GS_MG4K` is `GID_ADSTime_MAG_M10`. The other GUID occurrences are
the two ability progressions and four shared M320/M26 `SRU_*` lists.

M240L 75 Rnd has two links. `GS_M240L` binds selector `U_WPM_MAG_075Ext1_M240L_W10`
to `GDM_Array_ADSMoveDispersion_MAG_P10` (index +1 on
`MovingZoomedMinAnglesArrayIndex`, base 3). Its package also contains
`WME_DynamicPivot_P10`. The 200-round package has neither link. Existing
`GDM_Array_ADSMoveDispersion_MAG_M10` and `WME_DynamicPivot_M10` are not used by
either weapon; only foregrip and grip-pod packages use `WME_DynamicPivot_M10`.

The index shift changes all four `ZDA_Moving_Weapons` columns: moving minimum
0.32 → 0.22 and the probable jumping/sprinting ADS minimum 1.13 → 0.97 (see
[STAT_LADDERS.md](STAT_LADDERS.md#ads-in-ads-movement-and-moving-ads-spread)). It
does not change `IncreasePerShot`, which is a GS `DispersionBehavior` scalar with
no selector binding.

`WME_DynamicPivot_*` is `WeaponAnimationSettingsCombinableModifierBase` (GRX type
for `SVDM_WB.WeaponModifierDataAssets[132].Modifiers[2]`). Its non-identity fields
are X/Y/Z multipliers `Field_f235e44f` and `Field_a4f104cc`: M10 1.333333, P10 0.75,
P20 0.5625. Canted iron sights set only `Field_f235e44f` (2.5 or 3 on X/Y). The
field names are unresolved; it is probably pivot/sway animation scaling, not a
spread operand. The analyzer does not model it.

## Tactical reload and magazine capacity

For ordinary magazines:

```text
tacticalSeconds = baseTacRld /
                  (RELOAD_SPEED_MULTIPLIERS[reloadSpeedTier or 0] × ergoReloadMult)
```

For an explicit animation override:

```text
tacticalSeconds = tacRldOverrideMs / ergoReloadMult / 1000
```

The override already supplies the magazine animation time; do not also divide it
by the ordinary magazine factor. An absent ergonomic multiplier is 1. Invalid
present scalar inputs or an unsupported normal factor yield null timing.
For example, PP-19's 53-round override is 2667 ms; Improved Mag Catch at 1.063
gives about 2508.937 ms, displaying 2509 ms. Its composed-loadout evidence is distinct
from a single-attachment panel observation.

![Ordinary magazine versus animation-override reload calculation, with PP-19 timing example](img/reload-paths.svg)

The [exception register](../data/reload-exceptions.json) preserves five animation
record identities covering eight magazine entries (the ELR-40 record added with 2.1.1.0), plus a screenshot exception and
composed-loadout evidence. The browser does not load this file; the maintained
magazine fields contain the accepted values and validation checks their agreement.
The PP-19 20 Fast suspected-game-bug note records observed behavior; a fix remains
unconfirmed.

Selected `magData.mag` overrides the base weapon's capacity. Do not infer chamber
rules by subtracting one from every record. Empty reload is retained from the weapon;
the tactical resolver does not derive attachment-adjusted empty reload or per-shell
reload cycles.

## Projectile velocity and ammunition

Merge the global ammo record with `WEAPON_AMMO[id].effectOverrides[ammoId]` before
using its effects. A projectile override replaces pellet count/damage curve for
that weapon/ammo pair; no override retains the base projectile data.

Velocity composition has two stages. A `subsonic-tier` treatment applies the stored
nonnegative tier to the 0.8 factor; an absolute treatment supplies the recorded
pre-barrel velocity. Then the barrel applies `0.8^(−velTierMod)`. If the barrel has
no tier field, a valid legacy `velMult` can be used. A present invalid barrel tier returns an invalid result. An invalid or unrecognized
ammo treatment returns the base velocity with a diagnostic reason.

`_projectileVelocityMps` retains precision; `bulletVel` is the floored display value
with a narrow floating-point epsilon correction. Physics must not reuse the floored
card value when the precise result is available. Ammo drag is selected separately
in UI projectile-model assembly; it is not a velocity-tier effect.

## Other effects and disclosure

Head/limb multipliers follow [damage policy](DAMAGE_BALLISTICS.md), including ammo
and weapon-specific exceptions. Spot-on-fire ranges multiply the selected muzzle,
barrel and ammo source factors by the retained 54 m world / 150 m minimap bases.
These bases and multiplicative composition reproduce the earlier rounded ranges:
suppressor 21 m, subsonic about 64 m, both about 9 m. They are inferred from the
site/source agreement, not independently decoded native range fields. Zero is valid.
Two groups use other bases, stored in their WB files: the M433, SGX, L110 and P18
use 75 m world since 2.1.1.0 ([bug entry 17](ATTACHMENT_BUGS.md)), and the M45A1
and vz. 61, subsonic by default, use 27 m world / 64.29 m minimap.

Collateral now resolves all supported selections through a generated per-weapon/ammo
map. The generator sums source base and ammo index shifts, clamps to 0..9, and
retains exact table values. The old ammo/class fallback remains only for missing
entries outside that complete supported map. Regeneration uses the source 5 s baseline plus the source ammo addition:
Frangible +4 s and Flechette +2 s. Collateral and regeneration are displayed values. TTK excludes penetration and
healing simulation.

Weapon sway displays the percentage change from sight, muzzle, magazine and
barrel source factors against the bare weapon. Factors multiply: 1.5 means +50%,
0.6666667 means about -33.3%, and 0.4444444 means about -55.6%. Weapon-specific
muzzle exceptions are retained. Iron sights carry ×0.6666667 through
`SIGHTS[iron].weaponSwayMultByWeapon` on the 60 weapons whose iron sights import
`WPM_Sway_IronSights_P05`; bolt-action rifles have none by design, and BROD 3 has
none in game (bug 16). Optics carry no sway factor. Camera sway is not modelled.
M4A1 recordings show the reduction (vertical sway ratio 0.68 against ROX) and BROD 3
recordings show none. The same recordings support multiplication: M4A1 iron sights with
the 20 Rnd magazine give 0.28 against ROX with 30 Rnd, where 0.667 × 0.444 = 0.296 ([captures](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/sight-sway-ads-move-captures-2026-09-25.json)).

Optics in the Variable High and Thermal categories set `adsMoveSpeedTierShift: 1` (one ADS-move tier
slower, source `WME_ADSMoveSpeed_M05`). M4A1 menu captures confirm it: ADS move
0.82 → 0.75 and Mobility 74 → 72; no other optic changes a menu stat.

Capabilities without a numeric stat are stored as `utilities` (label → value) and
shown as green chips: Fire while Sprinting (Compact Handstop), Gadget Draw Speed
(Underslung Mount), Flashlight with its activation (Toggleable, ADS or Hipfire; combo
lights are Toggleable), Auto-Zeroing (Range Finder), Reload in ADS (Magwell Flare)
and Rechamber in ADS (DLC Bolt). They do not change the simulation. Match Trigger
carries its effects in a `semiAuto` block that the resolver applies only while the
selected fire mode is semi-automatic: +3 on both recoil tier exponents, recoil
decrease factor ×1.728 in both aim states and no spread increase per shot (Frosty
`GRM_MatchTrigger_ERG_P15` and `GBM_NoIncrease_ERG_P00`, reached through an
embedded context identifier; L17 and L24 in the research notes). The source path
is established. Activation in semi-automatic fire is observed for the spread effect: the
bare Mk 24 and NSW4 bloom on every semi shot and do not with Match Trigger (19 November
recordings, [bug entry 26](ATTACHMENT_BUGS.md)); the recoil and recovery effects are
observed on the NSW4 and B36A4 (19 November slow-fire pairs, 28 to 30 shots each: view kick ratio
0.79 and 0.82 against a predicted 0.84, and time to recover 80% of the kick 188 and 189 ms against
248 and 236 ms bare). Slow-fire M433 recordings (19 November, four clips, 59 bare and 60
Match Trigger shots at about 0.9 s spacing) show no change: mean view kick ratio 0.98 and
time to recover 80% of the kick 236 ms in both, against a predicted 0.84 and a ×1.728 faster
recovery. The M433 is the one weapon whose weapon file lacks the Match Trigger activation chain
([method notes](ATTACHMENT_BUGS_METHOD.md)), so on the M433 the attachment is inactive in game
and the site's M433 override drops the semi-auto effects ([bug entry 29](ATTACHMENT_BUGS.md)). The operator confirms
Match Trigger has no effect in automatic fire (an early EF88 and BROD 3 bug that applied it in
automatic fire has been fixed). EA has said the attachment must not affect automatic fire, which the gating
follows. Its two spread rows in the Attachment Effects panel carry a footnote on
every weapon but the EF88, BROD 3, Mk 24 and NSW4: semi-automatic fire already adds no
spread per shot there ([bug entry 26](ATTACHMENT_BUGS.md)), so the rows change
nothing in practice. The Bipod has no undeployed
effect; the Mounted stance deploys it (and the grip pods) through each grip's
`deployed` block, see the [recoil and spread guide](RECOIL_SPREAD_MODEL.md#mounted-stance-deployed-bipod-and-grip-pods).

Ergonomics can change fire mode. Auto takes precedence over burst and clears burst
metadata; a configured `autoRpm` can change cadence, as with VSSM Folding Stock's
800 RPM. Folding Stock also sets `recoilDecreaseFactorOverride: 76` and
`recoilDecreaseTimeExponentOverride: 1.24`. The resolver copies these to `decFactor`
and `decTimeExp` in both aim-state groups, without modifying the base weapon.
The current recovery equation consumes them. Smooth recoil uses source operands:
`1.2` recovery and a `0.05`-second duration override for ordinary modifiers, or
`1.728` and `0.066667` for 18 mapped Bolt weapon–muzzle combinations. The resolver
merges `muzzle.weaponOverrides[weaponId]` over the muzzle catalog record first.
This selects the attachment-specific values in both aim states; it is not a
weapon-class override. Base duration is read from each weapon's recoil group.
The override precedes ergonomics duration additions; the simulation delivers
recoil over the resulting duration with concurrent recovery. See the
[per-attachment table](RECOIL_SPREAD_MODEL.md#duration-and-smooth-attachment-selection)
and [validation and assumptions](archive/RECOIL_MODEL_VALIDATION_2026-09-11.md). Visual recoil, sway and
laser visibility are descriptors; there is no separate camera/sway/visibility model.

`assumed:true` or nonempty `assumedFields` marks a selectable effect as assumed.
Field-level notes identify the uncertain effect without marking every field as
unknown. Shared-slot selections use the same assumption detection and effect
resolver as separate slots. Combo lights apply their source hipfire factors.
See [model limitations](MODEL_LIMITATIONS.md) for unresolved native behavior.

The eight recovery/duration muzzle entries no longer carry `*` markers; their
numeric inputs are from Frosty, while simulation limits remain documented in the
recoil model. VSSM Folding Stock no longer carries it either (26 October 2026): its
decay factor and time exponent are Frosty source values, run through the same
recovery law as every weapon. No attachment carries the marker now. Heavy, Heavy Extended, Cryogenic,
Flashlight, Hipfire Taclight, Combo Red/Green, Linear Comp and the three burst
entries no longer carry that marker. In-game tooltip descriptions are a separate
display layer and do not add or change attachment effects. See the
[description audit](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/UI_TEXT.md#current-site-mapping) for the
18 approved panel-text exceptions and remaining missing descriptions.


## Approved source operand additions

Smooth Bolt muzzle overrides also add -0.5 to `decTimeExp` in both aim states,
after any ergonomic exponent override. The 18 existing source-mapped selections
use this addition; ordinary Smooth modifiers do not. The recovery equation is
unchanged and remains a model assumption.

Mini Scout Tungsten applies the combined -1 and -6 source recoil amount steps
(-7 total) in ADS and hip. Other sniper Tungsten values are unchanged.
The operator approved these source composition choices. Since update 2.1.2.0
Slim Angled on all seven bolt-action rifles (PSR, SV-98, L115, Mini Scout,
Interdictor, ELR-40, M2010 ESR) selects `FastBOLT02_W15` (15 points), which
carries no moving-ADS dispersion binding, so the site applies no moving-ADS
penalty for it. Full Angled on these rifles selects `FastBOLT01_W05` (5 points)
and keeps the -1 moving-ADS spread row step. Checked against the 2.1.2.5 files
on 29 November 2026 ([receipt](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-2026-11-29-L4098-slim-angled-handstop-dual-shot.json)).
Before 2.1.2.0 the Slim Angled action on six of these rifles (all but the
M2010 ESR) selected the Full Angled package and carried that penalty
([September captures](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/sniper-slim-angled-moving-ads-2026-09-14.json)).
KS18K Slim Angled uses zero moving-ADS penalty. Its similarly named GDM modifier
belongs to `Field_b30a73ed`, not moving-ADS collection `Field_2ffeb6ac`.
The [21 September indicator captures](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/ks18k-ads-indicator-2026-09-21.json)
support the retained zero; the other collection's effect and pellet distribution
remain unresolved. See the [attachment trace](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/ATTACHMENTS.md#weapon-attributes-attachment-tracing-21-september-2026).
