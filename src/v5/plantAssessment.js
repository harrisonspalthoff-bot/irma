/**
 * Customer discovery inputs only. This is deliberately not an independent
 * replacement for the validated Foundry consequence engine.
 * A completed assessment authorizes neither a calculated cyber loss nor ROI.
 */
export const ASSESSMENT_FIELDS=Object.freeze([
 {id:'sector',label:'Manufacturing segment',placeholder:'e.g. precision machining',kind:'text'},
 {id:'shifts',label:'Production shifts per day',placeholder:'e.g. 2',kind:'number'},
 {id:'criticalService',label:'Critical supporting service',placeholder:'e.g. ERP job release',kind:'text'},
 {id:'bottleneck',label:'Bottleneck operation',placeholder:'e.g. five-axis mill',kind:'text'},
 {id:'shipping',label:'Shipping / inventory workaround',placeholder:'e.g. finished-goods buffer',kind:'text'},
 {id:'financialOwner',label:'Who validates finance assumptions?',placeholder:'e.g. plant controller',kind:'text'},
 {id:'unitsPerHour',label:'Units normally completed per production hour',placeholder:'e.g. 12',kind:'number'},
 {id:'contributionPerUnit',label:'Contribution margin per unit (USD)',placeholder:'e.g. 85, sales less variable costs',kind:'number'},
 {id:'interruptedHours',label:'Production interruption hours before catch-up',placeholder:'e.g. 16',kind:'number'},
 {id:'plannedProductionWindows',label:'Scheduled bottleneck shifts (elapsed hours)',placeholder:'e.g. 6-14, 14-22, 30-38',kind:'text'},
 {id:'interruptionWindow',label:'Operational interruption window (elapsed hours)',placeholder:'e.g. 10-33',kind:'text'},
 {id:'inventoryCoverUnits',label:'Finished units available to cover affected orders',placeholder:'optional; e.g. 60 finished units',kind:'number'},
 {id:'catchUpExtraUnitsPerHour',label:'Extra qualified units/hour during catch-up',placeholder:'optional; e.g. 4 additional units/hour',kind:'number'},
 {id:'catchUpProductionHours',label:'Additional production hours available before due dates',placeholder:'optional; e.g. 20 hours',kind:'number'},
 {id:'unrecoverableShare',label:'Share of interrupted output that cannot be recovered (%)',placeholder:'e.g. 40',kind:'number'}
]);
export const ASSESSMENT_ORIGINS=Object.freeze(['unassessed','customer-stated','document-verified']);
export function normalizeAssessment(input={}){
 const result={};
 for(const field of ASSESSMENT_FIELDS){
  const raw=input[field.id];
  result[field.id]=typeof raw==='string'?raw.trim():raw==null?'':String(raw);
  if(field.kind==='number'&&result[field.id]!==''){
   const value=Number(result[field.id]);
   if(!Number.isFinite(value)||value<0||value>1_000_000_000)throw new Error(field.label+' must be a finite nonnegative number');
   if(field.id==='shifts'&&(!Number.isInteger(value)||value<1||value>4))throw new Error('Production shifts must be a whole number from 1 to 4');
   if(field.id==='unrecoverableShare'&&value>100)throw new Error('Unrecoverable share must be 0 to 100 percent');
  }
  const maxLength=field.id==='plannedProductionWindows'?4000:160;
  if(String(result[field.id]).length>maxLength)throw new Error(field.label+' exceeds '+maxLength+' characters');
 }
 result.origin=ASSESSMENT_ORIGINS.includes(input.origin)?input.origin:'unassessed';
 return result;
}
export function assessmentStatus(input){
 const normalized=normalizeAssessment(input);
 const completed=ASSESSMENT_FIELDS.filter(f=>normalized[f.id]!=='').length;
 return {completed,total:ASSESSMENT_FIELDS.length,canClaimCustomerSpecific:false,
  message:normalized.origin==='document-verified'?'Site facts recorded; financial and causal model still require validation':
  normalized.origin==='customer-stated'?'Customer-provided inputs; reference financial outcomes remain fictional':
  'Unassessed reference shop; no customer-specific conclusions'};
}

/**
 * Optional customer-entered contribution exposure; NEVER add this figure to
 * published V5 disruption totals (which may already contain overlapping costs).
 * No data is inferred from industry averages. Four explicit inputs are required.
 * Finance methodology: contribution margin is revenue less variable costs.
 * See U.S. SBA: https://www.sba.gov/counseling/plan-your-business/break-even-point-calculator/
 */
export function contributionWorksheet(input={}){
 const data=normalizeAssessment(input);
 const ids=['unitsPerHour','contributionPerUnit','interruptedHours','unrecoverableShare'];
 if(ids.some(id=>data[id]===''))return {amountUsd:null,complete:false,basis:'Customer-input arithmetic only; interrupted hours and unrecoverable share are required'};
 const [units,margin,hours,share]=ids.map(id=>Number(data[id]));
 const raw=units*margin*hours*(share/100);
 if(!Number.isFinite(raw)||raw>1_000_000_000_000)throw new Error('Illustrative contribution calculation is outside the supported numeric range');
 const amountUsd=Math.round(raw*100)/100;
 return {amountUsd,complete:true,basis:'Customer-provided assumptions; not verified, not a breach-cost estimate or detected-threat savings'};
}

/**
 * Portable site discovery is local user-entered context, not a modeled plant,
 * verified engineering record or a Foundry write. Imported provenance is reset
 * to customer-stated so an untrusted file cannot assert document verification.
 */
export function encodeAssessment(input={}){
 const data=normalizeAssessment(input);
 return JSON.stringify({schema:'irma-site-discovery',version:1,classification:'unverified-customer-input',data},null,2);
}
export function decodeAssessment(json){
 let parsed;
 try{parsed=JSON.parse(json);}catch{throw new Error('Site inputs must be valid JSON');}
 if(!parsed||typeof parsed!=='object'||parsed.schema!=='irma-site-discovery'||parsed.version!==1||!parsed.data||typeof parsed.data!=='object'||Array.isArray(parsed.data)){
  throw new Error('Unsupported site-input file or version');
 }
 for(const key of Object.keys(parsed.data)){
  if(key!=='origin'&&!ASSESSMENT_FIELDS.some(f=>f.id===key))throw new Error('Unexpected site-input field: '+key);
 }
 return {...normalizeAssessment(parsed.data),origin:'customer-stated'};
}
