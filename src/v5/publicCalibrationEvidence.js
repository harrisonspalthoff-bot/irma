/**
 * IRMA calibration inputs, 2026-11-24. Public aggregates, not private site data.
 * Never substitute these corporate/cohort observations for an individual plant's
 * measurements. The three executive case studies remain a separate library.
 */
const CBP='https://data.census.gov/table/CBP2023.CB2300CBP';
const MED='https://data.census.gov/table/CBP2021.CB2100CBP?g=010XX00US&n=3391';
const sizes=['1–4','5–9','10–19','20–49','50–99','100–249','250–499','500–999','1000+'];
const census=(naics,label,year,total,counts,payrollK,source)=>Object.freeze({naics,label,year,total,counts:Object.freeze(counts),payrollK:Object.freeze(payrollK),sizeBands:Object.freeze([...sizes]),source,scope:'US employer establishments, all legal forms, 2017 NAICS',limitations:'Published establishment counts and payroll; missing/suppressed classes remain null; not facility throughput or wages per worker.'});
export const CENSUS_ESTABLISHMENTS=Object.freeze([
 census('332710','Machine shops',2023,17156,[7877,3632,2775,1992,614,245,16,5,null],[792403,1307028,2242085,3914010,2921056,2488937,336607,226257,null],CBP+'?codeset=naics~332710&g=010XX00US'),
 census('3256','Soap, cleaning compounds and toiletries',2023,2502,[963,428,347,301,190,176,65,29,3],[95527,145763,286757,631465,1009605,1908823,1616295,1561365,256688],CBP+'?codeset=naics~3256&g=010XX00US'),
 census('3391','Medical equipment and supplies',2021,9185,[4824,1687,963,773,368,346,124,63,37],[504192,562564,756831,1416602,1740705,3787842,3378557,3519971,8029534],MED)
]);
export function summarizeEstablishments(record){
 if(!record||!Number.isInteger(record.total)||record.total<=0||!Array.isArray(record.counts)||record.counts.length!==9||record.counts.some(n=>n!==null&&(!Number.isInteger(n)||n<0)))return null;
 const knownCount=record.counts.reduce((a,b)=>a+(b??0),0);
 if(knownCount>record.total)return null;
 const bins=record.counts.map((n,i)=>({size:record.sizeBands[i],count:n,share:n===null?null:n/record.total,annualPayrollPerEstablishmentUsd:n>0&&Number.isFinite(record.payrollK[i])?Math.round(record.payrollK[i]*1000/n):null}));
 const complete=record.counts.every(n=>n!==null)&&knownCount===record.total;
 // Do not fill a missing published class by subtraction, even if displayed totals reconcile.
 return {knownCount,total:record.total,complete,bins,under50Share:record.counts.slice(0,4).every(n=>n!==null)?record.counts.slice(0,4).reduce((a,b)=>a+b,0)/record.total:null,scope:record.scope};
}
const fed='https://www.federalreserve.gov/releases/g17/20261016/table2_sup.htm';
const util=(naics,label,value)=>Object.freeze({naics,label,value,unit:'percent',period:'2026-09',release:'2026-10-16',source:fed,scope:'US industry seasonally adjusted utilization',use:'context-only; aggregate idle capacity is not qualified incident recovery capacity'});
export const INDUSTRY_UTILIZATION=Object.freeze([util('331','Primary metals',68.0),util('332','Fabricated metal products',78.8),util('333','Machinery',84.3),util('339','Miscellaneous manufacturing',77.0),util('311','Food',83.2)]);
const survey='https://page.infinigate.com/hubfs/Sophos/sophos-state-of-ransomware-in-manufacturing-2025.pdf?hsLang=en';
export const RANSOMWARE_RECOVERY_SURVEY=Object.freeze({
 source:survey,period:'2025 survey',scope:'332 manufacturing and production ransomware victims; organizations with 100–5000 employees; self-reported full organization recovery',n:332,
 bins:Object.freeze([{label:'Less than a day',upper:1,percent:14},{label:'Up to one week',upper:7,percent:44},{label:'Up to one month',upper:30,percent:34},{label:'One to three months',upper:90,percent:6},{label:'Three to six months',upper:180,percent:2}]),
 conditionalDayRecovery:Object.freeze({encrypted:3,notEncrypted:22,unit:'percent',scope:'within a day, conditional on whether data was encrypted; not measured causal effect of detection'}),
 chart:'Chart 12, report page 11 (2025, n=332): 14% less than a day, 44% up to a week, 34% up to one month, 6% one to three months, 2% three to six months',accessed:'2026-11-28',
 meanRecoveryCostUsd:1270000,costBasis:'Chart 11, excludes ransom; includes broad response and opportunity costs, not comparable with plant operating subtotal',
 use:'Population context only. Do not assign organization-recovery quantiles or costs to local production or multiply early-warning benefits by conditional ratios.'
});
export function surveyRecoveryQuantile(q){
 if(!Number.isFinite(q)||q<=0||q>1)return null;
 let cumulative=0,previous=0;
 for(const bin of RANSOMWARE_RECOVERY_SURVEY.bins){cumulative+=bin.percent/100;if(q<=cumulative+1e-12)return {lowerDays:previous,upperDays:bin.upper,cumulative,scope:RANSOMWARE_RECOVERY_SURVEY.scope};previous=bin.upper;}
 return null;
}
const jbs='https://www.sec.gov/Archives/edgar/data/1791942/000119312525062845/d654052df4a.htm';
const toyota='https://global.toyota/en/newsroom/corporate/36964956.html';
const toyotaPlan='https://global.toyota/en/newsroom/corporate/36961051.html';
const mksQ1='https://www.sec.gov/Archives/edgar/data/1049502/000095017023018281/mksi-20230331.htm';
const mksQ2='https://www.sec.gov/Archives/edgar/data/1049502/000095017023038457/mksi-20230630.htm';
const doleQ1='https://www.sec.gov/Archives/edgar/data/1857475/000162828023018832/dole-20230331_d2.htm';
const agcoAnnual='https://www.sec.gov/Archives/edgar/data/880266/000088026623000010/agco-20221231.htm';
const event=(id,metric,scope,unit,lower,upper,period,source,basis,upperExclusive=false)=>Object.freeze({id,metric,scope,unit,lower,upper,period,source,basis,upperExclusive,role:'holdout-reference',independentSiteHoldout:false});
export const ADDITIONAL_INCIDENT_OBSERVATIONS=Object.freeze([
 event('jbs-2021-restoration','identification-to-all-facilities-resumed','JBS USA and PPC','elapsed-calendar-days',4,4,'2021-05-30/2021-06-03',jbs,'Date difference; all facilities resumed by June 3; not continuous production downtime'),
 event('jbs-2021-lost-output','lost-food-output-equivalent','JBS USA and PPC','normal-production-days',0,1,'2021-05-30/2021-06-03',jbs,'Issuer reported less than one day of output lost; no exact point estimate',true),
 event('toyota-2022-lines','scheduled-line-suspension','Toyota Japan domestic plants','production-lines',28,28,'2022-03-01',toyota,'Supplier system failure; all domestic lines suspended'),
 event('toyota-2022-plants','scheduled-plant-suspension','Toyota Japan domestic plants','plants',14,14,'2022-03-01',toyota,'Supplier system failure; corporate scope'),
 event('toyota-2022-shifts','scheduled-suspension-per-line','Toyota Japan domestic plants','shifts',2,2,'2022-03-01',toyotaPlan,'First and second shifts suspended, restart from March 2; not measured idle hours'),
 event('mks-2023-q1-revenue-impact','estimated-revenue-headwind','MKS Instruments corporate','USD',160000000,160000000,'2023-Q1',mksQ1,'Approximate management estimate attributable to order fulfillment delays, not permanent lost sales'),
 event('mks-2023-q2-revenue-recovered','delayed-revenue-recovered','MKS Instruments corporate','USD',120000000,120000000,'2023-Q2',mksQ2,'Approximate prior-quarter delayed order revenue recovered in second quarter'),
 event('dole-2023-q1-impact','total-financial-impact','Dole including discontinued operations','USD',10500000,10500000,'2023-Q1',doleQ1,'Reported broad financial impact; minimal operational impact reported; not a plant operating-cost subtotal'),
 event('agco-2022-majority-resumption','discovery-to-majority-locations-resumed','AGCO affected production sites and parts operations','approximate-calendar-days',14,14,'2022-05',agcoAnnual,'Approximately two weeks for majority of affected locations; not all-site full output or exact elapsed time')
]);
export const MKS_ISSUER_FORECAST=Object.freeze({source:'https://www.sec.gov/Archives/edgar/data/1049502/000095017023007851/mksi-20221231.htm',forecastLowerUsd:200000000,revisedEstimateUsd:160000000,recoveredNextQuarterUsd:120000000,scope:'MKS Instruments corporate',period:'2023-Q1',independentIRMAValidation:false});
export function mksForecastReview(){const x=MKS_ISSUER_FORECAST;return {minimumAbsolutePercentageDifference:(x.forecastLowerUsd-x.revisedEstimateUsd)/x.revisedEstimateUsd,nextQuarterRecoveryShare:x.recoveredNextQuarterUsd/x.revisedEstimateUsd,unrecoveredAtNextQuarterUsd:x.revisedEstimateUsd-x.recoveredNextQuarterUsd,permanentLossUsd:null,independentIRMAValidation:false};}
/** Compare only frozen same-scope forecasts to a reported range; no fabricated midpoint
 * as ground truth. Explicitly retain bounds and strict upper bound. */
