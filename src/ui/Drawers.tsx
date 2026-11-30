import {useEffect,useRef,type ReactNode} from 'react';
import {X,ChevronRight,Cpu,Network,Info} from 'lucide-react';
import {profileForAsset,dependencyLabel} from '../v5/assetProfile.js';
import {dependencyCascade} from '../v5/routeCapacity.js';
import {POSTURE_IDS} from '../v5/posture.js';
import {PlantScenarioInputs} from '../components/PlantScenario';
import {OrderSourceDetails} from '../components/OrderSourceDetails';
import {HistoricalCasePanel} from '../components/HistoricalCasePanel';
import {plantProfiles} from '../v5/plantProfiles.js';
import {TIMING_ORDER,TIMING_TEXT,metricsFor,formatWorkingDays,whole} from './scenarioPresentation.js';
import {money100,dayCount} from './trueCostPresentation.js';
import {trueCost} from '../v5/trueCost.js';
import type {Scenario} from './useScenario';

/**
 * Accessible panel: focus trap, Escape to close, backdrop click to close. Panels can stack
 * (an equipment profile over the floor); only the topmost one reacts to Escape and Tab.
 * variant: side (default), wide, sheet (choices on phones), screen (the plant floor).
 */
export function Drawer({label,onClose,children,wide=false,variant}:{label:string;onClose:()=>void;children:ReactNode;wide?:boolean;variant?:'side'|'wide'|'sheet'|'screen'}){
 const kind=variant??(wide?'wide':'side');
 const ref=useRef<HTMLElement|null>(null);
 const layer=useRef<HTMLDivElement|null>(null);
 const closeRef=useRef<HTMLButtonElement|null>(null);
 useEffect(()=>{
  const prior=document.activeElement as HTMLElement|null;
  const overflow=document.body.style.overflow;document.body.style.overflow='hidden';
  closeRef.current?.focus();
  const onKey=(e:KeyboardEvent)=>{
   const layers=document.querySelectorAll('.irma-detail-backdrop');
   if(layers[layers.length-1]!==layer.current)return;
   if(e.key==='Escape'){e.preventDefault();onClose();return;}
   if(e.key!=='Tab')return;
   const nodes=Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),summary,[tabindex]:not([tabindex="-1"])')??[]).filter(n=>n.getClientRects().length>0);
   if(!nodes.length)return;
   const first=nodes[0],last=nodes[nodes.length-1];
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  };
  document.addEventListener('keydown',onKey);
  return ()=>{document.removeEventListener('keydown',onKey);document.body.style.overflow=overflow;prior?.focus?.();};
 },[onClose]);
 return <div ref={layer} className={'irma-detail-backdrop is-'+kind} onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <aside className={'irma-detail-drawer m4-drawer is-'+kind+(kind==='wide'?' decision-wide-drawer':'')} ref={ref} role="dialog" aria-modal="true" aria-label={label}>
   <header className="irma-detail-head"><h2>{label}</h2><button ref={closeRef} className="irma-detail-close" aria-label="Close details" title="Close (Escape)" onClick={onClose}><X size={19}/></button></header>
   <div className="irma-detail-content">{children}</div>
  </aside>
 </div>;
}

const ZONE_NAMES:Record<string,string>={OFFICE:'Corporate IT',SERVERS:'Plant systems',MILL3:'3-axis machining',MILL5:'5-axis and robotics',TURN:'Turning',INSPECT:'Inspection',WASH:'Finishing',DOCK:'Shipping'};
const GROUPS=[['company','Plants sharing business IT'],['recovery','Recovery'],['orders','Orders and inventory'],['cost','Other expenses'],['route','Production route'],['resilience','Fallbacks']] as const;

function PlantDrawer({s}:{s:Scenario}){
 return <>
  <PlantScenarioInputs values={s.plantInputs} onChange={s.updatePlant}/>
  {GROUPS.filter(([g])=>!(s.study&&g==='route')).map(([group,label])=><details key={group} className="m4-more"><summary>{label}</summary><PlantScenarioInputs group={group} values={s.plantInputs} onChange={s.updatePlant}/></details>)}
  <p className="m4-step-note">Changes apply immediately. Choosing Small, Medium or Large replaces all of these values.</p>
 </>;
}

