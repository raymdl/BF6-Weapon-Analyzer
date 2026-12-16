import { applySelectedFireMode, selectedFireMode } from './fire-modes.js';
import { requireNumber } from './required-data.js';
import { baseRecoilGroup } from './core.js';
import { normalizeAttachments, resolveMountAttachments } from './loadout.js';
import { resolveHitMultipliers } from './damage.js';
import { SNIPER_SWAY_PENALTY, soldierClass, soldierEffects } from './soldier-classes.js';

/**
 * sim/applyAttachments.js — Applies attachment effects to a raw weapon object.
 *
 * Call setAttachmentContext() once after JSON data is fetched, passing all
 * the attachment and balance table data. Then call applyAttachments(w, atts)
 * freely — it reads from the stored context rather than needing data threaded
 * through every call.
 *
 * Usage:
 *   import { setAttachmentContext, applyAttachments, wLabel } from './sim/applyAttachments.js';
 *
 *   // After fetching data/attachments.json, data/ammo.json, data/balance_tables.json:
 *   setAttachmentContext({
 *     MUZZLES, BARRELS, GRIPS, LASERS, ERGOS, WEAPON_MAG, WEAPON_ERGO,
 *     AMMO, WEAPON_ATTS,
 *     RECOIL_MULT, HIP_SPREAD_TABLE, HIP_SPREAD_BASE_INDEX, HIP_SPREAD_BASE_INDEX_OVERRIDES,
 *     COLLATERAL_MULT_OVERRIDE, HIT_ZONES,
 *     MOVING_ACC_TIERS,
 *     ADS_SPD_TIERS, ADS_MOVE_TIERS,
 *     DRAW_TIME_TABLES,
 *     VELOCITY_LADDER, HEALTH_REGEN_DELAY_S,
 *   });
 *
 *   // Then call freely:
 *   const modifiedWeapon = applyAttachments(rawWeapon, selectedAtts);
 */

// ── ATTACHMENT CONTEXT ────────────────────────────────────────────────────────

let _ctx = {
  SIGHTS: [], SIGHTS_BY_ID: {},
  MUZZLES: [], BARRELS: [], GRIPS: [], LASERS: [], LIGHTS: [],
  AMMO: [], ERGOS: [], WEAPON_MAG: {}, WEAPON_ERGO: {}, WEAPON_AMMO: {},
  MUZZLES_BY_ID: {}, BARRELS_BY_ID: {}, GRIPS_BY_ID: {}, LASERS_BY_ID: {}, LIGHTS_BY_ID: {},
  AMMO_BY_ID: {}, ERGOS_BY_ID: {},
  RECOIL_MULT: {}, HIP_SPREAD_TABLE: [], HIP_SPREAD_BASE_INDEX: {}, HIP_SPREAD_BASE_INDEX_OVERRIDES: {},
  COLLATERAL_MULT_OVERRIDE: {}, HIT_ZONES: null,
  MOVING_ACC_TIERS: [],
  ADS_SPD_TIERS: [], ADS_MOVE_TIERS: [],
  DRAW_TIME_TABLES: null,
  RELOAD_SPEED_MULTIPLIERS: [1, 1.13, 1.277],
  VELOCITY_LADDER: 0.8,
  HEALTH_REGEN_DELAY_S: 5,
};

// Stat-screen integer rule, fitted to every observed fire rate and muzzle velocity:
// snap to 2 decimals, then floor (719.999 -> 720, 163.636 -> 163, 985.99125 -> 985).
// The game's snap lies between 0.001 (every .999 rate shows the next integer) and
// 0.00875 (ELR-40 Extended 985.99125 shows 985); fractions between .99125 and
// .999 are unverified.
export function floorStatDisplay(value) {
  return Math.floor(Math.round(value * 100) / 100);
}

function byId(items) {
  return Object.fromEntries((items ?? []).map(item => [item.id, item]));
}

function hasOwn(record, field) {
  return record != null && Object.hasOwn(record, field);
}

function millisecondsToSeconds(milliseconds) {
  return milliseconds == null ? null : milliseconds / 1000;
}

function invalidDrawTime(reason) {
  return {
    valid: false,
    reason,
    sprint: null,
    deploy: null,
    undeploy: null,
  };
}

function integerField(record, field) {
  return Number.isInteger(record?.[field]);
}

function clampTierCoordinate(rawIndex, table) {
  if (!Array.isArray(table) || table.length === 0) return null;
  const index = Math.max(0, Math.min(table.length - 1, rawIndex));
  return {
    rawIndex,
    index,
    clamped: index !== rawIndex,
    value: table[index],
  };
}

/**
 * Resolve the Frosty base indices against the full source arrays (slow to fast).
 * Attachment shifts retain the catalog convention: negative means faster.
 * Sum each axis independently, then clamp once. Deploy and undeploy share an index.
 */
export function resolveDrawTime({
  weaponMag = null,
  sprintRecoveryTierShift = 0,
  deployTimeTierShift = 0,
  tables = _ctx.DRAW_TIME_TABLES,
} = {}) {
  const tableKey = weaponMag?.deployTimeTable;
  if (tableKey !== 'primary' && tableKey !== 'sidearm') {
    return invalidDrawTime('invalid-deploy-time-table');
  }
  const sprintTable = tables?.sprint;
  const deployTable = tables?.[tableKey]?.deploy;
  const undeployTable = tables?.[tableKey]?.undeploy;
  if ([sprintTable, deployTable, undeployTable].some(table =>
    !Array.isArray(table) || table.length === 0
    || table.some(value => !Number.isFinite(value) || value < 0))
    || deployTable.length !== undeployTable.length) {
    return invalidDrawTime('invalid-draw-time-tables');
  }
  for (const [field, table] of [
    ['sprintRecoveryBaseIndex', sprintTable], ['deployBaseIndex', deployTable],
  ]) {
    if (!integerField(weaponMag, field) || weaponMag[field] < 0
        || weaponMag[field] >= table.length) {
      return invalidDrawTime('invalid-base-time-index');
    }
  }
  if (!Number.isInteger(sprintRecoveryTierShift) || !Number.isInteger(deployTimeTierShift)) {
    return invalidDrawTime('non-integer-attachment-shift');
  }
  const sprintIndex = weaponMag.sprintRecoveryBaseIndex - sprintRecoveryTierShift;
  const deployIndex = weaponMag.deployBaseIndex - deployTimeTierShift;
  return {
    valid: true,
    reason: 'frosty-time-arrays',
    sprint: { baseIndex: weaponMag.sprintRecoveryBaseIndex,
      index: clampTierCoordinate(sprintIndex, sprintTable) },
    deploy: { table: tableKey, baseIndex: weaponMag.deployBaseIndex,
      index: clampTierCoordinate(deployIndex, deployTable) },
    undeploy: { table: tableKey, baseIndex: weaponMag.deployBaseIndex,
      index: clampTierCoordinate(deployIndex, undeployTable) },
  };
}

