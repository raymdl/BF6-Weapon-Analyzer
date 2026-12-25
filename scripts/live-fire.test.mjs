import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyAttachments, setAttachmentContext } from '../sim/applyAttachments.js';
import { resetAttsForWeapon } from '../sim/loadout.js';
import { setSimContext, simulateSpread, genRecoilPts, spreadBounds } from '../sim/core.js';
import { createLiveFire, triggerModeFor } from '../sim/live-fire.js';
import { hipfireDegreesPerCount, cmPer360, adsSensitivityRatio, degreesPerCount } from '../sim/sensitivity.js';

const read = name => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url)));
const weapons = read('weapons');
const data = { ...read('attachments'), ...read('ammo') };
setAttachmentContext({ ...data, ...read('balance_tables'), HIT_ZONES: read('hit_zones') });
const weapon = id => weapons.find(w => w.id === id);
const defaults = w => {
  const atts = {};
  resetAttsForWeapon(atts, w, data);
  return atts;
};
const build = id => applyAttachments(weapon(id), defaults(weapon(id)));

/**
 * Hold the trigger from t = 0 and advance in uneven frames until `shots` have
 * fired. A burst weapon needs a press per burst, so it is tapped every frame.
 */
function heldRun(w, seed, shots, aimState) {
  setSimContext({ aimState, stanceState: 'stand' });
  const live = createLiveFire(w, { seed, magazine: Infinity });
  live.setTrigger(true);
  let frame = 0;
  while (live.state.shots < shots && frame < 5000) {
    if (triggerModeFor(w) === 'burst') { live.setTrigger(false); live.setTrigger(true); }
    live.advance(0.0137 + (frame % 3) * 0.0041);
    frame++;
  }
  return live;
}

for (const [id, aimState] of [['m4a1', 'ads'], ['m16a4', 'ads'], ['m4a1', 'hip'], ['m4a1', 'ads']]) {
  test(`${id} ${aimState}: held trigger reproduces the batch recoil path and spread sequence`, () => {
    const w = build(id);
    const shots = 12;
    const seed = 7;
    const live = heldRun(w, seed, shots, aimState);
    const batchPts = genRecoilPts(w, seed, shots);
    const batchSpread = simulateSpread(w, shots);
    assert.equal(live.state.impacts.length, shots);
    live.state.impacts.forEach((impact, i) => {
      assert.ok(Math.abs(impact.recoil.x - batchPts[i].x) < 1e-6, `shot ${i + 1} recoil x ${impact.recoil.x} vs ${batchPts[i].x}`);
      assert.ok(Math.abs(impact.recoil.y - batchPts[i].y) < 1e-6, `shot ${i + 1} recoil y ${impact.recoil.y} vs ${batchPts[i].y}`);
      assert.ok(Math.abs(impact.spread - batchSpread[i]) < 1e-4, `shot ${i + 1} spread ${impact.spread} vs ${batchSpread[i]}`);
    });
  });
}

test('mouse movement shifts the view and the trigger modes gate shots', () => {
  setSimContext({ aimState: 'ads', stanceState: 'stand' });
  const auto = createLiveFire(build('m4a1'), { seed: 1, magazine: 3 });
  auto.advance(0.05, { x: 1, y: -2 });
  assert.ok(Math.abs(auto.view().x - 1) < 1e-9 && Math.abs(auto.view().y + 2) < 1e-9);
  assert.equal(auto.state.shots, 0);
  auto.setTrigger(true);
  auto.advance(1);
  assert.equal(auto.state.shots, 3, 'auto fire stops at an empty magazine');
  assert.equal(auto.state.ammo, 0);
  auto.reload();
  assert.equal(auto.state.impacts.length, 0, 'a reload clears the board');
  assert.equal(auto.state.ammo, 3);
  auto.setTrigger(false);
  auto.advance(1);
  assert.equal(auto.state.shots, 0, 'a released trigger fires nothing after a reload');

  const single = createLiveFire(build('m39emr'), { seed: 1 });
  assert.equal(triggerModeFor(single.state.weapon), 'single');
  single.setTrigger(true);
  single.advance(1);
  assert.equal(single.state.shots, 1, 'single fire needs a fresh press per shot');
  single.setTrigger(false);
  single.setTrigger(true);
  single.setTrigger(false);
  single.advance(0.5);
  assert.equal(single.state.shots, 2, 'a click shorter than a frame still fires');

  const burst = createLiveFire(build('m16a4'), { seed: 1 });
  assert.equal(triggerModeFor(burst.state.weapon), 'burst');
  burst.setTrigger(true);
  burst.setTrigger(false);
  burst.advance(1);
  assert.equal(burst.state.shots, burst.state.weapon.burstRounds, 'a tap fires one full burst');
  burst.setTrigger(true);
  burst.advance(2);
  assert.equal(burst.state.shots, 2 * burst.state.weapon.burstRounds, 'holding the trigger fires one burst, not more');
  const rounds = burst.state.weapon.burstRounds;
  assert.deepEqual(burst.state.impacts.map(p => p.continues),
    [false, ...Array(rounds - 1).fill(true), false, ...Array(rounds - 1).fill(true)],
    'the recoil string breaks between bursts and runs within one');
  assert.ok(auto.state.impacts.slice(1).every(p => p.continues), 'a held auto trigger is one string');
});

