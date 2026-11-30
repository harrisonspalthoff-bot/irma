/**
 * Configured plant run: the single calculation behind every configured number in the UI.
 *
 * Pure. Takes the template (assets, dependency edges, blast-radius levels), the
 * selected incident path and recovery duration, the detection timing and the
 * plant inputs, and returns one ConfiguredRunSummary. V5App renders only this
 * object. Nothing here mutates a Foundry or reference row.
 */
import {modelPlantImpact} from './plantImpactModel.js';
import {projectRollingObligations} from './rollingObligations.js';
import {projectFulfillment,recoveryStrategies} from './operatingSensitivity.js';
import {delayedShipmentValue,overtimeRateForIdle,catchupCostPerUnit} from './industryBenchmarks.js';
import {trueCost} from './trueCost.js';
import {calculatePlantScenario} from './plantScenario.js';
import {plantProfiles} from './plantProfiles.js';
import {configuredProductionReturn} from './configuredProductionReturn.js';
import {referenceEndpoint} from './referenceEndpoint.js';
import {TEMPLATE_PROPAGATION_LEVELS,OT_ONLY_PATH_ID,OT_ONLY_PROPAGATION_LEVELS,OT_ONLY_FULL_LEVEL} from './propagationLevels.js';
import {RESTORE_HOURS_BY_BAND,LATER_RESTORE_HOURS_BY_BAND,RESTORATION_CLASSES,MODEL_ASSUMPTIONS,DETECTION_TIMINGS,timingById} from './restorationClasses.js';

const HORIZON_DAYS=366;
const money=n=>Math.round((n+Number.EPSILON)*100)/100;
const round1=n=>Math.round((n+Number.EPSILON)*10)/10;
const nonneg=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const num=(v,fallback=0)=>typeof v==='number'&&Number.isFinite(v)?v:fallback;

/**
 * @typedef {'early'|'during'|'outage'|'later'} DetectionTiming
 *
 * @typedef {Object} ModelAssumption
 * @property {string} id
 * @property {string} label
 * @property {number|string|null} value
 * @property {string|null} unit
 * @property {'input'|'source'|'assumption'} basis
 * @property {string|null} source URL when basis is 'source' (or supporting context).
 * @property {string} rationale
 *
 * @typedef {Object} TimingResult One detection timing run end to end.
 * @property {DetectionTiming} timing
 * @property {string} label
 * @property {string} responseId Legacy response id: actionable | degraded | discovered | late.
 * @property {number} scopeLevel Template blast-radius level reached.
 * @property {string|null} scopeLabel
 * @property {number} restoreHours Business IT restoration hour R used.
 * @property {'impact'|'shipping-only'|'none'} state
 * @property {string|null} stateReason Plain-language reason when state is not 'impact'.
 * @property {boolean} noModeledDifference True when this timing cannot differ from 'outage' (with note).
 * @property {string|null} note
 * @property {number} downtimeHours Scheduled production hours lost, full-plant equivalent (in-house).
 * @property {number} zeroOutputHours Scheduled hours with no in-house output at all.
 * @property {number|null} restartHour Elapsed hour normal (full) output returns; null if not within horizon.
 * @property {number|null} firstOutputHour Elapsed hour of the first in-house output.
 * @property {number} shippingReadyHour Elapsed hour shipping documents are available.
 * @property {number} ordersBehindPeak Peak extra order equivalents not yet shipped (delivery view).
 * @property {number} productionOrdersBehindPeak Peak extra order equivalents not yet produced.
 * @property {number|null} queueClearedWorkingDays Secondary: working days after normal output returns until the whole production queue clears; null when it cannot. Can fall when the outage lengthens (the restart point moves), so use backToNormalWorkingDays as the headline.
 * @property {boolean} queueCannotClear Demand meets or exceeds qualified capacity, so the queue never clears.
 * @property {number|null} backToNormalWorkingDays Headline recovery time: working days from the incident start through the day the whole production queue clears (0 when no backlog forms; null when it cannot clear). Never falls when the outage lengthens.
 * @property {number|null} backToNormalElapsedDays Same clear day as elapsed calendar days from the incident start (day index + 1; 0 when no backlog forms; null when it cannot clear).
 * @property {number|null} incrementalCashUsd New cash: priced catch-up overtime plus entered technical, scrap and freight.
 * @property {boolean} incrementalCashPartial True when a needed cash item is unpriced (listed in unpricedItems).
 * @property {string[]} unpricedItems
 * @property {number|null} absorbedIdleLaborUsd Idle wages already in payroll for the downtime hours (not new cash). Null when no rate.
 * @property {number|null} lostContributionUsd Margin on output never recovered within the horizon. Null when margin not entered.
 * @property {number} lostUnits Units never recovered within the horizon.
 * @property {number|null} contributionAtRiskUsd Peak delayed units x margin. Includes units later lost, so it overlaps lostContributionUsd when output is lost; show contributionDelayedUsd as "Profit delayed". Never summed.
 * @property {number|null} penaltyExposureUsd Opt-in late-delivery exposure; null when the rate is off. Never summed.
 * @property {number} lateOrderDays Incremental unshipped order-equivalent days (penalty basis).
 * @property {number|null} shipmentValueDelayedUsd Peak unshipped order value. Timing shift, not lost sales.
 * @property {'template'|'ot-only'|'case-replay'|null} scopeLadder Which scope ladder the run used. 'ot-only' for the OT choice (business IT intact).
 * @property {boolean|null} businessItAffected True when any business IT asset (laptops, email, file share, sign-in, ERP) is in the incident scope.
 * @property {number} recoveredUnits Units that fell behind and were made within the horizon (every decrease of the incident backlog). With lostUnits, each unit is counted once.
 * @property {number|null} contributionDelayedUsd recoveredUnits x margin: profit that arrives late. Never overlaps lostContributionUsd. Use this for "Profit delayed".
 * @property {number} recoveryWorkloadUnits Units the incident took out of regular production that were made up within the horizon (catch-up pricing basis).
 * @property {number|null} catchupShareOfRecovery Share of the recovery workload made on catch-up capacity: headroom / (regular spare + headroom) at full output.
 * @property {number} catchupUnits recoveryWorkloadUnits x catchupShareOfRecovery.
 * @property {number} catchupHours Catch-up hours priced in incrementalCashUsd (catchupUnits at the normal hourly rate of the plant).
 * @property {number|null} penaltyExposureUncappedUsd Rate x late order-days, before the per-order cap. Null when the rate is off.
 * @property {number|null} penaltyCapPct Per-order penalty cap as a percent of order value (default 100, assumption penalty-cap).
 * @property {number|null} penaltyCapUsdPerOrder Cap in dollars per order; null when no order value is entered (exposure then uncapped).
 * @property {boolean} penaltyCapBinding True when the cap lowers the exposure.
 * @property {boolean} baselineOverloaded Normal demand exceeds normal capacity.
 * @property {boolean} baselineAlreadyBehind Normal demand exceeds capacity plus catch-up capacity: the queue grows even without the incident.
 * @property {number} committedCatchupUnitsPerDay Catch-up capacity needed daily for normal demand (excluded from the comparison).
 * @property {number|null} recoveryHeadroomUnitsPerDay Catch-up capacity left to recover incident backlog.
 *
 * @typedef {Object} ConfiguredRunSummary
 * @property {'configured'|'case-replay'} mode
 * @property {boolean} available False only when inputs or template data are missing (see unavailableReason).
 * @property {string|null} unavailableReason
 * @property {string|null} scenarioKey Source run key the configured run is displayed beside.
 * @property {string} pathId
 * @property {string} band
 * @property {DetectionTiming} timing Selected timing.
 * @property {'impact'|'shipping-only'|'none'} state
 * @property {string|null} stateReason
 * @property {number} downtimeHours
 * @property {number|null} restartHour
 * @property {number|null} incrementalCashUsd
 * @property {boolean} incrementalCashPartial
 * @property {string[]} unpricedItems
 * @property {number|null} absorbedIdleLaborUsd
 * @property {number} ordersBehindPeak
 * @property {number} productionOrdersBehindPeak
 * @property {number|null} queueClearedWorkingDays Secondary, days after restart (see TimingResult).
 * @property {boolean} queueCannotClear
 * @property {number|null} backToNormalWorkingDays Headline recovery time from the incident start (see TimingResult).
 * @property {number|null} backToNormalElapsedDays
 * @property {number|null} penaltyExposureUsd
 * @property {number|null} lostContributionUsd
 * @property {number|null} contributionAtRiskUsd
 * @property {number|null} shipmentValueDelayedUsd
 * @property {*} [scopeLadder] The acceptance-fix fields of TimingResult (scopeLadder to recoveryHeadroomUnitsPerDay) are also copied from the selected timing.
 * @property {TimingResult|null} selected Full result of the selected timing.
 * @property {TimingResult[]} comparison All four timings in order early, during, outage, later (empty for case replays).
 * @property {Array<{assetId:string,assetClass:string,readyHour:number}>} restoration Per-asset ready hours for the selected timing (affected assets only).
 * @property {Array<{key:string,label:string,ordersBehindPeak:number,downtimeHours:number}>} fallbackEffects Effect of enabling each fallback not already enabled.
 * @property {ModelAssumption[]} assumptions Every assumption behind the numbers, with basis and source.
 * @property {Array<object>|null} floorStates Template asset rows for the selected timing, for the floor and grid views.
 * @property {object|null} detail Legacy plant-scenario-shaped object for existing drawer components (rolling rows, strategies, fulfillment, economics). New UI should read the top-level fields.
 */