/**
 * Resolve the pre-barrel muzzle velocity for an ammunition type.
 *
 * Subsonic loads sit outside the normal-ammo velocity ladder, so their drop is
 * carried per weapon/ammo pair in `WEAPON_AMMO[weaponId].velocityTreatments`
 * rather than inferred. A `subsonic-tier` treatment steps the weapon's base
 * velocity down the shared 0.8 ladder; the absolute kinds pin a directly
 * transcribed value. The barrel multiplier is applied by the caller, so an
 * absolute treatment is the velocity at the capture barrel.
 */
export function resolveAmmoVelocity({
  baseVelocityMps = null,
  treatment = null,
  velocityLadder = _ctx.VELOCITY_LADDER,
} = {}) {
  if (baseVelocityMps == null) return { velocity: null, reason: 'missing-base-velocity' };
  if (!treatment) return { velocity: baseVelocityMps, reason: 'no-treatment' };

  if (treatment.kind === 'subsonic-tier') {
    const tier = treatment.subsonicVelocityTier;
    if (!Number.isInteger(tier) || tier < 0) {
      return { velocity: baseVelocityMps, reason: 'invalid-subsonic-tier' };
    }
    return { velocity: baseVelocityMps * velocityLadder ** tier, reason: 'subsonic-tier' };
  }

  const absolute = treatment.subsonicVelocityMps;
  if (Number.isFinite(absolute) && absolute > 0) {
    return { velocity: absolute, reason: treatment.kind ?? 'subsonic-absolute' };
  }
  return { velocity: baseVelocityMps, reason: 'unrecognized-treatment' };
}

/**
 * Resolve a barrel's normal-velocity multiplier while the legacy and derived
 * fields coexist. Positive velTierMod is the velocity buff direction: the
 * signed field therefore applies the inverse power of the 0.8 ladder.
 */
export function resolveBarrelVelocity({ barData = null, velocityLadder = _ctx.VELOCITY_LADDER } = {}) {
  const hasVelTierMod = hasOwn(barData, 'velTierMod');
  const hasVelMult = hasOwn(barData, 'velMult');

  if (hasVelTierMod) {
    const validTier = typeof barData.velTierMod === 'number'
      && Number.isFinite(barData.velTierMod)
      && Number.isInteger(barData.velTierMod);
    const validLadder = typeof velocityLadder === 'number'
      && Number.isFinite(velocityLadder)
      && velocityLadder > 0;
    if (!validTier || !validLadder) {
      return { multiplier: null, branch: 'derived', mode: 'tier', reason: 'invalid-derived-input' };
    }
    const multiplier = velocityLadder ** (-barData.velTierMod);
    if (!Number.isFinite(multiplier) || multiplier <= 0) {
      return { multiplier: null, branch: 'derived', mode: 'tier', reason: 'invalid-derived-result' };
    }
    return {
      multiplier,
      branch: 'derived',
      mode: 'tier',
      velTierMod: barData.velTierMod,
      reason: 'derived-tier',
    };
  }

  if (typeof barData?.velMult === 'number' && Number.isFinite(barData.velMult) && barData.velMult > 0) {
    return { multiplier: barData.velMult, branch: 'legacy', mode: 'velMult', reason: 'legacy-velMult' };
  }
  return { multiplier: null, branch: 'legacy', mode: 'velMult', reason: 'missing-legacy-velMult' };
}

/**
 * Resolve tactical reload timing from the derived attachment model.
 *
 * `branch`, `mode`, and `reason` are deliberately returned by this narrow helper
 * for focused tests; applyAttachments only exposes the resolved tactical reload.
 * Invalid or unsupported scalar reload inputs fail closed with a null timing.
 */
export function resolveReloadTiming({
  weaponTacRld,
  weaponEmptyRld = null,
  magData = null,
  ergoData = null,
} = {}) {
  const hasReloadSpeedTier = hasOwn(magData, 'reloadSpeedTier');
  const hasTacRldOverride = hasOwn(magData, 'tacRldOverrideMs');
  const hasReloadSpeedMult = hasOwn(ergoData, 'reloadSpeedMult');

  const validReloadSpeedTier = !hasReloadSpeedTier
    || (typeof magData.reloadSpeedTier === 'number'
      && Number.isFinite(magData.reloadSpeedTier)
      && Number.isInteger(magData.reloadSpeedTier)
      && magData.reloadSpeedTier >= 0);
  const validTacRldOverride = !hasTacRldOverride
    || (typeof magData.tacRldOverrideMs === 'number'
      && Number.isFinite(magData.tacRldOverrideMs)
      && Number.isInteger(magData.tacRldOverrideMs)
      && magData.tacRldOverrideMs > 0);
  const validReloadSpeedMult = !hasReloadSpeedMult
    || (typeof ergoData.reloadSpeedMult === 'number'
      && Number.isFinite(ergoData.reloadSpeedMult)
      && ergoData.reloadSpeedMult > 0);
  if (!validReloadSpeedTier || !validTacRldOverride || !validReloadSpeedMult) {
    return { tacRld: null, branch: 'derived', reason: 'invalid-derived-input' };
  }

  if (hasTacRldOverride) {
    const ergoMult = hasReloadSpeedMult ? ergoData.reloadSpeedMult : 1;
    const derivedTacRld = millisecondsToSeconds(magData.tacRldOverrideMs / ergoMult);
    if (!Number.isFinite(derivedTacRld) || derivedTacRld <= 0) {
      return { tacRld: null, branch: 'derived', reason: 'invalid-derived-result' };
    }
    // The override is a captured tactical time for this magazine; nothing
    // says how its empty reload relates to it, so none is derived.
    return {
      tacRld: derivedTacRld,
      emptyRld: null,
      branch: 'derived',
      mode: 'override',
      reason: 'derived-override',
    };
  }

  if (typeof weaponTacRld !== 'number' || !Number.isFinite(weaponTacRld) || weaponTacRld <= 0) {
    return { tacRld: null, branch: 'derived', reason: 'invalid-derived-base' };
  }
  // A magazine may carry a reload factor outside the tier ladder (KTS100 MK8 45 Fast, 2.1.2.0).
  const magMult = _ctx.RELOAD_SPEED_MULTIPLIERS[hasReloadSpeedTier ? magData.reloadSpeedTier : 0]
    * (Number.isFinite(magData?.reloadSpeedMult) && magData.reloadSpeedMult > 0 ? magData.reloadSpeedMult : 1);
  const ergoMult = hasReloadSpeedMult ? ergoData.reloadSpeedMult : 1;
  const derivedTacRld = weaponTacRld / (magMult * ergoMult);
  if (!Number.isFinite(derivedTacRld) || derivedTacRld <= 0) {
    return { tacRld: null, branch: 'derived', reason: 'invalid-derived-result' };
  }
  // Reload-speed modifiers scale the whole animation, so the empty reload
  // takes the same factors as the tactical one.
  const derivedEmptyRld = typeof weaponEmptyRld === 'number' && Number.isFinite(weaponEmptyRld) && weaponEmptyRld > 0
    ? weaponEmptyRld / (magMult * ergoMult) : null;
  return {
    tacRld: derivedTacRld,
    emptyRld: derivedEmptyRld,
    branch: 'derived',
    mode: 'normal',
    reason: 'derived-normal',
  };
}

