/**
 * Separately scoped contract sensitivity. No unconditional "penalty" and no
 * inferred legal entitlement, payment, claim or liability. Requires explicit
 * per-order applicability, shipping/due dates and clause basis.
 * Never add a conditional scenario amount to the core operating subtotal.
 */
const money=n=>Math.round((n+Number.EPSILON)*100)/100;
function nonnegative(v,label){
 if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>1e12)
  throw new Error(label+' must be a finite nonnegative number');
 return v;
}
function penalty(ship,due,{graceDays,rateUsdPerLateDay,capUsdPerOrder}){
 const beyond=Math.max(0,Math.ceil((ship-due)/24-graceDays-1e-9));
 return money(Math.min(beyond*rateUsdPerLateDay,capUsdPerOrder));
}
export function conditionalContractExposure({
 orders,clause,coveredOrderIds
}={}){
 if(!Array.isArray(orders)||!orders.length)throw new Error('Exact per-order shipping schedule is required');
 if(!clause||!['document-verified','illustrative-assumption'].includes(clause.basis))
  throw new Error('Clause basis must be document-verified or illustrative-assumption');
 if(typeof clause.description!=='string'||!clause.description.trim())
  throw new Error('Contract clause description is required');
 if(clause.basis==='document-verified'&&(!clause.sourceId||typeof clause.sourceId!=='string'))
  throw new Error('Verified clause requires source reference');
 const terms={
  graceDays:nonnegative(clause.graceDays,'Grace period'),
  rateUsdPerLateDay:nonnegative(clause.rateUsdPerLateDay,'Daily late charge'),
  capUsdPerOrder:nonnegative(clause.capUsdPerOrder,'Per-order cap')
 };
 if(!Array.isArray(coveredOrderIds)||!coveredOrderIds.length||
  new Set(coveredOrderIds).size!==coveredOrderIds.length)
  throw new Error('Explicit covered order IDs are required');
 const coverage=new Set(coveredOrderIds),seen=new Set(),items=[];
 for(const row of orders){
  if(!row||typeof row.orderId!=='string'||!row.orderId||seen.has(row.orderId))
   throw new Error('Invalid or duplicate order identity');
  seen.add(row.orderId);
  if(!coverage.has(row.orderId))continue;
  const due=nonnegative(row.dueHour,'Due time'),
    base=nonnegative(row.baselineShipHour,'Baseline shipment time');
  const ship=row.scenarioShipHour===null?null:nonnegative(row.scenarioShipHour,'Scenario shipment time');
  const baseline=penalty(base,due,terms);
  const scenario=ship===null?null:penalty(ship,due,terms);
  items.push({orderId:row.orderId,baselineConditionalUsd:baseline,
    scenarioConditionalUsd:scenario,
    incrementalConditionalUsd:scenario===null?null:money(Math.max(0,scenario-baseline)),
    shipmentTimeUnknown:ship===null});
 }
 if(coverage.size!==items.length)throw new Error('Covered order missing from exact queue');
 const unknown=items.filter(x=>x.shipmentTimeUnknown).map(x=>x.orderId);
 const complete=unknown.length===0;
 return {
  classification:'conditional-contract-sensitivity',
  clauseBasis:clause.basis,clauseSourceId:clause.sourceId??null,
  coveredOrders:items.length,unknownShipmentOrderIds:unknown,
  complete,
  baselineConditionalUsd:money(items.reduce((s,x)=>s+x.baselineConditionalUsd,0)),
  scenarioConditionalUsd:complete?money(items.reduce((s,x)=>s+x.scenarioConditionalUsd,0)):null,
  incrementalConditionalUsd:complete?money(items.reduce((s,x)=>s+x.incrementalConditionalUsd,0)):null,
  items,
  legallyIncurredUsd:null,
  note:'Contract applicability, grace/notice requirements, exclusions, enforceability, customer waiver and actual payments are not determined. Conditional exposure is separate from operating cost and is not a confirmed legal penalty.'
 };
}
