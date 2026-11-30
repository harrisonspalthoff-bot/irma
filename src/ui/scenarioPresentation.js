/**
 * Plain-language presentation of ConfiguredRunSummary objects (src/v5/configuredRun.js).
 *
 * Pure and display-only. Every number shown on the front page, in the board brief and in
 * the timing comparison comes from these functions, which read only the summary objects
 * and the plant inputs the summaries were computed from. No model arithmetic lives here:
 * the only calculations are unit conversions (scheduled hours to working days, hours to
 * elapsed days) and differences between two summaries for the delta labels.
 */

export const TIMING_ORDER=Object.freeze(['early','during','outage','later']);
/** @type {Readonly<Record<string,{label:string,detail:string,phrase:string,compare:string}>>} */
export const TIMING_TEXT=Object.freeze({
 early:{label:'Early warning',detail:'An alert before systems fail',phrase:'Detected with early warning',compare:'early warning'},
 during:{label:'During disruption',detail:'While systems are failing',phrase:'Detected during disruption',compare:'detecting during disruption'},
 outage:{label:'At outage',detail:'When production stops',phrase:'Detected at outage',compare:'detection at outage'},
 later:{label:'Later',detail:'After the outage has spread',phrase:'Detected later',compare:'later detection'}
});
/** Line colors for the four timings, ordered from least to most severe. */
/** @type {Readonly<Record<string,string>>} */
export const TIMING_COLOR=Object.freeze({early:'#77dcc6',during:'#82bde6',outage:'#e9b360',later:'#fa7885'});

const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
export function money(n){return typeof n==='number'&&Number.isFinite(n)?usd.format(Math.round(n)):null;}
export function whole(n){return Math.round(n).toLocaleString('en-US');}
function oneDecimal(n){const r=Math.round(n*10)/10;return Number.isInteger(r)?r.toLocaleString('en-US'):r.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1});}
const plural=(n,word)=>n===1?word:word+'s';
/** Oxford-comma list: 'A', 'A and B', 'A, B, and C'. */
export function listText(items){
 if(items.length<=2)return items.join(' and ');
 return items.slice(0,-1).join(', ')+', and '+items[items.length-1];
}

/** Scheduled hours in one working day for the plant schedule, e.g. '5:2' gives 16. */
export function hoursPerWorkingDay(plant){
 const shifts=Number(String(plant?.calendar??'').split(':')[1]);
 return Number.isInteger(shifts)&&shifts>=1?8*shifts:8;
}
/** Working days of full-plant output for a number of scheduled hours. */
export function workingDays(hours,plant){return hours/hoursPerWorkingDay(plant);}
export function formatWorkingDays(days){
 if(days<=0)return '0 working days';
 if(days<1)return 'under 1 working day';
 const v=days<10?oneDecimal(days):whole(days);
 return v+' '+plural(Number(v),'working day');
}
function formatDayCount(days){const v=Math.abs(days)<10?oneDecimal(Math.abs(days)):whole(Math.abs(days));return v+' '+plural(Number(v),'day');}

/**
 * Elapsed calendar day (1-based) on which both the production queue and the shipping queue
 * have cleared. 0 when nothing fell behind. null when the queue never clears in the horizon.
 */
export function backToNormalDay(summary){
 if(!summary?.available)return null;
 if(!(summary.ordersBehindPeak>0.01||summary.productionOrdersBehindPeak>0.01||summary.downtimeHours>0))return 0;
 if(summary.queueCannotClear)return null;
 const d=summary.detail;
 const production=d?.fullQueueClearDay;
 const shipping=d?.fulfillment?.queueClearDay;
 const days=[production,shipping].filter(v=>typeof v==='number');
 if(!days.length||(production===null&&summary.productionOrdersBehindPeak>0.01)||(shipping===null&&summary.ordersBehindPeak>0.01))return null;
 return Math.max(...days)+1;
}

/** Plain metric values for one summary. */
export function metricsFor(summary,plant){
 const days=workingDays(summary.downtimeHours,plant);
 return {
  downtimeHours:summary.downtimeHours,
  downtimeDays:days,
  ordersLate:Math.round(summary.ordersBehindPeak),
  backToNormalDay:backToNormalDay(summary),
  fullOutputDay:typeof summary.restartHour==='number'&&summary.restartHour>0?Math.ceil(summary.restartHour/24):null,
  newCash:summary.incrementalCashUsd
 };
}

function signed(delta,format){
 if(Math.abs(delta)<1e-9)return 'Same as at outage';
 return (delta<0?'−':'+')+format(Math.abs(delta))+' vs at outage';
}

