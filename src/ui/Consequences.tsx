import {useState} from 'react';
import {ExternalLink} from 'lucide-react';
import {caseComparison} from '../v5/historicalCases.js';
import {SPEED_MAX_PCT,SPEED_STEP_PCT} from '../v5/responseSpeedValue.js';
import {US_MANUFACTURING_RANSOMWARE_2025} from '../v5/likelihood.js';
import {backlogSeries} from './scenarioPresentation.js';
import {trueCostView,speedView,money100} from './trueCostPresentation.js';
import {BacklogChart,timingSeries} from './BacklogChart';
import {FloorPanel} from './FloorPanel';
import {IncidentTimeline} from '../components/IncidentExperience';
import type {Scenario,MethodSection} from './useScenario';

/** Everything the page states about one scenario. Shared with the board brief. */
export function scenarioView(s:Scenario){
 return trueCostView({range:s.range,typicalSummary:s.summary,badSummary:s.study?null:s.badSummary,recovery:s.recovery,plant:s.plantInputs,pathId:s.path,timing:s.timing,caseMode:Boolean(s.study),blocked:s.blocked,outageRange:s.outageRange});
}
export type ScenarioView=ReturnType<typeof scenarioView>;

export const EXCLUSIONS=[
 'True cost counts money spent or lost for good: catch-up overtime, entered scrap, freight and rebuild costs, outside incident response and legal guidance, profit lost for good, and late-delivery penalties when you set a rate.',
 'Outside incident response and legal guidance use an insured-claim average for the plant revenue band (NetDiligence 2025) unless you enter a quote, which replaces the benchmark.',
 'Idle wages are already in payroll, so they are shown and not added. Making up the lost output is counted as overtime; output never made up is counted as profit lost.',
 'Profit delayed is a timing shift. It returns when late orders ship, unless customers cancel. It is shown next to the total and never added.',
 'Not priced: ransom, notification, regulatory work, IT hardware unless entered, customer cancellations and lost future orders, insurance recoveries and deductibles, and management time. Lost customers are the largest omitted item; the ship-late line states the cancellation share at which overtime pays.',
 'The plant is fictional. Equipment, routing and costs are illustrative, not a specific site.'
];

/** Small marker that opens the one Method and sources panel at a section. */
export function Note({s,section,label}:{s:Scenario;section:MethodSection;label:string}){
 return <button type="button" className="ir-note" aria-label={'Method: '+label} title={label} onClick={()=>s.openMethod(section)}>?</button>;
}

/** The selected case (typical or bad) and the other one, for the single global switch. */
export function selectedCase(s:Scenario,view:any){
 const cases=view?.cases;
 if(!cases)return {c:null,other:null};
 const bad=s.caseView==='bad'&&cases.bad;
 return {c:bad?cases.bad:cases.typical,other:bad?cases.typical:cases.bad};
}

function CaseSwitch({s}:{s:Scenario}){
 return <div className="ir-switch" role="group" aria-label="Case">
  <button type="button" aria-pressed={s.caseView==='typical'} onClick={()=>s.setCaseView('typical')}>Typical</button>
  <button type="button" aria-pressed={s.caseView==='bad'} onClick={()=>s.setCaseView('bad')}>Bad case</button>
 </div>;
}