export function intervalForecastError({prediction,observation,modelScope,modelMetric,modelUnit,modelPeriod,independent=false,outcomeUsedAsInput=true}={}){
 if(!observation||!Number.isFinite(prediction)||prediction<0||!Number.isFinite(observation.lower)||!Number.isFinite(observation.upper)||observation.lower<0||observation.upper<observation.lower||(observation.upperExclusive&&observation.upper===observation.lower))return {status:'invalid'};
 if(!independent||outcomeUsedAsInput||modelScope!==observation.scope||modelMetric!==observation.metric||modelUnit!==observation.unit||modelPeriod!==observation.period)return {status:'not-comparable'};
 const inside=prediction>=observation.lower&&(observation.upperExclusive?prediction<observation.upper:prediction<=observation.upper);
 const distance=prediction<observation.lower?observation.lower-prediction:Math.max(0,prediction-observation.upper);
 // Range membership is not point-error calibration. A zero lower bound makes
 // percentage error against every possible observation unbounded.
 return {status:inside?'within-reported-range':'outside-reported-range',distance,lower:observation.lower,upper:observation.upper,upperExclusive:Boolean(observation.upperExclusive),percentageError:null};
}

// Source-pinned observations from the actual downloaded Census releases. All
// QPC values are estimates; standard errors are not plant-level forecast errors.
export const QPC_SOURCE='https://www2.census.gov/programs-surveys/qpc/tables/2026/2026-qtr-table-final-q2.xlsx';
export const QPC_SHA256='72ba72754e0a6ec2f41ac3d764889ba8628884d005162cd19b1092e12f59b6fa';
export const QPC_BENCHMARKS=Object.freeze([
 ['31-33','All manufacturing',78.5,1.2,66,.9,63.4,1,'c'],
 ['3256','Soap and cleaning products',70.9,5,74,14,63.4,7,'c'],
 ['3313','Alumina and aluminum production and processing',68.5,11.3,101.1,25.9,68.5,11.3,''],
 ['3327','Machine shops; turned product; screw, nut and bolt manufacturing',81.4,2.2,57.9,3.1,64.2,4.5,'c'],
 ['3391','Medical equipment and supplies',79.4,3.4,56,5.5,53.2,7.2,'c']
].map(([naics,label,fullUtil,fullSE,hours,hoursSE,emergencyUtil,emergencySE,flag])=>Object.freeze({naics,label,fullUtil,fullSE,hours,hoursSE,emergencyUtil,emergencySE,flag,period:'2026-Q2',source:QPC_SOURCE,scope:'US QPC weighted industry estimates; 2022 NAICS; not seasonally adjusted',use:'context-only; plant operation hours are not worker hours; national emergency capacity is not guaranteed cyber recovery capacity'})));
export const ECONOMIC_SIZE_SOURCE='https://www2.census.gov/programs-surveys/economic-census/data/2022/sector00/EC2200SIZEEMPEST.zip';
export const ECONOMIC_SIZE_SHA256='ed5769c17f1b9626eb5cefaa115b38d1f8d69297a063826c5a30695fe892157b';
// EMPSZFE=001, TYPOP=00, GEO_ID=0100000US, YEAR=2022. USD thousands.
export const ECONOMIC_INDUSTRY_TOTALS=Object.freeze([
 ['31-33','All manufacturing',286626,12171365,7048663670,812731156],
 ['3256','Soap and cleaning products',2649,108203,82380047,6882355],
 ['3313','Alumina and aluminum',386,58807,51142298,4215379],
 ['3327','Machine shops and related products',22073,371460,81097215,22617541],
 ['332710','Machine shops',17163,226604,44731288,13593240],
 ['3391','Medical equipment and supplies',8949,289216,96834253,21362855]
].map(([naics,label,establishments,employees,receiptsK,payrollK])=>Object.freeze({naics,label,establishments,employees,receiptsK,payrollK,period:'2022',source:ECONOMIC_SIZE_SOURCE,scope:'US all establishments, all operation types, 2022 NAICS; totals; unflagged published values',use:'context-only; annual shipments/revenue are not physical throughput or cyber loss'})));
/**
 * 2022 Economic Census establishment size classes for NAICS 332710 Machine shops, from the same
 * pinned EC2200SIZEEMPEST extract (GEO_ID 0100000US, TYPOP 00, establishments operated the
 * entire year). USD thousands. flags: Census flag per field; 'D' = withheld to avoid disclosing
 * individual companies. Classes with a withheld establishment count cannot give an average.
 */
