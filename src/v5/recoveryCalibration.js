import {isDevelopmentCase} from './historicalCases.js';
// Observations and hypothetical local replay profiles are separate.
const scope='Hydro: Extrusion Europe, Extrusion North America, Precision Tubing';
const obs=(day,lower,upper,date,slug)=>Object.freeze({incidentId:'norsk-hydro-2019',scope,metric:'normal-output-share',unit:'fraction',day,lower,upper,date,source:'https://www.hydro.com/en/global/media/news/2019/'+slug+'/'});
export const HYDRO_OUTPUT_OBSERVATIONS=Object.freeze([
 obs(7,.70,.80,'2019-03-26','update-on-cyber-attack-march-26'),
 obs(9,.80,.85,'2019-03-28','update-on-cyber-attack-march-28'),
 obs(13,.85,.85,'2019-04-01','update-on-cyber-attack-april-1'),
 obs(17,.90,.90,'2019-04-05','update-on-cyber-attack-april-5')
]);
const point=(day,share,basis)=>Object.freeze({day,share,basis});
export const RECOVERY_PROFILES=Object.freeze({
 'boston-scientific-2026':Object.freeze({fullDay:15,shippingDay:9,source:'https://news.bostonscientific.com/9-5-26-cyber-update-archive',shippingBasis:'September 3: partial shipping restoration reported; a local hold until day 9 is assumed, not measured.',basis:'September 5 most manufacturing sites resumed; 50% local output then is assumed. September 9 full company restoration confirmed. Intervening output is interpolated.',points:Object.freeze([point(0,0,'assumed local constraint'),point(11,.5,'assumed share at reported most-sites checkpoint'),point(15,1,'assumed local full return at company checkpoint')])}),
 'clorox-2023':Object.freeze({fullDay:52,shippingDay:null,source:'https://www.sec.gov/Archives/edgar/data/21076/000120677423001133/clx4242401-8k.htm',shippingBasis:'No numerical shipping checkpoint; user shipping hold applies.',basis:'Most sites restarted by day 38; 25% initially, 75% at day 38 and full at day 52 are illustrative local assumptions, not reported production rates.',points:Object.freeze([point(0,.25,'assumed local partial output'),point(38,.75,'assumed share at most-sites checkpoint'),point(52,1,'assumed full return fourteen days later')])}),
 'norsk-hydro-2019':Object.freeze({fullDay:24,shippingDay:null,source:'https://www.hydro.com/en/global/media/news/2019/update-on-cyber-attack-april-5/',shippingBasis:'No numerical shipping checkpoint; user shipping hold applies.',basis:'Three extrusion units reported 70–80%, 80–85%, 85% and about 90% at days 7, 9, 13 and 17. Midpoints, initial zero, interpolation, full return day 24 and transfer to a local plant are assumptions.',points:Object.freeze([point(0,0,'assumed initial local constraint'),...HYDRO_OUTPUT_OBSERVATIONS.map(o=>point(o.day,(o.lower+o.upper)/2,'reported checkpoint midpoint, local transfer assumed')),point(24,1,'assumed full return, not a reported Hydro date')])})
});
export function recoveryProfile(id){return RECOVERY_PROFILES[id]??null;}
export function mondayIndex(date){const t=Date.parse(date+'T00:00:00Z');return Number.isFinite(t)?(new Date(t).getUTCDay()+6)%7:null;}
export function recoveryShareAt(points,day){
 if(!Array.isArray(points)||points.length<2||!Number.isFinite(day)||day<0)return null;
 if(points.some((p,i)=>!Number.isFinite(p.day)||!Number.isFinite(p.share)||p.share<0||p.share>1||(i>0&&p.day<=points[i-1].day)))return null;
 if(day<=points[0].day)return points[0].share;
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];if(day<=b.day)return a.share+(b.share-a.share)*(day-a.day)/(b.day-a.day);}
 return points.at(-1).share;
}
const median=values=>{const a=[...values].sort((x,y)=>x-y);return a.length?a.length%2?a[(a.length-1)/2]:(a[a.length/2-1]+a[a.length/2])/2:null};
// Chronological persistence benchmark, exploratory, one incident. Never a site-level validation claim.
export function evaluateTemporalBaseline(observations){
 if(!Array.isArray(observations)||observations.length<2)return {status:'insufficient-data',count:0,medianApe:null,rows:[]};
 const first=observations[0];
 if(!observations.every((o,i)=>o.incidentId===first.incidentId&&o.scope===first.scope&&o.metric===first.metric&&o.unit===first.unit&&Number.isFinite(o.day)&&Number.isFinite(o.lower)&&Number.isFinite(o.upper)&&o.lower>0&&o.upper>=o.lower&&o.upper<=1&&typeof o.source==='string'&&(i===0||o.day>observations[i-1].day)))return {status:'not-comparable',count:0,medianApe:null,rows:[]};
 const rows=observations.slice(1).map((o,i)=>{const p=observations[i],predicted=(p.lower+p.upper)/2,observed=(o.lower+o.upper)/2;return {day:o.day,previousDay:p.day,predicted,observed,absolutePercentageError:Math.abs(predicted-observed)/observed,absolutePercentagePoints:Math.abs(predicted-observed)*100,source:o.source};});
 return {status:'exploratory-one-incident',count:rows.length,medianApe:median(rows.map(r=>r.absolutePercentageError)),meanAbsolutePercentagePoints:rows.reduce((s,r)=>s+r.absolutePercentagePoints,0)/rows.length,rows};
}
// Independent frozen prediction ledger; comparable scope, metric, period, units; reject target leakage.
export function scoreHoldout(rows,{minimumIndependentSites=10,target=.15}={}){
 if(!Array.isArray(rows)||!Number.isInteger(minimumIndependentSites)||minimumIndependentSites<2||!Number.isFinite(target)||target<=0||target>=1)return {status:'invalid',groups:[]};
 const accepted=[],rejected=[],seen=new Set();let developmentRejected=0;
 for(const row of rows){
  const key=[row.siteId,row.incidentId,row.metric,row.unit,row.period,row.modelVersion].join('|');
  const comparable=row.siteId&&row.incidentId&&row.metric&&row.unit&&row.period&&row.modelVersion&&row.observationSource&&Number.isFinite(Date.parse(row.predictionFrozenAt))&&Number.isFinite(Date.parse(row.outcomeAvailableAt))&&Date.parse(row.predictionFrozenAt)<Date.parse(row.outcomeAvailableAt)&&row.independent===true&&row.outcomeUsedAsInput===false&&row.modelScope===row.observationScope&&row.modelScope===row.siteId&&row.modelMetric===row.metric&&row.observationMetric===row.metric&&row.modelUnit===row.unit&&row.observationUnit===row.unit&&row.modelPeriod===row.period&&row.observationPeriod===row.period&&Number.isFinite(row.predicted)&&row.predicted>=0&&Number.isFinite(row.observed)&&row.observed>=0&&!seen.has(key);
  // Development cases (replay fits, default anchors) can never be scored.
  if(isDevelopmentCase(row.incidentId)||row.role==='development'){rejected.push(key);developmentRejected++;continue;}
  if(!comparable){rejected.push(key);continue;}seen.add(key);accepted.push(row);
 }
 const groups=[...new Set(accepted.map(r=>r.metric+'|'+r.unit+'|'+r.modelVersion))].map(key=>{
  const rr=accepted.filter(r=>r.metric+'|'+r.unit+'|'+r.modelVersion===key),positive=rr.filter(r=>r.observed>0),sites=new Set(positive.map(r=>r.siteId)).size;
  const siteErrors=[...new Set(positive.map(r=>r.siteId))].map(site=>median(positive.filter(r=>r.siteId===site).map(r=>Math.abs(r.predicted-r.observed)/r.observed)));
  const ape=median(siteErrors),mae=rr.reduce((s,r)=>s+Math.abs(r.predicted-r.observed),0)/rr.length,bias=rr.reduce((s,r)=>s+r.predicted-r.observed,0)/rr.length;
  return {key,count:rr.length,independentSites:sites,zeroObserved:rr.length-positive.length,medianApe:ape,pooledMedianApe:median(positive.map(r=>Math.abs(r.predicted-r.observed)/r.observed)),mae,bias,status:sites<minimumIndependentSites?'insufficient-independent-sites':ape<=target?'meets-development-target':'above-development-target'};
 });
 return {status:groups.length?'evaluated':'no-comparable-holdouts',target,minimumIndependentSites,accepted:accepted.length,rejected:rejected.length,developmentRejected,groups};
}
