# Game bugs and mismatches

This list records game bugs and mismatches found while building the site. Most entries are
attachments whose in-game stats and in-game description conflict; weapon stats and stat-panel
errors are listed here too. The file keeps its name, `ATTACHMENT_BUGS.md`, so that existing
links to it stay valid.

Each entry is one of these types:

- **Game error**: the description is correct, but the game does not apply a stat that
  the description states, or applies a stat that the description does not state.
- **Description error**: the game stats are correct, but the description states a
  wrong stat.
- **Visual error**: the attachment looks wrong on one weapon compared with other
  weapons. Stats and description are not affected.
- **Suspected game error**: source or panel behavior is inconsistent across weapons,
  but the intended behavior is not confirmed.
- **Source data inconsistency**: the source stores conflicting values for a weapon
  property; in-game timing shows which value the game uses.
- **Game display error**: the stat panel shows a value that the game does not apply, or a
  wrong value for a stat with no gameplay effect.
- **Menu error**: the attachment menu offers an entry that should not be there, such as a
  duplicate of another choice. Stats are not affected.

Descriptions that leave out an effect that the game applies consistently are not
errors. They are in [Accepted text](ATTACHMENT_BUGS_METHOD.md#accepted-text).

A future game fix is not assumed. Recheck every entry after a game update. Source
references are to the 1.4.2.5 Frosty XML export unless a build is named.

Entries the game has fixed are in [ATTACHMENT_BUGS_RESOLVED.md](ATTACHMENT_BUGS_RESOLVED.md).
The review method, accepted text and scan candidates that are not bugs are in [ATTACHMENT_BUGS_METHOD.md](ATTACHMENT_BUGS_METHOD.md).
The recheck results for each game update are in [ATTACHMENT_BUGS_RECHECKS.md](ATTACHMENT_BUGS_RECHECKS.md).

## Status overview

Site status uses one of these values, followed by the value that the site applies:

- **Matches game**: in-game panels or captures confirm the site value.
- **Matches source data**: the site value is from Frosty data. Not checked in game.
- **Does not match game**: in-game evidence conflicts with the site value.
- **Not modelled**: the site does not show this property.

The site models what the game does. Most game errors where the in-game effect differs from
the description are listed in `GAME_BUGS` in `data/attachments.json`. The
attachment menu marks those choices with †, and the Attachment Effects panel marks the
affected stat and adds a one-line footnote; the detail stays in this file.

| # | Attachment | Weapons | Type | Error | Site status |
|---|---|---|---|---|---|
| 10 | 50 Rnd | KTS100 MK8 | Description error | The description states improved handling. Compared with the default 60 Rnd magazine, only reload speed and sway improve; ADS time, weapon draw speed and ADS movement speed do not change. | Matches game: reload 2.876 s, ADS and draw unchanged (sway from source data) |
| 11 | R-MR 1.00x, ROX 1.50x, Mini Flex 1.00x, A-P2 1.75x, RO-S 1.25x, CQ RDS 1.25x | RPK-74M (confirmed), L115 (source only) | Visual error | The optic looks smaller and further away, and the arm looks stretched. Both weapons use the base optic parts, which keep the default render FOV 55; other long guns use riser parts at 40 (CQ RDS 44). | Not modelled |
| 13 | Tungsten Core | Mini Scout, with sniper comparisons | Game error | Mini Scout stacks one and six recoil penalty steps (seven in all); the other six bolt-action rifles use six. Six steps as the intended sniper rule is a hypothesis. | Mini Scout matches game: −7. The L115 and Interdictor part was resolved in 2.1.2.0 ([resolved](ATTACHMENT_BUGS_RESOLVED.md#13-l115-and-interdictor-tungsten-core-resolved-part)) |
| 14 | Burst Mode, Burst Training | GRT-BC, SL9, KORD 6P67, SG 553R, PW5A3, KV9, CZ3A1, UMG-40 | Game error | The menu does not show the burst recoil modifiers on any of the eight weapons: they are bound to the `BurstFireActive` runtime token, not the attachment selector the menu evaluates. Whether the modifiers apply during firing is an open question; GRT-BC firing tests are inconclusive. | Matches game: Weapon Attributes follow the menu; firing simulation keeps source modifiers (firing not confirmed) |
| 15 | None (base weapon, default magazine) | SOR-300SC, GRT-CPS | Source data inconsistency | The empty-reload entry stores `ReloadTime` 3.284 s, but `ReloadTimeBulletsLeft` and the reload phase list end at 3.2 s and 3.034 s. Timed captures show the game uses 3.2 s and 3.034 s. Sym's data also lists 3.284. | Matches game: empty reload 3.2 s / 3.034 s |
| 16 | Iron Sights | BROD 3, NSW4 | Game error | The description states reduced weapon sway. The BROD 3 and NSW4 iron sights do not import the iron-sight sway package (weapon and camera sway ×0.667) that the other weapons use. | Matches game on the BROD 3 (25 September capture) and source data on the NSW4: no iron-sight sway on either (marked †) |
| 18 | Hollow Point | Mk 24 | Suspected game error | Costs 5 points, the same as Standard; every other weapon's Hollow Point costs 15 or 20. | Matches game: cost 5, headshot 1.80 with Hollow Point |
| 21 | QD Grip Pod | EF88, M16A4, NSW4, BROD 3, RPK-74M, VSSM | Game error | The QD Grip Pod reduces recoil by 3 steps instead of 2 on the six weapons listed. Descriptions and costs are the same as elsewhere. The Mk 24 and Z84M grips (Adjustable Angled, Full Angled, QD Grip Pod) were fixed in 2.1.3.0 ([resolved](ATTACHMENT_BUGS_RESOLVED.md#21-mk-24-and-z84m-grips-resolved-part)). | Matches game: the stronger QD Grip Pod step on the six weapons |
| 22 | Weapon Precision stat (no attachment) | Interdictor | Game display error | Precision reads 1; other bolt-action rifles read 100. The Interdictor's fallback table row is 0.5 where theirs is 100. Its keyed row reads 100, so the panel appears to use the fallback row. | Does not match game: shows 100 |
| 23 | QMK 3.00x; MGO 3.50x; PA-SL 2.50x; 1p87 1.50x; LDS 4.50x | QMK 3.00x: M16A4, Mk 24. MGO 3.50x: Mk 24. PA-SL 2.50x: SGX. 1p87 1.50x: M87A1. LDS 4.50x: UMG-40 | Suspected game error | Equipping one of these scopes on the weapons listed for it removes the whole Optic Accessory slot. Other scopes of the same magnification, where the weapon has one, keep it. In 2.1.3.0 the Interdictor MGO 3.50x pair was resolved ([resolved](ATTACHMENT_BUGS_RESOLVED.md#23-interdictor-mgo-350x-resolved-part)). On the Mk 24, M16A4 QMK, M87A1 and UMG-40 pairs the scope is now named only by the new Canted Thermal accessory, which is switched off in the game (kill switch on), so the slot stays empty until that accessory goes live. On the SGX no accessory list names the PA-SL. | Matches game (operator, 13 October and 19 November; files re-read 8 December 2026): with these scopes the site offers no Optic Accessory |
| 25 | Bipod, deployed | Mk 1 Mod 0 | Suspected game error | Under the bipod selector the Mk 1 Mod 0 binds the recoil package only; the five other DMRs (LMR27, M39 EMR, GRT-CPS, SVK-8.6, SVDM) also bind the hip-dispersion array. Source files only; not recorded in game. The Mk 24, EF88, VSSM, Z84M, BROD 3 and NSW4 bindings were restored in 2.1.3.0 ([resolved](ATTACHMENT_BUGS_RESOLVED.md#25-deployed-bipod-and-grip-pods-do-not-stop-per-shot-spread-growth-resolved-part)). | Pending site update: the Mk 1 Mod 0 bipod is marked † for Hipfire Spread; the Mk 1 Mod 0 grip pods were not compared |
| 26 | None (semi-auto fire mode) | EF88, BROD 3, Mk 24, NSW4, SGX | Game error | In semi-auto these five weapons still bloom per shot. Every other weapon that offers auto and single binds `GBM_NoIncrease_Semi_P00`, which zeroes the per-shot increase in semi. The EF88, BROD 3, Mk 24 and NSW4 do not bind it. The SGX binds it, but its weapon file no longer imports the semi-auto condition the binding is keyed on. | Matches game on all five (SGX verified by the operator 19 November, no capture; Mk 24 and NSW4 recorded 19 November; EF88 and BROD 3 recorded 17 October and verified again by the operator in the firing range): `hipNoBloomOnSwitch` false for the five, true for the rest |
| 27 | CQB Suppressor; candidate: Lightened Suppressor | ELR-40; candidate (unverified): Mk 1 Mod 0 | Game error | The ELR-40 suppressor shows the CQB Suppressor name and description in game, but its source binds the Lightened Suppressor selector (`U_WPM_MZL_ImprvdSuppressor02_W30`, the SV-98 precedent; the sniper CQB Suppressor uses `ImprvdSuppressor01`) with the bolt-action recoil package, and its raw values carry no hipfire penalty. The CQB Suppressor incorrectly receives the Lightened Suppressor recoil benefits. Candidate, unverified: the Mk 1 Mod 0 "Lightened Suppressor" selects `U_WPM_MZL_Suppressor02_W25`, where 53 of the 54 weapons with that name select `ImprvdSuppressor02_W30`. | Matches game: the CQB Suppressor receives the Lightened Suppressor recoil benefits (ELR-40). Mk 1 Mod 0: the stored weapon sway x1.5 is applied, not marked |
| 28 | Burst Training | KORD 6P67, SG 553R, PW5A3, UMG-40, KV9, CZ3A1 | Suspected game error | Equipping Burst Training reverses the fire-mode cycle: Auto → Burst → Single becomes Single → Burst → Auto. All six use the same base order and attachment modifier, which sets Burst as primary and Auto, Single as alternates. Intended cycle order is not confirmed. | Not modelled: in-game fire-mode cycle order |
| 29 | Match Trigger | M433 | Game error | The Match Trigger does nothing on the M433. Its weapon file points to a shared package whose effect list is empty, where every other weapon holds a working local chain. Slow-fire recordings show no recoil or recovery change on the M433 and a clear one on the NSW4 and B36A4. | Matches game: the M433 override drops the semi-auto effects |
| 30 | G43 Magnifier (Optic Accessory) | PP-19 | Game error | The magnifier is meant to double the sight's magnification (4.00x on a 2.00x sight). On the PP-19 it gives 3.00x on every sight, because none of its eight magnifier-capable sights carries the key that selects the per-sight zoom, so the magnifier falls back to its default. | Not modelled: the site shows no magnifier zoom on any weapon |
| 33 | 15 Rnd magazine (Compact, `AD_Shared_MAG_015Cpt1_762N`) | Mk 24, TR-7, M277 | Description error | New text in 2.1.3.0: "Extended magazine with increased capacity at the cost of movement speed while aiming down sights (ADS)." The stored effects are those of a compact magazine against the weapon's default magazine (capacity -5, ADS time -1, sway x0.667, reload x1.13) with no ADS-movement penalty. | Matches source data: the site applies the stored effects; showing the game's text with a mismatch mark is pending the 2.1.3.0 site update |
| 34 | None (zeroing, no attachment) | Mk 1 Mod 0 | Suspected game error | Zeroing is fixed at 75 m and cannot be changed. The six other DMRs and the seven bolt-action rifles offer 100 to 500 m. The Mk 1 Mod 0 stores the carbines' single-distance zeroing list instead of the DMR bracket. | Matches game (clan report, 8 December 2026): locked to a 75 m zero in the Soldier Target view (`fixedZero`) |
| 35 | Sights and scopes | Many weapons across classes | Visual error | On some soldier skins the left thumb or hand is drawn inside the scope picture and can cover its lower half. Suspected cause: those skins' hands are not hidden from the scope picture as they should be. | Not modelled |
| 36 | Scopes of 2.50x and above | GRT-CPS | Visual error | The gun's rail guards are drawn at the bottom of the scope picture, where its other parts are left out. Suspected cause: one setting of their material is off where the gun's other parts have it on. | Not modelled |
| 37 | Unstoppable Force weapon package | Z84M | Visual error | When aiming down sights the gun and arms move out of view and nothing is drawn while aiming, the optic included. Started with update 2.1.3.0. Suspected cause: the update added a short iron sight for this package that is fitted even when an optic is used. The PW5A3 Broadsword package has the same rule and is a candidate, not checked. | Not modelled |
| 38 | Low-Profile Stubby with the CQB Sights | PW7A2 | Visual error | When aiming, the soldier's left hand stands in front of the folded iron sight and covers the front post, so the sight cannot be used. | Not modelled |
| 39 | Weapon packages (loadout menu) | All weapons | Suspected game error | A package chosen for a weapon is forgotten when another weapon is equipped: the first weapon goes back to the package whose attachments were last edited. Started with update 2.1.3.0. Suspected cause: the update rewired the menu's Equip handlers, and choosing a package no longer saves it as the weapon's active package. | Not modelled |
| 40 | Bipod; Classic Grip Pod and QD Grip Pod, deployed | Bipod: L115. Grip pods: L115, Interdictor | Suspected game error | These use the mounted recoil reduction of the automatic weapons and DMRs. The other bolt-action rifles use a stronger bolt-action version. Recoil kept when mounted: about 54% (bipod) and 61% (grip pods), against about 16%. Source files only; not recorded in game. | Matches source data: the smaller reduction in the Mounted stance (marked †) |
| 41 | Frangible | Mk 24 | Suspected game error | Costs 20 points; every other weapon's Frangible costs 15 since update 2.1.2.0. EA's notes for that update say the Mk 24 cost was corrected, but it did not change. | Matches source data: cost 20 |

Entry 5 was removed on 14 October 2026 (see
[rejected findings](ATTACHMENT_BUGS_METHOD.md#review-method-and-rejected-findings)); numbers are not reused.
Other numbers missing from the table are resolved entries, listed in [ATTACHMENT_BUGS_RESOLVED.md](ATTACHMENT_BUGS_RESOLVED.md).

Accepted as less detailed but consistent text: Slugs recoil, PP-19 53 Rnd ADS
movement, SL9 60 Rnd weapon draw, RPK-74M 95 Rnd ADS time, and Linear Comp overall
recoil. See
[Accepted text](ATTACHMENT_BUGS_METHOD.md#accepted-text). Source candidates that are not confirmed bugs are in
[Multi-package scan candidates](ATTACHMENT_BUGS_METHOD.md#multi-package-scan-candidates).

## Game errors and suspected errors

### 13. Sniper Tungsten Core recoil penalties are inconsistent

- **Partly resolved.** The L115 and Interdictor part was resolved in 2.1.2.0; see [resolved entries](ATTACHMENT_BUGS_RESOLVED.md#13-l115-and-interdictor-tungsten-core-resolved-part). The Mini Scout part is still in the game.

- **Status.** Game error.

- **In-game text.** "Ammunition that trades recoil for improved penetration,
  resulting in greater damage to soldiers behind the initial target."
- **Confirmed configuration.** M2010 ESR, PSR and SV-98 bind the Tungsten Core
  selector to `GRM_Recoil_AMO_Bolt_M10`: −6 ADS and hip recoil amount steps,
  with no variation shift. L115 and Interdictor bound `GRM_Recoil_AMO_M10`
  (−1 step) until 2.1.2.0 and now bind the six-step package, as does the ELR-40.
  Mini Scout binds both and sums to −7. These are penalties, since
  the recoil multiplier is less than one.
- **Game error.** The operator considers the six-step setting on the three
  launch snipers the intended sniper penalty, and the later L115 setting a
  missed configuration. This is a plausible consistency hypothesis, not confirmed
  developer intent. Caliber alone does not establish the intended game value.
  Mini Scout's duplicate binding also warrants review (the Interdictor's one-step
  setting, also questioned here, became six steps in 2.1.2.0); do not replace their observed/source values with a uniform rule.
- **Evidence.** Both saved Frosty builds (1.4.2.5 and 1.4.3.0) contain the traced
  bindings. The three new Tungsten panels read Control 11, 9 and 14, respectively,
  matching the six-step calculation. Mini Scout's saved panel reads recoil 1.5°
  and Control 17, matching seven steps; six steps would give Control 18.
- **Site.** Applies the actual per-weapon values. The three six-step overrides
  were added on 21 September. L115 and Interdictor stayed at one step until 2.1.2.0
  and now use six, as in the files; Mini Scout retains its existing seven-step override. For multiplier 0.94, the increases
  are approximately 6.38%, 44.95% and 54.21% for one, six and seven steps.
- **Source.** [Tungsten Core trace](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/sniper-tungsten-recoil-2026-09-21.json).

### 14. Burst attachments: menu omits burst recoil modifiers; firing effect unresolved

- **Status.** Game error (menu display); firing effects remain unresolved.

The entry has two parts. 14a is a confirmed menu observation on all eight
burst-capable weapons. 14b is an open question about firing. The menu observation
is not evidence about GRT-BC firing, because every burst weapon shows it.

#### 14a. Menu does not show burst recoil modifiers (all burst weapons)

- **Source.** The sourced burst selectors give +3 variation steps on all eight
  weapons. The amount is unchanged, except +1 step on GRT-BC
  (`scripts/attachment-effects.test.mjs` checks these tiers). On GRT-BC, the
  trace shows the burst conversion (−1 amount, +3 variation) and a recoil
  package (+2 amount) behind a nested fire-mode selector (mask 8). The other
  seven weapons' selector structure was not traced individually.
- **Observed panels.** Every burst panel keeps the recoil-based Precision and
  Control of the same weapon with no burst attachment:
  - GRT-BC Burst Mode, equipped: 26/37, recoil 0.8°, variation 26.1°.
  - SL9 Burst Mode, equipped: Control 55, recoil 0.5°, variation 13.0° are
    unchanged. Precision changes 61 to 78 only through the burst RPM (675 to 771).
  - KORD 6P67 Burst Training, equipped: 33/55.
  - SG 553R and PW5A3 Burst Training, hover only: 23/37 and 35/53.
  - CZ3A1, KV9 and UMG-40 Burst Training, historical audit panels (July/August
    2026 captures): 21/48, 23/60 and 53/49, identical to their None panels.
- **Contrast.** M16 A3 is a full-auto conversion, not a burst attachment. Its
  preview changes the amount (Precision 27 to 24, Control 41 to 39) but keeps
  variation 29.2°. It is a separate rule.
- **Interpretation.** The most direct explanation is that the menu preview does
  not evaluate the burst fire-mode selector. The GRT-BC trace found no broken
  reference, and the behavior is the same on all eight weapons. Thus it is a menu
  behavior, not a GRT-BC data defect. Whether the menu or the source values show
  the firing behavior is 14b.
- **Binding explanation (17 October 2026).** The source binding decides what the
  menu shows. The three fire-mode conversions differ in the menu for one reason:
  - VSSM Folding Stock shows its whole effect (variation 9.2° to 45.4°, rate 450
    to 800). `GS_VSSM` binds `GRM_FullAutoRecoil_VSSM` directly to the
    attachment's unlock selector.
  - M16 A3 Receiver shows the amount step but no variation change. Its amount
    package `GRM_Recoil_ERG_M10` is bound to the attachment selector. The M16A4's
    burst variation step is not conditional: the base recoil block of
    `GS_M16A3` stores variation exponent 3 and amount exponent −2 outright, and
    the file has no burst condition binding. Variation therefore stays 29.2° in
    full auto, in the menu and in the site.
  - Burst Training and Burst Mode show only the rate change. Their recoil
    packages are bound under the `BurstFireActive` condition token, a runtime
    fire-mode state, not the attachment selector (L13 and L59 in the Frosty
    research `ATTACHMENTS.md`). The menu evaluates attachment selectors and not
    that token, so the +3 variation step and the amount steps never appear.
  Match Trigger follows the same pattern: its effects sit behind an embedded
  context identifier (L17), and the menu shows nothing for it. This explains the
  menu on all eight weapons without a data defect. It does not settle 14b; the
  token name implies the packages apply while burst fire is the active mode.

#### 14b. Do burst recoil modifiers apply during firing? (open, GRT-BC tests)

- **Status.** Open question, recorded 21 September 2026. The GRT-BC firing tests
  are inconclusive: the measurements did not isolate variation from the weapon's
  mean recoil direction, so they do not show whether the variation modifier is active. No other burst weapon has firing tests.
- **Source expectation.** Burst Mode gives +3 variation steps and +1 amount
  step on GRT-BC. Linear Comp gives +3 variation steps and −1 amount step. If both
  packages apply and stack, the model predicts these ADS values:

  | GRT-BC setup | Recoil amount | Recoil variation |
  | --- | ---: | ---: |
  | No muzzle, no Burst Mode | 0.807° | 26.100° |
  | Linear Comp, no Burst Mode | 0.859° | 20.237° |
  | No muzzle, Burst Mode | 0.759° | 20.237° |
  | Linear Comp, Burst Mode | 0.807° | 15.691° |

- **Menu behavior.** See 14a. Linear Comp changes the displayed GRT-BC
  variation to 20.2°; Burst Mode leaves it at 26.1°.
- **Trace limit.** The burst recoil packages use a nested fire-mode selector;
  Linear Comp uses a direct muzzle selector. The traced burst references and
  selector mask agree. No broken reference was found. This does not establish
  whether the menu or firing runtime evaluates the nested selector correctly.
- **Firing evidence.** Tests at 20 m compare all four setups, including isolated
  three-round groups and five 30-round strings per setup. The operator confirmed
  the same stance, no compensation, and full recovery between strings. The later
  full-auto control used 180 ms mouse-down and 70 ms mouse-up. The results do not
  show a consistent additional variation reduction from Burst Mode. Some short
  group widths are compatible with the predicted benefit, but the sustained
  comparisons do not consistently support it. Overlapping impacts, spread,
  recoil recovery, and unverified actual shot timing limit the inference.
  The predictions included the GRT-BC's 16° mean recoil direction, but measured
  horizontal widths were not corrected for that lean. Pattern width is not a
  direct measurement of recoil variation in degrees. The corrected fixed-direction
  analysis remains inconclusive; see the [full pattern review](archive/GRTBC_RECOIL_PATTERN_REVIEW.md).
- **Matched-cadence result.** Native burst (10 ms rapid clicks) is 19–31% wider
  across the recoil direction than the 180/70 ms full-auto macro. Active modifiers
  predict about 13–15% narrower; inactive modifiers predict no change. An
  uncontrolled factor is larger than the effect under test. Probable causes: the
  rapid-click input can hold the weapon in its firing state between bursts (spread
  and recovery have separate firing and not-firing values), and the burst images
  come from an earlier session than the macro images.
- **Site.** The Weapon Attributes calculation reproduces the observed menu
  behavior (14a) by excluding burst recoil changes from the score inputs on all
  eight weapons.
  The firing simulation retains the source modifiers pending stronger evidence.
  Do not treat this open question as a confirmed correction to those
  modifiers or extend it to other weapons from these tests alone.
- **Evidence files.** Source and panel inputs:
  [burst panel trace](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/burst-panel-inputs-2026-09-21.json).
  Local measurement artifacts are under `outputs/burst-factorial-analysis/`
  and `outputs/burst-cadence-comparison/`; these ignored outputs are not shipped.

### 16. BROD 3 and NSW4 iron sights omit the sway reduction

- **In-game text.** "Basic sights with reduced weapon sway."
- **Source trace (1.4.3.0).** Iron sights on 56 weapons import
  `WPM_Sway_IronSights_P05`, which imports `WME_WSway_P05` and `WME_CSway_P05`
  (weapon and camera sway ×0.666667). The BROD 3 iron sights use the same text but
  do not import the package.
- **Skin variants (1.4.3.0).** BREN3 has one primary iron-sight attachment; canted
  iron sights are a separate optic accessory. The WSE0231 skin includes regular and
  folded iron-sight art with a handguard variant, but no separate primary sight effect
  or handguard-specific sway selector was found. The site's BROD 3 effect is unchanged.
- **NSW4 (19 November 2026, client 2.1.2.0).** The NSW4 iron sights carry no sway effect in the 2.1.2.0
  files (the same effect classes as the BROD 3, without the two sway classes the other weapons have), and the
  operator confirmed that their in-game description reads "Basic sights with reduced weapon sway." The site
  already applied no reduction; `GAME_BUGS` (ref 16) now marks the NSW4 as well. No sway recording was taken.
- **Not a bug on bolt-action rifles.** M2010 ESR, SV-98, PSR, Mini Scout, L115 and
  Interdictor also lack the package. The operator considers this intended for
  their weapon design. In game (operator check, 25 September), all six show "Basic
  sights without any scope glint." with no sway claim. The site's M2010 ESR, SV-98,
  PSR and Mini Scout tooltips link the generic sway text (`0BB6AC0B`) through their
  source `AD_*` descriptors; that is a site text-link error, not a game error.
- **Site.** Since 25 September, iron sights reduce weapon sway ×0.667 on the
  source-bound weapons: 56 then, 59 since 2.1.1.0 added the Mk 24, Z84M and RSPR. BROD 3 and NSW4 follow the source with no reduction, and
  their iron sights are marked † with this note.
- **Capture check (25 September 2026).** Stationary ADS recordings at the same range
  compare iron sights with the ROX sight (same 1.50x magnification) on BROD 3 and, as a
  control with the iron-sight package, M4A1, each with the 20 Rnd and 30 Rnd magazines.
  `scripts/sway-recording-track.py` tracks (sub-pixel) a fixed white range target left of the sight
  in each 1920×1080 video, from 1.5 seconds after the start to 0.5 seconds before the end.
  Vertical target displacement relative to the screen-centred sight is a proxy for
  apparent ADS sway; it does not separate weapon sway from camera sway. Horizontal
  motion is omitted: the sway moves left and right in turn, so over recordings of
  different lengths its spread depends on where each recording stops.

  | Setup | Frames | Vertical SD (px) | Vertical 5th–95th span (px) |
  | --- | ---: | ---: | ---: |
  | BROD 3 iron sights, 20 Rnd | 404 | 0.91 | 3 |
  | BROD 3 ROX, 20 Rnd | 405 | 0.93 | 3 |
  | BROD 3 iron sights, 30 Rnd | 375 | 2.13 | 6 |
  | BROD 3 ROX, 30 Rnd | 487 | 2.16 | 6 |
  | M4A1 iron sights, 20 Rnd | 315 | 0.58 | 2 |
  | M4A1 ROX, 20 Rnd | 514 | 0.91 | 3 |
  | M4A1 iron sights, 30 Rnd | 560 | 1.43 | 4 |
  | M4A1 ROX, 30 Rnd | 442 | 2.10 | 6 |

  On BROD 3, iron sights sway about as much as ROX with either magazine (ratio 0.99 with
  30 Rnd). On M4A1, iron sights reduce the motion; with the 30 Rnd magazine (no magazine
  sway factor) the ratio is 0.68, matching the source ×0.667. The 20 Rnd magazine gives
  0.43 on both weapons (source ×0.444), and M4A1 iron + 20 Rnd against ROX + 30 Rnd gives
  0.28, matching the multiplied factors (0.296). One short recording per setup does not give an
  exact in-game multiplier. The recordings are local
  (`reference-data/Recordings/09252026/Iron Sight Sway/`) and ignored by git; they are
  not shipped. [Capture receipt](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/sight-sway-ads-move-captures-2026-09-25.json).
- **Status.** Game error. On the BROD 3, source trace and in-game capture agree; the NSW4
  rests on the 2.1.2.0 files and its in-game description. The menu shows no sway value.
- **Evidence.** [L62 reverse coverage](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-2026-09-25-L62-reverse-coverage-handling.json),
  [Frosty sway notes](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/ATTACHMENTS.md#reverse-coverage-of-handling-velocity-and-sway-l62-25-september-2026).

### 18. Mk 24 Hollow Point costs 5 points

- **In-game text.** Hollow Point: "Ammunition with slightly improved headshot damage."
  Unlock at Mk 24 Mastery 34.
- **What is unusual (2.1.1.0, 13 October 2026).** The Mk 24 is new in this build. Its Hollow
  Point costs 5 points, the same as its Standard ammunition. On the 52 other weapons that
  offer Hollow Point the cost is 15 (34 weapons) or 20 (18 weapons).
- **Frosty data.** `Attachment_MRGGA_AMO_HollowPoint` point cost `Field_6ee865a5` is 5. The
  Mk 24's other ammunition costs follow the usual pattern: Standard 5, Penetration 5,
  Lightweight 10. Frangible is [entry 41](#41-mk-24-frangible-still-costs-20-points).
- **Headshot multiplier (not counted as a bug).** `MRGGA_WB` uses protection index 12, which
  no other weapon uses. It gives a base headshot multiplier of 1.57, and 1.80 with Hollow
  Point. The other rifle-calibre weapons use index 11: 1.40 base and 1.57 with Hollow Point.
  In the files Standard, Penetration, Lightweight and Frangible all read 1.57 on the Mk 24;
  only Hollow Point reads 1.80. The operator's reading (13 October 2026) is that the higher
  base value is a property of the weapon's 6.5x48mm ammunition, not an error. The files do
  not state a reason.
- **In-game evidence.** Two operator screenshots of the Mk 24 ammunition screen, 13 October
  2026. The Hollow Point tile shows cost 5. With Standard (FMJ, the default) focused the
  panel shows headshot x1.57 and collateral x0.75; with Hollow Point focused it shows
  headshot x1.80 and collateral x0.67.
- **Why it may be an error.** No other weapon prices Hollow Point at the Standard cost.
  This is a hypothesis.
- **Site.** The site uses cost 5 and the multipliers 1.57 and 1.80, as the game shows.

### 21. QD Grip Pod reduces recoil by one extra step (six weapons)

- **Status.** Game error, partly resolved in 2.1.3.0. The patch notes (line L20) say the
  Adjustable Angled, Full Angled and QD Grip Pod no longer give more recoil reduction than
  intended on the Mk 24 and Z84M. That part is in the
  [resolved entries](ATTACHMENT_BUGS_RESOLVED.md#21-mk-24-and-z84m-grips-resolved-part). The QD Grip Pod
  on the six other weapons is still in the game (files, 8 December 2026).

- **Which grips on which weapons.**

  | Grip (cost) | Normal recoil steps | Steps here | Weapons affected |
  |---|---:|---:|---|
  | QD Grip Pod (30) | 2 | 3 | EF88, M16A4, NSW4, BROD 3, RPK-74M, VSSM |

  Before 2.1.3.0 the Adjustable Angled (2 steps instead of 1) and Full Angled (3 instead of 2)
  were also affected on the Mk 24 and Z84M, and the QD Grip Pod on the Mk 24 and Z84M too
  (eight weapons). Every other grip on these weapons, and all grips on every other weapon (the
  B36A4 is the comparison weapon below), give the normal steps. The scripted rule on 2.1.2.0 (19 November
  2026; Frosty research `frosty-2026-11-19-bug-rules-2.1.2.0.json`) returns exactly these 12
  weapon and grip pairs on site weapons: 27 of 36 gun-sway files bind the QD Grip Pod to two
  steps, 24 of 27 bind Adjustable Angled to one, and 38 of 41 bind Full Angled to two. The
  Mk 24 and Z84M were new in 2.1.1.0 and the NSW4 in 2.1.2.0; the BROD 3, RPK-74M and VSSM
  QD Grip Pod bindings predate 2.1.1.0. On 2.1.3.0 the same rule returns six pairs, the QD Grip Pod
  on the six weapons in the table (decoded files of both builds, F-judge, 8 December 2026).
- **Frosty data (2.1.1.0).** `GS_MRGGA` and `GS_PKM` bind Adjustable Angled to
  `GRM_Recoil_BTM_P20` (two steps; other weapons bind `GRM_Recoil_BTM_P10`, one step), and
  Full Angled and QD Grip Pod to `GRM_Recoil_BTM_P30` (three steps; other weapons bind
  `GRM_Recoil_BTM_P20`, two steps).
- **Comparison.** No other weapon has the stronger binding for the two angled grips. The QD
  Grip Pod gives three steps on the EF88, M16A4 and NSW4 too, and on the BROD 3, RPK-74M and VSSM
  ([attachment model](ATTACHMENT_MODEL.md)); on the B36A4 and the other weapons it gives two
  steps, the same as PTT Grip Pod.
- **In-game evidence (before the 2.1.3.0 fix).** Control by grip. Mk 24 and Z84M readings are from operator
  screenshots (14 October 2026); comparison-weapon readings are from the earlier
  [attachment audit](../reference-data/attachment-audit/attachment-screenshot-review.json):

  | Weapon | None | Slim Angled | Adjustable Angled | PTT Grip Pod | Full Angled | QD Grip Pod |
  |---|---:|---:|---:|---:|---:|---:|
  | Mk 24 | 38 | 40 | 43 | 43 | 46 | 46 |
  | Z84M | 35 | 37 | 39 | 39 | 42 | 42 |
  | B36A4 | 42 | 44 | 44 | 47 | 47 | 47 |
  | EF88 | 41 | – | – | 47 | 47 | 50 |
  | M16A4 | 41 | 44 | 44 | 47 | 47 | 49 |

  Until 2.1.3.0, on Mk 24 and Z84M, Adjustable Angled matched the two-step PTT Grip Pod, and
  Full Angled matched the three-step QD Grip Pod.
- **Game error.** The grips' descriptions and costs are the same as on other weapons. Only six
  weapons have the stronger QD Grip Pod.
- **Site.** The site applies the stronger QD Grip Pod step on the six weapons in the table above, as
  the game does. The Mk 24 and Z84M take the normal steps from the 2.1.3.0 site update.

### 22. Interdictor Precision shows 1

- **In-game panel.** The Interdictor's Precision reads 1 (operator, 14 September and
  13 October 2026). The other bolt-action rifles read 100.
- **Frosty data (2.1.1.0).** Each weapon has a Precision table with keyed rows, chosen by
  matching the loadout's values, and one fallback row. M2010 ESR, PSR, SV-98, Mini Scout and
  ELR-40 each have one keyed row of 100 and a fallback row of 100. The L115 has no keyed row
  and a fallback row of 100. The Interdictor has one keyed row and a fallback row of 0.5.
  Every non-bolt weapon's fallback row is 0.
- **Change in this build.** The Interdictor's keyed row read 1 up to 1.4.3.5 and reads 100 in
  2.1.1.0. The panel still shows 1.
- **Likely cause (inference).** Because correcting the keyed row changed nothing, the panel
  is not using it. If bolt-action rifles do not match their keyed row and take the fallback
  row, the others show 100 and the Interdictor shows its 0.5 as 1. The L115, which has only a
  fallback row, fits this. How 0.5 becomes 1 and how the game selects rows are not
  established.
- **Effect.** The operator reports that wrong Precision panel values of this kind do not
  change weapon behaviour.
- **Site.** Shows 100, the 2.1.1.0 keyed row value and the value every other bolt-action rifle shows (operator decision, 22 October 2026). The site table in `data/weapon_attributes.json` is from 1.4.3.0, where the keyed row was 1; that one row holds the 2.1.1.0 value of 100 (23 October 2026). The fallback row stays 0.5.

- **On every new build** (part of Stage 8 of an update): read the
  Interdictor's Precision table in the raw files. An unchanged table needs no in-game reading.
  Only when its keyed or fallback row changed, put the Precision panel reading on
  [IN_GAME_CHECKS.md](IN_GAME_CHECKS.md). When a reading comes back:
  - **Panel shows 100:** set this entry to "Matches game: 100" with the build; no site change.
  - **Tables refreshed from the new build:** the keyed row has been 100 since 2.1.1.0, so remove
    the differing-row note in [SOURCES.md](data-flow/SOURCES.md) ("Weapon Attributes inputs").
  - **Keyed or fallback row changed:** take the new rows with the refresh, confirm the panel in
    game, and record both here.

### 23. Scopes that remove the Optic Accessory slot (M16A4, Mk 24, SGX, M87A1, UMG-40)

- **Status.** Suspected game error, partly resolved in 2.1.3.0. The Interdictor MGO 3.50x pair is
  resolved ([resolved entries](ATTACHMENT_BUGS_RESOLVED.md#23-interdictor-mgo-350x-resolved-part)).
  Six pairs stand: the Mk 24 MGO 3.50x and QMK 3.00x, the M16A4 QMK 3.00x, the M87A1 1p87 and the
  UMG-40 LDS are named only by the new Canted Thermal accessory (switched off in the game, kill
  switch on), and the SGX PA-SL is on no list. The five pairs may resolve when Canted Thermal goes live.

- **Which scopes on which weapons.** With the scope equipped, the weapon shows no Optic
  Accessory slot (operator in game, 13 October and 19 November 2026):

  | Scope | Weapon | Accessory lists naming it | Nearest-magnification scope that keeps the slot |
  |---|---|---|---|
  | MGO 3.50x | Mk 24 | never before 2.1.3.0 (weapon added in 2.1.1.0); now only Canted Thermal (switched off) | SDO 3.50x |
  | QMK 3.00x | M16A4 | none 2.1.1.0 to 2.1.2.5; now only Canted Thermal (switched off) | Baker 3.00x |
  | QMK 3.00x | Mk 24 | never before 2.1.3.0; now only Canted Thermal (switched off) | SDO 3.50x |
  | PA-SL 2.50x | SGX | none (scope added in 2.1.2.0; every other weapon lists it) | - |
  | 1p87 1.50x | M87A1 | none since at least 1.4.3.5; now only Canted Thermal (switched off) | GRIM 1.50x, SU-123 1.50x |
  | LDS 4.50x | UMG-40 | none since at least 1.4.3.5; now only Canted Thermal (switched off) | PVQ-31 4.00x |

- **In-game (operator, 13 October 2026, client 2.1.1.0).** With the MGO 3.50x equipped on the
  Interdictor, the Optic Accessory slot is not shown at all; with the SDO 3.50x it offers
  Canted Iron Sights, the canted reflex, the offset red dot and Anti-Glare, the four
  accessories the files list for it. On the
  M16A4 the QMK 3.00x removes the slot in the same way; with the Baker 3.00x the slot offers
  Canted Iron Sights (Basic Sight, 5 points), the canted reflex and the offset red dot (both
  Sight 1.00x, 10 points), the three accessories the files list for it. On
  the AK4D the 3.50x scope and Canted Iron Sights can be combined. Screenshots:
  `reference-data/attachment-audit/Weapon Attachments/Optic Accessory Slot 2026-10-13/`.
- **Frosty data.** Each weapon's `Equipment_<weapon>` file lists, per optic accessory, the
  sights it may be combined with (`Field_f4142987`). A scope that no accessory lists gets no
  Optic Accessory slot.
  - 1.4.3.5 added the MGO 3.50x (`SCP_M145MGO`) to the Canted Iron Sights list on 48 weapons
    and the QMK 3.00x (`SCP_QMK171A`) on 39, with similar numbers for the canted reflex.
    Nothing was removed.
  - 2.1.1.0 changed only two existing weapons, and both lost a scope. Interdictor: the MGO
    3.50x was removed from Canted Iron Sights (the SSDS 6.00x, `SCP_SBPMII`, was added) and
    from the canted reflex, where the R-VPS 10.00x (`SCP_NFATACR`) was removed too. The MGO
    was never on the offset red dot or anti-glare lists, so no accessory lists it now. M16A4:
    the QMK 3.00x was removed from Canted Iron Sights, the canted reflex and the offset red
    dot, its only three lists.
- **Accessory lists (2.1.1.0).** The scopes share the tile labels Scope 3.50x (MGO, SDO) and
  Scope 3.00x (QMK, Baker) and one description, "Moderately magnified optic with a clear sight
  picture."

  Interdictor:

  | Accessory (in-game tile, cost) | Sights listed, 1.4.3.5 → 2.1.1.0 | Change in 2.1.1.0 | 3x-class scopes listed now |
  |---|---|---|---|
  | Canted Iron Sights (Basic Sight, 5) | 29 → 29 | MGO 3.50x removed, SSDS 6.00x added | SDO 3.50x, QMK 3.00x, Baker 3.00x |
  | Canted reflex (Sight 1.00x, 10) | 22 → 20 | MGO 3.50x and R-VPS 10.00x removed | SDO 3.50x, QMK 3.00x, Baker 3.00x |
  | Offset red dot (Sight 1.00x, 10) | 6 → 6 | none | SDO 3.50x, QMK 3.00x, Baker 3.00x |
  | Anti-glare coating (Anti-Glare, 10) | 34 → 34 | none | SDO 3.50x, Baker 3.00x |
  | Magnifier | 8 → 8 | none | none (1.00x to 2.00x sights only) |
  | Variable zoom 2x, 3x, 4x | 5 → 5 each | none | none (6.00x to 10.00x scopes only) |

  M16A4 (no anti-glare or variable-zoom entries):

  | Accessory (in-game tile, cost) | Sights listed, 1.4.3.5 → 2.1.1.0 | Change in 2.1.1.0 | 3x-class scopes listed now |
  |---|---|---|---|
  | Canted Iron Sights (Basic Sight, 5) | 19 → 18 | QMK 3.00x removed | MGO 3.50x, SDO 3.50x, Baker 3.00x |
  | Canted reflex (Sight 1.00x, 10) | 19 → 18 | QMK 3.00x removed | MGO 3.50x, SDO 3.50x, Baker 3.00x |
  | Offset red dot (Sight 1.00x, 10) | 6 → 5 | QMK 3.00x removed | SDO 3.50x, Baker 3.00x |
  | Magnifier | 8 → 8 | none | none |

  Accessory descriptions: Canted Iron Sights, "Back-up iron sights mounted at a 45-degree
  angle."; canted reflex, "Secondary optic mounted at a 45-degree angle."; offset red dot,
  "Secondary sight mounted on a magnified scope for a clear, close-range aiming alternative.";
  anti-glare coating, "Reduces visible cone of scope glint with an anti-reflective coating.";
  magnifier, "Additional high-magnification zoom level with low-magnification sights." None
  states which scopes it can be combined with.
- **More pairs (19 November 2026, client 2.1.2.0).** The scripted rule (Frosty research
  `scripts/frosty-bug-rules.py`: a scope most weapons list under an optic accessory is listed
  under none on this weapon) finds five more pairs, and the operator confirmed in game that each
  removes the slot (no capture taken):

  | Weapon | Scope | History | Nearest-magnification scope that keeps the slot |
  |---|---|---|---|
  | Mk 24 | MGO 3.50x | never listed (weapon added in 2.1.1.0) | SDO 3.50x |
  | Mk 24 | QMK 3.00x | never listed (weapon added in 2.1.1.0) | SDO 3.50x |
  | SGX | PA-SL 2.50x | scope added in 2.1.2.0; every other weapon lists it | - |
  | M87A1 | 1p87 1.50x | unlisted since at least 1.4.3.5 | GRIM 1.50x, SU-123 1.50x |
  | UMG-40 | LDS 4.50x | unlisted since at least 1.4.3.5 | PVQ-31 4.00x |

  The rule also flags six M16A4 pairs (A-P2 1.75x, CQ RDS 1.25x, Mini Flex 1.00x, R-MR 1.00x,
  RO-S 1.25x, ROX 1.50x). They are not counted: the M16A4 leaves out the whole compact red-dot
  family and every LPVO while listing the larger 1.00x to 1.75x sights, unchanged since
  1.4.3.5, which reads as a choice for this weapon rather than an omission.
  The operator reads it as intended: the M16A4's optic accessories are canted irons and reflex
  sights, so a second reflex on top of a small red dot would add nothing.
- **2.1.3.0 (8 December 2026).** Optic-accessory lists (`Equipment_*`, `Field_f4142987`) in
  both builds, decoded. Interdictor MGO 3.50x: empty on 2.1.2.5, now listed under the Anti-Glare coating
  (`Attachment_DesertTechHTI_SCA_AGCoating`, 10 points, live). The Mk 24 MGO and QMK, M16A4 QMK, M87A1 1p87 and
  UMG-40 LDS were empty and are now listed only under Canted Thermal
  (`Attachment_*_SCA_CantedFML19`, 25 points, new in 2.1.3.0). That accessory's branch kill switch
  (`KST_CH2_S1_Weapons`) is on, so it is not live at release: the five pairs stand until it goes
  live, and the script's "gone" for them counts a dormant listing. The SGX gained Canted Thermal but
  PA-SL is on no list. The M16A4's six optics and the SGX PA-SL were hits on 2.1.2.5 too, so they are not
  new. Not in the patch notes.
- **Why it looks like an error.** The change is not in the patch notes, undoes on two weapons
  what the previous patch added on most, and leaves a 10-point scope that silently removes a
  whole slot. The scopes' descriptions are the same as those of the scopes that keep the slot.
- **Site.** The site lists each optic by name, and the Optic Accessory prerequisites name
  the individual optics the files list
  ([individual optics](../reference-data/provenance/frosty-individual-optics-2026-10-21.json)).
  The site lists for all six weapons were compared with the 2.1.2.0 files and are identical.
  The six remaining scope and weapon pairs in the table therefore remove the slot, as in game. The
  Interdictor MGO 3.50x keeps the Anti-Glare slot from the 2.1.3.0 site update.

### 25. Mk 1 Mod 0 deployed bipod does not bind the hip-dispersion array

- **Status.** Suspected game error. The original entry (Mk 24, EF88, VSSM, Z84M bipod; the same four plus
  BROD 3 and NSW4 grip pods) was resolved in 2.1.3.0; see the
  [resolved entries](ATTACHMENT_BUGS_RESOLVED.md#25-deployed-bipod-and-grip-pods-do-not-stop-per-shot-spread-growth-resolved-part), which keep the
  recordings, the weapon table and the bipod-selector analysis.
- **Mk 1 Mod 0 (new on the site in 2.1.3.0; same on 2.1.2.5).** Under the deployed-bipod selector
  `U_WPM_BTM_Bipod01_W10`, `Attachment_MRGGS_BTM_LT706QDHarrisBipod` binds `GRM_BipodDeployed_BTM_P50`
  only. The five other DMRs (LMR27, M39 EMR, GRT-CPS, SVK-8.6, SVDM) also bind
  `GDM_Array_HipDispersion_BTM_P20` under it, and the VSSM, EF88, Mk 24 and Z84M now bind it too.
  The DMRs bind no ADS per-shot-increase package, so only the hip-dispersion array is missing here.
- **Evidence.** Source files only (`GS_MRGGS`, decoded from both builds; F-judge, 8 December 2026). No
  recording or in-game check. The Mk 1 Mod 0 grip pod bindings were not compared with the other DMRs.
- **Site.** Pending the 2.1.3.0 site update: the Mk 1 Mod 0 bipod is to be marked † for Hipfire Spread
  only, and its deployed block takes no hip step, as the game files bind none.
- **What would close it.** A patch that adds `GDM_Array_HipDispersion_BTM_P20` under the Mk 1 Mod 0 bipod
  selector.

### 26. EF88, BROD 3, Mk 24, NSW4 and SGX keep per-shot spread growth in semi-auto

- **Status.** Game error.

- **In-game (operator observation, 17 October 2026, client 2.1.1.0).** In manually
  selected semi-auto the spread indicator still widens on each shot on the EF88, BROD 3
  and Mk 24, where the M277 and M433 show no growth. Recordings:
  `reference-data/Recordings/10172026/Spread Indicators/*_Rapid_Single_Fire.mp4` (semi
  rapid clicks at about 360 RPM). The frame measurement is coarse for these clips: the
  Mk 24 and EF88 indicators pulse 2 to 4 px per shot over an idle of 10 to 13 px, and the
  M277 and M433 clips yielded too few paired readings to quantify. At the 360 RPM semi cap
  the ADS firing recovery (2.7°/s offset) removes a 0.41° per-shot increase between shots,
  so no accumulation is expected even where the increase is active; the visible effect is
  a pulse per shot, not a climb.
- **Frosty data.** `GBM_NoIncrease_Semi_P00` multiplies `IncreasePerShot` by 0 in all
  states under the `CMU_SemiAuto` selector (Frosty research `WEAPONS.md`, "No per-shot
  increase: semi-auto and deployed"). In the 2.1.1.0 raw capture
  ([survey](../reference-data/provenance/spread-binding-survey-2026-10-17.md)) it is
  bound in 42 of the 69 gun-sway files. Of the 38 weapons that offer auto (or burst) and
  single, 35 bind it; the three that do not are `GS_EF88`, `GS_BREN3` (BROD 3) and
  `GS_MRGGA` (Mk 24). `GS_Devgru` (NSW4, released in 2.1.2.0 and not a site weapon at the
  survey) does not bind it either, which makes 35 of 39. A raw read of the 2.1.2.0 capture
  (19 November) confirms it: the import GUID of `GBM_NoIncrease_Semi_P00` (`f3c1e2de`) is absent from
  `GS_Devgru`, `GS_MRGGA`, `GS_EF88` and `GS_BREN3` and present in `GS_M4A1` and `GS_HK433`. The other seven bindings are the VSSM and the six auto-only belt
  LMGs. The 1.4.2.5 export shows the same gap for the
  EF88 and BROD 3. The selector itself (`CMU_SemiAuto`) is referenced by key, not as an
  import, in every file, so the difference is only the missing effect binding. The M433 in
  manually selected semi was captured on 25 September with no widening across 10 hip
  shots, consistent with the binding being active after a mode switch.
- **ADS recordings (19 November 2026, client 2.1.2.0).** M433 and Mk 24 at the 360 to 400 RPM
  semi cap, standing ADS through a 4.50x optic, with automatic fire as the control
  (`reference-data/Recordings/11192026/Semi Auto Spread/`; [receipt](../reference-data/provenance/semi-auto-match-trigger-2026-11-19.md)). The spread indicator rests at 8 to 9 px
  (the 0.05° minimum). Automatic fire widens it to 225 px (M433) and 213 px (Mk 24). In semi
  the bare Mk 24 jumps to 63 to 67 px on every shot (about 0.36°, against the site's 0.409° less
  the indicator's two to three frame ramp) and recovers before the next shot; the bare M433, the
  M433 with Match Trigger and the Mk 24 with Match Trigger never exceed 9 px. So the semi binding
  zeroes the ADS increase too, as its data says (×0 in all states), and Match Trigger's
  `GBM_NoIncrease_ERG_P00` restores the missing benefit on the Mk 24.
- **NSW4 recordings (19 November 2026, same setup and folder).** Automatic fire widens the
  indicator to 176 px; bare semi jumps to 55 to 57 px on every shot (about 48 px above rest,
  the same as the M433's first automatic shot, both 0.36°) and returns to 8 to 9 px before the
  next shot; semi with Match Trigger never exceeds 9 px. The NSW4 has the same missing binding
  in game, and Match Trigger removes its semi bloom.
- **SGX (19 November 2026, 2.1.2.0).** A different cause with the same result. `GS_MPX` binds
  `GBM_NoIncrease_Semi_P00` like the other 35, but the binding is keyed on an identifier defined
  inside `CMU_SemiAuto`, and `MPX_WB` stopped importing `CMU_SemiAuto` in 2.1.1.0 (Frosty lead
  L4054; the auto-only L110 lost it too, with no effect). The files cannot show whether the
  condition is still reached; the operator checked in the firing range and the SGX blooms per
  shot in semi (no capture taken). Found by the one-by-one check of the binding-key scan.
- **Interpretation.** Four rifles out of 39 with a selectable semi mode lack the one
  binding that removes semi-auto bloom, and the SGX has it but no longer imports the
  condition it is keyed on. The pattern is a missing binding rather than a tuning choice.
- **Site.** `data/weapons.json` stores `hipNoBloomOnSwitch` false for these five and true
  for the rest, so the site matches the game (the NSW4 included; the SGX set to false on 19 November 2026). Since 19 November 2026 the flag
  zeroes the increase in hip and ADS (before that, hip only, which added the full ADS increase
  in semi on the 35 bound weapons). The field name keeps its original `hip` prefix.
- **Follow-up verification.** None needed in game: the operator has verified the EF88 and
  BROD 3 in the firing range as well (no capture taken). Recheck when a patch adds the
  binding to the four gun-sway files, or restores the `CMU_SemiAuto` import in `MPX_WB`
  (SGX).

### 27. ELR-40 CQB Suppressor is bound to the Lightened Suppressor selector (candidate on the Mk 1 Mod 0)

- **In-game text.** The ELR-40 suppressor is named CQB Suppressor and carries the CQB
  description: hides in-world spotting and reduces the minimap spotting range, with no
  recoil or hipfire clause (`data/attachment-tooltips.json`, string `6804DEEC`).
- **Source (2.1.1.0).** `MZL_CDX-40CDX64Suppressor` under `BoltAction/CDX40` (cost 30)
  binds selector `U_WPM_MZL_ImprvdSuppressor02_W30`, the Lightened Suppressor selector
  (`light_supp` on the site; the SV-98 is the precedent). The sniper CQB Suppressor uses
  `ImprvdSuppressor01`. With it come the bolt-action recoil package (duration 0.066667 s,
  recovery x1.728, recovery time exponent -0.5) and raw values with no hipfire penalty step.
- **Game error.** The ELR-40 CQB Suppressor incorrectly receives the Lightened Suppressor
  recoil benefits. The absent
  hipfire penalty agrees with the CQB text, unlike entry 12, where the L115 text promises
  a penalty the game does not apply.
- **Site.** The 2.1.1.0 worker kept the Lightened Suppressor record with the ELR-40 raw
  values as a per-weapon override, and that override shows the in-game name on this
  weapon, so the recoil package is applied. Since 23 October 2026 the choice is listed in
  `GAME_BUGS` (ref 27): the menu marks it with the bug mark and the Recoil Recovery and
  Recoil Duration chips carry the footnote. The attachment lock matches catalog names, so
  a locked CQB Suppressor does not carry to it and a locked Lightened Suppressor does.
- **In-game panel (operator screenshots, 23 October 2026, extended barrel, 7 Rnd, Standard,
  iron sights).** None: Hipfire 34, Precision 100, Control 15, Mobility 34, recoil 1.7 deg,
  variation 6.0 deg, spotting 54 m / 150 m. CQB Suppressor (30 points): Hipfire 34 and
  Control 15 unchanged, spotting 0 m / 21 m. Long Suppressor (25 points, unlock at
  Mastery 34): Hipfire 29, spotting 0 m / 21 m. Multi-Port Brake (10 points, the game
  default): Control 24, recoil 1.1 deg. Flash Hider (10 points): spotting 0 m / 150 m. The
  site reproduces every panel value, including the secondary stats, for all five choices.
- **In-game recordings (operator, 23 October 2026).** Five single shots each with the CQB
  Suppressor and the Flash Hider, camera-tracked
  ([elr40-cqb-suppressor-recoil-2026-10-23.md](../reference-data/provenance/elr40-cqb-suppressor-recoil-2026-10-23.md)).
  The net climb is the same, but the CQB kick peaks about 90 ms later than the Flash
  Hider kick (172 ms against 75 ms after the flash), the direction a 67 ms delivery
  instead of 25 ms would give. Consistent with the package being active; not conclusive
  with five shots and the bolt-action camera oscillation.
- **Status.** Logged as a game error on 23 October 2026 (operator decision): the source
  binding, the panel and the recordings together. The Long Suppressor clip (the same
  package in the data; unlock at Mastery 34) remains the confirming test for the recoil
  package when it is available.
- **Candidate, unverified: Mk 1 Mod 0 (new on the site in 2.1.3.0, both builds).** The
  weapon's "Lightened Suppressor" (`Attachment_MRGGS_MZL_AACSDN6Suppressor`) selects
  `U_WPM_MZL_Suppressor02_W25`, where 53 of the 54 weapons with a Lightened Suppressor of that
  name select `U_WPM_MZL_ImprvdSuppressor02_W30`. It is a different mismatch from the ELR-40 one
  (the package name differs, not the suppressor class). On 2.1.3.0 that selector is the one the
  weapon's Long Suppressor (Enticer LTi, cost 25) binds, so the stored effect is the Long
  Suppressor's: the only difference from the site's Lightened Suppressor is weapon sway x1.5
  (post-integration validation, 8 Dec 2026). The site applies the stored sway on this weapon
  (`light_supp` per-weapon override) and does not mark it; nothing was seen in game.
- **Evidence.** 2.1.1.0 stage 9 worker C report, judgement call 4
  (`BF6 Datamining\reports\weapon-analyzer-research\2026-10-13-update-2110-post\stage9\C\REPORT.md`).

### 28. Burst Training reverses the fire-mode cycle on six weapons

- **In-game (operator confirmation on all six weapons, 24 October 2026).** The normal cycle is
  Auto → Burst → Single. With Burst Training equipped, it is
  Single → Burst → Auto. The operator corrected the initial weapon example from
  SL9 to KORD 6P67. No recording was supplied for this report.
- **Affected weapons.** KORD 6P67, SG 553R, PW5A3, UMG-40, KV9 and CZ3A1.
  The operator confirmed the cycle change in game on all six weapons.
- **Source.** All six weapon records store primary Auto (2), then alternates
  Burst (3) and Single (0). Each Burst Training branch selects `WPM_ERG_BurstFireEnabled_W10`,
  which stores primary Burst (3), then alternates Auto (2) and Single (0).
  Cycling through that replacement list gives Burst → Auto → Single → Burst,
  or Single → Burst → Auto when started at Single, matching the report.
- **Verification (24 October 2026).** The modifier in the 2.1.1.0 raw capture
  still reads 3 at byte 152 and 2, 0 at bytes 276, 280. Its SHA-256 is
  `e3ea4a6563043821ac8090c1ce6b7c5bdd4ac6fcc3b3532432f88cb1170da4cf`,
  identical to the 1.4.3.5 source extraction. The 19 October recheck records
  unchanged base mode lists on 2.1.1.0.
- **Suspected game error.** Enabling burst changes the cycle direction. The
  stored order explains the observation, but the intended order is not confirmed
  and the executable's mode-switch function has not been traced. This entry does
  not claim a description error. GRT-BC and SL9 are excluded: their Burst Mode
  attachment uses `WPM_ERG_BurstFireReplace_W10`, with only Burst and Single.
- **Site.** Not modelled: the order of the in-game mode-switch cycle.
- **Evidence.** [Fire-mode source findings](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/WEAPONS.md#fire-mode-selector-source-data-1435-l600-l604);
  [2.1.1.0 mode-list recheck](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/working/WEAPON_REGISTRY_RECHECK_2026-10-19.md#fire-modes-l604).
  Local source extraction:
  `BF6 Datamining/reports/weapon-analyzer-research/2026-09-30T2323-0400-fire-modes/fire-modes.json`
  (weapon IDs `kord6p67`, `sg553r`, `pw5a3`, `umg40`, `kv9`, `cz3a1`;
  each uses its `<weapon ID>-mode-branch-0` record).
- **Recheck** after a game update changes any affected weapon's mode list or Burst Training
  modifier, or when the intended cycle order is confirmed.

### 29. Match Trigger has no effect on the M433

- **Status.** Game error.
- **In-game (operator recordings, 19 November 2026, client 2.1.2.0).** Standing ADS through a
  4.50x optic, semi-auto, about 0.9 s between shots
  (`reference-data/Recordings/11192026/Semi Auto Spread/`; [receipt](../reference-data/provenance/semi-auto-match-trigger-2026-11-19.md)). View kick and the time to recover 80%
  of it, measured by frame-to-frame phase correlation of the unmagnified ceiling band:

  | Weapon | Shots (bare / Match Trigger) | Kick, bare | Kick, Match Trigger | Ratio | 80% recovery, bare | Match Trigger |
  |---|---|---|---|---|---|---|
  | M433 (four clips) | 59 / 60 | 65.0 px | 63.9 px | 0.98 | 236 ms | 236 ms |
  | NSW4 | 29 / 28 | 66.0 px | 51.9 px | 0.79 | 248 ms | 188 ms |
  | B36A4 | 29 / 30 | 54.4 px | 44.7 px | 0.82 | 236 ms | 189 ms |

  The site's kick ratios for the NSW4 and B36A4 are 0.825 and 0.831. The four M433 clip means range
  from 60 to 68 px, cause unknown; the recovery times range from 230 to 242 ms.
- **Source (2.1.2.0 raw capture).** All 27 gun-sway files of weapons with a standard Match Trigger
  bind `GRM_MatchTrigger_ERG_P15` and `GBM_NoIncrease_ERG_P00` to identifier `15cff9ff`. In 26
  weapon files the Match Trigger selector `3eaeac2e` leads through a local effect and condition
  group to the record that holds that identifier. `HK433_WB` has none of these objects: it imports
  `WPM_ERG_MatchTrigger_W15`, whose selector has an empty effect list, and it is the only weapon
  file that imports that package. The identifier occurs nowhere else in the 42,073 captured files.
  `HK433_WB` held the local chain in 1.4.2.5 and 1.4.3.0 and the package import from a 1.4.3.5
  capture onward.
- **Interpretation.** One weapon was moved to a shared package that was left empty. The spread
  half cannot be seen on the M433, because semi-auto already removes its bloom (entry 26).
- **Site.** `match_trigger.weaponOverrides.m433` sets `semiAuto` to null, so the attachment changes
  nothing on the M433. `GAME_BUGS` (ref 29) marks the choice.
- **Recheck** when a game update changes `HK433_WB` or `WPM_ERG_MatchTrigger_W15`.

### 30. PP-19 G43 Magnifier zooms to 3.00x on every sight

- **Status.** Game error.
- **In-game (operator recordings, 19 November 2026, client 2.1.2.0).** With the magnifier flipped
  up on the CCO 2.00x, the view zooms about 2.0 times further on the PW5A3 (the same view as a
  PVQ-31 4.00x) but only about 1.5 times further on the PP-19. Two measures agree: matching the
  background between the magnifier-down and magnifier-up views, and the climb of the view over
  one magazine (256 against 132 px on the PW5A3, 178 against 123 px on the PP-19). Receipt:
  [magnifier-view-kick-2026-11-19.json](../reference-data/provenance/magnifier-view-kick-2026-11-19.json);
  clips in `reference-data/Recordings/11192026/Magnifier/`.
- **Frosty data.** Five packages `WPM_SCA_Magnifier_1x00` to `_2x00` set the magnifier zoom to twice
  the base sight (2.0x, 2.5x, 3.0x, 3.5x, 4.0x; priority 9001). Each is selected by two keys
  together: `U_WPM_SCA_EOTechG43` and the sight's `U_WPM_SCP_<n>_MagnifierCompatible`. The default
  package `WPM_G43Magnifier` needs only the G43 key and sets `Zoom_03x00_PiP` (priority 123). On 61
  weapons the low-magnification sights carry their compatibility key in `<Weapon>_Ability`. In
  `PP19_Ability` none of the eight does (the 1.00x to 2.00x sights: OPK7, MeproM22, PG350, XPS3, MRO,
  VZOR3, Romeo4T, CompM5b), so only the default applies: 3.00x on every sight, which is 3.0 times
  further on a 1.00x sight and 1.5 times on a 2.00x one. The same missing keys leave the PP-19
  without `WME_HighZoom_Magnifier_P00` and the five `GCR_Magnifier_*` camera-recoil bindings in
  `GS_PP19`. The PP-19 is the only weapon that offers the magnifier without the keys, and its files
  are the same in 1.4.2.5, 1.4.3.0, 1.4.3.5, 2.1.1.0 and 2.1.2.0.
- **Limits.** The rule that the higher-priority package wins is inferred from the priority values
  and the selectors, and agrees with the recording; the engine code was not read. One take per
  condition. The view-kick part could not be measured (take-to-take noise as large as the
  difference).
- **Site.** The site folds the magnifier into the Secondary Optic accessory and shows no zoom for
  it on any weapon, so nothing on the site is wrong; the PP-19 difference is not shown.

### 34. Mk 1 Mod 0 zeroing is fixed at 75 m

- **Status.** Suspected game error. The Mk 1 Mod 0 is a DMR, but its zeroing cannot be adjusted;
  every other DMR and every bolt-action rifle offers 100 to 500 m. Whether a fixed 75 m zero is
  intended is not known.
- **Source (2.1.3.0).** `MRGGS_WB` stores the carbines' zeroing block: one distance in
  `Field_410f6aa8` [75], minimum and maximum -1, RangeFindingInAdsOnly false, delay 0.01. The six other
  DMRs and the seven bolt-action rifles store the 100 to 500 bracket. The Mk 24, which the Mk 1 Mod 0
  is built on, stores a single 100. Zeroing lists of all weapons: Frosty Research
  `docs/frosty/WEAPONS.md` (L4072 and the Mk 1 Mod 0 section).
- **Suspected cause.** The missing bracket is probably a leftover of the Mk 24 conversion: all
  five zeroing fields keep the single-distance shape, and the same file keeps two other
  assault-rifle leftovers (the spread-recovery block and a 61-round ammo cap). The 75 itself is
  unexplained. It is not the Mk 24's 100, and on the other 68 weapons the list follows the class
  without exception (75 on the 10 carbines), so either a carbine-length zero was chosen for this
  gun or the block was filled from a carbine's values.
- **Evidence.** Reported in game by a member of the operator's clan, 8 December 2026: zeroing stays
  at 75 m. No recording.
- **Site.** The Soldier Target view uses a 75 m zero for the Mk 1 Mod 0 (`fixedZero` in
  `data/weapons.json`); its zeroing button shows 75 m and does not cycle. The value is written from
  the weapon file, so the update check removes the lock when the game stores the bracket.
- **What would close it.** A patch that gives the Mk 1 Mod 0 the DMR 100 to 500 m zeroing bracket.

### 39. Weapon package choice is forgotten when another weapon is equipped

- **Status.** Suspected game error, since update 2.1.3.0.
- **In-game.** Choose a package for weapon A and equip it, then equip weapon B in the same slot.
  Weapon A's tile goes back to an earlier package, and equipping A again gives that package. Seen on
  the UMG-40 and PW7A2 on 18 December 2026 (2.1.3.1), in the loadout menu.
- **Which package it goes back to.** The one whose attachments were last edited in Customize. Editing
  an attachment on the wanted package makes it the one the weapon keeps. Attachment choices on every
  package are kept.
- **Does not fix it.** Deploying or entering the firing range, the package's Favorite button,
  restarting the game, repairing the install.
- **Suspected cause.** 2.1.3.0 rewired the Equip handlers of the weapon and package screens: they
  were given the equipped loadout item and are now given only a loadout id, and the package screen
  no longer receives the equipped package id. The handlers' compiled logic cannot be read, so the
  lost save step itself is not seen. Detail: [Frosty
  note](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/UI_TEXT.md#weapon-package-choice-not-saved-on-equip-18-december-2026).
- **Site.** Not modelled.

### 40. L115 bipod and L115 and Interdictor grip pods use the automatic-weapon recoil reduction

- **Status.** Suspected game error.
- **What happens.** Recoil kept with the attachment deployed (Mounted stance):

  | Attachment | Affected rifles | Other bolt-action rifles |
  |---|---|---|
  | Bipod | L115: about 54% | M2010 ESR, SV-98, PSR, Mini Scout, Interdictor, ELR-40: about 16% |
  | Classic Grip Pod, QD Grip Pod | L115, Interdictor: about 61% | M2010 ESR, SV-98, PSR, Mini Scout: about 16%; ELR-40: about 10% |

- **Cause.** The affected attachments bind only the packages of automatic weapons and DMRs:
  `GRM_BipodDeployed_BTM_P50` (10 recoil steps) and `GRM_GrippodDeployed_BTM_P30` (8). The others bind
  `GRM_BipodDeployed_Bolt_BTM_P50` (30 steps); the ELR-40 grip pods bind it as well as the 8-step
  package. Detail: [Frosty
  note](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/WEAPONS.md#mounted-and-deployed-recoil-2110-23-october-2026).
- **Evidence.** Source files only (2.1.3.0). That the smaller reduction is a mistake is an inference from
  the other rifles.
- **Site.** The Mounted stance uses the steps the files give; the affected attachments are marked †.
- **What would close it.** A patch that binds the bolt-action package on these attachments.

### 41. Mk 24 Frangible still costs 20 points

- **Status.** Suspected game error.
- **What happens.** Frangible costs 20 points on the Mk 24 and 15 on every other weapon that offers it.
- **Cause.** Every weapon's Frangible cost 20 until update 2.1.2.0 lowered it to 15. That update's notes also
  say "MK24: Corrected the attachment point cost for the Frangible ammunition attachment", but the stored
  cost of `Attachment_MRGGA_AMO_Frangible` has been 20 in every build from 2.1.1.0 to 2.1.3.0. The note may
  mean Hollow Point, whose cost is the odd one on this weapon ([entry 18](#18-mk-24-hollow-point-costs-5-points)).
- **Site.** The site uses cost 20, from the game files. The menu showed 20 on 9 November 2026, before that
  update; it has not been checked since.

## Description errors

### 10. KTS100 MK8 50 Rnd magazine

Found by the 14 September magazine recheck with every value relative to the
weapon's default magazine. The attachment audit screenshots (July 2026) confirm it in
game: against the default 60 Rnd Drum Mag, the 50 Rnd shows ADS 367 ms, sprint recovery
200 ms and ADS movement x0.54 unchanged, and reload 3.25 to 2.876 s. Sway is not shown on
the panel and comes from source data.

| Weapon | Magazine | In-game text | Relative to default | Incorrect part |
|---|---|---|---|---|
| KTS100 MK8 | 50 Rnd (default 60 Rnd) | "Wide magazine for improved handling at the cost of capacity." | Reload +1, sway ×0.667; ADS, draw and ADS movement unchanged | "improved handling" (only reload and sway improve) |

### 33. 15 Rnd Compact magazine on the Mk 24, TR-7 and M277 has the Extended magazine text

- **In-game text (2.1.3.0).** "Extended magazine with increased capacity at the cost of movement
  speed while aiming down sights (ADS)." (string `B785F9D9`). Until 2.1.2.5 the same tile read
  "Compact magazine for improved handling at the cost of capacity." (`A845352B`).
- **Incorrect part.** "increased capacity" and "at the cost of movement speed while aiming down
  sights". The magazine is the Compact one (`AD_Shared_MAG_015Cpt1_762N`, 7.62 mm 15 Rnd). Against
  the weapon's default magazine its stored effects are capacity -5, ADS time -1, sway x0.667 and reload
  x1.13 (the same values as on 2.1.2.5), with no ADS-movement penalty.
- **Found by three routes.** The strings diff (the description id of `AD_Shared_MAG_015Cpt1_762N` changed
  from `A845352B` to `B785F9D9`), the description-versus-effect scan (flagged on the three weapons), and the
  tooltip check of the stat table. The change is not in the patch notes.
- **Site.** The site applies the stored effects. The game's new text is shown on the three weapons'
  15 Rnd choice with a `descriptionMismatch` note (pending site update).
- **Recheck** after a game update that changes this record or the three weapons' 15 Rnd magazine.

## Visual errors

Found on 16 September 2026 in the 1.4.3.0 data. Full values, method and asset
hashes are in the
[optic render FOV report](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-optic-render-fov-2026-09-16.json)
and the [Frosty attachment notes](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/ATTACHMENTS.md#optic-render-fov-and-zoom).
Render FOV is visual only. It does not change projectile mechanics or the stats on
this site.

### 11. RPK-74M and L115 optics use the default render FOV

- **In-game.** On the RPK-74M, the R-MR 1.00x, ROX 1.50x and Mini Flex 1.00x look
  smaller and further away than on the RPKM and M433. The left arm looks thin and
  stretched, which is the result of a wider render FOV. The Osa-7 1.00x looks the same
  on all three weapons (operator screenshots, 16 September).
- **Frosty.** `RPK74M_WB` links the base parts of six optics. Other long guns link the
  weapon versions:

  | Optic | RPK-74M and L115 part | Render FOV | Other long guns | Render FOV |
  |---|---|---|---|---|
  | R-MR 1.00x | `WPM_SCP_RMR` | 55 | `WPM_SCP_RMR_Riser` or `_LowRiser` | 40 |
  | ROX 1.50x | `WPM_SCP_RomeoX` | 55 | `_Riser` or `_LowRiser` | 40 |
  | Mini Flex 1.00x | `WPM_SCP_EotechEFLX` | 55 | `_Riser` or `_LowRiser` | 40 |
  | A-P2 1.75x | `WPM_SCP_AcroP2` | 55 | `_Riser` or `_LowRiser` | 40 |
  | RO-S 1.25x | `WPM_SCP_TrijiconSRO` | 55 | `_Riser` or `_LowRiser` | 40 |
  | CQ RDS 1.25x | `WPM_SCP_ShieldCQS` | 55 | `_Riser` or `_LowRiser` | 44 |

  The render FOV is `Field_7768ebf2`; 55 is the default value. The base and riser parts
  use the same model, aim controller and zoom level, so the render FOV is the only
  relevant difference. The RPK-74M UI records already link the riser or mounted
  descriptors (for example `AD_RMR_Mounted`).
- **Other weapons.** L115A3_WB links the same six base parts. This is a source finding
  only; it is not checked in game. The four semi-automatic pistols (P18, ES 5.7,
  GGH-22, M45A1) also use the base parts. The M44, vz. 61 and M357 Trait use the
  low-riser parts (40). The operator reads 55 on the four pistols as intended: pistols are
  held further from the eye, so the optic should look smaller. They are not counted here. The other 57 optics have the same render FOV on every weapon.
- **Not affected.** RO-M 1.75x (Trijicon MRO): the RPK-74M uses `WPM_SCP_MRO` and
  other weapons use `WPM_SCP_MRO_Tall`, but both have 34. The other RPK-74M optics use
  the same part as the RPKM.
- **Probable fix.** Link the `_Riser` versions of the six optics in `RPK74M_WB` and
  `L115A3_WB`, as `RPKM_WB` does.
- **Site.** Not modelled.

### SL9 iron sights use the default render FOV (no visible effect found)

- **Frosty.** The SL9 (`APDW_WB`) inline iron-sight part keeps render FOV 55. The iron
  sights on all other non-pistol weapons have their own value, from 18 (KTS100 MK8) to
  50 (PW7A2, USG-90). The P18, ES 5.7, GGH-22 and M357 Trait iron sights also keep 55.
  The M45A1 (45), M44 (48) and vz. 61 (50) have their own values.
- **In-game.** Checked on 16 September with SL9, KTS100 MK8 and PW7A2 iron-sight
  screenshots from the same position. The range and targets are identical in all
  three, so the 1.50× zoom is the same. Only the weapon size changes: the KTS100 MK8
  (18) is drawn much larger and closer. The SL9 looks normal, with no small or
  stretched look as on the RPK-74M optics.
- **Status.** Not listed as an active bug, because no visible effect was found. The
  value may still be unset by mistake, as on the RPK-74M optics; a small difference
  from the intended value would be hard to see.
- **Recheck** if a game update changes the SL9 iron sights or its render FOV.

**Related, not confirmed.** M2010 ESR has two inline model parts with their own render
FOV next to the shared optic parts: SDO 3.50x (`U_ATT_TrijiconSDO` 55, shared
`WPM_SCP_TrijiconSDO` 34) and LERT 8.00x (inline 59, shared `WPM_SCP_Mark4M5A2` 20). The
shared parts have the correct aim. It is not known which value the game uses. Compare the
scope size with another sniper rifle in game before you add an entry.

**Iron-sight zoom.** All iron sights zoom 1.50× (`Aim_1x50`), more than 1.00× optics.
The operator confirmed this in game. It is consistent on all weapons, so it is not
listed as an error. The site labels it "Iron Sights" and gives it a 1.50× magnification, which
sets the Soldier Target zoom. The M4A1, PW7A2, M16A4 and UMG-40 have two iron sights, listed under
their in-game names (Flip-Up Irons, Carry Handle Irons, Aperture Sight, CQB Sights) with the same
zoom and sway reduction.

### 35. Thumb drawn inside the scope picture with some soldier skins

- **In-game.** Aiming through a sight or scope, the soldier's left thumb or hand is drawn inside
  the sight's picture, enlarged. At worst it covers the lower half of the picture up to the aim
  point. Checked in the firing range on 9 December 2026 (2.1.3.0).
- **When it happens.** Three things together:
  - **Skin.** It shows on Seized Horizon, Trusted Reserve, Night Owl, Primed Execution and
    Shoalshadow Harrower, and not on Atlas's Standard Issue or Fall Ranger. With the same
    character, gun, grip and optic, Seized Horizon shows the hand and Standard Issue hides it.
    Class, character and faction do not explain it.
  - **Grip.** It shows with no grip, the short stubby grips and the Adjustable Angled, where the
    left hand holds the handguard with the thumb at rail height. It does not show with the
    vertical grips, the Bipod, the Actuated Module or a top-rail laser, which put the hand lower.
  - **Gun and optic.** Seen on many weapons across classes, from 1.00x sights to an 8x scope. It
    depends on the gun's shape: it shows where the left hand can wrap its thumb over the top of
    the handguard, as on the AR-shaped rifles and carbines, the DMRs and the sniper rifles
    checked. It does not show where the hand sits low or the optic sits high: the LMGs checked,
    the VCR-2, SL9, USG-90, M1014 and DB-12. How much shows varies, from the whole thumb across
    the picture (Mk 1 Mod 0, GRT-CPS) to barely visible (B36A4). On the GRT-CPS, seven sights from
    1.00x to 1.75x show the hand on Seized Horizon and none on Standard Issue.
- **Suspected cause.** The game hides the soldier's hand from the scope picture, and on the
  affected skins it does not. One setting of the skin's first-person hand material
  (`65a3e3c636f88bf4`; its name is not in the files) is 0 on the five skins that show the hand and
  1 on the two that do not, and three of the five were picked from it before they were checked.
  Nothing else stored for the hand separates the two groups, and the game's shader programs read
  the setting. What they do with it cannot be read, so the link is a match across seven skins, not
  a mechanism. EA's 2.1.3.0 notes fix the same symptom on one skin, Last Hand, whose setting is
  now 1.
- **Other skins expected to show it.** 33 of 441 first-person outfits store 0. Besides the five
  above, the named ones are: Bob's Standard Issue, Wingside Shadow and Aviator Bob; Torrent's
  Conspiracy Realist; Brooke's Hero's Edge; Streets's Operational Discipline; Holm's Raving Punk;
  Brodie's Kick Drum; MacKenzie's Bounce Jockey; Fearsome Wraith; Guaranteed Impact; Bundled
  Brigadier; Cool Customer. Saito's Equalizer is uncertain. None of these has been checked in
  game.
- **Ruled out.** Hand shape, size and skeleton, which are the same on every skin. The aiming thumb
  pose table, as the thumb shows on guns with and without a row in it. The optic record, which is
  the same on every gun.
- **Details.** Per-gun and per-grip results, file values and the screenshot list are in the
  [research
  note](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/ATTACHMENTS.md#l4135---the-hand-drawn-in-the-scope-picture-on-some-soldier-skins-9-december-2026).
- **Related.** The GRT-CPS's rail guards drawn in the scope picture (entry 36) look like the same
  kind of fault on a gun part: a material setting left off, so the scope picture does not leave
  the part out.
- **Site.** Not modelled.

### 36. GRT-CPS rail guards drawn inside the scope picture

- **In-game.** On the GRT-CPS, with scopes of 2.50x or higher, two small tan plates stand at the
  bottom of the scope picture, one each side of the centre line. Seen with the BF-2M 2.50x, the
  SSDS 6.00x and an 8x scope in the firing range on 9 December 2026 (2.1.3.0).
- **When it happens.** With any grip, with or without a top-rail laser, and on skins that show the
  hand in the scope picture (entry 35) and skins that hide it. Not seen on the Mk 1 Mod 0, M39
  EMR, SVK or SVDM. Other guns have not been checked at 8x.
- **Which part.** The gun's rail guards, by shape: drawn from the eye position, the rail-guard
  model from the game files gives the same two curved plates with a round fitting at each base.
  Their place in the picture was fitted, so the shape is the evidence. The folded front sight does
  not match.
- **Suspected cause.** From 2.50x up the game leaves the gun's parts out of the scope picture,
  and these two are drawn anyway. One setting of their material (`0576325c7dd2932d`, unnamed) is
  0, where the gun body, with the same material and textures, and the rail covers of 26 other
  guns have 1. It is a match in the files, not a mechanism.
- **Details.** In the [research
  note](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/ATTACHMENTS.md#l4135-grt-cps-rail-guards-drawn-in-the-scope-picture-9-december-2026).
- **Related.** The thumb drawn in the scope picture on some soldier skins (entry 35) looks like
  the same kind of fault on a hand: a material setting left off, so the scope picture does not
  leave the hand out.
- **Site.** Not modelled.

### 37. Z84M Unstoppable Force: the gun leaves the view when aiming

- **In-game.** With the Unstoppable Force package on the Z84M, the gun and arms are drawn normally
  from the hip. When aiming starts they move forward and down out of view within about 0.1 s
  (still drawn, the laser included), and nothing is drawn while aiming: no gun, no optic. Seen in
  an operator-supplied firing-range video on 2.1.3.0 with the package as shipped (EOTech holo
  sight, laser, light, bipod).
- **When it happens.** Since update 2.1.3.0; it worked before. In the same video the Warfighter
  package aims normally. Other optics and iron sights on Unstoppable Force have not been checked.
- **Suspected cause.** Update 2.1.3.0 gave the Z84M a short iron sight for its short barrel and
  added a matching part for this package. The rule that fits the package's short iron sight asks
  only for the package, not for iron sights being fitted, unlike every other rule for this
  package's parts. If the game follows it, an iron sight with its own aiming data is fitted
  together with the optic. It is a match in the files, not a mechanism.
- **Candidate.** The PW5A3 Broadsword package is the only other weapon package whose iron sight
  has a rule of this kind. It has not been checked in game.
- **Details.** In the [research
  note](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/ATTACHMENTS.md#z84m-unstoppable-force-package-gun-leaves-the-view-when-aiming-12-december-2026).
- **Site.** Not modelled.

### 38. PW7A2 CQB Sights blocked by the left hand with the Low-Profile Stubby

- **In-game.** Aiming with the CQB Sights and the Low-Profile Stubby, the soldier's left hand stands
  directly in front of the rear notch. It covers the front post and the aim point, so the sight
  cannot be used. Seen in the firing range on 17 December 2026 (2.1.3.1). A shot without the grip
  shows the front post clear.
- **Why this sight.** The CQB Sights are the gun's folded irons. Their sight line is about 21 mm
  lower than the Aperture Sight's (99.3 against 119.9 mm in the files), which puts it at the height
  of the hand. Where the hand sits while aiming cannot be read from the files.
- **Not checked.** Other grips with the CQB Sights, and the UMG-40's CQB Sights.
- **Not the same as entry 35.** That is the hand drawn inside a scope's picture on some skins. Iron
  sights have no scope picture; here the hand itself is in the way.
- **Site.** Not modelled.

## Source data inconsistencies

### 15. SOR-300SC and GRT-CPS empty reload: stale 3.284 s `ReloadTime`

This is a weapon property, not an attachment effect. It is listed here because it
is a verified conflict between stored values and in-game behavior.

- **Frosty (1.4.3.1).** In `SCARSC_WB` and `MSBSGROTCPS_WB`,
  `ReloadInfoArray[1]` stores `ReloadTime` (`Field_85ff24a0`) 3.284 on both
  weapons. `ReloadTimeBulletsLeft` (`Field_fc66e75e`) is 3.2 and 3.034, and the
  last entry of the reload phase list (`Field_dc244b57`) matches it. On 54 of the 55
  other weapons with a phase list, all three values agree (58 of 59 on 2.1.1.0 with the
  Season 5 weapons; recounted from raw on 13 October 2026). The one exception is the CZ3A1,
  where the two times agree at 2.95 and only the last phase entry differs (2.5). The
  identical 3.284 on two unrelated weapons looks like a copied value.
- **In-game.** Captured 23 September 2026 at 60 fps: auto-reload after firing the
  magazine dry, hipfire, default loadouts, four reloads per weapon. Timed from the
  last shot to the first shot of the new magazine:

  | Weapon | `ReloadTimeBulletsLeft` + one fire interval | Measured | With `ReloadTime` |
  |---|---:|---:|---:|
  | M4A1 (control) | 2.634 + 0.067 = 2.701 | 2.700 | 2.701 |
  | LMR27 (control) | 3.067 + 0.133 = 3.200 | 3.207 | 3.200 |
  | SOR-300SC | 3.2 + 0.100 = 3.300 | 3.300 | 3.384 |
  | GRT-CPS | 3.034 + 0.167 = 3.201 | 3.200 | 3.451 |

  The game uses `ReloadTimeBulletsLeft`. The extra fire interval appears on all
  four weapons and most likely reflects the auto-reload waiting for the next
  permitted shot.
- **Site.** `emptyRld` is 3.2 (SOR-300SC) and 3.034 (GRT-CPS). Both `ReloadSpeed` values are 1. The site's reload values
  follow `ReloadTimeBulletsLeft / ReloadSpeed` for each entry; see
  [reload values](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/WEAPONS.md#reload-values-and-empty-reload-capture-23-september-2026).
- **Other sources.** Sym's `bf6.json` (1.4.2.0) also lists 3.284 for both weapons;
  the finding was shared with the Sym team.
- **Evidence.** [Capture report](../reference-data/provenance/frosty-empty-reload-capture-2026-09-23.json);
  local-only recordings in `reference-data/Recordings/09232026/Empty Reload/`
  (ignored, not shipped; the report records their SHA-256 hashes).
- **Recheck** after a game update that changes either weapon's reload data.

## Adding an entry

Record the exact in-game text, the conflict, the Frosty binding, in-game evidence,
the value the site applies, and the type and status. Read magazine shifts relative
to the weapon's default magazine. When captures confirm a mismatch on a magazine,
add a `descriptionMismatch` object with a link to the evidence file. When the site
links wrong text, add a reviewed panel row instead of editing
`data/attachment-tooltips.json`.
