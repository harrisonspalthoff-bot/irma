/**
 * Plain-language presentation of the true cost of a disruption (docs/design/TRUE_COST_SPEC.md
 * section 2). Pure and display-only: reads trueCost / trueCostRange / responseSpeedValue results
 * and the summaries they came from. The dashboard and the board brief both render trueCostView,
 * so they cannot disagree. Money is rounded to the nearest $100 for display only.
 */
import {OT_ONLY_PATH_ID} from '../v5/propagationLevels.js';
import {BAND_WITHIN} from '../v5/recoveryRange.js';
import {DEFAULT_PRODUCT_LABEL,SPEED_CONTEXT} from '../v5/responseSpeedValue.js';
import {metricsFor,formatWorkingDays,whole} from './scenarioPresentation.js';
import {shipLateBreakEven,plantMultiplier} from '../v5/trueCost.js';
import {likelihoodFloor} from '../v5/likelihood.js';

const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
/** Nearest $100, e.g. $75,300. */
export function money100(n){return typeof n==='number'&&Number.isFinite(n)?usd.format(Math.round(n/100)*100):null;}
const money1=n=>typeof n==='number'&&Number.isFinite(n)?usd.format(Math.round(n)):null;
function oneDecimal(n){const r=Math.round(n*10)/10;return Number.isInteger(r)?String(r):r.toFixed(1);}
/** Working days: one decimal under 10, whole above. */
export function dayCount(days){return days<=0?'0':days<10?oneDecimal(days):whole(days);}
const calendarDays=hours=>{const d=hours/24;return d<10?oneDecimal(d):whole(d);};
const plural=(n,w)=>Number(n)===1?w:w+'s';

export const PATH_PHRASE=Object.freeze({IT_ONLY:'IT-only incident',IT_ONLY_DISCONNECT:'plant-disconnect incident',IT_TO_OT:'IT-to-OT incident',OT_SEVERE:'OT incident',WORST_CASE:'physical-damage incident'});
const EARLIER_LEAD=Object.freeze({during:'Detecting with early warning instead of during disruption',outage:'Detecting during disruption instead of at outage',later:'Detecting at outage instead of later'});
const EARLIER_LABEL=Object.freeze({during:'Detect with early warning, not during disruption',outage:'Detect during disruption, not at outage',later:'Detect at outage, not later'});
const TIMING_CLAUSE=Object.freeze({early:'detected with early warning',during:'detected during disruption',outage:'detected at outage',later:'detected later'});

/** "IT back in 7 days" or, on the OT path, "Plant systems clean in 30 days". */
export function restoreLine(pathId,restoreHours){
 const d=calendarDays(restoreHours);
 return (pathId===OT_ONLY_PATH_ID?'Plant systems clean in ':'IT back in ')+d+' '+plural(d,'day');
}

/** "58% of surveyed manufacturers recovered within a week; 92% within a month. Sophos 2025, n=332". */
export function bandSourceLine(recovery){
 const {typical,bad,survey}=recovery;
 const who=survey.id==='sans-2026-ot'?'surveyed OT incidents were remediated':'surveyed manufacturers recovered';
 return Math.round(typical.cumulativePct)+'% of '+who+' within '+BAND_WITHIN[typical.band]+'; '+Math.round(bad.cumulativePct)+'% within '+BAND_WITHIN[bad.band]+'. '+survey.label+(survey.n?', n='+survey.n:'');
}

/** No order falls behind (catch-up covers the outage). */
function noneLate(summary){return !(summary.ordersBehindPeak>0.01||summary.productionOrdersBehindPeak>0.01);}
/** Back to normal; with no order late it is the day full output returns ("Full output day N"). */
function normalValue(d,summary,m){return noneLate(summary)&&m.fullOutputDay?'Full output day '+whole(m.fullOutputDay):dayValue(d,summary);}
function dayValue(d,summary){return d===0?'No backlog':d===null?(summary?.queueCannotClear?'Does not recover':'Beyond 1 year'):'Day '+whole(d);}

/** "this plant" or "these N plants". */
export function plantsPhrase(n){return n>1?'these '+n+' plants':'this plant';}
/** "this plant's" or "these N plants'". */
export function plantsPossessive(n){return n>1?'these '+n+' plants\'':'this plant\'s';}

