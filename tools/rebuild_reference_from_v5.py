#!/usr/bin/env python3
"""Regenerate the exact synthetic reference from an authenticated V5 backend ZIP.

Usage: python tools/rebuild_reference_from_v5.py /path/to/backend-export.zip
Never paste incident or proprietary plant records in this template.
"""
import json, sys, hashlib, zipfile
from collections import defaultdict
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
PATHS=['IT_ONLY','IT_ONLY_DISCONNECT','IT_TO_OT','OT_SEVERE','WORST_CASE']
BANDS=['DAY','WEEK','MONTH','QUARTER','BEYOND']
COLUMNS=['path_open','most_likely_band','band_share_pct','cost_min_usd','cost_max_usd','late_orders_min','late_orders_max','production_back_min_h','production_back_max_h','penalty_exposure_min_usd','penalty_exposure_max_usd','idle_operator_hours_min','idle_operator_hours_max','blast_radius_level','floor_run_key','claims','shift_applied','row_key','modeled','slow_end_restore_usd','slow_end_idle_usd','slow_end_overtime_usd','slow_end_repair_scrap_usd','slow_end_cash_timing_usd','slow_end_total_usd','slow_end_late_orders','slow_end_penalty_exposure_usd']
REG_COLS=['obligation_id','title','deadline','dfars_paragraph','triggered','trigger_assets','condition','cost_usd','cost_basis','claims']
ASSET_COLS=['asset_id','state','affected','down_h','back_h','why','holds_cdi']
def go(source):
 with zipfile.ZipFile(source) as z:
  if z.testzip() is not None: raise ValueError('Invalid backend ZIP CRC')
  def load(n):return json.loads(z.read(f'IRMA_V5/v5_out/{n}.json'))
  manifest=load('manifest');t=load('template_tp1_v5');ps=load('v5_posture_profile');outs=load('v5_path_outcome')
  q=load('v5_question');claims=load('v5_evidence_claim');reg=load('v5_regulatory_item');dep=load('v5_dependency');asset_states=load('v5_asset_state')
 assert len(ps)==512 and len(outs)==12800 and len(t['assets'])==21 and len(t['blast_radius_levels'])==8
 assert len(q)==11 and len(claims)==22 and len(reg)==4032 and len(dep)==16 and len(asset_states)==14112
 if manifest['digests']['v5_path_outcome'][0]!=12800:raise ValueError('Backend source manifest mismatch')
 source_sha=hashlib.sha256(Path(source).read_bytes()).hexdigest()
 indexed={}
 for r in outs:
  pk=r['profile_key']; k=(pk,r['path_id'],r['band_id'])
  if k in indexed:raise ValueError('Duplicate path outcome '+str(k))
  indexed[k]=r
 compressed=[]
 for p in ps:
  pkey=p['profile_key']
  compressed.append([[indexed[(pkey,path,band)].get(col) for col in COLUMNS] for path in PATHS for band in BANDS])
 assert len(indexed)==512*5*5
 reg_by_run=defaultdict(list)
 for row in reg:
  if row['cost_usd'] is not None:raise ValueError('Regulatory cost must not be invented')
  reg_by_run[row['scenario_key']].append([row.get(c) for c in REG_COLS])
 assert len(reg_by_run)==672 and all(len(v)==6 for v in reg_by_run.values())
 asset_by_run=defaultdict(list)
 for row in asset_states:asset_by_run[row['scenario_key']].append([row.get(c) for c in ASSET_COLS])
 assert len(asset_by_run)==672 and all(len(v)==21 for v in asset_by_run.values())
 for key,vals in asset_by_run.items():
  if len({v[0] for v in vals})!=21:raise ValueError('Duplicate asset state in '+key)
 payload={
  'schemaVersion':'irma-v5-posture-compact-from-verified-backend-2026-11-22',
  'synthetic':True,
  'sourceSha256':source_sha,
  'sourceManifestDigests':manifest['digests'],
  'questionList':q,'assets':t['assets'],'profiles':ps,'paths':PATHS,'bands':BANDS,'columns':COLUMNS,'outcomes':compressed,
  'claims':claims,'templateId':t['template_id'],'templateVersion':t['template_version'],'levels':t['blast_radius_levels'],'dependencies':dep,
  'regulatoryColumns':REG_COLS,'regulatoryByScenario':reg_by_run,
  'assetStateColumns':ASSET_COLS,'assetStatesByScenario':asset_by_run,
 }
 target=ROOT/'src/v5/v5_compact_reference.json';target.write_text(json.dumps(payload,separators=(',',':'),ensure_ascii=False))
 print(json.dumps({'target':str(target),'bytes':target.stat().st_size,'backendSha256':source_sha,'profiles':len(ps),'outcomes':len(outs),'assets':len(t['assets']),'claims':len(claims),'regulatory':len(reg),'assetStates':len(asset_states)}))
if __name__=='__main__':
 if len(sys.argv)!=2:raise SystemExit(__doc__)
 go(sys.argv[1])
