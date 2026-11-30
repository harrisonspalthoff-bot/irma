import type {V5Repository} from './types';
import {plantProfiles} from './v5/plantProfiles.js';
import {CONFIGURED_RUN_ASSUMPTIONS} from './v5/configuredRun.js';
import {useScenario,PRIMARY_INCIDENTS} from './ui/useScenario';
import {Choices,choiceSummary} from './ui/StepFlow';
import {Consequences,scenarioView,EXCLUSIONS} from './ui/Consequences';
import {MethodPanel} from './ui/Method';
import {Drawer,ScenarioDrawer,ReadinessDrawer} from './ui/Drawers';
import {BoardBrief} from './components/BoardBrief';
import {TIMING_TEXT} from './ui/scenarioPresentation.js';
import {TRUE_COST_ASSUMPTIONS} from './v5/trueCost.js';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import './styles.css';
import './inspector.css';
import './ui/answer.css';
import {BUILD_LABEL} from './ui/buildInfo';

export default function V5App({repository}:{repository:V5Repository&Record<string,any>}){
 const s=useScenario(repository);
 const view=scenarioView(s);
 const incidentLabel=s.study?s.study.name:PRIMARY_INCIDENTS.find(x=>x.pathId===s.path)?.label??(s.path==='WORST_CASE'?'Physical damage':'Plant disconnect');
 const timingLabel=s.study?'Set by what happened':TIMING_TEXT[s.timing].label;
 const isSynthetic=repository.mode==='synthetic';
 const scenarioLines:Array<[string,string]>=[['Plant',(s.plantProfile==='custom'?'Custom':(plantProfiles as any)[s.plantProfile]?.label)+' example machine shop, '+s.plantInputs.orders+' orders a day'],['Incident',incidentLabel],['Detected',timingLabel],...(s.study?[]:[['Recovery time',s.recovery.survey.label+' survey: typical and bad case derived, not chosen'] as [string,string]])];
 return <div className="irma-board ir-app">
  <header className="ir-top">
   <span className="ir-mark" aria-hidden="true">IRMA</span>
   <h1>What a cyber incident does to the plant</h1>
   <div className="ir-top-actions">
    <span className={'ir-mode'+(isSynthetic?' is-synthetic':'')}>{isSynthetic?'Synthetic demo':'Foundry connected'}</span>
    <button type="button" className="ir-button" onClick={()=>s.openMethod('recovery')}><span>Method<span className="ir-long"> and sources</span></span></button>
    <button type="button" className="ir-button" aria-label="Board brief" onClick={()=>s.setBriefOpen(true)}>Board brief</button>
   </div>
  </header>
  <main className={'ir-layout'+(s.study?' is-case':'')}>
   <aside className="ir-rail" aria-label="Scenario choices"><Choices s={s}/></aside>
   <button type="button" className="ir-summary" aria-label={'Scenario: '+choiceSummary(s)+'. Change'} onClick={()=>s.setChoicesOpen(true)}><span>{choiceSummary(s)}</span><b>Change</b></button>
   <Consequences s={s}/>
  </main>
  <footer className="ir-build" data-testid="build-stamp">{BUILD_LABEL}</footer>
  {s.choicesOpen&&<Drawer label="Scenario choices" onClose={()=>s.setChoicesOpen(false)} variant="sheet">
   <Choices s={s} idPrefix="sheet"/>
   <button type="button" className="ir-button is-primary ir-sheet-done" onClick={()=>s.setChoicesOpen(false)}>Show the answer</button>
  </Drawer>}
  <MethodPanel s={s}/>
  <ScenarioDrawer s={s}/>
  <ReadinessDrawer s={s}/>
  <BoardBrief open={s.briefOpen} onClose={()=>s.setBriefOpen(false)} incidentId={s.study?null:s.incidentId} scenarioLines={scenarioLines} view={view} exclusions={EXCLUSIONS} assumptionCount={(s.summary?.assumptions??CONFIGURED_RUN_ASSUMPTIONS).length+TRUE_COST_ASSUMPTIONS.length} caseName={s.study?.name??null}/>
 </div>;
}
