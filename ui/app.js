import { createDataErrorNotice } from './data-errors.js';
import { requireNumber, setDataErrorReporter, invalidData } from '../sim/required-data.js';
import { formatMilliseconds, formatMovementMultiplier } from './format.js';
import { renderAttachmentSection, attachStyledMenu } from './loadout.js';
import { targetImpactStatsHtml } from './target-stats.js';
import { bindRecoilTouchControls } from './recoil-touch.js';
import { createFiringRange, rangeImpactZones, RANGE_ZONE_COLORS, RANGE_ZONE_LEGEND, RANGE_MISS_COLOR } from './firing-range.js';
import { fireModeConfiguration, selectedFireMode } from '../sim/fire-modes.js';
import { degreesPerCount, hipfireDegreesPerCount, cmPer360, SENS_DEFAULTS } from '../sim/sensitivity.js';
import {
  setSimContext, mulberry32, whash,
  recoilGroup, baseRecoilGroup, recoilAmount, recoilVariation,
  selectedRecoilAmountFor, selectedRecoilAmountBeforePlatformFor, selectedRecoilVariationFor,
  spreadBounds, spreadDynamics, weaponRpm, validateWeaponSimulation, sampleSpreadRadius, samplePellets, selectedSpreadIncFor, effectiveSpreadMax, SPREAD_BAR_SCALE,
  simulateSpread, shotIntervalAfter, genRecoilPts,
} from '../sim/core.js';
import { setAttachmentContext, applyAttachments, applyBareWeapon, attachmentContributions, floorStatDisplay, wLabel, applyDeployedState, hasDeployable } from '../sim/applyAttachments.js';
import { captureView, captureFilename } from './capture.js';
import { renderDropBox, importScreenshot, importDialogOpen, imageFromClipboard } from './screenshot-import.js';
import { damageAtRange, damagePerShotAtRange, bulletsToKillAtRange, zoneMultiplierForWeapon, resolveHitMultipliers } from '../sim/damage.js';
import * as Loadout from '../sim/loadout.js';
import { createShareCodec, TARGET_DEFAULT_DISTANCE } from '../sim/share-state.js';
import { drawTarget, targetAimOffset, targetFrame, targetMarkerRadius, whenTargetImageReady } from '../sim/target.js';
import { flightTimeAtDistance, isProjectileModel, zeroRelativeVerticalOffset } from '../sim/ballistics.js';

import { createWeaponAttributeModel } from '../sim/weapon-attributes.js';
import { renderWeaponAttributes } from './weapon-attributes.js';
import { renderSoldierClass } from './soldier-class.js';
import { showBuildCard } from './build-card.js';

// ── DATA FETCH ────────────────────────────────────────────────────────────────

async function fetchJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r;
}

const reportDataError = createDataErrorNotice();
setDataErrorReporter(reportDataError);

// Footer data label: the last build on which every generator check passed, as frosty-check-all.py
// --stamp records it. The page's own text stays if the file cannot be read.
fetchJson('./data/provenance/data-status.json').then(r => r.json()).then(({ allChecksPassed: passed }) => {
  const label = document.getElementById('footer-data-status');
  const [y, m, d] = (passed?.verifiedOn ?? '').split('-').map(Number);
  if (!label || !passed?.build || !d) return;
  const month = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][m - 1];
  label.textContent = `Frosty v${passed.build} (reviewed ${String(d).padStart(2, '0')} ${month} ${y})`;
}).catch(() => {});

let _weaponAttributes;
let W, _recoilDecay, _balance, _atts, _ammo, _ballistics, _hitZones, _attachmentTooltips, _sightPreviews;
try {
  [W, _recoilDecay, _balance, _atts, _ammo, _ballistics, _hitZones, _attachmentTooltips, _weaponAttributes, _sightPreviews] = await Promise.all([
    fetchJson('./data/weapons.json').then(r => r.json()),
    fetchJson('./data/recoil_decay.json').then(r => r.json()),
    fetchJson('./data/balance_tables.json').then(r => r.json()),
    fetchJson('./data/attachments.json').then(r => r.json()),
    fetchJson('./data/ammo.json').then(r => r.json()),
    fetchJson('./data/ballistics.json').then(r => r.json()),
    fetchJson('./data/hit_zones.json').then(r => r.json()),
    fetchJson('./data/attachment-tooltips.json').then(r => r.json()),
    fetchJson('./data/weapon_attributes.json').then(r => r.json()),
    // The sight drawings are an extra: the page works without their list.
    fetchJson('./data/sight-previews.json').then(r => r.json()).catch(() => null),
  ]);
  for (const weapon of W) {
    validateWeaponSimulation(weapon);
    requireNumber(_balance.RECOIL_MULT?.[weapon.id], `${weapon.id} RECOIL_MULT`);
    const ammo = _ammo.WEAPON_AMMO?.[weapon.id];
    if (!ammo?.ammo || !Object.hasOwn(ammo.ammo, ammo.def)) invalidData(`Missing or invalid ${weapon.id} ammo data`);
    resolveHitMultipliers(weapon.id, null, { HIT_ZONES: _hitZones });
    for (const id of Object.keys(ammo?.ammo ?? {})) resolveHitMultipliers(weapon.id, { id }, { HIT_ZONES: _hitZones });
    // The blueprint firing-dispersion angle: the pellet cone the sprays sample.
    const dispersion = _weaponAttributes.shotgunDispersion?.[weapon.id];
    if (dispersion != null) weapon.pelletDispersion = requireNumber(dispersion, `${weapon.id} shotgunDispersion`);
  }
} catch (err) {
  reportDataError(new Error(`Failed to load weapon data: ${err.message}`));
  throw err;
}

const { RECOIL_DEC, RECOIL_DEC_TEXP, RECOIL_DEC_EXP } = _recoilDecay;
const { RECOIL_MULT, HIP_SPREAD_TABLE, HIP_SPREAD_BASE_INDEX, HIP_SPREAD_BASE_INDEX_OVERRIDES,
        COLLATERAL_MULT_OVERRIDE,
        MOVING_ACC_TIERS,
        ADS_SPD_TIERS, ADS_MOVE_TIERS,
        DRAW_TIME_TABLES } = _balance;

const { SIGHTS, MUZZLES, BARRELS, GRIPS, LASERS, LIGHTS, ERGOS, ACCESSORIES,
        WEAPON_ATTS, WEAPON_ERGO, WEAPON_ACCESSORY, WEAPON_MAG } = _atts;
const { AMMO, WEAPON_AMMO } = _ammo;

const LOADOUT_DATA = {
  SIGHTS, MUZZLES, BARRELS, GRIPS, LASERS, LIGHTS, ERGOS, ACCESSORIES,
  WEAPON_ATTS, WEAPON_ERGO, WEAPON_ACCESSORY, WEAPON_MAG,
  AMMO, WEAPON_AMMO, WEAPON_ATTS,
  ATTACHMENT_TOOLTIPS: _attachmentTooltips,
  SIGHT_PREVIEWS: _sightPreviews,
  GAME_BUGS: _atts.GAME_BUGS ?? [],
};

const calculateWeaponAttributes = createWeaponAttributeModel({ balance: _balance, catalogs: LOADOUT_DATA, attributes: _weaponAttributes });

const byId = items => Object.fromEntries(items.map(a => [a.id, a]));

// Build by-id maps once for attachment lookups in UI breakdowns
const ATT_BY_ID = {
  SIGHTS:  byId(SIGHTS),
  MUZZLES: byId(MUZZLES),
  BARRELS: byId(BARRELS),
  GRIPS:   byId(GRIPS),
  LASERS:  byId(LASERS),
  LIGHTS:  byId(LIGHTS),
  AMMO:    byId(AMMO),
  ERGOS:   byId(ERGOS),
  ACCESSORIES: byId(ACCESSORIES),
};

// ── CONSTANTS ─────────────────────────────────────────────────────────────────

const CLASSES = ['Assault Rifle', 'Carbine', 'SMG', 'LMG', 'DMR', 'Sniper Rifle', 'Shotgun', 'Sidearm'];
const CLASS_SHORT = {
  'Assault Rifle': 'AR', 'Carbine': 'Carbine', 'SMG': 'SMG',
  'LMG': 'LMG', 'DMR': 'DMR', 'Sniper Rifle': 'Sniper', 'Shotgun': 'Shotgun', 'Sidearm': 'Pistol',
};

const RECOIL_SCALE_DEFAULT = 7;
const RECOIL_SCALE_MIN = 2;
const RECOIL_SCALE_MAX = 10;
const RECOIL_SCALE_STEP = 0.5;
const RECOIL_PAN_STEP = 0.5;
// The target view frames the soldier and the projected pattern together. The
// figure fills most of the plot at close range and shrinks only as far as it
// must to keep a long-range pattern in shot, so the growing spread is legible
// against a body that stays recognizable.
const TARGET_FRAME_FILL = 0.72;
const TARGET_FRAME_MIN_FILL = 0.22;
// Target-view zoom is expressed as real optic magnification. A 1x sight is
// taken to show this much field, so every step on the ladder frames the
// soldier the way that scope would in game. Battlefield 6 states field of
// view horizontally, so this is a horizontal angle and the vertical field the
// plot actually needs is derived from the display's aspect ratio.
const ADS_1X_HFOV_DEG = 103;
// The in-game optic ladder, extended past both ends so the plot can pull back
// for a whole long-range pattern or push in past any real scope.
const SCOPE_MAGNIFICATIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 8, 10, 12, 16, 20, 30, 40];
const TARGET_DISTANCE_MIN = 5;
const TARGET_DISTANCE_MAX = 300;
const TARGET_DEFAULT_MAGNIFICATION = 2.5;
const TARGET_DEFAULT_Y_MIN_M = -1.5;
const TARGET_DEFAULT_Y_MAX_M = 2.5;
const TARGET_DEFAULT_CENTER_Y_CM = ((TARGET_DEFAULT_Y_MIN_M + TARGET_DEFAULT_Y_MAX_M) / 2) * 100;
const PLOT_PAD = { l: 28, r: 8, t: 8, b: 18 };
const CLOUD_RUNS = 10;
// Ceiling for the Spread Min → Eff. Max bar, in degrees. One axis for every
// aim state and stance, so the bar lengths stay comparable across the whole
// app. The full source hip table reaches 11.303° in the single-attachment
// corpus. scripts/spread-bar-scale.test.mjs checks that the axis contains it.
const RECOIL_BAR_SCALE = 3;
// Controller recoil amount factor, from the game data so a balance change updates it.
const CONSOLE_RECOIL_MULT = requireNumber(_balance.CONSOLE_RECOIL_MULT, 'CONSOLE_RECOIL_MULT');

// Keep raw timing-derived RPM for calculations; display it as the stat screen does.
function formatInGameRpm(value) {
  if (value == null) return '—';
  const raw = Number(value);
  if (!Number.isFinite(raw)) return value;
  return floorStatDisplay(raw);
}

// ── APP STATE ─────────────────────────────────────────────────────────────────

// Up to four weapons compare at once; each keeps its colour everywhere it shows.
const MAX_SLOTS = 4;
const SLOT_COLORS = ['#c9a227', '#4d94d0', '#de78a6', '#3fbfae'];
const SLOT_CSS_VARS = ['--accent', '--accent2', '--accent3', '--accent4'];
/** The chest-to-limb bands' opacity: faint enough that four bands stay apart and the lines stay on top. */
const BAND_ALPHA = 0.08;
/** Chart.js draws higher `order` first, so this puts every band under every line. */
const BAND_ORDER = 1;
/** A slot colour with an alpha channel, for bands, fills and faded lines. */
function slotRgba(index, alpha) {
  const hex = SLOT_COLORS[index];
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${alpha})`;
}
function blankSlot() {
  return { cls: 'Assault Rifle', weapon: null, atts: Loadout.blankAtts(), soldier: null, locked: {}, savedName: null, folded: false };
}

const state = {
  // On the Firing Range the compare loadout is put aside: `comparing` turns
  // off and `comparingHeld` remembers to turn it back on when the view changes.
  comparingHeld: false,
  // `locked` maps an attachment slot to the choice it is locked at; those
  // choices come along to every weapon that can take them.
  slots: Array.from({ length: MAX_SLOTS }, blankSlot),
  comparing: false,
  // How many weapons a comparison shows, Weapon 1 included (2 to MAX_SLOTS).
  slotCount: 2,
  // Panels fold away so the page can be sized for a screenshot without giving
  // up canvas space.
  collapsed: { overview: false, charts: false, recoil: false },
  chart: { mode: 'dmg', btkHS: 0, showAds: false, showRec: false, showVel: false },
  recoil: {
    aim: 'ads', stance: 'stand',
    view: 'angle', distance: TARGET_DEFAULT_DISTANCE, targetAim: 'chest', customAim: { x: 0, y: 0 }, zeroDistance: 100,
    // The target view has room for one stats block at a time, so it swaps
    // between the impact breakdown and the recoil/spread readout.
    targetStatsTab: 'impact',
    layers: { scatter: true, spray: true, path: false, spread: false, cone: false },
    // Scatter is far too noisy over a soldier, so each view keeps its own
    // overlay choices and its own sensible starting point.
    savedLayers: {
      angle: { scatter: true, spray: true, path: false, spread: false, cone: false },
      target: { scatter: false, spray: true, path: false, spread: false, cone: false },
      range: { scatter: false, spray: true, path: false, spread: false, cone: false },
    },
    platform: 'pc',
    spreadPreset: 'growth',
    // Transient: whether the custom shot-list popover is open.
    spreadEditing: false,
    // 0% means no compensation, so the slider is the whole control.
    compensationLevel: 0,
    refSeed: 0,
    scaleH: RECOIL_SCALE_DEFAULT, panX: 0, panY: 0,
    crosshair: true,
    // Target zoom follows the primary slot's sight. An explicit zoom holds only
    // while the sight it was set on (magnificationSight) stays equipped; without
    // a sight it starts at 2.5× and null is the automatic-fit sentinel.
    magnification: 2.5, magnificationSight: null, distancePanX: 0, distancePanY: 0,
  },
};

/** The slots on show: Weapon 1 alone, or every weapon in the comparison. */
function shownSlots() {
  return state.slots.slice(0, state.comparing ? state.slotCount : 1);
}
/** Each shown slot's build, null where the slot has no weapon; the index is the slot's. */
function shownBuilds(build = selectedWeaponBuild) {
  return shownSlots().map(slot => build(slot));
}

const ASSUMED_STATS_NOTE = '* Estimated stats until full datamined values are available';

function weaponDisplayLabel(w) {
  const label = wLabel(w);
  if (!w?.estimated) return label;
  const name = w.name ?? label;
  const suffix = label.startsWith(name) ? label.slice(name.length) : '';
  return `${name}*${suffix}`;
}

/** Heading HTML for a stats card: the weapon's name with its attachments beneath. */
function loadoutHeadingHtml(w) {
  const label = weaponDisplayLabel(w);
  const name = chartWeaponDisplayLabel(w);
  const atts = label.startsWith(name + ' (') && label.endsWith(')') ? label.slice(name.length + 2, -1) : '';
  return `${name}${atts ? `<span class="loadout-atts">${atts}</span>` : ''}`;
}
function chartWeaponDisplayLabel(w) {
  const name = w?.name ?? wLabel(w);
  return w?.estimated ? `${name}*` : name;
}

function weaponAriaLabel(w) {
  const label = weaponDisplayLabel(w);
  return w?.estimated ? `${label} Estimated weapon` : label;
}

let dmgChart = null;
// The chart's one read-out: each weapon's line for a range, in the chart's mode
// (set by renderChart), and the range under the pointer on the chart or table.
let chartReadout = null;
let hoverRange = null;
// Held so the observer is not collected while it still has an observation.
let plotResizeObserver = null;
let recoilTouchControls = null;
let firingRange = null;

/** Soldier Target and Firing Range share the projected-target geometry. */
function isTargetGeometry() {
  return state.recoil.view === 'target' || state.recoil.view === 'range';
}

// ── SIM CONTEXT INIT ──────────────────────────────────────────────────────────

setSimContext({
  aimState: 'ads', stanceState: 'stand',
  RECOIL_DEC, RECOIL_DEC_EXP, RECOIL_DEC_TEXP,
  compensationFn: selectedCompensationLevel,
  platformRecoilMultFn: selectedPlatformRecoilMult,
});
setAttachmentContext({
  SIGHTS, MUZZLES, BARRELS, GRIPS, LASERS, LIGHTS, ERGOS, WEAPON_MAG, WEAPON_ERGO,
  AMMO, WEAPON_AMMO, WEAPON_ATTS,
  RECOIL_MULT, HIP_SPREAD_TABLE, HIP_SPREAD_BASE_INDEX, HIP_SPREAD_BASE_INDEX_OVERRIDES,
  COLLATERAL_MULT_OVERRIDE, HIT_ZONES: _hitZones,
  MOVING_ACC_TIERS,
  ADS_SPD_TIERS, ADS_MOVE_TIERS,
  DRAW_TIME_TABLES, SOLDIER_EFFECTS: _balance.SOLDIER_EFFECTS,
  RELOAD_SPEED_MULTIPLIERS: _balance.RELOAD_SPEED_MULTIPLIERS,
  VELOCITY_LADDER: _balance.VELOCITY_LADDER,
  HEALTH_REGEN_DELAY_S: _balance.HEALTH_REGEN_DELAY_S,
});

// ── DAMAGE HELPERS ────────────────────────────────────────────────────────────

function getDmg(weapon, range) {
  return damageAtRange(weapon, range);
}
function limbMult(weapon) {
  return zoneMultiplierForWeapon(weapon, 'limb');
}
// Bullets to kill with `headshots` headshots and every remaining hit on a non-head
// zone with damage multiplier `zoneMult` (1 = chest, weapon's limb mult = arms/legs).
// Hit order is irrelevant — damage is additive.
function getBTKWithHits(weapon, range, headshots = 0, zoneMult = 1) {
  return bulletsToKillAtRange(weapon, range, { headshots, bodyMultiplier: zoneMult });
}
function getTTK(weapon, btk) {
  if (!Number.isFinite(weapon.rpm) || weapon.rpm <= 0 || btk == null || !Number.isFinite(btk)) return null;
  let ms = 0;
  for (let i = 1; i < btk; i++) ms += shotIntervalAfter(weapon, i) * 1000;
  return Math.round(ms);
}
function projectileModelFor(weapon, atts) {
  const selection = _ballistics.weapons?.[weapon?.id];
  const projectile = _ballistics.projectiles?.[weapon?._projectileRoute
    ?? (atts?.ammo ? selection?.ammo?.[atts.ammo] : selection?.base)];
  const model = {
    velocityMps: Number.isFinite(weapon?._projectileVelocityMps) ? weapon._projectileVelocityMps
      : weapon?.bulletVel,
    dragPerMeter: projectile?.dragPerMeter,
    gravityMps2: projectile?.gravityMps2,
  };
  return isProjectileModel(model) ? model : null;
}
/**
 * A slot's attachments with its soldier class and training path, for the
 * simulation. The class stays off `slot.atts` so saved loadouts and attachment
 * codes hold the weapon build only.
 */
function slotAtts(slot) {
  return slot.soldier ? { ...slot.atts, soldier: slot.soldier } : slot.atts;
}
const selectedBuildCache = new WeakMap();
function selectedWeaponBuild(slot) {
  if (!slot?.weapon) return null;
  const key = JSON.stringify(slotAtts(slot));
  const cached = selectedBuildCache.get(slot);
  if (cached?.weapon === slot.weapon && cached.key === key) return cached.build;
  const build = applyAttachments(slot.weapon, slotAtts(slot));
  const projectileModel = projectileModelFor(build, slot.atts);
  if (projectileModel) build._projectileModel = projectileModel;
  selectedBuildCache.set(slot, { weapon: slot.weapon, key, build });
  return build;
}
/**
 * The build the recoil and spread simulation uses: the selected build, with its
 * bipod or grip pod deployed in the Mounted stance. The stats and attribute
 * panels keep the undeployed build, as the game's stat screen does.
 */
function selectedSimBuild(slot) {
  const build = selectedWeaponBuild(slot);
  return build && state.recoil.stance === 'mount' ? applyDeployedState(build) : build;
}
function isZeroableWeapon(weapon) {
  return weapon?.cls === 'DMR' || weapon?.cls === 'Sniper Rifle';
}
function zeroDistanceFor(weapon) {
  if (!isZeroableWeapon(weapon)) return null;
  // A weapon whose zeroing is locked in game (data fixedZero) ignores the selector.
  return Number.isFinite(weapon.fixedZero) ? weapon.fixedZero : state.recoil.zeroDistance;
}
const targetDropCache = new Map();
function targetVerticalOffsetMeters(weapon) {
  const model = weapon?._projectileModel;
  if (!model) return 0;
  const zeroDistance = zeroDistanceFor(weapon);
  const key = [weapon.id, model.velocityMps, model.dragPerMeter, model.gravityMps2, state.recoil.distance, zeroDistance ?? 'bore'].join('|');
  if (targetDropCache.has(key)) return targetDropCache.get(key);
  const value = zeroRelativeVerticalOffset(model, state.recoil.distance, zeroDistance);
  const resolved = Number.isFinite(value) ? value : null;
  targetDropCache.set(key, resolved);
  return resolved;
}
function fmtTTK(ms) {
  return !Number.isFinite(ms) ? '—' : ms === 0 ? '0ms' : ms + 'ms';
}
function maxRange(weapons) {
  const cls = weapons.filter(Boolean).map(w => w.cls);
  return cls.includes('Sniper Rifle') ? 200 : 90;
}
function chartXAxis(maxRangeMeters) {
  const step = maxRangeMeters === 200 ? 25 : 10;
  return {
    ticks: { color: '#7a8a8a' },
    grid: { color: 'rgba(40,48,48,0.6)' },
    afterBuildTicks: scale => {
      scale.ticks = scale.ticks.filter(t => {
        const label = Number(scale.getLabelForValue(t.value));
        return Number.isFinite(label) && label % step === 0;
      });
    },
  };
}
function damageYMax(weapons) {
  const cls = weapons.filter(Boolean).map(w => w.cls);
  if (cls.some(c => c === 'Sniper Rifle' || c === 'Shotgun')) return 105;
  if (cls.includes('DMR')) return 70;
  return 40;
}
function btkRanges(weapons) {
  const cls = weapons.filter(Boolean).map(w => w.cls);
  if (cls.includes('Sniper Rifle')) return [0, 25, 50, 100, 150, 200, 250];
  if (cls.includes('DMR'))          return [0, 15, 30, 50, 75, 100];
  if (cls.every(c => c === 'Shotgun')) return [0, 5, 10, 15, 20, 25, 30];
  if (cls.includes('Shotgun'))      return [0, 5, 10, 15, 20, 25, 30, 50, 75];
  return [0, 10, 20, 30, 40, 50, 60, 70, 80];
}

// ── LOADOUT HELPERS ───────────────────────────────────────────────────────────

function resetAttsForWeapon(atts, weapon) {
  Loadout.resetAttsForWeapon(atts, weapon, LOADOUT_DATA);
}
function defaultAttsForWeapon(weapon) {
  const atts = Loadout.blankAtts();
  resetAttsForWeapon(atts, weapon);
  return atts;
}
const shareCodec = createShareCodec({
  SIGHTS, MUZZLES, BARRELS, GRIPS, LASERS, LIGHTS, AMMO, ERGOS, ACCESSORIES,
  WEAPON_MAG, WEAPON_ERGO, WEAPON_ACCESSORY, WEAPON_ATTS, WEAPON_AMMO,
  defaultAttsForWeapon,
});
const defaultAppliedWeaponCache = new Map();
function defaultAppliedWeapon(weapon) {
  if (!weapon) return null;
  let cached = defaultAppliedWeaponCache.get(weapon.id);
  if (!cached) {
    cached = applyAttachments(weapon, defaultAttsForWeapon(weapon));
    defaultAppliedWeaponCache.set(weapon.id, cached);
  }
  return cached;
}
const bareAppliedWeaponCache = new Map();
function bareAppliedWeapon(weapon) {
  if (!weapon) return null;
  let cached = bareAppliedWeaponCache.get(weapon.id);
  if (!cached) {
    cached = applyBareWeapon(weapon, defaultAttsForWeapon(weapon));
    bareAppliedWeaponCache.set(weapon.id, cached);
  }
  return cached;
}

// ── COMPENSATION ──────────────────────────────────────────────────────────────

function selectedCompensationLevel() {
  return state.recoil.compensationLevel;
}
function selectedPlatformRecoilMult() {
  return state.recoil.platform === 'console' ? CONSOLE_RECOIL_MULT : 1;
}

// ── URL STATE (SHARE / PERSIST) ─────────────────────────────────────────────────
// The full loadout + analysis view is encoded into the location hash so it can be
// shared (Discord) and survives reloads. Only non-default values are written, so a
// single-weapon URL stays short. View-only state (zoom, pan, overlay layers, random
// reference seed) is intentionally excluded.

let _restoringUrl = false;
let _urlSyncTimer = null;

// Attachments are encoded as <key><catalogIndex> tokens (e.g. "M5B3K2"), and only
// slots that differ from the weapon's default are written — keeping share URLs short.
// Keys: S sight, M muzzle, B barrel, G grip, A ammo, E ergo, K mag, T light,
// L laser, O optic accessory; R/H = a grip/light occupying a combined laser slot (VZ.61, sidearms).
// NOTE: this relies on the catalog arrays being append-only (never reorder/remove
// existing entries) so previously shared links keep resolving to the same item.
/** Slopfield 6 with Weapon 1 and its attachments in the address, in the share-link format. */
function slopfieldUrl() {
  const hash = shareCodec.encodeState({ slots: [state.slots[0]], comparing: false, chart: { mode: 'dmg' },
    recoil: { aim: 'ads', stance: 'stand', platform: 'pc', compensationLevel: 0 } });
  return `https://slopfield-6.fly.dev/${hash ? `#${hash}` : ''}`;
}
function encodeState() {
  // A compare loadout held aside by the range still belongs in the link.
  return shareCodec.encodeState(state.comparingHeld ? { ...state, comparing: true } : state, selectedRecoilShotCount);
}

function syncUrl() {
  if (_restoringUrl) return;
  const qs = encodeState();
  const newHash = qs ? '#' + qs : '';
  if ((location.hash || '') === newHash) return;
  history.replaceState(null, '', newHash || location.pathname + location.search);
}

function scheduleUrlSync() {
  if (_restoringUrl) return;
  clearTimeout(_urlSyncTimer);
  _urlSyncTimer = setTimeout(syncUrl, 200);
}

const COLLAPSE_PANELS = { overview: 'overviewPanel', charts: 'chartsPanel', recoil: 'recoilPanel' };

function applyCollapseToDom() {
  Object.entries(COLLAPSE_PANELS).forEach(([key, id]) => {
    const panel = document.getElementById(id);
    const on = !!state.collapsed[key];
    panel?.classList.toggle('is-collapsed', on);
    const toggle = document.querySelector(`.panel-toggle[data-collapse="${key}"]`);
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(!on));
      // The caret alone does not say what it does, so the label carries it.
      const what = toggle.dataset.collapseLabel ?? 'this section';
      const action = `${on ? 'Expand' : 'Collapse'} ${what}`;
      toggle.title = action;
      toggle.setAttribute('aria-label', action);
    }
  });
}
function setPanelCollapsed(key, collapsed) {
  if (!(key in state.collapsed)) return;
  state.collapsed[key] = collapsed;
  applyCollapseToDom();
  scheduleUrlSync();
  // Chart.js sizes to a hidden box as zero, so it needs a nudge on reveal.
  if (!collapsed) {
    if (key === 'charts') { renderChart(); renderBTK(); }
    if (key === 'recoil') {
      renderRecoil();
      if (isTargetGeometry()) requestTargetImage();
    }
    if (key === 'overview') renderOverview();
  }
}

function applyChartStateToDom() {
  const { mode, btkHS, showAds, showRec, showVel } = state.chart;
  const press = (id, on) => {
    const el = document.getElementById(id);
    el.classList.toggle('on', on);
    el.setAttribute('aria-pressed', String(on));
  };
  press('modeDmg', mode === 'dmg');
  press('modeBtk', mode === 'btk');
  press('modeTtk', mode === 'ttk');
  const isTtk = mode === 'ttk';
  const adsBtn = document.getElementById('adsToggleBtn');
  adsBtn.style.display = isTtk ? '' : 'none';
  adsBtn.classList.toggle('on', isTtk && showAds);
  adsBtn.setAttribute('aria-pressed', String(isTtk && showAds));
  const recBtn = document.getElementById('recToggleBtn');
  recBtn.style.display = isTtk ? '' : 'none';
  recBtn.classList.toggle('on', isTtk && showRec);
  recBtn.setAttribute('aria-pressed', String(isTtk && showRec));
  const velBtn = document.getElementById('velToggleBtn');
  velBtn.style.display = isTtk ? '' : 'none';
  velBtn.classList.toggle('on', isTtk && showVel);
  velBtn.setAttribute('aria-pressed', String(isTtk && showVel));
  const sel = document.getElementById('btkHsSelect');
  sel.style.display = (mode === 'btk' || mode === 'ttk') ? '' : 'none';
  sel.value = btkHS;
}

function restoreFromUrl() {
  const p = shareCodec.restoreFromHash(state, location.hash, W);
  if (!p) return;
  // A link that lands straight in the target view still gets that view's
  // overlay defaults rather than the angle plot's.
  applyViewLayers(state.recoil.view);

  // Reflect the pieces of state that render functions don't set themselves.
  if (state.comparing) setComparing(true);
  setSimContext({ aimState: state.recoil.aim, stanceState: state.recoil.stance });
  const sh = parseInt(p.get('sh'), 10);
  if (Number.isFinite(sh)) {
    const c = Math.max(1, Math.min(100, sh));
    const input = document.getElementById('rcShotCountInput');
    if (input) input.value = c;
  }
  applyChartStateToDom();
  applyCollapseToDom();
}

// ── SIDEBAR ───────────────────────────────────────────────────────────────────

function buildClassFilter(containerId, slotIdx) {
  const cf = document.getElementById(containerId);
  cf.innerHTML = '';
  const activeClass = state.slots[slotIdx].cls;
  CLASSES.forEach(c => {
    const b = document.createElement('button');
    b.className = 'cbtn' + (c === activeClass ? ' on' : '');
    b.type = 'button';
    b.textContent = CLASS_SHORT[c];
    b.title = c;
    b.setAttribute('aria-pressed', String(c === activeClass));
    b.onclick = () => {
      state.slots[slotIdx].cls = c;
      renderSidebar();
    };
    cf.appendChild(b);
  });
}

function buildWeaponList(containerId, slotIdx) {
  const slot = state.slots[slotIdx];
  const el = document.getElementById(containerId);
  el.innerHTML = '';
  const weapons = W.filter(w => w.cls === slot.cls);
  if (!weapons.length) { el.innerHTML = '<div class="no-w">No weapons</div>'; return; }
  weapons.forEach(w => {
    const isActive = w === slot.weapon;
    const b = document.createElement('button');
    b.className = 'wbtn' + (isActive ? ` p${slotIdx + 1}` : '');
    b.type = 'button';
    b.textContent = weaponDisplayLabel(w);
    b.setAttribute('aria-label', weaponAriaLabel(w));
    b.title = w.description ?? '';
    // Beside the list, so the description covers none of the weapons below.
    b.dataset.tipSide = 'right';
    if (w.description) b.setAttribute('aria-description', w.description);
    b.setAttribute('aria-pressed', String(isActive));
    b.onclick = () => {
      slot.weapon = w;
      if (Object.keys(slot.locked).length) {
        Loadout.carryAttsToWeapon(slot.atts, w, LOADOUT_DATA, lockedAsAtts(slot.locked), Object.keys(slot.locked));
      } else resetAttsForWeapon(slot.atts, w);
      slot.savedName = null;
      renderSidebar();
      renderStats();
      closeLoadoutDialogAfterChoice();
    };
    el.appendChild(b);
  });
}

function buildAttachmentSection(containerId, slotIdx) {
  const slot = state.slots[slotIdx];
  // The menus belong to a weapon; before one is chosen the section says so instead
  // of offering nine menus that change nothing.
  if (!slot.weapon) {
    const container = document.getElementById(containerId);
    if (container) container.innerHTML = '<div class="att-placeholder">Attachments appear once a weapon is chosen.</div>';
    return;
  }
  renderAttachmentSection({
    containerId,
    atts: slot.atts,
    weapon: slot.weapon,
    data: LOADOUT_DATA,
    onChange: ({ key }) => {
      slot.savedName = null;
      // A locked slot the user changes is locked at the new choice.
      const lockKey = key === 'rail' ? 'laser' : key;
      if (Object.hasOwn(slot.locked, lockKey)) {
        slot.locked[lockKey] = lockedValue(slot.atts, lockKey);
        saveLocks(slotIdx);
      }
      syncSavedLoadoutRow(slotIdx);
      updateAssumedFootnote();
      renderStats();
    },
    decorate: container => decorateAttachmentSection(container, containerId, slotIdx),
    locks: slot.locked,
    onLockToggle: key => toggleAttachmentLock(slotIdx, key),
    lockHeld: key => lockHeldStatus(slot, key),
  });
}
/** Whether the weapon offers a locked choice (`{ type, id }`), itself or under another name. */
function lockOffered(weapon, key, want) {
  if (!want) return true;
  const railKey = key === 'laser' && Loadout.attachmentSlots(weapon, _atts).rail ? 'rail' : key;
  const record = id => Loadout.catalogRecord(LOADOUT_DATA, want.type, id);
  return Loadout.availableAttachments(weapon, railKey, LOADOUT_DATA).some(a => (a.type ?? key) === want.type
    && (a.id === want.id || Loadout.equivalentAttachments(record(want.id), record(a.id))));
}
/** Whether a locked slot shows its locked choice, and that choice's name for when it does not. */
function lockHeldStatus(slot, key) {
  const want = slot.locked[key];
  const have = lockedValue(slot.atts, key);
  // A device on a combined rail and one in its own slot compare as type and id.
  const norm = v => v == null || v === 'none' ? null : typeof v === 'object' ? { type: v.type, id: v.id } : { type: key, id: v };
  const w = norm(want), h = norm(have);
  // The same attachment under another weapon's name counts as the locked choice.
  const held = (!w && !h) || (!!w && !!h && w.type === h.type && (w.id === h.id
    || Loadout.equivalentAttachments(Loadout.catalogRecord(LOADOUT_DATA, w.type, w.id), Loadout.catalogRecord(LOADOUT_DATA, h.type, h.id))));
  if (held) return { held: true };
  const id = want && typeof want === 'object' ? want.id : want;
  const catalog = { sight: 'SIGHTS', muzzle: 'MUZZLES', barrel: 'BARRELS', grip: 'GRIPS', laser: 'LASERS',
    light: 'LIGHTS', accessory: 'ACCESSORIES', ammo: 'AMMO', ergo: 'ERGOS' };
  let name = id;
  if (key === 'mag') name = Object.values(WEAPON_MAG).map(m => m.mags[id]).find(Boolean)?.name ?? id;
  else if (want && typeof want === 'object') name = ATT_BY_ID[{ grip: 'GRIPS', laser: 'LASERS', light: 'LIGHTS' }[want.type]]?.[id]?.name ?? id;
  else name = ATT_BY_ID[catalog[key]]?.[id]?.name ?? id;
  // A link, a copy or a clash with another attachment can show a different choice on a weapon that does take the locked one.
  return { held: false, name: name ?? 'None', offered: lockOffered(slot.weapon, key, w) };
}

// ── SAVED LOADOUTS AND THE ATTACHMENT LOCK ───────────────────────────────────
// Saved loadouts live in local storage as the same compact tokens share links
// use, so they survive catalog growth the way links do. The lock keeps the
// attachments through a weapon change, dropping only what the new weapon lacks.
const SAVED_LOADOUTS_KEY = 'bf6.savedLoadouts';
const LOCK_ATTS_KEY = Array.from({ length: MAX_SLOTS }, (_, i) => `bf6.lockedAtts${i + 1}`);
const LOCKABLE_KEYS = ['sight', 'muzzle', 'barrel', 'grip', 'laser', 'light', 'accessory', 'ammo', 'mag', 'ergo'];

