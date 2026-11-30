import {INCIDENTS} from '../v5/incidentLibrary.js';
import {POSTURE_IDS} from '../v5/posture.js';
import {plantProfiles} from '../v5/plantProfiles.js';
import {TIMING_ORDER,TIMING_TEXT} from './scenarioPresentation.js';
import {PRIMARY_INCIDENTS,type Scenario,type Timing} from './useScenario';

/**
 * The three choices (plant, incident, when detected) as compact controls. On wide screens they
 * sit in the left rail; on phones the same controls open in a sheet from one summary line.
 * Explanations live in the Method and sources panel, not here.
 */
const PLANT_PRESETS:Array<{key:string;short:string;people:string|null;label:string}>=[...(['small','medium','large'] as const).map(k=>({key:k,short:plantProfiles[k].short,people:plantProfiles[k].people,label:plantProfiles[k].label})),{key:'custom',short:'Custom',people:null,label:'Custom plant'}];

export function choiceSummary(s:Scenario){
 const plant=s.plantProfile==='custom'?'Custom plant':((plantProfiles as any)[s.plantProfile]?.short??'')+' plant';
 const incident=s.study?s.study.name:PRIMARY_INCIDENTS.find(x=>x.pathId===s.path)?.label??(s.path==='WORST_CASE'?'Physical damage':'Plant disconnect');
 const timing=s.study?'documented pace':TIMING_TEXT[s.timing].label.toLowerCase();
 return plant+', '+incident+', '+timing;
}

export function Choices({s,idPrefix='rail'}:{s:Scenario;idPrefix?:string}){
 const id=(x:string)=>idPrefix+'-'+x;
 const caseMode=Boolean(s.study);
 const answeredCount=POSTURE_IDS.filter(id=>s.answered[id]===true).length;
 return <div className="ir-choices">
  <section className="ir-choice" aria-labelledby={id('choice-plant')}>
   <h2 id={id('choice-plant')}>Plant</h2>
   <div className="ir-seg ir-seg-plant" role="group" aria-label="Plant size">
    {PLANT_PRESETS.map(x=><button type="button" key={x.key} aria-label={x.label} aria-pressed={s.plantProfile===x.key} onClick={()=>s.choosePlantProfile(x.key)}><b>{x.short}</b>{x.people&&<small>{x.people}</small>}</button>)}
   </div>
   <div className="ir-choice-links">
    <button type="button" className="ir-link" onClick={()=>s.setDrawer('plant')}>Plant details</button>
    <button type="button" className="ir-link" onClick={()=>s.setReadinessOpen(true)} aria-label={'Plant readiness, '+answeredCount+' of 9 answered'}>Readiness{answeredCount?' ('+answeredCount+' of 9)':''}</button>
   </div>
  </section>

  <section className="ir-choice" aria-labelledby={id('choice-incident')}>
   <h2 id={id('choice-incident')}>Incident</h2>
   <div className="ir-seg" role="group" aria-label="Incident type">
    {PRIMARY_INCIDENTS.map(x=><button type="button" key={x.pathId} aria-pressed={!caseMode&&s.path===x.pathId} onClick={()=>{if(caseMode)s.closeCase();s.choosePrimaryIncident(x.pathId);}}>{x.label}</button>)}
   </div>
   <p className="ir-choice-sub" id={id('choice-case')}>Real incident</p>
   <div className="ir-seg ir-seg-cases" role="group" aria-labelledby={id('choice-case')}>
    {s.cases.map((c:any)=><button type="button" key={c.id} title={c.name+' '+c.year+': '+c.short} aria-pressed={s.study?.id===c.id} onClick={()=>s.study?.id===c.id?s.closeCase():s.openCase(c.id)}>{c.name}</button>)}
   </div>
  </section>

  <section className="ir-choice" aria-labelledby={id('choice-timing')}>
   <h2 id={id('choice-timing')}>When detected</h2>
   {caseMode?<p className="ir-choice-note">Set by what happened.</p>
    :<div className="ir-timing" role="group" aria-label="When the incident is detected">
     {TIMING_ORDER.map(t=><button type="button" key={t} title={TIMING_TEXT[t].detail} aria-pressed={s.timing===t} onClick={()=>s.setTiming(t as Timing)}><b>{TIMING_TEXT[t].label}</b></button>)}
    </div>}
  </section>

  {!caseMode&&<details className="ir-more">
   <summary>More options</summary>
   <label className="ir-field"><span>Specific incident mechanism</span>
    <select aria-label="Specific incident mechanism" value={s.incidentId??(s.path==='WORST_CASE'?'hypothetical-damage':'')} onChange={e=>s.chooseIncident(e.currentTarget.value)}>
     {!s.incidentId&&s.path!=='WORST_CASE'&&<option value="">Choose a mechanism</option>}
     {INCIDENTS.map((i:any)=><option key={i.id} value={i.id}>{i.name}</option>)}
     <option value="hypothetical-damage">Physical damage (hypothetical)</option>
    </select>
   </label>
   <label className="ir-field"><span>What detection leads to</span>
    <select aria-label="Response assumption" value={s.effectiveResponse?'effective':'recognition'} onChange={e=>s.setEffectiveResponse(e.currentTarget.value==='effective')}>
     <option value="effective">Effective containment</option><option value="recognition">Recognition only</option>
    </select>
   </label>
   <p className="ir-choice-note">Mechanisms on the same path give the same numbers. Containment is an assumption, not a measured result.</p>
  </details>}
 </div>;
}
