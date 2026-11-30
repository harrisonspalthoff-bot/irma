// Acceptance A9, defects 1, 2, 5 and 7 (audit 06_acceptance.md, 2026-11-28).
// Exhaustive, deterministic sweeps of configuredRun(): every preset and a grid of plants that are not
// already over capacity, every template scope level 2 to 7 plus the OT-only ladder, every recovery
// band and every detection timing. These would have caught the new-cash-cost reversals reported by
// the acceptance verifier (for example small preset, 1 day: IT to OT $203 vs OT $0).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {configuredRun,cappedPenaltyExposure} from '../src/v5/configuredRun.js';
import {EXAMPLE_PLANTS as plantProfiles} from '../src/v5/plantProfiles.js';
import {OT_ONLY_PROPAGATION_LEVELS} from '../src/v5/propagationLevels.js';

const ref = JSON.parse(fs.readFileSync(new URL('../src/v5/v5_compact_reference.json', import.meta.url), 'utf8'));
const BANDS = ['DAY', 'WEEK', 'MONTH', 'QUARTER'], TIMINGS = ['early', 'during', 'outage', 'later'];
const LEVELS = [2, 3, 4, 5, 6, 7];
const TOL = 0.5;
const run = (plant, pathId, level, band, extra = {}) => configuredRun({assets: ref.assets, dependencies: ref.dependencies, levels: ref.levels,
  pathId, level, band, timing: 'outage', plant, fallbacks: {}, scenarioKey: 'monotone', ...extra});
const METRICS = {
  incrementalCashUsd: r => r.incrementalCashUsd ?? 0,
  downtimeHours: r => r.downtimeHours,
  ordersBehindPeak: r => r.ordersBehindPeak,
  backToNormalElapsedDays: r => (r.backToNormalElapsedDays === null ? Infinity : r.backToNormalElapsedDays)
};

const plants = [];
for (const k of Object.keys(plantProfiles)) plants.push([k, plantProfiles[k].inputs]);
for (const orders of [5, 25]) for (const spare of [10, 50, 100]) for (const capacity of [300, 2500]) for (const calendar of ['5:1', '7:3'])
  if (orders * 10 <= capacity) plants.push([`orders ${orders} spare ${spare} capacity ${capacity} ${calendar}`, {...plantProfiles.medium.inputs, orders, spare, capacity, calendar}]);

// Violation rules. A smaller value for the worse case is a violation, except for new cash cost when the
// worse case leaves more output unrecovered at the one-year horizon (that output moves to profit lost,
// a unit is either recovered and priced or lost, never both) and its queue does not clear in the horizon.
const found = {}, compared = {}, horizon = [];
function check(kind, tag, a, b) {
  for (const [m, f] of Object.entries(METRICS)) {
    const key = kind + ':' + m; compared[key] = (compared[key] ?? 0) + 1;
    if (f(b) >= f(a) - TOL) continue;
    if (m === 'incrementalCashUsd' && b.lostUnits > a.lostUnits && b.backToNormalElapsedDays === null) { horizon.push(tag); continue; }
    (found[key] ??= []).push(`${tag}: ${f(a)} -> ${f(b)}`);
  }
}
for (const [name, p] of plants) {
  const runs = {};
  for (const lv of LEVELS) for (const b of BANDS) runs[lv + b] = run(p, 'TEMPLATE_LEVEL', lv, b).comparison;
  for (const b of BANDS) runs['OT' + b] = run(p, 'OT_SEVERE', 6, b).comparison;
  for (const L of [...LEVELS.map(String), 'OT']) for (const b of BANDS) {
    const c = runs[L + b];
    for (let i = 1; i < 4; i++) check('timing', `${name} ${L} ${b} ${TIMINGS[i - 1]}->${TIMINGS[i]}`, c[i - 1], c[i]);
    for (let k = 1; k < 4 && b === BANDS[0]; k++) for (let i = 0; i < 4; i++)
      check('band', `${name} ${L} ${TIMINGS[i]} ${BANDS[k - 1]}->${BANDS[k]}`, runs[L + BANDS[k - 1]][i], runs[L + BANDS[k]][i]);
  }
  for (const b of BANDS) for (let i = 0; i < 4; i++) for (let k = 1; k < LEVELS.length; k++)
    check('severity', `${name} ${b} ${TIMINGS[i]} L${LEVELS[k - 1]}->L${LEVELS[k]}`, runs[LEVELS[k - 1] + b][i], runs[LEVELS[k] + b][i]);
}
const none = key => assert.equal((found[key] ?? []).length, 0, `${key}: ${(found[key] ?? []).length} of ${compared[key]}\n` + (found[key] ?? []).slice(0, 5).join('\n'));