function readSavedLoadouts() {
  try {
    const list = JSON.parse(localStorage.getItem(SAVED_LOADOUTS_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter(e => e && typeof e.name === 'string' && typeof e.weapon === 'string') : [];
  } catch { return []; }
}
function writeSavedLoadouts(list) {
  try { localStorage.setItem(SAVED_LOADOUTS_KEY, JSON.stringify(list)); } catch { /* storage is optional. */ }
}
function loadLockPreferences() {
  state.slots.forEach((slot, i) => {
    try {
      const stored = JSON.parse(localStorage.getItem(LOCK_ATTS_KEY[i]) ?? '{}');
      slot.locked = stored && typeof stored === 'object' && !Array.isArray(stored)
        ? Object.fromEntries(Object.entries(stored).filter(([k]) => LOCKABLE_KEYS.includes(k))) : {};
    } catch { slot.locked = {}; }
  });
}
function saveLocks(slotIdx) {
  try { localStorage.setItem(LOCK_ATTS_KEY[slotIdx], JSON.stringify(state.slots[slotIdx].locked)); } catch { /* storage is optional. */ }
}
/** The choice a slot is locked at; a device on a combined rail is kept as its rail entry. */
function lockedValue(atts, key) {
  if (key === 'laser' && atts.rail) return { ...atts.rail };
  return atts[key] ?? null;
}
/** The locked choices as an attachment record for carrying onto a weapon. */
function lockedAsAtts(locked) {
  const atts = { ...locked };
  if (atts.laser && typeof atts.laser === 'object') { atts.rail = atts.laser; delete atts.laser; }
  return atts;
}
function toggleAttachmentLock(slotIdx, key) {
  const slot = state.slots[slotIdx];
  if (Object.hasOwn(slot.locked, key)) delete slot.locked[key];
  else { slot.locked[key] = lockedValue(slot.atts, key); noteFirstLock(); }
  saveLocks(slotIdx);
  renderSidebar();
}
// A one-time line under the Attachments header, the first time a lock goes on.
const LOCK_HINT_KEY = 'bf6.lockHintSeen';
let lockHintShowing = false;
function noteFirstLock() {
  try { if (localStorage.getItem(LOCK_HINT_KEY)) return; } catch { return; }
  lockHintShowing = true;
}
function dismissLockHint() {
  lockHintShowing = false;
  try { localStorage.setItem(LOCK_HINT_KEY, '1'); } catch { /* storage is optional. */ }
  renderSidebar();
}
function saveLoadout(slotIdx) {
  const slot = state.slots[slotIdx];
  if (!slot.weapon) return;
  // Names are per weapon: "Loadout N" counts from 1 for each weapon, and a
  // saved name is overwritten only by the same weapon's save.
  const wid = slot.weapon.id;
  const taken = new Set(readSavedLoadouts().filter(e => e.weapon === wid).map(e => e.name));
  let suggested = slot.savedName;
  for (let n = 1; !suggested || taken.has(suggested); n++) suggested = `Loadout ${n}`;
  savedNaming = { slotIdx, suggested };
  renderSavedLoadoutSection(`savedSec${slotIdx + 1}`, slotIdx);
}
/** The name field is open in one Saved Loadouts row: { slotIdx, suggested }. */
let savedNaming = null;
/** The last deleted loadout, kept for Undo: { entry, timer }. */
let savedUndo = null;
/** What a saved loadout keeps of a slot: the attachment code, and the fire mode when one has been chosen. */
function savedRecord(slot) {
  const { fireMode } = Loadout.normalizeAttachments(slot.atts, slot.weapon, LOADOUT_DATA);
  return { atts: shareCodec.encodeAtts(slot.weapon, slot.atts), ...(fireMode ? { fireMode } : {}) };
}
function commitSavedName(slotIdx, name) {
  const slot = state.slots[slotIdx];
  savedNaming = null;
  name = name?.trim();
  if (!name || !slot.weapon) { renderSavedLoadoutSection(`savedSec${slotIdx + 1}`, slotIdx); return; }
  const wid = slot.weapon.id;
  const list = readSavedLoadouts().filter(e => !(e.name === name && e.weapon === wid));
  list.push({ name, weapon: wid, ...savedRecord(slot) });
  writeSavedLoadouts(list);
  slot.savedName = name;
  renderSidebar();
}
function loadSavedLoadout(slotIdx, name, weaponId) {
  const entry = readSavedLoadouts().find(e => e.name === name && e.weapon === weaponId);
  const w = entry && W.find(x => x.id === entry.weapon);
  if (!w) return;
  const slot = state.slots[slotIdx];
  slot.cls = w.cls;
  slot.weapon = w;
  slot.atts = Loadout.normalizeAttachments({ ...shareCodec.decodeAtts(w, entry.atts ?? ''), fireMode: entry.fireMode }, w, LOADOUT_DATA);
  // A saved loadout is the whole set, so any locks from before are let go.
  slot.locked = {};
  saveLocks(slotIdx);
  slot.savedName = name;
  renderSidebar();
  renderStats();
}
function deleteSavedLoadout(name, weaponId) {
  const entry = readSavedLoadouts().find(e => e.name === name && e.weapon === weaponId);
  if (!entry) return;
  writeSavedLoadouts(readSavedLoadouts().filter(e => !(e.name === name && e.weapon === weaponId)));
  // Which slots had it loaded, so Undo can show its name in the picker again.
  const loadedIn = state.slots.map(s => s.savedName === name && s.weapon?.id === weaponId);
  state.slots.forEach(s => { if (s.savedName === name && s.weapon?.id === weaponId) s.savedName = null; });
  // No confirm: the row offers Undo for a few seconds instead.
  clearTimeout(savedUndo?.timer);
  savedUndo = { entry, loadedIn, timer: setTimeout(() => { savedUndo = null; renderSidebar(); }, 8000) };
  // Every slot lists the same loadouts; the open menu stays open for the next delete.
  const open = document.querySelector('.saved-menu:not([hidden])')?.closest('.sb-sec')?.id;
  renderSidebar();
  if (open) document.querySelector(`#${open} .saved-pick-btn`)?.click();
}
function undoSavedDelete() {
  if (!savedUndo) return;
  clearTimeout(savedUndo.timer);
  const { entry, loadedIn } = savedUndo;
  savedUndo = null;
  writeSavedLoadouts([...readSavedLoadouts().filter(e => !(e.name === entry.name && e.weapon === entry.weapon)), entry]);
  // A slot that still holds the deleted loadout unchanged shows its name again.
  state.slots.forEach((s, i) => {
    if (!loadedIn[i] || s.weapon?.id !== entry.weapon || s.savedName) return;
    const now = savedRecord(s);
    if (now.atts === (entry.atts ?? '') && now.fireMode === entry.fireMode) s.savedName = entry.name;
  });
  renderSidebar();
}
function syncSavedLoadoutRow(slotIdx) {
  const slot = state.slots[slotIdx];
  const sec = document.getElementById(`savedSec${slotIdx + 1}`);
  if (!sec) return;
  const btn = sec.querySelector('.saved-pick-btn');
  if (btn) {
    btn.textContent = slot.savedName ? `${slot.savedName} · ${weaponDisplayLabel(slot.weapon)}` : btn.dataset.placeholder;
    btn.classList.toggle('placeholder', !slot.savedName);
  }
  sec.querySelectorAll('.saved-item').forEach(item => {
    const on = item.dataset.name === slot.savedName && item.dataset.weapon === slot.weapon?.id;
    item.classList.toggle('on', on);
    item.querySelector('.saved-item-load')?.setAttribute('aria-selected', String(on));
  });
}
function decorateAttachmentSection(container, containerId, slotIdx) {
  const slot = state.slots[slotIdx];
  const head = container.firstElementChild;
  if (!head) return;
  // The header padlock locks or unlocks every row at once; it shows closed
  // when all rows are locked and half-lit when only some are.
  const keys = [...container.querySelectorAll('.att-row[data-lock-key]')].map(row => row.dataset.lockKey);
  // Lock-all takes only the rows with something fitted; a "None" stays free.
  const fitted = keys.filter(key => { const v = lockedValue(slot.atts, key); return v != null && v !== 'none'; });
  const lockedCount = keys.filter(key => Object.hasOwn(slot.locked, key)).length;
  const all = fitted.length > 0 && fitted.every(key => Object.hasOwn(slot.locked, key));
  const lock = document.createElement('button');
  lock.type = 'button';
  lock.className = 'att-tool att-tool-lock' + (all ? ' on' : lockedCount ? ' partial' : '');
  lock.disabled = !keys.length;
  lock.title = (all ? 'All fitted attachments locked. ' : lockedCount ? `${lockedCount} of ${keys.length} attachments locked. ` : 'No attachments locked. ')
    + 'Locked attachments stay through a weapon change; one the new weapon cannot take goes back to its default until a weapon that can.';
  lock.setAttribute('aria-label', all ? 'Unlock all attachments' : 'Lock all attachments');
  lock.setAttribute('aria-pressed', String(all));
  lock.onclick = () => {
    if (all) slot.locked = {};
    else { for (const key of fitted) if (!Object.hasOwn(slot.locked, key)) slot.locked[key] = lockedValue(slot.atts, key); noteFirstLock(); }
    saveLocks(slotIdx);
    renderSidebar();
  };
  head.firstElementChild.insertAdjacentElement('afterend', lock);
  head.firstElementChild.style.marginRight = '6px';
  if (lockHintShowing && slotIdx === 0) {
    const hint = document.createElement('div');
    hint.className = 'att-note att-lock-hint';
    hint.textContent = 'Locked attachments stay when you choose another weapon. One the weapon cannot take shows a dashed edge and comes back on a weapon that can. ';
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'saved-undo-btn';
    ok.textContent = 'Got it';
    ok.onclick = dismissLockHint;
    hint.appendChild(ok);
    head.insertAdjacentElement('afterend', hint);
  }
}
/** The Saved Loadouts section above the class filter: pick one to load it,
 *  Save names the current weapon and attachments, ✕ deletes the loaded one. */
/** The fitted attachments of a saved loadout, one per line, for its hover text. */
function savedLoadoutSummary(weapon, atts) {
  const catalog = { sight: 'SIGHTS', muzzle: 'MUZZLES', barrel: 'BARRELS', grip: 'GRIPS', laser: 'LASERS',
    light: 'LIGHTS', accessory: 'ACCESSORIES', ammo: 'AMMO', ergo: 'ERGOS' };
  const lines = [];
  for (const [key, list] of Object.entries(catalog)) {
    const id = key === 'laser' && atts.rail ? atts.rail.id : atts[key];
    const a = id && id !== 'none' && id !== 'standard'
      ? ATT_BY_ID[key === 'laser' && atts.rail ? { grip: 'GRIPS', laser: 'LASERS', light: 'LIGHTS' }[atts.rail.type] : list][id] : null;
    if (a && a.id !== 'iron') lines.push(Loadout.attDisplayName(a, weapon.id));
  }
  const mag = atts.mag && WEAPON_MAG[weapon.id]?.mags[atts.mag];
  if (mag && atts.mag !== WEAPON_MAG[weapon.id].def) lines.push(mag.name);
  return lines;
}
/** One site-styled tooltip for the saved-loadout menu, placed beside the hovered entry. */
let savedTipEl = null;
function showSavedTip(item, name, lines) {
  if (!savedTipEl) {
    savedTipEl = document.createElement('div');
    savedTipEl.className = 'rc-tt saved-tt';
    document.body.appendChild(savedTipEl);
  }
  const tip = savedTipEl;
  tip.innerHTML = '<div class="rc-tt-wname"></div>';
  tip.firstElementChild.textContent = name;
  if (lines.length) {
    for (const line of lines) {
      const row = document.createElement('div');
      row.className = 'saved-tt-line';
      row.textContent = line;
      tip.appendChild(row);
    }
  } else {
    tip.insertAdjacentHTML('beforeend', '<div class="saved-tt-line saved-tt-none">No attachments fitted</div>');
  }
  tip.style.display = 'block';
  const r = item.getBoundingClientRect();
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  let left = r.right + 6;
  if (left + tw > window.innerWidth - 8) left = Math.max(8, r.left - tw - 6);
  const top = Math.max(8, Math.min(r.top, window.innerHeight - th - 8));
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}
function hideSavedTip() {
  if (savedTipEl) savedTipEl.style.display = 'none';
}
/** A menu rather than a select, so each saved loadout can carry its own ✕. */
function renderSavedLoadoutSection(containerId, slotIdx) {
  const slot = state.slots[slotIdx];
  const sec = document.getElementById(containerId);
  if (!sec) return;
  sec.innerHTML = '<div class="sb-lbl">Saved Loadouts</div>';
  const row = document.createElement('div');
  row.className = 'saved-row';
  sec.appendChild(row);

  // Naming: the picker gives way to a text field until Enter, Save or Escape.
  if (savedNaming?.slotIdx === slotIdx) {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'att-sel saved-name-input';
    // A re-render while naming (the Undo timer, a weapon click) keeps what was typed.
    input.value = savedNaming.typed ?? savedNaming.suggested;
    input.maxLength = 40;
    input.setAttribute('aria-label', 'Name for the saved loadout');
    input.placeholder = 'Loadout name';
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'att-tool on';
    ok.textContent = 'Save';
    ok.title = 'Save under this name (Enter)';
    ok.onmousedown = e => e.preventDefault();
    ok.onclick = () => commitSavedName(slotIdx, input.value);
    input.onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); commitSavedName(slotIdx, input.value); }
      else if (e.key === 'Escape') { e.preventDefault(); commitSavedName(slotIdx, ''); }
    };
    input.oninput = () => { if (savedNaming?.slotIdx === slotIdx) savedNaming.typed = input.value; };
    // A field a re-render has replaced is not the user leaving it.
    input.onblur = () => { if (input.isConnected && savedNaming?.slotIdx === slotIdx) commitSavedName(slotIdx, ''); };
    row.append(input, ok);
    requestAnimationFrame(() => {
      input.focus();
      if (savedNaming?.typed == null) input.select();
      else input.setSelectionRange(input.value.length, input.value.length);
    });
    return;
  }

  const pick = document.createElement('div');
  pick.className = 'saved-pick';
  const saved = readSavedLoadouts();
  const labelOf = e => { const w = W.find(x => x.id === e.weapon); return w ? weaponDisplayLabel(w) : null; };
  // Grouped by weapon, weapons in sidebar order, names within.
  const order = new Map(W.map((w, i) => [w.id, i]));
  saved.sort((a, b) => (order.get(a.weapon) ?? 1e9) - (order.get(b.weapon) ?? 1e9) || a.name.localeCompare(b.name));
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'att-sel saved-pick-btn';
  btn.id = `${containerId}_btn`;
  btn.dataset.placeholder = saved.length ? 'Load a saved loadout…' : 'No saved loadouts yet';
  btn.disabled = !saved.length;
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-label', 'Saved loadouts');
  const menu = document.createElement('div');
  menu.className = 'saved-menu';
  menu.setAttribute('role', 'listbox');
  menu.hidden = true;
  const close = () => {
    // A re-rendered sidebar leaves this menu behind; its listener goes with it.
    if (!menu.isConnected) { document.removeEventListener('click', close); return; }
    menu.hidden = true; btn.setAttribute('aria-expanded', 'false');
    hideSavedTip();
  };
  btn.onclick = e => {
    e.stopPropagation();
    if (!menu.hidden) { close(); return; }
    document.querySelectorAll('.saved-menu:not([hidden])').forEach(m => { m.hidden = true; });
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
  };
  menu.onclick = e => e.stopPropagation();
  document.addEventListener('click', close);
  pick.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { e.preventDefault(); close(); btn.focus(); } });
  let lastWeapon = null;
  for (const entry of saved) {
    const w = W.find(x => x.id === entry.weapon);
    if (entry.weapon !== lastWeapon) {
      const head = document.createElement('div');
      head.className = 'saved-group';
      head.textContent = labelOf(entry) ?? 'Weapon no longer listed';
      menu.appendChild(head);
      lastWeapon = entry.weapon;
    }
    const item = document.createElement('div');
    item.className = 'saved-item';
    item.dataset.name = entry.name;
    item.dataset.weapon = entry.weapon;
    const load = document.createElement('button');
    load.type = 'button';
    load.className = 'saved-item-load';
    load.setAttribute('role', 'option');
    load.innerHTML = `<span class="saved-item-name"></span>`;
    load.querySelector('.saved-item-name').textContent = entry.name;
    load.disabled = !w;
    if (w) {
      const lines = savedLoadoutSummary(w, shareCodec.decodeAtts(w, entry.atts ?? ''));
      const show = () => showSavedTip(item, `${entry.name} · ${weaponDisplayLabel(w)}`, lines);
      load.addEventListener('mouseenter', show);
      load.addEventListener('focus', show);
      load.addEventListener('mouseleave', hideSavedTip);
      load.addEventListener('blur', hideSavedTip);
    }
    load.onclick = () => { close(); loadSavedLoadout(slotIdx, entry.name, entry.weapon); };
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'saved-item-del';
    del.textContent = '✕';
    del.title = `Delete "${entry.name}"`;
    del.setAttribute('aria-label', `Delete the saved loadout ${entry.name}`);
    del.onclick = () => deleteSavedLoadout(entry.name, entry.weapon);
    item.append(load, del);
    menu.appendChild(item);
  }
  pick.append(btn, menu);
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'att-tool';
  save.textContent = 'Save';
  save.title = 'Save this weapon and its attachments in this browser';
  save.disabled = !slot.weapon;
  save.onclick = () => saveLoadout(slotIdx);
  row.append(pick, save);
  if (savedUndo) {
    const note = document.createElement('div');
    note.className = 'saved-undo';
    note.textContent = `Deleted ${savedUndo.entry.name}${labelOf(savedUndo.entry) ? ` · ${labelOf(savedUndo.entry)}` : ''}. `;
    const undo = document.createElement('button');
    undo.type = 'button';
    undo.className = 'saved-undo-btn';
    undo.textContent = 'Undo';
    undo.onclick = undoSavedDelete;
    note.appendChild(undo);
    sec.appendChild(note);
  }
  syncSavedLoadoutRow(slotIdx);
}

function updateAssumedFootnote() {
  document.querySelectorAll('.att-note.assumed-note').forEach(el => el.remove());
  shownSlots().forEach((slot, index) => {
    const noteTarget = document.getElementById(`attSection${index + 1}`);
    if (!noteTarget) return;
    if (slot.weapon?.estimated || Loadout.hasSelectedAssumedAtt(slot.atts, LOADOUT_DATA, slot.weapon)) {
      const note = document.createElement('div');
      note.className = 'att-note assumed-note';
      note.textContent = ASSUMED_STATS_NOTE;
      noteTarget.appendChild(note);
    }
  });
}

/**
 * Rendering the sidebar replaces its controls, which would drop keyboard focus to
 * the page. This notes the focused control by its section, label and place, and
 * returns a function that focuses its replacement. Mouse focus is left alone.
 */
const SIDEBAR_FOCUSABLE = 'button, select, input, [tabindex]';
function keepSidebarFocus() {
  const el = document.activeElement;
  if (!el?.matches(':focus-visible') || !document.getElementById('loadoutPanel')?.contains(el)) return () => {};
  const labelOf = node => node.getAttribute('aria-label') || node.textContent.trim();
  const { id } = el, label = labelOf(el);
  const boxId = el.parentElement.closest('[id]').id;
  const index = [...document.getElementById(boxId).querySelectorAll(SIDEBAR_FOCUSABLE)].indexOf(el);
  return () => {
    if (document.activeElement && document.activeElement !== document.body) return;
    const all = [...(document.getElementById(boxId)?.querySelectorAll(SIDEBAR_FOCUSABLE) ?? [])];
    const next = (id && document.getElementById(id)) || all.find(node => labelOf(node) === label) || all[Math.min(index, all.length - 1)];
    next?.focus({ preventScroll: true });
  };
}
function renderSidebar() {
  const restoreFocus = keepSidebarFocus();
  shownSlots().forEach((_, i) => {
    renderSavedLoadoutSection(`savedSec${i + 1}`, i);
    buildClassFilter(`classFilter${i + 1}`, i);
    buildWeaponList(`wList${i + 1}`, i);
    renderSoldierClass({ row: document.getElementById(`soldierClass${i + 1}`), status: document.getElementById(`soldierStatus${i + 1}`),
      slot: state.slots[i], slotIdx: i, color: SLOT_COLORS[i], onChange: () => { renderSidebar(); renderStats(); } });
    buildAttachmentSection(`attSection${i + 1}`, i);
  });
  syncSlotSections();
  syncSlotMenuButtons();
  updateAssumedFootnote();
  restoreFocus();
}
/** Show the sidebar sections for Weapons 3 and 4, and set the add button. */
function syncSlotSections() {
  const count = state.comparing ? state.slotCount : 1;
  for (let i = 2; i < MAX_SLOTS; i++) {
    const sec = document.getElementById(`slotSection${i + 1}`);
    if (sec) sec.hidden = i >= count;
  }
  // Folded weapons keep their header and the chosen weapon's name.
  document.querySelectorAll('[data-slot-body]').forEach(el =>
    el.classList.toggle('slot-folded', !!state.slots[Number(el.dataset.slotBody)].folded));
  document.querySelectorAll('[data-fold-slot]').forEach(b => {
    const i = Number(b.dataset.foldSlot), folded = !!state.slots[i].folded;
    b.setAttribute('aria-expanded', String(!folded));
  });
  document.querySelectorAll('[data-fold-name]').forEach(el => {
    const slot = state.slots[Number(el.dataset.foldName)];
    const i = Number(el.dataset.foldName);
    el.hidden = !slot.folded;
    el.classList.toggle('empty', !slot.weapon);
    el.textContent = '';
    if (!slot.weapon) { el.textContent = 'No weapon selected'; return; }
    // The chosen weapon as it looks selected in the list; clicking it unfolds the weapon.
    const pick = document.createElement('button');
    pick.type = 'button';
    pick.className = `wbtn p${i + 1}`;
    pick.textContent = weaponDisplayLabel(slot.weapon);
    pick.addEventListener('click', () => { slot.folded = false; syncSlotSections(); });
    el.appendChild(pick);
  });
  scheduleSlotStack();
  const btn = document.getElementById('cmpBtn');
  if (!btn) return;
  const isRange = state.recoil.view === 'range';
  btn.disabled = isRange || count >= MAX_SLOTS;
  btn.title = isRange
    ? (state.comparingHeld ? 'Only Weapon 1 fires on the Firing Range. Your compare weapons return when you leave it.' : 'Only Weapon 1 fires on the Firing Range.')
    : count >= MAX_SLOTS ? `Up to ${MAX_SLOTS} weapons at once` : `Add Weapon ${count + 1} to compare`;
}
/**
 * Weapons whose header has scrolled under the top of the sidebar stay there as
 * a stack of rows, and weapons whose header is still below the bottom stack
 * there, each row the weapon's header and chosen weapon as a folded weapon
 * shows them. Clicking a row scrolls to that weapon. Both stacks are rebuilt
 * on scroll, on resize and whenever the sidebar is rendered.
 */
let slotStackFrame = 0;
let slotStackRowHeight = 70;
/** Scroll the sidebar so a weapon's header sits just under the rows that stay stacked above it. */
function scrollToSlot(i) {
  const scroller = document.querySelector('.sb-scroll');
  const hdr = document.querySelector(`[data-fold-slot="${i}"]`)?.closest('.cmp-hdr');
  if (!scroller || !hdr) return;
  const at = hdr.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  scroller.scrollBy({ top: at - i * slotStackRowHeight, behavior: 'smooth' });
}
function scheduleSlotStack() {
  if (slotStackFrame) return;
  slotStackFrame = requestAnimationFrame(() => { slotStackFrame = 0; syncSlotStack(); });
}
/** parts: 'full' (header and name), 'header' or 'name'. */
function slotStackRow(i, hdr, parts = 'full') {
  const slot = state.slots[i];
  // A div rather than a button, so the Remove button can sit inside it.
  const row = document.createElement('div');
  row.className = 'slot-stack-row';
  row.tabIndex = 0;
  row.setAttribute('role', 'button');
  row.style.setProperty('--slot-c', SLOT_COLORS[i]);
  row.setAttribute('aria-label', `Go to Weapon ${i + 1}`);
  row.addEventListener('click', () => scrollToSlot(i));
  row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); scrollToSlot(i); } });
  const head = document.createElement('span');
  head.className = 'cmp-hdr';
  head.innerHTML = `<span class="slot-fold">${hdr.querySelector('.fold-chev')?.outerHTML ?? ''}Weapon ${i + 1}</span>`;
  if (i > 0) {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'slot-remove';
    remove.textContent = '×';
    remove.title = `Remove Weapon ${i + 1}`;
    remove.setAttribute('aria-label', remove.title);
    remove.addEventListener('click', e => { e.stopPropagation(); removeCompareSlot(i); });
    head.appendChild(remove);
  }
  if (parts !== 'name') row.appendChild(head);
  if (parts === 'header') return row;
  const summary = document.createElement('span');
  summary.className = 'slot-summary' + (slot.weapon ? '' : ' empty');
  if (slot.weapon) {
    const pick = document.createElement('span');
    pick.className = `wbtn p${i + 1}`;
    pick.textContent = weaponDisplayLabel(slot.weapon);
    summary.appendChild(pick);
  } else summary.textContent = 'No weapon selected';
  row.appendChild(summary);
  return row;
}
function syncSlotStack() {
  const scroller = document.querySelector('.sb-scroll');
  const top = document.getElementById('slotStack');
  const bottom = document.getElementById('slotStackBottom');
  if (!scroller || !top || !bottom) return;
  const box = scroller.getBoundingClientRect();
  const headers = [];
  for (let i = 0; i < shownSlotCount(); i++) {
    const hdr = document.querySelector(`[data-fold-slot="${i}"]`)?.closest('.cmp-hdr');
    if (!hdr) continue;
    const rect = hdr.getBoundingClientRect();
    headers.push({ i, hdr, top: rect.top - box.top, bottom: rect.bottom - box.top });
  }
  top.firstElementChild.textContent = '';
  bottom.firstElementChild.textContent = '';
  // A hidden stack gives its rows no layout, so both are shown while measuring.
  top.hidden = false;
  bottom.hidden = false;
  let stacked = 0, first = 0;
  // From the top, in two stages: the header pins once it has scrolled under the
  // rows above it, and the chosen weapon's own row (the lit entry in the list, or
  // the folded summary) joins it only once that row has scrolled under as well,
  // so the name is never on screen twice.
  for (; first < headers.length && headers[first].top < stacked; first++) {
    const { i, hdr } = headers[first];
    // Measure the full row first: the hand-over happens when the list row's top
    // reaches the exact spot the pinned name would occupy, so the pinned row takes
    // the list row's place without a gap or a hop.
    let row = slotStackRow(i, hdr);
    top.firstElementChild.appendChild(row);
    const pinnedName = row.querySelector('.slot-summary .wbtn');
    const nameOffset = pinnedName ? pinnedName.getBoundingClientRect().top - row.getBoundingClientRect().top : row.offsetHeight;
    const nameEl = state.slots[i].folded
      ? document.querySelector(`[data-fold-name="${i}"] .wbtn`)
      : document.querySelector(`#wList${i + 1} .wbtn[aria-pressed="true"]`);
    const nameTop = nameEl ? nameEl.getBoundingClientRect().top - box.top : Infinity;
    if (nameTop > stacked + nameOffset) row.replaceWith(row = slotStackRow(i, hdr, 'header'));
    else slotStackRowHeight = row.offsetHeight;
    stacked += row.offsetHeight;
  }
  // From the bottom, the mirror image: the chosen weapon's row pins as soon as
  // its own row drops under the rows below it, and the header joins it once the
  // header drops under too. Each hand-over happens where the pinned copy sits.
  let under = 0;
  for (let k = headers.length - 1; k >= first; k--) {
    const { i, hdr } = headers[k];
    let row = slotStackRow(i, hdr);
    bottom.firstElementChild.prepend(row);
    const pinnedName = row.querySelector('.slot-summary .wbtn');
    const nameEl = state.slots[i].folded
      ? document.querySelector(`[data-fold-name="${i}"] .wbtn`)
      : document.querySelector(`#wList${i + 1} .wbtn[aria-pressed="true"]`);
    const hdrBottom = hdr.getBoundingClientRect().bottom - box.top;
    const nameBottom = nameEl ? nameEl.getBoundingClientRect().bottom - box.top : -Infinity;
    // The prepended row already sits where it would pin, so its parts' bottoms
    // are the hand-over lines (the name's bottom is the same in a name-only row).
    const pinnedHdrBottom = row.querySelector('.cmp-hdr').getBoundingClientRect().bottom - box.top;
    const pinnedNameBottom = pinnedName ? pinnedName.getBoundingClientRect().bottom - box.top : pinnedHdrBottom;
    if (hdrBottom > pinnedHdrBottom) slotStackRowHeight = row.offsetHeight;
    else if (nameEl && nameBottom > pinnedNameBottom) row.replaceWith(row = slotStackRow(i, hdr, 'name'));
    else { row.remove(); break; }
    under += row.offsetHeight;
  }
  top.hidden = !top.firstElementChild.childElementCount;
  bottom.hidden = !bottom.firstElementChild.childElementCount;
}
function setComparing(on) {
  state.comparing = on;
  document.getElementById('cmpSection').style.display = on ? 'block' : 'none';
}
/** Add the next compare weapon, turning the comparison on when it is off. */
function addCompareSlot() {
  if (state.recoil.view === 'range') return;
  if (!state.comparing) { state.slotCount = 2; setComparing(true); }
  else if (state.slotCount < MAX_SLOTS) state.slotCount++;
  else return;
  renderSidebar();
  renderStats();
  scrollToSlot(state.slotCount - 1);
}
/** Remove one compare weapon; the weapons after it move up a place, locks included.
 *  Removing the last one leaves Weapon 1 alone. */
function removeCompareSlot(index) {
  if (!state.comparing || index < 1 || index >= state.slotCount) return;
  const [removed] = state.slots.splice(index, 1);
  Object.assign(removed, blankSlot());
  state.slots.push(removed);
  // A pending Undo remembers slots by place, so its record moves with them.
  if (savedUndo) { savedUndo.loadedIn.splice(index, 1); savedUndo.loadedIn.push(false); }
  if (state.slotCount > 2) state.slotCount--;
  else setComparing(false);
  savedNaming = null;
  for (let i = index; i < MAX_SLOTS; i++) saveLocks(i);
  renderSidebar();
  renderStats();
}

/** Weapons shown in the sidebar: Weapon 1 alone, or every compare weapon too. */
function shownSlotCount() { return state.comparing ? state.slotCount : 1; }
function filledSlots() {
  if (state.recoil.view === 'range') return [];
  return state.slots.slice(0, shownSlotCount()).flatMap((s, i) => s.weapon ? [i] : []);
}
function swapSlots(a, b) {
  [state.slots[a], state.slots[b]] = [state.slots[b], state.slots[a]];
  if (savedUndo) [savedUndo.loadedIn[a], savedUndo.loadedIn[b]] = [savedUndo.loadedIn[b], savedUndo.loadedIn[a]];
  // The locks travel with their loadouts, in storage too.
  saveLocks(a); saveLocks(b);
  renderSidebar();
  renderStats();
}
/** Copy a weapon and its attachments onto another weapon, or into a new one. */
function copySlot(from, to) {
  if (to >= shownSlotCount()) {
    if (!state.comparing) { state.slotCount = 2; setComparing(true); }
    else state.slotCount = to + 1;
  }
  const src = state.slots[from], dest = state.slots[to];
  dest.cls = src.weapon.cls;
  dest.weapon = src.weapon;
  dest.atts = { ...src.atts };
  dest.soldier = src.soldier ? { ...src.soldier } : null;
  dest.savedName = null;
  dest.folded = false;
  renderSidebar();
  renderStats();
  if (to >= 1) scrollToSlot(to);
}
/**
 * Swap and Copy share one picker: every weapon is listed, the first click picks
 * the source and the second the target. Copy also lists the next empty slot.
 */
let slotPicker = null;
function closeSlotMenu() {
  const menu = document.getElementById('slotMenu');
  slotPicker = null;
  if (!menu || menu.hidden) return;
  menu.hidden = true;
  document.querySelectorAll('[data-slot-menu]').forEach(b => b.setAttribute('aria-expanded', 'false'));
}
function renderSlotPicker() {
  const menu = document.getElementById('slotMenu');
  const { mode, from } = slotPicker;
  const count = shownSlotCount();
  const importing = mode === 'import';
  let rows = [...Array(count).keys()];
  // a new slot is not offered on the Firing Range, where only Weapon 1 fires and compare weapons are held
  if ((mode === 'copy' || (importing && state.recoil.view !== 'range')) && count < MAX_SLOTS) rows.push(count);
  // Import: pick the target, then the screenshot (unless one was pasted already)
  if (importing && from !== null) rows = [from];
  const verb = mode === 'swap' ? 'Swap' : 'Copy';
  menu.textContent = '';
  const head = document.createElement('div');
  head.className = 'slot-menu-head';
  head.textContent = importing ? (from !== null ? 'Import screenshot to' : 'Import screenshot to…')
    : from === null ? `${verb}: pick a weapon` : `${verb} Weapon ${from + 1} ${mode === 'swap' ? 'with' : 'to'}…`;
  menu.appendChild(head);
  rows.forEach(i => {
    const weapon = i < count ? state.slots[i].weapon : null;
    const enabled = importing || (from === null ? !!weapon
      : i === from || mode === 'copy' || !!weapon);
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'share-menu-item' + (i === from ? ' is-source' : '');
    if (i === from) item.style.setProperty('--src', `var(${SLOT_CSS_VARS[i]})`);
    item.setAttribute('role', 'menuitem');
    if (!enabled) item.setAttribute('aria-disabled', 'true');
    const label = document.createElement('span');
    label.className = `c${i + 1}`;
    label.textContent = `Weapon ${i + 1}`;
    const name = document.createElement('span');
    name.className = 'slot-menu-name' + (weapon ? '' : ' empty');
    name.textContent = weapon ? weaponDisplayLabel(weapon) : i < count ? 'Empty' : 'New';
    item.append(label, name);
    item.addEventListener('click', e => {
      e.stopPropagation();
      if (!enabled) return;
      if (from === null) { slotPicker.from = i; renderSlotPicker(); return; }
      if (i === from) { slotPicker.from = null; renderSlotPicker(); return; }
      closeSlotMenu();
      if (mode === 'swap') swapSlots(from, i); else copySlot(from, i);
    });
    menu.appendChild(item);
  });
  if (importing && from !== null) renderDropBox(menu, blob => { closeSlotMenu(); runScreenshotImport(blob, from); });
}
/** The slots a screenshot can go to: each shown weapon, and a new slot where one can be added (as in the slot menu). */
function importTargets() {
  const count = shownSlotCount();
  const targets = [...Array(count).keys()].map(i => ({ to: i, label: `Weapon ${i + 1}`, cls: `c${i + 1}`,
    gun: state.slots[i].weapon ? weaponDisplayLabel(state.slots[i].weapon) : 'Empty' }));
  if (state.recoil.view !== 'range' && count < MAX_SLOTS) targets.push({ to: count, label: `Weapon ${count + 1}`, cls: `c${count + 1}`, gun: 'New' });
  return targets;
}
/** A paste's starting target, least destructive first: an empty shown slot, else a new one, else Weapon 1. */
function defaultImportTarget() {
  const targets = importTargets();
  return (targets.find(t => t.gun === 'Empty') ?? targets.find(t => t.gun === 'New') ?? targets[0]).to;
}
/** Read a loadout screenshot for slot `to` (a new slot when `to` is past the shown ones); the dialog can change it. */
let importTarget = 0;  // the slot the open review dialog is for; follows the dialog's picker
function runScreenshotImport(blob, to) {
  importTarget = to;
  importScreenshot(blob, { targets: importTargets(), target: to, onTarget: t => { importTarget = t; },
    apply: (weaponId, picks) => applyImportedLoadout(importTarget, weaponId, picks) });
}
function applyImportedLoadout(to, weaponId, picks) {
  const w = W.find(x => x.id === weaponId);
  if (!w || (to >= shownSlotCount() && state.recoil.view === 'range')) return;
  if (to >= shownSlotCount()) {
    if (!state.comparing) { state.slotCount = 2; setComparing(true); }
    else state.slotCount = to + 1;
  }
  const slot = state.slots[to];
  slot.cls = w.cls;
  slot.weapon = w;
  // the weapon's defaults with the read attachments fitted (a shared laser/light rail included)
  slot.atts = Loadout.blankAtts();
  Loadout.carryAttsToWeapon(slot.atts, w, LOADOUT_DATA, Object.fromEntries(picks.map(p => [p.slot, p.id])));
  // The screenshot is the whole set, so any locks from before are let go.
  slot.locked = {};
  saveLocks(to);
  slot.savedName = null;
  slot.folded = false;
  renderSidebar();
  renderStats();
  if (to >= 1) scrollToSlot(to);
}
function openSlotPicker(btn, mode) {
  const menu = document.getElementById('slotMenu');
  const wasOpenHere = !menu.hidden && btn.getAttribute('aria-expanded') === 'true';
  closeSlotMenu();
  if (wasOpenHere) return;
  slotPicker = { mode, from: null };
  renderSlotPicker();
  menu.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
}
/** With only one possible move the buttons act at once; otherwise they open the picker. */
function onSwapClick(e) {
  e.stopPropagation();
  const filled = filledSlots();
  if (filled.length < 2) return;
  if (filled.length === 2) { closeSlotMenu(); swapSlots(filled[0], filled[1]); }
  else openSlotPicker(e.currentTarget, 'swap');
}
function onCopyClick(e) {
  e.stopPropagation();
  const filled = filledSlots();
  if (!filled.length) return;
  if (shownSlotCount() === 1) { closeSlotMenu(); copySlot(0, 1); }
  else openSlotPicker(e.currentTarget, 'copy');
}
function onImportClick(e) {
  e.stopPropagation();
  openSlotPicker(e.currentTarget, 'import');
}
/** Ctrl+V with an image anywhere on the page: into the slot already picked, else straight into the dialog with a
 *  slot that overwrites nothing if there is one (the dialog's picker changes it). */
