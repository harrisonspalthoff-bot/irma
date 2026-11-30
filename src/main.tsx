import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import V5App from './V5App';
import type {V5Repository} from './types';

/** Explicit source selection; NO fallback to reference data if Foundry fails. */
async function bootstrap():Promise<V5Repository>{
 if(import.meta.env.VITE_IRMA_SOURCE==='synthetic'){const {createV5SyntheticRepository}=await import('./data/v5Repository.js');return createV5SyntheticRepository() as V5Repository;}
 if(import.meta.env.VITE_IRMA_SOURCE==='foundry'){
  const module=await import('./foundry/bootstrap');
  return module.createLiveV5Repository();
 }
 throw new Error(`Unknown IRMA data source: ${import.meta.env.VITE_IRMA_SOURCE}`);
}
const root=createRoot(document.getElementById('root')!);
bootstrap().then(repository=>root.render(<StrictMode><V5App repository={repository}/></StrictMode>))
.catch(error=>root.render(<main className="bootstrap-error">
 <h1>IRMA cannot connect to the selected data source</h1>
 <p>{String(error?.message??error)}</p>
 {import.meta.env.VITE_IRMA_SOURCE==='foundry'&&<a href={import.meta.env.BASE_URL}>Return to IRMA and try again</a>}
</main>));
