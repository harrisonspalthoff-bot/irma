/**
 * Board-facing display projection from EXACT published V5 path-outcome rows.
 * No threat propagation, probability, avoided loss or cost arithmetic is performed.
 * Never sum contractual exposure with modeled operational costs.
 */
import {BAND_DESCRIPTION, PATH_DESCRIPTION, PATHS, BANDS, resultsForPath, v5Range} from './posture.js';
const DEFAULT_MESSAGES = {
 IT_ONLY: {
  title:'Business systems interrupted',
  body:'ERP and office dependencies can delay work release, paperwork, invoicing or shipping without any claim that CNC controllers were compromised.',
  mechanism:'Business-service outage → dependent workflow → possible order delay'
 },
 IT_ONLY_DISCONNECT:{
  title:'Precautionary plant isolation',
  body:'A response decision to isolate the plant can constrain services and orders even if the attacker never enters the control network.',
  mechanism:'IT investigation → authorized isolation → dependent production services'
 },
 IT_TO_OT:{
  title:'Production-service exposure',
  body:'This path assumes an IT/OT access bridge is available. Declared service outages can constrain manufacturing; they are not proof of controller compromise or physical damage.',
  mechanism:'IT access → assumed conduit → unavailable plant service → constrained operations'
 },
 OT_SEVERE:{
  title:'Control-cell disruption',
  body:'A direct OT service interruption is stipulated for this synthetic example. Each machine consequence still requires a corresponding service dependency.',
  mechanism:'OT service unavailable → authorized machine operations constrained'
 },
 WORST_CASE:{
  title:'Physical damage assumption',
  body:'This is an explicit hypothetical damage case, not a measured attack pathway or likely outcome for the plant.',
  mechanism:'Assumed equipment damage → repair / qualification → possible order delay'
 }
};
function missing(lo,hi){return lo==null||hi==null||!Number.isFinite(Number(lo))||!Number.isFinite(Number(hi));}
function metric(lo,hi,unit='USD'){
 if(missing(lo,hi))return {value:'Not modeled',available:false};
 if(Number(lo)>Number(hi))throw new Error('IRMA invalid model range: lower bound exceeds upper bound');
 return {value:unit==='USD'?v5Range(lo,hi):`${v5Range(lo,hi,unit)}${unit==='hours'?' h':unit==='operator hours'?' h':''}`,available:true};
}
export function boardProjection(profile,pathId,bandId,levels=[]){
 if(!PATHS.includes(pathId))throw new Error('Unknown incident pathway');
 if(bandId!=null&&!BANDS.includes(bandId))throw new Error('Unknown recovery category');
 if(!profile)return null;
 const results=resultsForPath(profile,pathId);
 const outcome=bandId?results.rows.find(r=>r.band_id===bandId):results.likely;
 if(!outcome)throw new Error('Selected recovery category is absent from source V5 run');
 if(outcome.path_open!==results.open||outcome.profile_key!==profile.profileKey)throw new Error('IRMA selected V5 path/profile mismatch');
 const level=levels.find(x=>x.level===outcome.blast_radius_level)??null;
 const blocked=!results.open;
 const description=DEFAULT_MESSAGES[pathId];
 const unavailable={value:'Path blocked',available:false};
 const cost=blocked?unavailable:metric(outcome.cost_min_usd,outcome.cost_max_usd);
 const orders=blocked?unavailable:metric(outcome.late_orders_min,outcome.late_orders_max,'orders');
 const recovery=blocked?unavailable:metric(outcome.production_back_min_h,outcome.production_back_max_h,'hours');
 const idle=blocked?unavailable:metric(outcome.idle_operator_hours_min,outcome.idle_operator_hours_max,'operator hours');
 const contract=blocked?unavailable:metric(outcome.penalty_exposure_min_usd,outcome.penalty_exposure_max_usd);
 return {
   pathId, profileKey:profile.profileKey, outcome, level, blocked,
   title:PATH_DESCRIPTION[pathId].name,
   narrative:blocked?{
      title:'This path is blocked in the selected template',
      body:'The selected posture rules close this modeled pathway. That is not a guarantee against other incidents.',
      mechanism:'Template control gate → scenario not evaluated'
   }:description,
   bandName:BAND_DESCRIPTION[outcome.band_id],
   bandShare:outcome.band_share_pct,
   surveyBandNote:'Share of a surveyed recovery cohort; not the probability of this plant incident.',
   cost,orders,recovery,idle,contract,
   fullIncidentCost:{value:'Unknown',available:false},
   directAssetIds:blocked?[]:Array.isArray(level?.declared_down)?level.declared_down:[],
   containedAssetIds:blocked?[]:Array.isArray(level?.contained)?level.contained:[],
   floorRunKey:blocked?null:(outcome.floor_run_key??null),
   scope:blocked?'No operational consequence computed for this blocked path':(level?.scope_summary||'Detailed service consequences not linked'),
   assumptions:'Fictional template; source-reported recovery categories are not customer probabilities. Contract exposure is NOT an incurred expense.',
 };
}
