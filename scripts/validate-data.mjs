import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { damageAtRange } from '../sim/damage.js';
import { ONE_SHOT_DAMAGE, deriveSweetSpot, oneShotSpans } from './sweet-spot.mjs';
import { loadReloadExceptionRegister } from './reload-exceptions.mjs';
import { availableAttachments } from '../sim/loadout.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataRoot = process.env.DATA_ROOT ? resolve(process.env.DATA_ROOT) : root;
const readJson = file => JSON.parse(readFileSync(resolve(dataRoot, file), 'utf8'));

const weapons = readJson('data/weapons.json');
const attachments = readJson('data/attachments.json');
const ammo = readJson('data/ammo.json');
const recoilDecay = readJson('data/recoil_decay.json');
const balance = readJson('data/balance_tables.json');
const hitZones = readJson('data/hit_zones.json');
const liveBaseline = readJson('data/provenance/live-baseline.json');

const SUPPORTED_CLASSES = new Set([
  'Assault Rifle',
  'Carbine',
  'SMG',
  'LMG',
  'DMR',
  'Sniper Rifle',
  'Shotgun',
  'Sidearm',
]);
const INTENTIONALLY_UNSUPPORTED_CLASSES = new Set();
// The live baseline declares which evidence a damage breakpoint may cite, so the
// policy file governs the data rather than restating a constant kept beside it.
const DAMAGE_POINT_SOURCES = new Set(liveBaseline.dataPolicy?.allowedDamagePointSources ?? []);
const MAX_RELOAD_SPEED_TIER = 2;

const errors = [];
const fail = message => errors.push(message);
const weaponById = new Map(weapons.map(weapon => [weapon.id, weapon]));
let reloadExceptions = null;
try {
  reloadExceptions = loadReloadExceptionRegister(dataRoot);
} catch (error) {
  fail(error.message);
}

if (JSON.stringify(balance.RELOAD_SPEED_MULTIPLIERS) !== JSON.stringify([1, 1.13, 1.277])) {
  fail('RELOAD_SPEED_MULTIPLIERS must match the source factors 1, 1.13, 1.277');
}
if (!Array.isArray(balance.HIP_SPREAD_TABLE) || balance.HIP_SPREAD_TABLE.length !== 18
    || balance.HIP_SPREAD_TABLE.some(row => Object.keys(row).length !== 7
      || !Number.isFinite(row.hipStand) || !Number.isFinite(row.hipMove)
      || Object.values(row).some(value => !Number.isFinite(value) || value <= 0))) {
  fail('HIP_SPREAD_TABLE must contain all 18 source rows with seven positive fields');
}
if (balance.VELOCITY_LADDER !== 0.8) {
  fail('VELOCITY_LADDER must be exactly 0.8');
}
if (!Number.isFinite(balance.CONSOLE_RECOIL_MULT) || balance.CONSOLE_RECOIL_MULT <= 0 || balance.CONSOLE_RECOIL_MULT > 1) {
  fail('CONSOLE_RECOIL_MULT must be a recoil factor above 0 and at most 1');
}

const roleTags = readJson('data/weapon-role-tags.json');
for (const weapon of weapons) {
  const entry = roleTags.weapons?.[weapon.id];
  if (!entry) {
    fail(`${weapon.id}: missing Frosty role tags`);
    continue;
  }
  for (const group of roleTags.tagGroups) {
    const tag = entry[group];
    if (tag === null ? !entry.conflicts?.[group]?.length : !/^[0-9A-F]{8}$/.test(tag?.id ?? '') || !tag.text) {
      fail(`${weapon.id}: role tag ${group} needs a string id and text, or a recorded conflict`);
    }
  }
}

