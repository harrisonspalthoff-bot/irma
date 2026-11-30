// Read-only projection of calculated results. Never change the simulation or native rows.
const known=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const money=v=>Math.round((v+Number.EPSILON)*100)/100;
export function financialSummary(result){
 if(!result?.rolling)return null;
 const rows=result.economics?.rows??[];
 const recovery=rows.find(r=>r.label==='Incremental qualified catch-up')?.amount;
 const peak=result.rolling.peakIncrementalBacklogUnits,margin=result.contributionPerUnit;
 return {
  operating:known(result.economics?.subtotal)?result.economics.subtotal:null,
  deferred:known(peak)&&known(margin)?money(peak*margin):null,
  recovery:known(recovery)?recovery:null,
  pricedCategories:rows.map(r=>r.label)
 };
}
// Compare exactly the same priced categories across each valid response.
// If a price is absent in any response it is not silently treated as zero.
export function comparisonPresentation(variants){
 // Three core timings are required; 'late' (later detection) is an optional fourth.
 if(!Array.isArray(variants)||variants.length<3||variants.length>4||new Set(variants.map(v=>v.choice)).size!==variants.length||
 !['actionable','degraded','discovered'].every(id=>variants.some(v=>v.choice===id))||variants.some(v=>!['actionable','degraded','discovered','late'].includes(v.choice)))return null;
 const common=(variants[0].expenses??[]).filter(r=>known(r.amount)&&variants.every(v=>(v.expenses??[]).some(e=>e.label===r.label&&known(e.amount)))).map(r=>r.label);
 return {categories:common,rows:variants.map(v=>({...v,comparableCost:common.length?money(common.reduce((sum,label)=>sum+v.expenses.find(e=>e.label===label).amount,0)):null}))};
}
export function recoveryExplanation(result){
 const r=result?.rolling;
 if(!r?.rows?.length)return null;
 const constrained=r.rows.filter(row=>row.operatingDay&&row.availableCapacityUnits<row.normalCapacityUnits-.01);
 const last=constrained.at(-1)?.dayIndex??-1;
 const later=r.rows.filter(row=>row.operatingDay&&row.dayIndex>last);
 const available=later.length?Math.max(...later.map(row=>row.availableCapacityUnits)):null;
 const intake=r.dailyIncomingUnits;
 const peak=r.peakIncrementalBacklogUnits;
 return {intake,normal:r.normalCapacityUnitsPerOperatingDay,available,
  net:known(available)&&known(intake)?Math.round((available-intake)*100)/100:null,
  peak,constrainedDays:r.productiveDaysConstrained,ordersDuringConstraint:r.newOrdersDuringConstraint,
  queueDays:result.operatingDaysToClearQueue,queueClearDay:result.fullQueueClearDay,
  baselineOverloaded:result.baselineOverloaded,route:Boolean(result.route),
  stageLimits:result.route?Object.entries(result.route.limitingHours??{}).filter(([,h])=>known(h)&&h>0).sort((a,b)=>b[1]-a[1]):[]};
}
