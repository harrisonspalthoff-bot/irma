const fs=require('node:fs');const path=require('node:path');
const dir=path.resolve(__dirname,'../public/assets/models');const files=fs.readdirSync(dir).filter(x=>x.endsWith('.glb')).sort();
if(files.length!==13)throw new Error(`Expected 13 original GLBs; found ${files.length}`);
for(const f of files){const b=fs.readFileSync(path.join(dir,f));if(b.length<20||b.toString('utf8',0,4)!=='glTF'||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length)throw new Error(`Invalid GLB ${f}`);
const len=b.readUInt32LE(12);if(len===0||b.toString('utf8',16,20)!=='JSON')throw new Error(`Missing GLB JSON chunk in ${f}`);
const json=JSON.parse(b.toString('utf8',20,20+len));if(json.asset?.version!=='2.0'||!Array.isArray(json.meshes)||json.meshes.length===0)throw new Error(`Invalid glTF model metadata ${f}`);}
console.log(`Validated ${files.length} original GLB model headers, JSON payloads, geometry metadata`);
