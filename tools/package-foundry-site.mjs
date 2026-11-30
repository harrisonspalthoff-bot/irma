#!/usr/bin/env node
/**
 * Private Foundry site packaging. Run after the exact generated OSDK archive is
 * installed and the approved hosting callback is configured. Never publish
 * these files as a synthetic GitHub Pages demo or upload an SDK/token to git.
 * Fails before build if the browser connection prerequisites are not met.
 */
import {readFileSync,existsSync,readdirSync,mkdirSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {resolve,join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const sdk=resolve(root,'node_modules/@irma-v5/sdk/package.json');
const envPath=join(root,'.env.local');
const archive=join(root,'artifacts/irma-foundry-private-site.zip');
const report=join(root,'artifacts/irma-foundry-private-site.manifest.json');
const required=['VITE_FOUNDRY_URL','VITE_FOUNDRY_CLIENT_ID','VITE_FOUNDRY_ONTOLOGY','VITE_FOUNDRY_REDIRECT_URL'];
const fail=(reason)=>{throw new Error('Foundry site package blocked: '+reason)};
function parseEnv(path){
 if(!existsSync(path))return {};
 const out={};
 for(const line of readFileSync(path,'utf8').split(/\r?\n/)){
  const match=line.match(/^\s*(VITE_[A-Z0-9_]+)\s*=\s*(.*)$/);
  if(match)out[match[1]]=match[2].trim().replace(/^["']|["']$/g,'');
 }
 return out;
}
function collect(dir){
 const files=[];
 for(const item of readdirSync(dir,{withFileTypes:true})){
  const path=join(dir,item.name);
  if(item.isSymbolicLink())fail('symlink found in compiled site');
  if(item.isDirectory())files.push(...collect(path));else if(item.isFile())files.push(path);
 }
 return files;
}
function command(binary,args,env){
 const proc=spawnSync(binary,args,{cwd:root,env,stdio:'inherit'});
 if(proc.error)fail(binary+' could not start: '+proc.error.message);
 if(proc.status!==0)fail(binary+' '+args.join(' ')+' failed; no package created');
}
function main(){
 const fileEnv=parseEnv(envPath);
 const values=Object.fromEntries(required.map(key=>[key,process.env[key]??fileEnv[key]??'']));
 for(const key of required)if(!values[key]||/your-|placeholder|example\.com/i.test(values[key]))fail(key+' is not configured');
 if(!existsSync(sdk))fail('private generated @irma-v5/sdk is not installed');
 const sdkExports=createRequire(import.meta.url)('@irma-v5/sdk');
 if(sdkExports.IrmaV5OrderImpact?.apiName!=='IrmaV5OrderImpact')fail('private SDK is missing the approved V5 Order Impact reader');
 if(sdkExports.IrmaPublishedEvidenceMetric?.apiName!=='IrmaPublishedEvidenceMetric')fail('private SDK is missing the published calibration reader');
 if(!/^ri\.ontology\.main\.ontology\.[0-9a-f-]{36}$/.test(values.VITE_FOUNDRY_ONTOLOGY))fail('VITE_FOUNDRY_ONTOLOGY must be the ontology RID (ri.ontology.main.ontology.<uuid>), not the ontology API name');
 if(sdkExports.$ontologyRid&&sdkExports.$ontologyRid!==values.VITE_FOUNDRY_ONTOLOGY)fail('VITE_FOUNDRY_ONTOLOGY does not match the ontology RID in the installed SDK ('+sdkExports.$ontologyRid+')');
 const sourceCommit=process.env.IRMA_SOURCE_COMMIT;
 if(!/^[a-f0-9]{40}$/.test(sourceCommit??''))fail('IRMA_SOURCE_COMMIT must be the full validated Git revision');
 let tenant,callback;
 try{tenant=new URL(values.VITE_FOUNDRY_URL);callback=new URL(values.VITE_FOUNDRY_REDIRECT_URL)}catch{fail('Foundry URL or OAuth callback is invalid')}
 if(tenant.protocol!=='https:'||callback.protocol!=='https:')fail('production tenant and OAuth callback must use HTTPS');
 if(!callback.pathname.endsWith('/auth/callback'))fail('registered OAuth callback must end in /auth/callback');
 const dist=join(root,'dist');
 mkdirSync(join(root,'artifacts'),{recursive:true});
 rmSync(archive,{force:true});rmSync(report,{force:true});
 const env={...process.env,...values,VITE_IRMA_SOURCE:'foundry'};
 command(process.platform==='win32'?'npm.cmd':'npm',['run','check'],env);
 command(process.platform==='win32'?'npm.cmd':'npm',['run','build'],env);
 if(!existsSync(join(dist,'index.html')))fail('dist/index.html is missing');
 const files=collect(dist),jsFiles=files.filter(x=>x.endsWith('.js'));
 if(!jsFiles.length)fail('no JavaScript bundles in dist');
 if(files.some(x=>/v5Repository-[^/]+\.js|v5_compact_reference/i.test(x)))fail('synthetic reference bundle leaked into Foundry build');
 for(const js of jsFiles){
  const bytes=readFileSync(js,'utf8');
  if(bytes.includes('v5_compact_reference.json'))fail('synthetic reference data imported by '+relative(dist,js));
 }
 const zip=spawnSync('zip',['-X','-q','-r',archive,'.'],{cwd:dist,stdio:'inherit'});
 if(zip.error||zip.status!==0)fail('zip utility missing or package creation failed');
 const payload=readFileSync(archive);
 const result={sourceMode:'foundry',private:true,sourceCommit,createdAt:new Date().toISOString(),
  archiveSha256:createHash('sha256').update(payload).digest('hex'),archiveBytes:payload.length,
  sdkName:'@irma-v5/sdk',sdkVersion:JSON.parse(readFileSync(sdk,'utf8')).version,
  files:files.map(path=>({name:relative(dist,path).replaceAll('\\','/'),bytes:statSync(path).size,
   sha256:createHash('sha256').update(readFileSync(path)).digest('hex')}))};
 writeFileSync(report,JSON.stringify(result,null,2)+'\n');
 console.log('Private Foundry site ZIP prepared. SHA256 '+result.archiveSha256+'; '+files.length+' files. Upload ZIP contents to approved Developer Console Website hosting; do not publish publicly.');
}
try{main()}catch(error){console.error(error instanceof Error?error.message:String(error));process.exitCode=1}
