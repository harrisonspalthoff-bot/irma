/**
 * True cost of one disruption (docs/design/TRUE_COST_SPEC.md section 1.3).
 *
 * True cost = money spent or lost for good:
 *   catch-up overtime + entered scrap, freight and IT/OT rebuild
 *   + outside incident response and legal (benchmark by revenue band, or an entered quote that replaces it)
 *   + profit lost for good + late-delivery penalties (only when a rate is entered).
 * Idle wages and profit delayed are returned in notAdded and never summed.
 *
 * Pure. Reads one summary (ConfiguredRunSummary or one TimingResult from summary.comparison)
 * and the plant inputs it was computed from. No model arithmetic beyond the sum.
 */
import {annualRevenueUsd,responseBenchmarkForRevenue} from './industryBenchmarks.js';
import {LIKELIHOOD_ASSUMPTION} from './likelihood.js';

const cents=n=>Math.round((n+Number.EPSILON)*100)/100;
const positive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;

export const MAX_SHARED_IT_PLANTS=50;
/**
 * Plants that stop together: the entered count of plants sharing business IT when the
 * incident reaches business IT, otherwise 1. Each plant is treated as identical to this one.
 * @param {any} summary @param {any} plant
 */
export function plantMultiplier(summary,plant){
 const n=Math.floor(Number(plant?.sharedItPlants));
 return summary?.businessItAffected===true&&Number.isFinite(n)&&n>1?Math.min(n,MAX_SHARED_IT_PLANTS):1;
}

/**
 * @param {any} summary
 * @param {any} plant
 */