function onImportPaste(e) {
  if (e.target.closest?.('input, textarea, [contenteditable]')) return;
  const blob = imageFromClipboard(e);
  const btn = document.getElementById('importShotBtn');
  if (!blob || !btn) return;
  e.preventDefault();
  // with the review dialog open, a new paste replaces its screenshot for the same slot
  if (importDialogOpen()) { runScreenshotImport(blob, importTarget); return; }
  if (slotPicker?.mode === 'import' && slotPicker.from !== null) {
    const to = slotPicker.from;
    closeSlotMenu();
    runScreenshotImport(blob, to);
    return;
  }
  closeSlotMenu();
  runScreenshotImport(blob, defaultImportTarget());
}
function syncSlotMenuButtons() {
  closeSlotMenu();
  const filled = filledSlots(), count = shownSlotCount();
  const swapBtn = document.getElementById('swapLoadoutBtn');
  if (swapBtn) {
    swapBtn.disabled = filled.length < 2;
    swapBtn.title = filled.length === 2 ? `Swap Weapon ${filled[0] + 1} and Weapon ${filled[1] + 1}, attachments and locks included`
      : 'Swap two weapons, attachments and locks included';
    swapBtn.setAttribute('aria-label', swapBtn.title);
  }
  const copyBtn = document.getElementById('cloneLoadoutBtn');
  if (copyBtn) {
    copyBtn.disabled = !filled.length;
    copyBtn.title = count === 1 ? 'Copy Weapon 1 and its attachments as Weapon 2'
      : 'Copy a weapon and its attachments onto another';
    copyBtn.setAttribute('aria-label', copyBtn.title);
  }
}

// ── OVERVIEW ──────────────────────────────────────────────────────────────────

function renderStats() {
  scheduleUrlSync();
  const hasAny = shownSlots().some(slot => slot.weapon);
  document.getElementById('emptyState').style.display = hasAny ? 'none' : 'flex';
  document.getElementById('statsArea').style.display = hasAny ? 'flex' : 'none';
  if (hasAny) document.getElementById('statsArea').style.flexDirection = 'column';
  if (!hasAny) return;
  if (!document.body.classList.contains('is-popout')) renderOverview();
  renderChart();
  renderBTK();
  renderRecoil();
}

/** The Overview's rate of fire: a pump burst counts the pause between bursts. */
function shownFireRate(w) {
  return w.fireMode === 'pump' && w.burstRounds > 1 && w.burstBurstsPerMinute ? w.burstRounds * w.burstBurstsPerMinute : w.rpm;
}

function renderOverview() {
  const builds = shownBuilds();
  const w1 = builds[0];

  const hdr = document.getElementById('wHeader');
  hdr.innerHTML = '';
  const burstBadgeTooltip = burstDetail;
  // Every fire mode the loadout offers, as badges; the selected one is lit and
  // the others switch to it, the same state the Firing Range buttons and X use.
  const mechanismLabel = (mechanism, rounds) =>
    mechanism === 'burst' && rounds ? `${rounds}-Rd Burst` :
    mechanism === 'burst' ? 'Burst' :
    mechanism === 'auto' ? 'Full Auto' :
    mechanism === 'semi' ? 'Semi-Auto' :
    mechanism === 'bolt' ? 'Bolt Action' :
    mechanism === 'pump' ? 'Pump Action' :
    null;
  const appendFireModeBadge = (w, hdr, slotIdx) => {
    if (!w) return;
    const slot = state.slots[slotIdx];
    const modes = rangeFireModes(slot);
    if (modes.length < 2) {
      const label = mechanismLabel(w.fireMode, w.burstRounds);
      if (!label) return;
      const bb = document.createElement('span'); bb.className = 'wbadge-burst'; bb.textContent = label;
      const tooltip = burstBadgeTooltip(w);
      if (tooltip) {
        bb.title = tooltip;
        bb.dataset.tipHtml = statTooltip([{ w, tip: { text: '', rows: burstRows(w) } }]).html;
        bb.setAttribute('aria-label', `${label}. ${tooltip.replace(/\n/g, '. ')}`);
      }
      hdr.appendChild(bb);
      return;
    }
    const current = selectedFireMode(slot.weapon, slot.atts);
    const group = document.createElement('span');
    group.className = `wbadge-modes${slotIdx > 0 ? ` w${slotIdx + 1}` : ''}`;
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Fire mode');
    group.dataset.slot = slotIdx;
    for (const mode of modes) {
      const source = slot.weapon.fireModes?.[mode];
      const label = mechanismLabel(source?.mechanism ?? mode, source?.burstRounds) ?? FIRE_MODE_LABELS[mode];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `wbadge-mode${mode === current ? ' on' : ''}`;
      b.textContent = label;
      b.setAttribute('aria-pressed', String(mode === current));
      // The burst badge carries the burst figures whether or not it is the selected mode.
      const build = mode === current ? w : mode === 'burst' ? applyAttachments(slot.weapon, { ...slotAtts(slot), fireMode: 'burst' }) : null;
      const tooltip = build ? burstBadgeTooltip(build) : '';
      if (tooltip) {
        b.title = tooltip;
        b.dataset.tipHtml = statTooltip([{ w: build, tip: { text: '', rows: burstRows(build) } }]).html;
        b.setAttribute('aria-label', `${label}. ${tooltip.replace(/\n/g, '. ')}`);
      } else if (mode !== current) {
        b.title = `Switch to ${label}`;
      }
      b.addEventListener('click', () => {
        setFireMode(slotIdx, mode);
        // The header is drawn afresh, so focus moves to the new copy of the button.
        document.querySelector(`.wbadge-modes[data-slot="${slotIdx}"] .wbadge-mode.on`)?.focus({ preventScroll: true });
      });
      group.appendChild(b);
    }
    hdr.appendChild(group);
  };
  const appendWeaponName = (w, className, hdr) => {
    const s = document.createElement('span');
    s.className = className;
    s.textContent = weaponDisplayLabel(w);
    s.setAttribute('aria-label', weaponAriaLabel(w));
    s.title = w.description ?? '';
    if (w.description) s.setAttribute('aria-description', w.description);
    hdr.appendChild(s);
  };
  const appendEstimatedBadge = (w, hdr) => {
    if (!w?.estimated) return;
    const badge = document.createElement('span');
    badge.className = 'wbadge-estimated';
    badge.textContent = 'Estimated';
    badge.title = 'Some of this weapon\'s statistics are estimated rather than taken from game data.';
    badge.setAttribute('aria-label', badge.title);
    hdr.appendChild(badge);
  };
  let named = 0;
  builds.forEach((w, i) => {
    if (!w) return;
    if (named++) {
      const vs = document.createElement('span'); vs.style.cssText = 'color:var(--muted);margin:0 3px;font-size:12px'; vs.textContent = 'vs'; hdr.appendChild(vs);
    }
    appendWeaponName(w, i ? `wname${i + 1}` : 'wname', hdr);
    appendEstimatedBadge(w, hdr);
    const b = document.createElement('span'); b.className = 'wbadge'; b.textContent = w.cls; hdr.appendChild(b);
    appendFireModeBadge(w, hdr, i);
  });

  if (!document.getElementById('sGrid').getClientRects().length) return;
  const grid = document.getElementById('sGrid');
  grid.innerHTML = '';
  const fields = [
    // A pellet load shows the whole shell with every pellet hitting; the tooltip adds one pellet.
    { lbl: 'Base Dmg',    compute: w => damagePerShotAtRange(w, 0), unit: 'dmg', fmt: v => v.toFixed(1), higherBetter: true,
      tooltip: w => ((w.pellets ?? 1) > 1
        ? { text: 'Damage per shot at close range, before damage falloff. A shell counts every pellet hitting.', rows: [
          ['Per shell', `${damagePerShotAtRange(w, 0).toFixed(1)} dmg`],
          ['Per pellet', `${damageAtRange(w, 0).toFixed(1)} dmg`],
        ] }
        : 'Damage per shot at close range, before damage falloff.') },
    // Two multipliers in one card, each carrying its own grey ×. Paired stats
    // like this drop the comparison badge — there is no single number to diff.
    { lbl: 'HS Mult',     compute: w => ({ hs: w?._hsMult, limb: w?._limbMult }), unit: '',
      fmt: obj => {
        const cell = v => (v != null ? `${v.toFixed(2)}<span class="sunit">×</span>` : '—');
        return `${cell(obj?.hs)}<span class="sunit"> / </span>${cell(obj?.limb)}`;
      },
      noDiff: true,
      tooltip: 'Headshot and limb (arm, leg, abdomen) damage multipliers.' },
    { lbl: 'Fire Rate',   compute: shownFireRate, unit: 'RPM', fmt: formatInGameRpm,                   higherBetter: true, group: 'combat',
      // One description for both builds in a comparison; only a burst build adds rows.
      tooltip: w => ({ text: 'Rounds per minute (RPM); for a burst weapon, the rate within the burst.', rows: burstRows(w) }) },
    { lbl: 'Bullet Vel',  k: 'bulletVel',                                unit: 'm/s', fmt: v => v ?? '—',                            higherBetter: true, group: 'combat',
      tooltip: 'Muzzle velocity. Faster bullets have less travel time and drop at range, so you lead less.' },
    { lbl: 'Mag Size',    compute: w => (w.pellets ?? 1) > 1 ? { mag: w.mag, pellets: w.pellets } : w.mag, unit: '',
      fmt: v => typeof v === 'number' ? `${v}<span class="sunit">Rds</span>` : `${v.mag}<span class="sunit">shells / </span>${v.pellets}<span class="sunit">pellets</span>`, higherBetter: true,
      tooltip: 'Rounds per magazine. Shotgun cards add the pellets per shell for the selected ammo.' },
    { lbl: 'Tac Reload',  k: 'tacRld',                                   unit: 's',   fmt: v => v != null ? (+v).toFixed(3) : '—',   lowerBetter: true,
      tooltip: w => ({ text: 'Reload time with rounds left in the magazine (tactical), and from empty.', rows: [
        ['Tactical', w.tacRld != null ? `${(+w.tacRld).toFixed(3)}s` : '—'],
        ['Empty', w.emptyRld != null ? `${(+w.emptyRld).toFixed(3)}s` : 'N/A'],
      ] }) },
    { lbl: 'Collateral Mult', k: '_collateralMult',                      unit: '×',   fmt: v => v != null ? v.toFixed(2) : '—',      higherBetter: true,
      tooltip: 'Damage multiplier for bullets that penetrate a target or a thin surface.' },
    { lbl: 'ADS Time',    compute: w => w._adsTimeMs,                    unit: 'ms',  fmt: formatMilliseconds,                 lowerBetter: true, group: 'mobility',
      tooltip: 'Time to aim down sights.' },
    { lbl: 'Strafe Spd',  k: '_adsMoveSpeedMult',                        unit: '×',   fmt: formatMovementMultiplier,      higherBetter: true, group: 'mobility',
      tooltip: 'Movement speed multiplier while ADS.' },
    { lbl: 'DRAW/HOLSTER SPEED', compute: w => ({ draw: w.deployT, holster: w.undeployT }), unit: '',
      fmt: obj => {
        const cell = v => v != null ? `${Math.round(v * 1000)}<span class="sunit">ms</span>` : '—';
        return `${cell(obj?.draw)}<span class="sunit"> / </span>${cell(obj?.holster)}`;
      },
      noDiff: true,
      tooltip: 'Draw / holster time in milliseconds. These are separate weapon settings, not total swap time.' },
    { lbl: 'Sprint Rec',  k: '_sprintRecoveryMs',                        unit: 'ms',  fmt: formatMilliseconds,                 lowerBetter: true,
      tooltip: 'Sprint-to-fire delay: how long after sprinting before you can shoot.' },
    { lbl: 'Recoil/Shot', k: 'recoilV',                                  unit: '°',   fmt: v => v.toFixed(2),                        lowerBetter: true, group: 'recoil',
      tooltip: 'Vertical recoil per shot while ADS. Lower is easier to control.' },
    { lbl: 'Recoil Dir',  k: 'recoilDir',                                unit: '°',   fmt: v => ((-v) >= 0 ? '+' : '') + (-v),       absDiff: true, group: 'recoil',
      tooltip: 'Average horizontal bias of the recoil. Positive pulls right, negative pulls left.' },
    { lbl: 'ADS Spread', compute: w => ({ stand: w.spread.adsStand[0], move: w.spread.adsMove[0] }), unit: '',
      fmt: obj => { const s = obj?.stand != null ? `${obj.stand.toFixed(2)}<span class="sunit">°</span>` : '—'; const m = obj?.move != null ? `${obj.move.toFixed(2)}<span class="sunit">°</span>` : '—'; return `${s}<span class="sunit"> / </span>${m}`; },
      noDiff: true, group: 'spread',
      tooltip: 'Minimum ADS spread, standing / moving. Lower is more accurate.' },
    { lbl: 'Hipfire Spread', compute: w => ({ stand: w.spread?.hipStand?.[0], move: w.spread?.hipMove?.[0] }), unit: '',
      fmt: obj => { const s = obj?.stand != null ? `${obj.stand.toFixed(2)}<span class="sunit">°</span>` : '—'; const m = obj?.move != null ? `${obj.move.toFixed(2)}<span class="sunit">°</span>` : '—'; return `${s}<span class="sunit"> / </span>${m}`; },
      noDiff: true, group: 'spread',
      tooltip: 'Minimum hipfire spread, standing / moving. Lower is more accurate.' },
    { lbl: '3D/Map Spot', compute: w => ({ spot: w._worldSpot, minimap: w._minimapSpot }), unit: '',
      fmt: obj => { const s = obj && obj.spot > 0 ? `${Math.round(obj.spot)}<span class="sunit">m</span>` : '–'; const m = obj && obj.minimap > 0 ? `${Math.round(obj.minimap)}<span class="sunit">m</span>` : '–'; return `${s}<span class="sunit"> / </span>${m}`; },
      noDiff: true,
      tooltip: 'Spot-on-fire range: enemies within it see you in the world / on the minimap when you shoot. "–" means firing never spots you.' },
  ];
  const overviewLabels = {
    'Base Dmg': 'Base Damage',
    'HS Mult': 'HS/Limb Mult',
    'Bullet Vel': 'Bullet Velocity',
    'Mag Size': 'Magazine Size',
    'Strafe Spd': 'ADS Move Speed',
    'Sprint Rec': 'Sprint Recovery',
    'DRAW/HOLSTER SPEED': 'Draw/Holster',
    'Recoil/Shot': 'Recoil Amount',
    'Recoil Dir': 'Recoil Direction',
    'ADS Spread': 'ADS Spread',
    '3D/Map Spot': '3D/2D Spotting',
  };
  fields.splice(fields.findIndex(f => f.lbl === 'Recoil Dir'), 0, {
    lbl: 'Recoil Variation',
    k: 'recoilVar',
    unit: '\u00b0',
    fmt: v => v.toFixed(1),
    lowerBetter: true,
    group: 'recoil',
    tooltip: 'Horizontal randomness of each shot\'s recoil while ADS. Lower is more predictable.',
  });
  fields.splice(fields.findIndex(f => f.lbl === 'ADS Spread'), 0, {
    lbl: 'Spread Inc/Shot',
    // Manually selected semi-auto adds no spread per shot (ATTACHMENT_BUGS.md entry 26).
    compute: w => w._manualSingleNoBloom ? 0 : w.recoilIncAds,
    unit: '\u00b0',
    fmt: v => v.toFixed(2),
    lowerBetter: true,
    group: 'spread',
    tooltip: 'Bloom added per shot while ADS. Lower keeps sustained fire tighter.',
  });

  const cardValueHtml = f => {
    const getVal = w => {
      let value;
      try { value = f.compute ? f.compute(w) : w?.[f.k]; }
      catch (error) { reportDataError(new Error(`${w?.id} ${f.lbl}: ${error.message}`)); return null; }
      const valid = v => typeof v === 'number' ? Number.isFinite(v)
        : v && typeof v === 'object' ? Object.values(v).every(valid) : v != null;
      return valid(value) ? value : null;
    };
    const isEst = w => f.estFn ? f.estFn(w) : f.est;
    // Slots without a weapon show nothing; one weapon alone gets the single-value card.
    const present = builds.map((w, i) => ({ w, i })).filter(({ w }) => w);
    if (present.length < 2) {
      const { w, i } = present[0] ?? { w: w1, i: 0 };
      const v = w ? getVal(w) : null;
      return `<div class="sval c${i + 1}">${v == null ? '—' : f.fmt(v)}<span class="sunit">${f.unit}</span>${w && isEst(w) ? '<span class="sest">est</span>' : ''}</div>`;
    }
    // Every compare weapon's badge measures it against Weapon 1, and says so.
    const v1 = w1 ? getVal(w1) : null;
    const vs = ' title="Compared with Weapon 1"';
    const diffFrom = v2 => {
      if (f.noDiff || typeof v1 !== 'number' || typeof v2 !== 'number' || v1 === v2) return '';
      if (f.absDiff) {
        const delta = Math.round((-v2) - (-v1));
        return `<span class="diff"${vs} style="background:rgba(122,138,138,.12);color:var(--muted)">${delta > 0 ? '+' : ''}${delta}°</span>`;
      }
      if (f.absoluteDelta) {
        const delta = Math.round(v2 - v1);
        const better = (f.higherBetter && delta > 0) || (f.lowerBetter && delta < 0);
        return `<span class="diff ${better ? 'd-up' : 'd-dn'}"${vs}>${delta > 0 ? '+' : ''}${delta}m</span>`;
      }
      if (v1 !== 0 && v2 !== 0 && Number.parseFloat(f.fmt(v1)) !== 0 && Number.parseFloat(f.fmt(v2)) !== 0) {
        const pct = Math.round(Math.abs(v2 - v1) / Math.abs(v1) * 100);
        const better = (f.higherBetter && v2 > v1) || (f.lowerBetter && v2 < v1);
        // Sign shows the direction the raw number moved; color shows whether
        // that move is an improvement. A faster ADS time is "-12%" in green.
        const sign = v2 > v1 ? '+' : '-';
        return `<span class="diff ${better ? 'd-up' : 'd-dn'}"${vs}>${sign}${pct}%</span>`;
      }
      return '';
    };
    const rows = present.map(({ w, i }) => {
      const v = getVal(w);
      const est = isEst(w);
      return `<div class="scmp-row"><span class="sval c${i + 1}">${v != null ? f.fmt(v) : '—'}<span class="sunit">${f.unit}</span>${est ? '<span class="sest">est</span>' : ''}</span>${i ? diffFrom(v) : ''}</div>`;
    });
    return `<div class="scmp">${rows.join('')}</div>`;
  };

  // Group the stat cards into labeled, color-accented sections for scannability.
  const SEC_OF = {
    'Base Dmg': 'combat', 'HS Mult': 'combat', 'Fire Rate': 'combat', 'Bullet Vel': 'combat',
    'Mag Size': 'ammo', 'Tac Reload': 'ammo', 'Collateral Mult': 'ammo',
    'ADS Time': 'mobility', 'Strafe Spd': 'mobility', 'DRAW/HOLSTER SPEED': 'mobility', 'Sprint Rec': 'mobility',
    'Recoil/Shot': 'recoil', 'Recoil Variation': 'recoil', 'Recoil Dir': 'recoil',
    'Spread Inc/Shot': 'spread', 'ADS Spread': 'spread', 'Hipfire Spread': 'spread',
    '3D/Map Spot': 'conceal',
  };
  // Split the cards across two rows rather than
  // grouping by theme alone, which left the first row noticeably longer.
  const STAT_ROWS = [
    [
      { key: 'combat',   label: 'Combat',      color: '#c9a227' },
      { key: 'mobility', label: 'Mobility',    color: '#4f9c98' },
      { key: 'conceal',  label: 'Concealment', color: '#7f9a9a' },
    ],
    [
      { key: 'ammo',     label: 'Ammo',        color: '#78a840' },
      { key: 'recoil',   label: 'Recoil',      color: '#d8704a' },
      { key: 'spread',   label: 'Spread',      color: '#4d94d0' },
    ],
  ];
  for (const rowSecs of STAT_ROWS) {
    const row = document.createElement('div');
    row.className = 'sgrow';
    rowSecs.forEach(sec => {
      if (!sec) return;
      const secFields = fields.filter(f => (SEC_OF[f.lbl] || 'combat') === sec.key);
      if (!secFields.length) return;
      const block = document.createElement('div');
      block.className = 'sgroup';
      // Drives the group's flex basis and grow factor; see .sgroup in the
      // stylesheet. Spare row width splits by card count, so cards stay a
      // uniform width instead of the smallest group getting the widest cards.
      block.style.setProperty('--n', String(secFields.length));
      const hd = document.createElement('div');
      hd.className = 'sgroup-hd';
      hd.style.color = sec.color;
      hd.textContent = sec.label;
      block.appendChild(hd);
      const sg = document.createElement('div');
      sg.className = 'sgrid';
      secFields.forEach(f => {
        const card = document.createElement('div');
        card.className = 'scard';
        // A tooltip can depend on the build; with two weapons each gets its rows under its name.
        if (typeof f.tooltip === 'function') {
          const { text, html } = statTooltip(builds.map((w, slot) => w && { w, slot, tip: f.tooltip(w) }).filter(Boolean));
          if (text) { card.title = text; card.dataset.tipHtml = html; }
        } else if (f.tooltip) card.title = f.tooltip;
        card.innerHTML = `<div class="slbl">${overviewLabels[f.lbl] ?? f.lbl}</div>` + cardValueHtml(f);
        sg.appendChild(card);
      });
      block.appendChild(sg);
      row.appendChild(block);
    });
    grid.appendChild(row);
  }

  renderWeaponAttributes(grid, state, calculateWeaponAttributes);

}

// ── CHART ─────────────────────────────────────────────────────────────────────

function setChartMode(m) {
  state.chart.mode = m;
  const isTtk = m === 'ttk';
  if (!isTtk) {
    state.chart.showAds = false;
    state.chart.showRec = false;
    state.chart.showVel = false;
  }
  applyChartStateToDom();
  renderChart();
  renderBTK();
}
function toggleAdsToggle() {
  state.chart.showAds = !state.chart.showAds;
  applyChartStateToDom();
  renderChart();
  renderBTK();
}
function toggleRecToggle() {
  state.chart.showRec = !state.chart.showRec;
  applyChartStateToDom();
  renderChart();
  renderBTK();
}
function toggleVelToggle() {
  state.chart.showVel = !state.chart.showVel;
  applyChartStateToDom();
  renderChart();
  renderBTK();
}
function setBtkHS(n) { state.chart.btkHS = n; renderChart(); renderBTK(); }

const damageHeadroomMask = {
  id: 'damage-headroom-mask',
  beforeDatasetsDraw(chart) {
    if (chart.options.scales?.y?.max !== 105) return;
    const { chartArea, ctx, scales } = chart;
    const y100 = scales.y?.getPixelForValue(100);
    if (!chartArea || !Number.isFinite(y100) || y100 <= chartArea.top) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillRect(chartArea.left, chartArea.top, chartArea.right - chartArea.left, Math.max(0, y100 - chartArea.top + 1));
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(40,48,48,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(chartArea.left, y100);
    ctx.lineTo(chartArea.right, y100);
    ctx.stroke();
    ctx.restore();
  },
};

// The chart's read-out box: each weapon's value at the hovered range, else at
// the Soldier Target's distance, which keeps its dashed line throughout. The
// Chart.js tooltip is off, so this is the only box on the chart.
const distanceMarker = {
  id: 'distance-marker',
  afterDatasetsDraw(chart) {
    const { chartArea, ctx, scales } = chart;
    if (!chartArea) return;
    const last = (chart.data.labels?.length ?? 0) - 1;
    const pixelAt = range => {
      if (!Number.isFinite(range) || range < 0 || range > last) return null;
      const px = scales.x?.getPixelForValue(range);
      return Number.isFinite(px) && px >= chartArea.left && px <= chartArea.right ? px : null;
    };
    const target = isTargetGeometry() ? state.recoil.distance : null;
    const targetPx = pixelAt(target);
    const range = hoverRange ?? target;
    const px = pixelAt(range);
    const vline = (x, style, dash) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = 1;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, chartArea.top);
      ctx.lineTo(Math.round(x) + 0.5, chartArea.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
    };
    ctx.save();
    if (targetPx != null) vline(targetPx, 'rgba(221,227,227,.45)', [4, 4]);
    if (px != null && range !== target) vline(px, 'rgba(221,227,227,.22)', []);
    if (px == null || !chartReadout) { ctx.restore(); return; }
    // A small grid: the range over the weapon rows, then one column per figure,
    // shown when it applies to at least one weapon.
    const rows = chart.data.datasets
      .filter(ds => ds._weapon && !ds.isBand && !ds.isBaseline)
      .map(ds => ({ color: ds.borderColor, cells: chartReadout(ds._weapon, range) ?? [] }));
    const columns = [...Array(Math.max(0, ...rows.map(row => row.cells.length))).keys()]
      .filter(k => rows.some(row => row.cells[k]?.applies));
    const labelOf = k => rows.find(row => row.cells[k])?.cells[k].label.toUpperCase() ?? '';
    const valueFont = '600 10px "Segoe UI", system-ui, sans-serif';
    const headFont = '600 9px "Segoe UI", system-ui, sans-serif';
    const lineHeight = 13, pad = 5, gap = 10;
    const measure = (text, font, spacing = '0px') => {
      ctx.font = font;
      ctx.letterSpacing = spacing;
      return ctx.measureText(text).width;
    };
    const rangeText = `${range} m`;
    // Each weapon row is labelled with the figure it shows, in the weapon's colour.
    const rowLabel = (state.chart.mode ?? 'dmg').toUpperCase();
    const firstW = Math.max(measure(rangeText, valueFont), measure(rowLabel, valueFont));
    const widths = columns.map(k => Math.max(
      measure(labelOf(k), headFont, '.5px'),
      ...rows.map(row => measure(row.cells[k]?.value ?? '', valueFont))));
    const boxW = Math.ceil(firstW + widths.reduce((sum, w) => sum + gap + w, 0)) + pad * 2;
    // The last row's text ends short of its line height, so the box does too.
    const boxH = (rows.length + 1) * lineHeight + pad * 2 - 5;
    // Beside the line, on whichever side and at whichever end of the plot
    // covers the fewest line points: right of the line and at the top when
    // nothing separates the choices, as the box has always sat.
    // A line counts where it passes through the box; a shaded limb band counts
    // where any of its span, from its weapon's line (the dataset before it)
    // to its own edge, lies inside.
    const sets = chart.data.datasets;
    const covered = (left, top) => {
      const from = Math.max(0, Math.ceil(scales.x.getValueForPixel(left)));
      const to = Math.min(last, Math.floor(scales.x.getValueForPixel(left + boxW)));
      let n = 0;
      sets.forEach((ds, i) => {
        if (!ds._weapon || ds.isBaseline) return;
        const edge = ds.isBand ? sets[i - 1] : null;
        for (let r = from; r <= to; r++) {
          const y = scales.y.getPixelForValue(ds.data[r]);
          const y2 = edge ? scales.y.getPixelForValue(edge.data[r]) : y;
          if (Math.max(y, y2) >= top && Math.min(y, y2) <= top + boxH) n++;
        }
      });
      return n;
    };
    const sides = [px + 6, px - 6 - boxW].filter(x => x >= chartArea.left && x + boxW <= chartArea.right);
    if (!sides.length) sides.push(px + 6 + boxW > chartArea.right ? px - 6 - boxW : px + 6);
    const ends = [chartArea.top + 4, chartArea.bottom - 4 - boxH];
    let left = sides[0], top = ends[0], best = Infinity;
    for (const y of ends) for (const x of sides) {
      const n = covered(x, y);
      if (n < best) { best = n; left = x; top = y; }
    }
    ctx.fillStyle = 'rgba(12,14,14,.85)';
    ctx.fillRect(left, top, boxW, boxH);
    ctx.strokeStyle = '#283030';
    ctx.strokeRect(Math.round(left) + 0.5, Math.round(top) + 0.5, boxW - 1, boxH - 1);
    ctx.textBaseline = 'top';
    ctx.font = valueFont;
    ctx.letterSpacing = '0px';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#dde3e3';
    ctx.fillText(rangeText, left + pad, top + pad);
    rows.forEach((row, i) => {
      ctx.fillStyle = row.color;
      ctx.fillText(rowLabel, left + pad, top + pad + (i + 1) * lineHeight);
    });
    ctx.textAlign = 'right';
    let x = left + pad + firstW;
    columns.forEach((k, c) => {
      x += gap + widths[c];
      ctx.font = headFont;
      ctx.letterSpacing = '.5px';
      ctx.fillStyle = '#7a8a8a';
      ctx.fillText(labelOf(k), x, top + pad + 1);
      ctx.font = valueFont;
      ctx.letterSpacing = '0px';
      rows.forEach((row, i) => {
        ctx.fillStyle = row.color;
        ctx.fillText(row.cells[k]?.value ?? '', x, top + pad + (i + 1) * lineHeight);
      });
    });
    ctx.restore();
  },
};

function updateDmgChart(ctx, config) {
  if (!dmgChart) {
    dmgChart = new Chart(ctx, config);
  } else {
    dmgChart.config.type = config.type;
    dmgChart.data = config.data;
    dmgChart.options = config.options;
    dmgChart.update('none');
  }
  syncLegendPad(dmgChart);
}

// Where compared weapons' lines coincide, dash the upper line (Chart.js paints
// lower dataset indices last, so on top) so the colour beneath shows through
// the gaps as an alternating line.
function dashOverlap(datasets) {
  const solids = datasets.filter(ds => ds._weapon && !ds.isBand && !ds.isBaseline && !ds.borderDash);
  solids.slice(0, -1).forEach((top, i) => {
    const under = solids.slice(i + 1);
    const same = (ds, k) => top.data[k] === ds.data[k];
    top.segment = {
      borderDash: ctx => under.some(ds => same(ds, ctx.p0DataIndex) && same(ds, ctx.p1DataIndex)) ? [5, 5] : undefined,
    };
  });
}

// The x-axis title shares its row with the legend. It is drawn here rather than
// by the scale so it can sit centred over the plot until the legend would reach
// it, then slide left to stay clear. Only when the legend would not fit beside
// the title even at the far left does the legend get a row of its own beneath.
const X_AXIS_TITLE = 'Range (m)';
const X_TITLE_PAD = 17;      // the title row under the tick labels
const LEGEND_RIGHT = 6;      // #chartLegend's right offset inside the chart box
const TITLE_LEGEND_GAP = 10;
function xTitleFont() { return `11px ${Chart.defaults.font.family}`; }
function xTitleWidth(ctx) {
  ctx.save(); ctx.font = xTitleFont();
  const width = ctx.measureText(X_AXIS_TITLE).width;
  ctx.restore();
  return width;
}
/** Where the legend starts, in chart pixels; Infinity when there is no legend. */
function legendLeft(chart) {
  const legEl = document.getElementById('chartLegend');
  return legEl && legEl.offsetWidth ? chart.width - LEGEND_RIGHT - legEl.offsetWidth : Infinity;
}
const axisTitle = {
  id: 'axisTitle',
  afterDraw(chart) {
    const { ctx, chartArea: area } = chart;
    if (!area) return;
    const half = xTitleWidth(ctx) / 2;
    const pad = chart.options.layout.padding.bottom;
    const ownRow = pad > X_TITLE_PAD;
    const centre = (area.left + area.right) / 2;
    const limit = ownRow ? Infinity : legendLeft(chart) - TITLE_LEGEND_GAP - half;
    const x = Math.max(area.left + half, Math.min(centre, limit));
    // With the legend on its own row the title sits above it.
    const y = chart.height - 2 - (ownRow ? pad - X_TITLE_PAD : 0);
    ctx.save();
    ctx.font = xTitleFont();
    ctx.fillStyle = '#7a8a8a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(X_AXIS_TITLE, x, y);
    ctx.restore();
  },
};
function chartLegendPad(chart) {
  const legEl = document.getElementById('chartLegend');
  const area = chart.chartArea;
  if (!legEl || !legEl.offsetWidth || !area) return X_TITLE_PAD;
  const fits = legendLeft(chart) - TITLE_LEGEND_GAP >= area.left + xTitleWidth(chart.ctx);
  return fits ? X_TITLE_PAD : X_TITLE_PAD + legEl.offsetHeight + 2;
}
// The chart resizes itself without a re-render, so the legend row follows here.
function syncLegendPad(chart) {
  const pad = chartLegendPad(chart);
  if (chart.options.layout.padding.bottom === pad) return;
  chart.options.layout.padding.bottom = pad;
  requestAnimationFrame(() => chart.update('none'));
}