export function setAttachmentContext(updates) {
  Object.assign(_ctx, updates);
  if (updates.SIGHTS) _ctx.SIGHTS_BY_ID = byId(_ctx.SIGHTS);
  if (updates.MUZZLES) _ctx.MUZZLES_BY_ID = byId(_ctx.MUZZLES);
  if (updates.BARRELS) _ctx.BARRELS_BY_ID = byId(_ctx.BARRELS);
  if (updates.GRIPS) _ctx.GRIPS_BY_ID = byId(_ctx.GRIPS);
  if (updates.LASERS) _ctx.LASERS_BY_ID = byId(_ctx.LASERS);
  if (updates.LIGHTS) _ctx.LIGHTS_BY_ID = byId(_ctx.LIGHTS);
  if (updates.AMMO) _ctx.AMMO_BY_ID = byId(_ctx.AMMO);
  if (updates.ERGOS) _ctx.ERGOS_BY_ID = byId(_ctx.ERGOS);
}


// ── CORE FUNCTION ─────────────────────────────────────────────────────────────

// Magazine fields that modify handling. A bare weapon keeps its default
// magazine's capacity and reload but none of these.
const MAG_HANDLING_FIELDS = new Set(['adsTimeTierShift', 'adsMoveSpeedTierShift',
  'sprintRecoveryTierShift', 'deployTimeTierShift', 'movingAdsSpreadTierMod', 'weaponSwayMult']);

/**
 * The weapon with no attachment modifiers: no sight or barrel, the default
 * ammunition, and the default magazine without its handling shifts. The default
 * loadout's other slots are already neutral. This is the attachment effects
 * baseline, so default sights, barrels and magazines show their own effects.
 */
export function applyBareWeapon(w, defaultAtts) {
  return applyAttachments(w, { ...defaultAtts, sight: 'none', barrel: 'none' }, { neutralMagazine: true });
}

/**
 * Each selected attachment's own effect, for the attachment effects breakdown:
 * the bare weapon with only that attachment added. A choice that depends on
 * another selection (normalization would drop it on its own) is measured by
 * removing it from the full build instead. Returns [{ slot, mode, record, build, base }];
 * the contribution to a stat is stat(build) - stat(base).
 */
export function attachmentContributions(w, atts, defaultAtts) {
  if (!w || !atts) return [];
  atts = normalizeAttachments(atts, w, _ctx);
  // The selected fire mode travels with every measurement, so an effect that
  // only semi-automatic fire carries shows as that attachment's own.
  const modeAtts = atts.fireMode ? { fireMode: atts.fireMode } : {};
  const bareAtts = { ...defaultAtts, ...modeAtts, sight: 'none', barrel: 'none' };
  const bare = applyBareWeapon(w, { ...defaultAtts, ...modeAtts });
  const full = applyAttachments(w, atts);
  const picks = [];
  if (atts.sight && atts.sight !== 'none') picks.push(['sight', { sight: atts.sight }, { sight: 'none' }]);
  for (const slot of ['muzzle', 'barrel', 'ergo']) {
    if (atts[slot] && atts[slot] !== 'none') picks.push([slot, { [slot]: atts[slot] }, { [slot]: 'none' }]);
  }
  if (atts.ammo && atts.ammo !== defaultAtts.ammo) picks.push(['ammo', { ammo: atts.ammo }, { ammo: defaultAtts.ammo }]);
  if (atts.rail) picks.push([atts.rail.type, { rail: atts.rail }, { rail: null }]);
  for (const slot of ['grip', 'laser', 'light']) {
    if (atts[slot] && atts[slot] !== 'none') picks.push([slot, { [slot]: atts[slot] }, { [slot]: 'none' }]);
  }
  const out = [];
  // The soldier class's signature weapon trait, measured on the bare weapon. It
  // is left out of the other rows' solo builds; `without` rows keep it on both sides.
  const { soldier, weaponTrait } = soldierEffects(atts.soldier, w.cls);
  if (weaponTrait) {
    out.push({ slot: 'class', mode: 'solo', record: weaponTrait,
      build: applyAttachments(w, { ...bareAtts, soldier }, { neutralMagazine: true }), base: bare });
  }
  for (const [slot, only, without] of picks) {
    const soloAtts = { ...bareAtts, ...only };
    const normalized = normalizeAttachments(soloAtts, w, _ctx);
    const kept = Object.entries(only).every(([k, v]) => JSON.stringify(normalized[k]) === JSON.stringify(v));
    const record = full._resolved[slot];
    out.push(kept
      ? { slot, mode: 'solo', record, build: applyAttachments(w, soloAtts, { neutralMagazine: true }), base: bare }
      : { slot, mode: 'without', record, build: full, base: applyAttachments(w, { ...atts, ...without }) });
  }
  // The magazine is always present: measure the selected one against the
  // default magazine without its handling shifts.
  if (atts.mag) {
    out.push({ slot: 'mag', mode: 'solo', record: full._resolved.mag, build: applyAttachments(w, { ...bareAtts, mag: atts.mag }), base: bare });
  }
  return out;
}

