/**
 * Independent, site-stated capacity sensitivity. Not a cyber-loss estimator.
 * No "percent of production lost" input: whether an order is actually lost
 * requires verified schedule/PO events. Null means unavailable, never zero.
 */
function nonnegative(raw, name) {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 1e9) throw new Error(name + ' must be a nonnegative finite number up to 1 billion');
  return n;
}
function boundedProduct(...values) {
  const result = values.reduce((a, b) => a * b, 1);
  if (!Number.isFinite(result) || result > 1e12) throw new Error('Capacity exposure exceeds the supported calculation range');
  return Math.round(result * 100) / 100;
}
// All windows use the same elapsed-hour clock. Merge overlaps to avoid
// counting a split shift twice when schedule entries overlap.
function scheduledInterruption(input) {
  const raw = String(input.plannedProductionWindows ?? '').trim();
  const outage = String(input.interruptionWindow ?? '').trim();
  if (!raw || !outage) return null;
  const parse = text => {
    const match = text.trim().match(/^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)$/);
    if (!match) throw new Error('Use start-end elapsed hours for each schedule window');
    const start = nonnegative(match[1], 'Window start');
    const end = nonnegative(match[2], 'Window end');
    if (end < start) throw new Error('Window end must be at or after its start');
    return [start, end];
  };
  const [start, end] = parse(outage);
  const overlaps = raw.split(',').map(parse).map(([a,b])=>[Math.max(a,start),Math.min(b,end)])
    .filter(([a,b])=>a<b).sort(([a],[b])=>a-b);
  let hours = 0;
  let coveredUntil = start;
  for (const [a,b] of overlaps) {
    hours += Math.max(0,b-Math.max(a,coveredUntil));
    coveredUntil = Math.max(coveredUntil,b);
  }
  return hours;
}
export function capacityExposure(input = {}) {
  const rate = nonnegative(input.unitsPerHour, 'Hourly throughput');
  const interruption = scheduledInterruption(input) ?? nonnegative(input.interruptedHours, 'Interrupted production hours');
  const buffer = nonnegative(input.inventoryCoverUnits, 'Finished-goods units available');
  const extraRate = nonnegative(input.catchUpExtraUnitsPerHour, 'Additional catch-up units per hour');
  const catchUpHours = nonnegative(input.catchUpProductionHours, 'Available catch-up hours');
  const margin = nonnegative(input.contributionPerUnit, 'Contribution margin per unit');
  const hasProduction = rate !== null && interruption !== null;
  const missedUnits = hasProduction ? boundedProduct(rate, interruption) : null;
  const inventoryUnits = missedUnits !== null && buffer !== null ? Math.min(missedUnits, buffer) : null;
  const unitsNeedingRecovery = inventoryUnits !== null ? Math.max(0, missedUnits - inventoryUnits) : null;
  const extraUnits = extraRate !== null && catchUpHours !== null ? boundedProduct(extraRate, catchUpHours) : null;
  const backlogAfterCatchUp = unitsNeedingRecovery !== null && extraUnits !== null
    ? Math.max(0, Math.round((unitsNeedingRecovery - extraUnits) * 100) / 100) : null;
  const contributionAtRisk = missedUnits !== null && margin !== null ? boundedProduct(missedUnits, margin) : null;
  return {
    interruptedProductionHours:interruption, missedUnits, inventoryUnits, unitsNeedingRecovery, extraUnits, backlogAfterCatchUp, contributionAtRisk,
    lateOrders: null, permanentLostUnits: null, permanentLostContributionUsd: null, avoidedLossUsd: null,
    complete: hasProduction,
    classification: 'customer-input-capacity-sensitivity',
    note: 'Constrained output is not automatically late, cancelled, or permanently lost. Confirm demand, due dates, stock allocations, actual catch-up and order cancellations before calculating lost margin.',
  };
}
