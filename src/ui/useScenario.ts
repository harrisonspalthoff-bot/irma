import {useEffect,useMemo,useRef,useState} from 'react';
import type {V5Repository} from '../types';
import {POSTURE_IDS,resultsForPath,profileKeyFromAnswers} from '../v5/posture.js';
import {boardProjection} from '../v5/boardMetrics.js';
import {incidentById} from '../v5/incidentLibrary.js';
import {initialPlantInputs,profileInputs} from '../v5/plantProfiles.js';
import {configuredRun,caseReplayRun} from '../v5/configuredRun.js';
import {HISTORICAL_CASES,historicalCaseById} from '../v5/historicalCases.js';
import {recoveryProfile,mondayIndex} from '../v5/recoveryCalibration.js';
import {overlayHistoricalStates} from '../v5/caseOverlay.js';
import {TIMING_ORDER,incidentDescription} from './scenarioPresentation.js';
import {deriveRecoveryRange} from '../v5/recoveryRange.js';
import {trueCostRange} from '../v5/trueCost.js';
import {rankMeasures} from '../v5/measures.js';
import {responseSpeedValue,speedSensitivity,SPEED_DEFAULT_PCT,DEFAULT_PRODUCT_LABEL,presenterLabelFrom} from '../v5/responseSpeedValue.js';
import {semanticForState} from '../scene/assetSemantics.js';

export type PlantInputs=typeof initialPlantInputs;
export type Timing='early'|'during'|'outage'|'later';
export type DrawerTab='plant'|'asset'|'evidence'|'compare'|'case';
export type FloorView='floor'|'grid';
export type CaseView='typical'|'bad';
/** Sections of the single Method and sources panel. */
export type MethodSection='recovery'|'costs'|'numbers'|'response'|'counted'|'sources';

/**
 * The three primary incident choices and the researched mechanism each opens with.
 * What each one takes down is described from the floor states (see incidentDescription),
 * so the step text and the floor cannot disagree.
 */
/** Default incident and path on load. */
const DEFAULT_SCENARIO_PATH='IT_TO_OT';
const DEFAULT_SCENARIO_INCIDENT='phishing-to-production';
export const PRIMARY_INCIDENTS=[
 {pathId:'IT_ONLY',incidentId:'business-ransomware',label:'IT only'},
 {pathId:'IT_TO_OT',incidentId:'phishing-to-production',label:'IT to OT'},
 {pathId:'OT_SEVERE',incidentId:'engineering-change',label:'OT'}
] as const;

const emptyPosture=Object.fromEntries(POSTURE_IDS.map(k=>[k,false])) as Record<string,boolean>;
/** Presenter display label for the faster-response panel (URL ?presenterLabel=...), validated by presenterLabelFrom. Display string only; never reaches the model. */
const presenterLabel=()=>typeof window==='undefined'?DEFAULT_PRODUCT_LABEL:presenterLabelFrom(new URLSearchParams(window.location.search).get('presenterLabel'));
const narrowScreen=()=>typeof window!=='undefined'&&typeof window.matchMedia==='function'&&window.matchMedia('(max-width: 767px)').matches;

/**
 * All scenario state, data loading and the configured-run summaries for the guided flow.
 * Every number the UI shows is read from `summary` (or `summaries` for the timing
 * comparison), which come only from configuredRun / caseReplayRun.
 */
