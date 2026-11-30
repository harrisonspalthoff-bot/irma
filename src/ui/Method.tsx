import {useEffect} from 'react';
import {ExternalLink} from 'lucide-react';
import {CONFIGURED_RUN_ASSUMPTIONS} from '../v5/configuredRun.js';
import {TRUE_COST_ASSUMPTIONS} from '../v5/trueCost.js';
import {RANSOMWARE_RECOVERY_SURVEY} from '../v5/publicCalibrationEvidence.js';
import {NETDILIGENCE_MANUFACTURING_SME_INCIDENT_USD,RANSOMWARE_FORENSICS_CONTEXT_USD,RESPONSE_COST_BENCHMARKS} from '../v5/industryBenchmarks.js';
import {BAND_SPAN} from '../v5/recoveryRange.js';
import {v5Money} from '../v5/posture.js';
import {IncidentEvidence} from '../components/IncidentExperience';
import {OrderExamples} from '../components/OrderExamples';
import {assumptionRows,TIMING_TEXT} from './scenarioPresentation.js';
import {money100} from './trueCostPresentation.js';
import {scenarioView,selectedCase,EXCLUSIONS} from './Consequences';
import {Drawer} from './Drawers';
import type {Scenario,MethodSection} from './useScenario';

const SECTIONS:Array<[MethodSection,string]>=[['recovery','How recovery time is set'],['costs','How each cost is set'],['numbers','What the numbers mean'],['response','Benchmarks and the 90-day case'],['counted',"What is and isn't counted"],['sources','Sources and research']];

/** A claim with no public figure says so in words instead of showing 'n/a'. */
function claimFigure(c:any){
 const f=String(c?.figure??'').trim();
 return !f||/^n\/?a$/i.test(f)?'No public source; set your own rate in Plant details.':f;
}

/**
 * The single Method and sources panel. Everything that explains a number (recovery basis,
 * cost notes, definitions, benchmarks, exclusions, assumptions, sources) lives here, so the
 * page itself shows each number once.
 */