const GROUP_COLOR:Record<string,string[]>={outside:['#6f9fe0','#a3c2ee'],plant:['#58c7b2','#8fe0cf','#3fa592','#bdeee3'],lost:['#e9b360','#f2cf95']};
function Breakdown({s,c}:{s:Scenario;c:any}){
 const counters:Record<string,number>={};
 const rows=c.rows.map((r:any)=>{const i=counters[r.group]=(counters[r.group]??-1)+1;return {...r,color:GROUP_COLOR[r.group]?.[i%GROUP_COLOR[r.group].length]??'#8e9caa'};});
 const segs=rows.filter((r:any)=>r.included&&r.amountUsd>0);
 const total=segs.reduce((x:number,r:any)=>x+r.amountUsd,0)||1;
 return <section className="ir-block ir-breakdown" aria-labelledby="breakdown-title" data-testid="breakdown" data-total={c.amountUsd}>
  <h2 id="breakdown-title">What the cost is made of <Note s={s} section="costs" label="How each cost is set"/></h2>
  <div className="ir-bar" role="img" aria-label={segs.map((r:any)=>r.label+' '+r.display).join(', ')}>
   {segs.map((r:any)=><i key={r.id} style={{flexGrow:r.amountUsd/total,background:r.color}}/>)}
  </div>
  <ul className="ir-items">
   {rows.map((r:any)=><li key={r.id} data-item={r.id} data-amount={r.included?r.amountUsd:''} className={r.included&&r.amountUsd>0?'':'is-quiet'}>
    <span className="ir-swatch" style={{background:r.included&&r.amountUsd>0?r.color:'transparent'}}/><span>{r.label}</span><b>{r.display}</b>
   </li>)}
  </ul>
  <p className="ir-outside" data-testid="outside-total">Not in the total: <span data-testid="delayed">profit delayed <strong>{c.delayed}</strong> until late orders ship</span>{c.idle&&<>, and <span data-testid="not-added-idle">idle wages <strong>{c.idle}</strong> already paid</span></>}.</p>
 </section>;
}