test('spread and recoil settle after the trigger is released', () => {
  setSimContext({ aimState: 'ads', stanceState: 'stand' });
  const w = build('m4a1');
  const live = createLiveFire(w, { seed: 3 });
  live.setTrigger(true);
  live.advance(0.5);
  assert.ok(live.currentSpread() > spreadBounds(w)[0]);
  live.setTrigger(false);
  live.advance(5);
  assert.ok(live.settled());
  assert.ok(Math.abs(live.currentSpread() - spreadBounds(w)[0]) < 1e-6);
});

test('aimed sensitivity follows the zoom ratio', () => {
  const hip = hipfireDegreesPerCount(20);
  assert.ok(Math.abs(cmPer360(hip, 800) - 360 / (hip * 800) * 2.54) < 1e-9);
  assert.ok(Math.abs(adsSensitivityRatio(103, 1, 133) - 1) < 1e-12, '1x aim equals hipfire');
  assert.ok(adsSensitivityRatio(103, 4, 133) < adsSensitivityRatio(103, 2, 133), 'more zoom turns slower');
  // 180-degree turns measured in game at 1,200 DPI, sensitivity 25, coefficient 178: about 25 cm at 4x, 19 to 20 cm at 3x
  const turn = magnification => cmPer360(degreesPerCount({ sens: 25, magnification }), 1200) / 2;
  assert.ok(Math.abs(turn(4) - 25) < 1.5 && Math.abs(turn(3) - 19.5) < 1.5, `${turn(3)} and ${turn(4)} cm`);
  assert.equal(degreesPerCount({ sens: 20, aim: 'hip', magnification: 4 }), hip);
  assert.ok(degreesPerCount({ sens: 20, aim: 'ads', hFovDeg: 103, magnification: 2.5 }) < hip);
});

test('hipfire cm/360 reproduces the in-game settings panel distances', () => {
  // Infantry Mouse Aim Sensitivity panel: cm for 800 / 1,600 / 3,200 DPI, printed to one decimal
  // (reference-data/provenance/ingame-mouse-sensitivity-2026-12-24.json and -2026-10-24.json).
  const panel = { 3: [151.9, 76.0, 38.0], 10: [58.1, 29.0, 14.5], 15: [40.3, 20.2, 10.1], 24: [26.0, 13.0, 6.5], 25: [25.0, 12.5, 6.3],
    40: [15.9, 8.0, 4.0], 55: [11.7, 5.8, 2.9], 60: [10.7, 5.4, 2.7], 100: [6.5, 3.2, 1.6] };
  for (const [sens, cms] of Object.entries(panel)) {
    const hip = hipfireDegreesPerCount(+sens);
    [800, 1600, 3200].forEach((dpi, i) => assert.equal(cmPer360(hip, dpi).toFixed(1), cms[i].toFixed(1), `${sens} at ${dpi} DPI`));
  }
});

test('mouse movement against the recoil consumes it, so a countered string settles on the aim point', () => {
  setSimContext({ aimState: 'ads', stanceState: 'stand' });
  const live = createLiveFire(build('m433'), { seed: 1, magazine: 10 });
  live.setTrigger(true);
  while (live.state.shots < 10) live.advance(1 / 120, { x: 0, y: -0.05 });
  live.setTrigger(false);
  assert.ok(live.state.recoil.y < 4, 'the pull-down removed recoil state, not only aim');
  live.advance(5);
  assert.ok(live.settled());
  assert.ok(Math.abs(live.view().y) < 0.05, `view settles on the aim point, got ${live.view().y}`);
});

test('a pellet load scatters its pellets inside the dispersion cone around each shell', () => {
  setSimContext({ aimState: 'ads', stanceState: 'stand' });
  const w = { ...build('m87a1'), pelletDispersion: 1 };
  assert.equal(w.pellets, 16);
  const live = createLiveFire(w, { seed: 3, magazine: 4 });
  for (let i = 0; i < 4; i++) { live.setTrigger(true); live.setTrigger(false); live.advance(1.5); }
  assert.equal(live.state.impacts.length, 4);
  for (const shell of live.state.impacts) {
    assert.equal(shell.pellets.length, 16);
    const radii = shell.pellets.map(p => Math.hypot(p.x - shell.x, p.y - shell.y));
    assert.ok(Math.max(...radii) <= 1 + 1e-9, 'no pellet leaves the cone');
    assert.ok(Math.max(...radii) > 0.5 && Math.min(...radii) < 0.5, 'pellets fill the cone, not its rim');
  }
  assert.equal(createLiveFire(build('m433'), { seed: 1 }).pelletDispersion(), 0);
  assert.throws(() => createLiveFire(build('m87a1'), { seed: 1 }), /pellet dispersion/, 'a pellet load without a dispersion angle is invalid data');
});
