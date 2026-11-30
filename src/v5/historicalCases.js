/**
 * Publicly documented cyber disruption cases. These facts contextualize a
 * separate, fictional IRMA plant calculation. They do not supply plant rates,
 * margins, cyber reachability, or a counterfactual detection benefit.
 * Company-wide observations must never be scored against a single bottleneck.
 */
/** Disclosed model limitation (audit 03 section 7 item 7). Remove only when the
 * engine has a reviewed lost-contribution mechanism beyond saturation. */
export const PERMANENT_LOSS_LIMITATION='IRMA has no mechanism for permanently lost demand except a saturated plant: lost output is assumed to be made up later with spare capacity. Real incidents often lose some sales for good (Merck 2017, MKS 2023, Brunswick 2023), so IRMA leans toward treating losses as timing shifts.';
export const HISTORICAL_CASES = Object.freeze([
 {
  id:'boston-scientific-2026',role:'development',name:'Boston Scientific',year:2026,
  short:'Medical-device manufacturing and fulfillment',
  incidentDate:'2026-08-25',pathId:'IT_ONLY',
  replay:{checkpointDate:'2026-09-09',checkpointLabel:'Company-wide operations restored',alternateShare:0,assumption:'Public restoration checkpoint informs a staged local replay. The September 9 date comes from trade press reporting a company website statement; the company page now carries later text, and the 10-Q says only that operations were fully restored. Some facilities resumed earlier; the local production fractions and shipping hold are assumptions.',source:'https://www.medtechdive.com/news/boston-scientific-fully-restores-operations-after-cyberattack/830182/',sourceType:'trade-press',accessed:'2026-11-28'},
  reportedCards:[
   {label:'Gross margin, abnormal production variances',value:1.7,unit:'percentage-points',display:'(1.7) pts',basis:'Q3 gross margin bridge line "Abnormal production variances from cybersecurity incident"; idle production time. Margin effect, not lost revenue',period:'2026-Q3',scope:'company-wide',metric:'gross-margin-abnormal-production-variances',url:'https://www.sec.gov/Archives/edgar/data/885725/000088572526000070/bsx-20260930.htm',sourceType:'sec-10-q',quoteLocation:'Form 10-Q Q3 2026, Part I Item 2 MD&A, Gross Profit margin bridge: "Abnormal production variances from cybersecurity incident (1.7)%"',accessed:'2026-11-28'},
   {label:'Revenue impact',value:150000000,unit:'USD',display:'~$150M',basis:'CFO estimate of Q3 sales headwind on the Oct 28, 2026 earnings call; not total incident cost. The written 10-Q, earnings release and highlights deck do not state this figure',period:'2026-Q3',scope:'company-wide',metric:'revenue-headwind',url:'https://event.choruscall.com/mediaframe/webcast.html?webcastid=9LDIRx3t',sourceType:'issuer-earnings-call',quoteLocation:'CFO prepared remarks, Q3 2026 earnings call webcast, Oct 28 2026',corroboration:'https://www.mddionline.com/business/boston-scientific-slashes-outlook-cyber-hangover-meets-ep-watchman-slump',accessed:'2026-11-28'},
   {label:'Adjusted earnings impact',value:0.07,unit:'USD/share',display:'$0.07/share',basis:'CFO estimate of Q3 adjusted EPS reduction on the Oct 28, 2026 earnings call; not stated in the written filings',period:'2026-Q3',scope:'company-wide',metric:'adjusted-eps-reduction',url:'https://event.choruscall.com/mediaframe/webcast.html?webcastid=9LDIRx3t',sourceType:'issuer-earnings-call',quoteLocation:'CFO prepared remarks, Q3 2026 earnings call webcast, Oct 28 2026',corroboration:'https://www.mddionline.com/business/boston-scientific-slashes-outlook-cyber-hangover-meets-ep-watchman-slump',accessed:'2026-11-28'},
   {label:'Order recovery',value:null,unit:'status',display:'Backlog remained',basis:'Sep 8 8-K: major distribution centers shipping at or above normal levels while the company works to fulfill orders and reduce remaining backlogs',period:'2026-09-07',scope:'company-wide',metric:'backlog-status',url:'https://www.sec.gov/Archives/edgar/data/885725/000088572526000059/bsx-20260907.htm',sourceType:'sec-8-k',quoteLocation:'Form 8-K filed Sep 8 2026, Item 1.05: "fulfill customer orders and reduce remaining backlogs"',accessed:'2026-11-28'},
  ],
  compare:Object.freeze({
   reach:{text:'Manufacturing, fulfillment and shipping, company-wide',url:'https://www.sec.gov/Archives/edgar/data/885725/000088572526000070/bsx-20260930.htm'},
   orders:{text:'Backlog still being worked down while shipping ran at or above normal',url:'https://www.sec.gov/Archives/edgar/data/885725/000088572526000059/bsx-20260907.htm'},
   sales:{metric:'revenue-headwind',suffix:'Q3 revenue impact; the 10-Q says not all of it may be recovered'},
   cost:{metric:'gross-margin-abnormal-production-variances',suffix:'Q3 gross margin from idle production'}
  }),
  impact:'An IT environment incident interrupted manufacturing, order fulfillment and shipping across the company. Electronic orders continued entering a queue.',
  boundary:'Independent forensic investigation found no evidence of compromise in SCADA environments. An OT controller compromise is not a reported fact.',
  flow:[
   {title:'IT access',detail:'Network access disruption involving certain on-premises IT systems'},
   {title:'Production capacity',detail:'Manufacturing and some related operations interrupted; not established as PLC compromise'},
   {title:'Orders & shipping',detail:'Fulfillment and shipments disrupted while customer demand continued'},
   {title:'Restoration',detail:'Operations fully restored within weeks; remaining backlogs worked down while shipping ran at or above normal'}
  ],
  observed:[
   {label:'Incident identified',value:'August 25, 2026',basis:'10-Q risk factor: "On August 25, 2026, we identified a cybersecurity incident"',url:'https://www.sec.gov/Archives/edgar/data/885725/000088572526000070/bsx-20260930.htm'},
   {label:'Manufacturing, fulfillment and shipping restored',value:'September 9, 2026',basis:'Trade press report of a company website statement; the company page has since been replaced. The 10-Q confirms full restoration without a date',url:'https://www.medtechdive.com/news/boston-scientific-fully-restores-operations-after-cyberattack/830182/'},
   {label:'Backlog while operations ramped',value:'Remaining backlogs being reduced',basis:'Sep 8 8-K, Item 1.05; company archive of Sep 5 states the same',url:'https://www.sec.gov/Archives/edgar/data/885725/000088572526000059/bsx-20260907.htm'},
   {label:'Q3 gross margin effect of idle production',value:'(1.7) percentage points',basis:'10-Q margin bridge: abnormal production variances from the incident; nine-month effect (0.5) points',url:'https://www.sec.gov/Archives/edgar/data/885725/000088572526000070/bsx-20260930.htm'},
   {label:'Revenue recovery',value:'May not be complete',basis:'10-Q risk factor: operations fully restored, but the company may not recover all of the revenue impacted',url:'https://www.sec.gov/Archives/edgar/data/885725/000088572526000070/bsx-20260930.htm'}
  ],
  source:'https://www.sec.gov/Archives/edgar/data/885725/000088572526000070/bsx-20260930.htm',
  observationScope:'company-wide',observationMetric:'manufacturing-and-fulfillment-restoration',
  validationNote:'Public filings describe material Q3 disruption and idle-production costs but do not disclose the plant-level throughput, mix, crew rates, shipping dates and cost allocations needed to benchmark this reference bottleneck.'+' '+PERMANENT_LOSS_LIMITATION
 },
 {
  id:'clorox-2023',role:'development',name:'Clorox',year:2023,short:'Consumer-products manufacturing and distribution',
  incidentDate:'2023-08-11',pathId:'IT_ONLY',
  replay:{checkpointDate:'2023-09-18',checkpointLabel:'Most manufacturing sites had resumed production',alternateShare:50,assumption:'September 18 is a reported most-sites restart checkpoint; local staged output and subsequent full return are separate replay assumptions.',source:'https://www.sec.gov/Archives/edgar/data/21076/000120677423001133/clx4242401-8k.htm'},
  reportedCards:[
   {label:'Production restart checkpoint',value:38,unit:'calendar-days',display:'38 days',basis:'Aug 11 onset to Sep 18 disclosure of restart at most sites; not full recovery',period:'2023-08-11/2023-09-18',scope:'company-wide',metric:'onset-to-most-sites-restart-report',url:'https://www.sec.gov/Archives/edgar/data/21076/000120677423001133/clx4242401-8k.htm'},
   {label:'Incident-related expenses',value:24000000,unit:'USD',display:'~$24M',basis:'Fiscal Q1 FY2024 incremental expenses; not total lost sales',period:'2023-07/2023-09',scope:'company-wide',metric:'incremental-incident-expenses',url:'https://www.sec.gov/Archives/edgar/data/21076/000002107623000048/clx-20230930.htm',sourceType:'sec-10-q',quoteLocation:'Form 10-Q Q1 FY2024, Notes to Condensed Consolidated Financial Statements, cyberattack note: incremental expenses of approximately $24 (USD millions)',accessed:'2026-11-28'},
   {label:'Organic sales decline',value:18,unit:'percent',display:'18%',basis:'FY2024 first-quarter organic sales decline attributed to disruption by management',period:'2023-07/2023-09',scope:'company-wide',metric:'organic-sales-decline',url:'https://www.sec.gov/Archives/edgar/data/21076/000155278124000563/e24323_clx-def14a.htm'},
   {label:'Full-year net incident expense',value:29000000,unit:'USD',display:'~$29M',basis:'FY2024 net of insurance recoveries; includes Q1, do not add',period:'FY2024',scope:'company-wide',metric:'net-incident-expenses',url:'https://www.sec.gov/Archives/edgar/data/21076/000155278125000311/e25287_clx-def14a.htm'}
  ],
  compare:Object.freeze({
   reach:{text:'Order processing, operations and product availability, company-wide',url:'https://www.sec.gov/Archives/edgar/data/21076/000002107624000030/clx-20240630.htm'},
   orders:{text:'Orders processed by hand at reduced throughput, with significant delays',url:'https://www.sec.gov/Archives/edgar/data/21076/000120677423001133/clx4242401-8k.htm'},
   sales:{metric:'organic-sales-decline',suffix:'first-quarter organic sales decline'},
   cost:{metric:'incremental-incident-expenses',suffix:'incident expenses in the first quarter'}
  }),
  impact:'IT system disruption affected order processing, operations and product availability. Manual ordering continued at reduced throughput.',
  boundary:'A disrupted order-management dependency does not establish direct adversary control of production equipment.',
  flow:[
   {title:'IT disruption',detail:'Unauthorized activity led to IT systems being taken offline'},
   {title:'Order processing',detail:'Manual processing and significant order delays'},
   {title:'Product availability',detail:'Product outages and disrupted fulfillment'},
   {title:'Transition back',detail:'Most manufacturing sites had resumed by September 18; transition toward automated ordering was expected the week of September 25'}
  ],
  observed:[
   {label:'Cyber incident disclosed',value:'August 14, 2023',basis:'Company disclosure',url:'https://www.sec.gov/Archives/edgar/data/21076/000002107624000030/clx-20240630.htm'},
   {label:'Most manufacturing sites resumed',value:'By September 18, 2023',basis:'Reported checkpoint; not full normalized operations',url:'https://www.sec.gov/Archives/edgar/data/21076/000120677423001133/clx4242401-8k.htm'},
   {label:'Q1 incremental incident expense',value:'About $24 million',basis:'Company-wide consulting, investigation and operating costs; not lost sales',url:'https://www.sec.gov/Archives/edgar/data/21076/000002107623000048/clx-20230930.htm'}
  ],
  source:'https://www.sec.gov/Archives/edgar/data/21076/000002107624000030/clx-20240630.htm',
  observationScope:'company-wide',observationMetric:'partial-order-processing-restoration',
  validationNote:'Reported expenses combine corporate and operational categories. A single hypothetical plant\'s partial operating subtotal is not the same metric.'+' '+PERMANENT_LOSS_LIMITATION
 },
 {
  id:'norsk-hydro-2019',role:'development',name:'Norsk Hydro',year:2019,short:'Aluminum production and extrusion',
  incidentDate:'2019-03-19',pathId:'IT_ONLY',
  replay:{checkpointDate:'2019-03-26',checkpointLabel:'Three extrusion business units reported 70–80% output',alternateShare:75,assumption:'March 26 is a partial-output checkpoint; subsequent reported output measurements shape a staged replay. Local full return is assumed, not reported.',source:'https://www.hydro.com/en/global/media/news/2019/update-on-cyber-attack-march-26/'},
  reportedCards:[
   {label:'Partial recovery checkpoint',value:7,unit:'calendar-days',display:'7 days',basis:'Mar 19 attack to Mar 26 production update; not full restoration',period:'2019-03-19/2019-03-26',scope:'company-wide',metric:'onset-to-partial-output-report',url:'https://www.hydro.com/en/global/media/news/2019/update-on-cyber-attack-march-26/'},
   {label:'Estimated incident cost',value:800000000,unit:'NOK',display:'~NOK 800M',basis:'Company-wide estimated total cost in updated account',period:'2019 incident',scope:'company-wide',metric:'total-incident-cost',url:'https://www.hydro.com/en/global/media/on-the-agenda/cyber-attack/'},
   {label:'Extrusion output at checkpoint',value:null,lower:70,upper:80,unit:'percent',display:'70–80%',basis:'Three extrusion business units only; Building Systems almost stopped',period:'2019-03-26',scope:'three-extrusion-business-units',metric:'production-rate',url:'https://www.hydro.com/en/global/media/news/2019/update-on-cyber-attack-march-26/'},
   {label:'Continuity',value:null,unit:'status',display:'Manual operation',basis:'Other business areas used manual workarounds; impacts differed',period:'2019 incident',scope:'selected-business-areas',metric:'continuity-status',url:'https://www.hydro.com/en/global/media/on-the-agenda/cyber-attack/'},
   {label:'First-quarter financial impact',value:null,lower:300000000,upper:350000000,unit:'NOK',display:'NOK 300–350M',basis:'Q1 2019 impact in the Q1 report (Jun 5 2019 issue). Supersedes the NOK 400–450M Apr 30 operational estimate. Part of the ~NOK 800M total, do not add',period:'2019-Q1',scope:'company-wide',metric:'quarter-incident-financial-impact',url:'https://hydro.com/globalassets/06-investors/reports-and-presentations/quarterly-reports/2019/q1nv64jz/report-q1-2019.pdf',sourceType:'issuer-quarterly-report',quoteLocation:'Hydro Q1 2019 report, Cyber attack section (p.4) and outlook (p.9)',accessed:'2026-11-28'}
  ],
  compare:Object.freeze({
   reach:{text:'Global IT; Extruded Solutions hit hardest, other areas ran by hand',url:'https://www.hydro.com/en/global/media/on-the-agenda/cyber-attack/'},
   orders:{text:'Other business areas kept near-normal output with manual procedures',url:'https://www.hydro.com/en/global/media/on-the-agenda/cyber-attack/'},
   sales:null,
   cost:{metric:'total-incident-cost',suffix:'estimated company-wide cost'}
  }),
  impact:'A global cyberattack caused significant disruption in Extruded Solutions while other areas used labor-intensive manual procedures to maintain production.',
  boundary:'The extent of plant disruption varied by business area; do not assign all global losses to a single factory.',
  flow:[
   {title:'Global IT attack',detail:'Widespread IT-system impacts starting March 19, 2019'},
   {title:'Operational workaround',detail:'Other business areas maintained near-normal production with labor-intensive manual procedures'},
   {title:'Extrusion disruption',detail:'Extruded Solutions faced the largest operational and financial challenges'},
   {title:'Cost scope',detail:'Approximately NOK 800 million estimated company-wide incident cost'}
  ],
  observed:[
   {label:'Incident identified',value:'March 19, 2019',basis:'Company report',url:'https://www.hydro.com/en/global/media/on-the-agenda/cyber-attack/'},
   {label:'Output at March 26 checkpoint',value:'70–80%',basis:'Three extrusion business units; Building Systems remained nearly stopped',url:'https://www.hydro.com/en/global/media/news/2019/update-on-cyber-attack-march-26/'},
   {label:'Estimated total company cost',value:'About NOK 800 million',basis:'Company-wide estimate in updated account; not one plant',url:'https://www.hydro.com/en/global/media/on-the-agenda/cyber-attack/'}
  ],
  source:'https://www.hydro.com/en/global/media/on-the-agenda/cyber-attack/',
  observationScope:'company-wide',observationMetric:'total-incident-cost',
  validationNote:'The reported company-wide total is not comparable to IRMA\'s selected-machine idle labor and partial operating subtotal.'+' '+PERMANENT_LOSS_LIMITATION
 }
]);
/**
 * Development cases: used to design replay curves or to anchor defaults
 * (claim B3). They may be displayed as labeled demonstrations but can never
 * enter a scored holdout ledger. Fairlife 2026 has no case card here; it is
 * listed because claim B3 used it as a design anchor.
 */