function SpeedPanel({s}:{s:Scenario}){
 const [pctText,setPctText]=useState(String(s.speedPct));
 const [pctNote,setPctNote]=useState<string|null>(null);
 const sv:any=scenarioView(s);
 const likelihood=sv.likelihood;
 const here=sv.plantsPhrase??'this plant';
 const hereOf=(sv.plants??1)>1?here+'\'':'this plant\'s';
 const measures:any=s.measures;
 const v=speedView(s.speed,{pathId:s.path,plant:s.plantInputs,timing:s.timing,annualCostUsd:s.annualCostUsd,plants:sv.plants??1});
 if(!v)return null;
 const bad=s.caseView==='bad';
 // Out-of-range values are clamped in the field itself, with a visible note (never a silent mismatch).
 const onPct=(text:string)=>{
  const n=Number(text);
  if(text.trim()===''||!Number.isFinite(n)){setPctText(text);setPctNote(null);return;}
  const c=Math.min(SPEED_MAX_PCT,Math.max(0,n));
  setPctText(String(c));setPctNote(c!==n?'Capped at '+(n>SPEED_MAX_PCT?SPEED_MAX_PCT+'%, the largest scenario allowed.':'0%.'):null);s.setSpeedPct(c);
 };
 const avoided:any=v.rows.find(r=>r.id==='avoided');
 const restore:any=v.rows.find(r=>r.id==='restore');
 const avoidedUsd=bad?avoided?.badUsd:avoided?.typicalUsd;
 const avoidedText=bad?avoided?.bad:avoided?.typical;
 const verb=v.inputLabel==='Restore business IT'?'Restoring business IT':'Declaring plant systems clean';
 const sens=s.sensitivity?.[bad?'bad':'typical'];
 const earlierLead=v.earlierLead?.[bad?'bad':'typical']??null;
 const cutHelps=typeof avoidedUsd==='number'&&avoidedUsd>0;
 const input=<><input type="number" inputMode="numeric" min={0} max={SPEED_MAX_PCT} step={SPEED_STEP_PCT} value={pctText} aria-label="Restoration improvement, percent" onChange={e=>onPct(e.currentTarget.value)} onBlur={()=>setPctText(String(s.speedPct))}/>% faster</>;
 return <section className="ir-block ir-speed" aria-labelledby="speed-title" data-testid="speed">
  <h2 id="speed-title">{v.title}</h2>
  {v.noEffect?<p className="ir-speed-line">{v.noEffect}</p>:
   cutHelps||!earlierLead
    ?<p className="ir-speed-line">{verb} {input} {cutHelps
     ?<>would avoid <strong data-speed="avoided">{avoidedText}</strong> per incident at {here}.</>
     :<>would <strong data-speed="avoided">not change the cost</strong> in the {bad?'bad':'typical'} case at {hereOf} schedule.</>}</p>
    :<><p className="ir-speed-line" data-testid="speed-earlier-lead">{earlierLead.text} would avoid <strong data-speed="earlier-lead">{earlierLead.value}</strong> per incident at {here}.</p>
     <p className="ir-small">{verb} {input} would <span data-speed="avoided">not change the cost</span> in the {bad?'bad':'typical'} case at {hereOf} schedule.</p></>}
  {pctNote&&<p className="ir-warn" role="status" data-testid="pct-note">{pctNote}</p>}
  {v.aboveSurveys&&<p className="ir-warn">{v.aboveSurveys}</p>}
  <p className="ir-tag">{v.disclaimer}</p>
  <details className="ir-more">
   <summary>Details and break-even</summary>
   <dl className="ir-kv">
    {restore&&<div><dt>Restoration time</dt><dd>{bad?restore.bad:restore.typical}</dd></div>}
    {v.earlier&&<div data-speed="earlier"><dt>{v.earlier.label}</dt><dd>avoids {bad?v.earlier.bad:v.earlier.typical}</dd></div>}
   </dl>
   {v.perDay&&<p className="ir-small">{v.perDay}</p>}
   <label className="ir-field ir-field-inline"><span>Annual cost of faster response</span><span className="ir-money">$<input type="number" inputMode="numeric" min={0} step={1000} placeholder="Amount" aria-label="Annual cost, dollars" value={s.annualCostUsd??''} onChange={e=>{const n=Number(e.currentTarget.value);s.setAnnualCostUsd(e.currentTarget.value===''||!(n>0)?null:n);}}/></span></label>
   <p className="ir-small" data-testid="break-even">{v.breakEven??v.breakEvenPrompt}</p>
   {sens&&<table className="ir-table"><caption>Avoided cost by improvement, {bad?'bad':'typical'} case</caption><thead><tr>{sens.map((x:any)=><th scope="col" key={x.pct}>{x.pct}%</th>)}</tr></thead>
    <tbody><tr>{sens.map((x:any)=><td key={x.pct}>{money100(x.avoidedUsd)}</td>)}</tr></tbody></table>}
   <p className="ir-small">{v.context} <a href={v.contextSource} target="_blank" rel="noopener noreferrer">Source</a></p>
   {measures?.rows?.length>0&&<table className="ir-table" data-testid="measures"><caption>What cuts the typical cost most here</caption><thead><tr><th scope="col">Measure</th><th scope="col">Avoids</th></tr></thead>
    <tbody>{measures.rows.map((r:any)=><tr key={r.id} title={r.note}><td>{r.label}</td><td>{r.costsMore?'Costs more':r.noModeledDifference?'No modeled difference':money100(r.avoidedUsd)}</td></tr>)}</tbody></table>}
   {measures?.rows?.length>0&&<p className="ir-small">Each row reruns this incident with one change; measure costs are not assumed. {measures.insurance}</p>}
   {likelihood&&<p className="ir-small" data-testid="likelihood">{likelihood} <a href={US_MANUFACTURING_RANSOMWARE_2025.source} target="_blank" rel="noopener noreferrer">Source</a></p>}
   <p className="ir-small">Context, not a probability: SANS 2026 reports that 34% of respondents had an ICS/OT incident in the past 12 months. That is a respondent share across sectors, not this plant's annual chance.</p>
  </details>
 </section>;
}

/**
 * Case mode: the company's reported outcome beside the same incident on the user's plant, row by
 * row, so the two can be read against each other. Documented cells carry their source; modeled
 * cells come from the same view as the rest of the page. Reported figures are company-wide and
 * are never scaled, added to, or scored against the plant estimate.
 */
