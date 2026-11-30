// Syntax parser only (NOT typechecking or installing React/Three packages).
const fs=require('node:fs'),path=require('node:path');
let ts;try{ts=require('typescript');}catch{ts=require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript');}
const root=path.join(__dirname,'../src');
let n=0,errors=0;
function scan(dir){for(const f of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,f.name);if(f.isDirectory())scan(p);else if(!f.name.endsWith('.d.ts') && /\.(ts|tsx|js|jsx)$/.test(f.name)){const source=fs.readFileSync(p,'utf8');const result=ts.transpileModule(source,{fileName:f.name,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});n++;for(const d of result.diagnostics||[]){if(d.category===ts.DiagnosticCategory.Error){errors++;console.error(f.name,ts.flattenDiagnosticMessageText(d.messageText,'\n'));}}}}}
scan(root);console.log(`Parsed ${n} JS/TS/TSX source files; syntax diagnostics ${errors}`);if(errors)process.exit(1);
