/**
 * Compare observable response mechanisms, not guessed detection minutes.
 * V5 has no matched containment counterfactual. This module never awards
 * hypothetical detection savings or mutates a source asset.
 */
import {PERMANENT_LOSS_LIMITATION} from './historicalCases.js';
export const MODEL_LIMITATIONS = Object.freeze([PERMANENT_LOSS_LIMITATION]);
const NUMBER = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
/** @param {{board?: any, run?: any, assetStates?: Array<any>|null}} [input] */
export function responseEvidence({board = null, run = null, assetStates = null} = {}) {
  const key = board?.floorRunKey ?? null;
  const matchedRun = key && run?.scenario_key === key ? run : null;
  const states = Array.isArray(assetStates) && key && assetStates.every(row => row.scenario_key === key)
    ? assetStates : null;
  const affectedStates = new Set(['DIRECT','DAMAGED','STOPPED','DEPENDENT','BLOCKED','CONTAINED']);
  const firstConstraintHour = null; // down_h is a duration for machine rows, not an event timestamp.
  const machines = states?.filter(row => /^(?:VMC|HMC|LAT|CMM|WASH)\d+$/.test(row.asset_id ?? '') && affectedStates.has(String(row.state ?? '').toUpperCase())) ?? [];
  const machineTimes = machines.map(row => NUMBER(row.back_h));
  const machineRecoveryHour = machineTimes.length && machineTimes.every(hour => hour !== null) ? Math.max(...machineTimes) : null;
  const milestone = (name, field) => ({name, hours: matchedRun ? NUMBER(matchedRun[field]) : null});
  return {
    sourceRunKey: key,
    firstConstraintHour,
    sourceOutcomes: {
      cost: board?.cost?.available ? board.cost.value : 'Not modeled',
      lateOrders: board?.orders?.available ? board.orders.value : 'Not modeled',
      restoration: board?.recovery?.available ? board.recovery.value : 'Not modeled',
    },
    milestones: [
      milestone('Supporting services restored', 'services_restored_h'),
      {name: 'Affected production machines available', hours: machineRecoveryHour},
      {name: 'Quality approval', hours: null},
      milestone('Production resumes', 'production_back_h'),
      milestone('Backlog cleared', 'backlog_cleared_h'),
    ],
    comparison: [
      {
        id: 'actionable',
        label: 'Actionable warning before operational impact',
        condition: 'A relevant signal reaches an authorized responder while the affected service still operates.',
        action: 'Verify the signal, determine affected access, and execute an approved containment step.',
        result: 'The incident may be constrained before this modeled operational dependency fails, if detection and containment actually work.',
        loss: null,
      },
      {
        id: 'degraded',
        label: 'Warning after systems begin degrading',
        condition: 'The first actionable warning arrives after a modeled service or machine constraint begins.',
        action: 'Contain further impact, protect unaffected segments, and start prioritized restoration.',
        result: 'Some disruption has already occurred. The current V5 model cannot calculate how much a later action changes it.',
        loss: null,
      },
      {
        id: 'discovered',
        label: 'Discovered through business disruption',
        condition: 'Personnel discover the problem through unavailable systems, halted work, or delayed shipments.',
        action: 'Escalate the outage, investigate cause, contain the affected path, and coordinate recovery.',
        result: 'The selected V5 operating and order ranges provide a reference consequence case, not measured losses caused by late detection.',
        loss: null,
      },
    ],
    proofNeeded: [
      'Demonstrate that the relevant activity actually generates a signal under this plant topology.',
      'Record alert, human acknowledgement, decision and isolation timestamps in an authorized exercise.',
      'Test whether the containment action stops the affected dependency without introducing a larger safety or production problem.',
      'Run the same scenario under identical plant assumptions with and without successful containment; reconcile every order and cost effect.',
    ],
    causalAvoidedLossUsd: null,
    limitations: MODEL_LIMITATIONS,
    sourceBoundary: 'Early warning is an intervention opportunity, not a guaranteed eight-minute detection or a guaranteed avoided outage.',
  };
}
export function formatMilestoneHours(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value)) || Number(value) < 0) return 'Not established';
  const n = Number(value);
  return 'Hour ' + n.toLocaleString('en-US') + ' (day ' + (n / 24).toFixed(1) + ' elapsed)';
}
