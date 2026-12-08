# Resolved game bugs

These entries from the [game bug list](ATTACHMENT_BUGS.md) are fixed in the game.
Entry numbers are the same as in that list.
A partly resolved entry keeps its row and section in the active list for the part that is still in the game.
Only the resolved part is here.

| # | Attachment | Weapons | Type | Error | Site status | Resolved in |
|---|---|---|---|---|---|---|
| 1 | Slim Angled | PSR, SV-98, L115, Mini Scout, Interdictor, ELR-40 | Game error | The game applies −1 ADS accuracy while moving. The description does not state this penalty. The Slim Angled action selects the Full Angled package in error. | Resolved in 2.1.2.0: Slim Angled now selects the M2010 ESR package (no moving-ADS penalty); confirmed in game (operator, 10 Nov 2026: spread indicator; Mini Scout Mobility 60 with Low-Profile Stubby, 62 Slim Angled, 58 Full Angled) | 2.1.2.0 |
| 2 | Hollow Point, Frangible, Tungsten Core | M121 A2, M45A1 | Game error | The game added the FMJ +1 penetration step to these three ammo types, so Hollow Point and Frangible kept the Standard collateral value and the M45A1 Tungsten Core was one step higher. | Resolved: M121 A2 in 2.1.2.0 (the three ammo selectors lost the FMJ step); M45A1 in 2.1.3.0 (patch notes L36) | M121 A2 2.1.2.0; M45A1 2.1.3.0 |
| 3 | Slim Angled | SGX, PW5A3, PW7A2, UMG-40, KV9, SCW-10, CZ3A1, PP-19, RSPR | Game error | The description stated increased weapon draw speed. The game did not apply it. | Resolved: the description no longer claims the draw speed (all nine link 263642D4); confirmed in game on the SCW-10 (operator, 10 Nov 2026) | By 2.1.2.0 (build not known) |
| 4 | 20 Rnd fast | PP-19 | Game error | The description states faster reloads. The game did not apply the reload speed bonus (x1.13). | Resolved in 2.1.3.0 (not in the patch notes): the magazine now selects the package with the reload, draw and sprint effects. Not yet seen in game | 2.1.3.0 |
| 6 | Flash Comp | PP-19 | Game error | The description states less recoil buildup and better recoil recovery (recoil smoothing). The game did not apply it. | Resolved in 2.1.3.0 (patch notes L34): `GS_PP19` now binds the smoothing for the Flash Comp package. Not yet seen in game | 2.1.3.0 |
| 7 | 200 Rnd belt box | L110, M123K | Game error | The description states reduced ADS accuracy while moving. The game does not apply it. | Resolved in 2.1.2.0: the description no longer claims the penalty | 2.1.2.0 |
| 8 | 30 Rnd fast | PW7A2 | Description error | The description stated improved weapon draw speed (Regular magazine text). The game applies faster reload speed (×1.13) and no weapon draw speed change. | Resolved: the description now reads "Standard magazine with mag pull for faster reloads." (operator, in game, 10 Nov 2026) | 2.1.2.0 (patch notes) |
| 9 | Extended barrel | SGX | Description error | The description states a fast transition to ADS. The game applies no ADS time change (old text from before the ADS buff was removed). | Resolved in 2.1.2.0: the description no longer claims a faster ADS | 2.1.2.0 |
| 12 | Standard Suppressor | L115 | Game error | Description states a hipfire penalty, but the L115 GS has no hip-dispersion binding for the selected suppressor package. Panel stays at 34. | Resolved in 2.1.2.0: hip-spread +1 applied | 2.1.2.0 |
| 13 | Tungsten Core | L115, Interdictor | Game error | Both used one recoil penalty step; M2010 ESR, PSR and SV-98 use six. | Resolved in 2.1.2.0: both now use six steps (−6). The Mini Scout part is still active ([entry 13](ATTACHMENT_BUGS.md#13-sniper-tungsten-core-recoil-penalties-are-inconsistent)) | 2.1.2.0 |
| 17 | None (base weapon) | M433, SGX, L110, P18 | Game error | The in-world (3D) spot-on-fire range was 75 m on these four weapons; most other weapons use 54 m. | Resolved in 2.1.3.0 (patch notes L22): 54 m on all four; the minimap range (150 m) is unchanged | 2.1.3.0 |
| 19 | Single-Port Brake | RSPR | Game error | Reduces recoil by seven steps: the weapon file binds the bolt-action sniper recoil modifier (six steps) on top of the normal one. A 5-point brake gives more Control than the 35-point Classic Vertical grip.  With any vertical or stubby grip added, the recoil amount sum passes the end of the Precision table and the panel shows Precision 0. | Resolved in 2.1.2.0: one ADS and one hip step | 2.1.2.0 |
| 20 | Tungsten Core; Single Shot magazine | M121 A2, ELR-40 | Game error | The stat panel showed Collateral Multiplier x0.00: the summed penetration row went past the end of the table (row 10). Firing-range tests showed full x1.00 damage to the second target. | Resolved: M121 A2 in 2.1.2.0 (Tungsten Core one row lower); ELR-40 in 2.1.3.0 (Single Shot lost its +3 penetration step; not in the patch notes) | M121 A2 2.1.2.0; ELR-40 2.1.3.0 |
| 21 | Adjustable Angled, Full Angled, QD Grip Pod | Mk 24, Z84M | Game error | These grips reduced recoil by one step more than the same grip on other weapons. | Resolved in 2.1.3.0 (patch notes L20). The QD Grip Pod on six other weapons is still active ([entry 21](ATTACHMENT_BUGS.md#21-qd-grip-pod-reduces-recoil-by-one-extra-step-six-weapons)) | 2.1.3.0 |
| 23 | MGO 3.50x | Interdictor | Suspected game error | Equipping the MGO 3.50x removed the whole Optic Accessory slot. | Resolved in 2.1.3.0 (not in the patch notes): the MGO 3.50x is now listed under the Anti-Glare coating. Six other pairs are still active ([entry 23](ATTACHMENT_BUGS.md#23-scopes-that-remove-the-optic-accessory-slot-m16a4-mk-24-sgx-m87a1-umg-40)) | 2.1.3.0 |
| 24 | Single Shot magazine | ELR-40 | Suspected game error | The description said "massive damage between 30m and 60m", but the bullet one-shots the chest from 30 to 80 m. | Resolved in 2.1.2.0: the description now says 30m and 80m, matching the curve (operator confirmed the range in game) | 2.1.2.0 |
| 25 | Bipod, deployed; PTT, QD and Classic Grip Pods, deployed | Bipod: Mk 24, EF88, VSSM, Z84M. Grip pods: Mk 24, EF88, VSSM, Z84M, BROD 3, NSW4 | Game error | Deploying did not stop per-shot spread growth: the weapon files bound the recoil package only under the bipod selector, and no ADS per-shot-increase package under the grip pod selectors. | Resolved in 2.1.3.0 (patch notes L29, which names the bipod on five weapons; the BROD 3 grip pods are not named). The Mk 1 Mod 0 bipod is a new active entry ([entry 25](ATTACHMENT_BUGS.md#25-mk-1-mod-0-deployed-bipod-does-not-bind-the-hip-dispersion-array)) | 2.1.3.0 |
| 31 | 8 Rnd magazine (8 Shell Tube) | M1014 | Visual error | The attachment tile showed no icon. | Resolved in 2.1.3.0 (patch notes L27, which also raises its cost from 35 to 40 points): the tile now has a magazine atlas icon | 2.1.3.0 |
| 32 | Second "Full Auto" Ergo tile (0 points) | VSSM | Menu error | 2.1.2.0 added a second, 0-point "Full Auto" tile to the Ergo row that duplicated the None slot. | Resolved in 2.1.3.0 (not in the patch notes): the record is gone from the catalog. In-game confirmation advised | 2.1.3.0 |

## Game errors and suspected errors

### 1. Slim Angled applies an unstated moving-ADS penalty

- **In-game text (Slim Angled, 15 pts).** "Slightly increases weapon draw speed, and
  enables a slightly faster transition to aim down sights (ADS)."
- **In-game text (Full Angled, 5 pts).** "Slightly increases weapon draw speed and
  enables a slightly faster transition to aim down sights (ADS), at the cost of ADS
  accuracy while moving."
- **Bug.** On PSR, SV-98, L115, Mini Scout and Interdictor, the Slim Angled action
  selects the Full Angled package, so Slim Angled gets the moving-ADS penalty and
  the same stats as Full Angled for 10 more points. The Slim Angled description
  (no penalty) is correct; the game applies the penalty in error.
  M2010 ESR Slim Angled has no penalty and its text is correct.
- **Source trace.** Both grips select shared bottom-rail packages in
  `_WeaponModifiers/_BottomRail/Foregrip/Fast/`:
  - `U_WPM_BTM_FastBOLT01_W05` (`8ad0e9cd-…`): WB ADS time +1 (FOV and animation),
    draw deploy/sprint, `WME_DynamicPivot_M10`. Each weapon's GS binds it to
    `GID_ADSTime_BTM_P10` and `GDM_Array_ADSMoveDispersion_BTM_M10` (index
    operand `0xffffffff` = −1). This is the moving-ADS penalty.
  - `U_WPM_BTM_FastBOLT02_W15` (`8cf80d8c-…`): the same ADS time and draw effects
    (same effect GUIDs), no dynamic pivot. GS binds it to `GID_ADSTime_BTM_P10`
    only. It has no dispersion binding.

  | Weapon | Full Angled action | Slim Angled action | Slim penalty |
  |---|---|---|---|
  | M2010 ESR | W05 | W15 only; `M2010ESR_WB` lists the W15 modifier | No |
  | PSR (`MRAD`) | W05 | W05 only | Yes |
  | SV-98 (`SV98M`) | W05 | W05 only | Yes |
  | Interdictor (`DesertTechHTI`) | W05 | W05 + W15; WB has no W15 modifier | Yes |
  | L115 (`L115A3`) | W05 | W05 + W15; WB has no W15 modifier | Yes |
  | Mini Scout (`MiniFix`) | W05 | W05 + W15; WB has no W15 modifier | Yes |

  Inference, not confirmed: M2010 ESR shows the intended setup and the other five
  are incomplete selector assignments. Killswitch defaults are `False` for both
  branches on all six. Open: whether the second `GID_ADSTime_BTM_P10` binding from
  W15 stacks; panels show one ADS tier.
- **Cost.** Slim Angled 15, Full Angled 5 on all six. Cost is `Field_6ee865a5` in
  each weapon's `Attachment_*` file. Package files hold no cost, and `_W##` package
  suffixes are not a reliable cost signal (334 of 3,016 suffixed actions differ).
- **Handling.** Generated Slim Angled and Full Angled handling is identical on all
  six rifles: ADS time +1, sprint recovery −1, deploy −1, ADS move speed 0.
- **In-game.** Mini Scout, Interdictor and L115 stat panels are identical for Slim
  and Full Angled. The Mobility candidate weights the moving-ADS index ×4
  ([composite findings](archive/COMPOSITE_STATS_FINDINGS.md#mobility)). No clamp
  applies: all six rifles start at tier 3 (0.32°). Control: M2010 ESR Mobility is
  52 with Slim Angled and 48 with Full Angled (one index step).
- **Captures (14 September).** ADS strafing HUD bracket outer width in pixels:
  Interdictor None 35, Slim Angled 47, Full Angled 48; Mini Scout None 48, Slim
  Angled 63, Full Angled 63. The grip/None ratio (1.31-1.37) agrees with one ladder
  step, 0.32° to 0.43° (1.34). L115 Slim Angled is not captured.
  [Capture evidence](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/sniper-slim-angled-moving-ads-2026-09-14.json).
- **ELR-40 (2.1.1.0).** The ELR-40, new in this build, has the same fault. Its in-game
  panels for Slim Angled and Full Angled are identical (operator screenshots, 14 October
  2026): Mobility 44, ADS 300 ms, sprint recovery 167 ms. The site applies −1 moving-ADS
  spread on both, from the source data.
- **Site.** −1 moving-ADS spread on Full Angled for all six, and on Slim Angled for
  PSR, SV-98, L115, Mini Scout and Interdictor. L115, Mini Scout and Interdictor
  were added on 14 September; the handling generator preserves these per-weapon
  fields.

### 2. M121 A2 special ammo (resolved part)

Resolved in 2.1.2.0 for the M121 A2: its three ammo selectors lost the FMJ step. The M45A1 part was resolved in 2.1.3.0; see the next section, which keeps the shared description, panels and evidence.

- **2.1.1.0 panels (operator screenshots, 14 October 2026).** M121 A2: Polymer Links
  0.75, Hollow Point 0.75 and Frangible 0.75, still the Standard value. Tungsten Core
  now shows x0.00: the panel no longer clamps row 10, while damage stays x1.00
  (entry 20). P18 control: Frangible 0.50, below Standard 0.57.

### 2. M45A1 special ammo keeps the FMJ package (resolved in 2.1.3.0)

- **Resolved in 2.1.3.0 (8 December 2026) for the M45A1; patch notes line L36** (the M45A1 no longer
  applies FMJ modifiers for non-FMJ ammunition attachments). Stored change, `M45A1_Ability` ammo
  branches (`Field_7e54e22c`): Frangible `[Frangible_W20 + FMJ_W05]` -> `[Frangible_W20]`; Hollow Point
  `[JHP_W10 + FMJ_W05]` -> `[JHP_W10]`; Tungsten Core `[TungstenCore_W05 + FMJ_W05]` ->
  `[TungstenCore_W05]` (`U_WPM_AMO_` packages; the FMJ step `WME_Penetration_P05` stores +1 in both
  builds). Penetration steps now stored: Frangible and Hollow Point [1] -> none (collateral x0.571429 -> x0.500001),
  Tungsten [3, 1] -> [3] (collateral x0.833334 -> x0.750001). The controls L110 and GGH-22 are unchanged. Found by three
  routes (the ammo-package diff, the multi-package scan and the index-bounds check). Panel values after
  the fix were not seen in game.

- **In-game text.** Hollow Point: "Ammunition with slightly improved headshot
  damage." Frangible: "Ammunition that delays health regeneration on impact with the
  target." Tungsten Core: "Ammunition that trades recoil for improved penetration,
  resulting in greater damage to soldiers behind the initial target."
- **Bug.** On `M45A1` (and on `MG5`, the M121 A2, until 2.1.2.0), Frangible, Hollow Point
  and Tungsten each select their own ammo package plus `U_WPM_AMO_FMJ_W05` (`_Ammo/Ball/`,
  `WME_Penetration_P05`, +1 penetration step). The control weapons L110 and GGH-22,
  and every other LMG and sidearm, select only the ammo's own package. Hollow Point
  and Frangible therefore keep Standard collateral instead of the lower value.
- **Site and game panels (before 2.1.3.0).** `scripts/frosty-collateral.py` includes the extra step.
  The attachment audit screenshots (26 July 2026, before 2.1.1.0) agree:

  | Ammo | M121 A2 panel / site | L110 panel / site | M45A1 panel / site | GGH-22 panel / site |
  |---|---|---|---|---|
  | Standard | 0.75 / 0.750001 | 0.75 / 0.750001 | 0.57 / 0.571429 | 0.57 / 0.571429 |
  | Hollow Point | **0.75** / 0.750001 | 0.67 / 0.666667 | **0.57** / 0.571429 | 0.50 / 0.500001 |
  | Frangible | **0.75** / 0.750001 | 0.67 / 0.666667 | **0.57** / 0.571429 | 0.50 / 0.500001 |
  | Penetration (Tungsten) | 1.00 / 1 | 1.00 / 1 | **0.83** / 0.833334 | 0.75 / 0.750001 |

  M121 A2 Tungsten reaches index 10, which clamps to 9 (1.00). M45A1 Tungsten shows
  0.83 (site 0.833334), against 0.75 on GGH-22. The M45A1 Tungsten value is read
  from the screenshot.
- **Evidence.** Audit screenshots `LMG/M121 A2/47-50_*_Ammo_*.png`,
  `Sidearm/M45A1/19-22_*_Ammo_*.png`, `LMG/L110/47-50_*`, `Sidearm/GGH-22/20-25_*`.
- **Status before 2.1.3.0.** Game error, confirmed by panels. Likely a leftover selector, on two weapons
  until 2.1.2.0 and on the M45A1 since; the descriptions do not mention penetration.

### 3. Slim Angled on SMGs has no draw effect

- **In-game text.** "Marginally reduces recoil, increases weapon draw speed, and
  enables a slightly faster transition to aim down sights (ADS)."
- **Conflict.** All eight SMGs select `U_WPM_BTM_FastPDW_W20`. Its WB modifier has
  only `WME_ADSTime_FOV_P10` and `WME_ADSTime_Anim_P10`, with no draw effect. The
  rifle Slim Angled package does include draw effects.
- **Not a floor clamp.** The SMG panels show sprint recovery 100 ms; faster rows exist
  (83 and 67 ms on sidearms).
- **In-game.** The attachment audit screenshots (23 and 24 July 2026) of all eight SMGs
  show ADS 167 to 133 ms and sprint recovery unchanged at 100 ms with Slim Angled. The
  RSPR, new in 2.1.1.0, has the same fault (operator screenshots, 14 October 2026): None
  to Slim Angled gives ADS 167 to 133 ms and Control 39 to 41, with sprint recovery
  unchanged at 100 ms.
- **Status.** Game error: the SMG package does not have the draw effects that the
  description states. Confirmed by panels.
- **Resolved.** In the multiplayer copies of the name lists and descriptors all nine SMGs link `AD_MagpulAFG_PWD` (263642D4): "Marginally reduces recoil and enables a slightly faster transition to aim down sights (ADS)." The draw claim is gone, so text and effect agree. Source: the multiplayer copy of the description (`builds\2.1.2.0\reports\mp-copies-2026-11-10`). The build that changed it is not known: captures before 10 November 2026 hold the campaign copy of these files. Not yet confirmed in game.

### 4. PP-19 20 Rnd fast magazine has no reload bonus

- **Resolved in 2.1.3.0 (8 December 2026); not in the patch notes.** Stored change:
  `Attachment_PP19_MAG_Compact2` (in-game "20rnd Fast Mag") selector `U_WPM_MAG_020Cpt3_PP19_W05` ->
  `U_WPM_MAG_020Cpt2_PP19_W05`. The new package carries `WME_ReloadSpeedRegular_P10` (x1.13) and
  the draw and sprint-recovery effects (`WME_Draw_Deploy_P10`, `WME_Draw_Sprint_P10`) beside the same sway and
  ADS effects; it is the package the 2.1.2.0 trace found no PP-19 attachment selecting. Not yet seen in game
  (the panel should show a reload arrow, 2.183 s expected).

- **In-game text.** "Compact magazine with mag pull for faster reloads. Improves
  handling at the cost of capacity."
- **Bug.** The panel shows the base reload with no reload arrow (observed 2.467 s;
  2.183 s expected with the 1.13 multiplier).
- **Status before 2.1.3.0.** Known in-game bug
  ([bug report](https://forums.ea.com/idea/battlefield-6-bug-reports-en/incorrect-stats-for-pp-19s-20-round-fast-magazine/13472218)).
  Recorded as `suspectedGameBug` in `data/attachments.json` and as a screenshot
  exception in `data/reload-exceptions.json`.
- **Cause (file trace, 19 November 2026, 2.1.2.0).** The magazine the game offers selects
  `U_WPM_MAG_020Cpt3_PP19_W05`, whose package has no reload effect. A second package,
  `WPM_MAG_020Cpt2_PP19_W05`, is imported by `PP19_WB` and holds `ReloadSpeedRegular_P10`
  (x1.13) plus one step of draw and sprint-recovery speed, but no PP-19 attachment selects
  it. The 20 Rnd fast packages on other weapons (5.56, PW7A2, Scorpion) carry the reload
  effect. The site matches what the game applies: no reload, draw or sprint bonus.

### 6. PP-19 Flash Comp

- **Resolved in 2.1.3.0 (8 December 2026); patch notes line L34** (the PP-19 Flash Compensator now
  applies its recoil smoothing). Stored change: `GS_PP19` now binds `GRM_SmoothRecoil_P10` under the
  selector `f7996b55` (`U_WPM_MZL_FlashCompensator_W15`), as the 41 other files do; decay 1 -> 1.2 and
  recoil duration none -> 0.05 (two routes). Not yet seen in game.

- **In-game text.** "Limits the intensity of muzzle flashes and fully hides in-world
  spotting while firing. Reduces recoil buildup and improves recoil recovery."
- **Error.** The game does not apply the recoil smoothing (recoil buildup and recoil
  recovery) that the description states. Operator report: the PP-19 Flash Comp does
  not have the Recoil Smoothing attribute.
- **Source trace.** `Attachment_PP19_MZL_VityazFlashComp` (cost 20) selects the shared
  package `U_WPM_MZL_FlashCompensator_W15` (`f7996b55-…`). Its WB modifier
  `WPM_MZL_FlashCompensator_W15` has only `WME_SpotRange_3D_P10` and
  `WME_MuzzleVFX_03_P00`; the smoothing comes from a GS binding to
  `GRM_SmoothRecoil_P10`. 41 ability files select this package and 41 GS files bind
  it, but `GS_PP19` has no binding for `f7996b55`. PP-19 is the only weapon that
  selects the package without the binding. `GS_PP19` does bind smoothing to
  `U_WPM_MZL_Brake3_W20` (Compensated Brake). (`GS_ScorpionEvo3` binds the package,
  but `ScorpionEvo3_Ability` does not select it.)
- **In-game panels.** They cannot show smoothing: on PW5A3, PW7A2 and SCW-10, Flash
  Comp and Flash Hider show the same Control and recoil. PP-19 shows Control 54 with
  None, Flash Hider and Flash Comp.
- **Site before 2.1.3.0.** Since 23 September, a PP-19 `weaponOverrides` entry on `flash_comp` removes
  the smoothing: recovery multipliers 1 and `recoilDurationOverride: null`, which the
  simulator treats as no override. The choice is marked as bugged.
- **Status before 2.1.3.0.** Game error, confirmed by source trace (a byte search of `GS_PP19` with a
  `GS_UMP40` control repeats it) and operator report. The site matches the game.

### 7. L110 and M123K 200 Rnd belt box

- **In-game text.** L110: "High-capacity belt box that reduces weapon draw speed,
  slows transition to aim down sights (ADS), slows movement speed while ADS, and
  reduces ADS accuracy while moving." M123K uses "belt pouch" with the same claims.
- **Conflict.** "reduces ADS accuracy while moving". The 200-round selector binds only
  an ADS-time modifier in `GS_Minimi` and `GS_MG4K`; no magazine spread modifier is
  linked.
- **In-game.** Matched 100/200-round mid-strafe screenshots show the same HUD bracket
  width. Ribbed Vertical is the positive control.
- **Site.** `movingAdsSpreadTierMod: 0`. The `descriptionMismatch` field on both
  magazine entries in `data/attachments.json` records the conflict.
- **Evidence.** [Attachment model](ATTACHMENT_MODEL.md#belt-box-moving-ads-spread),
  [capture review](../reference-data/provenance/belt-box-moving-ads-2026-09-13.json).

### 12. L115 Standard Suppressor omits the hipfire penalty

- **In-game text.** The Standard Suppressor description states reduced hipfire accuracy.
- **Observed panel.** None and Standard Suppressor both show Hipfire 34. The suppressor
  preview has no Hipfire decrease arrow. This is not a screenshot transcription error.
- **Source trace (1.4.2.5 and 1.4.3.0).**
  `Attachment_L115A3_MZL_BushwackerSuppressor` links through its progression and ability
  branch to `U_WPM_MZL_Suppressor01_W20`, selector
  `276be3b0-2455-46b7-a85e-52c37aa5b3b8`. The WB includes the shared suppressor modifier.
  The hipfire penalty is a separate GS binding to `GDM_Array_HipDispersion_MZL_M10`.
  `GS_L115A3` omits that selector; `GS_EF88` and `GS_M2010ESR` include it. Other L115
  suppressor selectors retain their hipfire bindings.
- **Site.** Since 23 September, a `weaponOverrides.l115` entry sets `hipSpreadTierMod: 0`,
  matching the game panel. The choice is marked as bugged.
- **Status.** Missing source binding and unchanged game panel confirmed. Whether the
  omission is intentional is unknown. Actual firing spread has not been tested here.
- **Evidence.** [Versioned source paths, hashes and selector bindings](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/l115-standard-suppressor-hipfire-2026-09-21.json).

### 13. L115 and Interdictor Tungsten Core (resolved part)

Resolved in 2.1.2.0 for the L115 and Interdictor: both now bind `GRM_Recoil_AMO_Bolt_M10` (six steps). The Mini Scout still stacks seven steps; see [entry 13](ATTACHMENT_BUGS.md#13-sniper-tungsten-core-recoil-penalties-are-inconsistent), which keeps the source trace and panels for all the sniper rifles.

### 17. M433, SGX, L110 and P18 have a longer in-world spot-on-fire range

- **Resolved in 2.1.3.0 (8 December 2026); patch notes line L22** (the SGX, L110, M433 and P18 now use
  the intended "2D" spot-on-fire distances; the field the entry calls in-world is the one that fell).
  Stored change, `Class_542ac52c` `Field_5ebda408/Field_9918e670`: 75 -> 54 in `HK433_WB` (M433), `MPX_WB`
  (SGX), `Minimi_WB` (L110) and `M18_WB` (P18). The minimap field `Field_31022dc5` stays 150. No registry
  override row exists (two routes). The weapon panel should now read 54 m; not seen in game.

- **Status before 2.1.3.0.** Game error.

- **What changed (2.1.1.0, 13 October 2026).** The in-world (3D) spot-on-fire base in the
  weapon file went from 54 to 75 on four weapons: `HK433_WB` (M433), `MPX_WB` (SGX),
  `Minimi_WB` (L110) and `M18_WB` (P18). Field: `Class_542ac52c`
  `Field_5ebda408/Field_9918e670`. The minimap (2D) base beside it,
  `Field_5ebda408/Field_31022dc5`, stays 150.
- **Other weapons.** The same field is 54 on 57 other weapons of 2.1.1.0 (value census of the
  held `_WB` files). The four weapons are of four different classes (assault rifle, SMG,
  LMG, sidearm), and the patch notes do not mention the change.
- **In-game evidence.** The operator confirmed 75 m on the in-game weapon panels of all
  four weapons on 13 October 2026. The P18 panel in an operator screenshot of
  14 October 2026 also shows 75 m.
- **Game error.** No class or calibre rule separates these four from the rest.
  Operator note (13 October 2026): 75 m was the default in-world range in the launch
  version of the game and was reduced to 54 m in Season 2, so these four weapons look
  like an unintended reversion to the launch value. The launch and Season 2 values are
  from the operator, not re-read from files here. The same update also changed
  `ProjSimEx_SniperDecoyGameplay` `Field_87611ff9` from 150 to 75.
- **Site before 2.1.3.0.** The site uses 75 m as the in-world base for these four weapons and 54 m for
  the others, except the NSW4, M45A1 and vz. 61, which store 27 m in-world and 64.29 m on the
  minimap (2.1.2.0 files). The operator reads those three as having a built-in subsonic effect,
  so they are not part of this entry; attachment and ammunition factors multiply it as before.

### 19. RSPR Single-Port Brake reduces recoil by seven steps

- **Status.** Game error.

- **In-game text.** Single-Port Brake: "Simple brake that reduces recoil but increases weapon
  sway. Soldiers firing will be spotted, marking their position in-world and on the minimap."
  Cost 5. Unlock at RSPR Mastery 7.
- **Frosty data (2.1.1.0; the RSPR is new in this build).** `GS_RSAR999` binds the brake's
  selector `U_WPM_MZL_Brake1_W05` to two recoil modifiers: `GRM_Recoil_MZL_P10` (one step) and
  `GRM_Recoil_MZL_Bolt_P10` (six steps). Both apply, for seven steps in ADS and hipfire.
- **Comparison.** On the Mk 24 the same brake and selector bind only `GRM_Recoil_MZL_P10`
  (one step), as on other automatic weapons. `GRM_Recoil_MZL_Bolt_P10` is otherwise the
  bolt-action sniper binding (L115, M2010 ESR, Mini Scout, PSR). On the RSPR the strongest
  grips, Classic Vertical (35 points) and Low-Profile Stubby (45 points), give five steps;
  every other RSPR muzzle gives one step or less.
- **In-game evidence.** Operator screenshot of the RSPR muzzle screen, 13 October 2026: with
  the Single-Port Brake focused, Recoil Amount reads 0.5 degrees (0.8 without) and Control
  reads 59 (39 without). A second screenshot of the underbarrel screen with Classic Vertical
  focused reads Recoil Amount 0.6 degrees and Control 53. Seven steps at the RSPR's 0.94
  factor give 0.782 to 0.507 degrees and five steps give 0.574, which match both panels;
  one step would give 0.735.
- **Game error.** A 5-point brake outperforms the 35-point grip, and the extra
  binding is one that belongs to bolt-action rifles.
- **Site.** The site applies seven steps, as the game does.
- **Precision panel reads 0 with a vertical or stubby grip (operator, 17 October 2026).**
  The RSPR's Precision table is keyed on the recoil amount sum and has rows from −5 to 5
  (base −3), plus one fallback row of 0, as on every non-bolt weapon (entry 22). The brake's
  seven steps plus a vertical or stubby grip's two to five give sums of 6 to 9, past the last
  row, so the panel takes the fallback row, as the Collateral panel shows x0.00 past its table
  (entry 20). Slim Angled (one step, sum 5) and the hand stop (none) stay inside the table
  and read 30. The operator reports that wrong Precision panel values do not change weapon
  behaviour (entry 22). The site shows 30, the score of the table's last row, and does not
  copy the panel's 0 (`clamped-past-table` in `sim/weapon-attributes.js`); the true score
  past the table is not known. A scan of every weapon's muzzle, grip and barrel combinations
  finds no other build past its Precision table.

### 20. M121 A2 Tungsten Core collateral panel (resolved part)

Resolved in 2.1.2.0 for the M121 A2: its Tungsten Core row went from 10 to 9, inside the table. The ELR-40 Single Shot part was resolved in 2.1.3.0; see the next section, which keeps the firing-range tests on both weapons because they show how damage behaves past the table.

### 20. ELR-40 Single Shot: collateral multiplier panel shows x0.00 past the top of the table (resolved in 2.1.3.0)

- **Resolved in 2.1.3.0 (8 December 2026) for the ELR-40; not in the patch notes.** Stored change: the
  Single Shot magazine (`Attachment_CDX40_MAG_Compact1`, selector `U_WPM_MAG_001Cpt1_CDX40_W05`) lost its
  penetration step, +3 -> 0 (the `Class_d11a23a2` object is gone from `WPM_MAG_001Cpt1_CDX40_W05`).
  The largest summed row is now 6 + 3 + 0 = 9 (Tungsten Core), the last table row, where it was 12; Standard
  with Single Shot is row 7, where it was 10. Side effect to check: with Standard the collateral through targets
  may no longer be the x1.00 the firing tests recorded (they were taken at row 10), so the panel and a firing
  test are worth a look.

- **Status before 2.1.3.0.** Game error.

- **In-game panel.** M121 A2 with Tungsten Core, and ELR-40 with the Single Shot magazine and
  Standard ammunition, both show Collateral Multiplier x0.00 (operator screenshots, 13 October
  2026).
- **Frosty data (2.1.1.0).** The collateral table has ten rows, 0 to 9 (x0.00 to x1.00). The
  M121 A2 is base row 6, plus Tungsten Core 3, plus the extra Standard step 1 (entry 2; resolved for the M121 A2 in 2.1.2.0): row 10.
  The ELR-40 is base row 6, plus Standard 1, plus the Single Shot magazine 3: row 10. These are
  the only two combinations in the files that pass row 9 (Single Shot with Penetration reaches
  row 12).
- **Firing-range test (operator, 13 October 2026).** M121 A2, one target at 10 m and one behind
  it at 50 m, headshot on the near target (49 damage both times). Damage to the far target:
  16 with Standard, 26 with Tungsten Core. Body damage at 50 m is 26.05, so 26 is the full
  x1.00. The 16 fits Standard's x0.75 on a limb or abdomen hit (26.05 x 0.84 x 0.75 = 16.4);
  the zone hit on the far target was not recorded.
- **Firing-range tests, ELR-40 (operator, 23 October 2026).** First pair, with the near
  target on the moving rail: 7 Rnd 140 and 105 (80 x 1.75 headshot, then 80 x 0.75 x 1.75
  through it), confirming the base rifle's x0.75 collateral and 1.75 headshot; Single Shot
  108 on the near target and nothing behind, but the near target had moved between that
  shot and the side-view photo of the alignment, so the missing second hit proved nothing.
  The 108 and a later 90 are chest hits at about 35 m and inside 24 m on the bullet's curve
  ([entry 24](ATTACHMENT_BUGS_RESOLVED.md#24-elr-40-single-shot-sweet-spot-is-wider-than-its-description),
  resolved); a 7 Rnd chest hit read 80. Second session, recorded
  (`reference-data/Recordings/10232026/ELR Collateral/`), aimed down the lane at the fixed
  targets: 7 Rnd 54, 40 and 30 on three targets in line (80 x 0.67 limb, then x0.75 per
  target); Single Shot 101 and 91 on two targets in line, and on another shot a lone 91 on
  the second target with the first missed. The second target takes 91 whether or not the
  first stands in front of it, so the bullet passes through at x1.00, as the M121 A2 does.
  Lone Single Shot readings of 108 and 120 on the lane also sit on the bullet's curve (entry 24, resolved).
  Third session, recorded in the same folder (`ELR_*_Stomach_*.mp4`), aimed at the stomach of
  the fixed targets, because chest aims sometimes passed over the heads of the targets behind.
  Limb or abdomen multiplier: 0.84 for the Single Shot bullet, 0.67 for the base bullet; the
  base rifle's collateral is x0.75 with Standard and x1.00 with Penetration ammunition. 7 Rnd
  with Standard: 54, 40 and 30 on three targets in line (80, the base bullet's damage at every
  range under 120 m, x 0.67 on the first target, then x0.75 per target behind it); with
  Penetration: 54 and 54 on two targets in line (the same abdomen hit, x1.00 through the first
  target); a lone 80 with each on another shot. Both match the site. Single Shot: 97, 101 and
  91 on three targets in line with Standard and, identically, with Penetration, and 97 and 101
  on another Penetration shot. Each is an abdomen hit at increasing range with no loss per
  target: 97 is 115 x 0.84 (a target at about 39 m, on the rise from 90 at 24 m to 120 at
  42 m), 101 is 120 x 0.84 (42 to 68 m) and 91 is 108 x 0.84 (about 75 m, on the fall from 120
  to 100 at 80 m). The multiplier through each target is x1.00; with x0.75 the third target
  would read about 51, not 91. This confirms the conclusion with three targets rather than two,
  for both ammunitions.
- **Conclusion.** Damage holds at the last row (x1.00) when the row number passes the end of
  the table; only the panel shows zero. Confirmed by firing on both weapons, the Single Shot
  through three targets in line with Standard and with Penetration ammunition.
- **Site before 2.1.3.0.** x1.00 for both, as the damage tests show; the site does not copy the panel's
  x0.00. The ELR-40 Single Shot stood at x0.00 for part of 23 October 2026 on the first,
  misaligned shot.

### 21. Mk 24 and Z84M grips (resolved part)

Resolved in 2.1.3.0 (patch notes line L20: the Adjustable Angled, Full Angled and QD Grip Pod on the Mk 24 and Z84M no longer give more recoil reduction than intended). Stored change, `GS_MRGGA` and `GS_PKM`: Adjustable Angled `GRM_Recoil_BTM_P20` -> `GRM_Recoil_BTM_P10` (selector `U_WPM_BTM_Fast01_W25` -> `Fast01_W15` on all weapons), Full Angled `P30` -> `P20`, QD Grip Pod `P30` -> `P20` (two routes). The Mk 1 Mod 0 QD Grip Pod was also `P30` on 2.1.2.5 and is `P20` now. The QD Grip Pod on the EF88, M16A4, NSW4, BROD 3, RPK-74M and VSSM is still in the game; see [entry 21](ATTACHMENT_BUGS.md#21-qd-grip-pod-reduces-recoil-by-one-extra-step-six-weapons), which keeps the table and panels.

### 23. Interdictor MGO 3.50x (resolved part)

Resolved in 2.1.3.0 (not in the patch notes): the Interdictor's MGO 3.50x is now listed under the Anti-Glare coating (`Attachment_DesertTechHTI_SCA_AGCoating`, 10 points, live; the list was empty on 2.1.2.5), so the scope keeps an Optic Accessory slot. The other six pairs are still in the game; see [entry 23](ATTACHMENT_BUGS.md#23-scopes-that-remove-the-optic-accessory-slot-m16a4-mk-24-sgx-m87a1-umg-40), which keeps the accessory lists and evidence. Not yet seen in game; the site list follows the files.

### 25. Deployed bipod and grip pods do not stop per-shot spread growth (resolved part)

- **Resolved in 2.1.3.0 (8 December 2026); patch notes line L29** (the bipod gun sway modifiers are
  restored on the Z84M, Mk 24, NSW4, EF88 and VSSM; "gun sway" is the `GS_` files). Stored change under the
  bipod selector `U_WPM_BTM_Bipod01_W10`: Mk 24 `GBM_Increase_ADS_35_BTM_Bipod` and
  `GDM_Array_HipDispersion_BTM_P20` added to `GRM_BipodDeployed_BTM_P50`; EF88 the same with ADS 40; VSSM
  with ADS 35; Z84M with ADS 30. The three grip pod selectors (PTT, QD, Classic) gained the ADS increase
  on the Mk 24 (35), EF88 (40), VSSM (35), Z84M (30), BROD 3 (45) and NSW4 (40); their hip array
  and `GRM_GrippodDeployed_BTM_P30` were already bound. The values match the M277 and the other automatic weapons.
  The BROD 3 grip pods are not named in the notes. Not yet seen in game. The Mk 1 Mod 0 bipod
  (hip-dispersion binding missing) is the active [entry 25](ATTACHMENT_BUGS.md#25-mk-1-mod-0-deployed-bipod-does-not-bind-the-hip-dispersion-array).

- **Status before 2.1.3.0.** Game error.

- **Which attachments on which weapons.** On other automatic weapons, deploying binds the
  packages in the second column; on the weapons listed it binds only those in the third:

  | Attachment | Bound when deployed elsewhere | Bound here | Weapons affected |
  |---|---|---|---|
  | Bipod | recoil package, hip-dispersion array, ADS per-shot increase | recoil package only | Mk 24, EF88, VSSM, Z84M |
  | PTT, QD and Classic Grip Pods | recoil package, hip step, ADS per-shot increase | recoil package and hip step | Mk 24, EF88, VSSM, Z84M, BROD 3, NSW4 |

  The bipod part is confirmed by recordings (Mk 24, EF88, VSSM) and an operator check
  (Z84M). The grip pod part is from the source files only.

- **In-game (operator recordings, 17 October 2026, client 2.1.1.0).**
  `reference-data/Recordings/10172026/Spread Indicators/<weapon>_Bipod_Mounted_vs_Unmounted.mp4`
  for the Mk 24, M277, EF88, VCR-2, M121 A2 and VSSM (with the Folding Stock, so full
  auto): a magazine of full-auto shots with the bipod deployed on the firing-range ledge, a
  reload, then the same standing. The ADS spread indicator (the two ticks beside the red
  dot) was measured frame by frame at 120 fps
  ([Mk 24 and M277](../reference-data/provenance/spread-indicator-measurement-2026-10-17.md),
  [EF88, VCR-2 and M121 A2](../reference-data/provenance/spread-indicator-measurement-2026-10-17-ef88-vcr2-m121a2.md),
  [VSSM](../reference-data/provenance/spread-indicator-measurement-2026-10-17-vssm.md),
  [annotated example](../reference-data/provenance/spread-indicator-measurement-2026-10-17-example.png)):

  | Segment | Idle | Peak by shot 5 | Peak by shot 10 | Peak by shot 20 |
  |---|---:|---:|---:|---:|
  | M277 deployed | 13 px | 12 px | 16 px | 16 px |
  | M277 standing | 13 px | 34 px | 45 px | 48 px |
  | VCR-2 deployed | 14 px | 11 px | 17 px | 17 px |
  | VCR-2 standing | 13 px | 24 px | 36 px | 51 px |
  | M121 A2 deployed | 12 px | 12 px | 14 px | 14 px |
  | M121 A2 standing | 14 px | 28 px | 37 px | 38 px |
  | Mk 24 deployed | 12 px | 34 px | 40 px | 43 px |
  | Mk 24 standing | 15 px | 31 px | 41 px | 44 px |
  | EF88 deployed | 12 px | 26 px | 33 px | 42 px |
  | EF88 standing | 14 px | 23 px | 37 px | 41 px |
  | VSSM deployed | 14 px | 38 px | 52 px | 52 px |
  | VSSM standing | 14 px | 37 px | 47 px | 54 px |

  Deployed, the M277, VCR-2 and M121 A2 hold a near-constant indicator; the Mk 24, EF88
  and VSSM grow like their standing runs. Deployed and standing segments were identified
  from the camera height and the weapon resting on the ledge, not from data; the M121 A2
  split is the least certain visually but its two segments differ clearly in the numbers.
- **Frosty data (2.1.1.0 raw).** The deployed bipod is selector
  `a5578cf4-546c-44ef-9a79-b84021406c17`, the GUID of the shared part
  `U_WPM_BTM_Bipod01_W10` that every bipod-capable blueprint lists. Each gun-sway file
  binds modifiers under that selector
  ([five-weapon chain diff](../reference-data/provenance/bipod-chain-diff-2026-10-17.md),
  [all 69 gun-sway files](../reference-data/provenance/bipod-selector-bindings-2026-10-17.md)):

  | Weapon | Bound under the bipod selector |
  |---|---|
  | M277 | `GRM_BipodDeployed_BTM_P50`, `GDM_Array_HipDispersion_BTM_P20`, `GBM_Increase_ADS_35_BTM_Bipod` |
  | VCR-2 | the same, with `GBM_Increase_ADS_40_BTM_Bipod` |
  | M121 A2 | the same, with `GBM_Increase_ADS_30_BTM_Bipod` |
  | Mk 24 | `GRM_BipodDeployed_BTM_P50` only |
  | EF88 | `GRM_BipodDeployed_BTM_P50` only |

  Across all 39 weapons that offer the bipod in the menu, 23 automatic weapons bind all
  three (the `GBM_Increase_ADS_xx_BTM_Bipod` variant runs from 30 to 50 by weapon), the
  seven bolt-actions and five DMRs bind the recoil package and the hip-dispersion array,
  and four bind the recoil package alone: `MRGGA` (Mk 24), `EF88`, `PKM` (Z84M) and
  `VSSM`. The bipod attachment and progression files, the blueprint part lists, the
  mounted parts and the condition objects do not separate the failing weapons from the
  working ones; the first candidate, the `WPM_BipodActive` part missing from the Mk 24
  blueprint, is also missing from the VCR-2 and M121 A2 blueprints, which work.
- **Interpretation.** `GBM_Increase_ADS_xx_BTM_Bipod` is the deployed-state replacement
  for the ADS per-shot increase (a reduced value, which fits the M277's slight residual
  growth from 12 to 16 px), and the hip-dispersion array is its hip counterpart. The
  Mk 24, EF88 and VSSM bind neither, so deploying changes only recoil; all three are
  confirmed by recording, and the VSSM's Folding Stock ADS increase (0.409°) grows
  deployed exactly as standing. The pattern is a missing binding, not a tuning choice:
  the two Season 5 weapons that offer a bipod (Mk 24, Z84M) are both affected, and the
  Z84M is the only belt LMG without the three bindings.
- **Z84M (operator in-game check, 22 October 2026, client 2.1.1.0 hotfix 2026-10-22).**
  Deploying the bipod does not stop per-shot spread growth, as the files predicted. No
  recording was measured.
- **Site before 2.1.3.0.** The Mounted stance deploys the bipod with the recoil package only on these
  four weapons (their `deployed` blocks carry no `adsSpreadK` or hip step), so the
  simulation keeps full bloom deployed, as recorded. `GAME_BUGS` (ref 25) marks the
  bipod † for Spread Inc/Shot and Hipfire Spread, and the three grip pods † for Spread
  Inc/Shot (their hip step is bound), with the note in the attachment menu and panel.
  The grip pod mark also covers the BROD 3, whose grip pods lack the same ADS bloom
  binding in the wiring survey; it offers no bipod, so it has no recording comparison.
  The NSW4 was added to the mark on 19 November 2026: in the 2.1.2.0 files its three grip pods
  bind the hip step and the recoil package without the ADS bloom binding, like the BROD 3, and it
  offers no bipod either.
- **What would close it.** A patch that adds the two bindings under the bipod selector in the
  four gun-sway files, and the ADS per-shot-increase binding under the grip pod selectors of
  the six weapons.

## Description errors

### 8. PW7A2 30 Rnd fast magazine

- **In-game text.** "Standard magazine that improves weapon draw speed."
- **Incorrect part.** The whole text belongs to the Regular magazine.
- **Frosty.** `Attachment_MP7A2_MAG_Fast` selects `U_WPM_MAG_Fast_W10`, which has only
  `WME_ReloadSpeedRegular_P10` (reload ×1.13). The draw effect is in the Regular
  package `U_WPM_MAG_Std_W05`.
- **In-game.** Operator confirmed the text error on 14 September.
- **Resolved.** The game now shows "Standard magazine with mag pull for faster reloads." (operator, 10 November 2026), the fix the 2.1.2.0 patch notes list; string A4B86155 in the multiplayer copy of the description (`builds\2.1.2.0\reports\mp-copies-2026-11-10`). Captures before 10 November 2026 hold the campaign copy of this file, which still has the old text.

### 9. SGX Extended barrel

- **In-game text.** "Long barrel that increases projectile velocity and enables a fast
  transition to aim down sights (ADS)."
- **Incorrect part.** "enables a fast transition to aim down sights (ADS)".
- **Frosty.** Extended has no ADS operand; Basic and Fluted have +1
  (`frosty-barrel-ads-generated.json`).
- **In-game.** Operator review: stale text from before the Extended barrel ADS buff
  was removed. Behavior matches the data.

### 24. ELR-40 Single Shot sweet spot is wider than its description

- **In-game text.** The Single Shot magazine: "Blocked magwell for individually loading
  custom 9.52×70mm rounds, dealing massive damage between 30m and 60m but at the detriment
  of long-range ballistics." The ELR-40 itself: "Most effective between between 150m-180m."
- **Frosty data (2.1.1.0).** The magazine fires its own bullet, `PD_.375EnABELR_API`, whose
  damage curve is (0 m, 90), (24 m, 90), (42 m, 120), (68 m, 120), (80 m, 100), (140 m, 80),
  with straight ramps between points. The curve is stored twice in the raw file and both
  copies agree. The base bullet holds 100 from 150 to 180 m.
- **Conflict.** A sweet spot is the span where one upper-chest hit kills, so where chest
  damage is at or above 100. For the Single Shot bullet that span is 30 to 80 m (50 m wide);
  the description gives 30 to 60 m (30 m wide). The near end matches exactly, the far end
  does not. The base ELR-40's 150 to 180 m matches its text, as do the launch rifles'
  windows after the 1.3.3.0 reduction (L115 120-175 to 100-133, M2010 ESR 75-120 to 75-100,
  PSR 100-150 to 90-120, SV-98 54-90 to 54-75: every window cut by about 40 percent, the
  PSR's from 50 m to 30 m).
- **Interpretation.** The 50 m window is the pre-1.3.3.0 width and the 30 m text is the
  post-1.3.3.0 width. The simplest reading is that the ELR-40 and the Single Shot were
  designed before that update, the descriptions and the base bullet curve were reduced with
  the other rifles, and the Single Shot bullet curve was not. The ELR-40 first appears in
  2.1.1.0, after the update, so no earlier curve exists to confirm this; the curve and the
  text were captured from the same build. The other reading, stale text over a deliberate
  curve, cannot be excluded.
- **Site.** The site applies the 30 to 80 m curve through the magazine's `projectileOverride`
  (`WEAPON_MAG.elr40.mags["1_rnd"]`). `scripts/sweet-spot.mjs` derives the one-shot span and
  gives 30 to 80 m for this bullet; the span is not displayed. The operator confirmed the 30 to 80 m one-shot range in game (no capture taken).
- **What would settle it.** A later update that moves the curve's 68 and 80 m breakpoints
  toward 60 m confirms the forgotten curve; a description change to 30-80 m means the text
  was stale. A firing-range test at 70 m (one chest hit should kill) checks the current curve.
- **Resolved (2.1.2.0).** The description now reads "massive damage between 30m and 80m"
  (string 61371A94), which matches the 30 to 80 m curve. The text was corrected; the curve is
  unchanged. Found by the 19 November 2026 bug-rule recheck (Frosty research
  `reference-data/provenance/frosty-2026-11-19-bug-rules-2.1.2.0.json`).

## Menu errors

### 32. VSSM Ergo row has a second "Full Auto" tile

- **Resolved in 2.1.3.0 (8 December 2026); not in the patch notes.** Stored change: `Attachment_VSSM_ERG_None`
  is removed from the catalog, and `Equipment_VSSM` lists neither it nor `U_PRG_VSSM_ERG_None`. The VSSM Ergo
  row is now Full Auto (40 points) and Improved Mag Catch (5). Orphans remain in the files (`AAM_VSSM` "VSSM - None",
  `AD_VSSM_ERG_None`, `U_PRG_VSSM_ERG_None`, still imported by `VSSM_Ability`). In-game confirmation advised.

- **In-game (2.1.2.0).** The VSSM Ergo row shows the empty None tile, Mag Catch (5 points) and two
  "Full Auto" tiles with the same icon, at 40 and 0 points. The 0-point one is titled "Folding Stock" with
  the text "Allows the weapon to be used aggressively, increasing overall rate of fire but reducing
  controllability." With it equipped the panel shows ROF 450, the bare weapon's single-fire rate
  (operator screenshot, 20 November 2026).
- **Frosty (2.1.2.0).** The tile is `Attachment_VSSM_ERG_None` (0 points). The record, its UI record
  `AD_VSSM_ERG_None` and its `AAM_VSSM` entry ("VSSM - None") are new in 2.1.2.0; in 2.1.1.0
  `Equipment_VSSM` listed Full Auto only. Its unlock `U_PRG_VSSM_ERG_None` is the weapon's default Ergo
  unlock and attaches only the stock mesh `U_ATT_VSSM_Stock`. It has no modifier package, so the weapon stays single
  fire at 449.999 RPM. The UI record reuses the Full Auto name (`737CF0F0`), description (`D4A9BAC0`) and
  tile icon (`MagazineWell_IconAtlas` 19), and the AAM entry has the Full Auto title "Folding Stock". The
  40-point Full Auto (`U_WPM_ERG_FullAutoReplaceVSSM_W50`) adds auto fire at 800 RPM and sets single fire
  to 400 RPM.
- **Error.** The tile should not be in the menu. The empty None tile, which every weapon has, already
  gives the bare weapon, so this record duplicates it, and its copied name and description wrongly
  promise a higher rate of fire. Equipping it gives the same stats as no Ergo. Source: Frosty receipt
  [frosty-2026-11-20-vssm-erg-none-full-auto-label.json](https://github.com/raymdl/BF6-Frosty-Research/blob/main/reference-data/provenance/frosty-2026-11-20-vssm-erg-none-full-auto-label.json).
- **Site.** Not offered: the site's None Ergo choice already gives the same result, so a second entry
  would duplicate it. The screenshot importer should read a 0-point "Full Auto" VSSM Ergo tile as None.

## Visual errors

### 31. M1014 8 Rnd magazine has no tile icon

- **Resolved in 2.1.3.0 (8 December 2026); patch notes line L27** (the 8-Shell Tube cost goes from 35 to 40
  points and its attachment icon is restored). Stored change, `AD_M1014_MAG_009Ext1` tile icon
  (`Field_651ab360`, import `Field_0b86ea6a`, index `Field_b94a3c65`): null and index 0 -> `Magazine_IconAtlas`
  index 69 (the other M1014 tiles stay 67 and 68). The layered icon is unchanged.

- **In-game.** The magazine list shows the 8 Rnd tile (in-game name "8 Shell Tube", 35 points)
  with no icon, locked or unlocked. Locked, it shows only the padlock, where a locked
  attachment normally still shows its icon (operator screenshot, 20 November 2026). Unlocked,
  the tile is blank apart from its cost and name, next to the 6 Rnd, 4 Rnd and 4 Fast tiles
  with their icons (screenshot from a player with it unlocked, 20 November 2026).
- **Frosty (2.1.2.0).** Each attachment's UI description record (`AD_*`) holds two icon
  references: a layered-icon sprite (`Field_f0aecf83`) and the slot tile icon
  (`Field_651ab360`, an index into the slot's icon atlas). The M1014 magazine records:

  | Magazine | UI record | Tile icon (`Field_651ab360`) | Layered icon (`Field_f0aecf83`) |
  |---|---|---|---|
  | 4 Rnd | `ad_m1014_mag_005cpt1` | `Magazine_IconAtlas` 67 | `M1014_LayeredIconAtlas` 4 |
  | 4 Fast | `ad_m1014_mag_005cpt2` | `Magazine_IconAtlas` 67 | `M1014_LayeredIconAtlas` 4 |
  | 6 Rnd | `ad_m1014_mag_007regular` | `Magazine_IconAtlas` 68 | `M1014_LayeredIconAtlas` 5 |
  | 8 Rnd | `ad_m1014_mag_009ext1` | **no atlas, index 0** | `M1014_LayeredIconAtlas` 6 |

  The attachment is linked normally: the M1014 attachment record `M1014 - Extended 1` in
  `AAM_M1014` imports `ad_m1014_mag_009ext1`. Only the tile icon reference is empty. It is
  the only site choice on any weapon with no tile icon (checked 20 November 2026 by
  `scripts/build-screenshot-import-icons.py` over all 68 weapons). Source: the attachment
  icon atlas export `builds\2.1.2.0\reports\attachment-icon-atlases-2026-11-20\ad-refs.json`
  (datamining folder).
- **Probable fix.** Point the record's tile icon at a magazine atlas sprite, as the other
  three M1014 magazines do.
- **Site.** Not modelled: the site shows no attachment icons. The screenshot importer reads
  the 8 Rnd by its point cost, which no other M1014 magazine shares, and the stat panel
  confirms it.
