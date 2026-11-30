import {projectRollingObligations} from './rollingObligations.js';
const round=n=>Math.round(n*100)/100;
const nonnegative=n=>Number.isFinite(n)&&n>=0;
// Identical initial stock in both cases; separate from unfinished production.
export function projectFulfillment({rows,inventoryDays=0,shippingHoldDays=0,dailyIncomingUnits,initialBacklogUnits=0}){
 if(!Array.isArray(rows)||!rows.length||![inventoryDays,shippingHoldDays,dailyIncomingUnits,initialBacklogUnits].every(nonnegative))return null;
 const openingInventory=round(inventoryDays*dailyIncomingUnits);
 let stock=openingInventory,baseStock=openingInventory,pending=round(initialBacklogUnits),basePending=round(initialBacklogUnits),peak=0;
 const history=[];
 for(const r of rows){
  stock=round(stock+r.scenarioProducedUnits);baseStock=round(baseStock+r.baselineProducedUnits);
  pending=round(pending+r.newUnits);basePending=round(basePending+r.newUnits);
  if(r.operatingDay){
   const b=Math.min(baseStock,basePending);baseStock=round(baseStock-b);basePending=round(basePending-b);
   if(r.dayIndex>=shippingHoldDays){const q=Math.min(stock,pending);stock=round(stock-q);pending=round(pending-q);}
  }
  peak=Math.max(peak,round(pending-basePending));
  history.push({dayIndex:r.dayIndex,scenarioPending:pending,baselinePending:basePending,incrementalPending:Math.max(0,round(pending-basePending))});
 }
 const lastConstraint=rows.filter(r=>r.operatingDay&&(r.dayIndex<shippingHoldDays||(r.constrained??r.availableCapacityUnits<r.normalCapacityUnits))).at(-1)?.dayIndex??-1;
 const queueClearDay=history.find(r=>r.dayIndex>=lastConstraint&&r.scenarioPending<=.01)?.dayIndex??null;
 return {openingInventory,shippingHoldDays,initialBacklogUnits,peakIncrementalUnshipped:peak,unshippedAtHorizon:pending,remainingStock:stock,queueClearDay,history};
}
// Reuse the same rolling production engine and daily calendar.
export function recoveryStrategies({dayPlan,orders,size,capacity,spare,recoveryDayCost,restart,initialBacklogUnits=0,extraCapacityHourlyRate=null,shiftHours=8,baselineExtraForSpare=null}){
 if(![spare,recoveryDayCost,restart].every(nonnegative))return [];
 return [...new Set([0,spare])].sort((a,b)=>a-b).map(pct=>{
  // extraCatchupShare (optional, 0 to 1): share of machines running that day, so catch-up
  // hours are only worked on machines that can run. Absent: the whole plant (legacy).
  const plan=dayPlan.map(d=>({...d,extraCatchupUnits:d.operatingDay&&(d.extraEligible??(d.dayIndex*24>=restart))?capacity*pct/100*(d.extraCatchupShare??1):0}));
  const rolling=projectRollingObligations({ordersPerIntakeDay:orders,unitsPerOrder:size,normalCapacityUnitsPerOperatingDay:capacity,initialUnproducedBacklogUnits:initialBacklogUnits,dayPlan:plan,baselineExtraUnitsPerOperatingDay:typeof baselineExtraForSpare==='function'?baselineExtraForSpare(pct):0});
  const last=rolling.rows.filter(r=>r.constrained??r.availableCapacityUnits<r.normalCapacityUnits).at(-1)?.dayIndex??-1;
  const clear=rolling.rows.find(r=>r.dayIndex>=last&&r.scenarioBacklogUnits<=.01)?.dayIndex??null;
  const days=clear===null?null:rolling.rows.filter(r=>r.operatingDay&&r.dayIndex>last&&r.dayIndex<=clear).length;
  // Attribute only extra production needed to close the incident-created gap,
  // not overtime needed for chronic pre-incident overload.
  let extraUnits=0,attributableExtraDays=0;
  for(const [index,r] of rolling.rows.entries()){
   const regularCapacity=r.normalCapacityUnits*plan[index].availableCapacityShare;
   const usedExtra=Math.max(0,r.scenarioProducedUnits-regularCapacity);
   const priorGap=index>0?rolling.rows[index-1].incrementalBacklogUnits:0;
   const displacedBaseline=Math.max(0,r.baselineProducedUnits-regularCapacity);
   const attributable=Math.min(usedExtra,Math.max(0,priorGap+displacedBaseline));
   extraUnits+=attributable;
   if(attributable>0.00001)attributableExtraDays++;
  }
  const extraEquivalentHours=capacity>0?round(extraUnits/capacity*shiftHours):null;
  const cost=pct===0?0:recoveryDayCost>0?round(attributableExtraDays*recoveryDayCost):extraCapacityHourlyRate!==null&&nonnegative(extraCapacityHourlyRate)&&extraEquivalentHours!==null?round(extraUnits/capacity*shiftHours*extraCapacityHourlyRate):null;
  return {spare:pct,days,cost,extraEquivalentHours,attributableExtraDays,priceBasis:pct===0?'No extra capacity':recoveryDayCost>0?'Operator-specified daily cost':extraCapacityHourlyRate!==null?'Incident-attributable extra output × benchmark equivalent-hour cost; horizon-limited':'Not priced'};
 });
}
