import type {ComputerStrategicView} from './computer-view';

/**
 * T185 Hard candidate, leader check (owner decisions #499, decision 3; computer.md "The leader
 * check", A5/A16; #341 slices 1–3). A seat is a leader when it holds at least LEADER_COUNTRIES
 * countries, or when its adjusted count is at least LEADER_ADJUSTED and at least LEADER_RATIO
 * times the next largest seat's count. The adjusted count is countries minus the deal's handicap
 * transfer, which is 0 in the product (no screen sets options.humanShare and the public view
 * carries no share field), so the adjusted count is the plain count (review R6a).
 *
 * Public counts only: no hidden cards, draw order, RNG or seat kinds — the view has no kind
 * field, so the formula cannot treat a human leader differently from a computer leader.
 *
 * On 72- and 96-region maps both counts scale with the domination target. [designed] The factor
 * is the map's domination target over the 46-region target (dominationThreshold(46) =
 * floor((3·46+3)/4) = 35, victory.ts), rounded; with domination off (no target) it is the
 * country count over 46. Searched: the design states the thresholds at the product's 46-region
 * shape and no source states larger-map values.
 */
export const LEADER_COUNTRIES=28;  // computer.md "The leader check", A5: at least 28 countries.
export const LEADER_ADJUSTED=22;   // computer.md A16: adjusted count at least 22.
export const LEADER_RATIO=1.5;     // computer.md A16: at least 1.5 times the next largest.
const BASE_TARGET=35;              // dominationThreshold(46), the shape the design states.
const BASE_COUNTRIES=46;

/** The leader thresholds in force on a map of `countries` countries with `dominationTarget`. */
export function leaderThresholds(countries:number,dominationTarget:number|null):{countries:number;adjusted:number;ratio:number} {
 const countFactor=dominationTarget!==null?dominationTarget/BASE_TARGET:countries/BASE_COUNTRIES;
 return {countries:Math.round(LEADER_COUNTRIES*countFactor),adjusted:Math.round(LEADER_ADJUSTED*countFactor),ratio:LEADER_RATIO};
}

export interface LeaderSeat {readonly id:string;readonly countries:number}

/** The runaway seat, or null. Ties on the top count break to the smaller seat id, so the
 * detection is deterministic; the ratio test then fails against an equal count by design. */
export function findLeader(view:Pick<ComputerStrategicView,'countries'|'strategy'>):LeaderSeat|null {
 const thresholds=leaderThresholds(view.countries.length,view.strategy.dominationTarget);
 const counts=new Map<string,number>();
 for(const country of view.countries)if(country.owner)counts.set(country.owner,(counts.get(country.owner)??0)+1);
 const ranked=[...counts.entries()].sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:1));
 const top=ranked[0];
 if(!top)return null;
 const next=ranked[1]?.[1]??0;
 if(top[1]>=thresholds.countries)return {id:top[0],countries:top[1]};
 if(top[1]>=thresholds.adjusted&&top[1]>=thresholds.ratio*next)return {id:top[0],countries:top[1]};
 return null;
}