export function trueCost(summary,plant){
 if(!summary||summary.available===false)return {available:false,partial:false,plants:1,components:[],notAdded:[],notPriced:[],trueCostUsd:null,delayedProfitUsd:null,idleWagesUsd:null,revenueBand:null,operatingCashUsd:null};
 const none=summary.state==='none';
 const m=plantMultiplier(summary,plant);
 const x=v=>typeof v==='number'?cents(v*m):v;
 const plantRevenue=annualRevenueUsd(plant);
 // One response engagement for the company: the revenue band uses the combined revenue.
 const revenue=typeof plantRevenue==='number'&&m>1?plantRevenue*m:plantRevenue;
 const bench=responseBenchmarkForRevenue(revenue);
 const notPriced=[];
 const components=[];
 const add=c=>components.push(c);

 // Outside services: present whenever an incident was handled, including no-impact states.
 const quote=positive(plant?.responseQuoteUsd)?plant.responseQuoteUsd:null;
 const legalQuote=positive(plant?.legalQuoteUsd)?plant.legalQuoteUsd:null;
 const benchNote=bench?(bench.revenueUnknown?'Revenue unknown; smallest-company benchmark used. ':'')+'Insured-claim average, '+bench.label+' (NetDiligence '+bench.year+'), not a quote; averages are pulled up by a few large claims.':null;
 const response=quote??bench?.forensicsUsd??null;
 add({id:'response',group:'outside',label:'Outside incident response and forensics',amountUsd:response,basis:quote?'input':bench?'source':'input',
  source:quote?null:bench?.source??null,populationNote:quote?'Your quote. Replaces the benchmark.':benchNote??'Enter a quote: plants over $2B revenue are outside this benchmark.'});
 const legal=legalQuote??bench?.legalUsd??null;
 add({id:'legal',group:'outside',label:'Legal guidance',amountUsd:legal,basis:legalQuote?'input':bench?'source':'input',
  source:legalQuote?null:bench?.source??null,populationNote:legalQuote?'Your quote. Replaces the benchmark.':bench?'Same source.':'Enter a quote.'});
 if(response===null)notPriced.push('Outside incident response (enter a quote)');
 if(legal===null)notPriced.push('Legal guidance (enter a quote)');

 // Plant operating cash.
 const catchup=none?0:x(summary.catchupCashUsd??null);
 add({id:'catchup',group:'plant',label:'Catch-up overtime',amountUsd:catchup,basis:'source',source:'https://www.bls.gov/charts/employer-costs-for-employee-compensation/costs-by-industry.htm',
  populationNote:'Overtime to make up lost output: entered crew rate plus time and a half on the BLS ECEC 2026-Q2 wage share.',catchupHours:summary.catchupHours??0,catchupUnits:summary.catchupUnits??0});
 if(catchup===null)notPriced.push('Catch-up overtime (enter an idle crew cost)');
 const entered=summary.enteredCashUsd??{technical:0,scrap:0,freight:0};
 for(const [id,key,label] of [['rebuild','technical','IT and OT rebuild (your figure)'],['scrap','scrap','Scrap and rework (your figure)'],['freight','freight','Expedited freight (your figure)']]){
  add({id,group:'plant',label,amountUsd:none?0:x(entered[key]??0),basis:'input',source:null,populationNote:positive(entered[key])?'Your figure.':'Not entered.',entered:positive(entered[key])});
 }

 // Lost for good.
 const lost=x(summary.lostContributionUsd);
 add({id:'lost',group:'lost',label:'Profit lost for good',amountUsd:typeof lost==='number'?lost:null,basis:'input',source:null,
  populationNote:typeof lost==='number'?(lost>0?'Contribution on output not made up within a year.':'All late output is made up within a year.'):'Not priced: enter contribution per unit.'});
 if(typeof lost!=='number')notPriced.push('Profit lost for good (enter contribution per unit)');
 const rate=Number(plant?.penaltyPerOrderDay)||0;
 const penaltyOn=rate>0&&typeof summary.penaltyExposureUsd==='number';
 add({id:'penalty',group:'lost',label:'Late-delivery penalties, if customers enforce',amountUsd:penaltyOn?x(summary.penaltyExposureUsd):0,basis:penaltyOn?'input':'assumption',source:null,off:!penaltyOn,
  populationNote:penaltyOn?'Your rate per late order per day, capped at '+(summary.penaltyCapPct??100)+'% of order value (assumption penalty-cap).':'Off. Set a rate in Configure plant.'});

 const included=components.filter(c=>typeof c.amountUsd==='number');
 const trueCostUsd=cents(included.reduce((s,c)=>s+c.amountUsd,0));
 const operatingCashUsd=cents(components.filter(c=>c.group==='plant'&&typeof c.amountUsd==='number').reduce((s,c)=>s+c.amountUsd,0));
 const idle=none?0:x(summary.absorbedIdleLaborUsd);
 const delayed=none?0:x(summary.contributionDelayedUsd);
 const notAdded=[
  {id:'idle',label:'Wages paid while the floor was idle',amountUsd:typeof idle==='number'?idle:null,reason:'Already in payroll; making up the output is counted as overtime, and output never made up is counted as lost profit.'},
  {id:'delayed',label:'Profit delayed',amountUsd:typeof delayed==='number'?delayed:null,reason:'Arrives when late orders ship. A timing shift, not a loss.'}
 ];
 return {available:true,partial:notPriced.length>0,components,notAdded,notPriced,trueCostUsd,operatingCashUsd,plants:m,
  delayedProfitUsd:notAdded[1].amountUsd,idleWagesUsd:notAdded[0].amountUsd,
  revenueBand:bench?{id:bench.id,label:bench.label,revenueUsd:revenue,revenueUnknown:bench.revenueUnknown}:{id:'over-2b',label:'over $2B revenue',revenueUsd:revenue,revenueUnknown:false}};
}

