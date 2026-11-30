// Stage A property tests (docs/VALIDATION.md, A1, A3, A4,
// A5, A7). Deterministic: a seeded PRNG generates input sets inside UI bounds.
// A property that fails is never weakened here. It is marked todo with a reason
// and a minimal repro in docs/VALIDATION.md for the model owner.
import test from 'node:test';
import assert from 'node:assert/strict';
import {calculatePlantScenario} from '../src/v5/plantScenario.js';
import {projectRollingObligations} from '../src/v5/rollingObligations.js';

const SEED = 0x1A2B3C4D;
const SETS = 10000;
const ZERO_EVERY = 4; // zero-outage check on every fourth set (2,500 sets)
const UNIT_TOL = 0.01 + 1e-6; // A1 pass rule: +/- 0.01 unit, plus floating-point noise on sums up to ~1e7 units
const USD_TOL = 0.01;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(SEED);
const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
const pick = list => list[int(0, list.length - 1)];

const STATES = [{asset_id: 'machine', scenario_key: 'reference', state: 'STOPPED', back_h: 72}];
// Bounds follow the Configure Plant inputs and presets (plantProfiles.js) and the
// modeled restoration bands (24 h to 2160 h). Capacity is drawn relative to demand
// so under-loaded, near-saturated and overloaded plants all occur.
function generate() {
  const orders = int(1, 200), size = int(1, 50), demand = orders * size;
  const capacity = Math.max(1, Math.round(demand * pick([0.6, 0.9, 1, 1.1, 1.25, 1.5, 2, 3]) * (0.9 + rand() * 0.2)));
  return {
    orders, size, capacity,
    days: int(1, 7), shifts: int(1, 3), startWeekday: int(0, 6),
    margin: int(0, 500), orderValue: int(0, 5000),
    qa: pick([0, 0, 4, 8, 24, 48]),
    idle: int(0, 2000), crew: int(0, 80), rate: int(0, 200), investment: null,
    spare: pick([0, 5, 10, 20, 30, 50, 100]),
    inventoryDays: int(0, 10), shippingHoldDays: int(0, 10), initialBacklogDays: pick([0, 0, 0, 1, 3, 10]),
    baselineReturn: pick([0, 24, 72, 168, 336, 720, 1440, 2160, int(1, 2160)]),
    earlyReturn: null, duringReturn: null, earlyEnabled: false, duringEnabled: false,
  };
}
const run = inputs => calculatePlantScenario({scenarioKey: 'reference', assetStates: STATES, assetId: 'machine', response: 'discovered', inputs});
const days = r => r?.operatingDaysToClear ?? Infinity; // null = not cleared within the horizon
// Headline recovery time counted from the incident start. operatingDaysToClear counts from the last
// constrained day, so by definition it can fall by one when an outage ends mid-shift (P2); it is kept as a
// secondary 'after restart' figure, and the outage property is checked on the headline measure.
const daysFromIncident = r => r?.operatingDaysToClearFromIncident ?? Infinity;

// Checks run while generating so full engine results are not retained (10,000
// x 4 results with 366-day rows exhausts the CI heap). Only failures are kept.
const CHECKS = {
  conservation({base, b}) {
    if (!b.rolling) return null;
    let incoming = b.initialBacklogUnits, made = 0;
    for (const row of b.rolling.rows) {
      incoming += row.newUnits; made += row.scenarioProducedUnits;
      const gap = incoming - made - row.scenarioBacklogUnits;
      if (Math.abs(gap) > UNIT_TOL) return {inputs: base, dayIndex: row.dayIndex, gap};
    }
    return null;
  },
  subtotal({base, b}) {
    const e = b.economics; if (!e) return null;
    const sum = e.rows.reduce((s, row) => s + row.amount, 0);
    return (e.rows.length === 0 ? e.subtotal !== null : Math.abs(sum - e.subtotal) > USD_TOL) ? {inputs: base, rows: e.rows, subtotal: e.subtotal} : null;
  },
  contract({base, b}) {
    const e = b.economics; if (!e) return null;
    if (e.rows.some(row => /contract|penalt|liquidated|delayed shipment|shipment value|revenue/i.test(row.label))) return {inputs: base, rows: e.rows};
    return e.completeIncidentCost !== null || e.roi !== null || e.expectedAnnualSavings !== null ? {inputs: base, economics: e} : null;
  },
  zeroBacklog({base, z}) {
    if (z === undefined) return null;
    if (!z?.rolling) return {inputs: base, reason: 'no rolling projection'};
    return z.rolling.peakIncrementalBacklogUnits !== 0 || z.recovery.scheduledIdleHours !== 0 ? {inputs: {...base, baselineReturn: 0, qa: 0}, peak: z.rolling.peakIncrementalBacklogUnits, idle: z.recovery.scheduledIdleHours} : null;
  },
  zeroCost({base, z}) {
    if (z === undefined || !z?.economics) return null;
    return (z.economics.subtotal ?? 0) !== 0 ? {inputs: {...base, baselineReturn: 0, qa: 0}, rows: z.economics.rows} : null;
  },
  outagePeak({base, longer, b, l}) {
    if (!b.rolling || !l.rolling) return null;
    return l.rolling.peakIncrementalBacklogUnits + UNIT_TOL < b.rolling.peakIncrementalBacklogUnits ? {base, longer: longer.baselineReturn} : null;
  },
  outageIdle({base, longer, b, l}) { return l.recovery.scheduledIdleHours < b.recovery.scheduledIdleHours ? {base, longer: longer.baselineReturn} : null; },
  outageClearDay({base, longer, b, l}) {
    if (!b.rolling || !l.rolling || b.rolling.peakIncrementalBacklogUnits === 0) return null;
    const clear = r => r.rolling.fullyRecoveredDayIndex ?? Infinity;
    return clear(l) < clear(b) ? {base, longer: longer.baselineReturn, b: b.rolling.fullyRecoveredDayIndex, l: l.rolling.fullyRecoveredDayIndex} : null;
  },
  outageDays({base, longer, b, l}) {
    if (!b.rolling || !l.rolling) return null;
    return daysFromIncident(l) < daysFromIncident(b) ? {base, longer: longer.baselineReturn, b: b.operatingDaysToClearFromIncident, l: l.operatingDaysToClearFromIncident} : null;
  },
  spareDays({base, moreSpare, b, m}) {
    if (!b.rolling || !m.rolling) return null;
    return days(m) > days(b) ? {base, moreSpare: moreSpare.spare, b: b.operatingDaysToClear, m: m.operatingDaysToClear} : null;
  },
  spareBacklog({base, moreSpare, b, m}) {
    if (!b.rolling || !m.rolling) return null;
    if (m.rolling.peakIncrementalBacklogUnits > b.rolling.peakIncrementalBacklogUnits + UNIT_TOL) return {base, moreSpare: moreSpare.spare};
    return m.rolling.dailyIncomingUnits !== b.rolling.dailyIncomingUnits ? {base, moreSpare: moreSpare.spare, reason: 'intake changed'} : null;
  },
};
const found = Object.fromEntries(Object.keys(CHECKS).map(k => [k, []]));
let generated = 0, invalid = 0, saturated = 0, unsaturated = 0;
const spareValues = [0, 5, 10, 20, 30, 50, 100];
for (let i = 0; i < SETS; i++) {
  const base = generate();
  const longer = {...base, baselineReturn: Math.min(2160, base.baselineReturn + int(1, 720))};
  const moreSpare = {...base, spare: spareValues.find(v => v > base.spare) ?? 100};
  const c = {base, longer, moreSpare, b: run(base), l: run(longer), m: run(moreSpare),
    z: i % ZERO_EVERY === 0 ? run({...base, baselineReturn: 0, qa: 0}) : undefined};
  generated++;
  if (!c.b || !c.l || !c.m) { invalid++; continue; }
  if (c.b.continuingCapacityDeficit) saturated++; else unsaturated++;
  for (const [k, fn] of Object.entries(CHECKS)) if (found[k].length < 3) { const why = fn(c); if (why) found[k].push(why); }
}
const assertNone = (key, label) => assert.equal(found[key].length, 0, label + ': ' + JSON.stringify(found[key], null, 1));