const weaponIds = new Set();
for (const weapon of weapons) {
  if (!weapon.id) fail('Weapon is missing id');
  if (weaponIds.has(weapon.id)) fail(`Duplicate weapon id: ${weapon.id}`);
  weaponIds.add(weapon.id);

  if (!SUPPORTED_CLASSES.has(weapon.cls) && !INTENTIONALLY_UNSUPPORTED_CLASSES.has(weapon.cls)) {
    fail(`${weapon.id}: unknown class "${weapon.cls}"`);
  }

  if (!SUPPORTED_CLASSES.has(weapon.cls)) continue;

  for (const key of ['name', 'cls', 'cal', 'fireMode']) {
    if (weapon[key] == null) fail(`${weapon.id}: missing ${key}`);
  }
  const modes = weapon.fireModes;
  const selectorDefault = ['semi', 'bolt', 'pump'].includes(weapon.fireMode) ? 'single' : weapon.fireMode;
  const validModeList = list => Array.isArray(list) && list.length >= 1 && list.length <= 3
    && new Set(list).size === list.length && list.every(mode => modes?.[mode]);
  if (!modes || !validModeList(weapon.availableFireModes)
      || !weapon.availableFireModes.includes(selectorDefault)) {
    fail(`${weapon.id}: availableFireModes must include the default and reference fireModes`);
  }
  for (const [mode, record] of Object.entries(modes ?? {})) {
    const mechanisms = mode === 'single' ? ['semi', 'bolt', 'pump'] : [mode];
    if (!['auto', 'burst', 'single'].includes(mode) || !mechanisms.includes(record.mechanism)
        || !Number.isFinite(record.rpm) || record.rpm <= 0 || Math.fround(record.rpm) !== record.rpm) {
      fail(`${weapon.id}: fireModes.${mode} must have its mechanism and full source float32 RPM`);
    }
    if (mode === 'burst' && (!Number.isInteger(record.burstRounds) || record.burstRounds < 2
        || !Number.isFinite(record.burstBurstsPerMinute) || record.burstBurstsPerMinute < 0
        || Math.fround(record.burstBurstsPerMinute) !== record.burstBurstsPerMinute)) {
      fail(`${weapon.id}: burst mode needs full-precision bursts per minute and rounds`);
    }
    if (mode === 'single' && typeof record.hipNoBloomOnSwitch !== 'boolean') {
      fail(`${weapon.id}: single mode needs hipNoBloomOnSwitch`);
    }
  }
  for (const [attachment, config] of Object.entries(weapon.fireModeAttachments ?? {})) {
    if (!attachments.WEAPON_ERGO?.[weapon.id]?.avail?.includes(attachment)
        || !validModeList(config.modes) || !config.modes.includes(config.default)) {
      fail(`${weapon.id}: invalid fire-mode attachment ${attachment}`);
    }
    for (const [mode, rpm] of Object.entries(config.rpmOverrides ?? {})) {
      if (!config.modes.includes(mode) || !Number.isFinite(rpm) || rpm <= 0 || Math.fround(rpm) !== rpm) {
        fail(`${weapon.id}/${attachment}: invalid full-precision ${mode} rate override`);
      }
    }
  }
  if (Object.hasOwn(weapon, 'deployT')) {
    fail(`${weapon.id}: legacy deployT must be absent after the draw-time cutover`);
  }
  for (const key of ['adsStand', 'adsMove', 'hipStand', 'hipMove']) {
    const bounds = weapon.spread?.[key];
    if (!Array.isArray(bounds) || bounds.length !== 2 || !bounds.every(Number.isFinite)) {
      fail(`${weapon.id}: spread.${key} must be a [min, max] number pair`);
    }
  }
  for (const key of ['tacRld', 'emptyRld']) {
    if (weapon[key] !== null && !Number.isFinite(weapon[key])) {
      fail(`${weapon.id}: ${key} must be numeric or null`);
    }
  }
  for (const key of ['reloadSpeed', 'mag', 'bulletVel', 'worldSpot', 'minimapSpot']) {
    if (!Number.isFinite(weapon[key]) || weapon[key] <= 0) {
      fail(`${weapon.id}: ${key} must be a finite positive number`);
    }
  }
  const adsRecoil = weapon.recoil?.ads;
  if (adsRecoil) {
    const magnitude = adsRecoil.amount * Math.pow(adsRecoil.amountMult, adsRecoil.amountExp);
    if (!Number.isFinite(magnitude) || !Number.isFinite(weapon.recoilV)
        || Math.abs(weapon.recoilV - magnitude) > 1e-9) {
      fail(`${weapon.id}: recoilV must match the ADS recoil group magnitude`);
    }
    if (balance.RECOIL_MULT[weapon.id] !== adsRecoil.amountMult) {
      fail(`${weapon.id}: RECOIL_MULT must match recoil.ads.amountMult`);
    }
  }
  if (!Array.isArray(weapon.dmg) || weapon.dmg.length === 0) {
    fail(`${weapon.id}: dmg must be a non-empty breakpoint array`);
  } else {
    if (weapon.damageStatus !== 'provisional' && weapon.damageStatus !== 'verified') {
      fail(`${weapon.id}: damageStatus must be provisional or verified`);
    }
    for (const point of weapon.dmg) {
      if (!Number.isFinite(point.r) || !Number.isFinite(point.d)) {
        fail(`${weapon.id}: dmg breakpoint must contain numeric r and d`);
      }
      if (!DAMAGE_POINT_SOURCES.has(point.source)) {
        fail(`${weapon.id}: dmg breakpoint source must be one of ${[...DAMAGE_POINT_SOURCES].join(', ')}`);
      }
    }
  }
}