for (const kind of ['timing', 'severity', 'band']) for (const m of Object.keys(METRICS))
  test(`configuredRun ${kind} sweep: ${m} never falls for a later, more severe or longer incident (${plants.length} plants)`, () => {
    assert.ok(compared[kind + ':' + m] > 0); none(kind + ':' + m);
  });
test('configuredRun sweep: horizon exceptions are rare and always move output to profit lost', () => {
  // Every exception was already checked to carry more lost units and no queue clear within a year.
  // Only a 1 to 3 month restoration on a plant with little spare capacity can leave the queue open
  // at the horizon (here: 80 units a day of recovery capacity on one shift).
  assert.ok(horizon.length <= 0.02 * compared['timing:incrementalCashUsd'], `${horizon.length} exceptions: ${horizon.slice(0, 3).join('; ')}`);
  assert.ok(horizon.every(t => t.includes('QUARTER')), horizon.filter(t => !t.includes('QUARTER')).slice(0, 3).join('; '));
});

test('verifier repros (A9): new cash cost no longer runs backwards', () => {
  const tpl = {scopeLadder: 'template'};
  const small = plantProfiles.small.inputs, large = plantProfiles.large.inputs, medium = plantProfiles.medium.inputs;
  // Small, 1 day: IT to OT $203 vs OT (template level 6) $0.
  assert.ok(run(small, 'OT_SEVERE', 6, 'DAY', tpl).incrementalCashUsd >= run(small, 'IT_TO_OT', 5, 'DAY').incrementalCashUsd);
  // Large, level 6, 90 days: during $525,192 vs at outage $522,672.
  const l = run(large, 'OT_SEVERE', 6, 'QUARTER', tpl).comparison;
  assert.ok(l[2].incrementalCashUsd >= l[1].incrementalCashUsd, `${l[1].incrementalCashUsd} -> ${l[2].incrementalCashUsd}`);
  // Small, level 6, 30 days: during $2,638 vs at outage $2,435.
  const s = run(small, 'OT_SEVERE', 6, 'MONTH', tpl).comparison;
  assert.ok(s[2].incrementalCashUsd >= s[1].incrementalCashUsd);
  // Medium, level 6: the robot cell is down after the rest restarts. Catch-up now runs on the
  // machines that can run during that partial output (5 of 7 machines: 300 x 5/7 + 60 x 5/7 units).
  const m = run(medium, 'OT_SEVERE', 6, 'MONTH', tpl);
  assert.ok(m.detail.rolling.rows.some(r => r.constrained && Math.abs(r.availableCapacityUnits - 360 * 5 / 7) < 0.01));
});

