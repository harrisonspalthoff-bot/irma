export const CALIBRATION_VERSION='2026-11-28.2';
export const CALIBRATION_COLUMNS=Object.freeze(['record_id','classification','metric','scope','period','unit','lower','upper','upper_exclusive','source_url','basis','use','naics','sample_n','version']);

export function validateCalibrationRows(rows){
 const ids=new Set();
 for(const r of rows){
  if(!r.record_id||ids.has(r.record_id)||CALIBRATION_COLUMNS.some(k=>!Object.hasOwn(r,k))||!r.scope||!r.metric||!r.period||!r.unit||!r.basis||!r.use||!r.source_url?.startsWith('https://'))throw Error('Invalid calibration record '+r.record_id);
  if((r.lower===null)!==(r.upper===null)||r.lower!==null&&(!Number.isFinite(r.lower)||!Number.isFinite(r.upper)||r.lower<0||r.upper<r.lower||r.upper_exclusive&&r.upper===r.lower))throw Error('Invalid calibration bounds '+r.record_id);
  ids.add(r.record_id);
 }
 return {rows:rows.length,version:CALIBRATION_VERSION};
}
export function calibrationCsv(rows){
 validateCalibrationRows(rows);
 const cell=v=>v===null?'':('"'+String(v).replaceAll('"','""')+'"');
 return [CALIBRATION_COLUMNS.join(','),...rows.map(r=>CALIBRATION_COLUMNS.map(k=>cell(r[k])).join(','))].join('\n')+'\n';
}