function assumptionList(){
 const classes=Object.entries(RESTORATION_CLASSES).map(([id,c])=>({id:'restore-'+id,label:'Restoration: '+c.label,value:c.formula,unit:null,basis:c.basis,source:c.source,rationale:c.rationale}));
 const timings=DETECTION_TIMINGS.map(t=>({id:'timing-'+t.id,label:'Detection: '+t.label,value:t.stepsShort?t.stepsShort+' step'+(t.stepsShort>1?'s':'')+' short of full scope':t.longerRestore?'next longer recovery category':'full scope',unit:null,basis:t.basis,source:t.source,rationale:t.rationale}));
 const model=Object.values(MODEL_ASSUMPTIONS).map(a=>({...a}));
 return [...classes,...timings,...model];
}
export const CONFIGURED_RUN_ASSUMPTIONS=Object.freeze(assumptionList());

function parsePlant(plant){
 const p=plant??{};
 const [days,shifts]=String(p.calendar??'').split(':').map(Number);
 const v={orders:num(p.orders,NaN),size:num(p.size,NaN),capacity:num(p.capacity,NaN),days,shifts,
  spare:num(p.spare),margin:num(p.margin),idle:typeof p.idle==='number'&&p.idle>=0?p.idle:null,
  penaltyPerOrderDay:num(p.penaltyPerOrderDay),alternateShare:num(p.alternateShare),recoveryDayCost:num(p.recoveryDayCost),
  releasedWorkDays:num(p.releasedWorkDays,MODEL_ASSUMPTIONS.releasedWork.value),initialBacklogDays:num(p.initialBacklogDays),
  inventoryDays:num(p.inventoryDays),shippingHoldDays:num(p.shippingHoldDays),orderValue:num(p.orderValue),
  technical:num(p.technical),scrap:num(p.scrap),freight:num(p.freight),routeFamily:p.routeFamily??'single',
  penaltyCapPct:typeof p.penaltyCapPct==='number'&&Number.isFinite(p.penaltyCapPct)&&p.penaltyCapPct>0?p.penaltyCapPct:MODEL_ASSUMPTIONS.penaltyCap.value};
 const ok=[v.orders,v.size,v.capacity,v.spare,v.margin,v.penaltyPerOrderDay,v.alternateShare,v.recoveryDayCost,v.releasedWorkDays,v.initialBacklogDays,v.inventoryDays,v.shippingHoldDays,v.orderValue,v.technical,v.scrap,v.freight].every(nonneg)
  &&v.size>0&&v.capacity>0&&Number.isInteger(days)&&days>=1&&days<=7&&Number.isInteger(shifts)&&shifts>=1&&shifts<=3&&v.spare<=100&&v.alternateShare<=100&&v.initialBacklogDays<=366;
 return ok?v:null;
}

/** Fields added by the acceptance fixes (2026-11-28); defaults for unavailable summaries. */
const NEW_FIELD_DEFAULTS=Object.freeze({catchupCostPerUnitUsd:null,catchupCashUsd:null,enteredCashUsd:Object.freeze({technical:0,scrap:0,freight:0}),scopeLadder:null,businessItAffected:null,recoveredUnits:0,contributionDelayedUsd:null,recoveryWorkloadUnits:0,catchupShareOfRecovery:null,catchupUnits:0,catchupHours:0,
 penaltyExposureUncappedUsd:null,penaltyCapPct:null,penaltyCapUsdPerOrder:null,penaltyCapBinding:false,
 baselineOverloaded:false,baselineAlreadyBehind:false,committedCatchupUnitsPerDay:0,recoveryHeadroomUnitsPerDay:null});