export function MethodPanel({s}:{s:Scenario}){
 const open=s.method;
 useEffect(()=>{
  if(!open)return;
  const t=window.setTimeout(()=>document.getElementById('method-'+open)?.scrollIntoView({block:'start'}),30);
  return ()=>window.clearTimeout(t);
 },[open]);
 if(!open)return null;
 const view:any=scenarioView(s);
 const {c}=selectedCase(s,view);
 const study=s.study;
 const r=s.recovery;
 const caseName=s.caseView==='bad'&&!study?'bad case':'typical case';
 const assumptions=[...assumptionRows(s.summary??{assumptions:CONFIGURED_RUN_ASSUMPTIONS}),...assumptionRows({assumptions:TRUE_COST_ASSUMPTIONS})];
 const outcomeClaims=new Set(String(s.board?.outcome?.claims||'').split(',').filter(Boolean));
 const repo=s.repository;
 const claims=(repo.claims??[]).filter((x:any)=>outcomeClaims.has(x.claim_id));
 const otherClaims=(repo.claims??[]).filter((x:any)=>!outcomeClaims.has(x.claim_id));
 const triggered=(s.regulatoryRows??[]).filter((x:any)=>x.triggered===true);
 const tail=s.range?.tail;
 const span=(b:string)=>BAND_SPAN[b as keyof typeof BAND_SPAN];
 return <Drawer label="Method and sources" onClose={()=>s.setMethod(null)} variant="wide">
  <nav className="ir-method-nav" aria-label="Method sections">{SECTIONS.map(([id,label])=><a key={id} href={'#method-'+id} onClick={e=>{e.preventDefault();document.getElementById('method-'+id)?.scrollIntoView({block:'start',behavior:'smooth'});}}>{label}</a>)}</nav>
  <div className="ir-method">
   <section id="method-recovery" aria-labelledby="mh-recovery">
    <h3 id="mh-recovery">How recovery time is set</h3>
    {study?<p className="m4-step-note">A documented case uses the recovery pace the company reported, not the survey.</p>:<>
     <p className="m4-step-note" data-testid="recovery-line">Recovery time comes from survey data, not from you: typical {span(r.typical.band)}, bad case {span(r.bad.band)} ({r.survey.id==='sans-2026-ot'?'SANS 2026 OT survey, unverified source data':r.survey.label+' manufacturing, n='+r.survey.n}). <a href={r.survey.url} target="_blank" rel="noopener noreferrer">Source</a></p>
     <p className="m4-step-note">Typical is the band that holds the median incident; bad case is the band that holds the 90th percentile. IRMA uses the slow end of each band because the survey publishes bins only; interpolating inside a bin would invent a distribution the source does not state.</p>
     <table className="m4-sens"><thead><tr><th scope="col">Within</th>{r.cumulative.filter((x:any)=>x.band!=='BEYOND').map((x:any)=><th scope="col" key={x.band}>{span(x.band)}</th>)}</tr></thead>
      <tbody><tr><th scope="row">Cumulative share</th>{r.cumulative.filter((x:any)=>x.band!=='BEYOND').map((x:any)=><td key={x.band}>{Math.round(x.cumulativePct)}%</td>)}</tr></tbody></table>
     <ul>
      <li>Population: {r.survey.population}. Measures: {r.survey.measures}.</li>
      {r.survey.verified===false&&<li>Unverified source data: the SANS 2026 bins are awaiting a check against the report. Their bin edges do not match IRMA's bands, and the published shares sum to 93%. Normalizing by 93% or treating the gap as slower than 90 days gives the same typical and bad case.</li>}
      {r.survey.id!=='sans-2026-ot'&&<li>The survey covers organizations with 100 to 5,000 employees. A plant outside that range is outside the survey population; IRMA does not adjust for it.</li>}
      {r.readinessNotes.map((n:any)=><li key={n.questionId}>{n.text}</li>)}
     </ul>
    </>}
   </section>

   <section id="method-costs" aria-labelledby="mh-costs">
    <h3 id="mh-costs">How each cost is set ({caseName})</h3>
    {c?<ul className="m4-assumptions">{c.rows.map((x:any)=><li key={x.id}><div><b>{x.label}</b><span> {x.display}</span></div>{x.note&&<p>{x.note}</p>}</li>)}</ul>:<p className="m4-step-note">No cost figures for this choice.</p>}
    {view.headline?.partialNote&&<p className="m4-step-note">{view.headline.partialNote}</p>}
    {view.roundingNote&&<p className="m4-step-note">{view.roundingNote}</p>}
    {view.notPricedLine&&<p className="m4-step-note">{view.notPricedLine}</p>}
   </section>

   <section id="method-numbers" aria-labelledby="mh-numbers">
    <h3 id="mh-numbers">What the numbers mean ({caseName})</h3>
    <dl className="ir-defs">
     {(c?.supporting??[]).map((k:any)=><div key={k.id} data-def={k.id}><dt>{k.label}{k.id==='output'?': '+k.value:''}</dt><dd>{k.detail}</dd></div>)}
     <div><dt>Plant floor</dt><dd>Modeled operating states on a fictional plant. A machine blocked by what it depends on is not shown to be hacked.</dd></div>
     <div><dt>Profit delayed</dt><dd>Profit on late orders. It arrives when they ship, so it is a timing shift and never added to the true cost.</dd></div>
    </dl>
    {!study&&s.summary?.selected?.note&&<p className="m4-step-note">{TIMING_TEXT[s.timing].label}: {s.summary.selected.note}</p>}
   </section>

   <section id="method-response" aria-labelledby="mh-response">
    <h3 id="mh-response">Benchmarks and the 90-day case</h3>
    <ul>
     {!study&&(tail&&r.tail.band?<li>{r.tail.pctSlowerThanBad}% of the survey took longer than {span(r.bad.band)}. At 90 days the true cost is {money100(tail.trueCostUsd)}.</li>
      :<li>{r.tail.pctSlowerThanBad}% of the survey took longer than 90 days, which is beyond what IRMA models.</li>)}
     <li>Published averages: Sophos 2025 manufacturing mean recovery cost {money100(RANSOMWARE_RECOVERY_SURVEY.meanRecoveryCostUsd)} excluding ransom (organizations with 100 to 5,000 employees; includes broader costs); NetDiligence 2025 manufacturing SME average incident cost {money100(NETDILIGENCE_MANUFACTURING_SME_INCIDENT_USD)}. Published averages are larger because they include larger companies, ransom-related costs, hardware, and lost business that IRMA does not price for this plant. Never added.</li>
     <li>Outside response benchmark: {RESPONSE_COST_BENCHMARKS.map(b=>money100(b.forensicsUsd)+' forensics and '+money100(b.legalUsd)+' legal for '+b.label).join('; ')}. Ransomware-claim forensics for manufacturing SMEs averaged {money100(RANSOMWARE_FORENSICS_CONTEXT_USD)}, shown as context only. <a href={RESPONSE_COST_BENCHMARKS[1].source} target="_blank" rel="noopener noreferrer">Source</a></li>
    </ul>
   </section>

   <section id="method-counted" aria-labelledby="mh-counted">
    <h3 id="mh-counted">What is and isn't counted</h3>
    <ul>{EXCLUSIONS.map(t=><li key={t}>{t}</li>)}</ul>
    <h4>Assumptions behind the numbers</h4>
    <ul className="m4-assumptions">{assumptions.map((a:any)=><li key={a.id}><div><b>{a.label}</b>{a.value&&<span> {a.value}</span>}<em>{a.basis}</em></div><p>{a.rationale}{a.source&&<> <a href={a.source} target="_blank" rel="noopener noreferrer">Source</a></>}</p></li>)}</ul>
   </section>

   <section id="method-sources" aria-labelledby="mh-sources">
    <h3 id="mh-sources">Sources and research</h3>
    <details className="m4-more" open>
     <summary>Sources for this incident type</summary>
     <IncidentEvidence incidentId={s.incidentId}/>
     {claims.map((x:any)=><div key={x.claim_id} className="evidence-entry"><b>{x.claim_the_tool_needs||x.model_question}</b><span>{x.verdict}</span><p>{claimFigure(x)}</p><small>{x.population_and_limits}</small>{typeof x.url==='string'&&x.url.startsWith('https://')&&<a href={x.url} rel="noopener noreferrer" target="_blank">Open source <ExternalLink size={12}/></a>}</div>)}
    </details>
    {otherClaims.length>0&&<details className="m4-more"><summary>Other research behind the model ({otherClaims.length})</summary>
     {otherClaims.map((x:any)=><div key={x.claim_id} className="evidence-entry"><b>{x.claim_the_tool_needs||x.model_question}</b><span>{x.verdict}</span><p>{claimFigure(x)}</p>{typeof x.url==='string'&&x.url.startsWith('https://')&&<a href={x.url} rel="noopener noreferrer" target="_blank">Open source <ExternalLink size={12}/></a>}</div>)}
    </details>}
    {repo.calibration&&<details className="m4-more"><summary>Calibration records ({repo.calibration.rows.length})</summary>
     <p className="m4-step-note">Release {repo.calibration.version}. Published observations used to check the model. They are context, not measured accuracy for this plant.</p>
     {repo.calibration.rows.map((row:any)=><div key={row.record_id} className="evidence-entry"><b>{String(row.metric).replaceAll('-',' ')}</b><span>{row.classification}, {row.period}</span><p>{row.scope}</p>{row.lower!==null&&<p>{row.lower===row.upper?row.lower:row.lower+' to '+row.upper+(row.upper_exclusive?' (upper bound excluded)':'')} {row.unit}</p>}<small>{row.basis}</small><a href={row.source_url} rel="noopener noreferrer" target="_blank">Open source <ExternalLink size={12}/></a></div>)}
    </details>}
    {!s.blocked&&s.currentKey&&<details className="m4-more"><summary>Reference model run</summary>
     <p className="m4-step-note">A precomputed reference run from the template, shown for its order examples. The answer and the floor come from your configured scenario.</p>
     {s.details&&<div className="cost-detail-list">{s.details.costs.map((line:any)=><div key={String(line.line_id)}><span>{String(line.label)}{line.in_calculated_subtotal===true?'':' (outside subtotal)'}</span><b>{v5Money(line.amount_usd)}</b></div>)}</div>}
     {s.runDetailsError&&<p className="m4-step-note">{s.runDetailsError}</p>}
     {(s.safeOrderExamples||s.orderExamplesError||s.orderMismatch)&&<OrderExamples data={s.safeOrderExamples} runKey={s.currentKey} mode={repo.mode} error={s.orderMismatch?'Order totals disagree with the selected run.':s.orderExamplesError} onShowSource={()=>s.setDrawer('evidence')}/>}
     <h4>Defense-contract reporting steps</h4>
     <p className="m4-step-note">Apply only when a contract includes the clause and covered defense information is affected. Not a legal determination.</p>
     {s.regulatoryRows===null?<p className="m4-step-note">{s.regulatoryError||'No scenario-matched regulatory records supplied.'}</p>:triggered.length===0?<p className="m4-step-note">No reporting steps triggered in this scenario.</p>:triggered.map((item:any)=><div className="regulatory-entry" key={item.obligation_id}><b>{item.title}</b><span>{item.deadline}, {item.dfars_paragraph}</span><small>{item.condition}</small>{item.cost_usd!=null&&<em>{v5Money(item.cost_usd)}</em>}</div>)}
    </details>}
   </section>
  </div>
 </Drawer>;
}
