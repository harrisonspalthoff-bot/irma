import {useEffect,useMemo,useState} from 'react';
import {BookOpen,ChevronDown,ExternalLink,Info,Pause,Play,ShieldCheck} from 'lucide-react';
import {incidentById,evidenceForIncident,makeIncidentStages} from '../v5/incidentLibrary.js';
import './IncidentExperience.css';

export function IncidentTimeline({incidentId,board,assetStates,run,phase,onPhaseChange,onShowEvidence}:{
 incidentId:string|null;board:any;assetStates:any[]|null;run:any;phase:number;onPhaseChange:(n:number)=>void;onShowEvidence:()=>void;
}){
 const [playing,setPlaying]=useState(false);
 const [expanded,setExpanded]=useState(false);
 const incident:any=incidentById(incidentId);
 const stages=useMemo(()=>makeIncidentStages(incident,board,assetStates??[],run),[incident,board,assetStates,run]);
 useEffect(()=>{
  if(!playing||!expanded)return;
  const handle=window.setInterval(()=>onPhaseChange(Math.min(phase+1,4)),1600);
  if(phase>=4)setPlaying(false);
  return ()=>window.clearInterval(handle);
 },[phase,playing,expanded,onPhaseChange]);
 useEffect(()=>{setPlaying(false);},[incidentId]);
 if(!incident||!board||stages.length!==5)return <section className="experience-timeline experience-timeline-minimal">
  <p>Physical damage is an explicit reference hypothesis. Individual equipment effects require scenario-matched records.</p>
  <button type="button" onClick={onShowEvidence}><BookOpen size={14}/> Review evidence limitations</button>
 </section>;
 const current=stages[Math.max(0,Math.min(4,phase))];
 const observedSource=incident.observedExample?evidenceForIncident(incidentId).find((source:any)=>source.id===incident.observedExample.sourceId):null;
 return <section className={'experience-timeline'+(expanded?' is-expanded':'')} aria-label="Incident explanation walkthrough">
  <div className="experience-timeline-top">
   <div className="experience-timeline-summary"><span>How it reaches the business</span><p>{incident.mechanism}</p></div>
   <div className="experience-timeline-actions">
    <button type="button" className="experience-sequence-toggle" aria-expanded={expanded} onClick={()=>{setExpanded(value=>!value);setPlaying(false);}}>
     {expanded?'Hide sequence':'Explore sequence'} <ChevronDown size={14}/></button>
    <button type="button" onClick={onShowEvidence}><BookOpen size={14}/> Evidence</button>
   </div>
  </div>
  {expanded&&<>
   {incident.observedExample&&observedSource&&<p className="experience-case-study"><strong>{incident.observedExample.role.toUpperCase()} · {observedSource.publisher}</strong> {incident.observedExample.summary} <a href={observedSource.url} target="_blank" rel="noopener noreferrer">Read report <ExternalLink size={12}/></a></p>}
   <div className="experience-sequence-controls">
    <span>Explanatory stages · not a timed attack replay</span>
    <button type="button" onClick={()=>{if(playing){setPlaying(false);}else{onPhaseChange(0);setPlaying(true);}}}>{playing?<Pause size={14}/>:<Play size={14}/>} {playing?'Pause':'Play stages'}</button>
   </div>
   <div className="experience-stages" role="group" aria-label="Select incident stage">
    {stages.map((stage:any,i:number)=><button type="button" key={stage.id} aria-pressed={phase===i} onClick={()=>{setPlaying(false);onPhaseChange(i);}} className={'experience-stage'+(phase===i?' is-active':'')+(phase>i?' is-past':'')}>{stage.label.replace(/^\d+ · /,'')}</button>)}
   </div>
   <div className="experience-stage-detail"><span className="experience-stage-evidence">{current.basis}</span><p>{current.detail}</p>{phase<=1&&<p className="experience-signal"><ShieldCheck size={14}/> Detection candidate: {incident.detectionOpportunity}</p>}<small>Asset highlights reflect scenario states, not proof of adversary control.</small></div>
  </>}
 </section>;
}

export function IncidentEvidence({incidentId}:{incidentId:string|null}){
 const incident:any=incidentById(incidentId);
 if(!incident)return <p>This pathway is an intentionally stipulated hypothetical, not a documented incident mechanism.</p>;
 return <section className="experience-evidence"><div className="experience-overline">CITATIONS · DIRECT LINKS</div><h3>What the research supports</h3><p>{incident.mechanism}</p><p><strong>Potential detection evidence:</strong> {incident.detectionOpportunity}</p><p><strong>Plant-specific question:</strong> {incident.plantQuestion}</p><p className="experience-limit"><Info size={14}/> {incident.conditional}</p>
 {evidenceForIncident(incidentId).map((source:any)=><a href={source.url} key={source.id} target="_blank" rel="noopener noreferrer"><span><b>{source.publisher}</b><small>{source.title} · {source.kind.replaceAll('-',' ')}</small></span><ExternalLink size={15}/></a>)}
 <p className="experience-evidence-note">Sources establish techniques, relevant precedents or guidance, not event frequency, site reachability, device compromise, recovery duration or avoided loss at this manufacturer.</p></section>;
}