/**
 * The four headline KPIs. `reference` is the at-outage summary; deltas appear only when
 * the selected summary is a different timing.
 */
export function headlineKpis(summary,plant,reference=null){
 if(!summary?.available)return [];
 const m=metricsFor(summary,plant);
 const r=reference&&reference!==summary&&reference.available&&summary.timing!=='outage'&&summary.mode==='configured'?metricsFor(reference,plant):null;
 const caseReplay=summary.mode==='case-replay';
 const kpis=[];
 kpis.push({id:'down',label:'Production down',value:formatWorkingDays(m.downtimeDays),
  detail:m.downtimeHours>0?whole(m.downtimeHours)+' scheduled hours of '+(caseReplay?'lost capacity, staged recovery':'full-plant output')+(m.fullOutputDay?'. Full output from calendar day '+whole(m.fullOutputDay)+'.':'.'):'Machines, inspection and job release keep running.',
  delta:r?signed(m.downtimeDays-r.downtimeDays,d=>formatWorkingDays(d)):null,better:r?m.downtimeDays<r.downtimeDays:null});
 kpis.push({id:'orders',label:'Orders late at peak',value:whole(m.ordersLate),
  detail:m.ordersLate>0?'Extra orders waiting to ship at the worst point, beyond the normal queue.':'No orders fall behind.',
  delta:r?signed(m.ordersLate-r.ordersLate,n=>whole(n)+' '+plural(Math.round(n),'order')):null,better:r?m.ordersLate<r.ordersLate:null});
 const btn=m.backToNormalDay;
 const noBacklog=noOrdersBehind(summary);
 kpis.push({id:'normal',label:'Back to normal',
  value:btn===0?'No backlog':btn===null?(summary.queueCannotClear?'Does not recover':'Beyond 1 year'):'Day '+whole(btn),
  detail:btn===0?'Orders keep shipping on schedule.':noBacklog&&btn===m.fullOutputDay?'Full output returns on this day; no orders fall behind.':btn===null?(summary.queueCannotClear?(summary.baselineAlreadyBehind?ALREADY_BEHIND:'New orders arrive as fast as the plant can make them, so the queue never clears at this capacity.'):'The queue has not cleared within the one-year model horizon.'):'Day the order queue clears, counted in calendar days from the incident.',
  delta:r&&btn!==null&&r.backToNormalDay!==null?signed(btn-r.backToNormalDay,formatDayCount):null,better:r&&btn!==null&&r.backToNormalDay!==null?btn<r.backToNormalDay:null});
 kpis.push({id:'cash',label:'New cash cost',value:money(m.newCash)??'$0',
  detail:(summary.incrementalCashPartial?'Catch-up overtime and entered expenses. Not priced: '+summary.unpricedItems.join(', ')+'.':'Catch-up overtime and any expenses you entered.')+(r?horizonCashNote(summary,reference):''),
  delta:r?signed((m.newCash??0)-(r.newCash??0),n=>money(n)):null,better:r?(m.newCash??0)<(r.newCash??0):null});
 return kpis;
}

/** True when the incident stops output but no order falls behind (catch-up covers it). */
function noOrdersBehind(summary){return !(summary.ordersBehindPeak>0.01||summary.productionOrdersBehindPeak>0.01);}

/**
 * One-year horizon exception for the cash delta. When the later of two timings leaves the queue
 * open at the end of the one-year horizon and loses more profit, it can show less new cash: output
 * not made up within the year is counted in Profit lost, not priced as catch-up overtime. Returns a
 * leading-space sentence for the cash KPI, or '' when the exception does not apply.
 */
export function horizonCashNote(summary,reference){
 if(!summary?.available||!reference?.available||summary===reference)return '';
 const a=TIMING_ORDER.indexOf(summary.timing),b=TIMING_ORDER.indexOf(reference.timing);
 if(a<0||b<0||a===b)return '';
 const [earlier,later]=a<b?[summary,reference]:[reference,summary];
 const cash=x=>typeof x.incrementalCashUsd==='number'?x.incrementalCashUsd:0;
 if(!(cash(later)<cash(earlier)-0.5))return '';
 if(!(Number(later.lostContributionUsd)>Number(earlier.lostContributionUsd)))return '';
 if(later.backToNormalElapsedDays!==null||later.queueCannotClear)return '';
 return ' New cash is lower with '+TIMING_TEXT[later.timing].compare+' because more output is not made up within a year; that output is counted in Profit lost instead of as catch-up overtime.';
}

