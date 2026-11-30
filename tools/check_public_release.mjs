// Heuristic static gate, NOT a substitute for manual authorization/security/license review.
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const exempt=new Set(['package-lock.json']);
const bannedFilenames=[/(^|\/)\.env($|\.)/i,/(^|\/)\.npmrc$/i,/\.(pem|p12|pfx|key|kdbx)$/i,/secret|credentials/i];
const allowEnvExample=(p)=>p==='.env.example';
const files=[];
function walk(folder){for(const e of fs.readdirSync(folder,{withFileTypes:true})){
  if(['node_modules','dist','.git','.vite'].includes(e.name))continue;
  const p=path.join(folder,e.name),rel=path.relative(root,p).replaceAll(path.sep,'/');
  if(e.isDirectory())walk(p);else if(e.isFile())files.push(rel);
}}
walk(root);
const errors=[];
for(const f of files){if(exempt.has(f))continue;
 if(!allowEnvExample(f)&&bannedFilenames.some(re=>re.test(f)))errors.push(`Forbidden published file path: ${f}`);
 if(/\.(ts|tsx|js|jsx|json|md|html|yml|yaml|txt)$/.test(f)&&true){
  const t=fs.readFileSync(path.join(root,f),'utf8');
  // Detect probable real credentials, not symbolic variable names in documentation.
  if(/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(t))errors.push(`Private key marker in ${f}`);
  if(/(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{28,}/.test(t))errors.push(`Possible GitHub token in ${f}`);
  if(/(?:AKIA|ASIA)[A-Z0-9]{16}/.test(t))errors.push(`Possible AWS key in ${f}`);
  // Private Foundry identifiers: tenant and app hostnames, ontology and application RIDs, JWT-shaped tokens.
  if(/[a-z0-9-]+\.(?:apps\.)?[a-z]+-\d+\.palantirfoundry\.com/i.test(t))errors.push(`Private Foundry hostname in ${f}`);
  if(/ri\.(?:ontology|third-party-applications)\.main\.[a-z-]+\.[0-9a-f]{8}-[0-9a-f-]{27}/.test(t))errors.push(`Foundry resource ID in ${f}`);
  if(/eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}/.test(t))errors.push(`Possible token in ${f}`);
  if(/drive\.google\.com\/(?:file|drive)\//.test(t))errors.push(`Private Drive link in ${f}`);
 }
}
const source=fs.readFileSync(path.join(root,'src/main.tsx'),'utf8');
if(!source.includes("VITE_IRMA_SOURCE")||!source.includes("import('./foundry/bootstrap')"))errors.push('Explicit synthetic/Foundry mode gate missing');
if(source.includes('catch(')&&/catch\(.*?\).*?synthetic/s.test(source)){
  // Stronger review in CI/manual QA; do not infer fallback from error copy.
}
if(errors.length){console.error(errors.join('\n'));process.exit(1);}
console.log(`Heuristic public-release static check passed (${files.length} files). This does NOT authorize publication.`);