test('generator covers at least 10,000 valid input sets inside UI bounds', () => {
  assert.ok(generated >= 10000);
  assert.equal(invalid, 0, 'every generated input set must be accepted by calculatePlantScenario');
  assert.ok(saturated > 0 && unsaturated > 0, 'grid must include saturated and unsaturated plants');
});

test('A1 backlog conservation: initial + cumulative incoming = cumulative produced + backlog, every day', () => assertNone('conservation', 'conservation'));

test('A1 rolling obligations alone conserve units for arbitrary documented day plans', () => {
  const r = mulberry32(SEED ^ 0xBEEF);
  for (let k = 0; k < 2000; k++) {
    const n = 1 + Math.floor(r() * 120);
    const dayPlan = Array.from({length: n}, (_, i) => {
      const open = r() < 0.75;
      return {dayIndex: i, operatingDay: open, orderIntakeDay: open || r() < 0.2,
        availableCapacityShare: open ? Math.round(r() * 100) / 100 : 0,
        extraCatchupUnits: open ? Math.floor(r() * 50) : 0, basis: 'property test'};
    });
    const args = {ordersPerIntakeDay: Math.floor(r() * 40), unitsPerOrder: 1 + Math.floor(r() * 20),
      normalCapacityUnitsPerOperatingDay: Math.floor(r() * 600), initialUnproducedBacklogUnits: Math.floor(r() * 500), dayPlan};
    const out = projectRollingObligations(args);
    let incoming = args.initialUnproducedBacklogUnits, made = 0;
    for (const row of out.rows) {
      incoming += row.newUnits; made += row.scenarioProducedUnits;
      assert.ok(Math.abs(incoming - made - row.scenarioBacklogUnits) <= UNIT_TOL, JSON.stringify({k, dayIndex: row.dayIndex}));
      assert.ok(row.incrementalBacklogUnits >= 0 && row.scenarioBacklogUnits >= 0);
    }
  }
});

test('A3 economic subtotal equals the sum of its rows', () => assertNone('subtotal', 'subtotal'));

test('A3 conditional contract exposure and delayed shipment value never enter the operating subtotal', () => assertNone('contract', 'contract exposure'));

test('A7 zero outage gives zero incremental backlog and zero idle hours', () => assertNone('zeroBacklog', 'zero outage backlog'));

test('A7 zero outage gives zero incremental incident cost', () => assertNone('zeroCost', 'zero outage cost'));

test('A4 longer outage: peak incremental backlog is non-decreasing', () => assertNone('outagePeak', 'peak backlog'));

test('A4 longer outage: scheduled idle hours are non-decreasing', () => assertNone('outageIdle', 'idle hours'));

test('A4 longer outage: calendar day the incremental backlog clears is non-decreasing', () => assertNone('outageClearDay', 'clear day'));

test('A4 longer outage: operating days to clear (from the incident start) is non-decreasing', () => assertNone('outageDays', 'days to clear'));

test('A5 more spare capacity: operating days to clear is non-increasing', () => assertNone('spareDays', 'spare monotonicity'));

test('A5 more spare capacity never raises peak backlog or changes demand intake', () => assertNone('spareBacklog', 'spare backlog'));