const ALREADY_BEHIND='The plant was already behind demand before the incident. The queue does not clear at this capacity.';
/**
 * Secondary money figures. None of these is new cash and none is added to anything.
 */
export function secondaryFigures(summary,plant){
 if(!summary?.available||summary.state==='none')return [];
 const rows=[];
 if(typeof summary.absorbedIdleLaborUsd==='number')rows.push({id:'idle',label:'Idle wages',value:money(summary.absorbedIdleLaborUsd),note:'Already in payroll for the hours production is down.'});
 if(typeof summary.contributionDelayedUsd==='number')rows.push({id:'delayed',label:'Profit delayed',value:money(summary.contributionDelayedUsd),note:summary.lostContributionUsd>0?'Profit on late orders that do ship later. Excludes the profit lost below.':'Profit on late orders. Recovered when they ship.'});
 if(typeof summary.lostContributionUsd==='number')rows.push({id:'lost',label:'Profit lost',value:money(summary.lostContributionUsd),note:'Profit on output not made up within a year.'});
 const rate=Number(plant?.penaltyPerOrderDay)||0;
 rows.push(typeof summary.penaltyExposureUsd==='number'&&rate>0
  ?{id:'penalty',label:'Late-delivery penalties',value:money(summary.penaltyExposureUsd),note:penaltyNote(summary,rate)}
  :{id:'penalty',label:'Late-delivery penalties',value:'Off',note:'Opt-in. Set a rate in Configure plant to see the exposure.'});
 return rows;
}

/** Penalty terms as the model applied them. The pre-cap figure is shown only when the cap lowers the exposure. */
export function penaltyNote(summary,rate){
 const cap=typeof summary.penaltyCapUsdPerOrder==='number'
  ?'capped at '+money(summary.penaltyCapUsdPerOrder)+' per order ('+summary.penaltyCapPct+'% of order value)'
  :'with no per-order cap because no order value is set';
 const binding=summary.penaltyCapBinding&&typeof summary.penaltyExposureUncappedUsd==='number'
  ?' The cap applies here: without it the exposure would be '+money(summary.penaltyExposureUncappedUsd)+'.':'';
 return 'Opt-in: '+money(rate)+' per late order per day, no grace period, '+cap+'.'+binding+' An exposure, not a charge.';
}

function shippingDay(summary){const h=summary.selected?.shippingReadyHour;return typeof h==='number'&&h>0?Math.ceil(h/24):null;}

/**
 * One plain-English sentence answering "what happens", with a comparison clause when possible.
 * @param {any} summary @param {any} plant @param {{comparison?:any,blocked?:boolean}} [options]
 */
export function headlineSentence(summary,plant,{comparison=null,blocked=false}={}){
 if(blocked)return 'Your plant readiness answers close this incident path in the reference model, so it does not reach production. Change Plant readiness or choose another incident to see consequences.';
 if(!summary)return '';
 if(!summary.available)return summary.unavailableReason??'';
 const caseReplay=summary.mode==='case-replay';
 const lead=caseReplay?'Modeled for your plant':TIMING_TEXT[summary.timing]?.phrase??'Selected scenario';
 const m=metricsFor(summary,plant);
 let first;
 if(summary.state==='none')first=lead+': no production or delivery impact. '+String(summary.stateReason??'').replace(/^No modeled production or delivery impact\.\s*/,'');
 else if(summary.state==='shipping-only'){const d=shippingDay(summary);first=lead+': production keeps running, but '+whole(m.ordersLate)+' '+plural(m.ordersLate,'order')+' wait for shipping documents'+(d?' until day '+whole(d):'')+'.';}
 else{
  const normal=m.backToNormalDay===null?(summary.queueCannotClear?'the order queue never clears at this capacity':'the queue does not clear within a year'):(noOrdersBehind(summary)&&m.backToNormalDay===m.fullOutputDay?'full output from day ':'back to normal on day ')+whole(m.backToNormalDay);
  first=lead+': production down '+formatWorkingDays(m.downtimeDays)+', '+whole(m.ordersLate)+' '+plural(m.ordersLate,'order')+' late at peak, '+normal+', '+(money(m.newCash)??'$0')+' in new cash cost.';
 }
 if(caseReplay||!comparison)return first.trim();
 return (first.trim()+' '+comparisonClause(summary,plant,comparison)).trim();
}

