// Stage A properties for the M2 configuredRun() path (the calculation behind
// every configured number in the UI). Same rules as tests/properties.test.mjs:
// seeded, deterministic, failures marked todo with a repro, never weakened.
// configuredRun costs about 7 ms per call, so this grid is smaller.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {configuredRun} from '../src/v5/configuredRun.js';

const ref = JSON.parse(fs.readFileSync(new URL('../src/v5/v5_compact_reference.json', import.meta.url), 'utf8'));
const LEVEL = {IT_ONLY: 2, IT_ONLY_DISCONNECT: 3, IT_TO_OT: 5, OT_SEVERE: 6, WORST_CASE: 7};
const BANDS = ['DAY', 'WEEK', 'MONTH', 'QUARTER'];
const SEED = 0x5EED0002, PLANTS = 250, UNIT_TOL = 0.01 + 1e-6;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rand = mulberry32(SEED);
const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
const pick = list => list[int(0, list.length - 1)];
const spareValues = [0, 5, 10, 20, 30, 50, 100];

function plant() {
  const orders = int(1, 200), size = int(1, 50);
  return {orders, size, capacity: Math.max(1, Math.round(orders * size * pick([0.6, 0.9, 1, 1.1, 1.25, 1.5, 2, 3]))),
    calendar: int(1, 7) + ':' + int(1, 3), spare: pick(spareValues), margin: int(0, 500), idle: int(0, 2000),
    orderValue: int(0, 5000), inventoryDays: int(0, 5), shippingHoldDays: int(0, 5), initialBacklogDays: pick([0, 0, 1, 3]),
    penaltyPerOrderDay: pick([0, 0, 50, 500]), alternateShare: pick([0, 0, 25]), recoveryDayCost: 0, releasedWorkDays: 2,
    technical: pick([0, 0, 5000]), scrap: 0, freight: pick([0, 0, 2000]), routeFamily: 'single'};
}
const run = (pathId, band, p, fallbacks) => configuredRun({assets: ref.assets, dependencies: ref.dependencies, levels: ref.levels,
  pathId, level: LEVEL[pathId], band, timing: 'outage', plant: p, fallbacks, scenarioKey: 'property'});
// Headline queue measure, counted from the incident start (P4). queueClearedWorkingDays counts from the
// return of normal output and is kept as a secondary figure; spare-capacity checks still use it.
const qdays = r => (r.queueCannotClear || r.queueClearedWorkingDays === null ? Infinity : r.queueClearedWorkingDays);
const qdaysHeadline = r => (r.queueCannotClear || r.backToNormalWorkingDays === null ? Infinity : r.backToNormalWorkingDays);

const found = {none: [], bandDowntime: [], bandOrders: [], bandQueue: [], spareQueue: [], cashIndependent: [], conservation: [], unavailable: []};
const note = (k, why) => { if (found[k].length < 3) found[k].push(why); };
let evaluated = 0;
for (let i = 0; i < PLANTS; i++) {
  const p = plant(), pathId = pick(Object.keys(LEVEL));
  const fallbacks = {paper: rand() < 0.3, resident: rand() < 0.3, independentQa: rand() < 0.3, manualShipping: rand() < 0.3};
  const byBand = BANDS.map(band => run(pathId, band, p, fallbacks));
  if (byBand.some(r => !r.available)) { note('unavailable', {p, pathId, reason: byBand.find(r => !r.available).unavailableReason}); continue; }
  evaluated++;
  for (const [b, r] of byBand.entries()) {
    for (const t of r.comparison) if (t.state === 'none' && (t.downtimeHours !== 0 || t.ordersBehindPeak !== 0 || (t.incrementalCashUsd ?? 0) !== 0))
      note('none', {p, pathId, band: BANDS[b], timing: t.timing, downtime: t.downtimeHours, orders: t.ordersBehindPeak, cash: t.incrementalCashUsd});
    const rows = r.detail?.rolling?.rows;
    if (rows) {
      let incoming = r.detail.rolling.rows.length ? (p.orders * p.size * p.initialBacklogDays) : 0, made = 0;
      for (const row of rows) {
        incoming += row.newUnits; made += row.scenarioProducedUnits;
        if (Math.abs(incoming - made - row.scenarioBacklogUnits) > UNIT_TOL) { note('conservation', {p, pathId, band: BANDS[b], dayIndex: row.dayIndex}); break; }
      }
    }
    if (b === 0) continue;
    const prev = byBand[b - 1];
    if (r.downtimeHours < prev.downtimeHours) note('bandDowntime', {p, pathId, from: BANDS[b - 1], to: BANDS[b], prev: prev.downtimeHours, next: r.downtimeHours});
    if (r.productionOrdersBehindPeak + UNIT_TOL < prev.productionOrdersBehindPeak) note('bandOrders', {p, pathId, from: BANDS[b - 1], to: BANDS[b]});
    if (qdaysHeadline(r) < qdaysHeadline(prev)) note('bandQueue', {p, pathId, fallbacks, from: BANDS[b - 1], to: BANDS[b], prev: prev.backToNormalWorkingDays, next: r.backToNormalWorkingDays});
  }
  const band = pick(BANDS), base = byBand[BANDS.indexOf(band)];
  const more = run(pathId, band, {...p, spare: spareValues.find(v => v > p.spare) ?? 100}, fallbacks);
  if (qdays(more) > qdays(base)) note('spareQueue', {p, pathId, band, base: base.queueClearedWorkingDays, more: more.queueClearedWorkingDays});
  const priced = run(pathId, band, {...p, margin: p.margin + 137, orderValue: p.orderValue + 911, penaltyPerOrderDay: p.penaltyPerOrderDay + 250}, fallbacks);
  if (priced.incrementalCashUsd !== base.incrementalCashUsd) note('cashIndependent', {p, pathId, band, base: base.incrementalCashUsd, priced: priced.incrementalCashUsd});
}
const none = (k, label) => assert.equal(found[k].length, 0, label + ': ' + JSON.stringify(found[k], null, 1));

test('configuredRun: generated plants are accepted for every band', () => {
  assert.ok(evaluated >= PLANTS * 0.95, `evaluated ${evaluated} of ${PLANTS}`);
  none('unavailable', 'unavailable runs');
});
test('configuredRun: a timing with no modeled impact has zero downtime, orders behind and incremental cash', () => none('none', 'state none'));
test('configuredRun: production backlog conserves units every day', () => none('conservation', 'conservation'));
test('configuredRun: longer restoration band never reduces downtime hours', () => none('bandDowntime', 'downtime'));
test('configuredRun: longer restoration band never reduces peak production orders behind', () => none('bandOrders', 'orders behind'));
test('configuredRun: longer restoration band never reduces working days to clear the queue (back to normal, from the incident start)', () => none('bandQueue', 'queue days'));
test('configuredRun: more spare capacity never increases working days to clear the queue', () => none('spareQueue', 'spare queue days'));
test('configuredRun: incremental cash ignores margin, order value and penalty rate (never summed)', () => none('cashIndependent', 'cash independence'));