function renderChart() {
  if (!document.getElementById('dmgChart').clientWidth) return;
  scheduleUrlSync();

  const builds = shownBuilds();
  // Each weapon with its slot, so its colour follows the slot.
  const shown = builds.map((w, slot) => ({ w, slot })).filter(({ w }) => w);
  const { mode, btkHS, showAds, showRec, showVel } = state.chart;
  const mr = maxRange(builds);
  const labels = []; for (let r = 0; r <= mr; r++) labels.push(r);
  const ctx = document.getElementById('dmgChart');

  const legEl = document.getElementById('chartLegend');
  if (legEl) {
    let legHtml = shown
      .map(({ w, slot }) => `<div class="rc-legend-item"><div class="rc-legend-dot" style="background:${SLOT_COLORS[slot]}"></div><span>${chartWeaponDisplayLabel(w)}</span></div>`).join('');
    legEl.innerHTML = legHtml;
  }

  const missingDamage = builds.some(weapon => weapon && (!Array.isArray(weapon.dmg) || weapon.dmg.length === 0
    || (mode !== 'dmg' && (!Number.isFinite(weapon._hsMult) || !Number.isFinite(weapon._limbMult)))
    || (mode === 'ttk' && !Number.isFinite(weaponRpm(weapon)))));
  if (missingDamage) {
    if (dmgChart) {
      dmgChart.destroy();
      dmgChart = null;
    }
    if (legEl) legEl.innerHTML += '<div class="rc-legend-item" style="color:var(--muted);margin-left:auto">Damage/BTK/TTK unavailable for a selected weapon.</div>';
    return;
  }

  if (mode === 'btk') {
    const btkDs = (w, color, label, slot, headshots = btkHS, baseline = false) => ({
      label, data: labels.map(r => getBTKWithHits(w, r, headshots)),
      borderColor: color, backgroundColor: 'transparent',
      borderWidth: baseline ? 1.5 : 2, borderDash: baseline ? [6, 5] : undefined,
      pointRadius: 0, tension: 0, stepped: 'before',
      isBaseline: baseline, _weaponSlot: slot, _weapon: w,
    });
    // Limb band: soft fill between the all-chest line and the all-limb worst case.
    const bandDs = (w, fillColor, slot) => ({
      label: `${chartWeaponDisplayLabel(w)} (limbs)`,
      data: labels.map(r => getBTKWithHits(w, r, btkHS, limbMult(w))),
      borderColor: 'transparent', backgroundColor: fillColor,
      borderWidth: 0, pointRadius: 0, tension: 0, stepped: 'before',
      fill: '-1', isBand: true, order: BAND_ORDER, _weaponSlot: slot, _weapon: w,
    });
    const datasets = [];
    if (btkHS > 0) shown.forEach(({ w, slot }) =>
      datasets.push(btkDs(w, slotRgba(slot, 0.28), `${chartWeaponDisplayLabel(w)} (0 HS)`, slot + 1, 0, true)));
    shown.forEach(({ w, slot }) => {
      datasets.push(btkDs(w, SLOT_COLORS[slot], chartWeaponDisplayLabel(w), slot + 1));
      if (limbMult(w) !== 1) datasets.push(bandDs(w, slotRgba(slot, BAND_ALPHA), slot + 1));
    });
    dashOverlap(datasets);
    const yMax = Math.max(9, ...datasets.flatMap(ds => ds.data));
    // Bullet view: bullet counts only, no timings.
    chartReadout = (w, r) => {
      const chest = getBTKWithHits(w, r, btkHS);
      const limb = getBTKWithHits(w, r, btkHS, limbMult(w));
      return [
        { label: 'Chest', value: `${chest}`, applies: true },
        { label: 'Limbs', value: `${limb}`, applies: limb !== chest },
      ];
    };
    updateDmgChart(ctx, {
      type: 'line', data: { labels, datasets }, plugins: [damageHeadroomMask, distanceMarker, chartTableHover, axisTitle],
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        layout: { padding: { bottom: X_TITLE_PAD } }, onResize: syncLegendPad,
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: {
          x: chartXAxis(mr),
          y: { min: 1, max: yMax, title: { display: true, text: 'Bullets to Kill', color: '#7a8a8a', font: { size: 11 } }, ticks: { color: '#7a8a8a', stepSize: 1, precision: 0 }, grid: { color: 'rgba(40,48,48,0.6)' } },
        },
      },
    });
    return;
  }

  if (mode === 'ttk') {
    const ttkAt = (w, r, zoneMult = 1) => {
      const btk = getBTKWithHits(w, r, btkHS, zoneMult);
      const firingTtk = getTTK(w, btk);
      if (firingTtk == null) return null;
      const flightTime = showVel ? flightTimeAtDistance(w._projectileModel, r) : 0;
      if (flightTime == null) return null;
      return firingTtk + (showAds ? (w._adsTimeMs ?? 0) : 0)
        + (showRec ? (w._sprintRecoveryMs ?? 0) : 0) + flightTime * 1000;
    };
    const fmtTtkAt = value => value == null ? fmtTTK(null) : fmtTTK(Math.round(value));
    const ttkDs = (w, color, label, zoneMult = 1, band = false) => ({
      label, data: labels.map(r => ttkAt(w, r, zoneMult)),
      borderColor: band ? 'transparent' : color, backgroundColor: band ? color : 'transparent',
      borderWidth: band ? 0 : 2, pointRadius: 0, tension: 0, stepped: 'before',
      fill: band ? '-1' : false, isBand: band, order: band ? BAND_ORDER : 0, _weapon: w,
    });
    const datasets = [];
    shown.forEach(({ w, slot }) => {
      datasets.push(ttkDs(w, SLOT_COLORS[slot], chartWeaponDisplayLabel(w)));
      if (limbMult(w) !== 1) datasets.push(ttkDs(w, slotRgba(slot, BAND_ALPHA), `${chartWeaponDisplayLabel(w)} (limbs)`, limbMult(w), true));
    });
    dashOverlap(datasets);
    const allVals = datasets.flatMap(d => d.data).filter(v => v > 0);
    const yMax = allVals.length ? Math.ceil(Math.max(...allVals) / 100) * 100 + 100 : 1000;
    // Time view: timings only, no bullet counts.
    // Chest and limbs are the totals; ADS, recovery and flight show what the toggles add.
    chartReadout = (w, r) => {
      const btk = getBTKWithHits(w, r, btkHS);
      const limbBtk = getBTKWithHits(w, r, btkHS, limbMult(w));
      return [
        { label: 'Chest', value: fmtTtkAt(ttkAt(w, r)), applies: true },
        { label: 'Limbs', value: fmtTtkAt(ttkAt(w, r, limbMult(w))), applies: limbBtk !== btk },
        { label: 'ADS', value: `${formatMilliseconds(w._adsTimeMs ?? 0)}ms`, applies: showAds },
        { label: 'Recovery', value: `${formatMilliseconds(w._sprintRecoveryMs ?? 0)}ms`, applies: showRec },
        { label: 'Flight', value: `${Math.round((flightTimeAtDistance(w._projectileModel, r) ?? 0) * 1000)}ms`, applies: showVel },
      ];
    };
    updateDmgChart(ctx, {
      type: 'line', data: { labels, datasets }, plugins: [damageHeadroomMask, distanceMarker, chartTableHover, axisTitle],
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        layout: { padding: { bottom: X_TITLE_PAD } }, onResize: syncLegendPad,
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: {
          x: chartXAxis(mr),
          y: { min: 0, max: yMax, title: { display: true, text: `${['Time to Kill', showAds && 'ADS', showRec && 'REC', showVel && 'Flight'].filter(Boolean).join(' + ')} (ms)`, color: '#7a8a8a', font: { size: 11 } }, ticks: { color: '#7a8a8a', stepSize: 100 }, grid: { color: 'rgba(40,48,48,0.6)' } },
        },
      },
    });
    return;
  }

  // Damage chart
  const dmgAt = (w, r, zoneMult = 1) => Math.min(100, damagePerShotAtRange(w, r) * zoneMult);
  // Distinct ranges with different damage encode gradual falloff. This includes
  // buckshot; slug and rifle curves use repeated ranges for instant tier drops.
  const steppedFor = w => w.dmg.some((point, index, curve) => index > 0
    && point.r > curve[index - 1].r && point.d !== curve[index - 1].d) ? false : 'before';
  const buildDs = (w, color, label) => ({
    label, data: labels.map(r => +dmgAt(w, r).toFixed(2)),
    borderColor: color, backgroundColor: 'transparent',
    borderWidth: 2, pointRadius: 0, tension: 0, stepped: steppedFor(w), _weapon: w,
  });
  // Limb band: soft fill between the chest damage curve and the limb damage curve.
  const limbDs = (w, fillColor) => ({
    label: `${chartWeaponDisplayLabel(w)} (limbs)`,
    data: labels.map(r => +dmgAt(w, r, limbMult(w)).toFixed(2)),
    borderColor: 'transparent', backgroundColor: fillColor,
    borderWidth: 0, pointRadius: 0, tension: 0, stepped: steppedFor(w),
    fill: '-1', isBand: true, order: BAND_ORDER, _weapon: w,
  });
  const datasets = [];
  shown.forEach(({ w, slot }) => {
    datasets.push(buildDs(w, SLOT_COLORS[slot], chartWeaponDisplayLabel(w)));
    if (limbMult(w) !== 1) datasets.push(limbDs(w, slotRgba(slot, BAND_ALPHA)));
  });
  dashOverlap(datasets);
  const dmgYMax = damageYMax(builds);
  // Damage view: damage only. Bullet and time counts live in their own views.
  chartReadout = (w, r) => {
    const d = w.pellets ? getDmg(w, r) * w.pellets : getDmg(w, r);
    if (!Number.isFinite(d)) return null;
    // Uncapped: damage above 100 matters for what is left after penetration.
    const zones = limbMult(w) !== 1;
    return [
      { label: 'Chest', value: d.toFixed(1), applies: true },
      { label: 'Limbs', value: (d * limbMult(w)).toFixed(1), applies: zones },
      { label: 'Head', value: (d * zoneMultiplierForWeapon(w, 'head')).toFixed(1), applies: zones },
    ];
  };
  updateDmgChart(ctx, {
    type: 'line', data: { labels, datasets }, plugins: [damageHeadroomMask, distanceMarker, chartTableHover, axisTitle],
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      layout: { padding: { bottom: X_TITLE_PAD } }, onResize: syncLegendPad,
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: {
        x: chartXAxis(mr),
        y: { min: 0, max: dmgYMax, title: { display: true, text: 'Damage per shot', color: '#7a8a8a', font: { size: 11 } }, ticks: { color: '#7a8a8a' }, grid: { color: 'rgba(40,48,48,0.6)' }, afterBuildTicks: scale => {
          scale.ticks = scale.ticks.filter(t => Number(t.value) <= 100);
          if (dmgYMax === 105 && !scale.ticks.some(t => Number(t.value) === 100)) scale.ticks.push({ value: 100 });
          scale.ticks.sort((a, b) => Number(a.value) - Number(b.value));
        } },
      },
    },
  });
}

// Per-shot body damage, matching the chart's read-out (pellet loads show the full shot).
function btkDmgText(w, r) {
  const d = w.pellets ? getDmg(w, r) * w.pellets : getDmg(w, r);
  return Number.isFinite(d) ? d.toFixed(1) : '—';
}
/** A kill-table BTK cell: chest, or chest–limbs when the limb multiplier changes it. */
function btkBtkText(w, r) {
  const { btkHS } = state.chart;
  const b = getBTKWithHits(w, r, btkHS), bl = getBTKWithHits(w, r, btkHS, limbMult(w));
  if (!Number.isFinite(b) || !Number.isFinite(bl)) return '—';
  return bl !== b ? `${b}–${bl}` : `${b}`;
}
/** Time to kill at a range for a bullet count, with the chart's ADS, recovery and flight
 *  additions; null when the weapon lacks the data. */
function btkTtkAt(w, range, btk) {
  const { showAds, showRec, showVel } = state.chart;
  const firingTtk = getTTK(w, btk);
  if (firingTtk == null) return null;
  const flightTime = showVel ? flightTimeAtDistance(w._projectileModel, range) : 0;
  if (flightTime == null) return null;
  return firingTtk + (showAds ? (w._adsTimeMs ?? 0) : 0)
    + (showRec ? (w._sprintRecoveryMs ?? 0) : 0) + flightTime * 1000;
}
/** A kill-table TTK cell: chest, or chest–limbs when the limb multiplier changes the count. */
function btkTtkText(w, r) {
  const { btkHS } = state.chart;
  const fmt = value => value == null ? fmtTTK(null) : fmtTTK(Math.round(value));
  const b = getBTKWithHits(w, r, btkHS), bl = getBTKWithHits(w, r, btkHS, limbMult(w));
  if (!Number.isFinite(b) || !Number.isFinite(bl)) return '—';
  return bl !== b
    ? `${fmt(btkTtkAt(w, r, b)).replace(/ms$/, '')}–${fmt(btkTtkAt(w, r, bl))}`
    : fmt(btkTtkAt(w, r, b));
}

function renderBTK() {
  if (!document.getElementById('btkArea').getClientRects().length) return;
  const builds = shownBuilds();
  const shown = builds.map((w, slot) => ({ w, slot })).filter(({ w }) => w);
  const { showAds, showRec, showVel } = state.chart;
  const ranges = btkRanges(builds);
  const ttkHdr = ['TTK', showAds && 'ADS', showRec && 'REC', showVel && 'Flight'].filter(Boolean).join('+');
  // The title row names each weapon shown, in its colour, over its columns.
  document.getElementById('btkWeapons').innerHTML = shown
    .map(({ w, slot }) => `<span style="color:var(${SLOT_CSS_VARS[slot]})">${escapeHtml(chartWeaponDisplayLabel(w))}</span>`)
    .join('');
  let html = '<table class="btk-tbl"><thead><tr><th>RANGE</th>';
  shown.forEach(({ slot }) => {
    const c = `style="color:var(${SLOT_CSS_VARS[slot]})"`;
    html += `<th ${c}>DMG</th><th ${c}>BTK</th><th ${c}>${ttkHdr}</th>`;
  });
  html += '</tr></thead><tbody>';
  const dmgTxt = btkDmgText;
  // Each cell shows chest–limb ranges when the limb multiplier changes the outcome;
  // the same helpers decide which row the target marker and chart hover light.
  const cells = (w, r) => ({ bTxt: btkBtkText(w, r), tTxt: btkTtkText(w, r) });
  const prev = shown.map(() => null);
  ranges.forEach(r => {
    html += `<tr data-range="${r}"><td class="rng">${r}m</td>`;
    shown.forEach(({ w, slot }, k) => {
      const { bTxt, tTxt } = cells(w, r);
      const chg = prev[k] !== null && bTxt !== prev[k];
      html += `<td class="tv">${dmgTxt(w, r)}</td><td class="bv${chg ? ` bchg${slot ? slot + 1 : ''}` : ''}">${bTxt}</td><td class="tv">${tTxt}</td>`;
      prev[k] = bTxt;
    });
    html += '</tr>';
  });
  html += '</tbody></table>';
  document.getElementById('btkArea').innerHTML = html;
  spaceBtkColumns();
  syncDistanceMarker();
}

/** Mark the Soldier Target's distance on the damage chart and the BTK table.
 *  The marked row says which distance it stands for; a row whose title the
 *  hover bubble has taken over (data-tip) keeps it until the pointer leaves. */
function syncDistanceMarker() {
  dmgChart?.update('none');
  const at = isTargetGeometry() ? btkRowForRange(state.recoil.distance) : null;
  for (const row of document.querySelectorAll('#btkArea tbody tr[data-range]')) {
    row.classList.toggle('at-distance', row === at);
    if (row.dataset.tip !== undefined) continue;
    if (row === at) row.title = `Values at the target distance (${state.recoil.distance} m)`;
    else row.removeAttribute('title');
  }
}
/** The kill-table row that shows a range's values: the nearest row (the lower
 *  on a tie) whose DMG, BTK and TTK text for every weapon match the text at
 *  that range itself; none when no row does. With flight time on, the TTK
 *  changes every metre, so only a row at the range itself can match. */
function btkRowForRange(range) {
  if (!Number.isFinite(range)) return null;
  const weapons = shownBuilds().filter(Boolean);
  const want = weapons.flatMap(w => [btkDmgText(w, range), btkBtkText(w, range), btkTtkText(w, range)]).join('|');
  let best = null, bestGap = Infinity;
  for (const row of document.querySelectorAll('#btkArea tbody tr[data-range]')) {
    const have = weapons.flatMap((w, k) => [1, 2, 3].map(c => row.cells[c + k * 3]?.textContent)).join('|');
    const gap = Math.abs(Number(row.dataset.range) - range);
    if (have === want && gap < bestGap) { best = row; bestGap = gap; }
  }
  return best;
}
// ── CHART ↔ TABLE HOVER ───────────────────────────────────────────────────────
// The chart and the kill table are two views of the same ranges, so pointing
// at one shows the same range in the other: the chart's read-out box moves to
// it and the matching row is lit. Classes and a chart redraw only: hovering
// never re-renders either.
function setBtkHoverRow(row) {
  document.querySelectorAll('#btkArea tbody tr.is-hover').forEach(r => { if (r !== row) r.classList.remove('is-hover'); });
  row?.classList.add('is-hover');
}
/** Move the read-out box to a range (null: back to the target distance). */
function setHoverRange(range) {
  if (range === hoverRange) return;
  hoverRange = range;
  dmgChart?.update('none');
}
/** The range under the chart pointer. A plugin rather than onHover: Chart.js
 *  calls onHover only inside the plot area, so it could not clear the range
 *  when the pointer moves onto the axes. */
const chartTableHover = {
  id: 'chart-table-hover',
  afterEvent(chart, args) {
    const { event, inChartArea } = args;
    // Chart.js delivers events a frame late; its mouseout would clear a row the
    // pointer has since reached, so the canvas's own mouseleave handles leaving.
    if (event.type === 'mouseout') return;
    let range = hoverRange;
    if (!inChartArea) range = null;
    // Chart.js delivers a touch tap as mousedown, so a tap selects a range too.
    else if (event.type === 'mousemove' || event.type === 'mousedown' || event.type === 'click') {
      const items = chart.getElementsAtEventForMode(event, 'index', { intersect: false }, false);
      range = items.length ? items[0].index : null;
    } else return;
    // Redrawn by Chart.js after this event, rather than updated from inside it.
    if (range !== hoverRange) { hoverRange = range; args.changed = true; }
    setBtkHoverRow(range == null ? null : btkRowForRange(range));
  },
};
function bindChartTableHover() {
  document.getElementById('dmgChart')?.addEventListener('mouseleave', () => {
    setHoverRange(null);
    setBtkHoverRow(null);
  });
  const area = document.getElementById('btkArea');
  if (!area) return;
  // Bound once on the container, since the table is rebuilt on every render.
  let hovered = null;
  area.addEventListener('mouseover', e => {
    const row = e.target.closest?.('tbody tr[data-range]') ?? null;
    if (row === hovered) return;
    hovered = row;
    setHoverRange(row ? Number(row.dataset.range) : null);
    setBtkHoverRow(row);
  });
  area.addEventListener('mouseleave', () => {
    if (!hovered) return;
    hovered = null;
    setHoverRange(null);
    setBtkHoverRow(null);
  });
}

// Give every BTK column its longest value plus an equal share of the spare width,
// so the gap after each column's widest text is the same. CSS table layout shares
// spare width by content size instead, and calc() column widths collapse to equal widths.
let btkResizeObserver = null;
let btkSpacedWidth = null;
let btkRowWidth = null;
// Beside the kill table the chart keeps at least this width; past it the table scrolls.
const CHART_MIN_WIDTH = 340;
function spaceBtkColumns() {
  const area = document.getElementById('btkArea');
  const table = area.querySelector('table');
  if (!table) return;
  const column = area.closest('.chart-column-table');
  const row = column?.parentElement;
  if (!btkResizeObserver && typeof ResizeObserver !== 'undefined') {
    btkResizeObserver = new ResizeObserver(() => {
      if (area.clientWidth !== btkSpacedWidth || (row && row.clientWidth !== btkRowWidth)) spaceBtkColumns();
    });
    btkResizeObserver.observe(area);
    if (row) btkResizeObserver.observe(row);
  }
  table.querySelector('colgroup')?.remove();
  table.style.tableLayout = '';
  table.style.width = 'max-content';
  const headers = [...table.querySelectorAll('thead th')];
  const natural = headers.map(th => th.getBoundingClientRect().width);
  table.style.width = '';
  // Side by side, the table column takes the width its text needs without
  // wrapping (never less than half the panel) and the chart gives up the rest,
  // down to CHART_MIN_WIDTH. Stacked, the column spans the panel.
  if (column && row) {
    btkRowWidth = row.clientWidth;
    if (getComputedStyle(row).flexDirection === 'row') {
      const cs = getComputedStyle(column);
      const need = Math.ceil(natural.reduce((sum, w) => sum + w, 0) + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight));
      const width = Math.max(0, Math.min(btkRowWidth - CHART_MIN_WIDTH, Math.max((btkRowWidth - 1) / 2, need)));
      column.style.flex = `0 0 ${width}px`;
    } else column.style.flex = '';
  }
  btkSpacedWidth = area.clientWidth;
  const spare = btkSpacedWidth - natural.reduce((sum, w) => sum + w, 0);
  // Narrower than its text: the table keeps every cell on one line and scrolls in its box.
  if (!headers.length || spare <= 0) { table.style.width = 'max-content'; placeBtkWeaponNames(headers, natural); return; }
  // The spare goes to the gaps between columns, weighted: a full share between
  // weapon columns, none after the last column (so its text ends at the panel
  // edge), and after Range a full share with two weapons but half with one,
  // where three columns across the width left a chasm before DMG.
  const colgroup = document.createElement('colgroup');
  const rangeShare = natural.length > 4 ? 1 : 0.5;
  const weight = i => (i === natural.length - 1 ? 0 : i === 0 ? rangeShare : 1);
  const total = natural.reduce((sum, _, i) => sum + weight(i), 0) || 1;
  natural.forEach((w, i) => {
    const col = document.createElement('col');
    col.style.width = `${w + spare * weight(i) / total}px`;
    colgroup.appendChild(col);
  });
  table.prepend(colgroup);
  table.style.tableLayout = 'fixed';
  placeBtkWeaponNames(headers, natural);
}
// A narrow screen scrolls the kill table sideways in its own box; the names
// over its columns follow it.
let btkNameColumns = null;
function followBtkScroll() {
  const area = document.getElementById('btkArea');
  if (area?.dataset.followsScroll) return;
  area.dataset.followsScroll = '1';
  area.addEventListener('scroll', () => {
    if (btkNameColumns) placeBtkWeaponNames(btkNameColumns.headers, btkNameColumns.natural);
  }, { passive: true });
}
/** Set each shown weapon's name on the title row over its own columns:
 *  centred, with its rule, between the start of its DMG header text and the
 *  end of its TTK column's text (the column itself may be wider). */
function placeBtkWeaponNames(headers, natural) {
  btkNameColumns = { headers, natural };
  followBtkScroll();
  const names = [...document.querySelectorAll('#btkWeapons > span')];
  const head = document.querySelector('.chart-table-head');
  if (!names.length || !head) return;
  const headLeft = head.getBoundingClientRect().left;
  names.forEach((span, i) => {
    const dmg = headers[1 + i * 3], ttk = headers[3 + i * 3];
    if (!dmg || !ttk) return;
    const left = dmg.getBoundingClientRect().left + parseFloat(getComputedStyle(dmg).paddingLeft);
    const right = ttk.getBoundingClientRect().left + natural[3 + i * 3] - parseFloat(getComputedStyle(ttk).paddingRight);
    span.style.left = `${left - headLeft}px`;
    span.style.setProperty('--btk-name-w', `${Math.max(0, right - left)}px`);
  });
}

// ── RECOIL / SPREAD ────────────────────────────────────────────────────────────

function parseSpreadBulletSpec(spec, shotCount) {
  const text = spec.trim().toLowerCase();
  if (!text) return [];
  if (text === 'all') return Array.from({ length: shotCount }, (_, i) => i + 1);
  const everyMatch = text.match(/^every\s+(\d+)$/);
  if (everyMatch) {
    const step = Math.max(1, Math.round(Number(everyMatch[1])));
    const out = [];
    for (let s = 1; s <= shotCount; s += step) out.push(s);
    return out;
  }
  const out = [];
  text.split(/[,;\s]+/).forEach(part => {
    if (!part) return;
    const rng = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rng) {
      const a = Math.round(Number(rng[1])), b = Math.round(Number(rng[2]));
      // Clip to the displayed shots before expanding so a huge endpoint cannot stall the page.
      for (let v = Math.max(1, Math.min(a, b)); v <= Math.min(shotCount, Math.max(a, b)); v++) out.push(v);
      return;
    }
    const v = Math.round(Number(part));
    if (Number.isFinite(v)) out.push(v);
  });
  return out.filter(v => v >= 1 && v <= shotCount);
}
/**
 * Named preset bubble samples include Shot 1 to show first-shot spread,
 * especially useful for movement and hipfire. Spread then climbs fast over the next few
 * shots before flattening at the effective maximum, so the default samples
 * geometrically — dense early, sparse across the plateau — and adapts to
 * whatever burst length is set rather than assuming 20.
 */
function spreadGrowthCurve(shotCount) {
  if (shotCount < 2) return [];
  const out = [];
  for (let v = 2; v < shotCount; v = Math.max(v + 1, Math.round(v * 1.6))) out.push(v);
  out.push(shotCount);
  return out;
}
function spreadPresetShots(preset, shotCount) {
  switch (preset) {
    case 'all':    return Array.from({ length: Math.max(0, shotCount) }, (_, i) => i + 1);
    case 'early':  return [1, 2, 3, 4, 5, 6].filter(v => v <= shotCount);
    case 'custom': return parseSpreadBulletSpec(document.getElementById('rcSpreadShotsInput')?.value ?? '', shotCount);
    default: {
      const growth = spreadGrowthCurve(shotCount);
      return shotCount >= 1 ? [1, ...growth] : growth;
    }
  }
}
function getSpreadBulletIdxs(N) {
  const values = spreadPresetShots(state.recoil.spreadPreset, N);
  const bullets = values.length ? values : spreadGrowthCurve(N);
  return [...new Set(bullets)].map(v => v - 1);
}
function selectedRecoilShotCount() {
  const input = document.getElementById('rcShotCountInput');
  return Math.max(1, Math.min(100, Math.round(+(input?.value ?? 20) || 20)));
}
function syncRecoilShotCount() {
  const count = selectedRecoilShotCount();
  const input = document.getElementById('rcShotCountInput');
  if (input) input.value = count;
  renderRecoil();
}

// The slider is the whole control: 0% is "no compensation", so there is no
// separate on/off toggle to keep in sync with it.
function syncCompensationControls() {
  const level = state.recoil.compensationLevel;
  const range = document.getElementById('rcCompRange');
  const readout = document.getElementById('rcCompReadout');
  const inRange = state.recoil.view === 'range';
  if (range) {
    range.value = level; paintRange(range);
    range.disabled = inRange;
    range.title = inRange
      ? 'In the Firing Range your mouse is the recoil control.'
      : 'How much of the expected recoil the shooter pulls back down. 0% is no compensation.';
  }
  if (readout) readout.textContent = inRange ? 'mouse' : `${level}%`;
}
function syncCompensationLevel() {
  const el = document.getElementById('rcCompRange');
  const raw = +(el?.value ?? 0);
  state.recoil.compensationLevel = Math.max(0, Math.min(125, Math.round(Number.isFinite(raw) ? raw : 0)));
  syncCompensationControls();
  renderRecoil();
}
function toggleRecoilLayer(layer) {
  if (!(layer in state.recoil.layers)) return;
  state.recoil.layers[layer] = !state.recoil.layers[layer];
  const l = state.recoil.layers;
  if (!l.scatter && !l.spray && !l.path && !l.spread && !l.cone) l[layer] = true;
  renderRecoil();
}
function toggleRecoilCrosshair() {
  state.recoil.crosshair = !state.recoil.crosshair;
  renderRecoil();
}
function setRecoilAim(aim) {
  state.recoil.aim = aim === 'hip' ? 'hip' : 'ads';
  setSimContext({ aimState: state.recoil.aim });
  renderRecoil();
}
function setRecoilStance(stance) {
  state.recoil.stance = stance === 'move' || stance === 'mount' ? stance : 'stand';
  setSimContext({ stanceState: state.recoil.stance });
  renderRecoil();
}
function applyViewLayers(view) {
  const saved = state.recoil.savedLayers[view];
  if (saved) state.recoil.layers = { ...saved };
}
/**
 * The soldier PNG is only fetched once the target view is actually shown, so
 * every route into that view has to ask for it: the tab, and a link or popout
 * that lands there directly without ever passing through setRecoilView().
 */
function requestTargetImage() {
  if (!document.getElementById('rcMain').clientWidth) return;
  whenTargetImageReady().then(() => {
    if (isTargetGeometry()) renderRecoil();
  });
}
function setRecoilView(view) {
  const next = view === 'target' || view === 'range' ? view : 'angle';
  if (state.recoil.view === next) return;
  recoilTouchControls?.cancel();
  firingRange?.setActive(false);
  // Each view remembers its own overlays, so the target view can start without
  // the scatter cloud without discarding the angle plot's setup.
  state.recoil.savedLayers[state.recoil.view] = { ...state.recoil.layers };
  state.recoil.view = next;
  applyViewLayers(next);
  const compareChanged = syncRangeCompare();
  // Flag the swap so the plot and its stats fade in together, which reads as
  // one chart changing lens rather than two unrelated panels appearing.
  ['rcPlotColumn', 'rcStats'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('rc-view-swap');
    void el.offsetWidth;
    el.classList.add('rc-view-swap');
  });
  if (compareChanged) { renderSidebar(); renderStats(); } else renderRecoil();
  if (next !== 'angle') requestTargetImage();
}
/** Hold the compare loadout aside while the range view is up, and bring it
 *  back when the view leaves. Returns whether `comparing` changed. */
function syncRangeCompare() {
  const isRange = state.recoil.view === 'range';
  let changed = false;
  if (isRange && state.comparing) { state.comparing = false; state.comparingHeld = true; changed = true; }
  else if (!isRange && state.comparingHeld) { state.comparing = true; state.comparingHeld = false; changed = true; }
  const section = document.getElementById('cmpSection');
  if (section) section.style.display = state.comparing ? 'block' : 'none';
  syncSlotSections();
  syncSlotMenuButtons();
  return changed;
}
/**
 * Soldier Target Ctrl+click places the aim point and fires a fresh sample.
 * Angle Plot only redraws the sample, keeping its origin at (0, 0).
 */
function fireAtAimPoint(worldX, worldY) {
  state.recoil.customAim = { x: worldX, y: worldY };
  state.recoil.targetAim = 'custom';
  redrawRecoilSample();
}
function redrawRecoilSample() {
  if (state.recoil.view === 'range') { firingRange?.reset(); return; }
  const seed = (Math.random() * 0x100000000) >>> 0;
  state.recoil.refSeed = seed === state.recoil.refSeed ? (seed + 1) >>> 0 : seed;
  renderRecoil();
}
function currentAimOffset() {
  return targetAimOffset(state.recoil.targetAim, state.recoil.customAim);
}
function canvasToWorld(clientX, clientY, canvas) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const { PW, PH } = plotBox();
  const u = ((clientX - rect.left) * plotCanvasSize(canvas).width / rect.width - PLOT_PAD.l) / PW;
  const v = ((clientY - rect.top) * plotCanvasSize(canvas).height / rect.height - PLOT_PAD.t) / PH;
  const view = recoilViewport();
  return {
    x: view.xCenter + (u - 0.5) * view.xSpan,
    y: view.yCenter + (0.5 - v) * view.ySpan,
  };
}
function snapTargetDistance(distance) {
  const clamped = Math.max(TARGET_DISTANCE_MIN, Math.min(TARGET_DISTANCE_MAX,
    Number.isFinite(distance) ? distance : TARGET_DEFAULT_DISTANCE));
  const step = clamped <= 20 ? 1 : clamped <= 60 ? 2 : clamped <= 150 ? 5 : 10;
  return Math.max(TARGET_DISTANCE_MIN, Math.min(TARGET_DISTANCE_MAX, Math.round(clamped / step) * step));
}
/** Every distance the Soldier Target slider can select; the slider indexes this list so each key press moves one stop. */
const TARGET_DISTANCE_LADDER = Array.from({ length: TARGET_DISTANCE_MAX - TARGET_DISTANCE_MIN + 1 }, (_, i) => TARGET_DISTANCE_MIN + i)
  .filter(d => snapTargetDistance(d) === d);
function targetDistanceIndex(distance) {
  let best = 0;
  TARGET_DISTANCE_LADDER.forEach((d, i) => { if (Math.abs(d - distance) < Math.abs(TARGET_DISTANCE_LADDER[best] - distance)) best = i; });
  return best;
}
/** One step along the distance ladder, from the wheel. */
function stepTargetDistance(dir) {
  if (!isTargetGeometry()) return;
  const index = targetDistanceIndex(state.recoil.distance) + dir;
  const next = TARGET_DISTANCE_LADDER[Math.max(0, Math.min(TARGET_DISTANCE_LADDER.length - 1, index))];
  if (next === state.recoil.distance) return;
  if (state.recoil.view === 'range') firingRange?.clear();
  state.recoil.distance = next;
  renderRecoil();
}
function syncTargetDistance() {
  if (isTargetGeometry() && magnificationOverride() == null && !equippedSight()) {
    setMagnification(currentMagnification());
  }
  const el = document.getElementById('rcDistanceRange');
  const raw = +(el?.value ?? 0);
  const next = isTargetGeometry()
    ? TARGET_DISTANCE_LADDER[Math.max(0, Math.min(TARGET_DISTANCE_LADDER.length - 1, Math.round(raw)))]
    : Math.max(TARGET_DISTANCE_MIN, Math.min(TARGET_DISTANCE_MAX, Math.round(Number.isFinite(raw) ? raw : TARGET_DEFAULT_DISTANCE)));
  // Range hits were scored at the old distance, so the board starts over.
  if (state.recoil.view === 'range' && next !== state.recoil.distance) firingRange?.clear();
  state.recoil.distance = next;
  renderRecoil();
}
function syncZoomFromSlider() {
  const el = document.getElementById('rcZoomRange');
  const raw = +(el?.value ?? 50);
  if (isTargetGeometry()) {
    setMagnificationIndex(raw);
  } else {
    // scaleH is a half-span in degrees, so a wider span means less zoom.
    const pct = Math.max(0, Math.min(100, raw)) / 100;
    state.recoil.scaleH = RECOIL_SCALE_MAX - pct * (RECOIL_SCALE_MAX - RECOIL_SCALE_MIN);
  }
  scheduleRecoilPlot();
}
/** The zoom slider indexes the magnification ladder in target view, percent in angle view. */
function zoomSliderBounds() {
  return isTargetGeometry()
    ? { min: 0, max: SCOPE_MAGNIFICATIONS.length - 1, step: 1, value: magnificationIndex(currentMagnification()) }
    : { min: 0, max: 100, step: 1, value: (RECOIL_SCALE_MAX - state.recoil.scaleH) / (RECOIL_SCALE_MAX - RECOIL_SCALE_MIN) * 100 };
}
/** Paint the filled portion of a range input so every slider reads the same. */
function paintRange(el) {
  if (!el) return;
  const min = +el.min || 0;
  const max = +el.max || 100;
  const pct = max === min ? 0 : ((+el.value - min) / (max - min)) * 100;
  el.style.setProperty('--fill', `${Math.max(0, Math.min(100, pct))}%`);
}
function setRecoilPlatform(platform) {
  state.recoil.platform = platform === 'console' ? 'console' : 'pc';
  renderRecoil();
}
function cycleTargetZero() {
  const zeroes = [100, 200, 300, 400, 500];
  const current = zeroes.indexOf(state.recoil.zeroDistance);
  if (state.recoil.view === 'range') firingRange?.clear();
  state.recoil.zeroDistance = zeroes[(current + 1) % zeroes.length];
  renderRecoil();
}
function cmAtDistance(angleDeg, distanceM = state.recoil.distance) {
  return Math.tan(angleDeg * Math.PI / 180) * distanceM * 100;
}
function plotBox() {
  const canvas = document.getElementById('rcMain');
  const { width: cw, height: ch } = plotCanvasSize(canvas);
  return { PW: cw - PLOT_PAD.l - PLOT_PAD.r, PH: ch - PLOT_PAD.t - PLOT_PAD.b };
}
// Base framing only recalculates for range/zeroing changes. Weapon selection
// must not yank the user's target-view zoom or pan out from under them.
let targetBaseFrame = null;
let targetBaseFrameKey = '';
let targetDisplaySettingsLoaded = false;

function computeTargetBaseFrame(weapons, shotCount) {
  const live = weapons.filter(Boolean);
  // Shot count, stance, input device, recoil control, and loadout changes do
  // not refit the view. A longer burst simply runs off frame until the user
  // asks for a refit.
  const key = [
    state.recoil.distance,
    state.recoil.zeroDistance,
  ].join('|');
  if (key === targetBaseFrameKey && targetBaseFrame) return;
  targetBaseFrameKey = key;

  const frame = targetFrame();
  let top = frame.topY;
  let bottom = frame.bottomY;
  live.forEach(weapon => {
    const { points, spreads } = patternFor(weapon, 0, shotCount);
    const ballisticOffsetCm = (targetVerticalOffsetMeters(weapon) ?? 0) * 100;
    points.forEach((point, i) => {
      const spread = spreads[i] ?? spreadBounds(weapon)[0];
      top = Math.max(top, ballisticOffsetCm + cmAtDistance(point.y + spread));
      bottom = Math.min(bottom, ballisticOffsetCm + cmAtDistance(point.y - spread));
    });
  });
  const minSpan = frame.heightCm / TARGET_FRAME_FILL;
  const maxSpan = frame.heightCm / TARGET_FRAME_MIN_FILL;
  targetBaseFrame = {
    fitSpan: Math.min(maxSpan, Math.max(minSpan, (top - bottom) * 1.1)),
    wantedCenterY: TARGET_DEFAULT_CENTER_Y_CM,
  };
}

/**
 * Where to center the plot for a given field of view. A wide field drifts up
 * toward the pattern; a tight one pins to the figure so zooming in never
 * climbs off into empty sky above the soldier's head.
 */