/** Compare the selected timing with the most informative alternative. */
export function comparisonClause(summary,plant,comparison){
 const byId=comparison;
 const sel=byId[summary.timing];
 if(!sel)return '';
 const days=s=>workingDays(s.downtimeHours,plant);
 const differs=s=>Boolean(s&&s.available&&(Math.abs(days(s)-days(sel))>1e-6||s.state!==sel.state));
 const alt=summary.timing==='outage'?['during','early'].map(t=>byId[t]).find(differs):byId.outage;
 if(!alt||!alt.available){
  const note=sel.selected?.note;
  return note?note:'';
 }
 const altText=TIMING_TEXT[alt.timing].compare;
 const diff=days(alt)-days(sel);
 if(summary.timing==='outage'){
  if(alt.state==='none')return capitalize(altText)+(sel.state==='shipping-only'?' avoids the shipping delay on this path.':' avoids the production impact on this path.');
  if(Math.abs(diff)<1e-6)return '';
  return capitalize(altText)+(diff<0?' cuts downtime by ':' adds ')+formatWorkingDays(Math.abs(diff))+(diff<0?'.':' of downtime.');
 }
 const own=TIMING_TEXT[summary.timing].compare;
 if(summary.selected?.noModeledDifference)return summary.selected.note??'';
 if(Math.abs(diff)<1e-6){
  const orderDiff=Math.round(sel.ordersBehindPeak)-Math.round(alt.ordersBehindPeak);
  return orderDiff===0?'Same downtime as '+altText+'.':'Same downtime as '+altText+', '+whole(Math.abs(orderDiff))+(orderDiff<0?' fewer':' more')+' late '+plural(Math.abs(orderDiff),'order')+'.';
 }
 return capitalize(own)+(diff>0?' saves ':' adds ')+formatWorkingDays(Math.abs(diff))+' of downtime compared with '+altText+'.';
}
const capitalize=s=>s.charAt(0).toUpperCase()+s.slice(1);

/**
 * Daily series of extra orders waiting to ship, per summary, for the backlog chart.
 * Uses the fulfillment history the model already computed for that summary.
 */
export function backlogSeries(summary,plant){
 const history=summary?.detail?.fulfillment?.history;
 const size=Number(plant?.size)>0?Number(plant.size):1;
 if(Array.isArray(history)&&history.length)return history.map(h=>({day:h.dayIndex+1,orders:h.incrementalPending/size}));
 const rows=summary?.detail?.rolling?.rows;
 if(Array.isArray(rows)&&rows.length)return rows.map(r=>({day:r.dayIndex+1,orders:Math.max(0,r.scenarioBacklogUnits-r.baselineBacklogUnits)/size}));
 return [];
}

/** Last day worth charting across several series (all back to zero), with a small margin. */
export function chartHorizon(seriesList){
 let last=0;
 for(const s of seriesList)for(const p of s)if(p.orders>0.01)last=Math.max(last,p.day);
 const padded=Math.ceil(last*1.12)+2;
 const max=Math.max(0,...seriesList.map(s=>s.length));
 return Math.min(max,Math.max(14,padded));
}

/** Cumulative share of a recovery survey that recovered within `days` (bins carry an `upper` day bound). */
export function cumulativeWithin(survey,days){
 if(!survey?.bins)return null;
 let total=0,any=false;
 for(const b of survey.bins){if(typeof b.percent!=='number')continue;if(b.upper<=days){total+=b.percent;any=true;}}
 return any?total:null;
}

/** Assumptions from the summary, phrased for display. @param {any} summary */
export function assumptionRows(summary){
 const list=Array.isArray(summary?.assumptions)?summary.assumptions:[];
 const basis={input:'Your input',source:'Published source',assumption:'Model assumption'};
 const plain=v=>String(v).replace(/\bR\b/g,'IT restore time');
 return list.map(a=>({id:a.id,label:a.label,value:a.value===null||a.value===undefined||a.value===''?null:plain(a.value)+(a.unit?' '+a.unit:''),basis:basis[a.basis]??a.basis,rationale:a.rationale,source:typeof a.source==='string'&&a.source.startsWith('https://')?a.source:null}));
}

