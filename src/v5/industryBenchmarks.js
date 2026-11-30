/**
 * Source-pinned benchmark snapshot. National estimates, not measured plant rates.
 * Keep the observation, release vintage and scope distinct from model assumptions.
 */
export const INDUSTRY_BENCHMARKS=Object.freeze({
 manufacturingLabor:Object.freeze({metric:'employer-compensation',scope:'US private manufacturing workers',period:'2026-Q2',currency:'USD',unit:'per-employee-hour',wages:32.50,benefits:16.12,total:48.62,source:'https://www.bls.gov/charts/employer-costs-for-employee-compensation/costs-by-industry.htm',retrieved:'2026-11-24'}),
 // Benefit components, same BLS ECEC June 2026 release, Table 6 (private industry, manufacturing,
 // all establishment sizes), cost per hour worked. Read 2026-11-28.
 manufacturingBenefitComponents:Object.freeze({period:'2026-Q2',paidLeave:3.64,supplementalPay:2.62,insurance:4.72,retirement:1.60,legallyRequired:3.53,total:48.62,wages:32.50,
  source:'https://www.bls.gov/news.release/ecec.t06.htm',retrieved:'2026-11-28',
  use:'Legally required benefits (Social Security and Medicare, unemployment insurance, workers compensation) are the benefits that scale with hours paid; insurance, retirement and paid leave do not scale with overtime hours. Unemployment insurance is capped per worker, so this slightly overstates the variable share.'}),
 capacityUtilization:Object.freeze({metric:'capacity-utilization',scope:'US manufacturing aggregate',period:'2026-10',value:76,unit:'percent',release:'2026-11-17',source:'https://www.federalreserve.gov/releases/g17/20261117/default.htm',retrieved:'2026-11-24',use:'context-only; aggregate utilization is not qualified spare capacity'})
});
export const BENCHMARK_SOURCES=Object.freeze([
 {name:'Census Quarterly Survey of Plant Capacity Utilization',url:'https://www.census.gov/data/tables/2026/econ/qpc/qpc-quarterly-tables.html',status:'cataloged; extract industry-level work patterns and utilization before use'},
 {name:'2022 Economic Census',url:'https://www.census.gov/programs-surveys/economic-census.html',status:'cataloged; extract NAICS establishment counts, shipments, payroll and employment before use'}
]);
export const MANUFACTURING_SIZE_COMPENSATION=Object.freeze({
 small:Object.freeze({workers:'1–49',wages:27.64,benefits:10.38,total:38.02}),
 medium:Object.freeze({workers:'100–499',wages:30.33,benefits:14.86,total:45.19}),
 large:Object.freeze({workers:'500+',wages:39.55,benefits:23.20,total:62.76}),
});
export const SIZE_COMPENSATION_SOURCE=Object.freeze({source:'https://www.bls.gov/news.release/ecec.t06.htm',period:'2026-Q2',scope:'US private manufacturing establishment-size groups',unit:'USD per employee-hour',retrieved:'2026-11-24',basis:'Published total used; independent rounding may differ by cent from components.'});
export function benchmarkCrewRate(crew,cohort='all'){
 if(!Number.isInteger(crew)||crew<0||crew>100000)return null;
 const rate=cohort==='all'?INDUSTRY_BENCHMARKS.manufacturingLabor.total:MANUFACTURING_SIZE_COMPENSATION[cohort]?.total;
 if(!Number.isFinite(rate))return null;
 return Math.round(crew*rate*100)/100;
}
/** Peak incremental unshipped demand converted to nominal sales value.
 * Not actual quarterly revenue headwind, permanent loss, or booked sales. */
export function delayedShipmentValue({fulfillment,unitsPerOrder,orderValue}){
 if(!fulfillment||![fulfillment.peakIncrementalUnshipped,unitsPerOrder,orderValue].every(n=>Number.isFinite(n)&&n>=0)||unitsPerOrder<=0||orderValue<=0)return null;
 return Math.round(fulfillment.peakIncrementalUnshipped/unitsPerOrder*orderValue*100)/100;
}