/** The four supporting numbers. bad may be null (case replay). */
export function supportingNumbers(typical,bad,plant){
 if(!typical?.available)return [];
 const m=metricsFor(typical,plant),mb=bad?.available?metricsFor(bad,plant):null;
 const btnT=m.backToNormalDay,btnB=mb?mb.backToNormalDay:null;
 const nT=plantMultiplier(typical,plant),nB=bad?.available?plantMultiplier(bad,plant):1;
 return [
  {id:'down',label:'Production down',value:m.downtimeDays>0?dayCount(m.downtimeDays)+' working '+plural(dayCount(m.downtimeDays),'day'):'None',
   bad:mb?'Bad case: '+dayCount(mb.downtimeDays):null,detail:m.downtimeHours>0?whole(m.downtimeHours)+' scheduled hours of full-plant output.':'Machines, inspection and job release keep running.'},
  {id:'orders',label:'Orders late at peak',value:whole(m.ordersLate*nT),bad:mb?'Bad case: '+whole(mb.ordersLate*nB):null,detail:'Extra orders waiting to ship at the worst point'+(nT>1?', across '+nT+' plants.':'.')},
  {id:'normal',label:'Back to normal',value:normalValue(btnT,typical,m),bad:mb?'Bad case: '+normalValue(btnB,bad,mb).toLowerCase():null,
   detail:noneLate(typical)?(m.fullOutputDay?'No orders late; full output returns on this day.':'No orders late.'):'Day the order queue clears, in calendar days from the incident.'},
  {id:'output',label:'Full output returns',value:m.fullOutputDay?'Day '+whole(m.fullOutputDay):'No stop',bad:mb?'Bad case: '+(mb.fullOutputDay?'day '+whole(mb.fullOutputDay):'no stop'):null,detail:'Calendar day the plant runs at full output again.'}
 ];
}

/** Itemized breakdown for one trueCost result; amounts keep cents in amountUsd for checks. */
export function breakdownRows(tc,summary){
 if(!tc?.available)return [];
 const rate=summary?.detail?.catchupBenchmark?.rate;
 return tc.components.filter(c=>!(['rebuild','scrap','freight'].includes(c.id)&&!c.entered)).map(c=>{
  let note=c.populationNote;
  if(c.id==='catchup'&&typeof c.amountUsd==='number'&&c.amountUsd>0)note=whole(c.catchupHours)+' hours at '+(rate?money1(rate)+'/h':'the overtime rate')+' to make up '+whole(c.catchupUnits)+' units.';
  else if(c.id==='catchup'&&c.amountUsd===0)note='No overtime needed: regular spare capacity makes up the lost output.';
  return {id:c.id,group:c.group,label:c.label,amountUsd:c.off?0:c.amountUsd,display:c.off?'Off':c.amountUsd===null?'Not priced':money100(c.amountUsd),note,off:Boolean(c.off),
   included:!c.off&&typeof c.amountUsd==='number'};
 });
}

/**
 * Everything the front page and the brief state about the true cost of one scenario.
 * @param {{range:any,typicalSummary:any,badSummary:any,recovery:any,plant:any,pathId:string,timing:string,caseMode?:boolean,blocked?:boolean,outageRange?:any}} input
 */