function CompareDrawer({s}:{s:Scenario}){
 if(!s.summaries)return null;
 const bad=(t:string)=>s.badSummary?.available?s.badSummary.comparison.find((c:any)=>c.timing===t)??null:null;
 const rows=TIMING_ORDER.map(t=>({t,sum:s.summaries![t as keyof typeof s.summaries],bad:bad(t)})).filter(r=>r.sum?.available);
 return <section className="m4-compare" aria-label="Detection timing comparison">
  <p className="m4-step-note">Same plant, incident and prices. Only the detection timing changes, which changes how far the incident spreads and how long restoration takes. Typical and bad case use the survey-derived recovery times. Modeled under the listed assumptions, not measured detection results.</p>
  <div className="m4-compare-scroll"><table>
   <thead><tr><th scope="col">Detected</th><th scope="col">True cost, typical</th><th scope="col">True cost, bad case</th><th scope="col">Production down</th><th scope="col">Orders late at peak</th><th scope="col">Back to normal</th></tr></thead>
   <tbody>{rows.map(({t,sum,bad})=>{const m=metricsFor(sum,s.plantInputs);const mb=bad?metricsFor(bad,s.plantInputs):null;return <tr key={t} className={s.timing===t?'is-current':''} data-timing={t}>
    <th scope="row"><button type="button" className="m4-link-button" aria-pressed={s.timing===t} onClick={()=>s.setTiming(t as any)}>{TIMING_TEXT[t].label}</button></th>
    <td data-col="typical">{money100(trueCost(sum,s.plantInputs).trueCostUsd)}</td><td data-col="bad">{bad?money100(trueCost(bad,s.plantInputs).trueCostUsd):'Not available'}</td>
    <td>{formatWorkingDays(m.downtimeDays)}{mb?' (bad: '+dayCount(mb.downtimeDays)+')':''}</td><td>{whole(m.ordersLate)}{mb?' (bad: '+whole(mb.ordersLate)+')':''}</td>
    <td>{m.backToNormalDay===0?'No backlog':m.backToNormalDay===null?(sum.queueCannotClear?'Does not recover':'Beyond 1 year'):'Day '+whole(m.backToNormalDay)}</td></tr>})}</tbody>
  </table></div>
  {rows.filter(r=>r.sum.selected?.note).map(r=><p key={r.t} className="m4-step-note">{TIMING_TEXT[r.t].label}: {r.sum.selected.note}</p>)}
 </section>;
}

function AssetDrawer({s}:{s:Scenario}){
 const repo=s.repository;
 const selected=repo.assets.find((a:any)=>a.id===s.selectedAsset);
 const native=s.floorStates?.find((a:any)=>a.asset_id===s.selectedAsset);
 const name=(id:string)=>repo.assets.find((a:any)=>a.id===id)?.short??id.replaceAll('_',' ').toLowerCase();
 if(!selected)return <><p className="inspector-lead">Choose equipment to see its role and what it depends on.</p><div className="asset-directory">{repo.assets.map((a:any)=><button key={a.id} onClick={()=>s.setSelectedAsset(a.id)}><span><b>{a.short||a.id}</b><small>{a.label}</small></span><ChevronRight size={16}/></button>)}</div></>;
 const profile=profileForAsset(selected,native,repo.dependencies??[],{declaredDown:Boolean(s.board&&!s.blocked&&(s.board.directAssetIds??[]).includes(selected.id)),pathBlocked:s.blocked});
 const cascade=dependencyCascade(repo.dependencies??[],selected.id);
 return <>
  <div className="asset-summary"><span className="inspector-section-tag">{profile.assetClass}, {ZONE_NAMES[profile.zone]??profile.zone}</span><h2>{profile.label}</h2></div>
  <div className={`asset-status-banner tone-${profile.tone}`}><div className="asset-status-dot"/><div><strong>{profile.status}</strong><span>{profile.explanation}</span></div></div>
  {profile.specs.some((x:any)=>x.value!=null&&x.value!=='')&&<section className="asset-section"><div className="asset-section-title"><Cpu size={15}/><h3>Equipment details</h3></div><div className="asset-spec-grid">{profile.specs.filter((x:any)=>x.value!=null&&x.value!=='').map((x:any)=><div className="asset-spec" key={x.label}><span>{x.label}</span><b>{x.value}</b></div>)}</div></section>}
  <section className="asset-section"><div className="asset-section-title"><Network size={15}/><h3>What it depends on and supports</h3></div>
   {profile.dependencies.requires.length>0&&<><p className="asset-subhead">Needs</p>{profile.dependencies.requires.map((d:any)=><div className="asset-link-row" key={'r'+d.id+d.relation}><b>{name(d.id)}</b><span>{dependencyLabel(d.relation)}</span></div>)}</>}
   {profile.dependencies.serves.length>0&&<><p className="asset-subhead">Supports</p>{profile.dependencies.serves.map((d:any)=><div className="asset-link-row" key={'s'+d.id+d.relation}><b>{name(d.id)}</b><span>{dependencyLabel(d.relation)}</span></div>)}</>}
   {!profile.dependencies.requires.length&&!profile.dependencies.serves.length&&<p className="asset-empty">This machine needs the production gates it passes through (job release, programs, inspection), modeled at plant level rather than as links to single assets.</p>}
   {cascade&&cascade.downstream.length>0&&<p className="asset-empty">If it is down, it can hold up: {cascade.downstream.map(name).join(', ')}.</p>}
  </section>
  <section className="asset-section"><div className="asset-section-title"><Info size={15}/><h3>In this scenario</h3></div><p className="asset-reason">{profile.reason}</p>
   {profile.backHour!=null&&<div className="asset-time-pair"><div><span>Available again</span><b>Day {Math.ceil(profile.backHour/24)} (hour {Math.round(profile.backHour)})</b></div>{profile.downHour!=null&&<div><span>{selected.kind==='machine'?'Scheduled hours lost':'Hours down'}</span><b>{Math.round(profile.downHour)} h</b></div>}</div>}
   <p className="asset-fineprint">Times count from the start of the incident. A machine blocked by a missing service is not shown to be hacked.</p>
  </section>
  <button className="detail-switch" onClick={()=>s.setSelectedAsset(null)}>Browse all equipment <ChevronRight size={15}/></button>
 </>;
}