// Exact declared rates from the existing, hash-verified November 22 backend export.
// F1 and F2 already exist in the 22-row native evidence claim registry. Claim
// means are conditional context only; they are never inserted in expense totals.
export const NATIVE_RATE_SNAPSHOT=Object.freeze({
 sourceZipSha256:'a5dec82f591bf677bb176f1736d567bc63bf6d3ef181e39068b1d65493039f67',sourceEntry:'IRMA_V5/v5_rates.json',vintage:'2026-11-22',
 cncOperatorLoaded:38.65,cncOperatorOvertime:51.58,restartTechnician:44.80,itRestoration:65.52,
 scope:'US NAICS 332700 machine-shop occupational wage estimates with manufacturing benefit loading, native F1',
 source:'https://data.bls.gov/oes/',
 insuredClaims:Object.freeze({forensicsUnder50m:41000,legalUnder50m:19000,manufacturingSmeForensics:71000,manufacturingSmeLegal:22000,manufacturingSmeRansomwareForensics:101000,scope:'NetDiligence 2020–2024 insured claims reporting the component; not an individual forecast or additive bill',claimId:'F2',source:'https://netdiligence.com/wp-content/uploads/2025/12/NetDiligence-Cyber-Claims-Study-2025-Manufacturing-Insights-Report.pdf'})
});
export function cncIdleRate(crew){return Number.isInteger(crew)&&crew>0?Math.round(crew*NATIVE_RATE_SNAPSHOT.cncOperatorLoaded*100)/100:null;}
/** Match only exact selectable benchmark rates. Never infer headcount from an
 * arbitrary operator-entered dollar rate. Extra capacity is assumed staffed
 * at overtime-equivalent rates; no automatic cyber response costs. */
export function catchupRateForIdle(idle){
 if(!Number.isFinite(idle)||idle<0)return null;
 for(const [cohort,crew] of [['small',2],['medium',5],['large',20],['all',2],['all',5],['all',20]]){
  if(Math.abs(benchmarkCrewRate(crew,cohort)-idle)>.001)continue;
  const rate=cohort==='all'?INDUSTRY_BENCHMARKS.manufacturingLabor:MANUFACTURING_SIZE_COMPENSATION[cohort];
  return {crew,rate:Math.round(crew*(Math.round(rate.total*100)+.5*Math.round(rate.wages*100)))/100,source:cohort==='all'?INDUSTRY_BENCHMARKS.manufacturingLabor.source:SIZE_COMPENSATION_SOURCE.source,basis:'Assumed same crew, employer total plus 0.5 × wage; overtime-equivalent cost per extra staffed capacity-hour'};
 }
 for(const crew of [2,5,20])if(Math.abs(cncIdleRate(crew)-idle)<.001)return {crew,rate:Math.round(crew*NATIVE_RATE_SNAPSHOT.cncOperatorOvertime*100)/100,source:NATIVE_RATE_SNAPSHOT.source,basis:'Native F1 CNC operator loaded overtime benchmark × assumed affected crew'};
 return null;
}
/** Variable-benefit share of wages: BLS ECEC legally required benefits / wages, manufacturing, June 2026. */
export const OVERTIME_VARIABLE_BENEFIT_SHARE=INDUSTRY_BENCHMARKS.manufacturingBenefitComponents.legallyRequired/INDUSTRY_BENCHMARKS.manufacturingBenefitComponents.wages;
/**
 * Overtime cost per crew-hour for any entered idle crew rate (owner decision B, 2026-11-28):
 * time and a half on the wage plus only the benefits that scale with hours paid.
 *   wage     = idle x BLS wage share of total compensation (32.50 / 48.62)
 *   overtime = 1.5 x wage x (1 + legally required benefits / wages)   (3.53 / 32.50 = 10.9%)
 * Insurance, retirement and paid leave are paid per worker, not per overtime hour, so they are
 * not loaded onto overtime. Rises strictly with the rate.
 * @param {number|null} idle Crew cost per scheduled hour (wages plus all benefits).
 * @returns {{rate:number,wageShare:number,variableBenefitShare:number,source:string,basis:string}|null} */
export function overtimeRateForIdle(idle){
 if(typeof idle!=='number'||!Number.isFinite(idle)||idle<0)return null;
 const b=INDUSTRY_BENCHMARKS.manufacturingLabor;
 const wageShare=b.wages/b.total;
 const v=OVERTIME_VARIABLE_BENEFIT_SHARE;
 return {rate:Math.round(idle*wageShare*1.5*(1+v)*100)/100,wageShare:Math.round(wageShare*10000)/10000,variableBenefitShare:Math.round(v*10000)/10000,source:INDUSTRY_BENCHMARKS.manufacturingBenefitComponents.source,
  basis:'1.5 x the wage share of the crew rate ('+Math.round(wageShare*1000)/10+'% of total compensation) plus legally required benefits on it ('+Math.round(v*1000)/10+'% of wages), BLS ECEC '+b.period+'; insurance, retirement and paid leave are not charged on overtime hours'};
}