export function useScenario(repository:V5Repository&Record<string,any>){
 const [answers,setAnswers]=useState<Record<string,boolean>>(emptyPosture);
 const [answered,setAnswered]=useState<Record<string,boolean>>({});
 // Default scenario: IT to OT, the representative cross-boundary case (owner, 2026-11-28).
 const [incidentId,setIncidentId]=useState<string|null>(DEFAULT_SCENARIO_INCIDENT);
 const [path,setPath]=useState(DEFAULT_SCENARIO_PATH);
 const [incidentPhase,setIncidentPhase]=useState(2);
 const [plantInputs,setPlantInputs]=useState<PlantInputs>(initialPlantInputs);
 const [plantProfile,setPlantProfile]=useState('medium');
 const [timing,setTiming]=useState<Timing>('outage');
 const [effectiveResponse,setEffectiveResponse]=useState(true);
 const [speedPct,setSpeedPct]=useState<number>(SPEED_DEFAULT_PCT);
 const [annualCostUsd,setAnnualCostUsd]=useState<number|null>(null);
 const [productLabel]=useState<string>(presenterLabel);
 const [caseId,setCaseId]=useState<string|null>(null);
 const [selectedAsset,setSelectedAsset]=useState<string|null>(null);
 const [floorView,setFloorView]=useState<FloorView>(()=>narrowScreen()?'grid':'floor');
 const [showDependencies,setShowDependencies]=useState(false);
 const [drawer,setDrawer]=useState<DrawerTab|null>(null);
 const [readinessOpen,setReadinessOpen]=useState(false);
 const [briefOpen,setBriefOpen]=useState(false);
 /** One global case switch: every number on the page shows the typical or the bad case. */
 const [caseView,setCaseView]=useState<CaseView>('typical');
 /** Method and sources panel: closed (null) or open at a section. */
 const [method,setMethod]=useState<MethodSection|null>(null);
 /** Narrow screens: the three choices live in a sheet opened from one summary line. */
 const [choicesOpen,setChoicesOpen]=useState(false);
 const priorScenario=useRef<{path:string;incidentId:string|null;routeFamily:string}|null>(null);

 const [response,setResponse]=useState<any>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 useEffect(()=>{
  let live=true;setLoading(true);setResponse(null);setError('');
  repository.getProfile(answers).then((data:any)=>{if(live){setResponse(data);setLoading(false);}}).catch((e:Error)=>{if(live){setError(e.message);setLoading(false);}});
  return ()=>{live=false};
 },[repository,answers]);
 const verifiedResponse=response?.profileKey===profileKeyFromAnswers(answers)?response:null;
 const pathResults=useMemo(()=>verifiedResponse?resultsForPath(verifiedResponse,path):null,[verifiedResponse,path]);
 // Recovery time is derived from survey data, never chosen (spec 1.1). Plant inputs are not an argument.
 const recovery=useMemo(()=>deriveRecoveryRange({pathId:path,answers}),[path,answers]);
 // Documented-case replays keep the reference run they were built on (the source's most likely
 // band for the posture), because the replay needs an affected machine in that run's asset states.
 const caseActive=Boolean(caseId);
 const activeBand:string|null=pathResults?(caseActive?pathResults.likely?.band_id??recovery.typical.band:recovery.typical.band):null;
 const board=useMemo(()=>verifiedResponse?boardProjection(verifiedResponse,path,activeBand,repository.levels):null,[verifiedResponse,path,activeBand,repository]);
 const blocked=Boolean(board?.blocked);
 const currentKey:string|null=board?.floorRunKey??null;

 const [assetStates,setAssetStates]=useState<{key:string;rows:any[]|null}|null>(null);
 const [assetStatus,setAssetStatus]=useState('');
 useEffect(()=>{
  let live=true;setAssetStates(null);setAssetStatus('');
  if(!board||blocked||!currentKey)return;
  repository.getAssetStates(currentKey).then((rows:any)=>{
   if(!live)return;
   if(rows!==null&&(!Array.isArray(rows)||rows.some((r:any)=>r.scenario_key!==currentKey)||new Set(rows.map((r:any)=>r.asset_id)).size!==rows.length))throw new Error('Asset state records do not match the selected scenario');
   setAssetStates({key:currentKey,rows:Array.isArray(rows)&&rows.length?rows:null});
  }).catch((e:Error)=>{if(live)setAssetStatus('Equipment states could not be loaded: '+e.message)});
  return ()=>{live=false};
 },[repository,currentKey,blocked]);
 const safeStates=assetStates?.key===currentKey?assetStates.rows:null;

 const [runDetails,setRunDetails]=useState<any>(null);
 const [runDetailsError,setRunDetailsError]=useState('');
 useEffect(()=>{
  let live=true;setRunDetails(null);setRunDetailsError('');
  if(!currentKey||blocked||!repository.getRunDetails)return;
  repository.getRunDetails(currentKey).then(data=>{if(live)setRunDetails(data)}).catch((e:Error)=>{if(live)setRunDetailsError(e.message)});
  return ()=>{live=false};
 },[repository,currentKey,blocked]);
 const details=runDetails?.run?.scenario_key===currentKey&&!blocked?runDetails:null;

 const [regulatory,setRegulatory]=useState<{key:string;rows:any[]|null}|null>(null);
 const [regulatoryError,setRegulatoryError]=useState('');
 useEffect(()=>{
  let live=true;setRegulatory(null);setRegulatoryError('');
  if(!currentKey||blocked)return;
  if(typeof repository.getRegulatoryItems!=='function'){setRegulatoryError('Regulatory records are not connected in this environment.');return;}
  repository.getRegulatoryItems(currentKey).then((rows:any)=>{
   if(!live)return;
   if(rows!==null&&(!Array.isArray(rows)||rows.some((r:any)=>r.scenario_key!==currentKey)))throw new Error('Regulatory items do not match the selected run');
   setRegulatory({key:currentKey,rows});
  }).catch((e:Error)=>{if(live)setRegulatoryError('Regulatory records could not be loaded: '+e.message)});
  return ()=>{live=false};
 },[repository,currentKey,blocked]);
 const regulatoryRows=regulatory?.key===currentKey?regulatory.rows:null;

 const [orderExamples,setOrderExamples]=useState<{key:string;value:any}|null>(null);
 const [orderExamplesError,setOrderExamplesError]=useState('');
 useEffect(()=>{
  let live=true;setOrderExamples(null);setOrderExamplesError('');
  if(!currentKey||blocked||typeof repository.getOrderExamples!=='function')return;
  repository.getOrderExamples(currentKey).then((value:any)=>{
   if(!live)return;
   if(value&&value.scenarioKey!==currentKey)throw new Error('Order records belong to a different scenario');
   setOrderExamples({key:currentKey,value});
  }).catch((e:Error)=>{if(live)setOrderExamplesError(e.message)});
  return ()=>{live=false};
 },[repository,currentKey,blocked]);
 const exactOrders=orderExamples?.key===currentKey?orderExamples.value:null;
 const orderMismatch=repository.mode==='foundry'&&exactOrders&&typeof details?.run?.late_orders==='number'&&exactOrders.lateOrders!==details.run.late_orders;
 const safeOrderExamples=orderMismatch?null:exactOrders;

 const study=caseId?historicalCaseById(caseId):null;
 const caseProfile=study?recoveryProfile(study.id):null;
 const fallbacks=useMemo(()=>({paper:plantInputs.paper===1||answers.Q_PAPER===true,resident:plantInputs.resident===1||answers.Q_RESIDENT===true,independentQa:plantInputs.independentQa===1,manualShipping:plantInputs.manualShipping===1}),[plantInputs,answers]);

 // One configured run per detection timing. Switching timing reads a different summary;
 // the chart and deltas compare these four summaries directly.
 const runArgs=useMemo(()=>{
  if(study||blocked||!board||!currentKey)return null;
  return {assets:repository.assets,dependencies:repository.dependencies??[],levels:repository.levels,pathId:path,level:board.outcome?.blast_radius_level,effectiveResponse,plant:plantInputs,fallbacks,scenarioKey:currentKey};
 },[study,blocked,board,currentKey,repository,path,effectiveResponse,plantInputs,fallbacks]);
 // Typical case: one configured run per detection timing (floor, grid, chart, comparison).
 const summaries:Record<Timing,any>|null=useMemo(()=>{
  if(!runArgs)return null;
  return Object.fromEntries(TIMING_ORDER.map(t=>[t,configuredRun({...runArgs,band:recovery.typical.band,timing:t})])) as Record<Timing,any>;
 },[runArgs,recovery.typical.band]);
 // Bad case at the selected timing; its comparison holds the other timings for the drawer.
 const badSummary:any=useMemo(()=>runArgs?configuredRun({...runArgs,band:recovery.bad.band,timing}):null,[runArgs,recovery.bad.band,timing]);
 // Bad case for every timing, computed only while the bad case is on screen (backlog chart).
 const badSummaries:Record<Timing,any>|null=useMemo(()=>{
  if(!runArgs||caseView!=='bad'||!badSummary?.available)return null;
  return Object.fromEntries(TIMING_ORDER.map(t=>[t,t===timing?badSummary:configuredRun({...runArgs,band:recovery.bad.band,timing:t})])) as Record<Timing,any>;
 },[runArgs,caseView,badSummary,recovery.bad.band,timing]);
 const tailSummary:any=useMemo(()=>runArgs&&recovery.tail.band?configuredRun({...runArgs,band:recovery.tail.band,timing,lean:true}):null,[runArgs,recovery.tail.band,timing]);
 const caseSummary:any=useMemo(()=>{
  if(!study||!caseProfile||blocked||!board||!currentKey||!safeStates?.length)return null;
  return caseReplayRun({scenarioKey:currentKey,assetStates:safeStates,assets:repository.assets,dependencies:repository.dependencies??[],board,run:details?.run??null,plant:plantInputs,caseProfile,startWeekday:mondayIndex(study.incidentDate)??0,pathId:study.pathId});
 },[study,caseProfile,blocked,board,currentKey,safeStates,repository,details,plantInputs]);
 const summary=study?caseSummary:summaries?.[timing]??null;
 const range=useMemo(()=>{
  if(study)return caseSummary?.available?trueCostRange(caseSummary,caseSummary,null,plantInputs):null;
  if(!summary?.available||!badSummary?.available)return null;
  return trueCostRange(summary,badSummary,tailSummary,plantInputs);
 },[study,caseSummary,summary,badSummary,tailSummary,plantInputs]);
 const outageRange=useMemo(()=>{
  if(study||!summaries?.outage?.available||!badSummary?.available)return null;
  const badOutage=badSummary.comparison.find((c:any)=>c.timing==='outage');
  return badOutage?trueCostRange(summaries.outage,badOutage,null,plantInputs):null;
 },[study,summaries,badSummary,plantInputs]);
 const speed=useMemo(()=>{
  if(!runArgs||!summary?.available||!badSummary?.available)return null;
  return responseSpeedValue({runArgs,typicalBand:recovery.typical.band,badBand:recovery.bad.band,timing,s:speedPct,annualCostUsd,plant:plantInputs,typicalSummary:summary,badSummary,productLabel});
 },[runArgs,recovery,timing,speedPct,annualCostUsd,plantInputs,summary,badSummary,productLabel]);
 const measures=useMemo(()=>{
  if(study||!runArgs||!summary?.available)return null;
  return rankMeasures({runArgs,band:recovery.typical.band,timing,plant:plantInputs,summary,speedAvoidedUsd:speed?.typical?.avoidedUsd??null,speedPct:speed?.pct??null});
 },[study,runArgs,recovery.typical.band,timing,plantInputs,summary,speed]);
 const sensitivity=useMemo(()=>{
  if(!runArgs||!summary?.available||!badSummary?.available)return null;
  return {typical:speedSensitivity({runArgs,band:recovery.typical.band,timing,plant:plantInputs,base:summary}),bad:speedSensitivity({runArgs,band:recovery.bad.band,timing,plant:plantInputs,base:badSummary})};
 },[runArgs,recovery,timing,plantInputs,summary,badSummary]);

 const floorStates:any[]|null=study&&safeStates
  ?overlayHistoricalStates({rows:safeStates,studyId:study.id,selectedAssetId:caseSummary?.detail?.assetId,technicalReadyHour:caseSummary?.detail?.recovery?.technicalReadyHour,effect:false,response:'discovered'})
  :summary?.available&&summary.floorStates?summary.floorStates:safeStates;
 const incidentDetail=PRIMARY_INCIDENTS.some(x=>x.pathId===path)
  ?incidentDescription({pathId:path,assets:repository.assets,states:blocked?null:floorStates,declaredDown:blocked?null:board?.level?.declared_down??null,semanticOf:semanticForState,businessItAffected:study?null:summary?.businessItAffected??null})
  :null;

 const choosePlantProfile=(key:string)=>{
  if(key==='custom'){setPlantProfile('custom');setDrawer('plant');return;}
  // Plant size presets describe one plant; how many plants share business IT is a company fact and survives a size change.
  const inputs=profileInputs(key);if(inputs){setPlantInputs(prev=>({...(study?{...inputs,routeFamily:'single'}:inputs),sharedItPlants:prev.sharedItPlants??1}));setPlantProfile(key);}
 };
 const setSharedItPlants=(n:number)=>setPlantInputs(prev=>({...prev,sharedItPlants:n}));
 const updatePlant=(values:PlantInputs)=>{setPlantInputs(study?{...values,routeFamily:'single'}:values);setPlantProfile('custom');};
 const chooseIncident=(id:string)=>{
  if(id==='hypothetical-damage'){setPath('WORST_CASE');setIncidentId(null);}
  else{const found:any=incidentById(id);if(!found)return;setIncidentId(id);setPath(found.pathId);}
  setIncidentPhase(2);setSelectedAsset(null);
 };
 const choosePrimaryIncident=(pathId:string)=>{const p=PRIMARY_INCIDENTS.find(x=>x.pathId===pathId);if(p)chooseIncident(p.incidentId);};
 const openCase=(id:string)=>{
  const next=historicalCaseById(id);if(!next)return;
  if(!study)priorScenario.current={path,incidentId,routeFamily:plantInputs.routeFamily};
  setCaseId(id);setPath(next.pathId);setIncidentId(null);setSelectedAsset(null);setIncidentPhase(2);
  setPlantInputs(prev=>({...prev,routeFamily:'single'}));
  setCaseView('typical');
 };
 const closeCase=()=>{
  const prior=priorScenario.current;
  setCaseId(null);setSelectedAsset(null);
  if(prior){setPath(prior.path);setIncidentId(prior.incidentId);setPlantInputs(prev=>({...prev,routeFamily:prior.routeFamily}));}
  priorScenario.current=null;
 };
 const setReadiness=(id:string,value:boolean|null)=>{
  setAnswers(a=>({...a,[id]:value===true}));
  setAnswered(a=>{const next={...a};if(value===null)delete next[id];else next[id]=true;return next;});
 };
 const applyReadinessPreset=(value:boolean)=>{setAnswers(Object.fromEntries(POSTURE_IDS.map(k=>[k,value])));setAnswered(Object.fromEntries(POSTURE_IDS.map(k=>[k,true])));setSelectedAsset(null);};
 const inspectAsset=(id:string|null)=>{setSelectedAsset(id);setDrawer('asset');};
 const openMethod=(section:MethodSection='recovery')=>setMethod(section);

 return {
  repository,loading,error,verifiedResponse,board,blocked,currentKey,path,incidentId,incidentPhase,setIncidentPhase,
  plantInputs,plantProfile,timing,setTiming,effectiveResponse,setEffectiveResponse,activeBand,pathResults,recovery,
  badSummary,badSummaries,tailSummary,range,outageRange,speed,sensitivity,measures,speedPct,setSpeedPct,annualCostUsd,setAnnualCostUsd,productLabel,
  answers,answered,setReadiness,applyReadinessPreset,
  study,caseProfile,cases:HISTORICAL_CASES,openCase,closeCase,
  summary,summaries,caseSummary,floorStates,incidentDetail,safeStates,assetStatus,details,runDetailsError,regulatoryRows,regulatoryError,
  safeOrderExamples,orderMismatch,orderExamplesError,
  selectedAsset,setSelectedAsset,inspectAsset,floorView,setFloorView,showDependencies,setShowDependencies,
  drawer,setDrawer,readinessOpen,setReadinessOpen,briefOpen,setBriefOpen,
  caseView,setCaseView,method,setMethod,choicesOpen,setChoicesOpen,
  choosePlantProfile,updatePlant,setSharedItPlants,chooseIncident,choosePrimaryIncident,openMethod
 };
}
export type Scenario=ReturnType<typeof useScenario>;