export function trueCostView({range,typicalSummary,badSummary,recovery,plant,pathId,timing,caseMode=false,blocked=false,outageRange=null}){
 if(blocked)return {available:false,blocked:true,sentence:'Your plant readiness answers close this incident path, so this incident does not reach production with your answers. Change Plant readiness or choose another incident to see consequences.'};
 if(!range||!typicalSummary?.available)return {available:false,blocked:false,sentence:typicalSummary?.unavailableReason??''};
 const t=range.typical,b=caseMode?null:range.bad;
 const partial=range.partial;
 const lead=(caseMode?'':'A typical ')+(PATH_PHRASE[pathId]??'incident');
 const none=typicalSummary.state==='none';
 const tUsd=money100(t.trueCostUsd),bUsd=b?money100(b.trueCostUsd):null;
 const atLeast=partial?'at least ':'about ';
 let sentence;
 const mT=metricsFor(typicalSummary,plant),mB=!caseMode&&badSummary?.available?metricsFor(badSummary,plant):null;
 if(caseMode){
  sentence='Modeled for your plant with the documented recovery pace: the incident costs '+plantsPhrase(t.plants)+' '+atLeast+tUsd+' for good. Production is down '+formatWorkingDays(mT.downtimeDays)+'.';
 }else if(none&&(!badSummary||badSummary.state==='none')){
  sentence='A typical '+(PATH_PHRASE[pathId]??'incident')+', '+TIMING_CLAUSE[timing]+', does not affect production at '+plantsPhrase(t.plants)+'. Outside response and legal still cost '+atLeast+tUsd+'.';
 }else{
  const range2=bUsd&&bUsd!==tUsd?', and up to '+bUsd+' in a bad case.':' in both the typical and the bad case.';
  const days=mB&&dayCount(mB.downtimeDays)!==dayCount(mT.downtimeDays)?dayCount(mT.downtimeDays)+' to '+dayCount(mB.downtimeDays)+' working days':formatWorkingDays(mT.downtimeDays);
  const dT=range.delayedProfit.typical,dB=range.delayedProfit.bad;
  const delayed=typeof dT==='number'&&typeof dB==='number'&&(dT>0||dB>0)?', and '+(money100(dT)===money100(dB)?money100(dT):money100(dT)+' to '+money100(dB))+' of profit arrives late':'';
  sentence=lead+', '+TIMING_CLAUSE[timing]+', costs '+plantsPhrase(t.plants)+' '+atLeast+tUsd+' for good'+range2+' Production is down '+days+(t.plants>1?' at each':'')+delayed+'.';
 }
 const typicalR=typicalSummary.selected?.restoreHours??null,badR=badSummary?.selected?.restoreHours??null;
 const delta=outageRange&&timing!=='outage'&&!caseMode&&typeof outageRange.typicalUsd==='number'?t.trueCostUsd-outageRange.typicalUsd:null;
 return {
  available:true,blocked:false,caseMode,partial,sentence,plants:t.plants??1,plantsPhrase:plantsPhrase(t.plants??1),
  headline:{label:'True cost of this disruption',value:tUsd,amountUsd:t.trueCostUsd,
   sub:caseMode?'Documented recovery pace, priced with the older overtime-day method':'Typical, '+(typicalR!==null?restoreLine(pathId,typicalR):''),
   bad:b?{value:bUsd,amountUsd:b.trueCostUsd,line:'Bad case '+bUsd+', '+(badR!==null?restoreLine(pathId,badR):'')}:null,
   bandSource:caseMode?null:bandSourceLine(recovery),sourceUrl:caseMode?null:recovery.survey.url,
   unverified:!caseMode&&recovery.survey.verified===false?'Unverified source data (SANS 2026 bins awaiting check)':null,
   partialNote:partial?'At least: not priced, '+t.notPriced.join('; ')+'.':null,
   delta:delta===null?null:Math.abs(delta)<50?'Same as at outage':(delta<0?'−':'+')+money100(Math.abs(delta))+' vs at outage',better:delta===null?null:delta<0},
  delayed:{label:'Profit delayed',tag:'not added',value:(()=>{const dT=range.delayedProfit.typical,dB=range.delayedProfit.bad;if(typeof dT!=='number')return 'Not priced';if(caseMode||typeof dB!=='number'||money100(dT)===money100(dB))return money100(dT);return money100(dT)+' to '+money100(dB);})(),note:'Arrives when late orders ship'},
  supporting:supportingNumbers(typicalSummary,caseMode?null:badSummary,plant),
  likelihood:caseMode?null:likelihoodLine(t.trueCostUsd,t.plants??1),
  breakdown:{typical:{title:'What the '+tUsd+' is made of',rows:breakdownRows(t,typicalSummary),totalUsd:t.trueCostUsd,total:tUsd,notAdded:t.notAdded,notPriced:t.notPriced},
   bad:b?{title:'What the '+bUsd+' is made of',rows:breakdownRows(b,badSummary),totalUsd:b.trueCostUsd,total:bUsd,notAdded:b.notAdded,notPriced:b.notPriced}:null},
  cases:{typical:caseFigures({id:'typical',label:'Typical',tc:t,summary:typicalSummary,plant,pathId,delayedUsd:range.delayedProfit.typical,caseMode,partial}),
   bad:b?caseFigures({id:'bad',label:'Bad case',tc:b,summary:badSummary,plant,pathId,delayedUsd:range.delayedProfit.bad,caseMode,partial}):null},
  notPricedLine:'Not priced: ransom, notification, IT hardware, lost customers, regulatory work.',
  roundingNote:'Rounded; items may not add to the total by up to $100.'
 };
}