const supportedWeaponIds = new Set(weapons.filter(w => SUPPORTED_CLASSES.has(w.cls)).map(w => w.id));

const SIDEARM_DEPLOY_WEAPONS = new Set(['es57', 'ggh22', 'p18', 'm45a1', 'm357trait', 'm44']);
const drawTimeTables = balance.DRAW_TIME_TABLES;
for (const [name, table, length] of [
  ['sprint', drawTimeTables?.sprint, 12],
  ['primary.deploy', drawTimeTables?.primary?.deploy, 12],
  ['primary.undeploy', drawTimeTables?.primary?.undeploy, 12],
  ['sidearm.deploy', drawTimeTables?.sidearm?.deploy, 15],
  ['sidearm.undeploy', drawTimeTables?.sidearm?.undeploy, 15],
]) {
  if (!Array.isArray(table) || table.length !== length
      || table.some((value, index) => !Number.isFinite(value) || value <= 0
        || (index > 0 && value > table[index - 1]))) {
    fail(`DRAW_TIME_TABLES.${name} must contain ${length} positive millisecond values in source order`);
  }
}

if (liveBaseline.status !== 'current-live' || !Number.isInteger(liveBaseline.weaponCount)) {
  fail('data/provenance/live-baseline.json must identify the current live baseline and weapon count');
}
if (weapons.length !== liveBaseline.weaponCount) {
  fail(`live baseline declares ${liveBaseline.weaponCount} weapon records; found ${weapons.length}`);
}
if (supportedWeaponIds.size !== weapons.length) {
  fail(`every current weapon must use a supported class; found ${supportedWeaponIds.size}/${weapons.length}`);
}
if (liveBaseline.dataPolicy?.damageStatus !== 'verified') {
  fail('live baseline must declare the current verified damage policy');
}
if (DAMAGE_POINT_SOURCES.size === 0) {
  fail('live baseline must list the damage point sources a breakpoint may cite');
}
// Sweet spots are read from the current curve, never pinned to a distance.
// A sweet spot is the span where one chest hit kills (damage at or above
// ONE_SHOT_DAMAGE). Assert the required curve shape so a future data refresh
// can move the window.
for (const weapon of weapons.filter(item => item.cls === 'Sniper Rifle')) {
  const spans = oneShotSpans(weapon);
  if (spans.length === 0) continue;
  if (spans.length > 1) {
    fail(`${weapon.id}: damage curve has ${spans.length} separate one-shot spans`);
    continue;
  }
  const { rangeM } = deriveSweetSpot(weapon);
  if (rangeM === null) {
    fail(`${weapon.id}: one-shot span does not end`);
    continue;
  }
  const [start, end] = rangeM;
  const tolerance = 1e-9;
  if (damageAtRange(weapon, start) < ONE_SHOT_DAMAGE - tolerance
    || damageAtRange(weapon, end) < ONE_SHOT_DAMAGE - tolerance) {
    fail(`${weapon.id}: damage curve does not hold ${ONE_SHOT_DAMAGE} across its sweet spot`);
  }
  if (!(damageAtRange(weapon, start - 1) < ONE_SHOT_DAMAGE) || !(damageAtRange(weapon, end + 1) < ONE_SHOT_DAMAGE)) {
    fail(`${weapon.id}: damage curve does not ramp in and out of its sweet spot`);
  }
}
if (weapons.some(weapon => 'sweetSpot' in weapon)) {
  fail('sweetSpot is derived from the damage curve and must not be stored on a weapon');
}

