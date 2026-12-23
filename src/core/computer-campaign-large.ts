import type {Action} from './types';
import type {ComputerCountry,ComputerStrategicView} from './computer-view';
import {createArmyEvaluator} from './computer-army-evaluation';
import {planMovement} from './computer-positioning';
import {reserveTransfer} from './computer-movement';
import {campaignMinimum,estimateAttackCampaign,CAMPAIGN_MAX_CELLS,CAMPAIGN_SCALE} from './computer-campaign';
import {OFFENSIVE_PARAMETERS} from './computer-offensive';

/** [designed] T186: where T137's offensive planner stops on its work budget (#373: 59-75% of
 * attack decisions), rank the same campaigns anyway. Same shortlist, ordering, stop value and
 * utility constants as planOffensive; the work limits are larger and declared here, and each
 * campaign is summarised by two boards instead of one per terminal board. Searched: the campaign
 * model's own cap cannot be reached under the product's exchange budget (at most the province
 * count per turn, so at most 97x97 cells), so the fallback comes from evaluating every terminal
 * board; the summary removes that cost. Dev seeds 0-7 may tune the limits. */
export const LARGE_OFFENSIVE_PARAMETERS=Object.freeze({
 maxPairs:OFFENSIVE_PARAMETERS.maxPairs,maxPositions:64,modelCellBudget:4_194_304,campaignReserve:CAMPAIGN_MAX_CELLS,
 maxCountries:OFFENSIVE_PARAMETERS.maxCountries,riskTolerance:OFFENSIVE_PARAMETERS.riskTolerance,incomeHorizon:OFFENSIVE_PARAMETERS.incomeHorizon,
 maxEnemySources:OFFENSIVE_PARAMETERS.maxEnemySources,landValue:OFFENSIVE_PARAMETERS.landValue,
 ownCasualtyValue:OFFENSIVE_PARAMETERS.ownCasualtyValue,enemyCasualtyValue:OFFENSIVE_PARAMETERS.enemyCasualtyValue,
 firstCardValue:OFFENSIVE_PARAMETERS.firstCardValue,eliminationValue:OFFENSIVE_PARAMETERS.eliminationValue,
});

export interface LargeOffensiveDecision {
 readonly action:Action|null;
 /** candidate: a ranked attack; stop: the evaluated attacks are worth less than stopping, so the
  * turn's stop action stands; budget/unsupported: this planner gives up too (the script then
  * plays, as for Standard); phase: nothing to rank. */
 readonly reason:'candidate'|'stop'|'phase'|'unsupported'|'budget';
 readonly modelCells:number;readonly positions:number;readonly pairs:number;
 /** The chosen attack's expected gain over stopping, if an attack was chosen: an interval over
  * the campaign's capture and casualty bounds, where planOffensive's per-terminal figure is a
  * bound and this two-board summary is an estimate. */
 readonly utility:{readonly lower:number;readonly upper:number;readonly scale:number}|null;
}
type Attack=Extract<Action,{kind:'attack'}>;
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;

/** Rank the planned campaigns where planOffensive gave up on budget. A campaign's exact terminal
 * list is summarised into its two branches, captured and not, each judged on the board the branch
 * leaves in expectation (losses at their conditional expectation; the engine's default move-in):
 * two board evaluations per campaign where planOffensive makes one per terminal board. The
 * expected casualties themselves stay exact. Utility is the same designed proxy as
 * planOffensive's (land, income, exposure, casualties, first card, elimination), not expected game
 * wins. Pure; reads the public view only. */
