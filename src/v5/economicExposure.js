import {conditionalContractExposure} from './conditionalContractExposure.js';
const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const money=n=>Math.round((n+Number.EPSILON)*100)/100;
// An explicit partial cost ledger; no estimates for omitted cost categories.
export function configuredEconomicExposure({labor=null,strategies=[],spare=0,technical=0,scrap=0,freight=0,protection=0}={}){
 const extra=spare>0?strategies.find(s=>s.spare===spare)?.cost??null:null;
 const rows=[['Idle and restoration labor',labor],['Incremental qualified catch-up',extra],
 ['Additional technical response (non-overlapping)',technical>0?technical:null],
 ['Scrap and rework',scrap>0?scrap:null],['Expedited freight',freight>0?freight:null]]
 .filter(([,n])=>valid(n)).map(([label,amount])=>({label,amount:money(amount)}));
 const subtotal=rows.length?money(rows.reduce((s,r)=>s+r.amount,0)):null;
 // Never drop a needed row silently: list what was required but could not be priced.
 const unpriced=[...(labor===null||labor===undefined?['Idle and restoration labor']:[]),...(spare>0&&!valid(extra)?['Incremental qualified catch-up']:[])];
 return {rows,subtotal,unpriced,partial:unpriced.length>0,annualProtection:protection>0&&valid(protection)?money(protection):null,completeIncidentCost:null,expectedAnnualSavings:null,roi:null};
}
// Source reference only. Opt-in hypothetical coverage of rate/cap rows, not
// an assertion that any order is actually subject to a clause.
export function referenceContractSensitivity({orderExamples,scenarioKey,graceDays}){
 if(!orderExamples||orderExamples.scenarioKey!==scenarioKey||!Array.isArray(orderExamples.allRows)||
 !valid(graceDays))return null;
 const covered=orderExamples.allRows.filter(r=>valid(r.penalty_usd_per_day)&&r.penalty_usd_per_day>0&&valid(r.penalty_cap_usd)&&r.penalty_cap_usd>0);
 if(!covered.length)return null;
 const results=covered.map(r=>conditionalContractExposure({
  orders:[{orderId:r.order_id,dueHour:r.due_h,baselineShipHour:r.baseline_ship_h,scenarioShipHour:r.ship_h}],
  coveredOrderIds:[r.order_id],clause:{basis:'illustrative-assumption',description:'Assume reference row is covered; grace chosen by operator',graceDays,rateUsdPerLateDay:r.penalty_usd_per_day,capUsdPerOrder:r.penalty_cap_usd}
 }));
 const complete=results.every(r=>r.complete);
 return {coveredOrders:results.length,unknownShipmentOrders:results.filter(r=>!r.complete).length,graceDays,
 baseline:money(results.reduce((s,r)=>s+r.baselineConditionalUsd,0)),
 incremental:complete?money(results.reduce((s,r)=>s+r.incrementalConditionalUsd,0)):null,legallyIncurred:null};
}