function CaseDrawer({s}:{s:Scenario}){
 if(!s.study)return <p className="m4-step-note">No documented case is being replayed.</p>;
 const cs=s.caseSummary;
 const plantLabel=s.plantProfile==='custom'?'Custom plant':(plantProfiles as any)[s.plantProfile]?.label??'Current plant';
 return <HistoricalCasePanel key={s.study.id} study={s.study} sizeRows={cs?.detail?.sizeRows??[]} referenceComparison={cs?.detail?.referenceComparison??null}
  selectedPlant={{label:plantLabel,idleHours:cs?.available?cs.downtimeHours:null,capacityLostHours:cs?.available?cs.downtimeHours:null,orders:s.plantInputs.orders,capacity:s.plantInputs.capacity,calendar:s.plantInputs.calendar,ordersBehind:cs?.available?Math.round(cs.ordersBehindPeak):null,queueDays:cs?.available?cs.queueClearedWorkingDays:null,partialOperatingCost:cs?.available?cs.incrementalCashUsd:null}}
  onCustomize={()=>s.setDrawer('plant')} sourceMode={s.repository.mode}/>;
}

export function ScenarioDrawer({s}:{s:Scenario}){
 if(!s.drawer)return null;
 const close=()=>s.setDrawer(null);
 const label=s.drawer==='plant'?'Configure plant':s.drawer==='compare'?'Compare detection timings':s.drawer==='asset'?(s.selectedAsset?'Equipment profile':'Browse equipment'):s.drawer==='case'?'Case evidence':'Evidence';
 return <Drawer label={label} onClose={close} wide={s.drawer==='compare'||s.drawer==='case'}>
  {s.drawer==='case'&&<CaseDrawer s={s}/>}
  {s.drawer==='plant'&&<PlantDrawer s={s}/>}
  {s.drawer==='compare'&&<CompareDrawer s={s}/>}
  {s.drawer==='asset'&&<AssetDrawer s={s}/>}
  {s.drawer==='evidence'&&<OrderSourceDetails data={s.safeOrderExamples}/>}
 </Drawer>;
}

const QUESTION_GROUPS=[
 {label:'Network and access',ids:['Q_SEG','Q_ID','Q_RA']},
 {label:'Incident preparation',ids:['Q_PLAN','Q_BAK']},
 {label:'Can production continue?',ids:['Q_PAPER','Q_RESIDENT','Q_FGBUF','Q_OT']}
];

export function ReadinessDrawer({s}:{s:Scenario}){
 if(!s.readinessOpen)return null;
 const questions=Object.fromEntries((s.repository.questions??[]).map((q:any)=>[q.question_id,q]));
 const answeredCount=POSTURE_IDS.filter(id=>s.answered[id]===true).length;
 return <Drawer label="Plant readiness" onClose={()=>s.setReadinessOpen(false)}>
  <p className="inspector-lead">What your plant has in place. Answers change which incident paths reach production and which fallbacks shorten downtime. They do not change the recovery time, which comes from survey data.</p>
  <div className="m4-segmented m4-segmented-small" role="group" aria-label="Readiness examples"><button type="button" onClick={()=>s.applyReadinessPreset(false)}>Unprepared example</button><button type="button" onClick={()=>s.applyReadinessPreset(true)}>Prepared example</button></div>
  {QUESTION_GROUPS.map(group=><div className="drawer-question-group" key={group.label}><h3>{group.label}</h3>{group.ids.map(id=>{const text=String(questions[id]?.text??'');if(!text)return null;return <div className="drawer-question" key={id}><span>{text}</span>
   <div className="binary-toggle" role="group" aria-label={text}>
    <button className={s.answered[id]&&!s.answers[id]?'active no':''} aria-pressed={Boolean(s.answered[id]&&!s.answers[id])} onClick={()=>s.setReadiness(id,false)}>No</button>
    <button className={s.answered[id]&&s.answers[id]?'active yes':''} aria-pressed={Boolean(s.answered[id]&&s.answers[id])} onClick={()=>s.setReadiness(id,true)}>Yes</button>
    <button className={!s.answered[id]?'active':''} aria-pressed={!s.answered[id]} onClick={()=>s.setReadiness(id,null)}>Not sure</button>
   </div></div>})}</div>)}
  <details className="m4-more"><summary>Individual production fallbacks</summary><PlantScenarioInputs group="resilience" values={s.plantInputs} onChange={s.updatePlant}/></details>
  <p className="m4-step-note">{answeredCount} of 9 answered. Unanswered questions are treated as not in place. A Yes is an assumption, not a verified control.</p>
 </Drawer>;
}
