/**
 * T208 [designed] (owner choice, 2026-12-27): on a phone the map takes the screen. Portrait keeps two
 * slim bars, landscape two side rails. T209 (owner, 2026-12-28): a tablet does the same, with larger
 * controls; only a touch screen counts, so a computer window keeps the panel. styles.css carries the same queries.
 */
export const PHONE_PORTRAIT='(orientation: portrait) and (max-width: 600px), (orientation: portrait) and (pointer: coarse) and (min-width: 601px) and (max-width: 1100px)';
export const PHONE_LANDSCAPE='(orientation: landscape) and (min-width: 520px) and (min-height: 300px) and (max-height: 500px), (orientation: landscape) and (pointer: coarse) and (min-height: 501px) and (max-height: 1100px)';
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
