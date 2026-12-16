# Validation and test boundaries

[Documentation index](README.md) · [Maintenance](../MAINTENANCE.md)

## Routine checks and CI

```sh
node scripts/validate-data.mjs
node scripts/validate-ship-surface.mjs
node scripts/test.mjs
```

[CI](../.github/workflows/validate-data.yml) runs these on pushes to `main` and on pull requests
using Node 20, and publishes a push to GitHub Pages only when they pass. The runner selects the top-level `scripts/*.test.mjs` files and
passes them to Node's test runner. It excludes frozen site copies and Python research
tests. `page-load.test.mjs` needs Chrome, which CI's runner has; a computer without it skips that test.
No dependency install, raw captures or Git history is required.
The runner reports the current test count.

`validate-data.mjs` checks IDs/classes, required values, curves and acceptance policy,
attachment/ammo/default references, coverage and estimate disclosure, selected exact
array contracts, all four spread `[min, max]` pairs, velocity/reload fields, and
reload-exception agreement. Schema files cover selected fragments; validation does not cover every JSON field. Projectile behavior/coverage also has focused tests below.

`validate-ship-surface.mjs` checks declared runtime paths/data, supported local
HTML/module references, and published historical folders. The checker excludes documentation-wide link validation and does not determine
whether reference files are published. Evidence links are not browser imports.

## Product test inventory

`weapon-attributes.test.mjs` checks all four runtime scores against the four
current panel ledgers (131 + 17 + 12 + 43 panels, 812 values), and checks that a missing
Precision table returns no score. It reads committed JSON evidence, not images.
The 21 September integration passed 108 tests; this is a dated checkpoint, not a
fixed suite-size requirement. All 63 default weapons of that date returned four scores.

All paths in this table are under `scripts/`.

| Test file | Distinct behavior protected |
|---|---|
| [attachment-compatibility.test.mjs](../scripts/attachment-compatibility.test.mjs) | Frosty physical-slot grouping, PP-19 grip and magazine-ergonomic dependencies, chained removals, valid alternatives, points/effects, and old shared links. |
| [attachment-effects.test.mjs](../scripts/attachment-effects.test.mjs) | Generated handling and burst hip effects, shared-rail replacement/points/assumptions, ADS/hip composition, source Bolt muzzle exceptions, Smooth/Heavy behavior, light hip growth/recovery and combined slots, collateral clamping, sway, spotting, regeneration, and base/catalog non-mutation. |
| [ballistics.test.mjs](../scripts/ballistics.test.mjs) | Explicit projectile selection for 69 weapons and 366 ammo choices, source coefficients, and flight/trajectory behavior. |
| [barrel-velocity.test.mjs](../scripts/barrel-velocity.test.mjs) | Tier precedence, compatibility multiplier, selectable-barrel equivalence and display rounding. |
| [damage.test.mjs](../scripts/damage.test.mjs) | Curve endpoints/interpolation, hit zones, BTK, roster policy and damage evidence. |
| [draw-time.test.mjs](../scripts/draw-time.test.mjs) | Source timing tables, selection, independent shifts, final clamping and invalid-input behavior. |
| [estimated-weapons.test.mjs](../scripts/estimated-weapons.test.mjs) | No estimated or donor weapons, share-state round trip and the assumed-attachment marker. |
| [fire-modes.test.mjs](../scripts/fire-modes.test.mjs) | The eleven operator-confirmed fire-mode predictions, the modes each weapon stores, attachment gating with reset to the loadout default, selected-mode rates in shot spacing, TTK and spray, Match Trigger effects only in semi-auto, no single-fire hip or ADS bloom on the L63-bound rows, burst weapons without a burst pause, and share links carrying both modes. |
| [optic-costs.test.mjs](../scripts/optic-costs.test.mjs) | Each weapon's optic categories and point costs equal the latest Frosty optic mapping. |
| [required-data.test.mjs](../scripts/required-data.test.mjs) | Missing/non-finite source fields, strict callers, and non-blocking browser reporting with independent stats preserved. |
| [runtime-syntax.test.mjs](../scripts/runtime-syntax.test.mjs) | UI and simulation modules parse. This does not execute a browser. |
| [page-load.test.mjs](../scripts/page-load.test.mjs) | The page starts in headless Chrome from a comparison link: no uncaught error, both weapons shown, weapon list drawn. Other hosts are blocked, so a run is not counted as a visit. |
| [recoil.test.mjs](../scripts/recoil.test.mjs) | Analytic recovery, timed delivery, overlapping impulses, clock reset/burst pauses, compensation, aim-state factors, and deterministic seeds. Attachment tests also cover Smooth duration and receiver composition without base mutation. |
| [live-fire.test.mjs](../scripts/live-fire.test.mjs) | The live stepper reproduces the batch recoil path and spread sequence shot for shot under a held trigger, trigger-mode gating (auto, single, burst), magazine and reload, settling after release, the sensitivity conversion constants, and the pellet cone around each shell of a pellet load. |
| [recoil-gestures.test.mjs](../scripts/recoil-gestures.test.mjs) | Desktop modifier-click redraw and Soldier aim, drag/cancel exclusions, and the Angle Plot origin. |
| [recoil-touch.test.mjs](../scripts/recoil-touch.test.mjs) | Touch/responsive gating, one-tap aim, inline scrolling, expanded gesture interruption and repeated use, focus/close restoration, short-landscape sizing, centroid anchoring and view-only reset. DOM boundaries are mocked; these tests do not verify a real browser or phone. |
| [share-state.test.mjs](../scripts/share-state.test.mjs) | Distance round trips, legacy defaults, every shared-rail option with indexed/legacy tokens, weapon-specific attachment validation, comparison links carrying up to four weapons (with `cmp=1` links staying two-weapon), and the TTK sprint-recovery option. |
| [source-arrays.test.mjs](../scripts/source-arrays.test.mjs) | Exact row order/precision, hip/shotgun indexing, moving/ADS arrays and composition boundaries. |
| [spread-bar-scale.test.mjs](../scripts/spread-bar-scale.test.mjs) | Default and valid single-attachment spread outputs fit the shared axis across aim/stance contexts. |
| [spread-distribution.test.mjs](../scripts/spread-distribution.test.mjs) | Source exponents by aim/stance, uniform-area sampling, the Interdictor exception, and deterministic output. |
| [target-geometry.test.mjs](../scripts/target-geometry.test.mjs) | Target coordinate/geometry and impact-summary behavior. |
| [target-stats.test.mjs](../scripts/target-stats.test.mjs) | Uncapped impact totals, per-pellet scoring (and no scoring from unsampled shells), and missing-image presentation. |

