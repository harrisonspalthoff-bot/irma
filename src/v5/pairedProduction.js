/**
 * Pure, explicitly ASSUMPTION-BASED production/order scheduling sensitivity.
 * An engineer must supply actual unit requirements, capacity windows, outages,
 * inventory, shipment gates, and approved alternate shifts.
 * IMPORTANT: detectedAt is NOT an input. Detection does not determine outage
 * windows unless a separately validated containment model supplies them.
 * No "unrecoverable percentage", total cyber loss, or claimed avoided loss.
 */
function num(value,label){
  if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>1e9)throw new Error(label+' requires a nonnegative finite number');
  return value;
}
function window(row,label,withRate=false){
  if(!row||typeof row!=='object')throw new Error(label+' requires a window object');
  const start=num(row.startHour,label+' startHour'),end=num(row.endHour,label+' endHour');
  if(end<=start)throw new Error(label+' endHour must exceed startHour');
  const parsed={startHour:start,endHour:end};
  if(withRate)parsed.unitsPerHour=num(row.unitsPerHour,label+' unitsPerHour');
  return parsed;
}
function overlaps(row,a,b){return row.startHour<b&&row.endHour>a}
function isInside(row,time){return time>=row.startHour&&time<row.endHour}
function distinct(values){return [...new Set(values)].sort((a,b)=>a-b)}
function atMostHorizon(values,horizon){return values.filter(x=>x<=horizon)}
function validateCase(c){
  if(!c||typeof c.id!=='string'||!c.id.trim())throw new Error('Case ID required');
  const unavailable=(c.productionUnavailable??[]).map((r,i)=>window(r,'Production outage '+i));
  const shipping=(c.shippingUnavailable??[]).map((r,i)=>window(r,'Shipping outage '+i));
  const extra=(c.additionalCapacity??[]).map((r,i)=>window(r,'Additional capacity '+i,true));
  return {id:c.id,unavailable,shipping,extra};
}
export function simulateOrderQueue({orders,productionWindows,finishedGoodsUnits=0,horizonHour,cases}){
  if(!Array.isArray(orders)||orders.length===0)throw new Error('One or more firm order requirements are required');
  if(!Array.isArray(productionWindows)||!productionWindows.length)throw new Error('Production capacity windows required');
  if(!Array.isArray(cases)||!cases.length)throw new Error('One or more production cases required');
  const horizon=num(horizonHour,'Horizon');
  if(horizon<=0)throw new Error('Horizon must exceed zero');
  const inventory=num(finishedGoodsUnits,'Finished-goods inventory');
  const windows=productionWindows.map((row,i)=>window(row,'Planned production '+i,true));
  if(windows.some(w=>w.endHour>horizon))throw new Error('Production window extends beyond horizon');
  if(new Set(cases.map(c=>c?.id)).size!==cases.length)throw new Error('Duplicate case IDs');
  const demand=orders.map((order,i)=>{
    if(!order||typeof order.orderId!=='string'||!order.orderId.trim())throw new Error('Order '+i+' requires ID');
    return {orderId:order.orderId,units:num(order.units,'Order '+order.orderId+' units'),dueHour:num(order.dueHour,'Order '+order.orderId+' dueHour')};
  });
  if(new Set(demand.map(o=>o.orderId)).size!==demand.length)throw new Error('Duplicate order IDs');
  demand.sort((a,b)=>a.dueHour-b.dueHour||a.orderId.localeCompare(b.orderId));
  const baseCases=cases.map(validateCase);
  if(baseCases.some(c=>[...c.unavailable,...c.shipping,...c.extra].some(w=>w.endHour>horizon)))throw new Error('Scenario window extends beyond horizon');
  const run=()=>{
    return baseCases.map(c=>{
      const boundaries=distinct(atMostHorizon([0,horizon,...windows.flatMap(w=>[w.startHour,w.endHour]),...c.unavailable.flatMap(w=>[w.startHour,w.endHour]),...c.extra.flatMap(w=>[w.startHour,w.endHour])],horizon));
      const intervals=[];
      let accumulated=inventory;
      for(let i=0;i<boundaries.length-1;i++){
        const [a,b]=[boundaries[i],boundaries[i+1]];
        const m=(a+b)/2;
        let rate=windows.filter(w=>isInside(w,m)).reduce((s,w)=>s+w.unitsPerHour,0)
          +c.extra.filter(w=>isInside(w,m)).reduce((s,w)=>s+w.unitsPerHour,0);
        if(c.unavailable.some(w=>isInside(w,m)))rate=0;
        const increment=rate*(b-a);
        intervals.push({startHour:a,endHour:b,rate,startUnits:accumulated,endUnits:accumulated+increment});
        accumulated+=increment;
      }
      let needed=0;
      const outcomes=demand.map(o=>{
        needed+=o.units;
        let complete=null;
        if(needed<=inventory)complete=0;
        else{
          const interval=intervals.find(v=>v.rate>0&&needed<=v.endUnits+1e-9);
          if(interval)complete=interval.startHour+(needed-interval.startUnits)/interval.rate;
        }
        let shipped=complete;
        if(shipped!==null){
          // An unavailable shipping system can hold completed orders; no sale is presumed lost.
          for(let k=0;k<=c.shipping.length;k++){
            const closure=c.shipping.find(w=>isInside(w,shipped));
            if(!closure)break;
            shipped=closure.endHour;
          }
          if(shipped>horizon)shipped=null;
        }
        const delayed=shipped===null?null:shipped>o.dueHour+1e-9;
        return {...o,productionCompleteHour:complete,shipHour:shipped,late:delayed,delayHours:shipped===null?null:Math.max(0,shipped-o.dueHour)};
      });
      return {caseId:c.id,classification:'illustrative-order-scheduling-sensitivity',
        outputs:outcomes,lateOrders:outcomes.filter(o=>o.late===true).length,
        onTimeOrders:outcomes.filter(o=>o.late===false).length,
        unfulfilledByHorizon:outcomes.filter(o=>o.shipHour===null).length,
        totalUnitsProduced:Math.max(0,accumulated-inventory),
        lostSalesUsd:null,avoidedLossUsd:null};
    });
  };
  const results=run();
  return {results,comparisonBasis:'same-plant-schedule-and-orders; operator-defined different outage/alternate-capacity windows',
    causalDetectionSavingsUsd:null,sourceStatus:'ASSUMPTION-BASED: production windows must be verified. Not a measured detection-attributable benefit.',
    caveat:'FIFO single-bottleneck allocation, no setup times, multiple routings, QA holds, shipment batch constraints, or customer cancellation rules. Do not report a site-specific forecast without operations review.'};
}