export const MACHINE_SHOP_SIZE_CLASSES=Object.freeze([
 ['215','5 to 9 employees',3329,3950457,1239854,22365,''],
 ['220','10 to 19 employees',2801,6906164,2178781,38126,''],
 ['225','20 to 49 employees',1992,11742552,3692923,60533,''],
 ['230','50 to 99 employees',621,8912037,2721237,42489,''],
 ['235','100 to 249 employees',256,8444517,2435296,37561,''],
 ['245','250 to 499 employees',null,1723679,430674,6864,'D']
].map(([empszfe,label,establishments,receiptsK,payrollK,employees,estabFlag])=>Object.freeze({naics:'332710',empszfe,label,establishments,receiptsK,payrollK,employees,estabFlag,period:'2022',source:ECONOMIC_SIZE_SOURCE,sha256:ECONOMIC_SIZE_SHA256,
 scope:'US establishments operated the entire year, by employment size class; class totals'})));
/** Average establishment in a size class; null when the establishment count is withheld. */
export function averageEstablishment(row){
 if(!row||!(row.establishments>0))return null;
 return {receiptsUsd:row.receiptsK*1000/row.establishments,employees:row.employees/row.establishments,payrollUsd:row.payrollK*1000/row.establishments};
}
export const ECONOMIC_MANUFACTURING_SOURCE='https://www2.census.gov/programs-surveys/economic-census/data/2022/sector31/EC2231BASIC.zip';
export const ECONOMIC_MANUFACTURING_SHA256='eb1fd1a27a54550cffdaa1c19a97f2807547a47d15ed8c63ee14e97f04dbca0b';
/**
 * 2022 Economic Census, manufacturing industry statistics (EC2231BASIC), NAICS 332710, US.
 * productionWorkers: production workers for the pay period including March 12 (EMPQ1PW);
 * productionHoursK: production worker annual hours, thousands (HOURS); productionWagesK:
 * production worker annual wages, USD thousands (PAYANPW); materialsK: total cost of materials
 * (CSTMTOT). No flags on these cells. Table notes: https://data.census.gov/table/ECNBASIC2022.EC2231BASIC
 */
export const MACHINE_SHOP_MANUFACTURING_2022=Object.freeze({naics:'332710',period:'2022',source:ECONOMIC_MANUFACTURING_SOURCE,sha256:ECONOMIC_MANUFACTURING_SHA256,
 establishments:17163,employees:226604,receiptsK:44731288,payrollK:13593240,productionWorkers:175526,productionHoursK:334332,productionWagesK:9492843,materialsK:16355367,
 derived:Object.freeze({productionWorkerShare:175526/226604,hoursPerProductionWorker:334332000/175526,productionWagePerHourUsd:9492843/334332,materialsShareOfReceipts:16355367/44731288}),
 limits:'Production worker count is the March 12 pay period, total employment is the annual figure; the share mixes the two. Industry-wide ratios applied to every size class.'});
export function economicIndustryRatios(row){if(!row||row.establishments<=0||row.employees<=0)return null;return {employeesPerEstablishment:row.employees/row.establishments,annualReceiptsPerEstablishmentUsd:row.receiptsK*1000/row.establishments,annualPayrollPerEmployeeUsd:row.payrollK*1000/row.employees};}