const SHARED_IT_CHOICES=[1,2,3,5,10,20];

function CaseComparison({s,c}:{s:Scenario;c:any}){
 const study=s.study!;
 const doc:any=caseComparison(study);
 const plants=Math.max(1,Math.floor(Number(s.plantInputs.sharedItPlants)||1));
 const kpi=(id:string)=>(c?.supporting??[]).find((k:any)=>k.id===id)?.value??null;
 const yours=plants>1?'Your '+plants+' plants':'Your plant';
 const Doc=({f}:{f:any})=>f?<>{f.text} <a href={f.url} target="_blank" rel="noopener noreferrer" aria-label="Source"><ExternalLink size={12}/></a></>:<span className="ir-muted">Not reported</span>;
 const rows:Array<[string,any,any]>=[
  ['Reach',<Doc f={doc?.reach}/>,<label className="ir-compare-plants">Plants on this business IT <select aria-label="Plants sharing business IT" value={plants} onChange={e=>s.setSharedItPlants(Number(e.currentTarget.value))}>{SHARED_IT_CHOICES.map(n=><option key={n} value={n}>{n}</option>)}</select>{plants>1?<span className="ir-muted"> stop together; outside response is one engagement</span>:null}</label>],
  ['Recovery',<Doc f={doc?.recovery}/>,c&&<><span data-kpi="down"><strong>{kpi('down')}</strong> production down</span>, back to normal <span data-kpi="normal"><strong>{kpi('normal')}</strong></span></>],
  ['Orders',<Doc f={doc?.orders}/>,c&&<span data-kpi="orders"><strong>{kpi('orders')}</strong> orders late at peak</span>],
  ['Sales',<Doc f={doc?.sales}/>,'None assumed lost: late orders ship later'],
  ['Cost',<Doc f={doc?.cost}/>,c&&<><strong className="ir-compare-cost" data-testid="true-cost-value" data-amount={c.amountUsd} data-case={c.id}>{c.value}</strong> true cost <Note s={s} section="recovery" label="How recovery time is set"/></>]
 ];
 return <section className="ir-documented" aria-label="Documented outcome">
  <div className="ir-banner" role="status"><span>Running the {study.name} incident ({study.year}) on {plants>1?'these '+plants+' plants':'your plant'}.</span>
   <span className="ir-banner-actions"><button type="button" className="ir-link" onClick={()=>s.setDrawer('case')}>Case evidence</button><button type="button" className="ir-button" onClick={s.closeCase}>Back to my scenario</button></span></div>
  <table className="ir-compare">
   <thead><tr><td/><th scope="col">{study.name} <span className="ir-label is-documented">Documented outcome</span></th><th scope="col">{yours} <span className="ir-label is-modeled">Modeled estimate</span></th></tr></thead>
   <tbody>{rows.map(([label,left,right])=><tr key={label}><th scope="row">{label}</th><td>{left}</td><td>{right}</td></tr>)}</tbody>
  </table>
  <p className="ir-small">{study.name}'s figures are company-wide; yours are {plants>1?'these '+plants+' plants, each like the one configured,':'one plant'} at their recovery pace. Reported figures are never scaled to your plant.</p>
 </section>;
}

const FACT_UNIT:Record<string,string>={normal:'after the incident'};