/**
 * Outside incident response (forensics) and legal guidance benchmark by annual revenue band
 * (docs/design/TRUE_COST_SPEC.md section 1.3). Insured-claim averages per claim reporting the
 * component, not a quote; averages are pulled up by a few large claims. Same value for the
 * typical and the bad case: no source ties response fees to outage length. A presenter quote
 * replaces the benchmark; it is never added to it.
 */
export const RESPONSE_COST_BENCHMARKS=Object.freeze([
 Object.freeze({id:'nano',label:'companies under $50M revenue',maxRevenueUsd:50e6,forensicsUsd:NATIVE_RATE_SNAPSHOT.insuredClaims.forensicsUnder50m,legalUsd:NATIVE_RATE_SNAPSHOT.insuredClaims.legalUnder50m,
  source:'https://risc.nlc.org/wp-content/uploads/2025/09/NetDiligence-Cyber-Claims-Study-2025-Report-.pdf',year:2025,
  population:'NetDiligence Cyber Claims Study 2025, nano-revenue (under $50M) companies, mean per claim reporting the component, claims 2020 to 2024'}),
 Object.freeze({id:'sme',label:'manufacturers with $50M to $2B revenue',maxRevenueUsd:2e9,forensicsUsd:NATIVE_RATE_SNAPSHOT.insuredClaims.manufacturingSmeForensics,legalUsd:NATIVE_RATE_SNAPSHOT.insuredClaims.manufacturingSmeLegal,
  source:NATIVE_RATE_SNAPSHOT.insuredClaims.source,year:2025,
  population:'NetDiligence 2025 Manufacturing Insights, manufacturing SMEs (under $2B revenue), Table 1, page 12, claims 2020 to 2024'})
]);
/** Context only, never used in a total: NetDiligence 2025 manufacturing ransomware-claim forensics mean (page 19). */
export const RANSOMWARE_FORENSICS_CONTEXT_USD=NATIVE_RATE_SNAPSHOT.insuredClaims.manufacturingSmeRansomwareForensics;
/** Context only: NetDiligence 2025 manufacturing SME average incident cost. Never added. */
export const NETDILIGENCE_MANUFACTURING_SME_INCIDENT_USD=395000;

/**
 * Annual revenue from the plant inputs: orders a day x order value x working days a week x 52.
 * Null when order value is not entered.
 */
export function annualRevenueUsd(plant){
 const orders=Number(plant?.orders),value=Number(plant?.orderValue);
 const days=Number(String(plant?.calendar??'').split(':')[0]);
 if(!(orders>=0)||!(value>0)||!Number.isInteger(days)||days<1)return null;
 return orders*value*days*52;
}

/** Benchmark row for a revenue: null revenue (order value missing) uses the smallest band; over $2B has none. */
export function responseBenchmarkForRevenue(revenue){
 if(revenue===null||revenue===undefined)return {...RESPONSE_COST_BENCHMARKS[0],revenueUnknown:true};
 if(revenue<RESPONSE_COST_BENCHMARKS[0].maxRevenueUsd)return {...RESPONSE_COST_BENCHMARKS[0],revenueUnknown:false};
 if(revenue<=RESPONSE_COST_BENCHMARKS[1].maxRevenueUsd)return {...RESPONSE_COST_BENCHMARKS[1],revenueUnknown:false};
 return null;
}

/**
 * Cost of one catch-up unit, for display and checks only (no decision is made from it; owner
 * decision A, 2026-11-28, "show both paths"): an entered cost per catch-up day / catch-up units a
 * day, else the overtime crew-hour rate / units per full-plant hour.
 * @returns {number|null}
 */
export function catchupCostPerUnit({idle,recoveryDayCost=0,capacity,shiftHours,headroomUnits}){
 if(recoveryDayCost>0)return headroomUnits>0?recoveryDayCost/headroomUnits:null;
 const ot=overtimeRateForIdle(idle);
 return ot&&capacity>0&&shiftHours>0?ot.rate*shiftHours/capacity:null;
}