function targetCenterY(ySpan) {
  const frame = targetFrame();
  const slack = Math.max(0, (ySpan - frame.heightCm) / 2);
  const wanted = targetBaseFrame?.wantedCenterY ?? frame.centerY;
  return Math.max(frame.centerY - slack, Math.min(frame.centerY + slack, wanted));
}

/** This screen's size, or 1920 × 1080 on a phone or tablet, whose own screen is not the one the game runs on. */
function defaultTargetResolution() {
  if (matchMedia('(pointer: coarse)').matches) return { width: 1920, height: 1080 };
  return { width: Math.max(1, Math.round(window.screen?.width || 1920)), height: Math.max(1, Math.round(window.screen?.height || 1080)) };
}
/** The display the target view projects for: game resolution and horizontal FOV. */
function targetDisplaySettings() {
  const readPositive = (id, fallback) => {
    const entered = +(document.getElementById(id)?.value ?? '');
    return Number.isFinite(entered) && entered > 0 ? Math.max(1, Math.round(entered)) : fallback;
  };
  const defaults = defaultTargetResolution();
  const enteredFov = +(document.getElementById('rcTargetFov')?.value ?? ADS_1X_HFOV_DEG);
  return {
    width: readPositive('rcTargetWidth', defaults.width),
    height: readPositive('rcTargetHeight', defaults.height),
    hFovDeg: Math.max(1, Math.min(179, enteredFov || ADS_1X_HFOV_DEG)),
  };
}
// ── FIRING RANGE SENSITIVITY ─────────────────────────────────────────────────
// Mouse settings are a property of the player's PC, so like the display
// settings they live in local storage rather than in shared links.
// Firing Range inverted vertical mouse movement: a per-viewer preference.
const RANGE_INVERT_KEY = 'bf6.rangeInvertY';
let rangeInvertY = false;
try { rangeInvertY = localStorage.getItem(RANGE_INVERT_KEY) === '1'; } catch { /* storage is optional. */ }
function toggleRangeInvertY() {
  rangeInvertY = !rangeInvertY;
  try { localStorage.setItem(RANGE_INVERT_KEY, rangeInvertY ? '1' : '0'); } catch { /* storage is optional. */ }
  renderRecoil({ plotOnly: true });
}
const SENS_STORAGE = { dpi: 'bf6.sensDpi', sens: 'bf6.sensValue', coefficient: 'bf6.sensZoomCoefficient' };
const SENS_INPUT = { dpi: 'rcSensDpi', sens: 'rcSensValue', coefficient: 'rcSensCoef' };
// DPI and sensitivity must be positive; a zoom coefficient of 0 is a legitimate setting.
const sensValueValid = (key, value) => Number.isFinite(value) && (key === 'coefficient' ? value >= 0 : value > 0);
let sensSettingsLoaded = false;

function loadSensSettings() {
  if (sensSettingsLoaded) return;
  sensSettingsLoaded = true;
  for (const key of Object.keys(SENS_INPUT)) {
    const input = document.getElementById(SENS_INPUT[key]);
    if (!input) continue;
    let value = SENS_DEFAULTS[key];
    try {
      const stored = localStorage.getItem(SENS_STORAGE[key]);
      if (stored != null && sensValueValid(key, Number(stored))) value = Number(stored);
    } catch { /* localStorage may be unavailable in a restricted browser context. */ }
    input.value = String(value);
  }
}
function sensSettings() {
  const read = key => {
    const entered = +(document.getElementById(SENS_INPUT[key])?.value ?? '');
    return Number.isFinite(entered) && entered > 0 ? entered : SENS_DEFAULTS[key];
  };
  // A zoom coefficient of 0 is a legitimate setting (pure zoom ratio).
  const coefficientRaw = +(document.getElementById(SENS_INPUT.coefficient)?.value ?? '');
  return {
    dpi: read('dpi'), sens: read('sens'),
    coefficient: Number.isFinite(coefficientRaw) && coefficientRaw >= 0 ? coefficientRaw : SENS_DEFAULTS.coefficient,
  };
}
/** Degrees of view rotation per mouse count for the current aim state and optic. */
function rangeDegreesPerCount() {
  const { sens, coefficient } = sensSettings();
  return degreesPerCount({
    sens, aim: state.recoil.aim, hFovDeg: targetDisplaySettings().hFovDeg,
    magnification: currentMagnification(), coefficientPct: coefficient,
  });
}
function rangeSensSummary() {
  const { dpi, sens } = sensSettings();
  const hip = hipfireDegreesPerCount(sens);
  const current = rangeDegreesPerCount();
  const aimLabel = state.recoil.aim === 'ads' ? `ADS ${currentMagnification().toFixed(2)}×` : 'hipfire';
  return {
    cm360: cmPer360(hip, dpi),
    degPerCount: current,
    text: `${cmPer360(hip, dpi).toFixed(1)} cm/360 hipfire · ${aimLabel} ${current.toFixed(4)}°/count`,
  };
}
function syncSensReadout() {
  const readout = document.getElementById('rcSensReadout');
  if (readout) readout.textContent = rangeSensSummary().text;
}
/** Shots per burst, the pause after each burst and the sustained rate, for a burst build. */
function burstRows(w) {
  if (!w || w.fireMode !== 'burst' || !w.burstRounds) return [];
  const intraMs = 1000 * (60 / weaponRpm(w, w.burstRpm == null ? 'rpm' : 'burstRpm'));
  const postMs = 1000 * shotIntervalAfter(w, w.burstRounds);
  const extraMs = Math.max(0, postMs - intraMs);
  const cycleMs = (w.burstRounds - 1) * intraMs + postMs;
  const effectiveRpm = w.burstRounds * 60000 / cycleMs;
  return [
    ['Shots per burst', String(w.burstRounds)],
    ['Burst delay', extraMs >= 0.5 ? `${extraMs.toFixed(0)}ms after each burst` : 'none'],
    ['Effective fire rate', `${effectiveRpm.toFixed(0)} RPM sustained`],
  ];
}
const burstDetail = w => burstRows(w).map(([label, value]) => `${label}: ${value}`).join('\n');

const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/**
 * A stat tooltip for one or two builds: the description once, then each
 * build's rows under its name when there are two. `parts` is [{ w, tip }]
 * where tip is a string or { text, rows: [[label, value], ...] }. Returns the
 * plain text for the title and the HTML the hover bubble renders.
 */
function statTooltip(parts) {
  const texts = [...new Set(parts.map(p => (typeof p.tip === 'string' ? p.tip : p.tip.text)).filter(Boolean))];
  const two = parts.length > 1;
  const lines = [...texts];
  let html = texts.map(t => `<div class="tt-desc">${escapeHtml(t)}</div>`).join('');
  parts.forEach(({ w, tip, slot }, i) => {
    const rows = typeof tip === 'string' ? [] : tip.rows ?? [];
    if (!rows.length) return;
    if (two) {
      lines.push(wLabel(w));
      html += `<div class="tt-wname c${(slot ?? i) + 1}">${escapeHtml(wLabel(w))}</div>`;
    }
    for (const [label, value] of rows) {
      lines.push(`${label}: ${value}`);
      html += `<div class="tt-row"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`;
    }
  });
  return { text: lines.join('\n'), html };
}
const FIRE_MODE_LABELS = { single: 'Semi', burst: 'Burst', auto: 'Auto' };
const FIRE_MODE_ORDER = ['single', 'burst', 'auto'];
/** The fire modes the slot's weapon and ergonomic offer, in selector order. */
function rangeFireModes(slot) {
  if (!slot?.weapon) return [];
  const { modes } = fireModeConfiguration(slot.weapon, slot.atts);
  return FIRE_MODE_ORDER.filter(mode => modes.includes(mode));
}
function setFireMode(slotIdx, mode) {
  const slot = state.slots[slotIdx];
  if (!rangeFireModes(slot).includes(mode) || selectedFireMode(slot.weapon, slot.atts) === mode) return;
  slot.atts.fireMode = mode;
  slot.savedName = null;
  syncSavedLoadoutRow(slotIdx);
  renderStats();
}
/** X on the range steps Auto, Burst, Semi and round again, over the modes the loadout offers. */
function cycleFireMode(slotIdx) {
  const slot = state.slots[slotIdx];
  const modes = rangeFireModes(slot);
  if (modes.length < 2) return;
  const current = selectedFireMode(slot.weapon, slot.atts);
  setFireMode(slotIdx, modes[(modes.indexOf(current) - 1 + modes.length) % modes.length]);
}
/**
 * The fire modes in the plot's top-right corner as the game draws them: three
 * bullets, one lit for Semi, two for Burst, three for Auto. One button per mode
 * the loadout offers, a lone button when it offers one. The X key, noted in
 * the footer when there is a choice, steps through them.
 */
const FIRE_MODE_BULLETS = { single: 1, burst: 2, auto: 3 };
function fireModeIcon(lit) {
  // Each cartridge: a pointed tip, a hairline gap, the case, and a rim at the base.
  const w = 3.6;
  const bullets = [0, 1, 2].map(i => {
    const x = 0.4 + i * 5.7, m = x + w / 2;
    return `<g class="${i < lit ? 'lit' : 'dim'}">`
      + `<path d="M${x} 6Q${x} 2.2 ${m} 0.2Q${x + w} 2.2 ${x + w} 6Z"/>`
      + `<rect x="${x}" y="6.8" width="${w}" height="7.6"/>`
      + `<rect x="${x - 0.3}" y="14.8" width="${w + 0.6}" height="1.2"/></g>`;
  }).join('');
  return `<svg class="rc-fm-icon" viewBox="0 0 16 16" aria-hidden="true">${bullets}</svg>`;
}
function renderRangeFireModes(isRange) {
  const el = document.getElementById('rcRangeModes');
  const keyEl = document.getElementById('rcRangeModeKey');
  if (!el) return;
  const slot = state.slots[0];
  const modes = isRange ? rangeFireModes(slot) : [];
  el.replaceChildren();
  keyEl?.replaceChildren();
  // A weapon with one mode still shows it, as a single button.
  el.hidden = !modes.length;
  if (el.hidden) return;
  const current = selectedFireMode(slot.weapon, slot.atts);
  if (keyEl && modes.length > 1) {
    const chip = document.createElement('span');
    chip.className = 'rc-key';
    chip.innerHTML = '<kbd>X</kbd>fire mode';
    keyEl.appendChild(chip);
  }
  const label = document.createElement('span');
  label.className = 'rc-field-lbl';
  label.textContent = 'Fire Mode';
  // The buttons join into one group, as a toggle: one mode at a time.
  const seg = document.createElement('span');
  seg.className = 'rc-fm-seg';
  el.append(label, seg);
  for (const mode of modes) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = mode === current ? 'rc-range-btn rc-fm-btn on' : 'rc-range-btn rc-fm-btn';
    b.innerHTML = fireModeIcon(FIRE_MODE_BULLETS[mode]);
    const rounds = slot.weapon.fireModes?.burst?.burstRounds;
    // Bolt and pump weapons fire one round per action through the single mode.
    const action = { bolt: 'Bolt-Action', pump: 'Pump-Action' }[slot.weapon.fireMode];
    const name = { single: action ?? 'Semi-Auto', auto: 'Full Auto', burst: rounds ? `${rounds} Round Burst` : 'Burst' }[mode];
    b.title = name;
    b.setAttribute('aria-label', name);
    b.setAttribute('aria-pressed', String(mode === current));
    b.addEventListener('click', () => { setFireMode(0, mode); el.querySelector('.rc-fm-btn.on')?.focus({ preventScroll: true }); });
    seg.appendChild(b);
  }
}
function rangeSimKey() {
  const w = selectedWeaponBuild(state.slots[0]);
  const { aim, stance, platform } = state.recoil;
  return [w ? w.id : '', w ? JSON.stringify(slotAtts(state.slots[0])) : '', aim, stance, platform].join('|');
}
function rangeStatsHtml(axis) {
  const live = firingRange?.live();
  // The same impact table as the Soldier Target's, in the same place; the
  // loadout is listed above it and the sensitivity read-out sits under the plot.
  const table = live
    ? targetImpactStatsHtml(axis.targetHits, { distance: state.recoil.distance,
      labelFor: loadoutHeadingHtml })
    : '<p class="target-impact-note">Select a weapon to use the Firing Range.</p>';
  return `<div id="rcRangeStats">${table}</div>`;
}
/** Refresh only the live sample's stats while shots are landing. */
function refreshRangeStats() {
  if (state.recoil.view !== 'range') return;
  const slot = document.getElementById('rcRangeStats');
  const live = firingRange?.live();
  if (!slot || !live) return;
  const zones = rangeImpactZones(firingRange.landed());
  slot.outerHTML = rangeStatsHtml({ targetHits: [{ weapon: live.state.weapon, zones, hits: zones.flat().filter(Boolean).length, total: zones.flat().length }] });
}

/**
 * Vertical field, in target-plane centimetres, seen through an `m`x optic.
 * Magnification scales the tangent of the half-angle the way a real optic does;
 * dividing the angle itself over-zooms badly at the wide fields shooters use.
 */
function spanCmAtMagnification(m, display = targetDisplaySettings()) {
  const halfTanV = Math.tan(display.hFovDeg * Math.PI / 360) * (display.height / display.width) / m;
  return 2 * halfTanV * state.recoil.distance * 100;
}
/** Lowest magnification on the ladder that still fits the wanted span. */
function fitMagnification(spanCm, display = targetDisplaySettings()) {
  for (let i = SCOPE_MAGNIFICATIONS.length - 1; i >= 0; i--) {
    if (spanCmAtMagnification(SCOPE_MAGNIFICATIONS[i], display) >= spanCm) return SCOPE_MAGNIFICATIONS[i];
  }
  return SCOPE_MAGNIFICATIONS[0];
}
/** The primary slot's sight when it carries a magnification; it sets the default target zoom. */
// An optic only zooms when aiming down it; from the hip the view is 1.00×.
const HIPFIRE_SIGHT = { id: 'hip', name: 'Hipfire', magnification: 1 };
function equippedSight() {
  const { weapon, atts } = state.slots[0];
  if (!weapon) return null;
  if (state.recoil.aim === 'hip') return HIPFIRE_SIGHT;
  const sight = ATT_BY_ID.SIGHTS[atts?.sight ?? 'iron'];
  return Number.isFinite(sight?.magnification) ? sight : null;
}
function equippedSightKey() {
  const { weapon, atts } = state.slots[0];
  if (!weapon) return null;
  return `${weapon.id}:${state.recoil.aim === 'hip' ? 'hip' : atts?.sight ?? 'iron'}`;
}
/** The user's zoom, or null once the sight it was chosen on is no longer equipped. */
function magnificationOverride() {
  return state.recoil.magnificationSight === equippedSightKey() ? state.recoil.magnification : null;
}
function setMagnification(value) {
  const sight = equippedSight();
  state.recoil.magnification = sight && value === sight.magnification ? null : value;
  state.recoil.magnificationSight = equippedSightKey();
}
/** Back to the sight's own zoom, or the fixed start zoom without a sight. */
function resetMagnification() {
  state.recoil.magnification = equippedSight() ? null : TARGET_DEFAULT_MAGNIFICATION;
  state.recoil.magnificationSight = equippedSightKey();
}
/** A zoom the equipped sight cannot show: off its magnification and outside a variable optic's range. */
function magnificationIsNonStandard(magnification, sight = equippedSight()) {
  if (!sight) return false;
  const [low, high] = sight.magnificationRange ?? [sight.magnification, sight.magnification];
  return magnification < low || magnification > high;
}
function magnificationIndex(magnification) {
  let index = 0;
  SCOPE_MAGNIFICATIONS.forEach((value, i) => {
    if (Math.abs(Math.log(value / magnification)) < Math.abs(Math.log(SCOPE_MAGNIFICATIONS[index] / magnification))) index = i;
  });
  return index;
}
function currentMagnification() {
  const override = magnificationOverride();
  if (override != null) return override;
  const sight = equippedSight();
  if (sight) return sight.magnification;
  return fitMagnification(targetBaseFrame?.fitSpan ?? targetFrame().heightCm / TARGET_FRAME_FILL);
}
function recoilViewport() {
  if (isTargetGeometry()) {
    const { PW, PH } = plotBox();
    const display = targetDisplaySettings();
    // Fullscreen compensation: plot world span = optical span × (plot pixel height / selected display height).
    const ySpan = spanCmAtMagnification(currentMagnification(), display) * (PH / display.height);
    return {
      xSpan: ySpan * (PW / PH),
      ySpan,
      xCenter: state.recoil.distancePanX,
      yCenter: targetCenterY(ySpan) + state.recoil.distancePanY,
    };
  }
  // Recoil runs vertically, so the degree scale drives the vertical span and
  // the horizontal one follows the plot's shape. On a near-square plot this is
  // what it always was; in a wide popout it shows more sideways instead of
  // stretching the pattern.
  const { PW, PH } = plotBox();
  const ySpan = state.recoil.scaleH * 2;
  return {
    xSpan: ySpan * (PW / PH),
    ySpan,
    xCenter: state.recoil.panX,
    yCenter: state.recoil.scaleH - 1 + state.recoil.panY,
  };
}
function setMagnificationIndex(index) {
  const clamped = Math.max(0, Math.min(SCOPE_MAGNIFICATIONS.length - 1, Math.round(index)));
  setMagnification(SCOPE_MAGNIFICATIONS[clamped]);
}
function adjustRecoilScale(dir) {
  if (isTargetGeometry()) {
    const index = magnificationIndex(currentMagnification());
    setMagnificationIndex(index + (dir === 'in' ? 1 : -1));
  } else {
    state.recoil.scaleH = Math.max(RECOIL_SCALE_MIN, Math.min(RECOIL_SCALE_MAX,
      state.recoil.scaleH + (dir === 'in' ? -RECOIL_SCALE_STEP : RECOIL_SCALE_STEP)));
  }
  scheduleRecoilPlot();
}
/** The one reset: return each view to its own framing defaults, aim back to
 *  center chest, and restore the original deterministic spray sample. */
function resetRecoilView() {
  recoilTouchControls?.cancel();
  state.recoil.refSeed = 0;
  if (state.recoil.view === 'range') firingRange?.reset();
  if (isTargetGeometry()) {
    state.recoil.distance = TARGET_DEFAULT_DISTANCE;
    resetMagnification();
    state.recoil.distancePanX = 0;
    state.recoil.distancePanY = 0;
    state.recoil.targetAim = 'chest';
    state.recoil.customAim = { x: 0, y: 0 };
    renderRecoil();
    return;
  }
  state.recoil.scaleH = RECOIL_SCALE_DEFAULT; state.recoil.panX = 0; state.recoil.panY = 0;
  renderRecoil();
}
/** Expanded touch reset changes zoom and pan only, preserving distance, aim and seed. */
function resetRecoilFraming() {
  recoilTouchControls?.cancel();
  if (isTargetGeometry()) {
    resetMagnification();
    state.recoil.distancePanX = 0; state.recoil.distancePanY = 0;
  } else {
    state.recoil.scaleH = RECOIL_SCALE_DEFAULT; state.recoil.panX = 0; state.recoil.panY = 0;
  }
  renderRecoil();
}
/** Keep the world point under the starting two-finger centroid under its new
 * centroid. Target zoom stays on the existing optic ladder, like its slider. */
function transformRecoilTouchView(baseZoom, ratio, anchor, clientX, clientY, canvas) {
  if (!Number.isFinite(ratio) || ratio <= 0) return;
  if (isTargetGeometry()) {
    setMagnificationIndex(magnificationIndex(baseZoom * ratio));
  } else {
    state.recoil.scaleH = Math.max(RECOIL_SCALE_MIN, Math.min(RECOIL_SCALE_MAX, baseZoom / ratio));
  }
  const point = canvasToWorld(clientX, clientY, canvas);
  if (!point) return;
  if (isTargetGeometry()) {
    state.recoil.distancePanX += anchor.x - point.x;
    state.recoil.distancePanY += anchor.y - point.y;
  } else {
    state.recoil.panX += anchor.x - point.x;
    state.recoil.panY += anchor.y - point.y;
  }
  scheduleRecoilPlot();
}
function panRecoilView(dir) {
  if (isTargetGeometry()) {
    const step = recoilViewport().xSpan * 0.12;
    if (dir === 'left')  state.recoil.distancePanX -= step;
    if (dir === 'right') state.recoil.distancePanX += step;
    if (dir === 'up')    state.recoil.distancePanY += step;
    if (dir === 'down')  state.recoil.distancePanY -= step;
    scheduleRecoilPlot();
    return;
  }
  if (dir === 'left')  state.recoil.panX -= RECOIL_PAN_STEP;
  if (dir === 'right') state.recoil.panX += RECOIL_PAN_STEP;
  if (dir === 'up')    state.recoil.panY += RECOIL_PAN_STEP;
  if (dir === 'down')  state.recoil.panY -= RECOIL_PAN_STEP;
  scheduleRecoilPlot();
}

function panRecoilByPixels(dx, dy, canvas) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const { xSpan, ySpan } = recoilViewport();
  const { PW, PH } = plotBox();
  const dxWorld = dx * (plotCanvasSize(canvas).width / rect.width) / PW * xSpan;
  const dyWorld = dy * (plotCanvasSize(canvas).height / rect.height) / PH * ySpan;
  if (isTargetGeometry()) {
    state.recoil.distancePanX -= dxWorld;
    state.recoil.distancePanY += dyWorld;
  } else {
    state.recoil.panX -= dxWorld;
    state.recoil.panY += dyWorld;
  }
  scheduleRecoilPlot();
}

function zoomRecoilAtPointer(deltaY, clientX, clientY, canvas) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const { PW, PH } = plotBox();
  const canvasX = (clientX - rect.left) * plotCanvasSize(canvas).width / rect.width;
  const canvasY = (clientY - rect.top) * plotCanvasSize(canvas).height / rect.height;
  const u = Math.max(0, Math.min(1, (canvasX - PLOT_PAD.l) / PW));
  const v = Math.max(0, Math.min(1, (canvasY - PLOT_PAD.t) / PH));
  const before = recoilViewport();
  const worldX = before.xCenter + (u - 0.5) * before.xSpan;
  const worldY = before.yCenter + (0.5 - v) * before.ySpan;

  if (isTargetGeometry()) {
    const index = magnificationIndex(currentMagnification());
    setMagnificationIndex(index + (deltaY < 0 ? 1 : -1));
    const after = recoilViewport();
    state.recoil.distancePanX = worldX - (u - 0.5) * after.xSpan;
    state.recoil.distancePanY = worldY - (0.5 - v) * after.ySpan - (after.yCenter - state.recoil.distancePanY);
  } else {
    state.recoil.scaleH = Math.max(RECOIL_SCALE_MIN, Math.min(RECOIL_SCALE_MAX, state.recoil.scaleH * (deltaY < 0 ? 1 / 1.16 : 1.16)));
    const after = recoilViewport();
    state.recoil.panX = worldX - (u - 0.5) * after.xSpan;
    state.recoil.panY = worldY - (0.5 - v) * after.ySpan - (state.recoil.scaleH - 1);
  }
  scheduleRecoilPlot();
}

function fmtAxisDeg(v) { return v.toFixed(1).replace('.0', ''); }
function fmtAxisMeters(cm) {
  const meters = cm / 100;
  const decimals = Math.abs(meters) < 1 ? 1 : 0;
  return `${meters.toFixed(decimals).replace(/\.0$/, '')}m`;
}
function niceDistanceGridStep(spanCm) {
  const raw = spanCm / 5;
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(raw, 1)));
  const normalized = raw / magnitude;
  const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return nice * magnitude;
}
function normalizeDegrees(deg) { return ((deg % 360) + 360) % 360; }
function signedOppositeDegrees(deg) {
  const n = normalizeDegrees(deg + 180);
  return n > 180 ? n - 360 : n;
}

function selectedRecoilDirectionFor(w) { return recoilGroup(w).dir; }

/**
 * Match the backing store to the rendered size so the plot stays crisp as its
 * column grows, rather than upscaling a fixed 430px bitmap.
 */
function plotCanvasSize(canvas) {
  const rect = canvas?.getBoundingClientRect();
  // A short landscape modal must use its actual aspect ratio. Retain the
  // existing minimum for inline/desktop plots, whose sizing is unchanged.
  const minimum = canvas?.closest?.('.rc-expanded-plot[open]') ? 40 : 240;
  return { width: Math.max(minimum, Math.round(rect?.width || 430)),
    height: Math.max(minimum, Math.round(rect?.height || 430)) };
}
function syncPlotCanvasSize(canvas) {
  const size = plotCanvasSize(canvas);
  const ratio = window.devicePixelRatio || 1;
  const w = Math.round(size.width * ratio), h = Math.round(size.height * ratio);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  canvas.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0);
  return size;
}

// One cache entry per selected build and simulation setup. Viewport changes do
// not change shot angles. Replacing the setup also discards old random seeds.
const patternCache = new WeakMap();
function patternFor(weapon, seed, shots) {
  const { aim, stance, platform, compensationLevel, refSeed } = state.recoil;
  const key = [aim, stance, platform, compensationLevel, refSeed, shots].join('|');
  let cached = patternCache.get(weapon);
  if (cached?.key !== key) {
    cached = { key, spreads: simulateSpread(weapon, shots), points: new Map() };
    patternCache.set(weapon, cached);
  }
  const seedKey = seed >>> 0;
  if (!cached.points.has(seedKey)) cached.points.set(seedKey, genRecoilPts(weapon, seed, shots));
  return { points: cached.points.get(seedKey), spreads: cached.spreads };
}

/**
 * Background, grid, axis labels, crosshair and (in target geometry) the soldier
 * figure, shared by the pattern plot and the Firing Range. Leaves the context
 * saved and clipped to the plot area; the caller restores it.
 */