export function planOffensiveLarge(view:ComputerStrategicView):LargeOffensiveDecision {
 const p=LARGE_OFFENSIVE_PARAMETERS,S=CAMPAIGN_SCALE,me=view.playerId;
 let modelCells=0,positions=0,pairs=0,failed:'budget'|'unsupported'|null=null;
 const result=(reason:LargeOffensiveDecision['reason'],action:Action|null=null,
  utility:LargeOffensiveDecision['utility']=null):LargeOffensiveDecision=>({action,reason,modelCells,positions,pairs,utility});
 if(!me||view.phase!=='attack'||view.pendingRaid||view.pendingDiscard||view.pendingCapture||view.attacksThisTurn>=view.attackBudget)return result('phase');
 if(view.cardStage&&[view.drawCount,view.discardCount].some(n=>!Number.isSafeInteger(n)||n<0))return result('unsupported');
 const player=me,byId=new Map(view.countries.map(c=>[c.id,c]));
 // T196: under the forfeit rule a two-army source has no campaign and must not fill the shortlist.
 const minArmies=campaignMinimum(view.strategy.combat);
 const attacks=view.attackPairs.filter(a=>{const armies=byId.get(a.from)?.armies??0;return armies>=minArmies&&armies>(byId.get(a.to)?.armies??0);})
  .sort((a,b)=>byId.get(a.to)!.armies-byId.get(b.to)!.armies||byId.get(b.from)!.armies-byId.get(a.from)!.armies||cmp(`${a.from}/${a.to}`,`${b.from}/${b.to}`));
 if(!attacks.length)return result('phase');
 const setup=createArmyEvaluator(view,{...OFFENSIVE_PARAMETERS,modelCellBudget:p.modelCellBudget},{defenseOnly:true});
 if(setup.kind==='unsupported')return result('unsupported');
 if(setup.kind==='terminal')return result('candidate',{kind:'endTurn'});
 for(const a of attacks){const from=byId.get(a.from),to=byId.get(a.to);if(!from||!to||from.owner!==player||to.owner===player||!from.neighbours.includes(to.id))return result('unsupported');}
 const countries=setup.countries;
 function projection(cs:readonly ComputerCountry[]):ComputerStrategicView {
  return {playerId:me,phase:'attack',cardStage:view.cardStage,pendingCapture:false,pendingDiscard:false,pendingRaid:false,
   ownHand:[],handCounts:{},drawCount:0,discardCount:0,discardTop:null,reinforcementPool:0,countries:cs,attackPairs:[],movePairs:[],
   attacksThisTurn:view.attacksThisTurn,attackBudget:view.attackBudget,strategy:view.strategy};
 }
 function income(owner:string,cs:readonly ComputerCountry[]):number {
  const ids=new Set(cs.filter(c=>c.owner===owner).map(c=>c.id));
  if(!ids.size||view.strategy.turnSequence!=='reinforcement')return 0;
  return Math.max(2,Math.floor(ids.size/view.strategy.reinforcementDivisor))+view.strategy.islands.filter(i=>i.provinces.length&&i.provinces.every(id=>ids.has(id))).reduce((n,i)=>n+i.bonus,0);
 }
 const won=(cs:readonly ComputerCountry[])=>{const count=cs.filter(c=>c.owner===player).length;return count===cs.length||view.strategy.dominationTarget!==null&&count>=view.strategy.dominationTarget;};
 /** Land and income less exposure, as planOffensive's value(): one board evaluation. */
 function value(cs:readonly ComputerCountry[]):number|null {
  if(positions>=p.maxPositions){failed='budget';return null;}positions++;
  const v=projection(cs),ev=createArmyEvaluator(v,{maxCountries:p.maxCountries,riskTolerance:p.riskTolerance,incomeHorizon:p.incomeHorizon,
   maxEnemySources:p.maxEnemySources,modelCellBudget:p.modelCellBudget-modelCells},{defenseOnly:true});
  if(ev.kind==='unsupported'){failed='unsupported';return null;}
  let exposure=0;
  if(ev.kind==='ready'){
   const score=ev.assess({countries:cs,strategy:v.strategy});modelCells+=ev.modelCells;
   if(ev.stopped){failed=ev.stopped;return null;}exposure=score.risks[0]??0;
  }
  const n=(cs.filter(c=>c.owner===player).length*p.landValue+p.incomeHorizon*income(player,cs))*S-exposure;
  if(!Number.isSafeInteger(n)){failed='unsupported';return null;}return n;
 }
 // Reserve the constituent maximum before a call; never exceed aggregate work.
 const stop=planMovement(view,{afterStopping:true});modelCells+=stop.modelCells;positions+=stop.candidates;
 if(stop.reason==='budget'||stop.reason==='unsupported')return result(stop.reason);
 const stopAction=stop.action??reserveTransfer(view)??{kind:'endTurn' as const};
 const moved=stopAction.kind==='friendlyMove'?(stopAction.amount??byId.get(stopAction.from)!.armies-1):0;
 const stopCountries=countries.map(c=>({id:c.id,owner:c.owner,neighbours:c.neighbours,
  armies:c.armies+(stopAction.kind==='friendlyMove'?(c.id===stopAction.from?-moved:c.id===stopAction.to?moved:0):0)}));
 const stopValue=value(stopCountries);if(stopValue===null)return result(failed!);
 const ownIncome=income(player,countries);
 const ownerCount=(id:string)=>countries.filter(c=>c.owner===id).length;
 const swing=(a:Attack)=>{const enemy=byId.get(a.to)!.owner,changed=countries.map(c=>c.id===a.to?{...c,owner:player}:c);return income(player,changed)-ownIncome+income(enemy,countries)-income(enemy,changed);};
 const swings=new Map(attacks.map(a=>[a,swing(a)]));if([...swings.values()].some(n=>!Number.isSafeInteger(n)))return result('unsupported');
 const remaining=view.attackBudget-view.attacksThisTurn;
 const ordered=[...attacks].sort((a,b)=>Number(ownerCount(byId.get(b.to)!.owner)===1)-Number(ownerCount(byId.get(a.to)!.owner)===1)
  ||Number(byId.get(b.to)!.armies<=remaining)-Number(byId.get(a.to)!.armies<=remaining)||swings.get(b)!-swings.get(a)!
  ||byId.get(a.to)!.armies-byId.get(b.to)!.armies||byId.get(b.from)!.armies-byId.get(a.from)!.armies||cmp(a.from,b.from)||cmp(a.to,b.to));
 const choices=[attacks[0]!];for(const a of ordered)if(choices.length<p.maxPairs&&!choices.some(b=>a.from===b.from&&a.to===b.to))choices.push(a);
 pairs=choices.length;
 let best:Action=stopAction,bestWin=0,bestUpperWin=0,bestLower=0,bestUpper=0;
 for(const a of choices){
  if(p.modelCellBudget-modelCells<p.campaignReserve)return result('budget');
  const campaign=estimateAttackCampaign(view,a.from,a.to);
  if(campaign.kind==='unknown')return result(campaign.reason==='budget'?'budget':'unsupported');modelCells+=campaign.cells;
  const source=byId.get(a.from)!,target=byId.get(a.to)!,available=Math.max(0,source.armies-1);
  const enemy=target.owner;
  const bonus=Number(!!view.cardStage&&!view.strategy.capturedThisTurn&&(view.drawCount>0||view.discardCount>0))*p.firstCardValue+Number(ownerCount(enemy)===1)*p.eliminationValue;
  // Each branch's expected losses, conditional on that branch (the branch's terminals weighted by
  // their bounds; a branch with no terminal is never reached).
  let ownCaptured=0,ownStopped=0,enemyStopped=0;
  for(const t of campaign.terminals){
   if(t.captured)ownCaptured+=t.lower*t.ownLosses;
   else{ownStopped+=t.upper*t.ownLosses;enemyStopped+=t.upper*t.enemyLosses;}
  }
  const capL=campaign.capture.lower,capU=campaign.capture.upper,failU=S-capL;
  // Captured in expectation: the source keeps one army, the rest moves in (the engine's default).
  const capturedBoard=capU>0?countries.map(c=>c.id===a.from?{...c,armies:1}
   :c.id===a.to?{...c,owner:player,armies:Math.max(1,available-(capL>0?Math.floor(ownCaptured/capL):0))}:c):null;
  // Not captured in expectation: both stacks keep their expected survivors.
  const stoppedBoard=capU<S?countries.map(c=>c.id===a.from?{...c,armies:Math.max(1,c.armies-(failU>0?Math.floor(ownStopped/failU):0))}
   :c.id===a.to?{...c,armies:Math.max(1,c.armies-(failU>0?Math.floor(enemyStopped/failU):0))}:c):null;
  const capturedValue=capturedBoard===null?0:value(capturedBoard);if(capturedValue===null)return result(failed!);
  const stoppedValue=stoppedBoard===null?0:value(stoppedBoard);if(stoppedValue===null)return result(failed!);
  const capturedGain=capturedValue-stopValue+bonus*S,stoppedGain=stoppedValue-stopValue;
  /** Expected gain over stopping at a captured weight w, from the campaign's casualty bounds. */
  const gainAt=(w:number,upper:boolean)=>{
   const mixed=upper?Math.ceil((w*capturedGain+(S-w)*stoppedGain)/S):Math.floor((w*capturedGain+(S-w)*stoppedGain)/S);
   return mixed+(upper?campaign.enemyLosses.upper*p.enemyCasualtyValue-campaign.ownLosses.lower*p.ownCasualtyValue
    :campaign.enemyLosses.lower*p.enemyCasualtyValue-campaign.ownLosses.upper*p.ownCasualtyValue);
  };
  const lower=Math.min(gainAt(capL,false),gainAt(capU,false)),upper=Math.max(gainAt(capL,true),gainAt(capU,true));
  if(![lower,upper].every(Number.isSafeInteger))return result('unsupported');
  let winLower=0,winUpper=0;
  if(capturedBoard&&won(capturedBoard)){winLower=Math.min(S,capL);winUpper=Math.min(S,capU);}
  if(winLower>bestWin||winLower===bestWin&&lower>bestLower){best={...a};bestWin=winLower;bestUpperWin=winUpper;bestLower=lower;bestUpper=upper;}
 }
 return best.kind==='attack'?result('candidate',best,{lower:bestLower,upper:Math.max(bestLower,bestUpper),scale:S}):result('stop',stopAction);
}