Tests protect the declared implementation and reviewed data decisions. They do not
independently validate native game arithmetic, every possible attachment combination,
real hitboxes, or visual correctness. Additional completion messages printed by individual files do not count as tests.

The four attachment-generator `--check` commands are listed in
[maintenance](../MAINTENANCE.md#regenerate-attachment-modifiers). They need the
local Frosty export and are separate from normal CI. They compare source-derived
fields with the catalog; they do not establish native runtime behavior.

## Reference and research checks

`python scripts/frosty-attachment-tooltips.test.py` checks descriptor ambiguity,
optic grouping, and the approved panel-text path. It verifies source/image guards,
preserves original UI pointers, and prevents panel text from filling peer choices.
Full tooltip regeneration needs the local Frosty export, AAM XML and saved captures;
see the [regeneration commands](https://github.com/raymdl/BF6-Frosty-Research/blob/main/docs/frosty/UI_TEXT.md#regeneration-and-verification).

Validate the screenshot-backed attachment audit separately:

```sh
node reference-data/attachment-audit/validate-reference.mjs
```

It checks reference structure, source identity/status and derived counts, not the
physical correctness of every observed panel or existence of all ignored images.
Workbook generation and ammo-stat rule checking in that package are ad-hoc tools,
not the runtime or CI.

`python scripts/frosty-ebx-decode.test.py` keeps provisional nested layouts visible
to consumers of decoded EBX: nested and inherited layouts, struct and boxed arrays
(empty, populated and count-checked), zero and missing values kept distinct from
null, unresolved payloads, types and references left explicit, and bounded boxed
strings and recursion.

`scripts/frosty-configuration.test.py` checks research scalar conversion behavior:

```sh
python scripts/frosty-configuration.test.py
```

Full configuration, modifier, recoil-model and shotgun investigations can require
original local exports, metadata, captures or generated inputs. Use each tool's documented arguments and the [source workflow](DATA_SOURCES.md).
Keep local research dependencies out of normal validation.

## Manual UI verification

Inject a missing RPM, recoil group, spread bounds or hit-zone record into a local
browser response. Confirm the data-error notification, details, Escape and dismissal.
Affected output must show unavailable without NaN/undefined text or blocking another
weapon. With valid data, no notification should appear.


Serve the live root on port 5174. Check representative widths around 1440, 1000,
720 and 390 pixels: no horizontal page overflow, readable stat groups, resizing
charts and practical touch targets. Check loadout open/close, focus loop, Escape,
focus restoration, associated labels and pressed/selected ARIA state.

Exercise a four-weapon comparison (Add Weapon, Remove, Swap, Copy), combined slots, a normal rifle, burst configuration,
a pellet shotgun and slug override, plus a timing/assumption exception. Check damage/
BTK/TTK options, recoil aim/stance/platform/control, both views, reroll, layers, target
aiming/pan/zero and impact disclosure. Confirm lazy target-image loading on tab, shared-link, and popout entry, and
check the missing-image behavior.

For compatibility changes, select a PP-19 grip, switch to the 53-round magazine,
and verify the grip clears, its menu disables, and its points/effects disappear.
Switch back and check that choices return. Check a restricted magazine ergonomic
on AK-205, RPK-74M or RPKM. KORD and KTS100 must each have one Laser / Light menu;
switching devices must replace the selection, including restored older links.

Test link restore (including a legacy target link), Copy/Save Image and failure
feedback, panel collapse/resize, popout independence and all four historical links.
PNG capture should keep loadout identity and restore the original overview state.

On a touch-capable phone/tablet (including portrait, short landscape, and a larger
landscape tablet up to 1440 CSS pixels wide), check Redraw in both plot views,
one-tap Set aim and its cancellation, and normal page scrolling over the inline
plot. Expand, pinch around an off-center midpoint, pan with two fingers, add/lift
a third finger, interrupt a gesture, rotate/resize, and repeat. Aim and sample
must stay unchanged except for Redraw or a completed armed tap. Confirm view-only
Reset view, slider fallback, Close and Escape, focus trapping/restoration, and no
page overflow. Also check a narrow mouse-only viewport, a hybrid touch/mouse
device, and the existing desktop modifier gestures and keyboard shortcuts.

No script covers the sidebar, the dialog, the touch tooltip or the control styling
below; `runtime-syntax.test.mjs` only checks that the modules parse. Check these in a
browser after a change to `ui/app.js`, `ui/styles.css` or `index.html`.

- **Pinned sidebar rows.** Add four weapons, choose one in each, and scroll the sidebar
  slowly down and back. A weapon's header must pin at the top as soon as it scrolls under
  the rows above it. Its chosen weapon's name must join the header only once its lit entry
  in the weapon list (or the folded summary) has scrolled under, so the name is never on
  screen twice and nothing jumps at the hand-over. The bottom stack must mirror this for
  weapons below the fold, chosen weapon's row first and then its header. Tapping a pinned
  row must scroll to that weapon, and a stack must disappear when it has no rows. Repeat
  with some weapons folded, one weapon unchosen, and after removing a weapon.
- **Phone loadout dialog.** At about 390 pixels, choose a weapon in the dialog: it must
  close and the stats must show. Reopen it, change an attachment, and close it with **Done**;
  the close button and Escape must also close it, with focus back on the Loadout button.
  At desktop width, **Expand** must stay open after a weapon choice.
- **Attachment placeholder.** Before any weapon is chosen, the attachment section (sidebar
  and dialog) must read "Attachments appear once a weapon is chosen" with no menus. The
  empty page must name the Loadout button on a narrow screen and the sidebar on a wide one.
- **Touch tooltip.** On a touch device, press and hold a toggle, chart mode, lock,
  attribute bar and weapon button for about half a second: the bubble must show and the
  control must not fire. A plain tap must still work the control, a tap anywhere must close
  the bubble, and inputs, selects and links must keep their own press.
- **Switches and groups.** DMG, BTK and TTK must look like one joined group with solid gold
  on the chosen one. +ADS, +REC, +VEL, Scatter, Spray, Recoil Path, Cone and Bubbles must show
  an outlined gold state when on and solid gold must never appear on them.
- **Chart bands.** With four weapons of different limb multipliers, in Damage, BTK and TTK,
  every chest-to-limb band must be faint, drawn under all the lines, with the lines and
  the hover read-out readable. Muted text must stay legible on the panel background.

## Documentation verification and test discipline

For documentation-only changes, check relative paths/anchors, source pointers,
array inventory against live JSON, exact table values and representative formula
examples. Validate Mermaid syntax where tooling is available and inspect changed
visual assets. Preserve archived text and identify links to unavailable local evidence.
Report link checks separately from browser checks and in-game validation.

Add tests for distinct behavioral regressions. Avoid duplicating formulas,
asserting source-text spelling, or repeating equivalent parameter and schema
cases. Add permanent documentation or browser-test infrastructure only for an
identified maintenance need.