export const DEVELOPMENT_CASE_IDS=Object.freeze(['boston-scientific-2026','clorox-2023','norsk-hydro-2019','fairlife-2026']);
export const DEVELOPMENT_CASES=Object.freeze([
 ...HISTORICAL_CASES.map(c=>Object.freeze({id:c.id,role:c.role,reason:'Replay curve drawn through this case\'s reported checkpoints (leakage L1)'+(c.id==='boston-scientific-2026'?'; claim B3 default anchor (L2)':'')})),
 Object.freeze({id:'fairlife-2026',role:'development',reason:'Claim B3 default anchor (L2): about 11 days of suspended US production'})
]);
export function isDevelopmentCase(id){return DEVELOPMENT_CASE_IDS.includes(String(id??'').toLowerCase());}
export function historicalCaseById(id){return HISTORICAL_CASES.find(c=>c.id===id)??null;}

/**
 * Screening check only, never an accuracy certification. Input units,
 * observation scope, endpoint definitions and provenance must match before
 * computing absolute percentage error. A threshold is not empirical MOE.
 */
export function scoreComparableBenchmark({modeled,observed,modelScope,observationScope,modelMetric,observationMetric,tolerance=0.25}){
 if(modelScope!==observationScope||modelMetric!==observationMetric||
    !modelScope||!modelMetric)return {status:'not-comparable',reason:'Different plant/company scope or measurement endpoint'};
 if(!Number.isFinite(modeled)||!Number.isFinite(observed)||observed<=0||
    !Number.isFinite(tolerance)||tolerance<=0||tolerance>=1)
  return {status:'insufficient-data',reason:'A positive observed value and a measured, matching model value are required'};
 const absolutePercentageError=Math.abs(modeled-observed)/observed;
 return {status:absolutePercentageError<=tolerance?'within-screening-tolerance':'outside-screening-tolerance',
  absolutePercentageError,tolerance,reason:'Retrospective screening only; independent holdout validation remains required'};
}

