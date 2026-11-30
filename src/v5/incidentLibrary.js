/**
 * Evidence-led incident narratives, not six independently calibrated simulations.
 * The numerical Foundry engine presently supports five generalized paths.
 * Multiple researched mechanisms can map to the SAME reference path; never
 * represent the resulting costs as empirical outcomes for that mechanism.
 *
 * The source documents describe ATT&CK mechanisms and NIST response practices.
 * They do NOT establish site reachability, likelihood, duration or dollar loss.
 */
export const EVIDENCE_SOURCES = Object.freeze({
  mitre_phishing: {publisher:'MITRE ATT&CK Enterprise',title:'Phishing (T1566)',url:'https://attack.mitre.org/techniques/T1566/',kind:'observed-technique'},
  mitre_enterprise_identity: {publisher:'MITRE ATT&CK Enterprise',title:'Valid Accounts (T1078)',url:'https://attack.mitre.org/techniques/T1078/',kind:'observed-technique'},
  mitre_ransomware: {publisher:'MITRE ATT&CK Enterprise',title:'Data Encrypted for Impact (T1486)',url:'https://attack.mitre.org/techniques/T1486/',kind:'observed-technique'},
  mitre_remote: {publisher:'MITRE ATT&CK for ICS',title:'External Remote Services (T0822)',url:'https://attack.mitre.org/techniques/T0822/',kind:'observed-technique'},
  mitre_identity: {publisher:'MITRE ATT&CK for ICS',title:'Valid Accounts (T0859)',url:'https://attack.mitre.org/techniques/T0859/',kind:'observed-technique'},
  mitre_program: {publisher:'MITRE ATT&CK for ICS',title:'Program Download (T0843)',url:'https://attack.mitre.org/techniques/T0843/',kind:'observed-technique'},
  mitre_usb: {publisher:'MITRE ATT&CK for ICS',title:'Replication Through Removable Media (T0847)',url:'https://attack.mitre.org/techniques/T0847/',kind:'observed-technique'},
  nist_integrity: {publisher:'NIST NCCoE',title:'SP 1800-10: Protecting Information and System Integrity in ICS',url:'https://csrc.nist.gov/pubs/sp/1800/10/final',kind:'laboratory-reference'},
  nist_recovery: {publisher:'NIST NCCoE',title:'SP 1800-41: Responding to and Recovering from a Cyber Attack (initial public draft)',url:'https://csrc.nist.gov/pubs/sp/1800/41/ipd',kind:'guidance-draft'},
  clorox_sec: {publisher:'The Clorox Company / SEC',title:'2023 cyberattack business interruption, disclosed in periodic filing',url:'https://www.sec.gov/Archives/edgar/data/21076/000002107624000010/clx-20231231.htm',kind:'reported-company-incident'},
  fairlife_sec_2026: {publisher:'The Coca-Cola Company / SEC',title:'Form 8-K July 16, 2026: ransomware event suspended fairlife U.S. production',url:'https://www.sec.gov/Archives/edgar/data/21344/000162828026048466/ko-20260716.htm',kind:'reported-company-incident'},
  boston_sec_2026: {publisher:'Boston Scientific / SEC',title:'Third-quarter 2026 10-Q: IT cyber incident disrupted manufacturing and order fulfillment',url:'https://www.sec.gov/Archives/edgar/data/885725/000088572526000070/bsx-20260930.htm',kind:'reported-company-incident'},
  dragos_q3_2026: {publisher:'Dragos',title:'Industrial Ransomware Analysis for Q3 2026: operational impacts and business-IT dependency cases',url:'https://www.dragos.com/blog/dragos-industrial-ransomware-analysis-q3-2026',kind:'vendor-incident-analysis'},
  mitre_remote_detection: {publisher:'MITRE ATT&CK for ICS',title:'Remote Services (T0886), documented detection opportunities',url:'https://attack.mitre.org/techniques/T0886/',kind:'detection-guidance'},
  mitre_usb_detection: {publisher:'MITRE ATT&CK for ICS',title:'Removable-media detection strategy DET0733',url:'https://attack.mitre.org/detectionstrategies/DET0733/',kind:'detection-guidance'},
  mitre_identity_detection: {publisher:'MITRE ATT&CK for ICS',title:'Valid-accounts detection strategy DET0724',url:'https://attack.mitre.org/detectionstrategies/DET0724/',kind:'detection-guidance'}
});
const definitions=[
 {id:'business-ransomware',name:'Business IT ransomware',pathId:'IT_ONLY',sourceIds:['mitre_ransomware','clorox_sec','fairlife_sec_2026','dragos_q3_2026','nist_recovery'],detectionId:'mitre_ransomware',observedExample:{role:'reported example',sourceId:'fairlife_sec_2026',summary:'July 2026: Coca-Cola disclosed ransomware-related unauthorized access to fairlife production systems and a temporary suspension of its U.S. manufacturing operations. No loss figure from that case is transferred to the reference plant.'},
  mechanism:'Loss of access to business systems can interrupt order release, documentation and fulfillment without compromise of a machine controller.',
  entry:'Enterprise systems encrypted or otherwise unavailable',detectionOpportunity:'Monitor for anomalous bulk file encryption and unavailable business applications; an alert is not proof of downstream production impact.',plantQuestion:'Can orders, drawings and shipping documentation be released without the affected IT systems?',
  conditional:'This template assumes business-service unavailability. It does not model a ransomware strain, actual deployment route or observed plant loss.'},
 {id:'business-it-outage',name:'Business IT outage disrupts production',pathId:'IT_ONLY',sourceIds:['boston_sec_2026','dragos_q3_2026','nist_recovery'],detectionId:null,observedExample:{role:'reported example',sourceId:'boston_sec_2026',summary:'August 2026: Boston Scientific reported a cybersecurity incident that disrupted manufacturing and order fulfillment and increased idle-production/supply-chain costs. Its SEC filing does not establish ransomware or direct ICS compromise.'},
  mechanism:'Business application and technology-system outages can constrain manufacturing, orders, and shipping without substantiating malicious control of PLCs.',
  entry:'Unauthorized activity affecting business IT systems',detectionOpportunity:'Correlate business-system availability, authentication and incident telemetry with production workflow and shipping impacts.',plantQuestion:'Can production and distribution continue if a required business application or identity service is unavailable?',
  conditional:'The IT-only reference pathway assumes certain supporting services are unavailable; it does not reproduce Boston Scientific topology, costs or recovery time.'},
 {id:'phishing-to-production',name:'Phishing email to plant disruption (conditional)',pathId:'IT_TO_OT',sourceIds:['mitre_phishing','mitre_enterprise_identity','mitre_remote','mitre_identity','mitre_program','nist_integrity'],detectionId:'mitre_phishing',
  mechanism:'A phishing attempt might compromise a business account or workstation. Manufacturing impact only follows if a required production service is lost, or if an independently verified route to the engineering environment exists. A phishing email does not directly control a machine.',
  entry:'User receives a malicious email; execution or credential exposure requires a separate successful compromise.',
  detectionOpportunity:'Investigate suspicious email delivery and credential use, followed by abnormal authentication or connections toward plant services if those paths exist.',
  plantQuestion:'Can a compromised office identity reach a plant-support service, approved remote gateway or engineering workstation? Can production continue without that service?',
  conditional:'Conditional educational chain. The selected IT-to-OT reference path does not prove this factory is reachable or that a controller was modified.'},
 {id:'vendor-remote-access',name:'Compromised vendor remote access',pathId:'IT_TO_OT',sourceIds:['mitre_remote','mitre_remote_detection','nist_integrity'],detectionId:'mitre_remote_detection',
  mechanism:'An abused remote service may offer an access path toward plant services only where a reachable conduit exists.',
  entry:'Unauthorized use of an external remote service',detectionOpportunity:'Inspect remote-session logs and connections from unapproved remote hosts or service accounts to ICS zones.',plantQuestion:'Which approved vendor access paths can reach the plant, and can sessions be isolated?',
  conditional:'IT-to-OT reachability remains an explicit site-specific hypothesis. No machine compromise is inferred from this entry method.'},
 {id:'shared-identity',name:'Shared IT/OT identity compromise',pathId:'IT_TO_OT',sourceIds:['mitre_identity','mitre_identity_detection','nist_integrity'],detectionId:'mitre_identity_detection',
  mechanism:'Stolen or misused accounts can access systems that trust the same identity provider or credentials.',
  entry:'Use of valid but unauthorized credentials',detectionOpportunity:'Investigate unexpected ICS-role logins, originating hosts and access to downstream plant applications.',plantQuestion:'Which production services depend on corporate identity, and what independent authentication remains?',
  conditional:'The modeled conduit is conditional, not evidence that an individual manufacturer shares logins.'},
 {id:'engineering-change',name:'Unauthorized controller program change',pathId:'OT_SEVERE',sourceIds:['mitre_program','nist_integrity','nist_recovery'],detectionId:'mitre_program',
  mechanism:'An unauthorized program download can alter an industrial controller. A consequence depends on controller access and the process it controls.',
  entry:'Unauthorized engineering or program-download activity',detectionOpportunity:'Review authorized change records, engineering workstation activity and controller program downloads.',plantQuestion:'What engineering approvals, controller backups and safe restoration procedures exist?',
  conditional:'The direct OT outage is stipulated in the reference path. Physical damage and unsafe operation are NOT implied.'},
 {id:'removable-media',name:'Removable-media introduction',pathId:'OT_SEVERE',sourceIds:['mitre_usb','mitre_usb_detection','nist_integrity'],detectionId:'mitre_usb_detection',
  mechanism:'Malware can cross an air gap or other isolation boundary through removable media handled by personnel.',
  entry:'Unapproved removable storage introduced to an engineering environment',detectionOpportunity:'Detect unauthorized USB insertions and subsequent process execution on approved OT engineering stations.',plantQuestion:'How are removable media controlled and which engineering stations can reach process controllers?',
  conditional:'This technique does not prove a PLC outage. The paired direct-OT disruption is an independent hypothetical assumption.'},
 {id:'precautionary-isolation',name:'Precautionary plant isolation',pathId:'IT_ONLY_DISCONNECT',sourceIds:['nist_recovery','clorox_sec','dragos_q3_2026'],detectionId:null,observedExample:{role:'contrasting outcome',sourceId:'dragos_q3_2026',summary:'Dragos reports that Oldelval experienced an administrative-system incident in July 2026 while crude-oil transport continued. This is a counterexample showing that a business intrusion need not stop operations; it is not evidence Oldelval deliberately isolated its plant.'},
  mechanism:'An operator can intentionally disconnect dependent services during containment even when no attacker has entered the control network.',
  entry:'Business incident or suspicious activity requires investigation',detectionOpportunity:'Observe the incident management and deliberate isolation decision; isolation itself is not evidence of OT compromise.',plantQuestion:'Can the plant continue safely with business or shared services disconnected?',
  conditional:'Isolation is a defensive decision. The template models potential operating consequences, not adversary control.'}
];
export const INCIDENTS=Object.freeze(definitions.map(d=>Object.freeze(d)));
export const DEFAULT_INCIDENT_ID=INCIDENTS[0].id;
export function incidentById(id){
 return INCIDENTS.find(incident=>incident.id===id)??null;
}
export function evidenceForIncident(id){
 const incident=incidentById(id);
 if(!incident)return [];
 return incident.sourceIds.map(key=>({...EVIDENCE_SOURCES[key],id:key}));
}
export function incidentUsesReferencePath(id,pathId){
 const incident=incidentById(id);
 return Boolean(incident&&incident.pathId===pathId);
}
export function makeIncidentStages(incident,board,assetStates=[],run=null){
 if(!incident||!board)return [];
 const confirmed=Array.isArray(assetStates)?assetStates.filter(row=>['DIRECT','DAMAGED','STOPPED','BLOCKED','DEPENDENT','CONTAINED'].includes(String(row.state).toUpperCase())):[];
 const machineCount=confirmed.length;
 const milestone=run?.production_back_h;
 if(incident?.id==='phishing-to-production')return [
  {id:'email',label:'01 · Phishing email',detail:'A malicious email attempts to trick an employee into opening content or exposing credentials. An attempt is not proof of access (MITRE T1566).',basis:'Documented technique; no incident observed at this plant'},
  {id:'account',label:'02 · IT foothold',detail:'If an endpoint or business account is compromised, unauthorized use of valid credentials may reach services the account can access (T1078). It may stop here.',basis:'Conditional initial access and identity misuse'},
  {id:'bridge',label:'03 · Reachability check',detail:'An OT bridge is NOT automatic. Access requires actual shared identity, permitted vendor gateway, remote session or another validated connection into a plant-support or engineering zone (ICS T0822/T0859). Segmentation can block this path.',basis:'Modeled access dependency; site topology not verified'},
  {id:'asset',label:'04 · Manufacturing consequence',detail:machineCount?machineCount+' matched reference asset states show disruption or containment. This does NOT establish phishing caused it. A controller program change would require separate controller access and evidence (ICS T0843).':'Office-IT failure may prevent drawing, job release, quality records or shipping while controllers remain uncompromised. Direct OT effects require separate evidence.',basis:'Hypothetical source path and scenario-matched reference floor'},
  {id:'business',label:'05 · Orders and recovery',detail:'This reference context contains '+(board.blocked?'a blocked hypothetical path':'a selected modeled business impact')+'. Actual lost production, incoming order obligations, restart and backlog clearance require an integrated production schedule; source category values are not evidence of phishing-specific losses.',basis:'Operational assumptions must be reconciled with orders and a valid recovery plan'}
 ];
 return [
  {id:'entry',label:'01 · Documented mechanism',detail:incident.entry,basis:'Public technique evidence; not observed at this plant'},
  {id:'condition',label:'02 · Required access or condition',detail:incident.conditional,basis:'Modeled hypothesis'},
  {id:'effects',label:'03 · Operational impact',detail:board.blocked?'Modeled pathway is blocked by the chosen reference control profile':machineCount?machineCount+' source-matched asset records indicate modeled impairment or containment':'Individual equipment impact is not established by the loaded asset records',basis:machineCount?'Reference scenario asset-state rows':'Reference path, equipment evidence unavailable'},
  {id:'orders',label:'04 · Orders and costs',detail:board.blocked?'No impact calculation for this blocked reference path':'Modeled late orders: '+board.orders.value+'; operating subtotal: '+board.cost.value,basis:'Precomputed fictional shop outcome, not a customer claim'},
  {id:'recovery',label:'05 · Recovery and verification',detail:milestone!=null?'Reference production-restoration milestone: hour '+milestone:board.recovery.available?'Reference time to return output: '+board.recovery.value:'Recovery not modeled for this selected band',basis:milestone!=null?'Scenario-matched recovery row':'Reference recovery band; no attack or detection timestamps'}
 ];
}