const attachmentSets = {
  sight: new Set(attachments.SIGHTS.map(a => a.id)),
  muzzle: new Set(attachments.MUZZLES.map(a => a.id)),
  barrel: new Set(attachments.BARRELS.map(a => a.id)),
  grip: new Set(attachments.GRIPS.map(a => a.id)),
  laser: new Set(attachments.LASERS.map(a => a.id)),
};

for (const barrel of attachments.BARRELS ?? []) {
  if (!Object.hasOwn(barrel, 'velTierMod')) {
    fail(`${barrel.id}: velTierMod is required during the barrel-velocity dual-read phase`);
  } else if (!Number.isInteger(barrel.velTierMod)) {
    fail(`${barrel.id}: velTierMod must be an integer`);
  }
  if (!Number.isFinite(barrel.velMult) || barrel.velMult <= 0) {
    fail(`${barrel.id}: legacy velMult must remain a finite positive number during the dual-read phase`);
  }
  if (Number.isInteger(barrel.velTierMod) && Number.isFinite(balance.VELOCITY_LADDER)) {
    const expected = balance.VELOCITY_LADDER ** (-barrel.velTierMod);
    if (barrel.velMult !== expected) {
      fail(`${barrel.id}: velMult ${barrel.velMult} does not exactly equal VELOCITY_LADDER ** -velTierMod (${expected})`);
    }
  }
}

// The Soldier Target zoom defaults to the equipped sight's magnification.
const sightsById = new Map(attachments.SIGHTS.map(sight => [sight.id, sight]));
for (const sight of attachments.SIGHTS) {
  if (sight.legacy) continue;
  if (!(Number.isFinite(sight.magnification) && sight.magnification > 0)) fail(`${sight.id}: magnification must be a positive number`);
  const range = sight.magnificationRange;
  if (range && !(range.length === 2 && range[1] === sight.magnification && range[0] < range[1])) {
    fail(`${sight.id}: magnificationRange must rise to magnification`);
  }
}
for (const [weaponId, weaponAtts] of Object.entries(attachments.WEAPON_ATTS)) {
  for (const id of weaponAtts.sight ?? []) {
    if (!sightsById.has(id) || sightsById.get(id).legacy) fail(`${weaponId}: sight ${id} is not a current optic`);
  }
}

const lightsSet = new Set((attachments.LIGHTS ?? []).map(a => a.id));

for (const [weaponId, weaponAtts] of Object.entries(attachments.WEAPON_ATTS)) {
  if (!weaponIds.has(weaponId)) fail(`WEAPON_ATTS references unknown weapon ${weaponId}`);
  const mountedTypes = new Set();
  if (!weaponAtts.slots) fail(`${weaponId}: missing grip/laser/light slot definitions`);
  for (const [slot, definition] of Object.entries(weaponAtts.slots ?? {})) {
    if (!['grip', 'laser', 'light', 'rail'].includes(slot)
        || !Array.isArray(definition.accepts) || !definition.accepts.length) {
      fail(`${weaponId}: invalid slot definition ${slot}`);
      continue;
    }
    for (const type of definition.accepts) {
      if (!['grip', 'laser', 'light'].includes(type) || mountedTypes.has(type)
          || (slot !== 'rail' && (type !== slot || definition.accepts.length !== 1))) {
        fail(`${weaponId}: invalid or overlapping ${type} slot`);
      }
      mountedTypes.add(type);
    }
  }
  for (const type of ['grip', 'laser', 'light']) {
    if (weaponAtts[type]?.length && !mountedTypes.has(type)) fail(`${weaponId}: ${type} options have no slot`);
  }
  const dependencyChoices = (slot, id) => {
    const mount = weaponAtts.slots?.rail?.accepts.includes(slot) ? 'rail' : slot;
    return availableAttachments(weaponById.get(weaponId), mount, { ...attachments, ...ammo })
      .some(a => a.id === id && (!a.type || a.type === slot));
  };
  for (const rule of weaponAtts.dependencies ?? []) {
    if (!dependencyChoices(rule.slot, rule.attachment)
        || !Array.isArray(rule.requiresAny) || !rule.requiresAny.length
        || rule.requiresAny.some(r => !dependencyChoices(r.slot, r.attachment))) {
      fail(`${weaponId}: invalid attachment dependency ${rule.slot}/${rule.attachment}`);
    }
  }
  for (const [slot, validIds] of Object.entries(attachmentSets)) {
    for (const id of weaponAtts[slot] ?? []) {
      if (!validIds.has(id)) fail(`${weaponId}: ${slot} references unknown attachment ${id}`);
    }
  }
  if (weaponAtts.barrelDef && !attachmentSets.barrel.has(weaponAtts.barrelDef)) {
    fail(`${weaponId}: barrelDef references unknown barrel ${weaponAtts.barrelDef}`);
  }
  if (weaponAtts.barrelDef && weaponAtts.barrel && !weaponAtts.barrel.includes(weaponAtts.barrelDef)) {
    fail(`${weaponId}: barrelDef ${weaponAtts.barrelDef} is not in its barrel list`);
  }
  // Site rule: weapons start on the same barrel, so their stats compare directly.
  if (weaponAtts.barrel?.includes('basic') && weaponAtts.barrelDef !== 'basic') {
    fail(`${weaponId}: barrelDef must be basic, which it offers`);
  }
}