export function Consequences({s}:{s:Scenario}){
 const view:any=scenarioView(s);
 const study=s.study;
 const {c,other}=selectedCase(s,view);
 const bad=s.caseView==='bad'&&!study;
 const source=study?null:bad?s.badSummaries:s.summaries;
 const series=study?(s.summary?.available?[{id:'case',label:study.name+' pace at your plant',color:'#edbd73',points:backlogSeries(s.summary,s.plantInputs),selected:true}]:[])
  :source?timingSeries(source,s.timing,x=>backlogSeries(x,s.plantInputs)):[];
 const hasBacklog=series.some(x=>x.points.some(p=>p.orders>0.01));
 const facts=(c?.supporting??[]).filter((k:any)=>k.id!=='output');
 const ok=!(s.loading||(!s.verifiedResponse&&!s.error))&&!s.error&&view.available&&c;
 // These are items of the page grid (.ir-layout): answer strip beside the choices, the floor
 // full width under it, then faster response and the chart. Phones stack them in that order,
 // with the floor directly under the facts.
 return <>
  {study&&<div className="ir-doc"><CaseComparison s={s} c={ok?c:null}/></div>}
  {s.loading||(!s.verifiedResponse&&!s.error)?<p className="ir-status" role="status">Loading the scenario.</p>
   :s.error?<div className="ir-status is-error" role="alert"><p>The scenario could not be loaded: {s.error}</p><p className="ir-small">IRMA does not fall back to other data when the selected source fails.</p></div>
   :!ok?<p className="ir-status" data-testid="answer" aria-live="polite">{view.sentence||(study?'Loading the case replay.':'')}</p>:null}
  {ok&&!study&&<>
   <section className="ir-hero" aria-label="True cost of this disruption" data-testid="true-cost">
    {view.cases.bad&&<CaseSwitch s={s}/>}
    <div className="ir-figure">
     <strong data-testid="true-cost-value" data-amount={c.amountUsd} data-case={c.id}>{c.atLeast&&<small>At least </small>}{c.value}</strong>
     {other&&<button type="button" className="ir-other" data-testid="true-cost-other" data-amount={other.amountUsd} onClick={()=>s.setCaseView(other.id)} aria-label={'Show the '+other.label.toLowerCase()+': '+other.value}>{other.id==='bad'?'up to ':'typical '}<span className="ir-other-value">{other.value}</span></button>}
    </div>
    <p className="ir-plain" data-testid="answer" aria-live="polite">{c.plain} <Note s={s} section="recovery" label="How recovery time is set"/></p>
    {c.shipLate&&<p className="ir-alt" data-testid="ship-late">{c.shipLate}</p>}
    {view.headline.unverified&&<p className="ir-label is-unverified" data-testid="unverified">{view.headline.unverified}</p>}
   </section>
   <dl className="ir-facts" aria-label="What happens to production">
    {facts.map((k:any)=><div key={k.id} data-kpi={k.id}><dt>{k.label}</dt><dd><strong>{k.value}</strong>{FACT_UNIT[k.id]&&/^\d|^Day/.test(k.value)&&<span> {FACT_UNIT[k.id]}</span>}</dd></div>)}
   </dl>
  </>}
  {ok&&<Breakdown s={s} c={c}/>}
  <section className="ir-floor-area" aria-labelledby="floor-title">
   <FloorPanel s={s}/>
   {!study&&s.board&&!s.blocked&&<details className="ir-more ir-spread"><summary>How this incident spreads</summary>
    {s.incidentDetail&&<p className="ir-small" data-testid="incident-detail">{s.incidentDetail}</p>}
    <IncidentTimeline incidentId={s.incidentId} board={s.board} assetStates={s.safeStates} run={s.details?.run??null} phase={s.incidentPhase} onPhaseChange={s.setIncidentPhase} onShowEvidence={()=>s.openMethod('sources')}/>
   </details>}
   {study&&<p className="ir-small">Documented incident: {study.impact}</p>}
  </section>
  {ok&&!study&&<SpeedPanel s={s}/>}
  {ok&&hasBacklog&&<section className="ir-block ir-chart-block" aria-label="Backlog by detection timing">
   <BacklogChart series={series} caption={study?'Orders waiting to ship, at the documented recovery pace':'Orders waiting to ship, by detection time'}/>
   {!study&&s.summaries&&<button type="button" className="ir-link" onClick={()=>s.setDrawer('compare')}>Compare timings</button>}
  </section>}
 </>;
}
