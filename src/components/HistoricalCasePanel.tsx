import {useState} from 'react';
import {ExternalLink,BookOpen,Factory,Info,SlidersHorizontal} from 'lucide-react';
import {scoreComparableBenchmark} from '../v5/historicalCases.js';
import {recoveryProfile,HYDRO_OUTPUT_OBSERVATIONS,evaluateTemporalBaseline} from '../v5/recoveryCalibration.js';

function duration(days:number|null){return days===null?'Not cleared within horizon':days===0?'No additional queue':days+' working days';}
function dollars(value:number|null){return typeof value==='number'&&Number.isFinite(value)?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value):null;}

type SizeProjection={key:string;label:string;orders:number;capacity:number;calendar:string;available:boolean;idleHours:number;capacityLostHours?:number;ordersBehind:number;queueDays:number|null;partialOperatingCost:number|null};
type SelectedPlant={label:string;idleHours:number|null;capacityLostHours?:number|null;orders:number;capacity:number;calendar:string;ordersBehind:number|null;queueDays:number|null;partialOperatingCost:number|null};

export function HistoricalCasePanel({study,sizeRows=[],selectedPlant,onCustomize,sourceMode,referenceComparison}:{
 study:any;sizeRows:SizeProjection[];selectedPlant:SelectedPlant;onCustomize:()=>void;sourceMode:string;referenceComparison:{hours:number;idleHours:number;ordersBehind:number;cost:number|null}|null;
}){
 const profile=recoveryProfile(study.id);
 const temporal=study.id==='norsk-hydro-2019'?evaluateTemporalBaseline(HYDRO_OUTPUT_OBSERVATIONS):null;
 const [observedHours,setObservedHours]=useState('');
 const [sameSite,setSameSite]=useState(false);
 const validObserved=observedHours.trim()!==''&&Number.isFinite(Number(observedHours))&&Number(observedHours)>0;
 const benchmark=validObserved&&sameSite&&selectedPlant?.idleHours!==null&&selectedPlant?.idleHours!==undefined
  ?scoreComparableBenchmark({
     modeled:selectedPlant.idleHours,observed:Number(observedHours),
     modelScope:'same-user-described-plant',observationScope:'same-user-described-plant',
     modelMetric:'scheduled-production-idle-hours',observationMetric:'scheduled-production-idle-hours',tolerance:0.15
    })
  :null;
 const errorPct=typeof benchmark?.absolutePercentageError==='number'?Math.round(benchmark.absolutePercentageError*1000)/10:null;
 return <section className="historical-case-panel" aria-label="Historical incident comparison">
  <div className="historical-case-heading">
   <div><span className="inspector-section-tag">Documented incident, {study.year}</span>
    <h2>{study.name}</h2><p>{study.short}</p></div>
   <a className="historical-source-link" href={study.source} target="_blank" rel="noopener noreferrer">Company filing / account <ExternalLink size={14}/></a>
  </div>
  <p className="historical-impact">{study.impact}</p>
  <div className="historical-chain-title">Reported operational pathway</div>
  <div className="historical-chain" aria-label="Evidence-bounded incident reconstruction">
   {study.flow.map((step:any)=><div className="historical-chain-step" key={step.title}>
    <strong>{step.title}</strong><small>{step.detail}</small>
   </div>)}
  </div>
  <p className="historical-reconstruction-note">The floor above uses the IRMA example plant and a case-specific replay assumption, not a depiction of the company's actual facility.</p>
  <div className="historical-facts" aria-label="Reported incident facts">
   {study.observed.map((fact:any)=><div className="historical-fact" key={fact.label}>
    <span>{fact.label}</span><strong>{fact.value}</strong>
    <small>{fact.basis} · <a href={fact.url} target="_blank" rel="noopener noreferrer">Evidence <ExternalLink size={12}/></a></small>
   </div>)}
  </div>
  <div className="historical-caution"><Info size={16}/><span>{study.boundary}</span></div>
  <details className="historical-benchmark"><summary>All reported financial and operational measures</summary><div className="historical-facts">{study.reportedCards.map((fact:any)=><div className="historical-fact" key={fact.metric}><span>{fact.label}</span><strong>{fact.display}</strong><small>{fact.basis} · <a href={fact.url} target="_blank" rel="noopener noreferrer">Source</a></small></div>)}</div></details>
  <details className="historical-benchmark"><summary>Compare small, medium and large plants</summary>
  <div className="historical-size-heading"><div>
   <span className="inspector-section-tag">Modeled estimate</span>
   <h3>How the same incident pattern affects different plants</h3></div><Factory size={20}/></div>
  {sizeRows.length>0?<div className="historical-size-grid" aria-label="Small medium large scenario comparison">
   {sizeRows.map((row:any)=><section key={row.key} className="historical-size-card">
    <h4>{row.label}</h4>
    <small>{row.orders} orders a day, {row.capacity} units a day, {row.calendar.split(':')[1]} shift(s)</small>
    {row.available?<dl>
     <div><dt>Equivalent capacity lost</dt><dd>{Math.round(row.capacityLostHours??row.idleHours).toLocaleString()} h</dd></div>
     <div><dt>Orders late at peak</dt><dd>{row.ordersBehind.toLocaleString()}</dd></div>
     <div><dt>Catch-up after restart</dt><dd>{duration(row.queueDays)}</dd></div>
    </dl>:<p>Source-aligned recovery records are required for this projection.</p>}
   </section>)}
  </div>:<p>Plant-size projections require matching source asset recovery records.</p>}
  {selectedPlant?.ordersBehind!==null&&selectedPlant?.ordersBehind!==undefined&&<section className="historical-active-plant" aria-label="Selected custom modeled plant">
    <div className="historical-active-head"><strong>Your active model: {selectedPlant.label}</strong>
     <small>{selectedPlant.orders} orders a day, {selectedPlant.capacity} units a day, {selectedPlant.calendar.split(':')[1]} shift(s)</small></div>
    <div className="historical-active-numbers">
     {selectedPlant.capacityLostHours!==null&&selectedPlant.capacityLostHours!==undefined&&<div><span>Equivalent capacity lost</span><b>{Math.round(selectedPlant.capacityLostHours).toLocaleString()} h</b></div>}
     <div><span>Orders late at peak</span><b>{selectedPlant.ordersBehind.toLocaleString()}</b></div>
     <div><span>Catch-up after restart</span><b>{duration(selectedPlant.queueDays)}</b></div>
     {dollars(selectedPlant.partialOperatingCost)!==null&&<div><span>New cash cost</span><b>{dollars(selectedPlant.partialOperatingCost)}</b></div>}
    </div>
    <p>Same IRMA operating engine, conditioned on a documented checkpoint. Neither the costs nor the downtime represent measured outcomes for {study.name}.</p>
   </section>}
  </details>
  <div className="historical-customize">
   <div><strong>Run your own version</strong><p>Change orders, shifts, capacity or margin. The same operating engine recalculates the selected plant; the company's published record stays unchanged.</p></div>
   <button type="button" className="historical-customize-button" onClick={onCustomize}><SlidersHorizontal size={15}/> Customize modeled plant</button>
  </div>
  <div className="historical-validation">
   <Info size={16}/><div><strong>Replay assumptions</strong><p>{profile?.basis??study.replay.assumption}</p>{profile&&<><p>{profile.shippingBasis}</p><p>Paid idle labor still estimates the affected reference bottleneck crew until assumed return, not company-wide lost production.</p></>}<small>Reference plant's operating calendar is used; the elapsed public date interval is not scheduled downtime.</small></div>
  </div>
  <details className="historical-benchmark"><summary>Technical validation</summary>
  {referenceComparison&&<section className="historical-active-plant" aria-label="Unconditioned reference model comparison">
   <div className="historical-active-head"><strong>Development check · without the historical checkpoint</strong></div>
   <div className="historical-active-numbers">
    <div><span>Reference return assumption (elapsed)</span><b>{Math.round(referenceComparison.hours).toLocaleString()} h</b></div>
    <div><span>Modeled reference bottleneck idle</span><b>{Math.round(referenceComparison.idleHours).toLocaleString()} h</b></div>
    <div><span>Orders late at peak</span><b>{referenceComparison.ordersBehind.toLocaleString()}</b></div>
       </div>
   <p>Same current plant configuration, original reference recovery time, no assumed alternate output or successful earlier intervention. Compare with the case-conditioned result above to see sensitivity; this is not a prediction of the company's restoration date or a scored accuracy test.</p>
  </section>}
  {temporal&&<section className="historical-validation"><Info size={16}/><div><strong>Exploratory temporal benchmark · same three Hydro business units</strong><p>Prior reported output held constant to predict each next observation: {temporal.count} chronological comparisons, median absolute percentage error {temporal.medianApe===null?'not scored':(temporal.medianApe*100).toFixed(1)+'%'}. One incident, not independent plant or financial validation.</p></div></section>}
  <div className="historical-validation">
   <BookOpen size={16}/><div><strong>Historical accuracy: not independently established</strong>
    <p>{study.validationNote} The case-conditioned run uses an observed checkpoint as an input, so matching that checkpoint cannot independently validate recovery prediction. The unconditioned reference case is not a matched company forecast.</p>
    <small>{sourceMode==='foundry'?'Foundry':'Synthetic'} reference data. Company disclosures are kept separate from modeled plant data.</small>
   </div>
  </div>
  <details className="historical-benchmark">
   <summary>Check against a measured plant outcome (optional)</summary>
   <p>This checks your own plant scenario against an independently recorded measurement, not the selected company's unreported factory results. Do not use the historical checkpoint as the observation. Enter an independently recorded value for the <strong>same plant and scheduled production idle-hour metric</strong>. Entering a result does not independently verify its source.</p>
   <label htmlFor="case-observed-hours">Observed scheduled production idle hours
    <input id="case-observed-hours" type="number" min="0.01" step="any" value={observedHours} onChange={e=>setObservedHours(e.target.value)} placeholder="Site record, in hours"/>
   </label>
   <label className="historical-scope-check"><input type="checkbox" checked={sameSite} onChange={e=>setSameSite(e.target.checked)}/> My configured plant and the observed value refer to the same facility and measurement endpoint.</label>
   {benchmark&&errorPct!==null?<p className="historical-benchmark-result">{benchmark.status==='within-screening-tolerance'?'Within 15% development screening target':'Outside 15% development screening target'} · absolute percentage error {errorPct}% · IRMA {Math.round(selectedPlant.idleHours??0).toLocaleString()} scheduled h versus your reported {Number(observedHours).toLocaleString()} h.</p>:<p className="historical-benchmark-hint">No numerical accuracy judgment until matching plant measurements are supplied. The 15% screening target is not a measured margin of error.</p>}
  </details>
  </details>
 </section>;
}
