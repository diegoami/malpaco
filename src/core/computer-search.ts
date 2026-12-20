import type {ComputerStrategicView} from './computer-view';
import {estimateAttackCampaign,CAMPAIGN_SCALE,CAMPAIGN_MAX_CELLS} from './computer-campaign';
import {LOOKAHEAD_PARAMETERS,planTurn} from './computer-lookahead';
import type {BoardCost,LookaheadParameters,TurnLookahead} from './computer-lookahead';

/** [designed] T195 `hard-c4`: T187's whole-turn lookahead with a model of the opponents' replies.
 * The lookahead's exposure term sees the worst single threat to a board. Here each opponent seat,
 * in turn order, is also given one attack on the board a plan leaves: the one worth most to
 * itself, by its chance of capturing (the exact campaign model; its income on the attacking
 * stack, the evaluator's all-on-one-source hypothesis) times what the country is worth to it
 * (land, income swing over the horizon, an elimination), over every target it borders, the other
 * opponents included. A plan pays the expected loss of that attack only when its target is ours,
 * so an opponent with a better target elsewhere does not hit us. Replies are independent: one
 * does not change the board the next opponent sees, and a country may be lost to two. The values
 * are the lookahead's own (landValue, incomeHorizon, eliminationValue); `replyPercent` weighs the
 * cost against the rest of the board's value. Searched: computer.md gives no opponent model and
 * the T194 diagnosis names "modelling the opponents' replies" as untried; 100 is the unweighted
 * value, and the report lists every other weight tried on the development seeds (never on
 * `strength`). Reads public facts only; no stream. */
export const SEARCH_PARAMETERS=Object.freeze({
 replyPercent:100,
});
export type SearchParameters={readonly [K in keyof typeof SEARCH_PARAMETERS]:number};

/** One decision's reply model. The campaign results are cached by (attackers, defenders) for this
 * decision only: nothing is kept between decisions. */
export function replyCost(view:ComputerStrategicView,search:SearchParameters=SEARCH_PARAMETERS,lookahead:LookaheadParameters=LOOKAHEAD_PARAMETERS):BoardCost {
 const me=view.playerId,S=CAMPAIGN_SCALE,strategy=view.strategy;
 const cache=new Map<string,number|null>();
 /** The chance (in S) that `a` armies capture a country of `d` in the turn's exchanges, and the
  * evaluator cells spent finding it (0 when cached); null when the campaign model cannot say. */
 function capture(a:number,d:number,left:number):{p:number;cells:number}|null{
  const key=`${a}|${d}`;
  if(cache.has(key)){const p=cache.get(key)!;return p===null?null:{p,cells:0};}
  // A campaign may spend up to CAMPAIGN_MAX_CELLS: refuse it when the decision's cells left (less
  // what this board has spent) could not cover that, as the lookahead does before its own.
  if(left<CAMPAIGN_MAX_CELLS)return null;
  const campaign=estimateAttackCampaign({...view,playerId:'attacker',phase:'attack',pendingRaid:false,pendingDiscard:false,pendingCapture:false,
   countries:[{id:'a',owner:'attacker',armies:a,neighbours:['d']},{id:'d',owner:'defender',armies:d,neighbours:['a']}],attackPairs:[],movePairs:[],
   attacksThisTurn:0,attackBudget:view.attackBudget,strategy:{...strategy,capture:null}},'a','d');
  if(campaign.kind!=='bounded'){cache.set(key,null);return null;}
  const p=Math.floor((campaign.capture.lower+campaign.capture.upper)/2);
  cache.set(key,p);return {p,cells:campaign.cells};
 }
 return (board,cellsLeft)=>{
  if(!me)return null;
  // A weight of zero charges nothing and does no campaign work: the decision is the lookahead's.
  if(search.replyPercent===0)return {cost:0,cells:0};
  const cs=board.countries,byId=new Map(cs.map(c=>[c.id,c]));
  const owned=new Map<string,number>();for(const c of cs)owned.set(c.owner,(owned.get(c.owner)??0)+1);
  const income=(owner:string,changed?:string,newOwner?:string):number=>{
   const belongs=(id:string)=>(id===changed?newOwner:byId.get(id)?.owner)===owner;
   const count=cs.filter(c=>belongs(c.id)).length;
   if(!count||strategy.turnSequence!=='reinforcement')return 0;
   return Math.max(2,Math.floor(count/strategy.reinforcementDivisor))+strategy.islands.filter(i=>i.provinces.length&&i.provinces.every(belongs)).reduce((n,i)=>n+i.bonus,0);
  };
  const order=strategy.turnOrder.filter(id=>id!==me&&owned.has(id));
  for(const id of [...owned.keys()].sort())if(id!==me&&!order.includes(id))order.push(id);
  const minArmies=strategy.combat.minArmiesToAttack;
  let cost=0,cells=0;
  for(const o of order){
   const bonus=income(o);
   let best:{ev:number;p:number;to:string;from:string}|null=null;
   for(const from of cs.filter(c=>c.owner===o).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)){
    const a=from.armies+bonus;
    if(a<minArmies)continue;
    for(const to of [...from.neighbours].sort()){
     const target=byId.get(to);
     if(!target||target.owner===o||a<=target.armies)continue;
     const r=capture(a,target.armies,cellsLeft-cells);
     if(!r)return null;
     cells+=r.cells;
     const gain=lookahead.landValue+lookahead.incomeHorizon*(income(o,to,o)-bonus+income(target.owner)-income(target.owner,to,o))
      +Number(owned.get(target.owner)===1)*lookahead.eliminationValue;
     const ev=r.p*gain;
     if(gain>0&&(!best||ev>best.ev))best={ev,p:r.p,to,from:from.id};
    }
   }
   if(!best)continue;
   const lost=byId.get(best.to)!;
   if(lost.owner!==me)continue;
   const loss=lookahead.landValue+lookahead.incomeHorizon*(income(me)-income(me,best.to,o));
   cost+=Math.floor(best.p*loss*search.replyPercent/100);
  }
  return Number.isSafeInteger(cost)?{cost,cells}:null;
 };
}

/** hard-c4's whole-turn plan: T187's lookahead with the reply model charged to every board. */
export function planSearchTurn(view:ComputerStrategicView,search:SearchParameters=SEARCH_PARAMETERS,lookahead:LookaheadParameters=LOOKAHEAD_PARAMETERS):TurnLookahead {
 return planTurn(view,lookahead,replyCost(view,search,lookahead));
}