// Every supported non-sidearm weapon must declare each attachment slot.
// An explicit empty array means the weapon deliberately takes nothing in that
// slot (e.g. USG-90 has no grip rail); an absent key means forgotten data.
// Shared-slot options remain in their category lists.
// The DB-12 legitimately has no light slot.
const LIGHT_SLOT_EXEMPT = new Set(['db12']);
const REQUIRED_ATT_SLOTS = ['muzzle', 'barrel', 'laser', 'light', 'grip'];
for (const weapon of weapons) {
  if (!SUPPORTED_CLASSES.has(weapon.cls) || weapon.cls === 'Sidearm') continue;
  const weaponAtts = attachments.WEAPON_ATTS[weapon.id];
  if (!weaponAtts) continue; // reported as missing WEAPON_ATTS below
  for (const slot of REQUIRED_ATT_SLOTS) {
    if (slot === 'light' && LIGHT_SLOT_EXEMPT.has(weapon.id)) continue;
    if (!Array.isArray(weaponAtts[slot])) {
      fail(`${weapon.id}: ${slot} slot is missing from WEAPON_ATTS (use [] if the weapon takes none)`);
    }
  }
}

for (const weaponId of supportedWeaponIds) {
  if (!attachments.WEAPON_ATTS[weaponId]) fail(`${weaponId}: missing WEAPON_ATTS`);
  if (!recoilDecay.RECOIL_DEC?.[weaponId]) fail(`${weaponId}: missing RECOIL_DEC`);
  if (!recoilDecay.RECOIL_DEC_TEXP?.[weaponId]) fail(`${weaponId}: missing RECOIL_DEC_TEXP`);
  if (!Number.isInteger(balance.HIP_SPREAD_BASE_INDEX?.[weaponId])) fail(`${weaponId}: missing HIP_SPREAD_BASE_INDEX`);
}

for (const tableName of ['RECOIL_DEC', 'RECOIL_DEC_EXP', 'RECOIL_DEC_TEXP']) {
  for (const weaponId of Object.keys(recoilDecay[tableName] ?? {})) {
    if (!weaponIds.has(weaponId)) fail(`${tableName} references unknown weapon ${weaponId}`);
  }
}

