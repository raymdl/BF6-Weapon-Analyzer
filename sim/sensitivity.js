/**
 * sim/sensitivity.js — Mouse input to view-angle conversion for the Firing Range.
 *
 * Hipfire yaw per mouse count is worked out from the game's own settings panel, its
 * "mouse movement distances for 360 degree rotation" at nine sensitivities from 3 to
 * 100 for 800, 1,600 and 3,200 DPI. All 54 distances reproduce to the displayed decimal
 * (reference-data/provenance/ingame-mouse-sensitivity-2026-12-24.json, with the fit).
 *
 * The aimed rule is a monitor-distance match: the coefficient is a share of half the
 * screen's height, so 178% is the side edge of a 16:9 screen. The rule is not stored in
 * the game's files. It fits rough ruler measurements of 180-degree turns in game at 1x,
 * 1.75x, 3x and 4x (same file, "aimedTurns"); higher zooms have not been measured.
 */

/** Degrees of yaw per mouse count for each step of in-game sensitivity, and the slider floor. The panel's
 *  rounding leaves 0.00173589 to 0.00173620; this is the middle. The floor is 4/3 of a step: the game
 *  stores a step as 0.00075 and adds 0.001. */
export const BF6_YAW_PER_SENS = 0.00173605;
export const BF6_YAW_OFFSET = BF6_YAW_PER_SENS * 4 / 3;
/** Battlefield's default Uniform Soldier Aiming coefficient, in percent. */
export const DEFAULT_ZOOM_COEFFICIENT = 178;

export const SENS_DEFAULTS = Object.freeze({ dpi: 800, sens: 25, coefficient: DEFAULT_ZOOM_COEFFICIENT });

const clampPositive = (value, fallback) => (Number.isFinite(value) && value > 0 ? value : fallback);

/** Hipfire degrees of view rotation per mouse count for an in-game sensitivity value. */
export function hipfireDegreesPerCount(sens) {
  return clampPositive(sens, SENS_DEFAULTS.sens) * BF6_YAW_PER_SENS + BF6_YAW_OFFSET;
}

/** Centimetres of mouse travel for one full hipfire turn. */
export function cmPer360(degreesPerCount, dpi) {
  return 360 / (degreesPerCount * clampPositive(dpi, SENS_DEFAULTS.dpi)) * 2.54;
}

/** Horizontal field of view seen through an optic that magnifies `magnification` times. */
export function zoomedFovDeg(hFovDeg, magnification) {
  const half = Math.tan(clampPositive(hFovDeg, 103) * Math.PI / 360) / clampPositive(magnification, 1);
  return 2 * Math.atan(half) * 180 / Math.PI;
}

/**
 * Aimed-to-hipfire sensitivity ratio under monitor-distance matching. `hFovDeg` is
 * horizontal at 16:9 and the coefficient counts from the vertical field, hence 9/16. A
 * coefficient of 0 degenerates to the plain zoom ratio of the two fields.
 */
export function adsSensitivityRatio(hFovDeg, magnification, coefficientPct = DEFAULT_ZOOM_COEFFICIENT) {
  const hip = clampPositive(hFovDeg, 103) * Math.PI / 360;
  const zoomed = zoomedFovDeg(hFovDeg, magnification) * Math.PI / 360;
  const c = Number.isFinite(coefficientPct) && coefficientPct > 0 ? coefficientPct / 100 * 9 / 16 : 0;
  if (c === 0) return Math.tan(zoomed) / Math.tan(hip);
  return Math.atan(c * Math.tan(zoomed)) / Math.atan(c * Math.tan(hip));
}

/**
 * Degrees of view rotation per mouse count for the current aim state. Hipfire
 * uses the yaw constant directly; ADS scales it by the monitor-distance ratio for
 * the optic magnification being looked through.
 */
export function degreesPerCount({ sens, aim = 'ads', hFovDeg = 103, magnification = 1, coefficientPct = DEFAULT_ZOOM_COEFFICIENT }) {
  const hip = hipfireDegreesPerCount(sens);
  if (aim !== 'ads') return hip;
  return hip * adsSensitivityRatio(hFovDeg, magnification, coefficientPct);
}