const NEW_FIELDS=Object.keys(NEW_FIELD_DEFAULTS);

/**
 * Penalty exposure with a per-order cap. Incremental unshipped units per day are split
 * into layers (layer-cake): the units above level y are late for as many days as pending
 * exceeds y. Each order's exposure is min(rate x days late, cap). With no cap this equals
 * rate x incremental late order-days exactly.
 */
export function cappedPenaltyExposure(pendingUnitsByDay,unitsPerOrder,ratePerOrderDay,capPerOrderUsd){
 if(!(ratePerOrderDay>0)||!(unitsPerOrder>0))return 0;
 const v=pendingUnitsByDay.filter(x=>x>1e-9).sort((a,b)=>b-a);
 let total=0;
 for(let k=1;k<=v.length;k++){
  const thick=v[k-1]-(v[k]??0);if(thick<=0)continue;
  const perOrder=ratePerOrderDay*k;
  total+=thick/unitsPerOrder*(capPerOrderUsd===null?perOrder:Math.min(perOrder,capPerOrderUsd));
 }
 return total;
}

function unavailable(base,reason){
 return {...base,available:false,unavailableReason:reason,state:'none',stateReason:null,downtimeHours:0,restartHour:null,
  incrementalCashUsd:null,incrementalCashPartial:false,unpricedItems:[],absorbedIdleLaborUsd:null,ordersBehindPeak:0,productionOrdersBehindPeak:0,
  queueClearedWorkingDays:null,queueCannotClear:false,backToNormalWorkingDays:null,backToNormalElapsedDays:null,penaltyExposureUsd:null,lostContributionUsd:null,contributionAtRiskUsd:null,
  shipmentValueDelayedUsd:null,...NEW_FIELD_DEFAULTS,shipLate:null,selected:null,comparison:[],restoration:[],fallbackEffects:[],assumptions:CONFIGURED_RUN_ASSUMPTIONS,floorStates:null,detail:null};
}