/** How often: the listed-victim floor and the expected annual cost at that floor. */
export function likelihoodLine(typicalUsd,plants=1){
 const f=likelihoodFloor(typicalUsd);
 if(f.expectedAnnualCostUsd===null)return null;
 const perYear=usd.format(Math.max(10,Math.round(f.expectedAnnualCostUsd/10)*10));
 const pct=(Math.round(f.chanceOverYears*1000)/10).toFixed(1)+'%';
 return 'How often: at least 1 in '+whole(f.oneIn)+' US manufacturing sites a year is a publicly listed ransomware victim ('+whole(f.incidents)+' incidents in 2025 across '+whole(f.establishments)+' sites). At that rate '+plantsPhrase(plants)+(plants>1?' expect ':' expects ')+perYear+' a year in true cost and a '+pct+' chance of at least one incident in '+f.years+' years. Unlisted incidents push the real rate up; listed ones that did not stop production push it down.';
}

/**
 * Optional ship-late alternative (summary.shipLate, when the model provides it): one quiet line.
 * Returns null when the field is absent, so the page renders the same before and after it exists.
 */
export function shipLateLine(sl,overtimeUsd=null,be=null){
 if(!sl||typeof sl.trueCostUsd!=='number')return null;
 // Both paths are shown; the comparison is stated, never chosen (owner decision A).
 const diff=typeof overtimeUsd==='number'?sl.trueCostUsd-overtimeUsd:null;
 const cmp=diff===null?'':Math.abs(diff)<50?', the same as with overtime':', '+money100(Math.abs(diff))+(diff<0?' less':' more');
 const conj=diff!==null&&diff<0?' but':' and';
 const n=typeof sl.extraDaysLate==='number'?whole(sl.extraDaysLate):0;
 const when=typeof sl.backToNormalDay!=='number'?','+conj+' orders don\'t recover within a year'
  :n>0?','+conj+' orders recover '+n+' '+plural(n,'day')+' later':'';
 return 'Shipping late: '+money100(sl.trueCostUsd)+cmp+when+breakEvenClause(be);
}

/** What customer behavior would make overtime the cheaper plan (shipLateBreakEven). Kept short: the page has a word budget. */
export function breakEvenClause(be){
 if(!be?.shipLateCheaper)return '';
 const share=be.everyOrder?null:typeof be.lostSharePct==='number'?(be.lostSharePct<1?'1%':whole(Math.floor(be.lostSharePct))+'%'):null;
 const r=be.penaltyPerOrderDayUsd;
 const rate=typeof r==='number'?(r<10?'$'+(Math.floor(r*100)/100).toFixed(2):'$'+whole(Math.floor(r)))+' per order per day':null;
 if(share&&rate)return '. Overtime pays if over '+share+' of late orders cancel or penalties top '+rate;
 if(share)return '. Overtime pays if over '+share+' of late orders cancel';
 if(rate)return '. Overtime pays only if penalties top '+rate;
 return '';
}

/**
 * Figures for one case (typical or bad), so the page can show one case at a time and each
 * number once. Values are copied from the same trueCost result and summary as the rest of the view.
 */
function caseFigures({id,label,tc,summary,plant,pathId,delayedUsd,caseMode,partial}){
 const restoreH=summary?.selected?.restoreHours??null;
 const none=summary?.state==='none';
 const plain=caseMode?'Spent or lost for good, at the documented recovery pace.'
  :none?'Production keeps running. This is outside response and legal guidance.'
  :'Spent or lost for good, with '+(restoreH!==null?restoreLine(pathId,restoreH).replace(/^IT/,'business IT').replace(/^Plant/,'plant'):'restoration as modeled')+'.';
 const idle=tc.notAdded?.find(n=>n.id==='idle');
 return {id,label,shipLate:shipLateLine(summary?.shipLate,tc.trueCostUsd,shipLateBreakEven(summary,tc.trueCostUsd,plant)),value:money100(tc.trueCostUsd),amountUsd:tc.trueCostUsd,atLeast:Boolean(partial),plain,
  supporting:supportingNumbers(summary,null,plant),
  rows:breakdownRows(tc,summary),
  delayed:typeof delayedUsd==='number'?money100(delayedUsd):'Not priced',delayedUsd:typeof delayedUsd==='number'?delayedUsd:null,
  idle:typeof idle?.amountUsd==='number'?money100(idle.amountUsd):null};
}

/** Plain idle wages sentence for the breakdown. */
export function idleSentence(notAdded){
 const idle=notAdded?.find(n=>n.id==='idle');
 return typeof idle?.amountUsd==='number'?'Not added: wages paid while the floor was idle '+money100(idle.amountUsd)+'. Already in payroll; making up the output is counted as overtime.':null;
}

