/**
 * Blast-radius levels of the IRMA V5 reference template (TP1_DIB_TIER2_MACHINE_SHOP, 2026-11-22.1-v5-steady).
 * These define incident scope on the same 21-asset template; they are model structure,
 * not outcome data. Used when a source (for example Foundry) supplies no level list.
 * tests/configured-run.test.mjs checks this copy against v5_compact_reference.json.
 */
export const TEMPLATE_PROPAGATION_LEVELS=Object.freeze([
 Object.freeze({level:0,label:'One office laptop, isolated',declared_down:['WS'],contained:[]}),
 Object.freeze({level:1,label:'Email and engineering file share',declared_down:['WS','EMAIL','CUI'],contained:[]}),
 Object.freeze({level:2,label:'Business servers incl. ERP',declared_down:['WS','EMAIL','CUI','ERP'],contained:[]}),
 Object.freeze({level:3,label:'Plus precautionary IT/OT disconnect',declared_down:['WS','EMAIL','CUI','ERP'],contained:['FW']}),
 Object.freeze({level:4,label:'Plus identity (AD) lost',declared_down:['WS','EMAIL','CUI','ERP','IDP'],contained:['FW']}),
 Object.freeze({level:5,label:'Plus plant servers encrypted (MES, DNC, QMS)',declared_down:['WS','EMAIL','CUI','ERP','IDP','MES','DNC','QMS'],contained:['FW']}),
 Object.freeze({level:6,label:'Plus robot cell controller down',declared_down:['WS','EMAIL','CUI','ERP','IDP','MES','DNC','QMS','PLC_R'],contained:['FW']}),
 Object.freeze({level:7,label:'Plus one mill physically damaged',declared_down:['WS','EMAIL','CUI','ERP','IDP','MES','DNC','QMS','PLC_R'],contained:['FW'],damaged:['VMC2']})
]);

/**
 * OT-only incident scope (acceptance A1). The template's own levels are cumulative, so its
 * level 6 is IT-to-OT plus the robot cell controller. The "OT" incident choice is a direct
 * controller and engineering-change compromise (incident library 'engineering-change',
 * MITRE ATT&CK for ICS T0843 Program Download) that does NOT take down business IT:
 * laptops, email, sign-in and ERP stay up, so orders, shipping and invoicing keep working.
 * Same 21 assets and dependency edges; IRMA-defined ladder (assumption, see
 * MODEL_ASSUMPTIONS.otOnlyScope in restorationClasses.js). Detection timing moves down it
 * exactly like the template ladder: early warning two steps short, during one step short.
 */
export const OT_ONLY_PATH_ID='OT_SEVERE';
export const OT_ONLY_PROPAGATION_LEVELS=Object.freeze([
 Object.freeze({level:0,ladder:'ot-only',label:'Unauthorized program change on the robot cell controller',declared_down:['PLC_R'],contained:[]}),
 Object.freeze({level:1,ladder:'ot-only',label:'Plus plant network isolated from business IT for the investigation',declared_down:['PLC_R'],contained:['FW']}),
 Object.freeze({level:2,ladder:'ot-only',label:'Plus CNC program server (DNC) quarantined until programs are verified',declared_down:['PLC_R','DNC'],contained:['FW']})
]);
export const OT_ONLY_FULL_LEVEL=2;
