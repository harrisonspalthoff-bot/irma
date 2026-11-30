/**
 * V5 projection of already-calculated, source-fingerprinted Foundry-style rows.
 * Changing answers ONLY selects an existing profile_key; no blast radius,
 * recovery effectiveness, incident frequency, or cost is calculated here.
 */
export const POSTURE_IDS=Object.freeze(['Q_SEG','Q_ID','Q_RA','Q_PLAN','Q_BAK','Q_PAPER','Q_RESIDENT','Q_FGBUF','Q_OT']);
export const PATHS=Object.freeze(['IT_ONLY','IT_ONLY_DISCONNECT','IT_TO_OT','OT_SEVERE','WORST_CASE']);
export const BANDS=Object.freeze(['DAY','WEEK','MONTH','QUARTER','BEYOND']);
export const BAND_DESCRIPTION={DAY:'Within a day',WEEK:'1–7 days',MONTH:'1–4 weeks',QUARTER:'1–3 months',BEYOND:'Over 3 months'};
/** Slow-end restoration input after discovery, not production restart or survey probability. */
export const REFERENCE_CASE_DESCRIPTION={DAY:'24-hour service restoration',WEEK:'7-day service restoration',MONTH:'30-day service restoration',QUARTER:'90-day service restoration',BEYOND:'Not modeled'};
export const PATH_DESCRIPTION={
 IT_ONLY:{name:'Business IT disruption',detail:'ERP / business services; CNC control not automatically compromised'},
 IT_ONLY_DISCONNECT:{name:'Precautionary plant disconnect',detail:'Plant isolated by a response decision, not attacker control'},
 IT_TO_OT:{name:'IT reaches production services',detail:'Conditional IT/OT bridge or shared identity assumptions'},
 OT_SEVERE:{name:'Control-cell disruption',detail:'Controller impact only within stipulated synthetic path'},
 WORST_CASE:{name:'Physical machine damage',detail:'Explicit damage scenario; no claim this is likely'}
};
export function profileKeyFromAnswers(answers){return POSTURE_IDS.map(id=>`${id}=${answers?.[id]===true?1:0}`).join('|');}
export function checkV5Fixture(data){
 if(!data||!data.synthetic||data.profiles?.length!==512||data.outcomes?.length!==512||data.paths?.join('|')!==PATHS.join('|')||data.bands?.join('|')!==BANDS.join('|'))throw new Error('Invalid/incomplete IRMA V5 fixture');
 const keys=new Set();for(let i=0;i<512;i++){const p=data.profiles[i];if(keys.has(p.profile_key))throw new Error('Duplicate V5 posture profile');keys.add(p.profile_key);if(data.outcomes[i].length!==25)throw new Error('Each profile must have 25 path-by-band outcomes');}
 if(data.assets?.length!==21)throw new Error('V5 template must have 21 explicitly named assets');
 if(!data.levels||data.levels.length!==8)throw new Error('V5 declared-down levels incomplete');
 return true;
}
export function referenceProfile(data,answers){
 const key=profileKeyFromAnswers(answers);const i=data.profiles.findIndex(p=>p.profile_key===key);
 if(i<0)throw new Error('Unknown V5 posture profile; do not interpolate');
 return {profile:data.profiles[i],outcomes:data.outcomes[i].map((row,j)=>({
   ...Object.fromEntries(data.columns.map((col,c)=>[col,row[c]])),path_id:PATHS[Math.floor(j/5)],band_id:BANDS[j%5],profile_key:key
 })),profileKey:key};
}
export function resultsForPath(profile,pathId){
 if(!PATHS.includes(pathId))throw new Error('Unknown V5 path');const rows=profile.outcomes.filter(r=>r.path_id===pathId);
 if(rows.length!==5)throw new Error('Expected five published recovery band outcomes');
 if(rows.some(r=>r.path_open!==rows[0].path_open))throw new Error('Conflicting path gates within a profile');
 return {open:rows[0].path_open,rows,likely:rows.find(r=>r.most_likely_band)||null};
}
/** Unknown recovery-band shares remain unknown; null must never display as 0%. */
export function formatBandShare(value){
 if(value==null || (typeof value==='string' && value.trim()===''))return 'Not published';
 const percent=Number(value);
 return Number.isFinite(percent)&&percent>=0&&percent<=100?`${percent}%`:'Not published';
}
export function v5Money(value){if(value==null||value==='')return 'Unknown';const n=Number(value);return Number.isFinite(n)?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n):'Unknown';}
export function v5Range(lo,hi,unit='USD'){
 if(lo==null||hi==null)return 'Unknown';if(unit==='USD')return `${v5Money(lo)}–${v5Money(hi)}`;
 return lo===hi?String(lo):`${lo}–${hi}`;
}
export function selectedLevel(data,outcome){return data.levels.find(x=>x.level===outcome?.blast_radius_level)||null;}
