import type {ComputerStrategicView} from './computer-view';
import {estimateCapturePath} from './computer-risk';

/**
 * T185 Hard candidate, threat response (owner decisions #499, decision 3; computer.md "The
 * leader check" companion defence; #341 slice 1). A threat is an owned country that an adjacent
 * enemy stack can take next turn above a tolerance: the exact capture-probability bounds of
 * computer-risk's model (one enemy source at a time, legal paths, no independence assumption
 * across stacks), evaluated from the enemy's side on the same public view.
 */

/** [designed] The capture lower bound (of CAPTURE_RISK_SCALE) above which a threat must be
 * answered. Searched: OFFENSIVE_PARAMETERS.riskTolerance uses 500_000 as its exposure
 * tolerance (T137), so the same half-the-board confidence marks a threat worth answering. */
export const THREAT_TOLERANCE=500_000;

/** [designed] The answering attack's capture lower bound for the odds to "favour" it. Searched:
 * above the threat tolerance with a margin, so an answer does not trade a sure loss for a
 * coin flip; dev seeds 0–7 may tune it (T185 hazards), the strength cohort stays untouched. */
export const THREAT_ATTACK_ODDS=600_000;

export interface Threat {
 readonly country:string;   // the owned country an enemy can take next turn
 readonly enemy:string;     // the adjacent enemy stack that threatens it
 readonly lower:number;     // capture probability lower bound, of CAPTURE_RISK_SCALE
 readonly upper:number;
}

/** Every threat on the board, worst first: highest capture lower bound, then the larger enemy
 * stack, then the threatened country's id. Pure; reads the public view only. */
export function findThreats(view:Pick<ComputerStrategicView,'countries'|'strategy'|'playerId'>):readonly Threat[] {
 const me=view.playerId;
 if(!me)return [];
 const byId=new Map(view.countries.map(c=>[c.id,c]));
 const threats:Threat[]=[];const seen=new Set<string>();
 for(const country of view.countries){
  if(country.owner!==me)continue;
  for(const id of country.neighbours){
   const enemy=byId.get(id);
   if(!enemy||enemy.owner===me||!enemy.armies)continue;
   const key=`${enemy.id}->${country.id}`;
   if(seen.has(key))continue;
   seen.add(key);
   // The enemy stack taking this country: the exact one-source tactic bounds, evaluated from
   // the enemy's side (estimateCapturePath checks ownership, adjacency and combat shape).
   const risk=estimateCapturePath(view,enemy.id,[country.id]);
   if(risk.kind==='bounded'&&risk.lower>=THREAT_TOLERANCE){
    threats.push({country:country.id,enemy:enemy.id,lower:risk.lower,upper:risk.upper});
   }
  }
 }
 return threats.sort((a,b)=>b.lower-a.lower
  ||(byId.get(b.enemy)!.armies)-(byId.get(a.enemy)!.armies)
  ||(a.country<b.country?-1:a.country>b.country?1:0));
}