/** Queue, cost and delivery consequences of one daily capacity plan. Shared by configured and case runs. */
function consequences({dayPlan,p,normalOutputHour,shippingReadyHour,downtimeHours,noCatchup=false}){
 const shiftHours=8*p.shifts,dailyUnits=p.orders*p.size;
 const overloaded=dailyUnits>p.capacity;
 const extraUnits=p.capacity*p.spare/100;
 // Overloaded convention (MODEL_ASSUMPTIONS.baselineSpare): catch-up capacity the plant needs
 // every day to keep up is committed to normal demand in both cases and left out; only the
 // remaining headroom recovers incident backlog and is priced.
 const committedUnits=overloaded?Math.min(extraUnits,dailyUnits-p.capacity):0;
 const availableHeadroom=Math.max(0,extraUnits-committedUnits);
 // Two recovery paths (owner decision A, 2026-11-28, "show both paths"). The plant's recovery plan
 // uses catch-up capacity on the incident backlog; the ship-late path (noCatchup) works the backlog
 // with regular spare capacity only. No automatic choice between them.
 const costPerUnit=catchupCostPerUnit({idle:p.idle,recoveryDayCost:p.recoveryDayCost,capacity:p.capacity,shiftHours,headroomUnits:availableHeadroom});
 const headroomUnits=noCatchup?0:availableHeadroom;
 const headroomPct=p.capacity>0?headroomUnits/p.capacity*100:0;
 const maxQualified=p.capacity+committedUnits+headroomUnits;
 const alreadyBehind=dailyUnits>maxQualified+1e-9;
 const modeledOrders=dailyUnits>0?p.orders*(dailyUnits-committedUnits)/dailyUnits:p.orders;
 // A9: catch-up runs on the machines that can run, whenever a backlog exists (extraCatchupShare).
 const plan=dayPlan.map(d=>({...d,extraCatchupUnits:d.extraEligible?headroomUnits*(d.extraCatchupShare??1):0}));
 const initialBacklogUnits=p.orders*p.size*p.initialBacklogDays;
 const margin=p.margin>0?p.margin:null;
 const rolling=projectRollingObligations({ordersPerIntakeDay:modeledOrders,unitsPerOrder:p.size,normalCapacityUnitsPerOperatingDay:p.capacity,
  initialUnproducedBacklogUnits:initialBacklogUnits,contributionPerUnitUsd:margin,dayPlan:plan,baselineExtraUnitsPerOperatingDay:0});
 const lastConstrainedDay=rolling.rows.filter(r=>r.constrained).at(-1)?.dayIndex??-1;
 const clear=rolling.fullyRecoveredDayIndex;
 const operatingDaysToClear=rolling.peakIncrementalBacklogUnits===0?0:clear===null?null:rolling.rows.filter(r=>r.operatingDay&&r.dayIndex>lastConstrainedDay&&r.dayIndex<=clear).length;
 const fullQueueClearDay=rolling.rows.find(r=>r.dayIndex>=lastConstrainedDay&&r.scenarioBacklogUnits<=0.01)?.dayIndex??null;
 const queueClearedWorkingDays=rolling.peakIncrementalBacklogUnits===0&&rolling.rows.every(r=>r.scenarioBacklogUnits<=0.01)?0:
  fullQueueClearDay===null?null:rolling.rows.filter(r=>r.operatingDay&&r.dayIndex>lastConstrainedDay&&r.dayIndex<=fullQueueClearDay).length;
 // Headline, monotone in outage length: counted from the incident start, not from restart.
 const noBacklog=rolling.rows.every(r=>r.scenarioBacklogUnits<=0.01);
 const backToNormalWorkingDays=noBacklog?0:fullQueueClearDay===null?null:rolling.rows.filter(r=>r.operatingDay&&r.dayIndex<=fullQueueClearDay).length;
 const backToNormalElapsedDays=noBacklog?0:fullQueueClearDay===null?null:fullQueueClearDay+1;
 const queueCannotClear=dailyUnits>=maxQualified-1e-9&&rolling.peakIncrementalBacklogUnits>0;
 const overtime=p.recoveryDayCost>0?null:overtimeRateForIdle(p.idle);
 const strategies=recoveryStrategies({dayPlan:plan,orders:modeledOrders,size:p.size,capacity:p.capacity,spare:headroomPct,recoveryDayCost:p.recoveryDayCost,
  restart:normalOutputHour??HORIZON_DAYS*24,initialBacklogUnits,extraCapacityHourlyRate:overtime?.rate??null,shiftHours});
 // A unit is either recovered later or lost, never both. Recovered = every decrease of the
 // incident backlog within the horizon; lost = what is still behind at the horizon.
 const lostUnits=Math.max(0,rolling.finalIncrementalBacklogUnits);
 let recoveredUnits=0;for(let i=1;i<rolling.rows.length;i++)recoveredUnits+=Math.max(0,rolling.rows[i-1].incrementalBacklogUnits-rolling.rows[i].incrementalBacklogUnits);
 // A9: price the recovery workload, not overtime days. Workload = every unit the incident takes
 // out of regular production (undisrupted output minus regular capacity left that day, alternate
 // capacity included), less what is still behind at the horizon (lost, priced as lost profit).
 // Each workload unit is made with the plant's full-output recovery mix: headroom / (regular
 // spare + headroom) of it on catch-up capacity, the rest on regular spare that is already paid
 // for. The workload never shrinks for a worse, later-detected or longer incident, so neither
 // does the price (exception: backlog still open at the one-year horizon moves to lost profit).
 let workloadUnits=0;
 for(const [i,r] of rolling.rows.entries())if(r.operatingDay)workloadUnits+=Math.max(0,r.baselineProducedUnits-r.normalCapacityUnits*plan[i].availableCapacityShare);
 const recoveryWorkloadUnits=Math.max(0,workloadUnits-lostUnits);
 const regularSpareUnits=Math.max(0,p.capacity-(dailyUnits-committedUnits));
 const catchupShare=headroomUnits>0?headroomUnits/(regularSpareUnits+headroomUnits):0;
 const catchupUnits=recoveryWorkloadUnits*catchupShare;
 const catchupHours=p.capacity>0?catchupUnits/p.capacity*shiftHours:0;
 const catchup=p.spare===0||headroomUnits===0||catchupUnits<=0?0:p.recoveryDayCost>0?money(catchupUnits/headroomUnits*p.recoveryDayCost):overtime?money(catchupHours*overtime.rate):null;
 const cashRows=[['Incremental qualified catch-up',catchup],['Additional technical response (non-overlapping)',p.technical>0?p.technical:0],
  ['Scrap and rework',p.scrap>0?p.scrap:0],['Expedited freight',p.freight>0?p.freight:0]];
 const unpricedItems=cashRows.filter(([,v])=>v===null).map(([l])=>l);
 const priced=cashRows.filter(([,v])=>nonneg(v)&&v>0).map(([label,amount])=>({label,amount:money(amount),kind:'incremental-cash'}));
 const incrementalCashUsd=money(priced.reduce((s,r)=>s+r.amount,0));
 const absorbedIdleLaborUsd=p.idle===null?null:money(downtimeHours*p.idle);
 const lostContributionUsd=margin===null?null:money(lostUnits*margin);
 const contributionAtRiskUsd=margin===null?null:money(rolling.peakIncrementalBacklogUnits*margin);
 const contributionDelayedUsd=margin===null?null:money(recoveredUnits*margin);
 const fulfillment=projectFulfillment({rows:rolling.rows,inventoryDays:p.inventoryDays,
  shippingHoldDays:Math.max(p.shippingHoldDays,Math.ceil(shippingReadyHour/24)),dailyIncomingUnits:rolling.dailyIncomingUnits,initialBacklogUnits});
 const pending=fulfillment?fulfillment.history.map(h=>h.incrementalPending):[];
 const lateOrderDays=fulfillment?round1(pending.reduce((s,x)=>s+x,0)/p.size):0;
 const penaltyCapUsdPerOrder=p.orderValue>0?money(p.orderValue*p.penaltyCapPct/100):null;
 const penaltyExposureUncappedUsd=p.penaltyPerOrderDay>0?money(lateOrderDays*p.penaltyPerOrderDay):null;
 const penaltyExposureUsd=p.penaltyPerOrderDay>0?(penaltyCapUsdPerOrder===null?penaltyExposureUncappedUsd:money(Math.min(penaltyExposureUncappedUsd,cappedPenaltyExposure(pending,p.size,p.penaltyPerOrderDay,penaltyCapUsdPerOrder)))):null;
 const penaltyCapBinding=penaltyExposureUsd!==null&&penaltyExposureUncappedUsd!==null&&penaltyExposureUsd<penaltyExposureUncappedUsd-0.005;
 const shipmentValueDelayedUsd=delayedShipmentValue({fulfillment,unitsPerOrder:p.size,orderValue:p.orderValue});
 const productionOrdersBehindPeak=round1(rolling.peakIncrementalBacklogUnits/p.size);
 const ordersBehindPeak=fulfillment?round1(fulfillment.peakIncrementalUnshipped/p.size):productionOrdersBehindPeak;
 const economics={rows:priced,subtotal:priced.length?incrementalCashUsd:null,unpriced:unpricedItems,partial:unpricedItems.length>0,annualProtection:null,
  absorbedIdleLaborUsd,completeIncidentCost:null,expectedAnnualSavings:null,roi:null};
 const enteredCashUsd={technical:p.technical>0?p.technical:0,scrap:p.scrap>0?p.scrap:0,freight:p.freight>0?p.freight:0};
 return {catchupCostPerUnitUsd:costPerUnit===null?null:money(costPerUnit),catchupCashUsd:catchup,enteredCashUsd,plan,rolling,strategies,fulfillment,economics,initialBacklogUnits,overloaded,maxQualified,operatingDaysToClear,fullQueueClearDay,
  queueClearedWorkingDays,queueCannotClear,backToNormalWorkingDays,backToNormalElapsedDays,incrementalCashUsd,incrementalCashPartial:unpricedItems.length>0,unpricedItems,absorbedIdleLaborUsd,
  lostUnits:money(lostUnits),lostContributionUsd,contributionAtRiskUsd,lateOrderDays,penaltyExposureUsd,shipmentValueDelayedUsd,
  productionOrdersBehindPeak,ordersBehindPeak,catchupBenchmark:overtime,margin,
  recoveredUnits:money(recoveredUnits),contributionDelayedUsd,penaltyExposureUncappedUsd,penaltyCapPct:p.penaltyCapPct,penaltyCapUsdPerOrder,penaltyCapBinding,
  baselineOverloaded:overloaded,baselineAlreadyBehind:alreadyBehind,committedCatchupUnitsPerDay:money(committedUnits),recoveryHeadroomUnitsPerDay:money(headroomUnits),
  recoveryWorkloadUnits:money(recoveryWorkloadUnits),catchupShareOfRecovery:Math.round(catchupShare*1000)/1000,catchupUnits:money(catchupUnits),catchupHours:round1(catchupHours)};
}