/** Date-only public checkpoint windows, never measured scheduled downtime. */
export function caseReplayWindow(study){
 if(!study?.replay)return null;
 const start=Date.parse(study.incidentDate+'T00:00:00Z'),end=Date.parse(study.replay.checkpointDate+'T00:00:00Z');
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return null;
 const hours=(end-start)/3600000;
 return {hours,days:hours/24,alternateShare:study.replay.alternateShare,checkpointLabel:study.replay.checkpointLabel,source:study.replay.source,assumption:study.replay.assumption};
}

/** Executive view: three distinct, relevant observations; other facts remain
 * in evidence. Selection does not change or aggregate corporate accounting. */
const HEADLINE_METRICS={
 'boston-scientific-2026':['gross-margin-abnormal-production-variances','revenue-headwind','backlog-status'],
 'clorox-2023':['onset-to-most-sites-restart-report','incremental-incident-expenses','organic-sales-decline'],
 'norsk-hydro-2019':['onset-to-partial-output-report','total-incident-cost','production-rate']
};
const HEADLINE_NOTES={
 'gross-margin-abnormal-production-variances':'Q3 gross margin, idle production',
 'revenue-headwind':'Q3 revenue impact, not total cost',
 'backlog-status':'Sep 8 8-K, while operations ramped',
 'onset-to-most-sites-restart-report':'Most sites restarted; not full recovery',
 'incremental-incident-expenses':'Q1 incremental expenses',
 'organic-sales-decline':'Q1 year-over-year organic sales',
 'onset-to-partial-output-report':'First-week partial recovery checkpoint',
 'total-incident-cost':'Estimated company-wide cost',
 'production-rate':'Three extrusion business units'
};
/**
 * Rows for the side-by-side "case vs your plant" view. Documented side only; every row is a
 * reported fact already in the case record, with its source. Rows a case does not report are null.
 */
export function caseComparison(study){
 const cmp=study?.compare;if(!cmp)return null;
 const card=m=>study.reportedCards.find(r=>r.metric===m)??null;
 const fact=x=>{if(!x)return null;if(x.metric){const r=card(x.metric);return r?{text:r.display+' '+x.suffix,url:r.url}:null;}return x;};
 const w=caseReplayWindow(study);
 return {
  reach:fact(cmp.reach),
  recovery:w?{text:Math.round(w.days)+' days until '+w.checkpointLabel.charAt(0).toLowerCase()+w.checkpointLabel.slice(1),url:w.source}:null,
  orders:fact(cmp.orders),sales:fact(cmp.sales),cost:fact(cmp.cost)
 };
}

export function historicalHeadlineCards(study){
 return (HEADLINE_METRICS[study?.id]??[]).flatMap(metric=>{
  const fact=study.reportedCards.find(r=>r.metric===metric);
  return fact?[{...fact,headlineNote:HEADLINE_NOTES[metric]}]:[];
 });
}
