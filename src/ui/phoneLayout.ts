/**
 * T208 [designed] (owner choice, 2026-12-27): on a phone the map takes the screen. Portrait keeps two
 * slim bars, landscape two side rails. styles.css carries the same two queries.
 */
export const PHONE_PORTRAIT='(orientation: portrait) and (max-width: 600px)';
export const PHONE_LANDSCAPE='(orientation: landscape) and (min-width: 520px) and (min-height: 300px) and (max-height: 500px)';
export function phoneLayout():'portrait'|'landscape'|null {
 if(typeof matchMedia!=='function')return null;
 return matchMedia(PHONE_PORTRAIT).matches?'portrait':matchMedia(PHONE_LANDSCAPE).matches?'landscape':null;
}
/** Calls `changed` when a turn or resize enters or leaves a phone layout; returns the unsubscribe. */
export function onPhoneLayoutChange(changed:()=>void):()=>void {
 if(typeof matchMedia!=='function')return ()=>{};
 const queries=[matchMedia(PHONE_PORTRAIT),matchMedia(PHONE_LANDSCAPE)];
 for(const q of queries)q.addEventListener?.('change',changed);
 return ()=>{for(const q of queries)q.removeEventListener?.('change',changed);};
}
