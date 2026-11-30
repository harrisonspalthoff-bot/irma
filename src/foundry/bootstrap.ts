import {createClient} from '@osdk/client';
import {createPublicOauthClient} from '@osdk/oauth';
import type {V5Repository} from '../types';
import layout from '../v5/reference_floor.json';
import {readV5} from './readV5.js';
import {readPublishedCalibration} from './readCalibration.js';
import {assertFoundryOAuthCallback} from './oauthCallback.js';

export async function createLiveV5Repository(): Promise<V5Repository> {
 const {VITE_FOUNDRY_URL, VITE_FOUNDRY_CLIENT_ID, VITE_FOUNDRY_ONTOLOGY,
  VITE_FOUNDRY_REDIRECT_URL} = import.meta.env;
 if (!VITE_FOUNDRY_URL || !VITE_FOUNDRY_CLIENT_ID || !VITE_FOUNDRY_ONTOLOGY || !VITE_FOUNDRY_REDIRECT_URL) {
  throw new Error('Foundry URL, public OAuth client ID, Ontology ID and redirect URL are required.');
 }
 assertFoundryOAuthCallback(window.location.href,VITE_FOUNDRY_REDIRECT_URL);
 const auth = createPublicOauthClient(VITE_FOUNDRY_CLIENT_ID, VITE_FOUNDRY_URL, VITE_FOUNDRY_REDIRECT_URL, {
  scopes: ['api:use-ontologies-read'], tokenStorage: 'sessionStorage'
 });
 const client = createClient(VITE_FOUNDRY_URL, VITE_FOUNDRY_ONTOLOGY, auth);
 const sdk = await import('@irma-v5/sdk');
 const [repository, calibration] = await Promise.all([
  readV5(client, sdk, layout),
  readPublishedCalibration(client, sdk.IrmaPublishedEvidenceMetric)
 ]);
 return {...repository, calibration} as V5Repository;
}
