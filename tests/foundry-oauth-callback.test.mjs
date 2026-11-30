import test from 'node:test';
import assert from 'node:assert/strict';
import {assertFoundryOAuthCallback} from '../src/foundry/oauthCallback.js';

const callback='https://irma.example/auth/callback';

test('denied and failed OAuth callbacks stop without replaying the authorization request',()=>{
 assert.throws(()=>assertFoundryOAuthCallback(callback+'?error=access_denied&state=opaque',callback),
  {message:'Foundry sign-in was declined.'});
 assert.throws(()=>assertFoundryOAuthCallback(callback+'?error=server_error&error_description=private+detail',callback),
  {message:'Foundry could not complete sign-in.'});
});

test('a successful OAuth callback and ordinary application pages can continue',()=>{
 assert.doesNotThrow(()=>assertFoundryOAuthCallback(callback+'?code=opaque&state=opaque',callback));
 assert.doesNotThrow(()=>assertFoundryOAuthCallback('https://irma.example/?error=access_denied',callback));
});