function drawPlotFrame(canvas, { crosshair = state.recoil.crosshair } = {}) {
  const { width: CW, height: CH } = syncPlotCanvasSize(canvas);
  const ctx = canvas.getContext('2d');
  const PL = PLOT_PAD.l, PR = PLOT_PAD.r, PT = PLOT_PAD.t, PB = PLOT_PAD.b;
  const PW = CW - PL - PR, PH = CH - PT - PB;
  const isTargetView = isTargetGeometry();
  const view = recoilViewport();
  const xMin = view.xCenter - view.xSpan / 2, xMax = view.xCenter + view.xSpan / 2;
  const yMin = view.yCenter - view.ySpan / 2, yMax = view.yCenter + view.ySpan / 2;
  const mapX = value => PL + ((value - xMin) / (xMax - xMin)) * PW;
  const mapY = value => PT + PH - ((value - yMin) / (yMax - yMin)) * PH;
  // In target view the figure is pinned to world zero and the aim point is what
  // moves, so shot angles are projected relative to the aim offset.
  const aimOffset = isTargetView ? currentAimOffset() : { x: 0, y: 0 };
  const toX = angleDeg => mapX(isTargetView ? aimOffset.x + cmAtDistance(angleDeg) : angleDeg);
  const targetImpactYcm = (weapon, angleDeg) => aimOffset.y + cmAtDistance(angleDeg) + (targetVerticalOffsetMeters(weapon) ?? 0) * 100;
  const toY = (weapon, angleDeg) => mapY(isTargetView ? targetImpactYcm(weapon, angleDeg) : angleDeg);

  ctx.fillStyle = '#080d0d'; ctx.fillRect(0, 0, CW, CH);

  const gridStep = isTargetView ? niceDistanceGridStep(xMax - xMin) : 1;
  const vMin1 = Math.ceil(yMin / gridStep) * gridStep, vMax1 = Math.floor(yMax / gridStep) * gridStep;
  const hMin1 = Math.ceil(xMin / gridStep) * gridStep, hMax1 = Math.floor(xMax / gridStep) * gridStep;
  ctx.strokeStyle = 'rgba(40,52,52,0.6)'; ctx.lineWidth = 0.4;
  for (let v = vMin1; v <= vMax1; v += gridStep) { const y = mapY(v); ctx.beginPath(); ctx.moveTo(PL, y); ctx.lineTo(PL + PW, y); ctx.stroke(); }
  for (let h = hMin1; h <= hMax1; h += gridStep) { const x = mapX(h); ctx.beginPath(); ctx.moveTo(x, PT); ctx.lineTo(x, PT + PH); ctx.stroke(); }

  // The angle plot's origin is the aim point, so full-length axes read well
  // there. In target view the grid is anchored to the body.
  if (!isTargetView) {
    ctx.strokeStyle = 'rgba(150,165,165,0.6)'; ctx.lineWidth = 1.5;
    if (xMin <= 0 && xMax >= 0) { ctx.beginPath(); ctx.moveTo(mapX(0), PT); ctx.lineTo(mapX(0), PT + PH); ctx.stroke(); }
    if (yMin <= 0 && yMax >= 0) { ctx.beginPath(); ctx.moveTo(PL, mapY(0)); ctx.lineTo(PL + PW, mapY(0)); ctx.stroke(); }
  }

  if (crosshair) {
    const ox = mapX(aimOffset.x), oy = mapY(aimOffset.y);
    if (ox >= PL && ox <= PL + PW && oy >= PT && oy <= PT + PH) {
      ctx.strokeStyle = isTargetView ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.4)';
      ctx.lineWidth = isTargetView ? 1.1 : 0.8;
      const arm = isTargetView ? 8 : 6;
      ctx.beginPath(); ctx.moveTo(ox - arm, oy); ctx.lineTo(ox + arm, oy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ox, oy - arm); ctx.lineTo(ox, oy + arm); ctx.stroke();
      if (isTargetView) {
        ctx.beginPath(); ctx.arc(ox, oy, 3.2, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  ctx.fillStyle = 'rgba(100,120,120,0.75)'; ctx.font = '9px sans-serif';
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (let v = vMin1; v <= vMax1; v += gridStep) ctx.fillText(isTargetView ? fmtAxisMeters(v) : v + '°', PL - 3, mapY(v));
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (let h = hMin1; h <= hMax1; h += gridStep) ctx.fillText(isTargetView ? fmtAxisMeters(h) : h + '°', mapX(h), PT + PH + 3);

  ctx.save();
  ctx.beginPath(); ctx.rect(PL, PT, PW, PH); ctx.clip();

  const targetHitTest = isTargetView ? drawTarget(ctx, mapX, mapY) : null;
  const pxPerCm = isTargetView ? PW / (xMax - xMin) : 0;
  const sprayDotRadius = isTargetView ? targetMarkerRadius(pxPerCm) : 2.5;
  const scatterDotRadius = isTargetView ? targetMarkerRadius(pxPerCm, 1.25) : 2;
  return { ctx, CW, CH, PL, PT, PW, PH, isTargetView, xMin, xMax, yMin, yMax, mapX, mapY, toX, toY,
    targetImpactYcm, aimOffset, cmAt: cmAtDistance, targetHitTest, pxPerCm, sprayDotRadius, scatterDotRadius };
}

/** Draw the pattern of each weapon in `weapons`, indexed by slot (null for an empty slot). */
function drawRecoilFixed(canvas, weapons, layers, refSeed = 0) {
  const { ctx, isTargetView, xMin, xMax, yMin, yMax, toX, toY, targetImpactYcm, aimOffset,
    targetHitTest, sprayDotRadius, scatterDotRadius } = drawPlotFrame(canvas);
  const N = selectedRecoilShotCount();
  const drawOrder = weapons.map((w, slot) => ({ w, slot })).filter(({ w }) => w);
  const spreadBubbleIdxs = getSpreadBulletIdxs(N);
  const targetHits = [];

  // Pass 0 — Scatter cloud
  if (layers.scatter) drawOrder.forEach(({ w, slot }) => {
    const col = SLOT_COLORS[slot];
    for (let s = 1; s <= CLOUD_RUNS; s++) {
      const { points: recoilPts, spreads } = patternFor(w, s * 0x9e3779b9, N);
      const rngB = mulberry32((whash(w.id) ^ (s * 0x6c62272e)) >>> 0);
      recoilPts.forEach((p, i) => {
        const spread = spreads[i] ?? spreadBounds(w)[0];
        const bAng = rngB() * Math.PI * 2, bR = sampleSpreadRadius(w, spread, rngB());
        const x = p.x + bR * Math.cos(bAng), y = p.y + bR * Math.sin(bAng);
        // A pellet load scatters as its pellets, drawn smaller.
        const pellets = samplePellets(w, x, y, rngB);
        ctx.fillStyle = col + '38';
        (pellets ?? [{ x, y }]).forEach(q => {
          ctx.beginPath();
          ctx.arc(toX(q.x), toY(w, q.y), scatterDotRadius * (pellets ? 0.7 : 1), 0, Math.PI * 2);
          ctx.fill();
        });
      });
    }
  });

  // Pass 1 — Reference run with spread jitter + overlays
  drawOrder.forEach(({ w, slot }) => {
    const col = SLOT_COLORS[slot];
    const weaponRefSeed = refSeed >>> 0;
    const { points: pts, spreads } = patternFor(w, weaponRefSeed, N);

    // A pellet load's shell carries its pellets, each scattered inside the
    // dispersion cone; the dots and the hit zones are then the pellets'.
    const sprayPts = (() => {
      const rngRef = mulberry32((whash(w.id) ^ weaponRefSeed ^ 0xdeadbeef) >>> 0);
      const rngPellet = mulberry32((whash(w.id) ^ weaponRefSeed ^ 0x9e3779b9) >>> 0);
      return pts.map((p, i) => {
        const spread = spreads[i] ?? spreadBounds(w)[0];
        const bAng = rngRef() * Math.PI * 2, bR = sampleSpreadRadius(w, spread, rngRef());
        const x = p.x + bR * Math.cos(bAng), y = p.y + bR * Math.sin(bAng);
        return { x, y, pellets: samplePellets(w, x, y, rngPellet) };
      });
    })();
    const zoneAt = p => targetHitTest({ xCm: aimOffset.x + cmAtDistance(p.x), yCm: targetImpactYcm(w, p.y) });
    let sprayZones = null;
    if (targetHitTest) {
      sprayZones = sprayPts.map(p => p.pellets ? p.pellets.map(zoneAt) : zoneAt(p));
      targetHits.push({ weapon: w, slot, zones: sprayZones, hits: sprayZones.flat().filter(Boolean).length, total: sprayZones.flat().length });
    }

    // A pellet load's pellets land up to the spread plus the dispersion cone
    // from the aim line, so its bubbles and cone cover both.
    const pelletReach = (w.pellets ?? 1) > 1 ? w.pelletDispersion : 0;

    if (layers.spread) {
      spreadBubbleIdxs.forEach(idx => {
        const p = pts[idx]; if (!p) return;
        const spread = (spreads[idx] ?? spreadBounds(w)[0]) + pelletReach;
        const x = toX(p.x), y = toY(w, p.y), r = Math.abs(toX(p.x + spread) - x);
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = col + '1a'; ctx.strokeStyle = col + 'aa'; ctx.lineWidth = 1.2;
        ctx.fill(); ctx.stroke();
      });
    }

    if (layers.cone) {
      const coneCircles = pts.map((p, idx) => {
        const spread = (spreads[idx] ?? spreadBounds(w)[0]) + pelletReach;
        const x = toX(p.x), y = toY(w, p.y), r = Math.abs(toX(p.x + spread) - x);
        return { x, y, r };
      }).filter(c => Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.r) && c.r > 0.5);
      if (coneCircles.length) {
        const TWO_PI = Math.PI * 2;
        const connected = [];
        coneCircles.forEach((circle, idx) => {
          if (idx > 0) {
            const prev = coneCircles[idx - 1];
            const dx = circle.x - prev.x, dy = circle.y - prev.y;
            const distance = Math.hypot(dx, dy);
            const steps = Math.max(1, Math.ceil(distance / Math.max(2, Math.min(prev.r, circle.r) * 0.65)));
            for (let step = 1; step < steps; step++) {
              const t = step / steps, smoothT = t * t * (3 - 2 * t);
              connected.push({ x: prev.x + dx * t, y: prev.y + dy * t, r: prev.r + (circle.r - prev.r) * smoothT });
            }
          }
          connected.push(circle);
        });
        const normalizeAngle = a => ((a % TWO_PI) + TWO_PI) % TWO_PI;
        const addCoveredInterval = (intervals, start, end) => {
          start = normalizeAngle(start); end = normalizeAngle(end);
          if (end < start) intervals.push([start, TWO_PI], [0, end]);
          else intervals.push([start, end]);
        };
        const mergeIntervals = intervals => {
          if (!intervals.length) return [];
          intervals.sort((a, b) => a[0] - b[0]);
          const merged = [intervals[0].slice()];
          for (let i = 1; i < intervals.length; i++) {
            const cur = intervals[i], last = merged[merged.length - 1];
            if (cur[0] <= last[1] + 1e-4) last[1] = Math.max(last[1], cur[1]);
            else merged.push(cur.slice());
          }
          return merged;
        };
        const uncoveredIntervals = covered => {
          const merged = mergeIntervals(covered);
          if (!merged.length) return [[0, TWO_PI]];
          if (merged.length === 1 && merged[0][0] <= 0 && merged[0][1] >= TWO_PI) return [];
          const gaps = []; let cursor = 0;
          merged.forEach(interval => {
            if (interval[0] > cursor + 1e-4) gaps.push([cursor, interval[0]]);
            cursor = Math.max(cursor, interval[1]);
          });
          if (cursor < TWO_PI - 1e-4) gaps.push([cursor, TWO_PI]);
          return gaps;
        };
        ctx.save();
        ctx.beginPath();
        connected.forEach(c => { ctx.moveTo(c.x + c.r, c.y); ctx.arc(c.x, c.y, c.r, 0, TWO_PI); });
        ctx.fillStyle = col + '29'; ctx.fill();
        ctx.beginPath();
        connected.forEach((circle, ci) => {
          const covered = []; let fullyCovered = false;
          connected.forEach((other, oi) => {
            if (oi === ci) return;
            const dx = other.x - circle.x, dy = other.y - circle.y;
            const d = Math.hypot(dx, dy);
            if (d < 1e-6) { if (other.r >= circle.r) fullyCovered = true; return; }
            if (d >= circle.r + other.r) return;
            if (d <= other.r - circle.r) { fullyCovered = true; return; }
            if (d <= circle.r - other.r) return;
            const theta = Math.atan2(dy, dx);
            const alpha = Math.acos(Math.max(-1, Math.min(1, (d * d + circle.r * circle.r - other.r * other.r) / (2 * d * circle.r))));
            addCoveredInterval(covered, theta - alpha, theta + alpha);
          });
          if (fullyCovered) return;
          uncoveredIntervals(covered).forEach(([start, end]) => {
            ctx.moveTo(circle.x + Math.cos(start) * circle.r, circle.y + Math.sin(start) * circle.r);
            ctx.arc(circle.x, circle.y, circle.r, start, end);
          });
        });
        ctx.strokeStyle = col + 'aa'; ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.stroke(); ctx.restore();
      }
    }

    if (layers.path && pts.length > 1) {
      ctx.beginPath();
      pts.forEach((p, i) => { const x = toX(p.x), y = toY(w, p.y); i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); });
      ctx.strokeStyle = slotRgba(slot, 0.72);
      ctx.lineWidth = 2.2; ctx.stroke();
    }

    // Colour stays purely weapon identity. Hits read as bigger solid dots
    // with a dark separator so they lift off the figure; misses fade back.
    // Pellets are drawn smaller, in place of their shell's dot.
    const drawSprayDot = (p, zone, scale) => {
      const x = toX(p.x), y = toY(w, p.y);
      if (!sprayZones) {
        ctx.beginPath(); ctx.arc(x, y, sprayDotRadius * scale, 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill();
        return;
      }
      if (!zone) {
        ctx.beginPath(); ctx.arc(x, y, sprayDotRadius * scale, 0, Math.PI * 2);
        ctx.fillStyle = col + '80'; ctx.fill();
        return;
      }
      const r = sprayDotRadius * 1.3 * scale;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = col; ctx.fill();
      if (r > 1.6) {
        ctx.strokeStyle = 'rgba(8,13,13,0.85)';
        ctx.lineWidth = Math.min(1.4, r * 0.32);
        ctx.stroke();
      }
    };
    if (layers.spray) sprayPts.forEach((p, i) => {
      if (p.pellets) p.pellets.forEach((q, j) => drawSprayDot(q, sprayZones?.[i]?.[j], 0.7));
      else drawSprayDot(p, sprayZones?.[i], 1);
    });
  });

  ctx.restore();
  return { xMin, xMax, yMin, yMax, spreadBubbleIdxs, isTargetView, targetHits };
}

function renderAttachmentStats(loadouts) {
  const el = document.getElementById('attStats');
  if (!el) return;
  const signed = (v, unit = '', dec = 0) => {
    const n = +v;
    return ((n > 0 ? '+' : '') + n.toFixed(dec)) + unit;
  };
  const escAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // Barrels and lights that scale bloom scale its recovery with it, which is no loss of
  // recovery. The selected build's factor applies to every row so only real changes show.
  const bloomScale = { ads: 1, hip: 1 };
  const adsSpreadRecovery = w => {
    const dyn = spreadDynamics(w, 'ads');
    return dyn.firingOffset
      * bloomScale.ads
      * (1 + (w._adsSpreadDecayBoost ?? 0));
  };
  const hipSpreadRecovery = w => {
    const dyn = spreadDynamics(w, 'hip');
    return dyn.firingOffset
      * bloomScale.hip;
  };
  const adsRecoilDecay = w => w._adsRecoilDecayMult ?? 1;
  const metrics = [
    { lbl: 'ADS Time',            val: w => w._adsTimeMs,                   unit: 'ms',  dec: 0, lowerBetter:  true, tooltip: 'Time to aim down sights.' },
    { lbl: 'ADS Move Speed',      val: w => w._adsMoveSpeedMult == null ? null : Number(formatMovementMultiplier(w._adsMoveSpeedMult)),             unit: '×',   dec: 2, higherBetter: true, tooltip: 'Movement speed multiplier while ADS.' },
    { lbl: 'Sprint Recovery',     val: w => w._sprintRecoveryMs,            unit: 'ms',  dec: 0, lowerBetter:  true, tooltip: 'Sprint-to-fire delay: how long after sprinting before you can shoot.' },
    { lbl: 'Deploy Speed', displayLabel: 'Draw Speed', val: w => w.deployT != null ? w.deployT * 1000 : null, unit: 'ms', dec: 0, lowerBetter: true, tooltip: 'Draw time when switching to the weapon.' },
    { lbl: 'Holster Speed',       val: w => w.undeployT != null ? w.undeployT * 1000 : null, unit: 'ms', dec: 0, lowerBetter: true, tooltip: "Time to put the weapon away. This is the weapon's holster setting, not total swap time." },
    { lbl: 'Bullet Vel',          val: w => w.bulletVel,                     unit: 'm/s', dec: 0, higherBetter: true, tooltip: 'Muzzle velocity. Faster bullets have less travel time and drop at range.' },
    { lbl: 'Bullet Drag',         val: w => w._projectileModel?.dragPerMeter, unit: '/m', dec: 4, lowerBetter: true, tooltip: 'Projectile drag. Lower keeps the bullet faster at range, with less travel time and drop.' },
    { lbl: 'Mag Size',            val: w => w.mag,                           unit: '',    dec: 0, higherBetter: true, tooltip: 'Rounds per magazine.' },
    { lbl: 'Tac Reload',          val: w => w.tacRld,                        unit: 's',   dec: 3, lowerBetter:  true, tooltip: 'Reload time with rounds left in the magazine.' },
    { lbl: 'Rechamber Time', fireMode: 'bolt', val: w => 60000 / w.rpm,      unit: 'ms',  dec: 0, lowerBetter:  true, tooltip: 'Time from one shot to the next while you work the bolt. Less gives a higher fire rate.' },
    { lbl: 'ADS Recoil/Shot',     val: w => w.recoilV,                       unit: '°',   dec: 2, lowerBetter:  true, tooltip: 'Vertical recoil per shot while ADS. Lower is easier to control.' },
    { lbl: 'ADS Recoil Variation', val: w => w.recoilVar,                    unit: '°',   dec: 1, lowerBetter:  true, tooltip: 'Horizontal randomness of each shot\'s recoil while ADS. Lower is more predictable.' },
    { lbl: 'Recoil Recovery',     val: adsRecoilDecay,                     unit: '×',   dec: 2, higherBetter: true, tooltip: 'Recoil recovery multiplier while ADS: how quickly your aim settles back after each kick.' },
    { lbl: 'Recoil Duration',     val: w => w.recoil?.ads?.duration != null ? w.recoil.ads.duration * 1000 : null, unit: 'ms', dec: 0, higherBetter: true, tooltip: 'How long each shot\'s kick takes to play out. A longer kick is smoother to track but not smaller.' },
    { lbl: 'Spread Inc/Shot',     val: w => w.recoilIncAds,                  unit: '°',   dec: 2, lowerBetter:  true, tooltip: 'Bloom added per shot while ADS. Lower keeps sustained fire tighter.' },
    { lbl: 'Hip Spread/Shot',     val: w => w.spreadDyn?.hip?.inc,            unit: '°',   dec: 2, lowerBetter:  true, tooltip: 'Bloom added per hipfire shot. Lower keeps sustained hipfire tighter.' },
    { lbl: 'ADS Spread Recovery', val: adsSpreadRecovery,                    unit: '°/s', dec: 2, higherBetter: true, tooltip: 'How fast ADS bloom recovers while you keep firing.' },
    { lbl: 'Hip Spread Recovery', val: hipSpreadRecovery,                    unit: '°/s', dec: 2, higherBetter: true, tooltip: 'How fast hipfire bloom recovers while you keep firing.' },
    { lbl: 'Mov Spread',          val: w => w.spread?.adsMove?.[0],        unit: '°',   dec: 2, lowerBetter:  true, tooltip: 'Minimum ADS spread while moving. Lower is more accurate.' },
    { lbl: 'Hipfire Spread',      val: w => w.spread?.hipStand?.[0],         unit: '°',   dec: 3, lowerBetter:  true, tooltip: 'Minimum standing hipfire spread. Lower is more accurate.' },
    { lbl: '3D Spot',             val: w => w._worldSpot,                    unit: 'm',   dec: 0, lowerBetter:  true, tooltip: 'Spot-on-fire range for the in-world marker: enemies within it see you when you shoot. 0 m means firing never spots you.' },
    { lbl: 'Minimap Spot',        val: w => w._minimapSpot,                  unit: 'm',   dec: 0, lowerBetter:  true, tooltip: 'Spot-on-fire range for the minimap: enemies within it see you on their minimap when you shoot. 0 m means firing never spots you.' },
    { lbl: 'HS Mult',             val: w => w._hsMult,                       unit: '×',   dec: 2, higherBetter: true, tooltip: 'Headshot damage multiplier.' },
    { lbl: 'Collateral Mult',    val: w => w._collateralMult,               unit: '×',   dec: 2, higherBetter: true, tooltip: 'Damage multiplier for bullets that penetrate a target or a thin surface.' },
  ];
  const estimatedFieldsForMetric = {
    'ADS Time': ['adsTimeTierMod', 'adsTimeTierShift'],
    'ADS Move Speed': ['adsMoveSpeedTierShift'],
    'Sprint Recovery': ['sprintRecoveryTierShift', 'adsTimeTierShift'],
    'Deploy Speed': ['deployTimeTierShift', 'deployBaseIndex', 'deployTimeTable'],
    'Holster Speed': ['deployTimeTierShift', 'deployBaseIndex', 'deployTimeTable'],
    'Bullet Vel': ['velMult', 'velTierMod'],
    'Bullet Drag': ['dragPerMeter'],
    'Mag Size': ['mag'],
    'Tac Reload': ['tacRld', 'tacRldOverrideMs', 'reloadSpeedTier', 'reloadSpeedMult'],
    'ADS Recoil/Shot': ['adsRecoilTierMod'],
    'ADS Recoil Variation': ['adsRecoilVariationTierMod'],
    'Recoil Recovery': ['adsRecoilDecayMult'],
    'Recoil Duration': ['recoilDurationOverride', 'recoilDurationAdd'],
    'Spread Inc/Shot': ['adsSpreadIncMult'],
    'ADS Spread Recovery': ['adsSpreadDecayBoost', 'adsSpreadFiringDecOffsetMult', 'adsSpreadFiringDecCoefMult'],
    'Hip Spread/Shot': ['hipSpreadIncMult'],
    'Hip Spread Recovery': ['hipSpreadFiringDecOffsetMult', 'hipSpreadFiringDecCoefMult'],
    'Mov Spread': ['movingAdsSpreadTierMod'],
    'Hipfire Spread': ['hipSpreadTierMod'],
    '3D Spot': ['worldSpotMult'],
    'Minimap Spot': ['minimapSpotMult'],
    'HS Mult': ['hsMult', 'headshotMult'],
    'Collateral Mult': ['collateralMult'],
  };
  const selectedAttachmentRecords = (weapon, atts) => {
    const wm = WEAPON_MAG[weapon.id];
    return [
      ATT_BY_ID.SIGHTS[atts.sight],
      ATT_BY_ID.MUZZLES[atts.muzzle],
      ATT_BY_ID.BARRELS[atts.barrel],
      ...Object.values(Loadout.resolveMountAttachments(atts, weapon, _atts)),
      ATT_BY_ID.AMMO[atts.ammo],
      ATT_BY_ID.ERGOS[atts.ergo],
      wm?.mags?.[atts.mag ?? wm.def],
    ].filter(Boolean);
  };
  const hasEstimatedEffect = (fields, records, weapon) => (fields ?? []).some(field => records.some(att =>
    Loadout.isAssumedField(att, field, weapon.id)));
  // Source steps shown beside each attachment's contribution in the breakdown.
  // A tier step's third entry is +1 when a positive step improves the stat, −1 when it worsens it.
  const stepFieldsForMetric = {
    'ADS Time': [['adsTimeTierMod', 'tier', 1], ['adsTimeTierShift', 'tier', -1]],
    'ADS Move Speed': [['adsMoveSpeedTierShift', 'tier', -1]],
    'Sprint Recovery': [['sprintRecoveryTierShift', 'tier', -1]],
    'Deploy Speed': [['deployTimeTierShift', 'tier', -1]],
    'Holster Speed': [['deployTimeTierShift', 'tier', -1]],
    'Bullet Vel': [['velTierMod', 'tier', 1]],
    'Tac Reload': [['reloadSpeedTier', 'reloadTier'], ['reloadSpeedMult', 'mult']],
    'ADS Recoil/Shot': [['adsRecoilTierMod', 'tier', 1]],
    'ADS Recoil Variation': [['adsRecoilVariationTierMod', 'tier', 1]],
    'Recoil Recovery': [['adsRecoilDecayMult', 'mult']],
    'Spread Inc/Shot': [['adsSpreadIncMult', 'mult']],
    'Hip Spread/Shot': [['hipSpreadIncMult', 'mult']],
    'ADS Spread Recovery': [['adsSpreadDecayBoost', 'pct']],
    'Mov Spread': [['movingAdsSpreadTierMod', 'tier', 1]],
    'Hipfire Spread': [['hipSpreadTierMod', 'tier', -1]],
    '3D Spot': [['worldSpotMult', 'mult']],
    'Minimap Spot': [['minimapSpotMult', 'mult']],
    'Weapon Sway': [['weaponSwayMult', 'mult']],
  };
  const utilityTooltips = {
    'Fire while Sprinting': 'Lets you shoot while sprinting.',
    'Gadget Draw Speed': 'Mounts an underbarrel launcher (HE, thermobaric or smoke) for a faster gadget draw.',
    'Flashlight': 'Flashlight that can blind enemies. Shows when it is on: toggled manually, only while ADS, or only in hipfire.',
    'Auto-Zeroing': 'Sets scope zeroing to the distance under the crosshair.',
    'Reload in ADS': 'Reload without leaving ADS.',
    'Rechamber in ADS': 'Cycle the bolt without leaving ADS.',
  };
  const plainName = rec => Loadout.attDisplayName({ ...rec, assumed: false, assumedFields: {} });
  // Source steps as numbers: tiers add (positive is better), multipliers and reload
  // speeds multiply, percentage boosts add.
  const stepParts = (rec, lbl, weapon) => (stepFieldsForMetric[lbl] ?? []).map(([field, kind, sign]) => {
    const v = rec?.[field] ?? rec?.[`${field}ByWeapon`]?.[weapon.id];
    if (!Number.isFinite(v)) return null;
    if (kind === 'tier') return v ? { kind, v: v * sign } : null;
    if (kind === 'reloadTier') return v ? { kind: 'speed', v: _balance.RELOAD_SPEED_MULTIPLIERS[v] } : null;
    if (kind === 'pct') return v ? { kind, v } : null;
    if (lbl === 'Tac Reload') return v !== 1 ? { kind: 'speed', v } : null;
    return v !== 1 ? { kind, v } : null;
  }).filter(Boolean);
  const stepString = parts => parts.map(({ kind, v }) => (kind === 'tier' ? `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v)} tier${Math.abs(v) === 1 ? '' : 's'}`
    : kind === 'pct' ? `${v >= 0 ? '+' : '−'}${+(Math.abs(v) * 100).toFixed(1)}%`
      : `×${+v.toFixed(3)}${kind === 'speed' ? ' speed' : ''}`)).join(', ');
  // The net row's step: tier total, product of factors, sum of boosts.
  const netStep = rows => {
    const byKind = {};
    for (const { kind, v } of rows.flatMap(row => row.parts)) {
      byKind[kind] = kind === 'tier' || kind === 'pct' ? (byKind[kind] ?? 0) + v : (byKind[kind] ?? 1) * v;
    }
    // Cancelling steps still show (±0 tiers, ×1) so the net explains itself.
    return stepString(Object.entries(byKind).map(([kind, v]) => ({ kind, v })));
  };
  const bloomScaleNote = {
    'Spread Inc/Shot': k => `Bloom recovery is scaled to match, so ADS bloom stays at ×${k} or less throughout a burst and clears no slower.`,
    'Hip Spread/Shot': k => `Bloom recovery is scaled to match, so hipfire bloom stays at ×${k} or less throughout a burst and clears no slower.`,
    'ADS Spread Recovery': (k, names) => `Not listed: ${names}. Recovery scaled in step with the smaller bloom does not slow recovery.`,
    'Hip Spread Recovery': (k, names) => `Not listed: ${names}. Recovery scaled in step with the smaller bloom does not slow recovery.`,
  };
  const colorFor = (m, d) => (Math.abs(d) < 0.0005 ? 'var(--muted)'
    : ((m.higherBetter && d > 0) || (m.lowerBetter && d < 0)) ? 'var(--green)' : 'var(--red)');
  // A chip whose hover/tap popover lists each attachment's own contribution.
  const chipHtml = ({ label, value, color, desc, head, rows = [], footer = [] }) => {
    // Columns: attachment | source step | value, so the value sits on the right.
    const cells = (r, cls = '') => `<span class="${cls}">${r.name}</span>`
      + `<span class="att-tt-step ${cls}">${r.step ? escAttr(r.step) : ''}</span>`
      + `<span class="att-tt-val ${cls}" style="color:${r.color ?? 'inherit'}">${r.value}</span>`;
    const body = rows.length ? `<div class="att-tt-grid">${head ? cells(head) : ''}${rows.map(r => cells(r)).join('')}`
      + footer.map((f, i) => (f.total ? (i ? '' : '<div class="att-tt-rule"></div>') + cells(f, 'att-tt-total')
        : `<span class="att-tt-note">${escAttr(f.note)}</span>`)).join('')
      + '</div>' : '';
    const aria = escAttr(`${label.replace(/<[^>]+>/g, '')}: ${value}. ${desc}`);
    return `<div class="att-chip" tabindex="0" aria-label="${aria}"><div class="att-chip-lbl">${label}</div><div class="att-chip-val" style="color:${color}">${value}</div>`
      + `<div class="rc-tt att-tt"><div class="att-tt-desc">${escAttr(desc)}</div>${body}</div></div>`;
  };
  const anyClass = loadouts.some(x => x.weapon && x.atts?.soldier);
  let html = `<div class="ptitle" style="margin-bottom:9px">Attachment${anyClass ? ' / Class' : ''} Effects</div>`;
  let rendered = false;
  loadouts.filter(x => x.weapon).forEach(({ weapon, atts, build, colClass }) => {
    // Baseline is the bare weapon, so default sights, barrels and magazines show their effects.
    const defaults = defaultAttsForWeapon(weapon);
    const baseWeapon = bareAppliedWeapon(weapon);
    const curWeapon = build ?? applyAttachments(weapon, atts);
    const withProjectile = (w, ammo) => ({ ...w, _projectileModel: projectileModelFor(w, { ammo }) });
    const base = withProjectile(baseWeapon, defaults.ammo);
    const cur = withProjectile(curWeapon, atts.ammo ?? defaults.ammo);
    bloomScale.ads = cur._adsSpreadFiringDecOffsetMult ?? 1;
    bloomScale.hip = cur._hipSpreadFiringDecOffsetMult ?? 1;
    // Mounted, a bipod or grip pod adds its deployed effects to its own row. Steady Aim is left
    // out of these builds: it has a row of its own.
    const measured = (w, ammo) => withProjectile(cur._deployed ? applyDeployedState({ ...w, _mountedRecoilTierMod: 0 }) : w, ammo);
    const withDeployed = record => {
      const deployed = cur._deployed && record?.deployed;
      return deployed ? { ...record,
        adsRecoilTierMod: (record.adsRecoilTierMod ?? 0) + (deployed.recoilTierMod ?? 0),
        adsSpreadIncMult: (record.adsSpreadIncMult ?? 1) * (deployed.adsSpreadK ?? 1),
        hipSpreadTierMod: (record.hipSpreadTierMod ?? 0) + (deployed.hipSpreadTierMod ?? 0) } : record;
    };
    const contributions = attachmentContributions(weapon, atts, defaults).map(c => ({
      ...c,
      record: withDeployed(c.record),
      name: plainName(c.record),
      build: measured(c.build, c.ammo ?? defaults.ammo),
      base: measured(c.base, c.baseAmmo ?? defaults.ammo),
    }));
    const selectedAttachments = selectedAttachmentRecords(weapon, atts);
    const bugs = Loadout.selectedGameBugs(atts, LOADOUT_DATA, weapon);
    const bugMetrics = new Set(bugs.flatMap(bug => bug.metrics));
    const bugMark = lbl => bugMetrics.has(lbl) ? `${Loadout.GAME_BUG_MARK}` : '';
    const rowMarks = (c, lbl, fields) => `${(fields ?? []).some(f => Loadout.isAssumedField(c.record, f, weapon.id)) ? '*' : ''}`
      + `${bugs.some(b => b.slot === c.slot && b.attachments.includes(c.record?.id) && b.metrics.includes(lbl)) ? `${Loadout.GAME_BUG_MARK}` : ''}`;
    // Rows for one numeric stat: what each part changes on top of the rows above it, then the
    // net. `before` and `after` hold rows that are not attachments. `from` and `to`, the bare
    // weapon's value and the build's, open and close the sum where the stat has a value to show.
    const breakdown = (m, valueOf, fmt, net, { before = [], after = [], from, to } = {}) => {
      const amount = d => (Math.abs(d) < 0.0005 ? fmt(0).replace(/^[+-]?/, '±') : fmt(d));
      const change = c => (Number.isFinite(valueOf(c.base)) ? (valueOf(c.build) ?? NaN) - valueOf(c.base) : NaN);
      const all = [...before, ...contributions.map(c => ({ d: change(c),
        name: escAttr(c.name) + rowMarks(c, m.lbl, estimatedFieldsForMetric[m.lbl]),
        parts: stepParts(c.record, m.lbl, weapon) })), ...after].filter(row => Number.isFinite(row.d));
      // A step with no room left on its ladder shows as ±0 beside the steps that used it up.
      const rows = all.some(row => Math.abs(row.d) >= 0.0005)
        ? all.filter(row => Math.abs(row.d) >= 0.0005 || row.parts.length) : [];
      rows.forEach(row => { row.step = stepString(row.parts); row.value = amount(row.d); row.color = colorFor(m, row.d); });
      const footer = rows.length > 1
        ? [{ name: 'Net change', total: true, step: netStep(rows), value: amount(net), color: colorFor(m, net) }] : [];
      if (from == null) return { rows, footer };
      footer.push({ name: 'Final', total: true, value: `${to.toFixed(m.dec)}${m.unit}` });
      return { head: { name: 'Base', value: `${from.toFixed(m.dec)}${m.unit}` }, rows, footer };
    };
    const chips = [];
    metrics.forEach(m => {
      if (m.fireMode && m.fireMode !== weapon.fireMode) return;
      const baseVal = m.val(base);
      let curVal = m.val(cur);
      // Console input scales recoil per shot on top of the attachments, so it
      // shows as its own row in the recoil breakdown.
      const after = [];
      // Steady Aim's mounted recoil tiers, once the Mounted stance has applied them.
      if (m.lbl === 'ADS Recoil/Shot' && cur._deployed && cur._mountedRecoilTierMod && Number.isFinite(curVal)) {
        const d = curVal * (1 - Math.pow(RECOIL_MULT[weapon.id], -cur._mountedRecoilTierMod));
        after.push({ d, name: 'Steady Aim', parts: [{ kind: 'tier', v: cur._mountedRecoilTierMod }] });
      }
      if (m.lbl === 'ADS Recoil/Shot' && state.recoil.platform === 'console' && Number.isFinite(curVal)) {
        const d = curVal * (CONSOLE_RECOIL_MULT - 1);
        curVal += d;
        after.push({ d, name: 'Console', parts: [{ kind: 'mult', v: CONSOLE_RECOIL_MULT }] });
      }
      if (!Number.isFinite(baseVal) || !Number.isFinite(curVal)) {
        chips.push(`<div class="att-chip"><div class="att-chip-lbl">${m.displayLabel ?? m.lbl}</div><div class="att-chip-val" title="Data unavailable">—</div></div>`);
        return;
      }
      const delta = +(curVal - baseVal).toFixed(Math.max(m.dec, 3));
      const fmt = d => signed(+d.toFixed(Math.max(m.dec, 3)), m.unit, m.dec);
      // Bloom recovery also depends on the bloom at the time, so its fixed part is not a value to
      // show. Semi-automatic fire that adds no bloom makes the per-shot values moot.
      const hasValue = !/Spread Recovery/.test(m.lbl) && !(cur._manualSingleNoBloom && /Spread.*\/Shot/.test(m.lbl));
      const { head, rows, footer } = breakdown(m, m.val, fmt, delta, { after, ...(hasValue && { from: baseVal, to: curVal }) });
      const scaleNote = bloomScaleNote[m.lbl];
      const scale = /^Hip/.test(m.lbl) ? bloomScale.hip : bloomScale.ads;
      if (scaleNote && rows.length && Math.abs(scale - 1) > 0.0005) {
        const field = /^Hip/.test(m.lbl) ? 'hipSpreadFiringDecOffsetMult' : 'adsSpreadFiringDecOffsetMult';
        const names = contributions.filter(c => (c.record?.[field] ?? 1) !== 1).map(c => c.name).join(', ');
        footer.push({ note: scaleNote(+scale.toFixed(2), names) });
      }
      // Match Trigger's spread rows: semi-automatic fire already adds no spread
      // per shot on every weapon except EF88, BROD 3, Mk 24 and NSW4 (ATTACHMENT_BUGS.md
      // entry 26), so on the others the rows change nothing in practice.
      if ((m.lbl === 'Spread Inc/Shot' || m.lbl === 'Hip Spread/Shot') && weapon.fireModes?.single?.hipNoBloomOnSwitch === true
        && selectedFireMode(weapon, atts) === 'single' && contributions.some(c => c.record?.semiAuto?.spreadIncMult === 0)) {
        footer.push({ note: 'Semi-automatic fire already adds no spread per shot on this weapon, so this changes nothing in practice.' });
      }
      // A net of zero still shows when attachments cancel each other out.
      if (Math.abs(delta) < 0.0005 && !rows.length) return;
      const label = `${m.displayLabel ?? m.lbl}${hasEstimatedEffect(estimatedFieldsForMetric[m.lbl], selectedAttachments, weapon) ? '*' : ''}${bugMark(m.lbl)}`;
      chips.push(chipHtml({ label, value: Math.abs(delta) < 0.0005 ? `±0${m.unit}` : signed(delta, m.unit, m.dec),
        color: colorFor(m, delta), desc: m.tooltip ?? m.lbl, head, rows, footer }));
    });
    const swayMetric = { lbl: 'Weapon Sway', lowerBetter: true, unit: '%', dec: 1 };
    // Sniper rifles carry a sway penalty that the Recon trait cancels. It has a row of its own.
    const swayPenalty = cur._swayPenalty ?? 1;
    const swayPct = w => (w._weaponSwayMult ?? 1) * 100 / ((base._weaponSwayMult ?? 1) / swayPenalty);
    // Mounting (with or without a bipod or grip pod) stops all sway, whatever the
    // attachments add: measured on the M433, 26 Oct 2026. Its row takes the net to −100%.
    const mounted = state.recoil.stance === 'mount';
    const swayVal = mounted ? -100 : swayPct(cur) - 100;
    const sway = breakdown(swayMetric, swayPct, d => signed(d, '%', 1), swayVal, {
      before: swayPenalty !== 1 ? [{ d: (swayPenalty - 1) * 100, name: 'Sniper rifle sway penalty', parts: [{ kind: 'mult', v: swayPenalty }] }] : [],
      from: 100, to: 100 + swayVal,
      after: mounted ? [{ d: -swayPct(cur), name: 'Mounted', parts: [{ kind: 'mult', v: 0 }] }] : [],
    });
    if (Math.abs(swayVal) >= 0.05 || sway.rows.length) {
      const label = `Weapon Sway${hasEstimatedEffect(['weaponSwayMult'], selectedAttachments, weapon) ? '*' : ''}${bugMark('Weapon Sway')}`;
      chips.push(chipHtml({ label, value: Math.abs(swayVal) < 0.05 ? '±0%' : signed(swayVal, '%', 1),
        color: colorFor(swayMetric, swayVal), head: sway.head, rows: sway.rows, footer: sway.footer,
        desc: mounted
          ? 'Weapon sway while ADS, compared with the bare weapon. Mounting stops all weapon and camera sway, with or without a bipod or grip pod.'
          : 'Weapon sway while ADS, compared with the bare weapon. Sway modifiers multiply. Camera sway is not included.'
            + (swayPenalty !== 1 ? ` Sniper rifles sway ×${swayPenalty} unless the Recon class is selected.` : '') }));
    }
    const sourceRow = (c, value, color) => ({ name: escAttr(c.name), value, color });
    const vrVal = cur._visualRecoil ?? 0;
    if (vrVal !== 0) {
      const reduced = vrVal < 0;
      const label = `Visual Recoil${hasEstimatedEffect(['visualRecoil'], selectedAttachments, weapon) ? '*' : ''}`;
      const value = reduced ? 'Decreased' : 'Increased', color = reduced ? 'var(--green)' : 'var(--red)';
      chips.push(chipHtml({ label, value, color, desc: 'Visual recoil (camera shake) when firing. The size of the change is not modelled.',
        rows: contributions.filter(c => c.record?.visualRecoil).map(c => sourceRow(c, value, color)) }));
    }
    const regenDelayDelta = (cur._healthRegenDelayS ?? 0) - (base._healthRegenDelayS ?? 0);
    if (regenDelayDelta !== 0) {
      const label = `Enemy Health Regen${hasEstimatedEffect(['healthRegenDelayAddS'], selectedAttachments, weapon) ? '*' : ''}`;
      const value = signed(regenDelayDelta, 's', 0), color = regenDelayDelta > 0 ? 'var(--green)' : 'var(--red)';
      chips.push(chipHtml({ label, value, color,
        desc: `Delay before an enemy you hit starts regenerating health: ${cur._healthRegenDelayS}s, versus ${base._healthRegenDelayS}s with the default ammo. Longer is better.`,
        rows: contributions.filter(c => c.slot === 'ammo').map(c => sourceRow(c, value, color)) }));
    }
    if (cur._laserVisible != null) {
      const visible = cur._laserVisible;
      const label = `Laser Visibility${hasEstimatedEffect(['laserVisible'], selectedAttachments, weapon) ? '*' : ''}`;
      const value = visible ? 'Visible' : 'Not Visible', color = visible ? 'var(--red)' : 'var(--green)';
      chips.push(chipHtml({ label, value, color, desc: 'Whether enemies can see your laser.',
        rows: contributions.filter(c => c.record?.laserVisible != null).map(c => sourceRow(c, value, color)) }));
    }
    const accessory = ATT_BY_ID.ACCESSORIES[atts.accessory ?? 'none'];
    if (accessory?.scopeGlint === 'reduced') {
      // The source gives no defined glint quantity, so only the direction is shown.
      const value = 'Reduced', color = 'var(--green)';
      chips.push(chipHtml({ label: 'Scope Glint', value, color,
        desc: 'How visible your scope glint is to enemies. The coating reduces the visible cone of glint; the size of the change is not modelled.',
        rows: [{ name: escAttr(accessory.name), value, color }] }));
    }
    const grip = ATT_BY_ID.GRIPS[atts.grip ?? 'none'];
    if (grip?.stanceSway === 'reduced') {
      // The game files hold no value for this effect; the direction comes from the operator's jump recordings.
      const value = 'Reduced', color = 'var(--green)';
      chips.push(chipHtml({ label: 'Stance-Change Sway', value, color,
        desc: 'Weapon sway while changing stance (jumping, crouching, going prone) when aiming. The game files hold no value for this; in jump recordings the weapon dip fell to about 0.3x. The size of the change is not modelled.',
        rows: [{ name: escAttr(grip.name), value, color }] }));
    }
    Object.entries(cur._utilities ?? {}).forEach(([lbl, value]) => {
      chips.push(chipHtml({ label: escAttr(lbl), value: escAttr(value), color: 'var(--green)',
        desc: utilityTooltips[lbl] ?? `${lbl}: a capability added by the selected attachment.`,
        rows: contributions.filter(c => c.record?.utilities?.[lbl]).map(c => sourceRow(c, escAttr(c.record.utilities[lbl]), 'var(--green)')) }));
    });
    if (!chips.length && !bugs.length) return;
    rendered = true;
    const bugNotes = bugs.map(bug => `<div class="att-bug-note">${Loadout.GAME_BUG_MARK} <b>${escAttr(bug.attachmentName)}:</b> ${bug.suspected ? 'Likely bugged. ' : 'Bugged. '}${escAttr(bug.note)}</div>`).join('');
    html += `<div class="att-block"><div class="att-name ${colClass}">${weaponDisplayLabel(weapon)}</div>${chips.length ? `<div class="att-grid">${chips.join('')}</div>` : ''}${bugNotes}</div>`;
  });
  if (!rendered) html += `<div class="att-empty">No attachment${anyClass ? ' or class' : ''} stat changes</div>`;
  el.innerHTML = html;
}

/**
 * Mirrors the plot's Angle Plot / Soldier Target tab strip so the stats column
 * swaps the same way the chart does. Impact stats only exist once the pattern
 * is projected onto a soldier, so that tab greys out in the angle view. The
 * pop-out stacks both blocks, so it has nothing to swap and gets no strip.
 */
function statsTabsHtml(active, impactEnabled) {
  const tab = (key, label, disabled, title) => {
    const on = active === key;
    return `<button class="rc-tab${on ? ' on' : ''}" type="button" role="tab" aria-selected="${on}"`
      + `${disabled ? ' disabled aria-disabled="true"' : ''} data-stats-tab="${key}" title="${title}">${label}</button>`;
  };
  return `<div class="rc-tabstrip rc-stats-tabstrip" role="tablist" aria-label="Stats view">`
    + tab('recoil', 'Recoil / Spread Stats', false, 'Show the recoil and spread stats for this loadout')
    + tab('impact', 'Target Impact Stats', !impactEnabled,
        impactEnabled ? 'Show the per-body-part damage breakdown' : 'Switch the plot to Soldier Target to see impact stats')
    + `</div>`;
}

let recoilPlotFrame = null;
function scheduleRecoilPlot() {
  if (recoilPlotFrame != null) return;
  recoilPlotFrame = requestAnimationFrame(() => {
    recoilPlotFrame = null;
    renderRecoil({ plotOnly: true });
  });
}

const recoilKey = (k, what) => `<span class="rc-key"><kbd>${k}</kbd>${what}</span>`;
// Mouse controls for the Angle Plot and Soldier Target, in the Firing Range's key-legend style.
function recoilPlotHint(view) {
  const isTarget = view === 'target';
  return [recoilKey('Ctrl+click', isTarget ? 'aim &amp; redraw' : 'redraw'),
    recoilKey('Shift+drag', 'pan'), recoilKey('Shift+scroll', 'zoom'),
    ...(isTarget ? [recoilKey('Ctrl+scroll', 'distance')] : [])].join('');
}

function renderRecoil({ plotOnly = false } = {}) {
  if (!document.getElementById('rcMain').clientWidth) return;
  if (recoilPlotFrame != null) cancelAnimationFrame(recoilPlotFrame);
  recoilPlotFrame = null;
  if (isTargetGeometry()) state.recoil.distance = snapTargetDistance(state.recoil.distance);
  scheduleUrlSync();
  // Every shown weapon's simulated build, indexed by slot; the range fires Weapon 1 only.
  let builds = shownBuilds(selectedSimBuild);
  const w1 = builds[0];
  if (builds.some(w => w && !validateWeaponSimulation(w))) {
    const canvas = document.getElementById('rcMain');
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#aab7bb'; ctx.font = '14px sans-serif';
    ctx.fillText('Simulation unavailable: missing weapon data.', 20, 40);
    document.getElementById('rcStats').textContent = 'Simulation unavailable. Use View errors for details.';
    return;
  }
  const shotCount = selectedRecoilShotCount();
  // The base frame feeds the auto magnification, so it has to settle before
  // any of the control read-outs are written.
  if (isTargetGeometry()) computeTargetBaseFrame(builds, shotCount);

  if (!plotOnly) renderAttachmentStats(shownSlots().map((slot, i) =>
    ({ weapon: slot.weapon, atts: slotAtts(slot), build: builds[i], colClass: `c${i + 1}` })));

  const { aim, stance, layers, refSeed } = state.recoil;
  const pressed = (id, on) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('on', on);
    el.setAttribute('aria-pressed', String(on));
  };
  pressed('rcModeScatter', layers.scatter);
  pressed('rcModeSpread', layers.spray);
  pressed('rcModePath', layers.path);
  pressed('rcSpreadToggleBtn', layers.spread);
  pressed('rcConeToggleBtn', layers.cone);
  pressed('rcAimAds', aim === 'ads');
  pressed('rcAimHip', aim === 'hip');
  pressed('rcStanceStand', stance === 'stand');
  pressed('rcStanceMove', stance === 'move');
  pressed('rcStanceMount', stance === 'mount');
  const invertToggle = document.getElementById('rcRangeInvert');
  if (invertToggle) {
    invertToggle.hidden = state.recoil.view !== 'range';
    invertToggle.classList.toggle('on', rangeInvertY);
    invertToggle.setAttribute('aria-pressed', String(rangeInvertY));
  }
  const crosshairToggle = document.getElementById('rcCrosshairToggle');
  if (crosshairToggle) {
    // Only the soldier target has a crosshair overlay to toggle: the angle plot's
    // origin is the aim point, and the range draws its own live crosshair.
    crosshairToggle.hidden = state.recoil.view !== 'target';
    crosshairToggle.setAttribute('aria-pressed', String(state.recoil.crosshair));
    const label = `${state.recoil.crosshair ? 'Hide' : 'Show'} crosshair overlay`;
    crosshairToggle.title = label;
    crosshairToggle.setAttribute('aria-label', label);
  }
  // The Firing Range fires from the magazine under the mouse, so the title drops
  // the simulated shot count there.
  const shotsField = document.getElementById('rcShotsField');
  if (shotsField) shotsField.hidden = state.recoil.view === 'range';
  const isTarget = isTargetGeometry();
  const targetControls = document.getElementById('rcTargetControls');
  if (targetControls) targetControls.hidden = !isTarget;
  const targetWidthInput = document.getElementById('rcTargetWidth');
  const targetHeightInput = document.getElementById('rcTargetHeight');
  const targetFovInput = document.getElementById('rcTargetFov');
  if (!targetDisplaySettingsLoaded) {
    targetDisplaySettingsLoaded = true;
    const defaults = defaultTargetResolution();
    if (targetWidthInput) targetWidthInput.value = defaults.width;
    if (targetHeightInput) targetHeightInput.value = defaults.height;
    if (targetFovInput) targetFovInput.value = String(ADS_1X_HFOV_DEG);
    try {
      const storedWidth = Number(localStorage.getItem('bf6.targetResolutionWidth'));
      const storedHeight = Number(localStorage.getItem('bf6.targetResolutionHeight'));
      const storedFov = Number(localStorage.getItem('bf6.targetFov'));
      if (targetWidthInput && Number.isFinite(storedWidth) && storedWidth > 0) targetWidthInput.value = String(Math.round(storedWidth));
      if (targetHeightInput && Number.isFinite(storedHeight) && storedHeight > 0) targetHeightInput.value = String(Math.round(storedHeight));
      if (targetFovInput && Number.isFinite(storedFov) && storedFov >= 1 && storedFov <= 179) targetFovInput.value = String(Math.round(storedFov));
    } catch { /* localStorage may be unavailable in a restricted browser context. */ }
  }
  const isRange = state.recoil.view === 'range';
  Object.entries({ rcViewAngle: 'angle', rcViewTarget: 'target', rcViewRange: 'range' }).forEach(([id, view]) => {
    const tab = document.getElementById(id);
    if (!tab) return;
    const on = state.recoil.view === view;
    tab.classList.toggle('on', on);
    tab.setAttribute('aria-selected', String(on));
  });
  const distanceField = document.getElementById('rcDistanceField');
  if (distanceField) distanceField.hidden = !isTarget;
  const zeroReadout = document.getElementById('rcZeroReadout');
  if (zeroReadout) zeroReadout.hidden = !isTarget || !builds.some(isZeroableWeapon);
  const zeroCycle = document.getElementById('rcZeroCycleBtn');
  if (zeroCycle) {
    // When every shown DMR/sniper has a locked zero, show it and stop cycling.
    const zeroable = builds.filter(isZeroableWeapon);
    const locked = zeroable.length > 0 && zeroable.every(b => Number.isFinite(b.fixedZero));
    zeroCycle.textContent = `${locked ? zeroDistanceFor(zeroable[0]) : state.recoil.zeroDistance} m`;
    zeroCycle.disabled = locked;
    zeroCycle.title = locked ? 'Zeroing is fixed in game for this weapon' : 'Cycle DMR/sniper zero distance';
  }
  if (!isTarget) document.getElementById('rcMain')?.classList.remove('aiming');
  const hint = document.getElementById('rcHint');
  recoilTouchControls?.sync();
  if (hint) {
    // The range lists its controls once, here, as a key legend; the canvas HUD
    // keeps only ammunition and the trigger mode.
    const key = recoilKey;
    // The same legend whether or not the plot holds the mouse; the banner on
    // the plot is what says to click in.
    const rangeHint = !firingRange?.supportsLock()
      ? 'The Firing Range is fired with a mouse, so it works on a computer only'
      : [key('Click', 'fire'), key('R', 'reload'), key('C', 'clear'), key('Esc', 'release'),
        key('Shift+drag', 'pan'), key('Shift+scroll', 'zoom'), key('Ctrl+scroll', 'distance')].join('');
    const touchHint = isRange ? null : recoilTouchControls?.hint();
    if (touchHint != null) { if (hint.textContent !== touchHint) hint.textContent = touchHint; }
    else {
      const nextHint = isRange ? rangeHint : recoilPlotHint(state.recoil.view);
      if (hint.innerHTML !== nextHint) hint.innerHTML = nextHint;
    }
  }
  // The hit-zone key sits in the footer strip, next to the dots it explains.
  const zoneLegend = document.getElementById('rcZoneLegend');
  if (zoneLegend) {
    if (!zoneLegend.innerHTML) {
      zoneLegend.innerHTML = RANGE_ZONE_LEGEND.map(([zone, label]) => `<span><i style="background:${RANGE_ZONE_COLORS[zone]}"></i>${label}</span>`).join('')
        + `<span><i class="miss" style="background:${RANGE_MISS_COLOR}"></i>Miss</span>`;
    }
    document.getElementById('rcZoneRow')?.toggleAttribute('hidden', !isRange);
  }
  const aimReadout = document.getElementById('rcAimReadout');
  // The range aims with the mouse, so the Soldier Target aim read-out is not shown there.
  const aimText = document.getElementById('rcAimText');
  // The default aim (centre chest) goes unstated: only a moved aim point or a
  // zeroing offset is worth a line, and an empty read-out leaves the hints the row.
  const aimParts = [];
  if (state.recoil.targetAim !== 'chest') {
    const offset = currentAimOffset();
    aimParts.push(`Aim: ${(offset.x / 100).toFixed(2)} m, ${(offset.y / 100).toFixed(2)} m`);
  }
  if (isTarget && w1) {
    const zero = zeroDistanceFor(w1);
    if (w1._projectileModel && zero != null) {
      const offset = targetVerticalOffsetMeters(w1);
      aimParts.push(offset == null
        ? `drop unavailable at ${zero} m zero`
        : `${Math.abs(offset).toFixed(2)} m from ${zero} m zero`);
    }
  }
  if (aimText) aimText.textContent = aimParts.join(' · ');
  if (aimReadout) aimReadout.hidden = state.recoil.view !== 'target' || !aimParts.length;
  const distanceRange = document.getElementById('rcDistanceRange');
  const distanceReadout = document.getElementById('rcDistanceReadout');
  if (distanceRange) {
    if (isTarget) {
      distanceRange.min = 0; distanceRange.max = TARGET_DISTANCE_LADDER.length - 1; distanceRange.step = 1;
      distanceRange.value = targetDistanceIndex(state.recoil.distance);
    } else {
      distanceRange.min = TARGET_DISTANCE_MIN; distanceRange.max = TARGET_DISTANCE_MAX; distanceRange.step = 5;
      distanceRange.value = Math.max(TARGET_DISTANCE_MIN, state.recoil.distance);
    }
    distanceRange.setAttribute('aria-valuetext', `${state.recoil.distance} m`);
    paintRange(distanceRange);
  }
  if (distanceReadout) distanceReadout.textContent = `${state.recoil.distance} m`;
  const zoomRange = document.getElementById('rcZoomRange');
  if (zoomRange) {
    const bounds = zoomSliderBounds();
    zoomRange.min = bounds.min; zoomRange.max = bounds.max; zoomRange.step = bounds.step;
    zoomRange.value = bounds.value;
    paintRange(zoomRange);
  }
  const zoomReadout = document.getElementById('rcZoomReadout');
  if (zoomReadout) {
    const magnification = isTarget ? currentMagnification() : null;
    const sight = isTarget ? equippedSight() : null;
    const nonStandard = isTarget && magnificationIsNonStandard(magnification, sight);
    zoomReadout.textContent = isTarget ? `${magnification.toFixed(2)}×` : `±${fmtAxisDeg(state.recoil.scaleH)}°`;
    zoomReadout.classList.toggle('rc-zoom-override', nonStandard);
    zoomReadout.title = !isTarget ? 'Horizontal half-span of the plot, in degrees.'
      : nonStandard ? `Not the sight's zoom: the ${sight.name} shows ${sight.magnificationRange
        ? `${sight.magnificationRange[0].toFixed(2)}× to ${sight.magnificationRange[1].toFixed(2)}×`
        : `${sight.magnification.toFixed(2)}×`}. Reset the view to return to it.`
      : `Optic magnification${sight ? ` of the ${sight.name}` : ''}. The plot shows the same field a ${magnification.toFixed(2)}× sight would at this range.`;
  }
  // Off the sight's own zoom, a tick on the slider shows where it is. It is
  // placed after the read-out is written, since a wider read-out moves the slider.
  const zoomMark = document.getElementById('rcZoomMark');
  if (zoomMark && zoomRange) {
    const sight = isTarget ? equippedSight() : null;
    const show = !!sight && currentMagnification() !== sight.magnification;
    zoomMark.hidden = !show;
    if (show) {
      const min = +zoomRange.min, max = +zoomRange.max;
      const frac = max === min ? 0 : (magnificationIndex(sight.magnification) - min) / (max - min);
      const thumb = zoomRange.closest('.rc-touch-layout') ? 20 : 11;
      zoomMark.style.left = `${zoomRange.offsetLeft + thumb / 2 + frac * (zoomRange.offsetWidth - thumb)}px`;
      zoomMark.title = `${sight.name}: ${sight.magnification.toFixed(2)}×`;
    }
  }
  pressed('rcPlatformPc', state.recoil.platform === 'pc');
  pressed('rcPlatformConsole', state.recoil.platform === 'console');
  syncCompensationControls();

  const spreadPreset = document.getElementById('rcSpreadPreset');
  const shotsInput = document.getElementById('rcSpreadShotsInput');
  const bubblePresetGroup = document.querySelector('.rc-bubble-preset-group');
  if (bubblePresetGroup) bubblePresetGroup.hidden = !layers.spread;
  if (spreadPreset) {
    spreadPreset.value = state.recoil.spreadPreset;
    // Preserve the selected preset while the Bubbles overlay is toggled off.
    spreadPreset.classList.toggle('idle', !layers.spread);
    // Show the chosen shots on the option itself, so the list stays readable
    // once the editor has closed.
    // Each preset names the shots it marks, for the current spray length.
    const n = selectedRecoilShotCount();
    const shots = preset => spreadPresetShots(preset, n).join(', ');
    const optionTips = {
      growth: `Shots ${shots('growth')}: spaced wider as the spray goes on, to show the spread growing`,
      early: `Shots ${shots('early')}: the opening shots`,
      all: n > 1 ? `Every shot, 1 to ${n}` : 'Every shot',
      custom: 'The shot numbers you enter',
    };
    for (const opt of spreadPreset.options) opt.title = optionTips[opt.value] ?? '';
    const customOpt = spreadPreset.querySelector('option[value="custom"]');
    if (customOpt) {
      const list = (shotsInput?.value ?? '').trim();
      customOpt.textContent = state.recoil.spreadPreset === 'custom' && list ? `Custom: ${list}` : 'Custom…';
    }
  }
  // The freeform list is a popover, open only while being edited, so revealing
  // it never moves the buttons beside it.
  if (shotsInput) {
    shotsInput.hidden = !(state.recoil.spreadPreset === 'custom' && state.recoil.spreadEditing);
    shotsInput.classList.toggle('idle', !layers.spread);
  }
  document.getElementById('rcOverlayGroup')?.toggleAttribute('hidden', isRange);
  document.getElementById('rcRangeActions')?.toggleAttribute('hidden', !isRange);
  renderRangeFireModes(isRange);
  // The range plot is capped to the viewport so the HUD, the soldier and the
  // controls above and below it stay on screen together while the cursor is gone.
  document.querySelector('.rc-layout')?.classList.toggle('rc-range-view', isRange);
  const sensGroup = document.getElementById('rcSensGroup');
  if (sensGroup) sensGroup.hidden = !isRange;
  const sensReadout = document.getElementById('rcSensReadout');
  if (sensReadout) sensReadout.hidden = !isRange;
  if (isRange) { loadSensSettings(); syncSensReadout(); }
  firingRange?.setActive(isRange);
  const axis = isRange
    ? firingRange.render()
    : drawRecoilFixed(document.getElementById('rcMain'), builds, layers, refSeed);
  const noteEl = document.querySelector('.rc-note');
  if (noteEl && axis) {
    // One caveat, then only what the plot cannot say for itself. What each
    // overlay draws is on its button's tooltip, and the axes give the view.
    const caveat = 'Estimated pattern: recoil recovery and shot distribution are not fully verified against the game.';
    const hasPellets = (isRange ? [w1] : builds).some(w => (w?.pellets ?? 1) > 1);
    const pelletNote = hasPellets && !isRange ? " Each shell's pellets scatter inside the weapon's dispersion cone, as measured on the in-game wall; the scatter cloud shows pellets too, and the bubbles and cone cover the spread plus that cone." : '';
    const rangePelletNote = hasPellets && isRange ? " Each shell's pellets scatter inside the dashed ring, the spread plus the weapon's dispersion cone, as measured on the in-game wall." : '';
    if (isRange) {
      noteEl.textContent = `${caveat} The ring is the spread the next shot is sampled from.${rangePelletNote} Faded dots miss. Hipfire cm/360 matches the in-game settings panel.`;
    } else if (axis.isTargetView) {
      const hitNote = layers.spray ? ' Solid dots hit the target; faded dots miss.' : '';
      noteEl.textContent = `${caveat}${hitNote}${pelletNote}`;
    } else {
      noteEl.textContent = `${caveat}${pelletNote}`;
    }
  }

  if (plotOnly) return;
  // Every distance change comes through a full render, so the markers follow it here.
  syncDistanceMarker();
  // The range fires only the first weapon, so its stats name and chart only that one.
  if (isRange) builds = [w1];

  // The pop-out has room for both tables, so it stacks recoil/spread over the
  // impact breakdown instead of swapping one for the other.
  const stacksStats = document.body.classList.contains('is-popout');
  const isTargetView = !!axis?.isTargetView;
  // Impact stats need a projected target, so the angle view always falls back
  // to the recoil block no matter which tab was last picked.
  const activeStatsTab = isTargetView && state.recoil.targetStatsTab === 'impact' ? 'impact' : 'recoil';
  const tabsHtml = stacksStats ? '' : statsTabsHtml(activeStatsTab, isTargetView);
  const targetHtml = isRange
    ? rangeStatsHtml(axis)
    : isTargetView ? targetImpactStatsHtml(axis.targetHits, { distance: state.recoil.distance, showHeading: stacksStats,
      labelFor: loadoutHeadingHtml }) : '';
  // The strip and the stats it labels share one bordered box, the same way the
  // plot's tabs and canvas do, so the selected tab sits on its own content.
  const statsEl = document.getElementById('rcStats');
  const boxed = body => tabsHtml ? `<div class="rc-stats-box">${tabsHtml}<div class="rc-stats-body">${body}</div></div>` : body;
  statsEl.classList.toggle('is-boxed', !!tabsHtml);
  if (targetHtml && !stacksStats && activeStatsTab === 'impact') {
    statsEl.innerHTML = boxed(targetHtml);
    return;
  }

  // Recoil / Spread stats panel
  // The Firing Range applies no compensation: the player's mouse is the control.
  const compPct = isRange ? 0 : selectedCompensationLevel() / 100;
  // Each stat lists one entry per shown weapon: its slot (so its colour), the
  // value text and the bar; the tooltips stack every weapon's breakdown.
  const shown = builds.map((w, slot) => ({ w, slot, sel: state.slots[slot] })).filter(({ w }) => w);
  const joinTips = tips => {
    const list = tips.filter(Boolean);
    return list.length ? `<div class="rc-tt">${list.join('<div style="border-top:1px solid var(--border);margin:8px 0 6px"></div>')}</div>` : '';
  };
  const stats = [
    (() => {
      const ttHtml = (selW, w, atts, colCls) => {
        if (!selW || !w) return '';
        const dir = -selectedRecoilDirectionFor(w);
        const dirStr = (dir >= 0 ? '+' : '') + dir.toFixed(1) + '°';
        const dirLines = [];
        if (compPct > 0) {
          const compDir = signedOppositeDegrees(-selectedRecoilDirectionFor(w));
          dirLines.push(`<div class="rc-tt-row"><span>Compensation Direction (${Math.round(compPct * 100)}%)</span><span>${(compDir >= 0 ? '+' : '') + compDir.toFixed(1)}°</span></div>`);
        }
        const varLines = [];
        {
          const muz = ATT_BY_ID.MUZZLES[atts.muzzle] ?? MUZZLES[0];
          const grp = Loadout.resolveMountAttachments(atts, selW, _atts).grip;
          const ergo = ATT_BY_ID.ERGOS[atts.ergo ?? 'none'] ?? ERGOS[0];
          // Tier ladder: dirVar × dirVarMult ^ (dirVarExp + attachment tier mods)
          const adsG = selW.recoil?.[aim];
          const varRaw  = adsG?.dirVar ?? selW.recoilVar ?? 0;
          const varMult = adsG?.dirVarMult ?? 1;
          let varTiers  = adsG?.dirVarExp ?? 0;
          const baseVar = +(varRaw * Math.pow(varMult, varTiers)).toFixed(2);
          varLines.push(`<div class="rc-tt-row"><span>Base Weapon Variation</span><span>${baseVar.toFixed(2)}°</span></div>`);
          let prev = baseVar;
          const varStep = (lbl, tierMod) => {
            if (!tierMod) return;
            varTiers += tierMod;
            const after = +(varRaw * Math.pow(varMult, varTiers)).toFixed(2), d = +(after - prev).toFixed(2);
            if (Math.abs(d) >= 0.005) varLines.push(`<div class="rc-tt-row"><span>${lbl}</span><span class="${d > 0 ? 'rc-tt-pos' : 'rc-tt-neg'}">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}°</span></div>`);
            prev = after;
          };
          varStep(muz.name, muz[aim + 'RecoilVariationTierMod'] ?? 0);
          varStep(grp.name, grp[aim + 'RecoilVariationTierMod'] ?? 0);
          varStep(ergo.name, ergo[aim + 'RecoilVariationTierMod'] ?? 0);
        }
        const wn = selW.name ? `<div class="rc-tt-wname ${colCls}">${weaponDisplayLabel(selW)}</div>` : '';
        const effVar = selectedRecoilVariationFor(w);
        return wn
          + `<div class="rc-tt-row rc-tt-eff"><span>Recoil Direction</span><span>${dirStr}</span></div>` + dirLines.join('')
          + `<div class="rc-tt-row rc-tt-eff" style="margin-top:6px"><span>Recoil Variation (±)</span><span>${effVar.toFixed(2)}°</span></div>` + varLines.join('');
      };
      return {
        lbl: 'Recoil Direction ± Variation',
        centeredRange: true,
        entries: shown.map(({ w, slot }) => {
          const dir = -selectedRecoilDirectionFor(w), variation = selectedRecoilVariationFor(w);
          return { slot, val: (dir >= 0 ? '+' : '') + dir + '° ± ' + variation.toFixed(1) + '°',
            barStart: (dir - variation) / 180, bar: (dir + variation) / 180, tick: dir / 180 };
        }),
        tooltip: joinTips(shown.map(({ w, slot, sel }) => ttHtml(sel.weapon, w, sel.atts, `c${slot + 1}`))),
      };
    })(),
    (() => {
      const eff = w => w ? +(selectedRecoilAmountFor(w) * (1 - compPct)).toFixed(3) : null;
      const ld = w => { if (!w) return null; const wa = selectedRecoilAmountFor(w); return { eff: wa * (1 - compPct), wa }; };
      const ttHtml = (selW, w, atts, colCls) => {
        if (!selW || !w || !atts) return '';
        const mk = o => ({ ...defaultAttsForWeapon(selW), ...o });
        const ra = w => selectedRecoilAmountBeforePlatformFor(w);
        const muz = ATT_BY_ID.MUZZLES[atts.muzzle] ?? MUZZLES[0];
        const grp = Loadout.resolveMountAttachments(atts, selW, _atts).grip;
        const gripSelection = Loadout.attachmentSlots(selW, _atts).rail?.accepts.includes('grip')
          ? { rail: grp.id === 'none' ? null : { type: 'grip', id: grp.id } } : { grip: grp.id };
        const ammoObj = ATT_BY_ID.AMMO[atts.ammo ?? 'standard'] ?? AMMO[0];
        const ergoObj = ATT_BY_ID.ERGOS[atts.ergo ?? 'none'] ?? ERGOS[0];
        const baseRecoil = ra(applyAttachments(selW, mk({})));
        let prev = baseRecoil, lines = [];
        const step = (lbl, build) => {
          const r = ra(build);
          const d = +(r - prev).toFixed(2);
          if (Math.abs(d) >= 0.005) { lines.push(`<div class="rc-tt-row"><span>${lbl}</span><span class="${d > 0 ? 'rc-tt-pos' : 'rc-tt-neg'}">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}°</span></div>`); prev = r; }
        };
        // Each part joins the ones above it, so the lines add up to the full build.
        const fitted = {};
        const add = (lbl, part) => { Object.assign(fitted, part); step(lbl, applyAttachments(selW, mk(fitted))); };
        if (muz.id !== 'none') add(muz.name, { muzzle: muz.id });
        const barrel = ATT_BY_ID.BARRELS[atts.barrel];
        if (barrel) add(barrel.name, { barrel: barrel.id });
        if (grp.id !== 'none') add(grp.name, gripSelection);
        const defaultAmmo = WEAPON_AMMO[selW.id]?.def ?? 'standard';
        if ((atts.ammo ?? 'standard') !== defaultAmmo || (ammoObj.adsRecoilTierMod ?? 0) !== 0) add(ammoObj.name, { ammo: ammoObj.id });
        // An ergonomic can change recoil in one fire mode only, so the chosen mode goes with it.
        if (ergoObj.id !== 'none' || (ergoObj.adsRecoilTierMod ?? 0) !== 0) add(ergoObj.name, { ergo: ergoObj.id, fireMode: atts.fireMode });
        // Mounted, a bipod or grip pod deploys and the training path can add its own reduction.
        if (w._deployed) {
          if (hasDeployable(w)) step(`${grp.name} deployed`, applyDeployedState(applyAttachments(selW, atts)));
          step('Training path (mounted)', w);
        }
        if (state.recoil.platform === 'console') {
          const after = +(prev * CONSOLE_RECOIL_MULT).toFixed(2), d = +(after - prev).toFixed(2);
          lines.push(`<div class="rc-tt-row"><span>Console Recoil Reduction</span><span class="rc-tt-neg">−${Math.abs(d).toFixed(2)}°</span></div>`);
          prev = after;
        }
        const comp = +(prev * compPct).toFixed(2);
        if (comp >= 0.005) lines.push(`<div class="rc-tt-row"><span>Recoil Compensation (${Math.round(compPct * 100)}%)</span><span class="rc-tt-neg">−${comp.toFixed(2)}°</span></div>`);
        const wn = selW.name ? `<div class="rc-tt-wname ${colCls}">${weaponDisplayLabel(selW)}</div>` : '';
        const effLbl = aim === 'hip' ? 'Effective Hipfire Recoil' : 'Effective ADS Recoil';
        return wn + `<div class="rc-tt-row rc-tt-eff"><span>${effLbl}</span><span>${eff(w).toFixed(2)}°</span></div><div class="rc-tt-row"><span>Base Weapon Recoil</span><span>${baseRecoil.toFixed(2)}°</span></div>` + lines.join('');
      };
      return {
        lbl: 'Recoil / Shot', layered: true,
        entries: shown.map(({ w, slot }) => {
          const value = eff(w);
          return { slot, val: value.toFixed(2) + '°', bar: value / RECOIL_BAR_SCALE, ghost: ld(w) };
        }),
        tooltip: joinTips(shown.map(({ w, slot, sel }) => ttHtml(sel.weapon, w, sel.atts, `c${slot + 1}`))),
      };
    })(),
    (() => {
      const aimLbl = aim === 'hip' ? 'Hipfire' : 'ADS';
      const baseOf = sel => aim === 'ads' ? (sel.weapon?.recoilIncAds ?? 0) : (sel.weapon?.spreadDyn?.hip?.inc ?? 0);
      const ld = (eff, base) => eff != null && base != null ? { eff, wa: base, scale: 1 } : null;
      const ttHtml = (selW, w, atts, base, eff, colCls) => {
        if (!selW || !w) return '';
        const bar = ATT_BY_ID.BARRELS[atts.barrel] ?? BARRELS[0];
        const lines = [];
        // Semi-auto alone zeroes the increase where its rule is bound; nothing else contributes.
        const effectNames = w._manualSingleNoBloom ? ['Semi-Auto'] : [
          aim === 'ads' && bar.adsSpreadIncMult !== 1 && bar.adsSpreadIncMult != null ? bar.name : null,
          aim === 'ads' && ATT_BY_ID.AMMO[atts.ammo]?.adsSpreadDynOverride ? ATT_BY_ID.AMMO[atts.ammo].name : null,
          ATT_BY_ID.ERGOS[atts.ergo]?.[aim + 'SpreadDynOverride'] ? ATT_BY_ID.ERGOS[atts.ergo].name : null,
          // Lights and lasers that scale hip spread per shot (Flashlight, Taclight - Hip, combos).
          ...(aim === 'hip' ? Object.values(Loadout.resolveMountAttachments(atts, selW, _atts))
            .filter(a => a.hipSpreadIncMult != null && a.hipSpreadIncMult !== 1).map(a => a.name) : []),
          // Match Trigger: its no-increase effect applies only in semi-automatic fire.
          w.fireMode === 'semi' && ({ ...ATT_BY_ID.ERGOS[atts.ergo], ...ATT_BY_ID.ERGOS[atts.ergo]?.weaponOverrides?.[selW.id] })
            .semiAuto?.spreadIncMult != null ? ATT_BY_ID.ERGOS[atts.ergo].name : null,
        ].filter(Boolean);
        if (eff !== base) {
          const d = +(eff - base).toFixed(3);
          if (Math.abs(d) >= 0.005) lines.push(`<div class="rc-tt-row"><span>${effectNames.join(' + ')}</span><span class="${d > 0 ? 'rc-tt-pos' : 'rc-tt-neg'}">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}°</span></div>`);
        }
        const wn = selW.name ? `<div class="rc-tt-wname ${colCls}">${weaponDisplayLabel(selW)}</div>` : '';
        return wn + `<div class="rc-tt-row rc-tt-eff"><span>Effective ${aimLbl} SIPS</span><span>${eff.toFixed(2)}°</span></div><div class="rc-tt-row"><span>Base ${aimLbl} SIPS</span><span>${base.toFixed(2)}°</span></div>` + lines.join('');
      };
      return {
        lbl: 'Spread Inc / Shot', layered: true,
        entries: shown.map(({ w, slot, sel }) => {
          const value = selectedSpreadIncFor(w);
          return { slot, val: value.toFixed(2) + '°', bar: value, ghost: ld(value, baseOf(sel)) };
        }),
        tooltip: joinTips(shown.map(({ w, slot, sel }) =>
          ttHtml(sel.weapon, w, sel.atts, baseOf(sel), selectedSpreadIncFor(w), `c${slot + 1}`))),
      };
    })(),
    (() => {
      const barScale = SPREAD_BAR_SCALE;
      const fmtR = (mn, mx) => mn != null && mx != null ? `${mn.toFixed(2)}° → ${mx.toFixed(2)}°` : null;
      const SAMPLE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
      const sims = shown.map(({ w }) => simulateSpread(w, 15));
      let tt = '';
      if (shown.length) {
        const aimLbl = aim === 'hip' ? 'Hipfire' : 'ADS';
        const stanceLbl = stance === 'move' ? 'Moving' : stance === 'mount' ? 'Mounted' : 'Standing';
        const spreadHdr = `Effective Spread (${aimLbl} | ${stanceLbl})`;
        const ths = shown.map(({ slot, sel }) => `<th style="color:var(${SLOT_CSS_VARS[slot]})">${weaponDisplayLabel(sel.weapon)}</th>`).join('');
        const rows = SAMPLE.map(n => {
          const i = n - 1;
          return `<tr><td>${n}</td>${sims.map(sim => i < sim.length ? `<td>${sim[i].toFixed(2)}°</td>` : '').join('')}</tr>`;
        }).join('');
        tt = `<div class="rc-tt" style="min-width:0"><div style="font-size:0.6rem;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--text);margin-bottom:5px">${spreadHdr}</div><table class="rc-tt-tbl"><thead><tr><th>Shot</th>${ths}</tr></thead><tbody>${rows}</tbody></table></div>`;
      }
      return {
        lbl: 'Spread Min → Eff. Max',
        entries: shown.map(({ w, slot }) => {
          const max = effectiveSpreadMax(w), min = spreadBounds(w)?.[0] ?? null;
          return { slot, val: fmtR(min, max), barStart: min != null ? min / barScale : null, bar: max != null ? max / barScale : 0 };
        }),
        tooltip: tt,
      };
    })(),
  ];

  // With the strip present it already names the block, and the aim/stance it
  // describes is set by the controls right above it.
  // Mounted deploys the bipod or grip pod; without one the mount changes nothing.
  // Steady Aim (Support, Fire Support path) lowers mounted recoil with or without one.
  const steadyAim = builds.filter(Boolean).some(b => b._mountedRecoilTierMod);
  const mountNote = stance !== 'mount' ? ''
    : builds.filter(Boolean).some(hasDeployable) ? ` (bipod or grip pod deployed${steadyAim ? ', Steady Aim' : ''})`
      : steadyAim ? ' (Steady Aim)' : ' (no bipod or grip pod: standing values)';
  const rcContext = `<div class="rc-stats-context">${aim === 'hip' ? 'Hipfire' : 'ADS'} · ${stance === 'move' ? 'Moving' : stance === 'mount' ? `Mounted${mountNote}` : 'Standing'}</div>`;
  // The loadouts the bars compare head the card, the way each impact table
  // names its own.
  let rowsHtml = '<div class="rc-stats-loadouts">' + shown
    .map(({ w, slot }) => `<div class="target-impact-weapon c${slot + 1}">${loadoutHeadingHtml(w)}</div>`).join('') + '</div>';
  stats.forEach(s => {
    if (!s.entries.length) return;
    rowsHtml += `<div class="rc-row"><div class="rc-lbl"><span>${s.lbl}</span><span class="rc-vals">${s.entries.filter(e => e.val).map(e => `<span class="c${e.slot + 1}">${e.val}</span>`).join('<span class="rc-val-sep"> / </span>')}</span></div>`;
    const renderBar = (start, end, col, tick = null, ghost = null) => {
      if (s.centeredRange) {
        const a = Math.max(-1, Math.min(1, start ?? 0)), b = Math.max(-1, Math.min(1, end ?? 0));
        const left = (Math.min(a, b) + 1) * 50, width = Math.abs(b - a) * 50;
        const bandFill = `<div style="position:absolute;top:0;bottom:0;left:${left.toFixed(1)}%;width:${width.toFixed(1)}%;background:${col};border-radius:3px"></div>`;
        const tickHtml = tick != null ? `<div style="position:absolute;top:0;bottom:0;left:${((tick + 1) * 50).toFixed(1)}%;width:2px;background:rgba(255,255,255,0.65);transform:translateX(-50%);z-index:1"></div>` : '';
        return `<div class="rc-bar centered">${bandFill}${tickHtml}</div>`;
      }
      if (s.centered) {
        const value = Math.max(-1, Math.min(1, end ?? 0));
        const left = value < 0 ? (50 + value * 50) : 50, width = Math.abs(value) * 50;
        return `<div class="rc-bar centered"><div class="rc-fill" style="margin-left:${left.toFixed(1)}%;width:${width.toFixed(1)}%;background:${col}"></div></div>`;
      }
      if (start != null) {
        const sl = (start * 100).toFixed(1), sw = (Math.max(end - start, 0) * 100).toFixed(1);
        return `<div class="rc-bar"><div class="rc-fill" style="margin-left:${sl}%;width:${sw}%;background:${col}"></div></div>`;
      }
      if (s.layered && ghost) {
        const { eff, wa } = ghost, sc = ghost.scale ?? RECOIL_BAR_SCALE;
        const gW = Math.min(wa / sc * 100, 100).toFixed(1), sW = Math.min(eff / sc * 100, 100).toFixed(1);
        return `<div class="rc-bar" style="position:relative"><div style="position:absolute;top:0;left:0;height:100%;width:${gW}%;background:${col};opacity:0.28;border-radius:3px"></div><div style="position:absolute;top:0;left:0;height:100%;width:${sW}%;background:${col};border-radius:3px"></div></div>`;
      }
      return `<div class="rc-bar"><div class="rc-fill" style="width:${Math.min(end * 100, 100).toFixed(1)}%;background:${col}"></div></div>`;
    };
    s.entries.forEach(e => {
      if (e.val != null) rowsHtml += renderBar(e.barStart, e.bar, SLOT_COLORS[e.slot], e.tick ?? null, e.ghost ?? null);
    });
    if (s.tooltip) rowsHtml += s.tooltip;
    rowsHtml += '</div>';
  });
  // Inside the box the rows get a card of their own, matching the sub-panel
  // each weapon's impact breakdown sits in.
  const html = tabsHtml
    ? `<section class="rc-stats-card">${rowsHtml}</section>`
    : `<div class="rc-stats-head" style="margin-bottom:9px"><div class="ptitle">Recoil / Spread Stats</div>${rcContext}</div>${rowsHtml}`;
  statsEl.innerHTML = stacksStats && targetHtml
    ? `${html}<div class="rc-stats-split"></div>${targetHtml}`
    : boxed(html);
}

// ── LOADOUT OVERLAY ───────────────────────────────────────────────────────────

let loadoutOverlayOpener = null;

/**
 * On the narrow layout the loadout is a dialog over the stats, so choosing a
 * weapon closes it and the result shows at once; the desktop pop-up (Expand)
 * stays open, since it is beside the stats.
 */
function closeLoadoutDialogAfterChoice() {
  if (!document.body.classList.contains('loadout-open')) return;
  if (document.body.classList.contains('loadout-expanded')) return;
  if (matchMedia('(min-width: 981px)').matches) return;
  setLoadoutOverlay(false);
}

function setLoadoutOverlay(open) {
  const shouldOpen = !!open;
  const panel = document.getElementById('loadoutPanel');
  const main = document.getElementById('main');
  const header = document.querySelector('header');
  if (shouldOpen) loadoutOverlayOpener = document.activeElement;
  document.body.classList.toggle('loadout-open', shouldOpen);
  if (!shouldOpen) document.body.classList.remove('loadout-expanded');
  document.getElementById('loadoutOpenBtn')?.setAttribute('aria-expanded', String(shouldOpen));
  if (panel) {
    if (shouldOpen) {
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
    } else {
      panel.removeAttribute('role');
      panel.removeAttribute('aria-modal');
    }
  }
  if (main) main.inert = shouldOpen;
  if (header) header.inert = shouldOpen;
  if (shouldOpen) {
    requestAnimationFrame(() => document.getElementById('loadoutCloseBtn')?.focus());
  } else if (loadoutOverlayOpener instanceof HTMLElement) {
    loadoutOverlayOpener.focus();
    loadoutOverlayOpener = null;
  }
}

// ── MOBILE TOOLTIPS ─────────────────────────────────────────────────────────────
// On touch devices (no hover), tapping an info card / chip shows its `title` text in
// a floating bubble, and tapping a recoil-stat row pins its rich breakdown popup.
// Desktop hover behavior is untouched (gated on `hover: none`).

// Attachment chip popovers open rightward; flip one leftward when it would pass
// the edge of the main column, which clips its overflow and, on a wide monitor,
// ends before the window does. The grid's column count varies with width, so
// this is measured.
function flipChipTooltip(chip) {
  const tt = chip?.querySelector('.att-tt');
  if (!tt) return;
  chip.classList.remove('tt-flip');
  const edge = chip.closest('.main')?.getBoundingClientRect().right ?? document.documentElement.clientWidth;
  if (tt.getBoundingClientRect().right > edge - 8) chip.classList.add('tt-flip');
}
['mouseover', 'focusin'].forEach(type => document.addEventListener(type, e => {
  const chip = e.target.closest?.('.att-chip');
  if (chip && !chip.contains(e.relatedTarget)) flipChipTooltip(chip);
}));

// ── HOVER TOOLTIPS ──────────────────────────────────────────────────────────────
// On hover devices every `title` shows in the site's own bubble instead of the
// browser's. The text moves to `data-tip` while the pointer is on the element,
// which is what keeps the browser's tooltip from appearing, and goes back to
// `title` on leave, so screen readers and the touch tap bubble still find it.
function initHoverTooltips() {
  if (matchMedia('(hover: none)').matches) return;
  const tip = document.createElement('div');
  tip.className = 'm-tip h-tip';
  document.body.appendChild(tip);
  let current = null;
  // The hovered element and every ancestor that also carries a title: the
  // browser would show the nearest one left in place (an attachment row
  // repeats its select's text), so all of them are held while the bubble is up.
  let held = [];
  let timer = null;

  const place = el => {
    const r = el.getBoundingClientRect();
    const frame = el.closest('.rc-capture')?.getBoundingClientRect();
    tip.classList.toggle('m-tip-compact', !!frame);
    // Measured while shown at the origin: a hidden box has no size, and a
    // fixed box placed near the right edge shrinks to the room left there.
    tip.style.left = '0px'; tip.style.top = '0px';
    tip.classList.add('show');
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    let left, top;
    if (el.dataset.tipSide === 'right') {
      // Beside a list item: past the list's own edge (and its scrollbar), top
      // aligned with the item, so the bubble covers none of the list.
      const menu = el.closest('.att-menu');
      const box = (menu ?? el).getBoundingClientRect();
      left = box.right + 2;
      if (left + tw > vw - 8) left = Math.max(8, box.left - tw - 2);
      // A list of drawings keeps its bubble level with the top of the list, so
      // the drawings can be compared in place while moving down the items.
      top = Math.max(8, Math.min(menu?.dataset.tipAnchor === 'top' ? box.top : r.top, vh - th - 8));
    } else {
      // Under the element from its left edge, as the attachment-effect popovers sit.
      left = Math.max(8, Math.min(r.left, vw - tw - 8));
      top = r.bottom + 6;
      if (top + th > vh - 8) top = Math.max(8, r.top - th - 6);
    }
    // A control in the Firing Range keeps its bubble inside the capture frame.
    if (frame) {
      left = Math.max(frame.left + 6, Math.min(left, frame.right - tw - 6));
      if (top + th > frame.bottom - 6) top = Math.max(frame.top + 6, r.top - th - 6);
    }
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  };
  const hide = () => {
    clearTimeout(timer);
    timer = null;
    tip.classList.remove('show');
    for (const { el, text } of held) {
      if (!el.hasAttribute('title')) el.setAttribute('title', text);
      delete el.dataset.tip;
    }
    held = [];
    current = null;
  };
  const take = (el, delay) => {
    const text = el.getAttribute('title');
    if (!text) return;
    hide();
    for (let node = el; node && node !== document.body; node = node.parentElement) {
      const own = node.getAttribute('title');
      if (!own) continue;
      node.dataset.tip = own;
      node.removeAttribute('title');
      held.push({ el: node, text: own });
    }
    current = el;
    timer = setTimeout(() => {
      if (current !== el || !el.isConnected) return;
      if (el.dataset.tipHtml) tip.innerHTML = el.dataset.tipHtml;
      else tip.textContent = el.dataset.tip;
      place(el);
    }, delay);
  };

  document.addEventListener('mouseover', e => {
    // Inside a held element the title is already gone; stay on it.
    if (current && current.contains(e.target)) return;
    const el = e.target.closest?.('[title]');
    if (!el) return;
    take(el, 350);
  });
  document.addEventListener('mouseout', e => {
    if (current && !current.contains(e.relatedTarget)) hide();
  });
  document.addEventListener('focusin', e => {
    if (current && current.contains(e.target)) return;
    const el = e.target.closest?.('[title]');
    // Not for the item the attachment list focuses as it opens: the pointer
    // has not reached the list yet.
    if (el && !el.closest('.att-menu')?.dataset.opening) take(el, 0);
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('mousedown', hide, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  document.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
}

function initMobileTooltips() {
  const tip = document.createElement('div');
  tip.className = 'm-tip';
  document.body.appendChild(tip);
  let openRow = null;

  const hideBubble = () => tip.classList.remove('show');
  const closeRow = () => { if (openRow) { openRow.classList.remove('tt-open'); openRow = null; } };

  const positionBubble = el => {
    const r = el.getBoundingClientRect();
    tip.style.left = '0px'; tip.style.top = '0px';
    tip.classList.add('show');
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let left = r.left;
    left = Math.max(8, Math.min(left, document.documentElement.clientWidth - tw - 8));
    let top = r.bottom + 6;
    if (top + th > window.innerHeight - 8) top = Math.max(8, r.top - th - 6);
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  };

  document.addEventListener('click', e => {
    if (!matchMedia('(hover: none)').matches) return;

    const row = e.target.closest('.rc-row, .att-chip');
    if (row && row.querySelector('.rc-tt')) {
      hideBubble();
      if (openRow === row) { closeRow(); }
      else { closeRow(); row.classList.add('tt-open'); openRow = row; flipChipTooltip(row); }
      return;
    }

    const info = e.target.closest('.scard[title], .wbadge[title], .wbadge-burst[title]');
    if (info) {
      closeRow();
      const text = info.getAttribute('title');
      if (text) {
        if (info.dataset.tipHtml) tip.innerHTML = info.dataset.tipHtml;
        else tip.textContent = text;
        positionBubble(info); tip.classList.add('show');
      }
      else hideBubble();
      return;
    }

    closeRow();
    hideBubble();
  });

  // Press and hold any control that carries a title to read it without pressing
  // the control; a plain tap still works it. Inputs, selects and links keep their
  // own press behaviour. The click that ends a long press is swallowed, and the
  // bubble stays until the next tap anywhere.
  const LONG_PRESS_MS = 400, LONG_PRESS_SLOP = 10;
  let pressTimer = null, pressX = 0, pressY = 0, swallowClick = false;
  const cancelPress = () => { clearTimeout(pressTimer); pressTimer = null; };
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || !matchMedia('(hover: none)').matches) return;
    const el = e.target.closest?.('[title]');
    if (!el || el.matches('input, select, textarea, a') || !el.getAttribute('title')) return;
    pressX = e.clientX; pressY = e.clientY;
    cancelPress();
    pressTimer = setTimeout(() => {
      pressTimer = null;
      closeRow();
      if (el.dataset.tipHtml) tip.innerHTML = el.dataset.tipHtml;
      else tip.textContent = el.getAttribute('title');
      positionBubble(el); tip.classList.add('show');
      swallowClick = true;
    }, LONG_PRESS_MS);
  }, { passive: true });
  document.addEventListener('pointermove', e => {
    if (pressTimer && Math.hypot(e.clientX - pressX, e.clientY - pressY) > LONG_PRESS_SLOP) cancelPress();
  }, { passive: true });
  ['pointerup', 'pointercancel'].forEach(type => document.addEventListener(type, cancelPress, { passive: true }));
  // Android raises the context menu at about the same hold time.
  document.addEventListener('contextmenu', e => { if (pressTimer || swallowClick) e.preventDefault(); });
  document.addEventListener('click', e => {
    if (!swallowClick) return;
    swallowClick = false;
    e.preventDefault(); e.stopPropagation();
  }, true);

  window.addEventListener('resize', () => { closeRow(); hideBubble(); });
}

// ── EVENT BINDING ─────────────────────────────────────────────────────────────

// ── SHARE MENU ────────────────────────────────────────────────────────────────

/** Flashes the outcome on the Share button, which owns the menu. */
function flashShare(text, ok) {
  const btn = document.getElementById('shareBtn');
  if (!btn) return;
  btn._origText ??= btn.textContent;
  btn.textContent = text;
  btn.classList.toggle('copied', ok);
  clearTimeout(btn._resetTimer);
  btn._resetTimer = setTimeout(() => {
    btn.textContent = btn._origText;
    btn.classList.remove('copied');
  }, 1600);
}

// Gives a build link its own preview text, then opens the build here (cloudflare/build-links).
const BUILD_LINK_BASE = 'https://bf6-builds.kdm-analytics.workers.dev/';
// Those links open the live site, so an archived copy (/v1.4.3.1/) shares its own address.
const IS_ARCHIVE = /\/v\d+(\.\d+){3}\//.test(location.pathname);

async function copyShareLink() {
  syncUrl();
  // A link copied from the popout opens the full page.
  const link = new URL(location.href);
  link.searchParams.delete('popout');
  const previewed = !IS_ARCHIVE && shownSlots().some(s => s.weapon);
  const url = previewed ? `${BUILD_LINK_BASE}?${link.hash.slice(1)}` : link.href;
  // Have the preview picture drawn while the link is on its way to a chat. The
  // link works without it, so a failure is not reported.
  if (previewed) {
    fetch(`${BUILD_LINK_BASE}picture?${link.hash.slice(1)}`, { method: 'POST', mode: 'no-cors', keepalive: true }).catch(() => {});
  }
  let ok = false;
  try { await navigator.clipboard.writeText(url); ok = true; } catch { /* fall through */ }
  if (!ok) {
    const t = document.createElement('input');
    t.value = url; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    try { ok = document.execCommand('copy'); } catch { /* ignore */ }
    t.remove();
  }
  flashShare(ok ? 'Link copied!' : 'Copy failed', ok);
}

/**
 * Whether the browser can put a PNG on the clipboard. Firefox has historically
 * shipped navigator.clipboard.write without image support, so the copy path
 * still falls back to a download if the write throws despite this check.
 */
const CAN_COPY_IMAGE = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;

/** Downloads a rendered capture under the current loadout's name. */
function downloadCapture(blob) {
  const names = shownSlots().map(s => s.weapon?.name);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = captureFilename(names);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/**
 * Renders the view and either copies or saves it.
 * @param {'copy'|'save'} mode Copy falls back to saving if the write fails.
 */
async function shareImage(item, mode) {
  const label = item.textContent;
  item.disabled = true;
  item.textContent = 'Rendering…';
  try {
    const blob = await captureView({ sidebar: !!document.getElementById('shareSidebarChk')?.checked });
    let copied = false;
    if (mode === 'copy' && CAN_COPY_IMAGE) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        copied = true;
      } catch { /* fall through to download */ }
    }
    if (!copied) downloadCapture(blob);
    flashShare(copied ? 'Image copied!' : 'Image saved!', true);
  } catch {
    flashShare('Capture failed', false);
  } finally {
    item.disabled = false;
    item.textContent = label;
  }
}

