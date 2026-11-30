/**
 * Daily-interval, assumption-based rolling production backlog.
 *
 * Purpose: show why production restart does not equal backlog recovery while
 * new business obligations keep arriving. This is NOT an exact order scheduler,
 * a late-order count, a cyber incident duration forecast or an incident loss.
 *
 * dayPlan must originate from a stated shift/order-intake calendar and a
 * source-identified operational recovery case. No silent outage defaults.
 */
function numeric(value,label,max=1e9){
 if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>max)
  throw new Error(label+' must be a finite nonnegative number');
 return value;
}
const cents=n=>Math.round((n+Number.EPSILON)*100)/100;
function checkedPlan(days){
 if(!Array.isArray(days)||!days.length||days.length>366)
  throw new Error('A documented 1–366 day production/intake plan is required');
 return days.map((day,i)=>{
  if(!day||day.dayIndex!==i||typeof day.operatingDay!=='boolean'||typeof day.orderIntakeDay!=='boolean')
   throw new Error('Daily schedule requires consecutive day indices and explicit production/intake flags');
  const availableCapacityShare=numeric(day.availableCapacityShare,'Available capacity share',1);
  const extraCatchupUnits=day.extraCatchupUnits===undefined?0:numeric(day.extraCatchupUnits,'Extra qualified production capacity');
  if(!day.operatingDay&&(extraCatchupUnits>0||availableCapacityShare!==0))
   throw new Error('A non-operating day cannot have manufacturing capacity');
  if(!day.operatingDay&&day.orderIntakeDay===false&&extraCatchupUnits>0)
   throw new Error('Invalid capacity on shutdown day');
  if(typeof day.basis!=='string'||!day.basis.trim())
   throw new Error('Each day needs a schedule/source/assumption basis');
  return {...day,availableCapacityShare,extraCatchupUnits};
 });
}
/** @param {object} inputs Exact customer estimates or explicitly labeled exercise assumptions. */
export function projectRollingObligations({
 activeCustomers=null,ordersPerIntakeDay,unitsPerOrder,
 normalCapacityUnitsPerOperatingDay,initialUnproducedBacklogUnits=0,
 contributionPerUnitUsd=null,dayPlan,baselineExtraUnitsPerOperatingDay=0
}={}){
 if(activeCustomers!==null){
  numeric(activeCustomers,'Active customer relationships',1e7);
  if(!Number.isInteger(activeCustomers))throw new Error('Active customers must be an integer');
 }
 const orders=numeric(ordersPerIntakeDay,'Incoming orders per intake day');
 const size=numeric(unitsPerOrder,'Units per incoming order');
 if(size===0)throw new Error('Units per incoming order must exceed zero');
 const dailyUnits=numeric(cents(orders*size),'Daily arriving production units',1e12);
 const capacity=numeric(normalCapacityUnitsPerOperatingDay,'Normal daily productive capacity');
 const initial=numeric(initialUnproducedBacklogUnits,'Initial unproduced backlog units',1e12);
 const margin=contributionPerUnitUsd===null?null:numeric(contributionPerUnitUsd,'Contribution per unit');
 const plan=checkedPlan(dayPlan);
 // Optional: catch-up capacity the undisrupted plant would also use (for example when
 // normal demand already exceeds normal capacity). Default 0 keeps prior behavior.
 const baselineExtra=numeric(baselineExtraUnitsPerOperatingDay,'Baseline extra capacity');
 let baseline=initial,disrupted=initial,peakIncremental=0;
 let newOrdersDuringConstraint=0,productiveDaysConstrained=0;
 let lastConstrainedIndex=-1,fullyRecoveredDayIndex=null;
 let totalIncrementalOpportunityUnits=0;
 const rows=[];
 for(const day of plan){
  const arrives=day.orderIntakeDay?dailyUnits:0;
  baseline+=arrives;disrupted+=arrives;
  const normalCapacity=day.operatingDay?capacity:0;
  const actualCapacity=day.operatingDay?capacity*day.availableCapacityShare+day.extraCatchupUnits:0;
  const baselineMade=Math.min(baseline,normalCapacity+(day.operatingDay?baselineExtra:0));
  const scenarioMade=Math.min(disrupted,actualCapacity);
  baseline=Math.max(0,cents(baseline-baselineMade));
  disrupted=Math.max(0,cents(disrupted-scenarioMade));
  const extraBacklog=Math.max(0,cents(disrupted-baseline));
  peakIncremental=Math.max(peakIncremental,extraBacklog);
  if(day.operatingDay&&day.availableCapacityShare<1){
   productiveDaysConstrained++;
   lastConstrainedIndex=day.dayIndex;
   if(day.orderIntakeDay)newOrdersDuringConstraint+=orders;
  }
  totalIncrementalOpportunityUnits+=Math.max(0,normalCapacity-actualCapacity);
  rows.push({
   dayIndex:day.dayIndex,orderIntakeDay:day.orderIntakeDay,
   operatingDay:day.operatingDay,constrained:day.operatingDay&&day.availableCapacityShare<1,newOrders:day.orderIntakeDay?orders:0,
   newUnits:arrives,normalCapacityUnits:normalCapacity,
   availableCapacityUnits:cents(actualCapacity),
   baselineProducedUnits:cents(baselineMade),scenarioProducedUnits:cents(scenarioMade),
   baselineBacklogUnits:baseline,scenarioBacklogUnits:disrupted,
   incrementalBacklogUnits:extraBacklog,backlogOrderEquivalents:cents(extraBacklog/size),
   contributionDelayedUsd:margin===null?null:cents(extraBacklog*margin),
   basis:day.basis
  });
 }
 if(lastConstrainedIndex>=0){
  const firstClear=rows.find(r=>r.dayIndex>=lastConstrainedIndex&&r.incrementalBacklogUnits<=0.01);
  fullyRecoveredDayIndex=firstClear?.dayIndex??null;
 }
 return {
  classification:'assumption-based-rolling-production-backlog',
  customerRelationships:activeCustomers,
  ordersPerIntakeDay:orders,unitsPerOrder:size,normalCapacityUnitsPerOperatingDay:capacity,
  dailyIncomingUnits:dailyUnits,productiveDaysConstrained,
  newOrdersDuringConstraint:cents(newOrdersDuringConstraint),
  peakIncrementalBacklogUnits:peakIncremental,
  finalIncrementalBacklogUnits:rows.at(-1).incrementalBacklogUnits,
  finalIncrementalOrderEquivalents:rows.at(-1).backlogOrderEquivalents,
  fullyRecoveredDayIndex,
  fullyRecoveredWithinHorizon:lastConstrainedIndex>=0?fullyRecoveredDayIndex!==null:null,
  additionalCapacityNeededToRecover:
   lastConstrainedIndex>=0&&fullyRecoveredDayIndex===null,
  maximumScheduledCapacityUnavailableUnits:cents(totalIncrementalOpportunityUnits),
  rows,
  lateOrders:null,cancelledOrders:null,permanentLostMarginUsd:null,avoidedCyberLossUsd:null,
  scope:'No due dates, product mix, quality release, materials, labor availability or contract clauses modeled. Customer count is context only; it does not change throughput or imply all customers are affected. Order-equivalents and deferred contribution are NOT verified late orders or actual financial loss.'
 };
}
