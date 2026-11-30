/** Three guided conference stories, with optional MES case behind Advanced. */
export const STORIES=Object.freeze([
 {key:'it',title:'Office & accounting',eyebrow:'IT-only disruption',short:'Invoices delayed. Machines operating.',scenarioId:'IT_BILLING',runId:'v3_31e370b7ac21428d4109cb',direct:'ERP_BILLING',question:'What happens when billing is unavailable but CNC production continues?',narrative:'A business-service interruption prevents invoice posting. Factory equipment can keep operating under the reference assumptions, but finance operations are constrained.'},
 {key:'pivot',title:'IT reaches plant control',eyebrow:'IT-to-OT disruption',short:'Controller unavailable. Two CNCs constrained.',scenarioId:'IT_TO_OT_EXECUTED',runId:'v3_c94a987c5a13d55ed239e8',direct:'OT1',question:'What if an IT intrusion reaches an OT service and affects production?',narrative:'The synthetic scenario stipulates that an IT-origin route succeeds and OT1 becomes unavailable. It does not establish real-world access or physical machine damage.'},
 {key:'ot',title:'Plant controller outage',eyebrow:'Direct OT disruption',short:'No IT pivot required. Production affected.',scenarioId:'OT_CONTROLLER_DIRECT',runId:'v3_dd69115a04ae884b3c75ac',direct:'OT1',question:'What if the production control service fails without an office compromise?',narrative:'OT1 is directly unavailable in the synthetic reference. M1 and M2 lose a required motion service; approved alternatives and distinct qualification gates affect the downstream production schedule.'}
]);
export const ADVANCED_STORIES=[{key:'mes',title:'MES dispatch interruption',eyebrow:'IT production service',scenarioId:'IT_MES_DISPATCH',runId:'v3_c599f15bbd968e2555d4fa',direct:'MES_DISPATCH_F1',short:'New job release constrained, not a PLC infection.',question:'Can IT disrupt production without accessing PLCs?',narrative:'The manufacturing execution service becomes unavailable. Dispatch constraints are separate from controller compromise.'}];
export function storyForKey(key){return [...STORIES,...ADVANCED_STORIES].find(s=>s.key===key)??null;}
export function findReferenceRun(data,story){if(!data?.scenes||!story)throw new Error('Synthetic reference fixture or story not configured');
 const run=data.scenes.find(s=>s.run.run_id===story.runId);
 if(!run||run.run.scenario_id!==story.scenarioId)throw new Error(`Missing exact reference run for ${story.key}`);
 return run;
}