function nameList(ids,assets){
 const names=ids.map(id=>assets.find(a=>a.id===id)?.short??id);
 return names.length<=1?names.join(''):names.slice(0,-1).join(', ')+(names.length>2?',':'')+' and '+names.at(-1);
}

function runTiming({timing,assets,dependencies,levels,fullLevel,band,effectiveResponse,p,plant,fallbacks,restoreHoursOverride=null}){
 const minLevel=Math.min(...levels.map(l=>l.level));
 const steps=effectiveResponse?timing.stepsShort:0;
 const scopeLevel=Math.max(minLevel,fullLevel-steps);
 const scope=levels.find(l=>l.level===scopeLevel);
 // restoreHoursOverride (internal, never a plant input): replaces R for this timing; class
 // offsets stay. Later detection with an override uses the override directly.
 const override=typeof restoreHoursOverride==='number';
 let restoreHours=override?restoreHoursOverride:RESTORE_HOURS_BY_BAND[band],noModeledDifference=false,note=null;
 if(timing.longerRestore&&!override){
  const later=LATER_RESTORE_HOURS_BY_BAND[band];
  if(nonneg(later))restoreHours=later;
  else{noModeledDifference=true;note='No longer recovery category than 1 to 3 months is modeled, so later detection shows no modeled difference from detection at outage.';}
 }
 if(!effectiveResponse&&timing.stepsShort){noModeledDifference=true;note='Recognition without effective containment does not change the incident scope.';}
 if(timing.stepsShort&&effectiveResponse&&scopeLevel===fullLevel){noModeledDifference=true;note='This path has no earlier propagation step to stop at.';}
 const impact=modelPlantImpact({assets,dependencies,scope,restoreHours,fallbacks,routeFamily:p.routeFamily,days:p.days,shifts:p.shifts,
  alternateShare:p.alternateShare,releasedWorkDays:p.releasedWorkDays,horizonDays:HORIZON_DAYS});
 if(!impact.available)return {error:'Template data incomplete: '+impact.missing.join('; ')};
 const downtimeHours=impact.lostInHouseHours;
 const c=consequences({dayPlan:impact.dayPlan,p,normalOutputHour:impact.normalOutputHour,shippingReadyHour:impact.shippingReadyHour,downtimeHours});
 const down=[...scope.declared_down,...(scope.contained??[]),...(scope.damaged??[])];
 let state='impact',stateReason=null;
 const delivery=c.fulfillment?.peakIncrementalUnshipped>0.01;
 if(downtimeHours<=1e-6&&c.rolling.peakIncrementalBacklogUnits<=0.01){
  if(delivery||impact.shippingReadyHour>0){state='shipping-only';stateReason=`No production loss: machines, inspection and job release keep working. Shipping documents are unavailable until hour ${round1(impact.shippingReadyHour)} because they come from ERP${fallbacks.manualShipping?'':' and no manual shipping fallback is enabled'}.`;}
  else{state='none';stateReason=`No modeled production or delivery impact. Unavailable: ${nameList(down,assets)||'none'}. No job release, program, motion, inspection or shipping gate in this template depends on ${down.length===1?'that system':'those systems'}${Object.values(fallbacks).some(Boolean)?' once the enabled fallbacks are applied':''}.`;}
 }
 if(state==='none'){
  // P3: entered technical, scrap and freight costs belong to an incident with a modeled
  // impact. A timing with no production or delivery impact charges no new cash.
  c.economics={...c.economics,rows:[],subtotal:null,unpriced:[],partial:false};
  c.incrementalCashUsd=0;c.incrementalCashPartial=false;c.unpricedItems=[];c.catchupCashUsd=0;c.enteredCashUsd={technical:0,scrap:0,freight:0};
 }
 const businessItAffected=down.some(id=>impact.assetClass[id]==='business_it');
 const shipLate=shipLatePath({impact,p,plant,downtimeHours,state,c,businessItAffected});
 const restoration=Object.entries(impact.assetReadyHours).filter(([,h])=>h>0).map(([assetId,readyHour])=>({assetId,assetClass:impact.assetClass[assetId],readyHour}));
 return {timing:timing.id,label:timing.label,responseId:timing.responseId,scopeLevel,scopeLabel:scope.label??null,restoreHours,state,stateReason,
  noModeledDifference,note,downtimeHours,zeroOutputHours:impact.zeroOutputHours,restartHour:downtimeHours>0?impact.normalOutputHour:0,
  firstOutputHour:impact.firstOutputHour,shippingReadyHour:impact.shippingReadyHour,ordersBehindPeak:c.ordersBehindPeak,productionOrdersBehindPeak:c.productionOrdersBehindPeak,
  queueClearedWorkingDays:c.queueClearedWorkingDays,queueCannotClear:c.queueCannotClear,backToNormalWorkingDays:c.backToNormalWorkingDays,backToNormalElapsedDays:c.backToNormalElapsedDays,incrementalCashUsd:c.incrementalCashUsd,incrementalCashPartial:c.incrementalCashPartial,
  unpricedItems:c.unpricedItems,absorbedIdleLaborUsd:c.absorbedIdleLaborUsd,lostContributionUsd:c.lostContributionUsd,lostUnits:c.lostUnits,contributionAtRiskUsd:c.contributionAtRiskUsd,
  penaltyExposureUsd:c.penaltyExposureUsd,lateOrderDays:c.lateOrderDays,shipmentValueDelayedUsd:c.shipmentValueDelayedUsd,
  scopeLadder:scope.ladder??'template',businessItAffected,shipLate,...Object.fromEntries(NEW_FIELDS.filter(k=>k in c).map(k=>[k,c[k]])),
  _impact:impact,_c:c,_restoration:restoration};
}

/**
 * Day (1-based, calendar) both the production queue and the shipping queue have cleared; 0 when
 * nothing fell behind; null when it does not clear within the horizon. Same rule as the front page.
 */
