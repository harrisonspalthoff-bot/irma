/** Stop before starting another authorization request after a failed callback. */
export function assertFoundryOAuthCallback(locationUrl,redirectUrl){
 const location=new URL(locationUrl);
 const callback=new URL(redirectUrl);
 if(location.origin!==callback.origin||location.pathname!==callback.pathname)return;
 const error=location.searchParams.get('error');
 if(error==='access_denied')throw new Error('Foundry sign-in was declined.');
 if(error)throw new Error('Foundry could not complete sign-in.');
}