for (const [weaponId, magData] of Object.entries(attachments.WEAPON_MAG)) {
  if (!weaponIds.has(weaponId)) fail(`WEAPON_MAG references unknown weapon ${weaponId}`);
  if (magData.def && !magData.mags?.[magData.def]) {
    fail(`${weaponId}: WEAPON_MAG def "${magData.def}" is not present in mags`);
  }

  const expectedDeployTable = SIDEARM_DEPLOY_WEAPONS.has(weaponId) ? 'sidearm' : 'primary';
  if (magData.deployTimeTable !== expectedDeployTable) {
    fail(`${weaponId}: deployTimeTable must be ${expectedDeployTable}`);
  }
  for (const [field, table] of [
    ['defAds', balance.ADS_SPD_TIERS],
    ['defAms', balance.ADS_MOVE_TIERS],
    ['sprintRecoveryBaseIndex', drawTimeTables?.sprint],
    ['deployBaseIndex', drawTimeTables?.[expectedDeployTable]?.deploy],
  ]) {
    const value = magData[field];
    if (!Number.isInteger(value) || value < 0 || !Array.isArray(table) || value >= table.length) {
      fail(`${weaponId}: ${field} must be a valid base index`);
    }
  }
  for (const [magazineId, magazine] of Object.entries(magData.mags ?? {})) {
    const hasReloadSpeedTier = Object.hasOwn(magazine, 'reloadSpeedTier');
    const hasTacRldOverride = Object.hasOwn(magazine, 'tacRldOverrideMs');
    if (hasReloadSpeedTier === hasTacRldOverride) {
      fail(`${weaponId}/${magazineId}: exactly one of reloadSpeedTier or tacRldOverrideMs is required after the reload cutover`);
    }
    if (Object.hasOwn(magazine, 'tacRld')) {
      fail(`${weaponId}/${magazineId}: legacy tacRld must be absent after the reload cutover`);
    }
    if (Object.hasOwn(magazine, 'reloadSpeedTier')
        && (!Number.isInteger(magazine.reloadSpeedTier)
          || magazine.reloadSpeedTier < 0
          || magazine.reloadSpeedTier > MAX_RELOAD_SPEED_TIER)) {
      fail(`${weaponId}/${magazineId}: reloadSpeedTier must be a non-negative integer in [0, ${MAX_RELOAD_SPEED_TIER}]`);
    }
    if (Object.hasOwn(magazine, 'tacRldOverrideMs')
        && (!Number.isInteger(magazine.tacRldOverrideMs) || magazine.tacRldOverrideMs <= 0)) {
      fail(`${weaponId}/${magazineId}: tacRldOverrideMs must be a positive integer number of milliseconds`);
    }
    if (Object.hasOwn(magazine, 'suspectedGameBug')) {
      const bug = magazine.suspectedGameBug;
      if (bug == null || typeof bug !== 'object' || Array.isArray(bug)) {
        fail(`${weaponId}/${magazineId}: suspectedGameBug must be an object`);
      } else {
        if (bug.field !== 'reloadSpeedTier') fail(`${weaponId}/${magazineId}: suspectedGameBug.field must be reloadSpeedTier`);
        if (!Number.isInteger(bug.expectedWhenFixed)
            || bug.expectedWhenFixed < 0
            || bug.expectedWhenFixed > MAX_RELOAD_SPEED_TIER) {
          fail(`${weaponId}/${magazineId}: suspectedGameBug.expectedWhenFixed must be a non-negative integer in [0, ${MAX_RELOAD_SPEED_TIER}]`);
        }
        for (const field of ['expectedReloadSeconds', 'observedReloadSeconds']) {
          if (!Number.isFinite(bug[field]) || bug[field] <= 0) {
            fail(`${weaponId}/${magazineId}: suspectedGameBug.${field} must be a positive finite number`);
          }
        }
        for (const field of ['observedOn', 'note']) {
          if (typeof bug[field] !== 'string' || !bug[field]) {
            fail(`${weaponId}/${magazineId}: suspectedGameBug.${field} must be a non-empty string`);
          }
        }
        const weapon = weaponById.get(weaponId);
        const derivedSeconds = Object.hasOwn(magazine, 'tacRldOverrideMs')
          ? magazine.tacRldOverrideMs / 1000
          : Number.isFinite(weapon?.tacRld)
            ? weapon.tacRld / balance.RELOAD_SPEED_MULTIPLIERS[magazine.reloadSpeedTier]
            : null;
        if (reloadExceptions) {
          const registeredObservation = reloadExceptions.register.screenshotExceptions?.[weaponId]?.[magazineId];
          if (!registeredObservation) {
            fail(`${weaponId}/${magazineId}: suspectedGameBug observedReloadSeconds is not in the screenshot exception register`);
          } else if (Math.abs(bug.observedReloadSeconds - (registeredObservation.observedReloadMs / 1000)) > 0.005) {
            fail(`${weaponId}/${magazineId}: suspectedGameBug observedReloadSeconds mismatch: data/attachments.json=${bug.observedReloadSeconds}s, data/reload-exceptions.json=${registeredObservation.observedReloadMs}ms`);
          }
        }
        if (Number.isFinite(derivedSeconds) && Number.isFinite(bug.expectedReloadSeconds)
            && Math.abs(derivedSeconds - bug.expectedReloadSeconds) <= 0.005) {
          fail(`${weaponId}/${magazineId}: suspectedGameBug is stale; current reload matches expectedReloadSeconds`);
        } else if (Number.isFinite(derivedSeconds) && Number.isFinite(bug.observedReloadSeconds)
            && Math.abs(derivedSeconds - bug.observedReloadSeconds) > 0.005) {
          fail(`${weaponId}/${magazineId}: suspectedGameBug reload drift is unexplained; derived reload ${derivedSeconds.toFixed(3)}s does not match observedReloadSeconds ${bug.observedReloadSeconds.toFixed(3)}s`);
        }
      }
    }
    if (Object.hasOwn(magazine, 'tacRldOverrideMs') && reloadExceptions) {
      const registered = reloadExceptions.register.animationOverrides?.[weaponId]?.[magazineId];
      if (!registered) fail(`${weaponId}/${magazineId}: tacRldOverrideMs is not in the animation exception register`);
      else if (registered.tacRldOverrideMs !== magazine.tacRldOverrideMs) {
        fail(`${weaponId}/${magazineId}: tacRldOverrideMs mismatch: data/attachments.json=${magazine.tacRldOverrideMs}, data/reload-exceptions.json=${registered.tacRldOverrideMs}`);
      }
    }
  }
}