/** Typical, bad and (when the bad case is not already 90 days) the 90-day tail. */
export function trueCostRange(typicalSummary,badSummary,tailSummary,plant){
 const t=trueCost(typicalSummary,plant),b=trueCost(badSummary,plant),q=tailSummary?trueCost(tailSummary,plant):null;
 return {typical:t,bad:b,tail:q,
  typicalUsd:t.trueCostUsd,badUsd:b.trueCostUsd,tailUsd:q?.trueCostUsd??null,
  delayedProfit:{typical:t.delayedProfitUsd,bad:b.delayedProfitUsd},partial:t.partial||b.partial,
  // Ship-late alternative (no catch-up overtime), computed by configuredRun; shown, never chosen automatically.
  shipLate:{typical:typicalSummary?.shipLate??null,bad:badSummary?.shipLate??null}};
}

/**
 * When shipping late is cheaper than catch-up overtime, how much customer behavior would erase the saving.
 * Pure model arithmetic, no new parameter:
 *  - lostSharePct: share of the ship-late path's late orders that customers would have to cancel
 *    (profit delayed on that path x share = saving), assuming the overtime plan loses none.
 *  - penaltyPerOrderDayUsd: late-delivery rate at which both paths cost the same
 *    (saving / extra late order-days on the ship-late path), before any per-order cap.
 *    Null when a penalty rate is already entered, because penalties are then priced in both paths.
 * @param {any} overtimeSummary the configured run (catch-up path) the ship-late path belongs to
 * @param {number|null} overtimeTrueCostUsd trueCost(overtimeSummary,plant).trueCostUsd
 * @param {any} plant
 */
export function shipLateBreakEven(overtimeSummary,overtimeTrueCostUsd,plant){
 const sl=overtimeSummary?.shipLate;
 const out={shipLateCheaper:false,savingUsd:0,lostSharePct:null,everyOrder:false,penaltyPerOrderDayUsd:null};
 if(!sl||typeof sl.trueCostUsd!=='number'||typeof overtimeTrueCostUsd!=='number')return out;
 const saving=cents(overtimeTrueCostUsd-sl.trueCostUsd);
 if(!(saving>=1))return out;
 out.shipLateCheaper=true;out.savingUsd=saving;
 const m=plantMultiplier(sl,plant);
 const delayed=typeof sl.contributionDelayedUsd==='number'?sl.contributionDelayedUsd*m:null;
 if(positive(delayed)){const pct=saving/delayed*100;if(pct>=100)out.everyOrder=true;else out.lostSharePct=Math.round(pct*10)/10;}
 const rateOn=Number(plant?.penaltyPerOrderDay)>0;
 const otDays=sl.overtimeLateOrderDays??overtimeSummary.lateOrderDays??overtimeSummary.selected?.lateOrderDays;
 if(typeof otDays!=='number')return out;
 const extraDays=((Number(sl.lateOrderDays)||0)-otDays)*m;
 if(!rateOn&&extraDays>0)out.penaltyPerOrderDayUsd=saving/extraDays;
 return out;
}

