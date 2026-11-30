import {defineConfig,loadEnv} from 'vite';
import react from '@vitejs/plugin-react';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {buildCommit} from './tools/build-stamp.mjs';

const appVersion=(()=>{try{return String(JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8')).version||'dev')}catch{return 'dev'}})();
const appCommit=buildCommit({cwd:fileURLToPath(new URL('.',import.meta.url))});

export default defineConfig(({mode}) => {
 const env = {...loadEnv(mode,process.cwd(),'VITE_'), ...process.env};
 return {
  plugins:[react()],
  define:{'import.meta.env.VITE_IRMA_SOURCE':JSON.stringify(env.VITE_IRMA_SOURCE || 'synthetic'),__IRMA_VERSION__:JSON.stringify(appVersion),__IRMA_COMMIT__:JSON.stringify(appCommit)},
  base:env.VITE_PUBLIC_BASE_PATH || '/',
  build:{outDir:'dist',sourcemap:false,assetsInlineLimit:0},
  server:{port:5173,strictPort:true}
 };
});