function clearDay(c,downtimeHours){
 const behind=c.ordersBehindPeak>0.01||c.productionOrdersBehindPeak>0.01;
 if(!behind&&!(downtimeHours>0))return 0;
 if(c.queueCannotClear)return null;
 const production=c.fullQueueClearDay,shipping=c.fulfillment?.queueClearDay;
 const days=[production,shipping].filter(v=>typeof v==='number');
 if(!days.length||(production===null&&c.productionOrdersBehindPeak>0.01)||(shipping===null&&c.ordersBehindPeak>0.01))return null;
 return Math.max(...days)+1;
}

/**
 * Ship-late alternative (owner decision A): the same incident with no catch-up overtime on the
 * incident backlog; regular spare capacity works it off, late-delivery penalties and profit lost at
 * the one-year horizon apply. Each unit is priced once within the path. Never chosen automatically.
 */
function shipLatePath({impact,p,plant,downtimeHours,state,c,businessItAffected}){
 const n=consequences({dayPlan:impact.dayPlan,p,normalOutputHour:impact.normalOutputHour,shippingReadyHour:impact.shippingReadyHour,downtimeHours,noCatchup:true});
 const none=state==='none';
 const path={available:true,state,catchupCashUsd:0,enteredCashUsd:none?{technical:0,scrap:0,freight:0}:n.enteredCashUsd,
  lostUnits:n.lostUnits,lostContributionUsd:n.lostContributionUsd,penaltyExposureUsd:n.penaltyExposureUsd,contributionDelayedUsd:n.contributionDelayedUsd,
  absorbedIdleLaborUsd:c.absorbedIdleLaborUsd,ordersBehindPeak:n.ordersBehindPeak,lateOrderDays:n.lateOrderDays,queueCannotClear:n.queueCannotClear,
  backToNormalElapsedDays:n.backToNormalElapsedDays,businessItAffected};
 const tc=trueCost(path,plant);
 const dayShip=none?0:clearDay(n,downtimeHours),dayOt=none?0:clearDay(c,downtimeHours);
 return {...path,trueCostUsd:tc.trueCostUsd,partial:tc.partial,backToNormalDay:dayShip,overtimeBackToNormalDay:dayOt,
  extraDaysLate:typeof dayShip==='number'&&typeof dayOt==='number'?dayShip-dayOt:null,overtimeLateOrderDays:c.lateOrderDays,
  penaltyUsd:typeof n.penaltyExposureUsd==='number'&&Number(plant?.penaltyPerOrderDay)>0?n.penaltyExposureUsd:0,lostProfitUsd:n.lostContributionUsd};
}

function legacyDetail(r,p){
 const {_impact:i,_c:c}=r;
 return {rolling:c.rolling,recovery:{restartHour:r.restartHour,technicalReadyHour:r.restartHour,scheduledIdleHours:r.downtimeHours,modeledLaborCostUsd:r.absorbedIdleLaborUsd},
  route:{available:true,routeFamily:p.routeFamily,firstOutputHour:i.firstOutputHour,normalOutputHour:i.normalOutputHour,zeroOutputHours:i.zeroOutputHours,
   limitingHours:i.limitingHours,shippingReadyHour:i.shippingReadyHour,stageNormalDailyUnits:{machining:p.capacity,finishing:p.capacity,quality:p.capacity}},
  effect:false,operatingDaysToClear:c.operatingDaysToClear,operatingDaysToClearQueue:c.queueClearedWorkingDays,fullQueueClearDay:c.fullQueueClearDay,
  baselineOverloaded:c.overloaded,continuingCapacityDeficit:c.queueCannotClear,maxQualifiedUnitsPerOperatingDay:c.maxQualified,unitsPerOrder:p.size,
  contributionPerUnit:c.margin,economics:c.economics,strategies:c.strategies,fulfillment:c.fulfillment,initialBacklogUnits:c.initialBacklogUnits,
  alternateShare:p.alternateShare,catchupBenchmark:c.catchupBenchmark,delayedShipmentValueUsd:r.shipmentValueDelayedUsd,
  lostCapacityEquivalentHours:r.downtimeHours,recoveryCurveApplied:false,assetId:null};
}
const publicTiming=r=>{const {_impact,_c,_restoration,...rest}=r;return rest;};

/**
 * @param {object} input
 * @param {Array<object>} input.assets Template assets (21).
 * @param {Array<object>} input.dependencies Template dependency edges.
 * @param {Array<object>} [input.levels] Blast-radius levels; template levels are used when empty.
 * @param {string} input.pathId
 * @param {number} input.level Full blast-radius level of the selected path (board.outcome.blast_radius_level).
 * @param {string} input.band DAY | WEEK | MONTH | QUARTER.
 * @param {DetectionTiming|string} [input.timing] Detection timing or legacy response id.
 * @param {boolean} [input.effectiveResponse] When false, early and during detection do not contain (recognition only).
 * @param {object} input.plant Plant inputs (plantProfiles.js shape).
 * @param {{paper?:boolean,resident?:boolean,independentQa?:boolean,manualShipping?:boolean}} [input.fallbacks]
 * @param {string|null} [input.scenarioKey]
 * @param {number|null} [input.restoreHoursOverride] Internal: replaces R (hours) for the selected timing only. Used by
 *  the faster-response scenario (responseSpeedValue.js). Never wired to a plant input. Equal to the R the selected
 *  timing would use, it reproduces the run without it exactly.
 * @param {boolean} [input.lean] Internal: compute the selected timing only (comparison holds that one timing,
 *  fallbackEffects is empty). For value-only runs; never for a summary the UI renders as the scenario.
 * @returns {ConfiguredRunSummary}
 */