/**
 * Return a new weapon object with all attachment effects applied.
 * `w` is a raw weapon from weapons.json; `atts` is the selected attachment set.
 * `neutralMagazine` drops the selected magazine's handling fields.
 * Does NOT mutate `w`.
 */
export function applyAttachments(w, atts, { neutralMagazine = false } = {}) {
  if (!w || !atts) return w;
  atts = normalizeAttachments(atts, w, _ctx);
  const magRecord = mag => (neutralMagazine && mag
    ? Object.fromEntries(Object.entries(mag).filter(([field]) => !MAG_HANDLING_FIELDS.has(field)))
    : mag);

  const {
    MUZZLES, BARRELS, GRIPS, LASERS, AMMO, ERGOS, WEAPON_MAG, WEAPON_ERGO,
    SIGHTS_BY_ID, MUZZLES_BY_ID, BARRELS_BY_ID, GRIPS_BY_ID, LASERS_BY_ID, AMMO_BY_ID, ERGOS_BY_ID,
    RECOIL_MULT, HIP_SPREAD_TABLE, HIP_SPREAD_BASE_INDEX, HIP_SPREAD_BASE_INDEX_OVERRIDES,
    COLLATERAL_MULT_OVERRIDE, HIT_ZONES,
    MOVING_ACC_TIERS,
    ADS_SPD_TIERS, ADS_MOVE_TIERS,
    DRAW_TIME_TABLES,
  } = _ctx;

  // Sight categories carry only effects that are uniform across their optics.
  const sightData = SIGHTS_BY_ID[atts.sight] ?? null;
  const muzzleBase = MUZZLES_BY_ID[atts.muzzle] ?? MUZZLES[0];
  const muz = { ...muzzleBase, ...muzzleBase.weaponOverrides?.[w.id] };
  const barrelBase = BARRELS_BY_ID[atts.barrel] ?? BARRELS[0];
  // Per-weapon barrel maps (`<field>ByWeapon`) replace the shared value on the weapons they list.
  const bar = {
    ...barrelBase,
    adsTimeTierMod: barrelBase.adsTimeTierModByWeapon?.[w.id] ?? 0,
    hipSpreadTierMod: barrelBase.hipSpreadTierModByWeapon?.[w.id] ?? barrelBase.hipSpreadTierMod,
    adsRecoilTierMod: barrelBase.adsRecoilTierModByWeapon?.[w.id] ?? barrelBase.adsRecoilTierMod,
    hipRecoilTierMod: barrelBase.hipRecoilTierModByWeapon?.[w.id] ?? barrelBase.hipRecoilTierMod,
  };
  const velocityResolution = resolveBarrelVelocity({ barData: bar });
  const { grip: grp, laser: las, light: lit } = resolveMountAttachments(atts, w, _ctx);
  const ammoBase = AMMO_BY_ID[atts.ammo ?? 'standard'] ?? AMMO[0];
  const ammoType = { ...ammoBase, ..._ctx.WEAPON_AMMO?.[w.id]?.effectOverrides?.[ammoBase.id] };
  const projectile = _ctx.WEAPON_AMMO?.[w.id]?.projectileOverrides?.[ammoType.id];

  // ── Ergonomics (declared early — used in ADS recoil calc below) ──────────────
  const ergoBase = ERGOS_BY_ID[atts.ergo ?? 'none'] ?? ERGOS[0];
  const ergoData = { ...ergoBase, ...ergoBase.weaponOverrides?.[w.id] };
  // Effects an ergonomic carries only in semi-automatic fire (Match Trigger):
  // the selected mode decides, so Auto on the same weapon sees none of them.
  const semiActive = selectedFireMode(w, atts) === 'single'
    && (w.fireModes?.single?.mechanism ?? w.fireMode) === 'semi';
  const ergoSemi = semiActive ? ergoData.semiAuto ?? {} : {};
  const ergoAdsRecoilTierMod = (ergoData.adsRecoilTierMod ?? 0) + (ergoSemi.adsRecoilTierMod ?? 0);
  // Recoil smoothing comes from the muzzle; with no muzzle smoothing, an ergonomic
  // that binds a smoothing package supplies it (M44 Match Trigger, 2.1.2.0).
  const smoothing = {
    recoilDurationOverride: muz.recoilDurationOverride ?? ergoData.recoilDurationOverride,
    adsRecoilDecayMult: muz.adsRecoilDecayMult ?? ergoData.adsRecoilDecayMult,
    hipRecoilDecayMult: muz.hipRecoilDecayMult ?? ergoData.hipRecoilDecayMult,
  };

  // ── Soldier class ────────────────────────────────────────────────────────────
  // `atts.soldier` is the slot's class and training path. The signature weapon
  // trait applies on that class's own weapon type; one ladder step per stat.
  const { soldier, weaponTrait: classTrait, mountedRecoilTierMod } = soldierEffects(atts.soldier, w.cls);
  const swayPenalty = w.cls === 'Sniper Rifle' ? SNIPER_SWAY_PENALTY : 1;

  // ── ADS Recoil ──────────────────────────────────────────────────────────────
  // Tier formula: effectiveRecoilV = recoilV × ADSRecoilAmountMultiplier ^ (sum of tier mods)
  const totalAdsRecoilTierMod = (grp.adsRecoilTierMod ?? 0)
    + (muz.adsRecoilTierMod ?? 0)
    + (bar.adsRecoilTierMod ?? 0)
    + (ammoType.adsRecoilTierMod ?? 0)
    + ergoAdsRecoilTierMod;
  const totalHipRecoilTierMod = (grp.hipRecoilTierMod ?? 0)
    + (muz.hipRecoilTierMod ?? 0)
    + (bar.hipRecoilTierMod ?? 0)
    + (ammoType.hipRecoilTierMod ?? 0)
    + (ergoData.hipRecoilTierMod ?? 0)
    + (ergoSemi.hipRecoilTierMod ?? 0);
  const totalHipVarTierMod = (grp.hipRecoilVariationTierMod ?? 0)
    + (muz.hipRecoilVariationTierMod ?? 0)
    + (ergoData.hipRecoilVariationTierMod ?? 0);
  const mult = requireNumber(RECOIL_MULT[w.id], `${w.id} RECOIL_MULT`);
  const adsRecoilPerShot       = +(w.recoilV * Math.pow(mult, totalAdsRecoilTierMod)).toFixed(3);
  const adsRecoilReductionPct  = +(100 * (1 - Math.pow(mult, totalAdsRecoilTierMod))).toFixed(1);

  // ADS recoil variation tier ladder (same scheme as recoil amount):
  // effective = ADSRecoilDirectionVariation × ADSRecoilDirectionVariationMultiplier
  //             ^ (ADSRecoilDirectionVariationMultiplierExponent + sum of tier mods)
  // The multiplier and baked-in exponent are per-weapon (recoil.ads group).
  const totalAdsVarTierMod = (muz.adsRecoilVariationTierMod ?? 0)
    + (grp.adsRecoilVariationTierMod ?? 0)
    + (ergoData.adsRecoilVariationTierMod ?? 0);
  const adsVarGroup = baseRecoilGroup(w);
  const adsRecoilVariation = +(adsVarGroup.dirVar
    * Math.pow(adsVarGroup.dirVarMult, adsVarGroup.dirVarExp + totalAdsVarTierMod)).toFixed(3);

  // ── Display tags ─────────────────────────────────────────────────────────────
  // Sight is deliberately absent: it never changes the numbers the label sits above.
  const tags = [muz, bar, grp, las, lit].filter(a => a && a.id !== 'none').map(a => a.name);

  // ── ADS time ─────────────────────────────────────────────────────────────────
  const combinedAdsTimeTierMod = (grp.adsTimeTierMod ?? 0) + (bar.adsTimeTierMod ?? 0)
    + (classTrait?.adsTimeTierMod ?? 0);

  // ── Weapon sway ───────────────────────────────────────────────────────────────
  const selectedMag = magRecord(WEAPON_MAG[w.id]?.mags?.[atts.mag ?? WEAPON_MAG[w.id]?.def]);
  // A magazine that fires its own bullet (ELR-40 Single Shot): damage curve, hit zones,
  // collateral and drag come from that bullet, not from the weapon or the ammunition.
  const magProjectile = selectedMag?.projectileOverride;
  // Source amount factors for muzzle/magazine/grip effects, plus weapon-local barrel
  // and iron-sight factors. Optic categories carry no weapon sway; camera sway
  // is not modelled.
  const weaponSwayMult = (muz.weaponSwayMult ?? 1) * (selectedMag?.weaponSwayMult ?? 1)
    * (grp.weaponSwayMult ?? 1)
    * (barrelBase.weaponSwayMultByWeapon?.[w.id] ?? 1)
    * (sightData?.weaponSwayMultByWeapon?.[w.id] ?? 1)
    * swayPenalty * (classTrait?.weaponSwayMult ?? 1);

  // ── Hip spread tier shift ─────────────────────────────────────────────────────
  // Catalog shifts have the opposite sign to Frosty's source index modifiers.
  // Keep source row order: shotgun ammunition crosses into a separate range.
  const hipSpreadTierMod = (muz.hipSpreadTierMod ?? 0)
    + (bar.hipSpreadTierMod ?? 0)
    + (las.hipSpreadTierMod ?? 0)
    + (grp.hipSpreadTierMod ?? 0)
    + (ammoType.hipSpreadTierMod ?? 0)
    + (ergoData.hipSpreadTierMod ?? 0)
    + (classTrait?.hipSpreadTierMod ?? 0);
  const hipBaseIndex = HIP_SPREAD_BASE_INDEX_OVERRIDES[w.id] ?? HIP_SPREAD_BASE_INDEX[w.id];
  const hipRow = Number.isInteger(hipBaseIndex)
    ? HIP_SPREAD_TABLE[Math.max(0, Math.min(HIP_SPREAD_TABLE.length - 1, hipBaseIndex - hipSpreadTierMod))]
    : null;
  let spreadOverride = null;
  if (hipRow && w.spread) {
    spreadOverride = { ...w.spread };
    for (const key of ['hipStand', 'hipMove']) {
      if (w.spread[key]) spreadOverride[key] = [hipRow[key], w.spread[key][1]];
    }
  }

  // ── Spread per shot ───────────────────────────────────────────────────────────
  // Heavy-type barrel modifiers target ADS. Hip spread keeps its own parameters.
  const spreadIncMult = (bar.adsSpreadIncMult ?? 1) * (ergoSemi.spreadIncMult ?? 1);
  const hipSpreadIncMult = (lit?.hipSpreadIncMult ?? 1) * (las.hipSpreadIncMult ?? 1) * (ergoSemi.spreadIncMult ?? 1);
  const spreadDynBase = w.spreadDyn
    ? { ...w.spreadDyn,
      ads: { ...w.spreadDyn.ads, ...ammoType.adsSpreadDynOverride, ...ergoData.adsSpreadDynOverride },
      hip: { ...w.spreadDyn.hip, ...ergoData.hipSpreadDynOverride },
    }
    : w.spreadDyn;
  const adsSpreadInc = ergoData.adsSpreadDynOverride?.inc ?? ammoType.adsSpreadDynOverride?.inc ?? w.recoilIncAds;
  const spreadDynOverride = (spreadIncMult === 1 && hipSpreadIncMult === 1) || !spreadDynBase
    ? spreadDynBase
    : Object.fromEntries(Object.entries(spreadDynBase).map(([state, dyn]) => [
      state,
      dyn?.inc != null
        ? { ...dyn, inc: dyn.inc * (state === 'ads' ? spreadIncMult : hipSpreadIncMult) }
        : dyn,
    ]));

  // ── Headshot & limb multipliers ───────────────────────────────────────────────
  // Frosty per weapon and ammo (data/hit_zones.json): head and limb (arm/leg/abdomen).
  const ammoHit = resolveHitMultipliers(w.id, ammoType, { HIT_ZONES });
  const hsMult = magProjectile?.headshot ?? ammoHit.headshotMultiplier;
  const limbMult = magProjectile?.limb ?? ammoHit.limbMultiplier;

  // ── Ammo velocity ─────────────────────────────────────────────────────────────
  const ammoVelocity = resolveAmmoVelocity({
    baseVelocityMps: w.bulletVel,
    treatment: _ctx.WEAPON_AMMO?.[w.id]?.velocityTreatments?.[ammoType.id] ?? null,
  });
  const projectileVelocityMps = ammoVelocity.velocity != null && velocityResolution.multiplier != null
    ? ammoVelocity.velocity * velocityResolution.multiplier
    : null;

  // ── Spot-on-fire ranges ───────────────────────────────────────────────────────
  // Source factors reproduce the existing 54/150 m base-range model, including
  // suppressor + subsonic (150 * 0.14 * 0.4285714, approximately 9 m).
  // M45A1 and vz. 61 are subsonic by default (1.3.3.0): their WB files store
  // 27 / 64.285713 and the stat screen shows 27 m / 64 m (Frosty L4001, L4008).
  // The NSW4 Devgru_WB (2.1.2.0) stores the same pair; its default FMJ adds no spotting factor.
  // The M433, SGX, L110 and P18 stored 75 in-world from 2.1.1.0 to 2.1.2.5 (entry 17); 2.1.3.0 stores 54 again.
  // The Mk 1 Mod 0 MRGGS_WB (2.1.3.0) stores 100 in-world and 100 minimap; not seen in game.
  const [worldSpotBase, minimapSpotBase] = (w.id === 'm45a1' || w.id === 'vz61' || w.id === 'nsw4') ? [27, 64.285713]
    : w.id === 'mk1mod0' ? [100, 100]
    : [54, 150];
  const worldSpot = +(worldSpotBase * (muz.worldSpotMult ?? 1) * (bar.worldSpotMult ?? 1) * (ammoType.worldSpotMult ?? 1)).toFixed(6);
  const minimapSpot = +(minimapSpotBase * (muz.minimapSpotMult ?? 1) * (bar.minimapSpotMult ?? 1) * (ammoType.minimapSpotMult ?? 1)).toFixed(6);

  // ── Enemy health regeneration delay ───────────────────────────────────────────
  // Time before a hit enemy starts regenerating. The global baseline is the
  // source 5s in balance_tables plus the selected ammo's source delay addition.
  const healthRegenDelayS = _ctx.HEALTH_REGEN_DELAY_S + (ammoType.healthRegenDelayAddS ?? 0);

  // ── Ammo display ──────────────────────────────────────────────────────────────
  // Ammo always shows, default included — a shared image should never leave the
  // reader guessing whether Standard was a choice or just the slot being empty.
  // Display-only casing, mirroring attDisplayName in loadout.js — the overview
  // label would otherwise read "#01 BUCK" while the sidebar reads "#01 Buck".
  const ammoName = ammoType.id !== 'none' ? ammoType.name.replace(/\bBUCK\b/g, 'Buck') : null;
  const collateralMult = magProjectile?.collateralMult
    ? magProjectile.collateralMult[ammoType.id] ?? null
    : COLLATERAL_MULT_OVERRIDE[w.id]?.[ammoType.id]
      ?? ammoType.collateralMult?.[w.cls] ?? null;

  // ── Magazine stats ────────────────────────────────────────────────────────────
  const wm       = WEAPON_MAG[w.id] ?? null;
  const magId    = atts.mag ?? wm?.def ?? null;
  const magData  = magRecord(wm?.mags?.[magId]) ?? null;
  const magAdsTimeTierShift       = magData?.adsTimeTierShift       ?? 0;
  const magAdsMoveSpeedTierShift  = magData?.adsMoveSpeedTierShift  ?? 0;

  // ── Moving ADS spread ─────────────────────────────────────────────────────────
  // High-capacity belt boxes name this axis in their descriptions, so magazines
  // contribute alongside the grip, laser and barrel.
  const movingAdsSpreadTierMod = (grp.movingAdsSpreadTierMod ?? 0)
    + (las.movingAdsSpreadTierMod ?? 0)
    + (bar.movingAdsSpreadTierMod ?? 0)
    + (magData?.movingAdsSpreadTierMod ?? 0);
  const movingAdsBaseMin = w.spread?.adsMove?.[0];
  const movingAdsBaseTier = MOVING_ACC_TIERS.indexOf(movingAdsBaseMin);
  if (movingAdsSpreadTierMod !== 0 && movingAdsBaseTier >= 0) {
    const tier = Math.max(0, Math.min(
      MOVING_ACC_TIERS.length - 1, movingAdsBaseTier + movingAdsSpreadTierMod,
    ));
    spreadOverride = {
      ...(spreadOverride ?? w.spread),
      adsMove: [MOVING_ACC_TIERS[tier], w.spread.adsMove[1]],
    };
  }

  const magMag    = magData?.mag   ?? null;
  const reloadResolution = resolveReloadTiming({
    weaponTacRld: w.tacRld,
    weaponEmptyRld: w.emptyRld,
    magData,
    ergoData,
  });

  // ── Tier index resolution ─────────────────────────────────────────────────────
  // Tables and weapon bases use Frosty's source order: higher means faster.
  // Catalog magazine/movement shifts have the opposite sign; ADS tier mods do not.
  // Sum all contributions before clamping to the table's 0-based bounds.
  let _adsTimeMs = null, _sprintRecoveryMs = null, _adsMoveSpeedMult = null, _adsMoveIndex = null, _deployTimeMs = null, _undeployTimeMs = null;
  let _drawTimeResolution = null;
  if (wm?.defAds != null && wm?.defAms != null) {
    const adsIdx = Math.max(0, Math.min(ADS_SPD_TIERS.length - 1,
      wm.defAds - magAdsTimeTierShift + combinedAdsTimeTierMod));
    const amsIdx = Math.max(0, Math.min(ADS_MOVE_TIERS.length - 1,
      wm.defAms - magAdsMoveSpeedTierShift
      - (grp.adsMoveSpeedTierShift ?? 0)
      - (ammoType.adsMoveSpeedTierShift ?? 0)
      - (sightData?.adsMoveSpeedTierShift ?? 0)));
    _adsTimeMs       = ADS_SPD_TIERS[adsIdx];
    _adsMoveSpeedMult = ADS_MOVE_TIERS[amsIdx];
    _adsMoveIndex = amsIdx;
    const timingAttachments = [magData, grp, ergoData, bar, muz, las, lit, ammoType, classTrait];
    _drawTimeResolution = resolveDrawTime({
      weaponMag: wm,
      sprintRecoveryTierShift: timingAttachments.reduce(
        (sum, attachment) => sum + (attachment?.sprintRecoveryTierShift ?? 0), 0),
      deployTimeTierShift: timingAttachments.reduce(
        (sum, attachment) => sum + (attachment?.deployTimeTierShift ?? 0), 0),
      tables: DRAW_TIME_TABLES,
    });
    if (_drawTimeResolution.valid) {
      _sprintRecoveryMs = _drawTimeResolution.sprint.index.value;
      _deployTimeMs = _drawTimeResolution.deploy.index.value;
      _undeployTimeMs = _drawTimeResolution.undeploy.index.value;
    }
  }

  // ── Label ─────────────────────────────────────────────────────────────────────
  // Magazine likewise always shows; magData already resolves to the weapon's
  // default mag when no mag is selected, so this covers the stock case too.
  const magTags  = magData?.name ? [magData.name] : [];
  const ergoTags = ergoData.id !== 'none' ? [ergoData.name] : [];
  // The class goes last, as "Support: Fire Support", so it reads as one entry.
  const soldierCls = soldier && soldierClass(soldier.cls);
  const soldierTag = soldierCls ? `${soldierCls.name}: ${soldierCls.paths.find(p => p.id === soldier.path).name}` : null;
  const allTags  = [...tags, ...(ammoName ? [ammoName] : []), ...magTags, ...ergoTags, ...(soldierTag ? [soldierTag] : [])];
  const fireMode = ergoData.setsFireModeAuto ? 'auto'
    : ergoData.setsFireModeBurst ? 'burst'
      : w.fireMode;
  const burstRounds = ergoData.setsFireModeAuto ? undefined
    : ergoData.burstRounds ?? w.burstRounds;
  const burstBurstsPerMinute = ergoData.setsFireModeAuto ? undefined
    : ergoData.burstBurstsPerMinute ?? w.burstBurstsPerMinute;
  const burstRpm = ergoData.setsFireModeAuto ? undefined
    : ergoData.burstRpm ?? w.burstRpm;
  // A receiver that converts the weapon to full auto can also cycle it faster
  // than its stock rate: the VSSM fires 450 semi and 800 with the Folding Stock.
  const autoRpm = ergoData.setsFireModeAuto
    ? ergoData.autoRpm ?? w.autoRpm ?? null
    : null;
  const recoilOverride = w.recoil && (totalHipRecoilTierMod || totalHipVarTierMod || ergoData.recoilDurationAdd
    || smoothing.recoilDurationOverride != null || muz.recoilDecreaseTimeExponentAdd
    || ergoData.recoilDecreaseFactorOverride != null || ergoData.recoilDecreaseTimeExponentOverride != null
    || ergoSemi.recoilDecreaseFactorMult != null)
    ? Object.fromEntries(Object.entries(w.recoil).map(([state, group]) => [state, {
      ...group,
      ...(ergoData.recoilDecreaseFactorOverride != null || ergoSemi.recoilDecreaseFactorMult != null
        ? { decFactor: (ergoData.recoilDecreaseFactorOverride ?? group.decFactor) * (ergoSemi.recoilDecreaseFactorMult ?? 1) } : {}),
      ...((ergoData.recoilDecreaseTimeExponentOverride != null || muz.recoilDecreaseTimeExponentAdd)
        ? { decTimeExp: (ergoData.recoilDecreaseTimeExponentOverride ?? group.decTimeExp)
          + (muz.recoilDecreaseTimeExponentAdd ?? 0) } : {}),
      ...(state === 'hip' && totalHipRecoilTierMod
        ? { amountExp: (group.amountExp ?? 0) + totalHipRecoilTierMod } : {}),
      ...(state === 'hip' && totalHipVarTierMod
        ? { dirVarExp: (group.dirVarExp ?? 0) + totalHipVarTierMod } : {}),
      // Model choice: apply the Smooth override before the receiver's additive change.
      ...((group.duration != null && ergoData.recoilDurationAdd) || smoothing.recoilDurationOverride != null
        ? { duration: +Math.max(0, (smoothing.recoilDurationOverride ?? group.duration)
          + (ergoData.recoilDurationAdd ?? 0)).toFixed(6) } : {}),
    }]))
    : w.recoil;

  const modified = {
    ...w,
    ...(projectile ? { pellets: projectile.pellets, dmg: projectile.dmg } : {}),
    ...(magProjectile ? { dmg: magProjectile.dmg, _projectileRoute: magProjectile.route } : {}),
    _label:                  allTags.length ? `${w.name} (${allTags.join(' · ')})` : w.name,
    _adsRecoilReductionPct:  adsRecoilReductionPct,
    _adsSpreadDecayBoost:    muz.adsSpreadDecayBoost ?? 0,
    _adsSpreadFiringDecCoefMult:   bar.adsSpreadFiringDecCoefMult ?? 1,
    _adsSpreadFiringDecOffsetMult: bar.adsSpreadFiringDecOffsetMult ?? 1,
    _adsSpreadNotFiringDecOffsetMult: bar.adsSpreadNotFiringDecOffsetMult ?? 1,
    _adsRecoilDecayMult:     smoothing.adsRecoilDecayMult ?? 1,
    _hipRecoilDecayMult:     smoothing.hipRecoilDecayMult ?? 1,
    _hipSpreadFiringDecCoefMult: (lit?.hipSpreadFiringDecCoefMult ?? 1) * (las.hipSpreadFiringDecCoefMult ?? 1),
    _hipSpreadFiringDecOffsetMult: (lit?.hipSpreadFiringDecOffsetMult ?? 1) * (las.hipSpreadFiringDecOffsetMult ?? 1),
    _hipSpreadNotFiringDecOffsetMult: (lit?.hipSpreadNotFiringDecOffsetMult ?? 1) * (las.hipSpreadNotFiringDecOffsetMult ?? 1),
    _worldSpot:              worldSpot,
    _minimapSpot:            minimapSpot,
    _weaponSwayMult:         weaponSwayMult,
    // The class factors inside `_weaponSwayMult`, so a breakdown can show them apart.
    _swayPenalty:            swayPenalty,
    _classSwayMult:          classTrait?.weaponSwayMult ?? 1,
    _classTrait:             classTrait,
    _mountedRecoilTierMod:   mountedRecoilTierMod,
    _visualRecoil:           ergoData.visualRecoil ?? 0,
    _laserVisible:           las.laserVisible ?? null,
    // Effective per-slot records, for the attachment effects breakdown.
    _resolved: { sight: sightData, muzzle: muz, barrel: bar, grip: grp, laser: las, light: lit,
      ammo: ammoType, mag: magData ? { ...magData, id: magId } : null, ergo: ergoData },
    // Yes/no capabilities (e.g. Fire while Sprinting) keyed by display label.
    _utilities:              Object.assign({}, ...[sightData, muz, bar, grp, las, lit, magData, ergoData]
      .map(att => att?.utilities)),
    _movingAdsSpreadTierMod: movingAdsSpreadTierMod,
    _adsTimeTierMod:         combinedAdsTimeTierMod,
    _adsTimeMs, _sprintRecoveryMs, _adsMoveSpeedMult, _adsMoveIndex, _deployTimeMs, _undeployTimeMs,
    _hsMult:                 hsMult,
    _limbMult:               limbMult,
    _collateralMult:         collateralMult,
    _hipSpreadTierMod:       hipSpreadTierMod,
    _healthRegenDelayS:      healthRegenDelayS,
    rpm:         fireMode === 'auto' && autoRpm ? autoRpm
      : fireMode === 'burst' && burstRpm ? burstRpm : w.rpm,
    autoRpm,
    fireMode,
    burstRounds,
    burstBurstsPerMinute,
    burstRpm,
    spread:      spreadOverride ?? w.spread,
    spreadDyn:   spreadDynOverride,
    recoil:      recoilOverride,
    recoilV:     adsRecoilPerShot,
    recoilVar:   adsRecoilVariation,
    recoilIncAds: adsSpreadInc != null
      ? adsSpreadInc * spreadIncMult
      : null,
    _projectileVelocityMps: projectileVelocityMps,
    bulletVel: projectileVelocityMps != null
      ? floorStatDisplay(projectileVelocityMps)
      : null,
    deployT: millisecondsToSeconds(_deployTimeMs),
    undeployT: millisecondsToSeconds(_undeployTimeMs),
    mag:    magMag ?? w.mag,
    tacRld: reloadResolution.tacRld,
    emptyRld: reloadResolution.emptyRld ?? null,
  };
  return applySelectedFireMode(modified, w, atts);
}