test('overloaded plants: more catch-up capacity never adds late orders or lost profit; no overtime that recovers nothing', () => {
  const bad = [];
  for (const orders of [30, 35, 40, 50, 100]) for (const [pathId, level] of [['IT_ONLY', 2], ['IT_TO_OT', 5], ['OT_SEVERE', 6]]) for (const band of BANDS) {
    let prev = null;
    for (const spare of [0, 10, 20, 30, 50, 100]) {
      const r = run({...plantProfiles.medium.inputs, orders, spare}, pathId, level, band);
      const tag = `orders ${orders} ${pathId} ${band} spare ${spare}`;
      if (prev && r.ordersBehindPeak > prev.ordersBehindPeak + TOL) bad.push(`${tag}: late ${prev.ordersBehindPeak} -> ${r.ordersBehindPeak}`);
      if (prev && (r.lostContributionUsd ?? 0) > (prev.lostContributionUsd ?? 0) + 1) bad.push(`${tag}: lost ${prev.lostContributionUsd} -> ${r.lostContributionUsd}`);
      if (r.baselineAlreadyBehind && r.incrementalCashUsd !== 0) bad.push(`${tag}: cash ${r.incrementalCashUsd} on an already-behind plant`);
      if (r.recoveryWorkloadUnits === 0 && r.incrementalCashUsd > 0) bad.push(`${tag}: cash with no recovered workload`);
      // A unit is either recovered later or lost: delayed + lost = margin x every unit that fell behind.
      const rows = r.detail.rolling.rows; let increases = 0;
      for (let i = 0; i < rows.length; i++) increases += Math.max(0, rows[i].incrementalBacklogUnits - (i ? rows[i - 1].incrementalBacklogUnits : 0));
      if (Math.abs(r.contributionDelayedUsd + r.lostContributionUsd - increases * 50) > 1) bad.push(`${tag}: delayed ${r.contributionDelayedUsd} + lost ${r.lostContributionUsd} != ${increases * 50}`);
      if (r.baselineAlreadyBehind && r.contributionDelayedUsd !== 0) bad.push(`${tag}: delayed profit on an already-behind plant`);
      prev = r;
    }
  }
  assert.equal(bad.length, 0, bad.slice(0, 8).join('\n'));
  // Verifier repro: custom orders 50, IT to OT, 30 days: was $228,635 cash with 0 recovered units and
  // spare 0/20/50 gave 724/874/1,099 late orders.
  const late = [0, 20, 50].map(spare => run({...plantProfiles.medium.inputs, orders: 50, spare}, 'IT_TO_OT', 5, 'MONTH'));
  assert.ok(late.every(r => r.ordersBehindPeak === late[0].ordersBehindPeak && r.incrementalCashUsd === 0 && r.baselineAlreadyBehind && r.contributionDelayedUsd === 0));
  assert.equal(late[1].committedCatchupUnitsPerDay, 60);assert.equal(late[1].recoveryHeadroomUnitsPerDay, 0);
});