/** Faster-response panel copy. speed is responseSpeedValue() output. */
export function speedView(speed,{pathId,plant,timing,annualCostUsd,plants=1}){
 const here=plantsPhrase(plants);
 if(!speed||speed.error)return null;
 const label=speed.productLabel||DEFAULT_PRODUCT_LABEL;
 const title='Value of '+(label===DEFAULT_PRODUCT_LABEL?'faster incident response':label);
 const t=speed.typical,b=speed.bad;
 // Per-day slope only from cases where the cut avoids something: a cut that does not reach a
 // working day shows $0, which is true for that case but misleading as a rate.
 const priced=[t,b].filter(c=>c&&c.avoidedUsd>0&&typeof c.costPerDownDayUsd==='number');
 const per=priced.map(c=>c.costPerDownDayUsd);
 const delayedPer=priced.map(c=>c.delayedPerDownDayUsd).filter(v=>typeof v==='number');
 const zeroNote=['typical','bad'].map(k=>({k,c:k==='typical'?t:b})).filter(x=>x.c&&x.c.avoidedUsd<=0&&!speed.noEffect).map(x=>'In the '+(x.k==='typical'?'typical':'bad')+' case this cut avoids nothing at '+plantsPossessive(plants)+' schedule.');
 const perText=per.length?(money100(Math.min(...per))===money100(Math.max(...per))?money100(per[0]):money100(Math.min(...per))+' to '+money100(Math.max(...per))):null;
 const perDay=perText?'Each working day production is down costs '+here+' about '+perText+' in true cost'+(delayedPer.length&&Math.max(...delayedPer)>0?', and pushes '+money100(Math.max(...delayedPer))+' of profit later.':'.'):null;
 const restore=c=>c?calendarDays(c.restoreHoursA)+' → '+calendarDays(c.restoreHoursB)+' days':null;
 const be=speed.breakEven;
 let breakEven=null;
 if(typeof annualCostUsd==='number'&&annualCostUsd>0){
  const bt=be.typical,bb=be.bad;
  // Spec copy per case: "needs X such incidents a year" only when X > 1; otherwise "avoids one such incident every N years".
  const form=(x,lead)=>!x||x.noEffect?(lead?'avoids nothing in this case, so there is no break-even':'no break-even')
   :x.incidentsPerYear>1?(lead?'needs '+oneDecimal(x.incidentsPerYear)+' such incidents a year to pay for itself':'needs '+oneDecimal(x.incidentsPerYear)+' a year')
   :(lead?'pays for itself if it avoids one such incident every '+oneDecimal(x.yearsPerIncident)+' years':'every '+oneDecimal(x.yearsPerIncident)+' years');
  breakEven='At '+money1(annualCostUsd)+' a year, this '+form(bt,true)+' (bad case: '+form(bb,false)+').';
 }
 const earlierT=speed.earlier?.typical,earlierB=speed.earlier?.bad;
 const from=(earlierT??earlierB)?.fromTiming;
 const earlier=from?{label:EARLIER_LABEL[from],typical:earlierT?money100(earlierT.avoidedUsd):'n/a',bad:earlierB?money100(earlierB.avoidedUsd):'n/a'}:null;
 // When the restoration cut avoids nothing in a case, the sentence leads with earlier detection
 // instead (never a $0 lead). Still a presenter scenario.
 const lead=x=>x&&x.avoidedUsd>0.5?{text:EARLIER_LEAD[x.fromTiming],value:money100(x.avoidedUsd),usd:x.avoidedUsd}:null;
 const earlierLead={typical:lead(earlierT),bad:lead(earlierB)};
 return {title,disclaimer:'Set by the presenter, not a measured product effect.',
  noEffect:speed.noEffect?'Faster restoration does not change '+plantsPossessive(plants)+' cost in this case: restart is set by plant-server and controller checks, not business IT.':null,
  perDay,zeroNote:zeroNote.join(' ')||null,inputLabel:pathId===OT_ONLY_PATH_ID?'Declare plant systems clean':'Restore business IT',pct:speed.pct,
  rows:[{id:'restore',label:'Restoration time',typical:restore(t),bad:restore(b)},{id:'avoided',label:'Avoided true cost per incident',typical:t?money100(t.avoidedUsd):'n/a',bad:b?money100(b.avoidedUsd):'n/a',typicalUsd:t?.avoidedUsd??null,badUsd:b?.avoidedUsd??null}],
  earlier,earlierLead,breakEven,breakEvenPrompt:'Enter an annual cost to see how often an incident must be avoided.',
  aboveSurveys:speed.aboveSurveys?'Above the reduction reported in published surveys.':null,
  context:'Published surveys report reductions up to about a third (IBM 2025, data breaches).',contextSource:SPEED_CONTEXT.source,
  timing};
}
