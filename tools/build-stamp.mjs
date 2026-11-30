// Short Git commit for the version stamp (footer and board brief), read by vite.config.ts.
// Appends "-dirty" when the build tree has uncommitted or untracked changes, so a build from
// a modified tree cannot show a clean commit. Returns 'dev' when Git is unavailable.
import {execSync} from 'node:child_process';

const gitExec=(cmd,cwd)=>execSync(cmd,{cwd,stdio:['ignore','pipe','ignore']}).toString();

/** @param {{cwd?:string,exec?:(cmd:string,cwd?:string)=>string}} [options] */
export function buildCommit({cwd=process.cwd(),exec=gitExec}={}){
 let sha;
 try{sha=exec('git rev-parse --short HEAD',cwd).trim();}catch{return 'dev';}
 if(!sha)return 'dev';
 let status;
 try{status=exec('git status --porcelain',cwd);}catch{return sha+'-dirty';}
 return status.trim()?sha+'-dirty':sha;
}