function bindShareMenu() {
  const btn = document.getElementById('shareBtn');
  const menu = document.getElementById('shareMenu');
  if (!btn || !menu) return;

  const close = () => {
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
  };
  const open = () => {
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
  };

  btn.addEventListener('click', e => {
    e.stopPropagation();
    if (menu.hidden) open(); else close();
  });
  document.addEventListener('click', e => {
    if (!menu.hidden && !menu.contains(e.target)) close();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !menu.hidden) { close(); btn.focus(); }
  });

  document.getElementById('shareLinkBtn')?.addEventListener('click', () => {
    close();
    copyShareLink();
  });
  const imgBtn = document.getElementById('shareImgBtn');
  // aria-disabled rather than disabled: the item stays focusable so its title
  // can explain why it is greyed out, so the handler has to guard the click.
  if (imgBtn && !CAN_COPY_IMAGE) {
    imgBtn.setAttribute('aria-disabled', 'true');
    imgBtn.title = 'This browser cannot copy images to the clipboard — use Save Image';
  }
  imgBtn?.addEventListener('click', e => {
    if (!CAN_COPY_IMAGE) return;
    close();
    shareImage(e.currentTarget, 'copy');
  });
  document.getElementById('shareSaveImgBtn')?.addEventListener('click', e => {
    close();
    shareImage(e.currentTarget, 'save');
  });
}