export function configuredRun({assets,dependencies,levels,pathId,level,band,timing='outage',effectiveResponse=true,plant,fallbacks={},scenarioKey=null,scopeLadder=null,restoreHoursOverride=null,lean=false}){
 const selectedTiming=timingById(timing)??timingById('outage');
 const base={mode:'configured',scenarioKey,pathId,band,timing:selectedTiming.id};
 const p=parsePlant(plant);
 if(!p)return unavailable(base,'Plant inputs are incomplete or out of range.');
 if(!Object.hasOwn(RESTORE_HOURS_BY_BAND,band))return unavailable(base,band==='BEYOND'?'Recovery over 3 months is not modeled.':'No recovery duration is set.');
 if(restoreHoursOverride!==null&&!(typeof restoreHoursOverride==='number'&&Number.isFinite(restoreHoursOverride)&&restoreHoursOverride>0))return unavailable(base,'Restoration override must be a positive number of hours.');
 // A1: the OT choice is OT-only (business IT intact), not template level 6. scopeLadder:'template'
 // forces the template levels for that path (reference comparisons and tests).
 const otOnly=pathId===OT_ONLY_PATH_ID&&scopeLadder!=='template';
 const lv=otOnly?OT_ONLY_PROPAGATION_LEVELS:Array.isArray(levels)&&levels.length?levels:TEMPLATE_PROPAGATION_LEVELS;
 if(otOnly)level=OT_ONLY_FULL_LEVEL;
 if(!Number.isInteger(level)||!lv.some(l=>l.level===level))return unavailable(base,'The selected path has no blast-radius level.');
 const fb={paper:Boolean(fallbacks.paper),resident:Boolean(fallbacks.resident),independentQa:Boolean(fallbacks.independentQa),manualShipping:Boolean(fallbacks.manualShipping)};
 const args={assets,dependencies,levels:lv,fullLevel:level,band,effectiveResponse,p,plant,fallbacks:fb};
 const runs=DETECTION_TIMINGS.filter(t=>!lean||t.id===selectedTiming.id).map(t=>runTiming({...args,timing:t,restoreHoursOverride:t.id===selectedTiming.id?restoreHoursOverride:null}));
 const failed=runs.find(r=>r.error);
 if(failed)return unavailable(base,failed.error);
 const sel=runs.find(r=>r.timing===selectedTiming.id);
 const fallbackEffects=lean?[]:[['paper','Manual order intake and paper travelers'],['resident','Resident CNC programs'],['independentQa','Independent inspection records'],['manualShipping','Manual shipping documents']]
  .filter(([k])=>!fb[k]).map(([key,label])=>{const r=runTiming({...args,fallbacks:{...fb,[key]:true},timing:selectedTiming,restoreHoursOverride});
   return {key,label,ordersBehindPeak:r.ordersBehindPeak,downtimeHours:r.downtimeHours,ordersAvoided:round1(sel.ordersBehindPeak-r.ordersBehindPeak),hoursAvoided:round1(sel.downtimeHours-r.downtimeHours)};})
  .filter(f=>f.ordersAvoided>0.01||f.hoursAvoided>0.01).sort((a,b)=>b.ordersAvoided-a.ordersAvoided||b.hoursAvoided-a.hoursAvoided);
 const floorStates=scenarioKey?sel._impact.states.map(s=>({...s,scenario_key:scenarioKey})):sel._impact.states;
 return {...base,available:true,unavailableReason:null,state:sel.state,stateReason:sel.stateReason,downtimeHours:sel.downtimeHours,restartHour:sel.restartHour,
  incrementalCashUsd:sel.incrementalCashUsd,incrementalCashPartial:sel.incrementalCashPartial,unpricedItems:sel.unpricedItems,absorbedIdleLaborUsd:sel.absorbedIdleLaborUsd,
  ordersBehindPeak:sel.ordersBehindPeak,productionOrdersBehindPeak:sel.productionOrdersBehindPeak,queueClearedWorkingDays:sel.queueClearedWorkingDays,queueCannotClear:sel.queueCannotClear,backToNormalWorkingDays:sel.backToNormalWorkingDays,backToNormalElapsedDays:sel.backToNormalElapsedDays,
  penaltyExposureUsd:sel.penaltyExposureUsd,lostContributionUsd:sel.lostContributionUsd,contributionAtRiskUsd:sel.contributionAtRiskUsd,shipmentValueDelayedUsd:sel.shipmentValueDelayedUsd,
  ...Object.fromEntries(NEW_FIELDS.map(k=>[k,sel[k]])),shipLate:sel.shipLate,
  selected:publicTiming(sel),comparison:runs.map(publicTiming),restoration:sel._restoration,fallbackEffects,assumptions:CONFIGURED_RUN_ASSUMPTIONS,floorStates,
  detail:{...legacyDetail(sel,p),variants:runs.map(r=>({choice:r.responseId,label:r.label,scopeLabel:r.scopeLabel,idleHours:r.downtimeHours,orderEquivalents:r.ordersBehindPeak,queueDays:r.queueClearedWorkingDays,labor:r.absorbedIdleLaborUsd,note:r.note,expenses:[{label:'Incremental cash cost',amount:r.incrementalCashUsd}]})),priorities:fallbackEffects.map(f=>({label:f.label,units:f.ordersAvoided*p.size,shipmentUnits:0,days:null}))}};
}

/**
 * Documented-incident replay on the reference plant. Uses the case's recovery
 * checkpoints (validation-owned recoveryCalibration.js) on the single most
 * constrained reference machine, as before M2. Detection timing is not varied.
 * @param {any} input
 * @returns {ConfiguredRunSummary}
 */
