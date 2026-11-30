import {HISTORICAL_CASES} from './historicalCases.js';
import {HYDRO_OUTPUT_OBSERVATIONS,RECOVERY_PROFILES} from './recoveryCalibration.js';
import {CENSUS_ESTABLISHMENTS,INDUSTRY_UTILIZATION,RANSOMWARE_RECOVERY_SURVEY,ADDITIONAL_INCIDENT_OBSERVATIONS,QPC_BENCHMARKS,QPC_SHA256,ECONOMIC_INDUSTRY_TOTALS,ECONOMIC_SIZE_SHA256} from './publicCalibrationEvidence.js';
import {INDUSTRY_BENCHMARKS,MANUFACTURING_SIZE_COMPENSATION,SIZE_COMPENSATION_SOURCE,NATIVE_RATE_SNAPSHOT} from './industryBenchmarks.js';
import {CALIBRATION_VERSION, calibrationCsv as serializeCalibrationRows} from './calibrationContract.js';
export {CALIBRATION_VERSION, CALIBRATION_COLUMNS, validateCalibrationRows} from './calibrationContract.js';

const record=(id,classification,metric,scope,period,unit,lower,upper,source_url,basis,use,extra={})=>({record_id:id,classification,metric,scope,period,unit,lower,upper,upper_exclusive:false,source_url,basis,use,naics:null,sample_n:null,version:CALIBRATION_VERSION,...extra});
export function calibrationRows(){
 const rows=[];
 for(const c of HISTORICAL_CASES){
  for(const fact of c.reportedCards)rows.push(record(c.id+'-'+fact.metric,'reported-company',fact.metric,c.name+' / '+fact.scope,fact.period,fact.unit,fact.lower??fact.value,fact.upper??fact.value,fact.url,fact.basis+(fact.value===null&&fact.lower===undefined?' · '+fact.display:''),'documented-view'));
  const p=RECOVERY_PROFILES[c.id];
  for(const t of p.points)rows.push(record(c.id+'-assumed-output-day-'+t.day,'assumption','normal-output-share',c.name+' pattern / hypothetical local plant','day '+t.day,'fraction',t.share,t.share,p.source,t.basis,'local-replay-only'));
  rows.push(record(c.id+'-assumed-full-return','assumption','full-return',c.name+' pattern / hypothetical local plant','incident onset to assumed full output','elapsed-calendar-days',p.fullDay,p.fullDay,p.source,p.basis,'local-replay-only'));
  if(p.shippingDay!==null)rows.push(record(c.id+'-assumed-shipping-return','assumption','shipping-gate',c.name+' pattern / hypothetical local plant','incident onset to assumed shipping gate','elapsed-calendar-days',p.shippingDay,p.shippingDay,p.source,p.shippingBasis,'local-replay-only'));
 }
 for(const o of HYDRO_OUTPUT_OBSERVATIONS)rows.push(record(o.incidentId+'-output-day-'+o.day,'reported-company',o.metric,o.scope,o.date,o.unit,o.lower,o.upper,o.source,'Published output checkpoint, not continuous plant recovery','development-reference'));
 for(const o of ADDITIONAL_INCIDENT_OBSERVATIONS)rows.push(record(o.id,'reported-company',o.metric,o.scope,o.period,o.unit,o.lower,o.upper,o.source,o.basis,o.role,{upper_exclusive:o.upperExclusive}));
 for(const c of CENSUS_ESTABLISHMENTS){
  rows.push(record('cbp-'+c.naics+'-'+c.year+'-total','public-aggregate','establishment-count',c.scope,String(c.year),'establishments',c.total,c.total,c.source,c.limitations,'context-only',{naics:c.naics}));
  c.sizeBands.forEach((size,i)=>{
   const id='cbp-'+c.naics+'-'+c.year+'-'+size;
   rows.push(record(id+'-establishments','public-aggregate','establishment-count',c.scope+' / '+size+' employees',String(c.year),'establishments',c.counts[i],c.counts[i],c.source,c.limitations,'context-only',{naics:c.naics}));
   rows.push(record(id+'-payroll','public-aggregate','annual-payroll',c.scope+' / '+size+' employees',String(c.year),'USD-thousands',c.payrollK[i],c.payrollK[i],c.source,c.limitations+' Payroll estimates subject to disclosure-avoidance noise.','context-only',{naics:c.naics}));
  });
 }
 for(const x of INDUSTRY_UTILIZATION)rows.push(record('g17-'+x.naics+'-'+x.period,'public-aggregate','capacity-utilization',x.scope,x.period,x.unit,x.value,x.value,x.source,'Release '+x.release,x.use,{naics:x.naics}));
 for(const x of QPC_BENCHMARKS)for(const [metric,unit,value,se] of [['full-capacity-utilization','percent',x.fullUtil,x.fullSE],['plant-operating-hours-per-week','hours/week',x.hours,x.hoursSE],['national-emergency-utilization','percent',x.emergencyUtil,x.emergencySE]])rows.push(record('qpc-'+x.naics+'-'+metric,'public-aggregate',metric,x.scope,x.period,unit,value,value,x.source,'Published point estimate; standard error '+se+' '+unit+'; source column flag '+(x.flag||'none')+'; workbook SHA256 '+QPC_SHA256,x.use,{naics:x.naics}));
 for(const x of ECONOMIC_INDUSTRY_TOTALS)for(const [metric,unit,value] of [['establishment-count','establishments',x.establishments],['employment','employees',x.employees],['annual-receipts','USD-thousands',x.receiptsK],['annual-payroll','USD-thousands',x.payrollK]])rows.push(record('ec2022-'+x.naics+'-'+metric,'public-aggregate',metric,x.scope,x.period,unit,value,value,x.source,'EMPSZFE=001; TYPOP=00; GEO_ID=0100000US; unflagged; source ZIP SHA256 '+ECONOMIC_SIZE_SHA256,x.use,{naics:x.naics}));
 const s=RANSOMWARE_RECOVERY_SURVEY;
 for(const t of s.bins)rows.push(record('sophos-2025-recovery-'+t.upper,'survey','full-organization-recovery-bin',s.scope,s.period,'percent',t.percent,t.percent,s.source,t.label,s.use,{sample_n:s.n}));
 for(const k of ['encrypted','notEncrypted'])rows.push(record('sophos-2025-day-'+k,'survey','full-organization-recovery-within-day',s.conditionalDayRecovery.scope+' / '+k,s.period,'percent',s.conditionalDayRecovery[k],s.conditionalDayRecovery[k],s.source,'Conditional observed association; subgroup denominators not supplied here',s.use));
 rows.push(record('sophos-2025-cost','survey','mean-organization-recovery-cost',s.scope,s.period,'USD',s.meanRecoveryCostUsd,s.meanRecoveryCostUsd,s.source,s.costBasis,s.use,{sample_n:s.n}));
 const all=INDUSTRY_BENCHMARKS.manufacturingLabor;
 rows.push(record('bls-ecec-2026q2-all','public-aggregate','employer-compensation',all.scope,all.period,'USD-per-employee-hour',all.total,all.total,all.source,'Wages plus benefits','labor-rate'));
 for(const [key,x] of Object.entries(MANUFACTURING_SIZE_COMPENSATION))rows.push(record('bls-ecec-2026q2-'+key,'public-aggregate','employer-compensation',SIZE_COMPENSATION_SOURCE.scope+' / '+x.workers+' workers',SIZE_COMPENSATION_SOURCE.period,'USD-per-employee-hour',x.total,x.total,SIZE_COMPENSATION_SOURCE.source,SIZE_COMPENSATION_SOURCE.basis,'labor-rate'));
 for(const key of ['cncOperatorLoaded','cncOperatorOvertime','restartTechnician','itRestoration'])rows.push(record('native-f1-'+key,'native-export-rate',key,NATIVE_RATE_SNAPSHOT.scope,NATIVE_RATE_SNAPSHOT.vintage,'USD-per-employee-hour',NATIVE_RATE_SNAPSHOT[key],NATIVE_RATE_SNAPSHOT[key],NATIVE_RATE_SNAPSHOT.source,'Original backend ZIP '+NATIVE_RATE_SNAPSHOT.sourceZipSha256,'labor-rate'));
 return rows.sort((a,b)=>a.record_id.localeCompare(b.record_id));
}
export function calibrationCsv(rows=calibrationRows()){
 return serializeCalibrationRows(rows);
}