function bindEvents() {
  // The page writes its own hash with replaceState, which fires no event. A hashchange is
  // a link pasted into this tab, Back, or the popout opened again: load what it describes.
  window.addEventListener('hashchange', () => location.reload());

  // Focus rings on the recoil menus show only while moving by keyboard (see .rc-select).
  document.addEventListener('keydown', e => { if (e.key === 'Tab') document.documentElement.classList.add('kbd'); }, true);
  document.addEventListener('pointerdown', () => document.documentElement.classList.remove('kbd'), true);

  // Logo → home. Every loadout and view choice lives in the location hash, so
  // reloading the bare path is the one reset guaranteed to match a cold load
  // rather than a hand-rolled teardown that misses a slot or a cached build.
  const homeLink = document.getElementById('homeLink');
  if (homeLink) {
    const homeUrl = location.pathname;
    homeLink.href = homeUrl;
    homeLink.addEventListener('click', event => {
      // Leave new-tab, new-window and middle-click to the browser.
      if (event.defaultPrevented || event.button !== 0
        || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      // Already home: nothing selected and nothing in the URL to clear.
      if (!location.hash && !location.search) return;
      history.replaceState(null, '', homeUrl);
      location.reload();
    });
  }

  // Archive picker: choosing a version opens it. Reset to the placeholder when
  // the page comes back from the back/forward cache still showing that choice.
  const archiveSelect = document.getElementById('archiveSelect');
  if (archiveSelect) {
    archiveSelect.addEventListener('change', () => {
      if (archiveSelect.value) location.href = archiveSelect.value;
    });
    window.addEventListener('pageshow', () => { archiveSelect.selectedIndex = 0; });
  }

  // Add Weapon: Weapon 2, then 3, then 4; each compare weapon has its own Remove.
  document.getElementById('cmpBtn').addEventListener('click', addCompareSlot);
  const scroller = document.querySelector('.sb-scroll');
  scroller?.addEventListener('scroll', scheduleSlotStack, { passive: true });
  if (scroller && typeof ResizeObserver !== 'undefined') new ResizeObserver(scheduleSlotStack).observe(scroller);
  document.querySelectorAll('[data-fold-slot]').forEach(btn => btn.addEventListener('click', () => {
    const slot = state.slots[Number(btn.dataset.foldSlot)];
    slot.folded = !slot.folded;
    syncSlotSections();
  }));
  document.querySelectorAll('[data-remove-slot]').forEach(btn =>
    btn.addEventListener('click', () => removeCompareSlot(Number(btn.dataset.removeSlot))));
  // The empty page's example: a ready comparison, so a first visit sees what the page does.
  const exampleBtn = document.getElementById('emptyExampleBtn');
  const exampleWeapons = [W.find(w => w.id === 'm433'), W.find(w => w.id === 'ak4d')];
  if (exampleBtn && exampleWeapons.every(Boolean)) {
    exampleBtn.addEventListener('click', () => {
      exampleWeapons.forEach((weapon, i) => {
        const slot = state.slots[i];
        slot.cls = weapon.cls;
        slot.weapon = weapon;
        resetAttsForWeapon(slot.atts, weapon);
        slot.savedName = null;
      });
      setComparing(true);
      renderSidebar();
      renderStats();
    });
  } else if (exampleBtn) exampleBtn.hidden = true;
  document.getElementById('cloneLoadoutBtn').addEventListener('click', onCopyClick);
  bindChartTableHover();
  document.getElementById('swapLoadoutBtn')?.addEventListener('click', onSwapClick);
  document.getElementById('importShotBtn')?.addEventListener('click', onImportClick);
  document.addEventListener('paste', onImportPaste);
  document.addEventListener('click', e => {
    if (!document.getElementById('slotMenu')?.contains(e.target)) closeSlotMenu();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.getElementById('slotMenu').hidden) { e.preventDefault(); closeSlotMenu(); } });

  // Share menu — copy the link, or a PNG of the whole view
  bindShareMenu();

  // Pop the pattern into its own window, carrying the current loadout and view
  // across in the hash so it opens on exactly what you were looking at.
  document.getElementById('rcPopoutBtn')?.addEventListener('click', () => {
    syncUrl();
    const url = `${location.pathname}?popout=1${location.hash}`;
    window.open(url, 'bf6-spray-popout', 'popup=yes,width=1100,height=980');
  });

  // In the popout the header is hidden, so the loadout panel gets its own
  // toggle beside the title. It docks rather than overlays, so unlike the
  // narrow-screen overlay it leaves the plot interactive while it is open.
  const popoutLoadoutBtn = document.getElementById('rcLoadoutBtn');
  popoutLoadoutBtn?.addEventListener('click', () => {
    const open = !document.body.classList.contains('popout-loadout');
    document.body.classList.toggle('popout-loadout', open);
    popoutLoadoutBtn.setAttribute('aria-expanded', String(open));
    // The label carries the affordance: this button sits where Pop Out does on
    // the dashboard, so it has to read as a panel toggle rather than a way back.
    const label = document.getElementById('rcLoadoutBtnText');
    if (label) label.textContent = open ? 'Hide Loadout' : 'Modify Loadout';
  });

  // Redraw when the plot column changes width, so a resize or a panel collapse
  // rescales the pattern instead of leaving a stretched bitmap.
  const plotCanvas = document.getElementById('rcMain');
  let lastPlotSize = '';
  const repaintIfResized = () => {
    if (!plotCanvas) return;
    const rect = plotCanvas.getBoundingClientRect();
    const size = `${Math.round(rect.width)}x${Math.round(rect.height)}@${window.devicePixelRatio}`;
    if (!rect.width || size === lastPlotSize) return;
    lastPlotSize = size;
    renderRecoil();
  };
  if (plotCanvas && typeof ResizeObserver !== 'undefined') {
    plotResizeObserver = new ResizeObserver(repaintIfResized);
    plotResizeObserver.observe(plotCanvas);
  }
  // Belt and braces: a plain resize listener covers anything the observer
  // misses, and both are debounced through the size check above.
  window.addEventListener('resize', repaintIfResized);
  requestAnimationFrame(repaintIfResized);

  // Panel collapse
  document.querySelectorAll('.panel-toggle[data-collapse]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.collapse;
      setPanelCollapsed(key, !state.collapsed[key]);
    });
  });

  // Loadout overlay (responsive)
  document.getElementById('loadoutOpenBtn')?.addEventListener('click', () => setLoadoutOverlay(true));
  document.getElementById('loadoutExpandBtn')?.addEventListener('click', () => {
    document.body.classList.add('loadout-expanded');
    setLoadoutOverlay(true);
  });
  document.getElementById('loadoutCloseBtn')?.addEventListener('click', () => setLoadoutOverlay(false));
  document.getElementById('loadoutDoneBtn')?.addEventListener('click', () => setLoadoutOverlay(false));
  document.getElementById('loadoutBackdrop')?.addEventListener('click', () => setLoadoutOverlay(false));
  const desktopLoadout = matchMedia('(min-width: 981px)');
  desktopLoadout.addEventListener?.('change', () => {
    if (desktopLoadout.matches && document.body.classList.contains('loadout-open')
      && !document.body.classList.contains('loadout-expanded')) setLoadoutOverlay(false);
  });
  document.addEventListener('keydown', e => {
    if (!document.body.classList.contains('loadout-open')) return;
    if (e.key === 'Escape') {
      // An open list or name field inside the panel takes the first Escape.
      if (e.defaultPrevented) return;
      e.preventDefault();
      setLoadoutOverlay(false);
      return;
    }
    if (e.key !== 'Tab') return;
    const panel = document.getElementById('loadoutPanel');
    const focusable = [...panel.querySelectorAll('button:not(:disabled),select:not(:disabled),input:not(:disabled),a[href]')]
      .filter(el => el.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0], last = focusable.at(-1);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  // Chart mode
  document.getElementById('modeDmg').addEventListener('click', () => setChartMode('dmg'));
  document.getElementById('modeBtk').addEventListener('click', () => setChartMode('btk'));
  document.getElementById('modeTtk').addEventListener('click', () => setChartMode('ttk'));
  document.getElementById('adsToggleBtn').addEventListener('click', toggleAdsToggle);
  document.getElementById('recToggleBtn').addEventListener('click', toggleRecToggle);
  document.getElementById('velToggleBtn').addEventListener('click', toggleVelToggle);
  document.getElementById('btkHsSelect').addEventListener('change', e => setBtkHS(+e.target.value));

  // Recoil aim / stance / control
  document.getElementById('rcAimAds').addEventListener('click', () => setRecoilAim('ads'));
  document.getElementById('rcAimHip').addEventListener('click', () => setRecoilAim('hip'));
  document.getElementById('rcStanceStand').addEventListener('click', () => setRecoilStance('stand'));
  document.getElementById('rcStanceMove').addEventListener('click', () => setRecoilStance('move'));
  document.getElementById('rcStanceMount').addEventListener('click', () => setRecoilStance('mount'));
  document.getElementById('rcViewAngle').addEventListener('click', () => setRecoilView('angle'));
  document.getElementById('rcViewTarget').addEventListener('click', () => setRecoilView('target'));
  document.getElementById('rcViewRange')?.addEventListener('click', () => setRecoilView('range'));
  const slopfield = document.getElementById('slopfieldTab');
  // set just before the browser follows the link, so a middle click or the context menu carries the loadout too
  for (const ev of ['pointerdown', 'focus', 'click']) slopfield?.addEventListener(ev, () => { slopfield.href = slopfieldUrl(); });
  for (const ev of ['click', 'auxclick']) slopfield?.addEventListener(ev, e => {
    if (e.button > 1) return;
    try { window.goatcounter?.count?.({ path: 'slopfield-open', title: 'slopfield-open', event: true }); } catch { /* counting never breaks the link */ }
  });
  Object.entries(SENS_INPUT).forEach(([key, id]) => {
    document.getElementById(id)?.addEventListener('input', e => {
      const value = Number(e.currentTarget.value);
      if (sensValueValid(key, value)) {
        try { localStorage.setItem(SENS_STORAGE[key], String(value)); } catch { /* storage is optional. */ }
      }
      syncSensReadout();
      refreshRangeStats();
    });
  });
  // The stats panel is rebuilt on every render, so the toggle is delegated.
  document.getElementById('rcStats').addEventListener('click', e => {
    const btn = e.target.closest('[data-stats-tab]');
    const tab = btn && !btn.disabled ? btn.dataset.statsTab : null;
    if (!tab || tab === state.recoil.targetStatsTab) return;
    state.recoil.targetStatsTab = tab;
    renderRecoil();
  });
  document.getElementById('rcPlatformPc').addEventListener('click', () => setRecoilPlatform('pc'));
  document.getElementById('rcPlatformConsole').addEventListener('click', () => setRecoilPlatform('console'));
  document.getElementById('rcPlatformConsole').title = `Controller: ${+((1 - CONSOLE_RECOIL_MULT) * 100).toFixed(2)}% recoil reduction`;
  document.getElementById('rcZeroCycleBtn')?.addEventListener('click', cycleTargetZero);

  // Recoil overlays
  document.getElementById('rcModeScatter').addEventListener('click', () => toggleRecoilLayer('scatter'));
  document.getElementById('rcModeSpread').addEventListener('click', () => toggleRecoilLayer('spray'));
  document.getElementById('rcModePath').addEventListener('click', () => toggleRecoilLayer('path'));
  document.getElementById('rcConeToggleBtn').addEventListener('click', () => toggleRecoilLayer('cone'));
  document.getElementById('rcSpreadToggleBtn').addEventListener('click', () => toggleRecoilLayer('spread'));

  // Recoil canvas controls
  document.getElementById('rcResetView').addEventListener('click', resetRecoilView);
  document.getElementById('rcCrosshairToggle').addEventListener('click', toggleRecoilCrosshair);
  const recoilCanvas = document.getElementById('rcMain');
  recoilTouchControls = bindRecoilTouchControls({
    canvas: recoilCanvas, readView: () => state.recoil.view,
    readZoom: () => isTargetGeometry() ? currentMagnification() : state.recoil.scaleH,
    worldAt: (x, y) => canvasToWorld(x, y, recoilCanvas),
    transformView: (...args) => transformRecoilTouchView(...args, recoilCanvas),
    redraw: redrawRecoilSample, aim: fireAtAimPoint,
    resetView: resetRecoilFraming, repaint: renderRecoil,
    mouseHint: recoilPlotHint,
  });
  firingRange = createFiringRange({
    canvas: recoilCanvas,
    readBuild: () => selectedSimBuild(state.slots[0]),
    readSimKey: rangeSimKey,
    readDegreesPerCount: rangeDegreesPerCount,
    drawFrame: drawPlotFrame,
    requestStats: refreshRangeStats,
    requestHint: () => renderRecoil({ plotOnly: true }),
    readDistance: () => state.recoil.distance,
    onCycleFireMode: () => cycleFireMode(0),
    readInvertY: () => rangeInvertY,
  });
  document.getElementById('rcRangeInvert')?.addEventListener('click', toggleRangeInvertY);
  document.getElementById('rcRangeReload')?.addEventListener('click', () => firingRange.reload());
  document.getElementById('rcRangeClear')?.addEventListener('click', () => firingRange.clear());
  document.getElementById('rcRangeExit')?.addEventListener('click', () => firingRange.releaseLock());
  // Dragging replaced the pan buttons, so the keyboard needs its own way in.
  recoilCanvas.addEventListener('keydown', e => {
    const pan = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
    if (pan) { e.preventDefault(); panRecoilView(pan); return; }
    if (e.key === '+' || e.key === '=') { e.preventDefault(); adjustRecoilScale('in'); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); adjustRecoilScale('out'); }
    else if (e.key === '0') {
      e.preventDefault();
      if (recoilTouchControls.isExpanded()) resetRecoilFraming();
      else resetRecoilView();
    }
  });
  // Mouse/pen modifier gestures stay unchanged. Touch is handled separately;
  // inline touches still belong to the browser's page scrolling.
  const CLICK_SLOP = 4;
  let recoilDrag = null;
  // Both plot gestures are modifier-gated, and the cursor names whichever one
  // is armed: Shift to pan or zoom, Ctrl to aim in Soldier Target.
  const setPanReady = on => recoilCanvas.classList.toggle('panready', on);
  const setAimReady = on => recoilCanvas.classList.toggle('aiming', on && state.recoil.view === 'target');
  const syncModifiers = e => { setPanReady(e.shiftKey); setAimReady(e.ctrlKey || e.metaKey); };
  document.addEventListener('keydown', syncModifiers);
  document.addEventListener('keyup', syncModifiers);
  window.addEventListener('blur', () => { setPanReady(false); setAimReady(false); });
  recoilCanvas.addEventListener('pointermove', syncModifiers);

  recoilCanvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    // The Firing Range owns plain clicks: they capture the pointer and fire.
    if (state.recoil.view === 'range' && !e.shiftKey) return;
    recoilDrag = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, pointerId: e.pointerId, moved: false, pan: e.shiftKey };
    try { recoilCanvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    if (recoilDrag.pan) recoilCanvas.classList.add('dragging');
    e.preventDefault();
  });
  recoilCanvas.addEventListener('pointermove', e => {
    if (!recoilDrag || recoilDrag.pointerId !== e.pointerId) return;
    // Under pointer lock the client position freezes, so the drag follows the
    // raw movement instead.
    const locked = firingRange?.isLocked();
    const px = locked ? recoilDrag.x + (e.movementX || 0) : e.clientX;
    const py = locked ? recoilDrag.y + (e.movementY || 0) : e.clientY;
    const dx = px - recoilDrag.x;
    const dy = py - recoilDrag.y;
    recoilDrag.x = px;
    recoilDrag.y = py;
    if (Math.abs(px - recoilDrag.startX) > CLICK_SLOP || Math.abs(py - recoilDrag.startY) > CLICK_SLOP) {
      recoilDrag.moved = true;
    }
    if (recoilDrag.pan && recoilDrag.moved) panRecoilByPixels(dx, dy, recoilCanvas);
    e.preventDefault();
  });
  const endRecoilDrag = e => {
    if (!recoilDrag || recoilDrag.pointerId !== e.pointerId) return;
    const wasClick = !recoilDrag.moved && !recoilDrag.pan;
    recoilDrag = null;
    recoilCanvas.classList.remove('dragging');
    // Ctrl+click redraws in both views and also aims in Soldier Target.
    // Ordinary clicks do nothing; Shift stays reserved for panning.
    if (e.type !== 'pointerup' || !wasClick) return;
    if (!(e.ctrlKey || e.metaKey)) return;
    if (state.recoil.view !== 'target') { redrawRecoilSample(); return; }
    const world = canvasToWorld(e.clientX, e.clientY, recoilCanvas);
    if (world) fireAtAimPoint(world.x, world.y);
  };
  recoilCanvas.addEventListener('pointerup', endRecoilDrag);
  recoilCanvas.addEventListener('pointercancel', endRecoilDrag);
  // Plain scrolling belongs to the page; zooming needs Shift so the chart
  // cannot swallow the wheel while someone is reading past it.
  recoilCanvas.addEventListener('wheel', e => {
    // Browsers remap a shifted wheel to the horizontal axis, so take whichever
    // delta actually carries the gesture.
    const delta = e.deltaY || e.deltaX;
    // Ctrl + wheel steps the target distance; preventDefault keeps the browser
    // from zooming the page while the pointer is over the plot.
    if (e.ctrlKey || e.metaKey) {
      if (!isTargetGeometry()) return;
      e.preventDefault();
      // Scroll up brings the target closer, matching zoom in on Shift + scroll.
      if (delta) stepTargetDistance(delta < 0 ? -1 : 1);
      return;
    }
    if (!e.shiftKey) return;
    e.preventDefault();
    if (firingRange?.isLocked()) { if (delta) adjustRecoilScale(delta < 0 ? 'in' : 'out'); return; }
    zoomRecoilAtPointer(delta, e.clientX, e.clientY, recoilCanvas);
  }, { passive: false });

  // Inputs
  const spreadPresetSel = document.getElementById('rcSpreadPreset');
  const spreadShotsInput = document.getElementById('rcSpreadShotsInput');
  const closeSpreadEditor = () => {
    if (!state.recoil.spreadEditing) return;
    state.recoil.spreadEditing = false;
    renderRecoil();
  };
  spreadPresetSel?.addEventListener('change', e => {
    state.recoil.spreadPreset = e.target.value;
    state.recoil.spreadEditing = state.recoil.spreadPreset === 'custom';
    // Choosing which shots get bubbles implies wanting to see them.
    if (!state.recoil.layers.spread) toggleRecoilLayer('spread');
    renderRecoil();
    if (state.recoil.spreadEditing) spreadShotsInput?.focus();
  });
  // The site's own list replaces the browser's, so each preset's shot list
  // shows in the site tooltip beside it. The options carry their text and
  // tooltips, kept current by renderRecoil.
  if (spreadPresetSel) attachStyledMenu(spreadPresetSel, () => [...spreadPresetSel.options]
    .map(o => ({ id: o.value, text: o.textContent, description: o.title })));
  // Re-open the editor by clicking the menu again once Custom is already set.
  spreadPresetSel?.addEventListener('click', () => {
    if (state.recoil.spreadPreset !== 'custom' || state.recoil.spreadEditing) return;
    state.recoil.spreadEditing = true;
    renderRecoil();
  });
  spreadShotsInput?.addEventListener('input', renderRecoil);
  spreadShotsInput?.addEventListener('blur', closeSpreadEditor);
  spreadShotsInput?.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    e.preventDefault();
    spreadShotsInput.blur();
  });
  document.getElementById('rcShotCountInput')?.addEventListener('change', syncRecoilShotCount);
  document.getElementById('rcCompRange')?.addEventListener('input', syncCompensationLevel);
  document.getElementById('rcDistanceRange')?.addEventListener('input', syncTargetDistance);
  document.getElementById('rcZoomRange')?.addEventListener('input', syncZoomFromSlider);
  document.getElementById('rcTargetWidth')?.addEventListener('input', e => {
    const value = Number(e.currentTarget.value);
    if (Number.isFinite(value) && value > 0) {
      try { localStorage.setItem('bf6.targetResolutionWidth', String(value)); } catch { /* storage is optional. */ }
    }
    renderRecoil();
  });
  document.getElementById('rcTargetHeight')?.addEventListener('input', e => {
    const value = Number(e.currentTarget.value);
    if (Number.isFinite(value) && value > 0) {
      try { localStorage.setItem('bf6.targetResolutionHeight', String(value)); } catch { /* storage is optional. */ }
    }
    renderRecoil();
  });
  document.getElementById('rcTargetFov')?.addEventListener('input', e => {
    const value = Number(e.currentTarget.value);
    if (Number.isFinite(value) && value >= 1 && value <= 179) {
      try { localStorage.setItem('bf6.targetFov', String(value)); } catch { /* storage is optional. */ }
    }
    renderRecoil();
  });
}

// ── INIT ──────────────────────────────────────────────────────────────────────

// Popout mode strips the dashboard down to the pattern and its controls.
if (new URLSearchParams(location.search).get('popout') === '1') {
  document.body.classList.add('is-popout');
}

_restoringUrl = true;
loadLockPreferences();
applyCollapseToDom();
restoreFromUrl();
syncRangeCompare();
bindEvents();
renderSidebar();
renderStats();
_restoringUrl = false;
initMobileTooltips();
initHoverTooltips();
if (isTargetGeometry()) requestTargetImage();

// Card mode covers the page with the preview picture, for the build-link Worker to photograph.
if (new URLSearchParams(location.search).get('card') === '1') {
  const cards = shownSlots().filter(slot => slot.weapon).slice(0, 2).map(slot => {
    const w = selectedWeaponBuild(slot);
    return {
      name: chartWeaponDisplayLabel(w),
      detail: `${w.cls} · ${Loadout.computeAttPts(slot.atts, slot.weapon, LOADOUT_DATA)} pts`,
      ratings: calculateWeaponAttributes(slot.weapon, slot.atts) ?? {},
      stats: [
        ['Chest TTK 10m', getTTK(w, getBTKWithHits(w, 10)) ?? '—', 'ms'],
        ['Fire rate', formatInGameRpm(shownFireRate(w)), 'rpm'],
        ['ADS time', formatMilliseconds(w._adsTimeMs), 'ms'],
        ['Velocity', w.bulletVel ?? '—', 'm/s'],
      ],
    };
  });
  if (cards.length) showBuildCard(cards);
}