if (reloadExceptions) {
  for (const [weaponId, magazines] of Object.entries(reloadExceptions.register.animationOverrides ?? {})) {
    for (const magazineId of Object.keys(magazines)) {
      const magazine = attachments.WEAPON_MAG?.[weaponId]?.mags?.[magazineId];
      if (!magazine || !Object.hasOwn(magazine, 'tacRldOverrideMs')) {
        fail(`${weaponId}/${magazineId}: dangling tacRldOverrideMs in data/reload-exceptions.json; no matching override exists in data/attachments.json`);
      }
    }
  }
}

for (const ergo of attachments.ERGOS ?? []) {
  if (Object.hasOwn(ergo, 'reloadSpeedMult')
      && (!Number.isFinite(ergo.reloadSpeedMult) || ergo.reloadSpeedMult <= 0)) {
    fail(`${ergo.id}: reloadSpeedMult must be a positive finite number`);
  }
}

for (const [weaponId, weaponErgo] of Object.entries(attachments.WEAPON_ERGO ?? {})) {
  if (Object.hasOwn(weaponErgo, 'magCatchRld')) {
    fail(`${weaponId}: legacy magCatchRld must be absent after the reload cutover`);
  }
}

for (const [weaponId, ammoData] of Object.entries(ammo.WEAPON_AMMO)) {
  if (!weaponIds.has(weaponId)) fail(`WEAPON_AMMO references unknown weapon ${weaponId}`);
  if (ammoData.def && !(ammoData.def in (ammoData.ammo ?? {}))) {
    fail(`${weaponId}: WEAPON_AMMO def "${ammoData.def}" is not present in ammo`);
  }
  for (const ammoId of Object.keys(ammoData.ammo ?? {})) {
    if (!ammo.AMMO.some(a => a.id === ammoId)) fail(`${weaponId}: WEAPON_AMMO references unknown ammo ${ammoId}`);
  }
  for (const [ammoId, projectile] of Object.entries(ammoData.projectileOverrides ?? {})) {
    if (!(ammoId in (ammoData.ammo ?? {}))) fail(`${weaponId}: projectile override references unavailable ammo ${ammoId}`);
    if (!Number.isInteger(projectile.pellets) || projectile.pellets < 1) fail(`${weaponId}/${ammoId}: invalid pellet count`);
    if (!Array.isArray(projectile.dmg) || !projectile.dmg.length || projectile.dmg.some((point, index, curve) =>
      !Number.isFinite(point.r) || point.r < 0 || !Number.isFinite(point.d) || point.d <= 0
      || (index > 0 && point.r < curve[index - 1].r))) fail(`${weaponId}/${ammoId}: invalid projectile damage curve`);
  }
}