// ── DEPLOYED STATE ────────────────────────────────────────────────────────────

/**
 * The build with its bipod or grip pod deployed (the Mounted stance). The grip's
 * `deployed` block (default on the catalog entry, replaced per weapon through
 * `frostyModifiers[weaponId].deployed`) carries the source packages that the
 * `BenefittingFromBipod` condition binds in each gun-sway file:
 *   recoilTierMod   exponent tiers added to ADS and hip recoil amount (+10 bipod,
 *                   +8 grip pod, +30 bolt-action bipod); the −4 / −5 variation
 *                   tiers are not applied: the 23 Oct 2026 PSR clips show no rise
 *                   in horizontal variation when deployed.
 *   adsSpreadK      ADS bloom scale k: per-shot increase and both recovery offsets
 *                   × k, firing recovery coefficient × k^−1.5 (the Light-barrel
 *                   rule; 1/3 for `GBM_Increase_ADS_xx_BTM_Bipod`). Weapons that
 *                   bind no bloom replacement keep k = 1 (bug 25 and the DMRs).
 *   hipSpreadTierMod hip spread table shift in the catalog sign (−2 = two source
 *                   steps better, `GDM_Array_HipDispersion_BTM_P20`).
 * Mounting without a bipod or grip pod changes nothing (the plain mounted
 * modifiers are identity operands), so the build is returned as is, unless the
 * soldier's training path adds mounted recoil tiers (`_mountedRecoilTierMod`:
 * Steady Aim's `GRM_MountedPlus*` +3 amount; its −2 variation tiers are left
 * out like the bipod's). Those apply with or without a bipod. Measured on
 * the M277 and PSR, 23 Oct 2026 (reference-data/provenance/
 * deployed-recoil-measurement-2026-10-23.md). Does NOT mutate `build`.
 */