const DOWN_SEMANTICS=new Set(['direct','damaged']);
const MACHINE_KINDS=new Set(['machine']);
const CONTROLLER_KINDS=new Set(['ot_controller']);
/** The name the floor tile shows; controllers use their full label because the short form is abbreviated. */
function assetName(asset){
 if(CONTROLLER_KINDS.has(asset?.kind))return String(asset?.label??asset?.short??asset?.id);
 return String(asset?.short??asset?.label??asset?.id);
}
/** What each plant-facing service supplies to the machines, for the cause sentence. */
const SUPPLIES=Object.freeze({ERP:'the ERP order feed',MES:'job release (MES)',DNC:'verified CNC programs (DNC)',QMS:'inspection records (QMS)'});
const BUSINESS_IT_KINDS=new Set(['it_service','it_endpoint']);
/**
 * What the selected incident takes down and why the machines stop, read from the same
 * per-asset states the floor draws. `states` rows carry {asset_id,state}; `semanticOf` maps a
 * source state to a floor semantic. When no states are loaded yet, `declaredDown` (the level's
 * declared_down ids) is used and no cause is stated. `businessItAffected` comes from the
 * summary; when absent it is derived from the states.
 * @param {{pathId:string,assets:any[],states?:any[]|null,declaredDown?:string[]|null,semanticOf:(s:any)=>string,businessItAffected?:boolean|null}} input
 */
export function incidentDescription({pathId,assets,states,declaredDown,semanticOf,businessItAffected=null}){
 const intro={
  IT_ONLY:'Ransomware on business IT.',
  IT_TO_OT:'An IT intrusion reaches the plant servers.',
  OT_SEVERE:'An intrusion reaches a controller on the plant floor.'
 }[pathId]??'';
 const byId=new Map((assets??[]).map(a=>[a.id,a]));
 const haveStates=Array.isArray(states)&&states.length>0;
 let down=[];let blockedMachines=0;const blockedList=[];let runningMachines=0;let isolated=false;let shippingHeld=false;
 if(haveStates){
  for(const row of states){
   const a=byId.get(row.asset_id);if(!a)continue;
   const sem=semanticOf(row.state);
   if(DOWN_SEMANTICS.has(sem))down.push(a);
   else if(sem==='constrained'&&(MACHINE_KINDS.has(a.kind)||CONTROLLER_KINDS.has(a.kind))){blockedMachines++;blockedList.push(a);}
   else if(sem==='constrained'&&a.kind==='dock')shippingHeld=true;
   else if(sem==='available'&&MACHINE_KINDS.has(a.kind))runningMachines++;
   if(sem==='contained'&&a.kind==='conduit')isolated=true;
  }
 }else if(Array.isArray(declaredDown))down=declaredDown.map(id=>byId.get(id)).filter(Boolean);
 else return intro;
 const order=new Map((assets??[]).map((a,i)=>[a.id,i]));
 down.sort((a,b)=>(order.get(a.id)??0)-(order.get(b.id)??0));
 const parts=[intro];
 if(down.length)parts.push('Down: '+listText(down.map(assetName))+'.');
 const downIds=new Set(down.map(a=>a.id));
 const itHit=typeof businessItAffected==='boolean'?businessItAffected:down.some(a=>BUSINESS_IT_KINDS.has(a.kind));
 if(haveStates&&!itHit)parts.push(shippingHeld?'Business IT keeps running.':'Business IT and shipping keep running.');
 const floorDown=down.filter(a=>MACHINE_KINDS.has(a.kind)||CONTROLLER_KINDS.has(a.kind));
 const controllers=floorDown.filter(a=>CONTROLLER_KINDS.has(a.kind));
 if(controllers.length)parts.push('The '+listText(controllers.map(a=>assetName(a).toLowerCase()))+' must be reloaded and recommissioned.');
 else if(floorDown.length)parts.push(listText(floorDown.map(assetName))+' cannot run.');
 if(haveStates&&blockedMachines>0){
  const lead=floorDown.length?'Other machines are not compromised; ':'Machines are not compromised; ';
  const missing=down.filter(a=>a.kind==='ot_service'||a.id in SUPPLIES).map(a=>SUPPLIES[a.id]??assetName(a));
  const waiting=downIds.has('ERP')&&!downIds.has('MES')?' once released work runs out':'';
  const isolation=isolated?(missing.length?', with the plant isolated from the office network':''):'';
  if(!missing.length&&!isolated&&controllers.length)parts.push(listText(blockedList.map(assetName))+(blockedList.length===1?' stops':' stop')+' until '+(controllers.length===1?'it returns':'they return')+(runningMachines?'; the other machines keep running.':'.'));
  else parts.push(lead+(missing.length?'they stop for lack of '+listText(missing)+waiting+isolation+'.'
   :isolated?'they stop because the plant is isolated from the office network.'
   :'production stops because jobs cannot be released or shipped.'));
  if(shippingHeld&&downIds.has('ERP'))parts.push('Shipping waits for ERP.');
 }else if(haveStates&&!floorDown.length)parts.push('Machines keep running.');
 return parts.filter(Boolean).join(' ');
}