for (const table of ['HIP_SPREAD_BASE_INDEX', 'HIP_SPREAD_BASE_INDEX_OVERRIDES']) {
  for (const [weaponId, index] of Object.entries(balance[table] ?? {})) {
    if (!weaponIds.has(weaponId)) fail(`${table} references unknown weapon ${weaponId}`);
    if (!Number.isInteger(index) || index < 0 || index >= balance.HIP_SPREAD_TABLE.length) {
      fail(`${weaponId}: ${table} has invalid source index ${index}`);
    }
  }
}

for (const [weaponId, ammoOverrides] of Object.entries(balance.COLLATERAL_MULT_OVERRIDE ?? {})) {
  if (!weaponIds.has(weaponId)) {
    fail(`COLLATERAL_MULT_OVERRIDE references unknown weapon ${weaponId}`);
    continue;
  }
  const availableAmmo = ammo.WEAPON_AMMO?.[weaponId]?.ammo ?? {};
  for (const ammoId of Object.keys(ammoOverrides ?? {})) {
    if (!ammo.AMMO.some(a => a.id === ammoId)) {
      fail(`COLLATERAL_MULT_OVERRIDE.${weaponId} references unknown ammo ${ammoId}`);
    } else if (!(ammoId in availableAmmo)) {
      fail(`COLLATERAL_MULT_OVERRIDE.${weaponId}.${ammoId} is not available to the weapon`);
    }
  }
}

// Headshot and limb multipliers come from Frosty (scripts/frosty-hit-zones.py).
for (const weaponId of Object.keys(hitZones.weapons ?? {})) {
  if (!weaponIds.has(weaponId)) fail(`hit_zones references unknown weapon ${weaponId}`);
}
const validHeadshot = value => Number.isFinite(value) && value >= 1 && value <= 5;
const validLimb = value => Number.isFinite(value) && value > 0 && value <= 1;
for (const weapon of weapons) {
  if (!SUPPORTED_CLASSES.has(weapon.cls)) continue;
  const zones = hitZones.weapons?.[weapon.id];
  if (!zones) {
    fail(`${weapon.id}: missing hit_zones entry`);
    continue;
  }
  if (!validHeadshot(zones.headshot) || !validLimb(zones.limb)) {
    fail(`${weapon.id}: hit_zones base multipliers must be headshot in [1, 5] and limb in (0, 1]`);
  }
  for (const ammoId of Object.keys(ammo.WEAPON_AMMO?.[weapon.id]?.ammo ?? {})) {
    const entry = zones.ammo?.[ammoId];
    if (!entry) fail(`${weapon.id}: hit_zones has no entry for available ammo ${ammoId}`);
    else if (!validHeadshot(entry.headshot) || !validLimb(entry.limb)) {
      fail(`${weapon.id}/${ammoId}: hit_zones multipliers must be headshot in [1, 5] and limb in (0, 1]`);
    }
  }
}

// Data labels (data/provenance/data-status.json, written by frosty-check-all.py --stamp): a row with
// no check is never verified, and the page's footer text matches the last all-checks-pass record.
const dataStatus = readJson('data/provenance/data-status.json');
for (const row of dataStatus.sections ?? []) {
  if (!row.checks?.length && row.verifiedThrough != null) {
    fail(`data-status ${row.file} ${row.section}: no check covers it, so it cannot carry verifiedThrough`);
  }
}
const passed = dataStatus.allChecksPassed;
const footer = readFileSync(resolve(dataRoot, 'index.html'), 'utf8').match(/id="footer-data-status">([^<]*)</)?.[1];
const [statusYear, statusMonth, statusDay] = (passed?.verifiedOn ?? '').split('-');
const statusMonthName = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][statusMonth - 1];
if (footer !== `Frosty v${passed?.build} (reviewed ${statusDay} ${statusMonthName} ${statusYear})`) {
  fail(`index.html footer-data-status text "${footer}" does not match data-status allChecksPassed`);
}

if (errors.length) {
  console.error(`Data validation failed with ${errors.length} issue(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Data validation passed for ${supportedWeaponIds.size} supported weapons (${weapons.length} total).`);