/** Assumptions behind the true cost and the faster-response view, listed with the model assumptions. */
export const TRUE_COST_ASSUMPTIONS=Object.freeze([
 LIKELIHOOD_ASSUMPTION,
 Object.freeze({id:'recovery-quantile',label:'Recovery time: typical and bad case',value:'band holding the median and the 90th percentile',unit:null,basis:'source',source:'https://page.infinigate.com/hubfs/Sophos/sophos-state-of-ransomware-in-manufacturing-2025.pdf',
  rationale:'Recovery time is derived, never chosen. IT paths use Sophos 2025 manufacturing (n=332); the OT path uses SANS 2026 containment to remediation, flagged unverified. R is the slow end of the band.'}),
 Object.freeze({id:'response-benchmark',label:'Outside incident response and legal guidance',value:'$41,000 and $19,000 under $50M revenue; $71,000 and $22,000 from $50M to $2B',unit:null,basis:'source',source:'https://netdiligence.com/wp-content/uploads/2025/12/NetDiligence-Cyber-Claims-Study-2025-Manufacturing-Insights-Report.pdf',
  rationale:'Insured-claim averages per claim reporting the component (NetDiligence 2025, claims 2020 to 2024), not a quote; averages are pulled up by a few large claims. Same value in the typical and the bad case because no source ties response fees to outage length. An entered quote replaces the benchmark and is never added to it.'}),
 Object.freeze({id:'revenue-band',label:'Revenue band for the benchmark',value:'orders a day x order value x working days a week x 52',unit:null,basis:'assumption',source:null,
  rationale:'Annual revenue is estimated from the plant inputs. With no order value the smallest-company benchmark is used and labeled. Over $2B no benchmark applies; enter a quote.'}),
 Object.freeze({id:'idle-not-added',label:'Idle wages are shown, not added',value:null,unit:null,basis:'assumption',source:null,
  rationale:'Regular payroll is paid with or without the incident. The lost output is priced once: as catch-up overtime when it is made up, or as profit lost when it is not. Adding idle wages too would charge the same hour twice.'}),
 Object.freeze({id:'contribution',label:'Contribution per unit',value:null,unit:null,basis:'input',source:null,
  rationale:'Price minus materials and other costs that stop when production stops. If an after-labor profit is entered, profit lost is understated by the labor per unit.'}),
 Object.freeze({id:'two-paths',label:'Two recovery paths',value:'catch-up overtime (headline) and ship late on regular time',unit:null,basis:'assumption',source:null,
  rationale:'The headline assumes the plant runs catch-up overtime, its recovery plan. Beside it, IRMA shows shipping late with no catch-up overtime: regular spare capacity works the backlog off, and late-delivery penalties (when a rate is set) and profit not made up within a year apply. A late delivery is otherwise not a cost, so without penalties the ship-late path is cheaper and later. IRMA does not choose between them.'}),
 Object.freeze({id:'ship-late-break-even',label:'When shipping late stops being cheaper',value:'saving / profit delayed on the ship-late path; saving / extra late order-days',unit:null,basis:'assumption',source:'https://www.sec.gov/Archives/edgar/data/1049502/000095017023038457/mksi-20230630.htm',
  rationale:'IRMA has no evidence for how many customers cancel when orders run late, so it does not assume a number. It shows the share of late orders customers would have to cancel, and the late-delivery rate per order per day, at which shipping late costs the same as catch-up overtime. The share assumes the faster overtime plan loses no orders; the rate is before any per-order cap. Public company reporting does not settle the share: MKS Instruments (10-Q, Q2 2023) recovered about $120M of $160M in delayed revenue the next quarter and said it had shipped most delayed orders, so its unrecovered remainder was still being shipped, not lost.'}),
 Object.freeze({id:'preset-crew',label:'Preset idle crew',value:'production workers only',unit:null,basis:'source',source:'https://www2.census.gov/programs-surveys/economic-census/data/2022/sector31/EC2231BASIC.zip',
  rationale:'Presets are the average 2022 Economic Census machine shop (NAICS 332710) in the 20 to 49, 50 to 99, and 100 to 249 employee classes. The idle crew is production workers (77.5% of employees, 1,905 paid hours a year each) spread over scheduled hours, at the Census production wage per hour worked ($28.39) less the paid-leave pay it contains ($25.53), with the BLS ECEC 2026-Q2 manufacturing benefit loading ($38.19 an hour). Capacity is demand divided by 81.4%, the Census QPC 2026-Q2 full production utilization for NAICS 3327 (not seasonally adjusted; industry group, not machine shops alone). The 250 to 499 class is withheld by Census and is not used.'}),
 Object.freeze({id:'speed-scenario',label:'Faster response scenario',value:'default 20%, 0 to 50%',unit:null,basis:'assumption',source:'https://newsroom.ibm.com/2025-07-30-ibm-report-13-of-organizations-reported-breaches-of-ai-models-or-applications,-97-of-which-reported-lacking-proper-ai-access-controls',
  rationale:'A presenter-set reduction in restoration time, not a measured effect of any product. Class offsets for plant servers and controllers stay unchanged. IBM 2025 is context only (data breaches, an association).'})
]);