test('OT-only incident: business IT stays up, cells stop, controller verification drives the tail (A1)', () => {
  const medium = plantProfiles.medium.inputs;
  const ot = run(medium, 'OT_SEVERE', 6, 'MONTH'), itot = run(medium, 'IT_TO_OT', 5, 'MONTH');
  const tpl = run(medium, 'OT_SEVERE', 6, 'MONTH', {scopeLadder: 'template'});
  assert.equal(ot.scopeLadder, 'ot-only');assert.equal(ot.businessItAffected, false);
  assert.equal(tpl.scopeLadder, 'template');assert.equal(tpl.businessItAffected, true);assert.equal(tpl.selected.scopeLevel, 6);
  const state = id => ot.floorStates.find(s => s.asset_id === id).state;
  for (const id of ['WS', 'IDP', 'EMAIL', 'ERP', 'CUI', 'CAM', 'MES', 'QMS', 'SHIP']) assert.equal(state(id), 'OK', id);
  assert.equal(state('PLC_R'), 'DIRECT');assert.equal(state('DNC'), 'DIRECT');assert.equal(state('FW'), 'CONTAINED');
  assert.equal(state('HMC1'), 'STOPPED');
  for (const t of ot.comparison) { assert.equal(t.shippingReadyHour, 0, 'shipping documents come from ERP, which is up');assert.equal(t.businessItAffected, false); }
  // The robot cell waits for controller verification (R + 216 h + 2 h restart); the rest restarts with DNC.
  assert.equal(ot.restartHour, 720 + 216 + 2);assert.ok(ot.restartHour > itot.restartHour);
  // Early warning stops at the controller: only the robot cell is down; during adds the isolation.
  const [early, during, outage] = ot.comparison;
  assert.deepEqual([early.scopeLevel, during.scopeLevel, outage.scopeLevel], [0, 1, 2]);
  assert.ok(early.downtimeHours < during.downtimeHours && during.downtimeHours < outage.downtimeHours, ot.comparison.map(c => c.downtimeHours).join(' / '));
  assert.ok(early.downtimeHours > 0 && early.zeroOutputHours === 0, 'early: partial output, the rest of the plant runs');
  // Differs in kind from IT to OT: orders never wait for ERP shipping documents.
  assert.ok(itot.selected.shippingReadyHour > 0);
  assert.equal(ot.ordersBehindPeak, ot.productionOrdersBehindPeak);
  // Fallbacks act on the OT path: resident programs bypass DNC, paper travelers bypass the isolation.
  const resident = run(medium, 'OT_SEVERE', 6, 'MONTH', {fallbacks: {resident: true}});
  assert.ok(resident.downtimeHours < ot.downtimeHours);
  assert.equal(OT_ONLY_PROPAGATION_LEVELS.every(l => !l.declared_down.some(id => ['WS', 'IDP', 'EMAIL', 'ERP', 'CUI'].includes(id))), true);
  // IT only, IT to OT and OT all differ at every band.
  for (const band of BANDS) {
    const key = r => r.downtimeHours + '|' + r.ordersBehindPeak + '|' + r.businessItAffected;
    const k = [run(medium, 'IT_ONLY', 2, band), run(medium, 'IT_TO_OT', 5, band), run(medium, 'OT_SEVERE', 6, band)].map(key);
    assert.equal(new Set(k).size, 3, band + ': ' + k.join(' ; '));
  }
});

test('penalty cap: per-order exposure never exceeds the stated share of order value (defect 7)', () => {
  const medium = plantProfiles.medium.inputs;
  const at = (plant) => run({...medium, penaltyPerOrderDay: 50, ...plant}, 'IT_TO_OT', 5, 'MONTH');
  const r = at({});
  assert.equal(r.penaltyCapPct, 100);assert.equal(r.penaltyCapUsdPerOrder, 1000);assert.equal(r.penaltyCapBinding, true);
  assert.ok(r.penaltyExposureUsd < r.penaltyExposureUncappedUsd);
  // Bound: every order that is ever late at most once x its cap.
  const h = r.detail.fulfillment.history; let late = 0;
  for (let i = 0; i < h.length; i++) late += Math.max(0, h[i].incrementalPending - (i ? h[i - 1].incrementalPending : 0));
  const lateOrders = late / medium.size;
  assert.ok(r.penaltyExposureUsd <= lateOrders * 1000 + 0.01, `${r.penaltyExposureUsd} vs ${lateOrders} orders`);
  assert.equal(at({penaltyCapPct: 100000}).penaltyExposureUsd, r.penaltyExposureUncappedUsd, 'a cap that never binds gives the uncapped figure');
  assert.ok(at({penaltyCapPct: 50}).penaltyExposureUsd < r.penaltyExposureUsd);
  assert.ok(at({penaltyPerOrderDay: 80}).penaltyExposureUsd >= r.penaltyExposureUsd, 'monotone in the rate');
  const noValue = at({orderValue: 0});
  assert.equal(noValue.penaltyCapUsdPerOrder, null);assert.equal(noValue.penaltyExposureUsd, noValue.penaltyExposureUncappedUsd);
  assert.equal(run(medium, 'IT_TO_OT', 5, 'MONTH').penaltyExposureUsd, null, 'still opt-in');
  // Layer-cake helper: 2 orders late for 3 days and 1 more order late for 1 day, 10 units per order.
  assert.equal(cappedPenaltyExposure([30, 20, 20], 10, 100, null), 700);
  assert.equal(cappedPenaltyExposure([30, 20, 20], 10, 100, 250), 2 * 250 + 1 * 100);
  assert.equal(cappedPenaltyExposure([0, 0], 10, 100, 250), 0);
});