export function caseReplayRun({scenarioKey,assetStates,assets,dependencies,board,run=null,plant,caseProfile,startWeekday=0,pathId=null}){
 const base={mode:'case-replay',scenarioKey,pathId:pathId??board?.pathId??null,band:board?.outcome?.band_id??null,timing:'outage'};
 const p=parsePlant(plant);
 if(!p)return unavailable(base,'Plant inputs are incomplete or out of range.');
 if(!scenarioKey||!Array.isArray(assetStates)||!assetStates.length||!caseProfile)return unavailable(base,'Case replay needs the matched reference run and case recovery profile.');
 const affected=new Set(['DIRECT','DAMAGED','DEPENDENT','BLOCKED','STOPPED','CONTAINED']);
 const candidates=assetStates.filter(row=>assets.some(a=>a.id===row.asset_id&&a.kind==='machine')&&affected.has(String(row.state||'').toUpperCase()));
 const selected=[...candidates].sort((a,b)=>(Number.isFinite(b.back_h)?b.back_h:-1)-(Number.isFinite(a.back_h)?a.back_h:-1))[0];
 if(!selected)return unavailable(base,'The reference run has no affected machine to replay against.');
 const sourceHour=nonneg(run?.production_back_h)?run.production_back_h:null;
 const nativeBack=configuredProductionReturn({sourceHour,assetHour:nonneg(selected.back_h)?selected.back_h:null,endpoint:referenceEndpoint(board)});
 const back=caseProfile.fullDay*24;
 const calc=(overrides={},returnHour=back,applyCase=true)=>{
  const input={...plant,...overrides};const [d,s]=String(input.calendar).split(':').map(Number);
  return calculatePlantScenario({scenarioKey,assetStates,assetId:selected.asset_id,response:'discovered',
   inputs:{...input,days:d,shifts:s,startWeekday:applyCase?startWeekday:0,recoveryCurve:applyCase?caseProfile.points??null:null,
    shippingHoldDays:Math.max(num(input.shippingHoldDays),applyCase?num(caseProfile.shippingDay):0),margin:input.margin===0?null:input.margin,dependencies:dependencies??[],
    routeFamily:'single',qa:returnHour,idle:typeof input.idle==='number'&&input.idle>=0?input.idle:null,crew:0,rate:0,baselineReturn:returnHour,
    earlyReturn:0,duringReturn:returnHour,earlyEnabled:false,duringEnabled:false}});
 };
 const result=calc();
 if(!result?.rolling)return unavailable(base,'Case replay could not be calculated for these inputs.');
 const hours=result.recoveryCurveApplied?result.lostCapacityEquivalentHours:result.recovery.scheduledIdleHours;
 const absorbed=p.idle===null?null:money(hours*p.idle);
 const cashRows=(result.economics?.rows??[]).filter(r=>r.label!=='Idle and restoration labor');
 const cash=money(cashRows.reduce((s,r)=>s+r.amount,0));
 const unpriced=(result.economics?.unpriced??[]).filter(l=>l!=='Idle and restoration labor');
 const margin=p.margin>0?p.margin:null;
 const lostUnits=Math.max(0,result.rolling.finalIncrementalBacklogUnits);
 const sizeRows=Object.entries(plantProfiles).map(([key,pp])=>{
  const sim=calc({...pp.inputs,alternateShare:num(plant.alternateShare)});
  return {key,label:pp.label,orders:pp.inputs.orders,capacity:pp.inputs.capacity,calendar:pp.inputs.calendar,available:Boolean(sim?.rolling),
   idleHours:sim?.recovery?.scheduledIdleHours??0,capacityLostHours:sim?.lostCapacityEquivalentHours,
   ordersBehind:sim?.rolling?Math.round(sim.rolling.peakIncrementalBacklogUnits/pp.inputs.size):0,queueDays:sim?.operatingDaysToClearQueue??null,
   partialOperatingCost:sim?.economics?.subtotal??null};
 });
 const independent=nativeBack!==null?calc({alternateShare:0},nativeBack,false):null;
 const referenceComparison=independent?.rolling?{hours:nativeBack,idleHours:independent.recovery.scheduledIdleHours,ordersBehind:Math.round(independent.rolling.peakIncrementalBacklogUnits/p.size),cost:independent.economics?.subtotal??null}:null;
 const productionOrders=round1(result.rolling.peakIncrementalBacklogUnits/p.size);
 const orders=result.fulfillment?round1(result.fulfillment.peakIncrementalUnshipped/p.size):productionOrders;
 const pending=result.fulfillment?.history?result.fulfillment.history.map(h=>h.incrementalPending):[];
 const lateOrderDays=round1(pending.reduce((s,x)=>s+x,0)/p.size);
 const capPerOrder=p.orderValue>0?money(p.orderValue*p.penaltyCapPct/100):null;
 const uncapped=p.penaltyPerOrderDay>0?money(lateOrderDays*p.penaltyPerOrderDay):null;
 const penalty=uncapped===null?null:capPerOrder===null?uncapped:money(Math.min(uncapped,cappedPenaltyExposure(pending,p.size,p.penaltyPerOrderDay,capPerOrder)));
 const recoveredUnits=Math.max(0,result.rolling.peakIncrementalBacklogUnits-lostUnits);
 const enteredCase=hours>0?{technical:p.technical>0?p.technical:0,scrap:p.scrap>0?p.scrap:0,freight:p.freight>0?p.freight:0}:{technical:0,scrap:0,freight:0};
 const extra={...NEW_FIELD_DEFAULTS,shipLate:null,catchupCashUsd:unpriced.length?null:money(Math.max(0,cash-enteredCase.technical-enteredCase.scrap-enteredCase.freight)),enteredCashUsd:enteredCase,scopeLadder:'case-replay',businessItAffected:base.pathId!=='OT_SEVERE'&&base.pathId!==null,recoveredUnits:money(recoveredUnits),contributionDelayedUsd:margin===null?null:money(recoveredUnits*margin),
  penaltyExposureUncappedUsd:uncapped,penaltyCapPct:p.penaltyCapPct,penaltyCapUsdPerOrder:capPerOrder,penaltyCapBinding:penalty!==null&&uncapped!==null&&penalty<uncapped-0.005,
  baselineOverloaded:Boolean(result.baselineOverloaded),baselineAlreadyBehind:p.orders*p.size>p.capacity*(1+p.spare/100)+1e-9};
 return {...base,available:true,unavailableReason:null,state:hours>0?'impact':'none',stateReason:hours>0?null:'The documented recovery curve leaves no lost capacity for this plant.',
  downtimeHours:hours,restartHour:result.recovery.restartHour,incrementalCashUsd:cash,incrementalCashPartial:unpriced.length>0,unpricedItems:unpriced,absorbedIdleLaborUsd:absorbed,
  ordersBehindPeak:orders,productionOrdersBehindPeak:productionOrders,queueClearedWorkingDays:result.operatingDaysToClearQueue,queueCannotClear:Boolean(result.continuingCapacityDeficit),backToNormalWorkingDays:result.workingDaysToClearQueueFromIncident??null,backToNormalElapsedDays:result.rolling.rows.every(r=>r.scenarioBacklogUnits<=0.01)?0:result.fullQueueClearDay===null?null:result.fullQueueClearDay+1,
  penaltyExposureUsd:penalty,lostContributionUsd:margin===null?null:money(lostUnits*margin),
  contributionAtRiskUsd:margin===null?null:money(result.rolling.peakIncrementalBacklogUnits*margin),shipmentValueDelayedUsd:result.delayedShipmentValueUsd??null,
  ...extra,selected:null,comparison:[],restoration:[],fallbackEffects:[],assumptions:CONFIGURED_RUN_ASSUMPTIONS,floorStates:null,
  detail:{...result,economics:{...result.economics,rows:cashRows,subtotal:cashRows.length?cash:null,absorbedIdleLaborUsd:absorbed},sizeRows,referenceComparison,variants:[],priorities:[]}};
}