export function applyDeployedState(build) {
  const deployed = build?._resolved?.grip?.deployed ?? null;
  const perkTier = build?._mountedRecoilTierMod ?? 0;
  if ((!deployed && !perkTier) || build._deployed) return build;
  const { RECOIL_MULT, HIP_SPREAD_TABLE, HIP_SPREAD_BASE_INDEX, HIP_SPREAD_BASE_INDEX_OVERRIDES } = _ctx;
  const tier = (deployed?.recoilTierMod ?? 0) + perkTier;
  const k = deployed?.adsSpreadK ?? 1;
  const hipStep = deployed?.hipSpreadTierMod ?? 0;
  const mult = requireNumber(RECOIL_MULT[build.id], `${build.id} RECOIL_MULT`);
  const recoil = build.recoil && tier
    ? Object.fromEntries(Object.entries(build.recoil).map(([state, group]) => [state,
      { ...group, amountExp: (group.amountExp ?? 0) + tier }]))
    : build.recoil;
  let spread = build.spread;
  const hipBaseIndex = HIP_SPREAD_BASE_INDEX_OVERRIDES[build.id] ?? HIP_SPREAD_BASE_INDEX[build.id];
  if (hipStep && Number.isInteger(hipBaseIndex) && build.spread) {
    const row = HIP_SPREAD_TABLE[Math.max(0, Math.min(HIP_SPREAD_TABLE.length - 1,
      hipBaseIndex - (build._hipSpreadTierMod ?? 0) - hipStep))];
    spread = { ...build.spread };
    for (const key of ['hipStand', 'hipMove']) {
      if (build.spread[key]) spread[key] = [row[key], build.spread[key][1]];
    }
  }
  return {
    ...build,
    _deployed: true,
    recoil,
    recoilV: +(build.recoilV * Math.pow(mult, tier)).toFixed(3),
    recoilIncAds: build.recoilIncAds != null ? build.recoilIncAds * k : build.recoilIncAds,
    _adsSpreadFiringDecCoefMult: (build._adsSpreadFiringDecCoefMult ?? 1) * Math.pow(k, -1.5),
    _adsSpreadFiringDecOffsetMult: (build._adsSpreadFiringDecOffsetMult ?? 1) * k,
    _adsSpreadNotFiringDecOffsetMult: (build._adsSpreadNotFiringDecOffsetMult ?? 1) * k,
    spread,
  };
}

/** True when the build carries a bipod or grip pod that the Mounted stance deploys. */
export function hasDeployable(build) {
  return Boolean(build?._resolved?.grip?.deployed);
}


// ── UTILITY ───────────────────────────────────────────────────────────────────

/** Returns the weapon's display label (includes attachment names if applied). */
export function wLabel(w) {
  return (w && w._label) ? w._label : (w ? w.name : '');
}
