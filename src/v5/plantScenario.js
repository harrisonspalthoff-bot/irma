import {operationalRecovery} from './operationalRecovery.js';
import {projectRollingObligations} from './rollingObligations.js';
import {projectFulfillment,recoveryStrategies} from './operatingSensitivity.js';
import {projectRouteCapacity} from './routeCapacity.js';
import {configuredEconomicExposure} from './economicExposure.js';
import {delayedShipmentValue,overtimeRateForIdle} from './industryBenchmarks.js';
import {recoveryShareAt} from './recoveryCalibration.js';

const horizonDays=366;
const qualifiedStates=new Set(['AVAILABLE','OK','UNAFFECTED','NONE','ALTERNATE']);
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;

/** Operator operating scenario, never an overwrite of Foundry source rows. */
/** @returns {any} */
export function calculatePlantScenario({scenarioKey,assetStates,assetId,inputs,response}){
 if(!scenarioKey||!assetId||!assetStates?.some(row=>row.asset_id===assetId&&row.scenario_key===scenarioKey))return null;
 const {orders,size,capacity,days,shifts,margin,qa,idle,crew,rate,investment,
  baselineReturn,earlyReturn,duringReturn,earlyEnabled,duringEnabled,spare:spareInput=0,inventoryDays=0,shippingHoldDays=0,recoveryDayCost=0,alternateShare=0,routeFamily='single',dependencies=[],paper=0,resident=0,independentQa=0,manualShipping=0,technical=0,scrap=0,freight=0,initialBacklogDays=0,orderValue=0,startWeekday=0,recoveryCurve=null}=inputs;
 if(!Number.isInteger(startWeekday)||startWeekday<0||startWeekday>6||(recoveryCurve!==null&&(routeFamily!=='single'||recoveryShareAt(recoveryCurve,0)===null)))return null;
 if(![orders,size,capacity,days,shifts].every(valid)||size===0||days<1||days>7||!Number.isInteger(days)||!Number.isInteger(shifts)||shifts<1||shifts>3||!valid(spareInput)||spareInput>100||!valid(alternateShare)||alternateShare>100||!valid(initialBacklogDays)||initialBacklogDays>366)return null;
 const shiftHours=8*shifts;
 const spare=spareInput;
 const operating=index=>(index+startWeekday)%7<days;
 const productionWindows=Array.from({length:horizonDays},(_,index)=>index)
  .filter(operating).map(index=>({startHour:index*24,endHour:index*24+shiftHours,unitsPerHour:capacity/shiftHours}));
 const native=assetStates.find(row=>row.asset_id===assetId);
 const plannedReturn=baselineReturn??(qualifiedStates.has(String(native.state).toUpperCase())?0:native.back_h??null);
 const intervention=response==='actionable'&&earlyEnabled?earlyReturn:response==='degraded'&&duringEnabled?duringReturn:null;
 const effect=valid(intervention)&&valid(plannedReturn)&&intervention<plannedReturn;
 const availableAtHour=effect?intervention:baselineReturn;
 const availabilityOverrides=availableAtHour===null||availableAtHour===undefined?[]:[{assetId,availableAtHour,
  basis:'operator-assumption',reason:effect?'Illustrative successful authorized intervention changes this one bottleneck':'Source-qualified hypothetical recovery case, not verified production'}];
 const recovery=operationalRecovery({scenarioKey,assetStates,requiredProductionAssets:[assetId],
  availabilityOverrides,qaReleasedAtHour:qa,productionWindows,horizonHour:horizonDays*24,
  labor:[idle,crew,rate].every(v=>v!==null&&v!==undefined)?{idleUsdPerScheduledHour:idle,restorationCrewHours:crew,restorationCrewUsdPerHour:rate}:null});
 if((recovery.restartHour===null&&routeFamily==='single')||capacity===0)return {recovery,rolling:null,effect:false,investment,unitsPerOrder:size,contributionPerUnit:margin,operatingDaysToClear:null,operatingDaysToClearQueue:null,operatingDaysToClearFromIncident:null,workingDaysToClearQueueFromIncident:null,backlogAtRestart:null,assetId};
 const restart=recovery.restartHour??horizonDays*24;
 let dayPlan=Array.from({length:horizonDays},(_,index)=>{
  const open=operating(index);
  const lostHours=Math.max(0,Math.min(shiftHours,restart-index*24));
  const phaseShare=recoveryCurve?recoveryShareAt(recoveryCurve,index):0;
  return {dayIndex:index,operatingDay:open,orderIntakeDay:open,
   availableCapacityShare:open?1-(lostHours/shiftHours)*(1-phaseShare)*(1-alternateShare/100):0,
   extraCatchupUnits:open&&index*24>=restart?capacity*spare/100:0,
   basis:recoveryCurve?'Checkpoint-conditioned local curve; interpolated shares and full-return assumptions':'Illustrative source-aligned restart, operator shift calendar and qualified catch-up capacity'};
 });
 const route=routeFamily==='single'?null:projectRouteCapacity({scenarioKey,assetStates,dependencies,routeFamily,capacity,days,shifts,spare,alternateShare,paper,resident,independentQa,manualShipping,override:effect?{assetId,availableAtHour}:null});
 if(routeFamily!=='single'&&!route?.available)return {recovery,rolling:null,route,routeUnavailable:true,assetId,effect:false};
 if(route?.available)dayPlan=route.dayPlan;
 const lostCapacityEquivalentHours=dayPlan.reduce((sum,d)=>sum+(d.operatingDay?shiftHours*(1-d.availableCapacityShare):0),0);
 const initialBacklogUnits=orders*size*initialBacklogDays;
 const rolling=projectRollingObligations({ordersPerIntakeDay:orders,unitsPerOrder:size,
  normalCapacityUnitsPerOperatingDay:capacity,initialUnproducedBacklogUnits:initialBacklogUnits,contributionPerUnitUsd:margin,dayPlan});
 const restartDay=Math.floor((route?.normalOutputHour??restart)/24);
 const lastConstrainedDay=rolling.rows.filter(row=>row.availableCapacityUnits<row.normalCapacityUnits).at(-1)?.dayIndex??-1;
 const clear=rolling.fullyRecoveredDayIndex;
 const backlogAtRestart=rolling.rows[Math.max(0,restartDay-1)]?.incrementalBacklogUnits??0;
 const operatingDaysToClear=rolling.peakIncrementalBacklogUnits===0?0:clear===null?null:
  rolling.rows.filter(row=>row.operatingDay&&row.dayIndex>lastConstrainedDay&&row.dayIndex<=clear).length;
 // Critical distinction: erasing an incident-created gap does not clear the total
 // order queue when the undisrupted plant is overloaded by daily demand.
 const fullQueueClearDay=rolling.rows.find(row=>row.dayIndex>=lastConstrainedDay&&row.scenarioBacklogUnits<=0.01)?.dayIndex??null;
 // P2: monotone measures counted from the incident start (working days through the clear
 // day). The after-restart counts above can fall when an outage ends mid-shift.
 const workingDaysThrough=day=>rolling.rows.filter(row=>row.operatingDay&&row.dayIndex<=day).length;
 const operatingDaysToClearFromIncident=rolling.peakIncrementalBacklogUnits===0?0:clear===null?null:workingDaysThrough(clear);
 const workingDaysToClearQueueFromIncident=rolling.rows.every(r=>r.scenarioBacklogUnits<=0.01)?0:fullQueueClearDay===null?null:workingDaysThrough(fullQueueClearDay);
 const operatingDaysToClearQueue=rolling.peakIncrementalBacklogUnits===0&&rolling.rows.every(r=>r.scenarioBacklogUnits<=0.01)?0:
  fullQueueClearDay===null?null:rolling.rows.filter(row=>row.operatingDay&&row.dayIndex>lastConstrainedDay&&row.dayIndex<=fullQueueClearDay).length;
 const maxQualifiedUnitsPerOperatingDay=capacity*(1+spare/100);
 const baselineOverloaded=rolling.dailyIncomingUnits>capacity;
 const continuingCapacityDeficit=rolling.dailyIncomingUnits>=maxQualifiedUnitsPerOperatingDay&&rolling.peakIncrementalBacklogUnits>0;
 // D3: one monotonic overtime formula for any entered rate; never drop the catch-up row.
 const catchupBenchmark=overtimeRateForIdle(idle);
 const strategies=recoveryStrategies({dayPlan,orders,size,capacity,spare,recoveryDayCost,restart:route?.normalOutputHour??restart,initialBacklogUnits,extraCapacityHourlyRate:catchupBenchmark?.rate??null,shiftHours});
 // P1: with no outage and no backlog there is no incident, so entered incident costs are not charged.
 const noImpact=rolling.peakIncrementalBacklogUnits===0&&lostCapacityEquivalentHours===0&&(recovery.scheduledIdleHours??0)===0;
 const economics=configuredEconomicExposure({labor:recovery.modeledLaborCostUsd,strategies:noImpact?[]:strategies,spare:noImpact?0:spare,technical:noImpact?0:technical,scrap:noImpact?0:scrap,freight:noImpact?0:freight,protection:investment});
 const fulfillment=route&&route.shippingReadyHour===null?null:projectFulfillment({rows:rolling.rows,inventoryDays,shippingHoldDays:Math.max(shippingHoldDays,route?Math.ceil(route.shippingReadyHour/24):0),dailyIncomingUnits:rolling.dailyIncomingUnits,initialBacklogUnits});
 return {recovery,rolling,effect,investment,unitsPerOrder:size,contributionPerUnit:margin,operatingDaysToClear,operatingDaysToClearFromIncident,workingDaysToClearQueueFromIncident,
  operatingDaysToClearQueue,fullQueueClearDay,baselineOverloaded,continuingCapacityDeficit,maxQualifiedUnitsPerOperatingDay,
  backlogAtRestart,assetId,alternateShare,route,economics,initialBacklogUnits,lostCapacityEquivalentHours:Math.round(lostCapacityEquivalentHours*100)/100,recoveryCurveApplied:Boolean(recoveryCurve),fulfillment,catchupBenchmark,delayedShipmentValueUsd:delayedShipmentValue({fulfillment,unitsPerOrder:size,orderValue}),strategies};
}
