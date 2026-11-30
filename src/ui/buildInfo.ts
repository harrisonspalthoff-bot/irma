/** Injected by vite.config.ts from package.json and tools/build-stamp.mjs (short commit, '-dirty' for uncommitted changes); 'dev' when unavailable. */
declare const __IRMA_VERSION__:string|undefined;
declare const __IRMA_COMMIT__:string|undefined;
export const APP_VERSION=typeof __IRMA_VERSION__==='string'&&__IRMA_VERSION__?__IRMA_VERSION__:'dev';
export const APP_COMMIT=typeof __IRMA_COMMIT__==='string'&&__IRMA_COMMIT__?__IRMA_COMMIT__:'dev';
/** Shown in the page footer and the board brief so a deployed build can be matched to its commit. */
export const BUILD_LABEL='IRMA '+APP_VERSION+' ('+APP_COMMIT+')';
