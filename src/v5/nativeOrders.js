/**
 * Strict native V5 order-impact presenter. The originating order book remains
 * a fictional Foundry reference until independently tied to customer records.
 * Never join on a V4 Order Impact object or a nearest recovery category.
 */
const numeric=(value,label)=>{
  if(value===null||value===undefined||value==='')return null;
  const n=Number(value);
  if(!Number.isFinite(n)||n<0||n>1e12)throw new Error('Invalid V5 order '+label);
  return n;
};
export function sourceMatchedOrderExamples(scenarioKey,rows,expected=119){
  if(typeof scenarioKey!=='string'||!scenarioKey)throw new Error('Order scenario identity missing');
  if(!Array.isArray(rows)||rows.length!==expected)throw new Error('Incomplete scenario-matched V5 order impact result');
  if(new Set(rows.map(r=>r.order_id)).size!==expected)throw new Error('Duplicate V5 order identity');
  const normalized=rows.map(row=>{
    if(!row||row.scenario_key!==scenarioKey||typeof row.order_id!=='string'||!row.order_id)throw new Error('Foreign or invalid V5 order identity');
    const due=numeric(row.due_h,'due time'),base=numeric(row.baseline_ship_h,'baseline shipment time');
    const ship=numeric(row.ship_h,'shipment time'),delay=numeric(row.ship_delay_h,'delay');
    const days=numeric(row.days_late,'late days'),value=numeric(row.value_usd,'order face value');
    if(due===null||base===null||value===null)
      throw new Error('Missing native V5 order fields');
    if(ship===null){
      if(delay!==null||days!==null||row.status!=='LATE')
        throw new Error('Unshipped V5 order has inconsistent timing or status');
    }else{
      if(delay!==Math.max(0,ship-base))throw new Error('Native V5 order shipment delay does not reconcile');
      const derivedDays=Math.max(0,Math.ceil((ship-due)/24));
      if(days!==derivedDays)throw new Error('Native V5 order late days do not reconcile with due and ship time');
      if(row.status!==(derivedDays>0?'LATE':'ON_TIME'))throw new Error('Native V5 order status does not reconcile');
    }
    return {order_id:row.order_id,customer:String(row.customer??'Undisclosed'),due_h:due,
      status:row.status,baseline_ship_h:base,ship_h:ship,ship_delay_h:delay,days_late:days,
      value_usd:value,penalty_status:row.penalty_status??null,
      penalty_usd_per_day:numeric(row.penalty_usd_per_day,'penalty daily rate'),
      penalty_cap_usd:numeric(row.penalty_cap_usd,'penalty cap')};
  });
  const late=normalized.filter(row=>row.days_late>0);
  const unshipped=normalized.filter(row=>row.ship_h===null).length;
  // Some orders can already be late without an incident. Preserve the
  // baseline distinction rather than claiming every late order was caused
  // by the selected disruption.
  const baselineLateOrders=normalized.filter(row=>row.baseline_ship_h>row.due_h).length;
  const newlyLateOrders=normalized.filter(row=>row.baseline_ship_h<=row.due_h &&
    (row.ship_h===null||row.ship_h>row.due_h)).length;
  const additionallyDelayedOrders=normalized.filter(row=>row.ship_h===null ||
    row.ship_h>row.baseline_ship_h).length;
  return {
    mode:'foundry-native-reference-orders',scenarioKey,totalOrders:expected,
    lateOrders:late.length+unshipped,unshippedOrders:unshipped,
    baselineLateOrders,newlyLateOrders,additionallyDelayedOrders,
    rows:late.sort((a,b)=>b.days_late-a.days_late||b.ship_delay_h-a.ship_delay_h||a.order_id.localeCompare(b.order_id)).slice(0,8),
    allRows:normalized.sort((a,b)=>a.order_id.localeCompare(b.order_id)),
    selection:'Top 8 LATE orders sorted by late days, shipping delay, ID',
    sourceEntry:'Current authorized V5 Order Impact Ontology objects',sourceZipSha256:null
  };
}
