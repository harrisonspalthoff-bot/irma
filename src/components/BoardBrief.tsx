import {useEffect} from 'react';
import {ExternalLink,Printer,X} from 'lucide-react';
import {incidentById,evidenceForIncident} from '../v5/incidentLibrary.js';
import {briefTrueCost} from '../v5/boardBrief.js';
import {idleSentence} from '../ui/trueCostPresentation.js';
import {BUILD_LABEL} from '../ui/buildInfo';
import './BoardBrief.css';

/**
 * Printable board brief. It receives the same trueCostView the dashboard renders, so the two
 * can never disagree (briefTrueCost copies values only).
 */
export function BoardBrief({open,onClose,incidentId,scenarioLines,view,exclusions,assumptionCount,caseName}:{
 open:boolean;onClose:()=>void;incidentId:string|null;scenarioLines:Array<[string,string]>;view:any;exclusions:string[];assumptionCount:number;caseName:string|null;
}){
 useEffect(()=>{if(!open)return;const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};document.addEventListener('keydown',onKey);return()=>document.removeEventListener('keydown',onKey);},[open,onClose]);
 if(!open)return null;
 const incident:any=incidentById(incidentId);
 const sources=evidenceForIncident(incidentId);
 const b:any=briefTrueCost(view);
 const idle=view?.available?idleSentence(view.breakdown.typical.notAdded):null;
 return <div className="brief-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <section className="brief-sheet" role="dialog" aria-modal="true" aria-label="Board brief">
   <div className="brief-controls"><span>Fictional example plant, not a customer assessment</span><div><button type="button" onClick={()=>window.print()}><Printer size={15}/> Print or save as PDF</button><button type="button" onClick={onClose} aria-label="Close board brief"><X size={17}/></button></div></div>
   <div className="brief-content">
    <p className="brief-eyebrow">IRMA, Industrial Resilience and Mission Assurance</p>
    <h1>What a cyber incident does to the plant</h1>
    <dl className="brief-facts">{scenarioLines.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <p className="brief-answer" data-testid="brief-answer">{b.sentence}</p>
    {b.available&&<>
     <div className="brief-truecost">
      <div data-testid="brief-true-cost"><small>{b.trueCost.label}</small><strong>{b.trueCost.value}</strong><span>{b.trueCost.sub}</span>{b.trueCost.bad&&<span data-testid="brief-true-cost-bad">{b.trueCost.bad}</span>}</div>
      <div data-testid="brief-delayed"><small>{b.delayed.label}</small><strong>{b.delayed.value}</strong><span>{b.delayed.note}</span></div>
     </div>
     {b.trueCost.source&&<p className="brief-qualifier">{b.trueCost.source}{b.trueCost.unverified?'. '+b.trueCost.unverified:''}</p>}
     <div className="brief-metrics">{b.supporting.map((k:any)=><div key={k.id} data-kpi={k.id}><small>{k.label}</small><strong>{k.value}</strong>{k.bad&&<span>{k.bad}</span>}</div>)}</div>
     <h3>What the typical true cost is made of</h3>
     <dl className="brief-facts">{b.breakdown.map((r:any)=><div key={r.id} data-item={r.id}><dt>{r.label}</dt><dd>{r.display} <small>{r.note}</small></dd></div>)}</dl>
     {idle&&<p className="brief-qualifier">{idle}</p>}
     {b.shipLate&&<p className="brief-qualifier" data-testid="brief-ship-late">{b.shipLate}</p>}
     {b.likelihood&&<p className="brief-qualifier" data-testid="brief-likelihood">{b.likelihood}</p>}
     <p className="brief-qualifier">{b.notPriced} {b.rounding}</p>
    </>}
    {caseName?<p className="brief-warning">Modeled estimate for the example plant, using the recovery pace documented for {caseName}. It is not {caseName}'s reported outcome.</p>
     :<p className="brief-warning">Modeled under {assumptionCount} stated assumptions on a fictional plant. No real manufacturer's losses, breach likelihood or product savings are established.</p>}
    {incident&&<><h3>How this incident reaches the business</h3><p>{incident.mechanism}</p><p><strong>Condition:</strong> {incident.conditional}</p></>}
    <h3>What is and isn't counted</h3><ul>{exclusions.map(t=><li key={t}>{t}</li>)}</ul>
    {sources.length>0&&<><h3>Evidence for the incident mechanism</h3><ol className="brief-sources">{sources.map((source:any)=><li key={source.id}><b>{source.publisher}: {source.title}</b> <a href={source.url} target="_blank" rel="noopener noreferrer">{source.url} <ExternalLink size={11}/></a></li>)}</ol><p className="brief-qualifier">These sources describe the technique. They do not measure this plant's losses or timing.</p></>}
    <footer>Generated from the IRMA scenario on screen. Check the assumptions before presenting this as a site-specific assessment. <span data-testid="brief-build">{BUILD_LABEL}</span></footer>
   </div>
  </section>
 </div>;
}
