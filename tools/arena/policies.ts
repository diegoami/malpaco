import type {Action} from '../../src/core/types';
import type {ComputerStrategicView} from '../../src/core/computer-view';
import {decideTacticalAction} from '../../src/core/computer';
import {decideHardAction,HARD_PARAMETERS} from '../../src/core/computer-hard';
import {CARD_PARAMETERS} from '../../src/core/computer-cards-plan';
import {LARGE_OFFENSIVE_PARAMETERS} from '../../src/core/computer-campaign-large';
import {SEARCH_PARAMETERS} from '../../src/core/computer-search';
import type {SearchParameters} from '../../src/core/computer-search';
import {LOOKAHEAD_PARAMETERS} from '../../src/core/computer-lookahead';
import type {LookaheadParameters} from '../../src/core/computer-lookahead';

/** [designed] T194's heavy-search probe: hard-c3's decisions with T187's lookahead at shortlists 8,
 * 4 and 2 and a 256-position budget (#519). The evaluator-cell budget grows with the positions
 * (eight times T187's 32 and its cells), so the positions stay the limit that binds; searched:
 * #519 names only the shortlists and the positions. A measuring instrument, never a candidate. */
/** [designed] T195's weight tunings of hard-c4 on the development seeds: the reply cost at a quarter and at
 * three times its unweighted value. Measuring instruments, never candidates; the report lists them. */
export const REPLY_WEIGHTS:Readonly<Record<string,SearchParameters>>=Object.freeze({'probe-c4-r25':Object.freeze({replyPercent:25}),'probe-c4-r300':Object.freeze({replyPercent:300})});
export const HEAVY_LOOKAHEAD:LookaheadParameters=Object.freeze({...LOOKAHEAD_PARAMETERS,shortlist:Object.freeze([8,4,2]),
 maxPositions:256,modelCellBudget:LOOKAHEAD_PARAMETERS.modelCellBudget*8});
import {avoidForfeit} from '../../src/core/computer-levels';
import {baseline031} from './frozen-031';
import {planAllocation,ALLOCATION_PARAMETERS} from '../../src/core/computer-allocation';
import {planMovement,MOVEMENT_PARAMETERS} from '../../src/core/computer-positioning';
import {planOffensive,OFFENSIVE_PARAMETERS} from '../../src/core/computer-offensive';
export {baseline031} from './frozen-031';

/** Research registry, not player-facing personalities or ranked strength levels. */
export const POLICY_DESCRIPTORS:Readonly<Record<string,{
 readonly purpose:string;readonly sourceCommit?:string;readonly sourceHashes?:Readonly<Record<string,string>>;
 readonly parameters?:Readonly<Record<string,number>>;
}>>=Object.freeze({
 'standard-v1':{purpose:'T184 production Standard chooser (decideTacticalAction): today\'s computer, decision for decision; the yardstick level the strength gates measure against',sourceCommit:'73093c3201d9cb94a7f5ac28c666152ee76b390f',sourceHashes:{
  'src/core/computer.ts':'9a9c381bc9eedfeac329c66f49a4d0783d741e3fe794103229e8e423aac1662e',
  'src/core/computer-allocation.ts':'297295a9785804e89d4fa0b72da3d133653cc37574681245553cee1cf0e863b3',
  'src/core/computer-offensive.ts':'78d3b17bad005193a00185b07e68ceb83ea6737eae087b402415597845220915',
  'src/core/computer-positioning.ts':'2d9c7abf7b0873ba713d61a94dcec8eabfc210e92b610802d03a32780eb86ad1',
  'src/core/computer-movement.ts':'b5807d32b3577f54d0e4085580207f019b9849edea5a5003645a74540e23ad99',
  'src/core/computer-view.ts':'8940e23fdcbbf49e911376d977debc950710664e800d24c128b2fa0140124d32',
 }},
 'hard-c1':{purpose:'T185 arena-only Hard candidate: Standard\'s composition plus the leader check and the threat response; no adoption claim',parameters:Object.fromEntries([...Object.entries(HARD_PARAMETERS).map(([k,v])=>[`hard.${k}`,v])])},
 'hard-c2':{purpose:'T186 arena-only Hard candidate: hard-c1 plus card timing (computer.md A7/A10); no adoption claim',parameters:Object.fromEntries([...Object.entries(HARD_PARAMETERS).map(([k,v])=>[`hard.${k}`,v]),...Object.entries(CARD_PARAMETERS).map(([k,v])=>[`cards.${k}`,v])])},
 'hard-c2x':{purpose:'T186 arena-only Hard candidate: hard-c2 plus attack coverage where Standard\'s offensive planner stops on its work budget; no adoption claim',parameters:Object.fromEntries([...Object.entries(HARD_PARAMETERS).map(([k,v])=>[`hard.${k}`,v]),...Object.entries(CARD_PARAMETERS).map(([k,v])=>[`cards.${k}`,v]),...Object.entries(LARGE_OFFENSIVE_PARAMETERS).map(([k,v])=>[`large.${k}`,v])])},
 'hard-c3':{purpose:'T186/T187 arena-only Hard candidate: hard-c2 plus a bounded look at the whole turn in place of the single-battle attack planner; no adoption claim',parameters:Object.fromEntries([...Object.entries(HARD_PARAMETERS).map(([k,v])=>[`hard.${k}`,v]),...Object.entries(CARD_PARAMETERS).map(([k,v])=>[`cards.${k}`,v]),...Object.entries(LOOKAHEAD_PARAMETERS).filter(([,v])=>typeof v==='number').map(([k,v])=>[`lookahead.${k}`,v as number])])},
 'hard-c4':{purpose:'T195 arena-only Hard candidate: hard-c3 plus a model of the opponents\' replies scoring each plan\'s end board; no adoption claim',parameters:Object.fromEntries([...Object.entries(HARD_PARAMETERS).map(([k,v])=>[`hard.${k}`,v]),...Object.entries(CARD_PARAMETERS).map(([k,v])=>[`cards.${k}`,v]),...Object.entries(LOOKAHEAD_PARAMETERS).filter(([,v])=>typeof v==='number').map(([k,v])=>[`lookahead.${k}`,v as number]),...Object.entries(SEARCH_PARAMETERS).map(([k,v])=>[`search.${k}`,v])])},
 ...Object.fromEntries(Object.entries(REPLY_WEIGHTS).map(([id,w])=>[id,{purpose:`T195 measuring instrument, never a candidate: hard-c4 with the reply cost at ${w.replyPercent}% of its unweighted value`,parameters:Object.fromEntries([...Object.entries(SEARCH_PARAMETERS),...Object.entries(w)].map(([k,v])=>[`search.${k}`,v]))}])),
 'probe-heavy-c3':{purpose:'T194 measuring instrument, never a candidate: hard-c3 with the heavy lookahead (shortlists 8/4/2, 256 positions) for the ceiling of decisions by search',parameters:Object.fromEntries([...Object.entries(HEAVY_LOOKAHEAD).filter(([,v])=>typeof v==='number').map(([k,v])=>[`lookahead.${k}`,v as number]),...HEAVY_LOOKAHEAD.shortlist.map((n,i)=>[`lookahead.shortlist.${i}`,n])])},
 'baseline-031':{purpose:'Frozen released v0.3.1 decision/card/reserve logic',sourceCommit:'6e75ad9cff3529b3bb13d1dff31a336a86c64627',sourceHashes:{
  'src/core/computer.ts':'0a468ff9e85cb956a7df36219d960cc753f7ac81b48657de0c896ed458a38e0b',
  'src/core/computer-movement.ts':'b5807d32b3577f54d0e4085580207f019b9849edea5a5003645a74540e23ad99',
  'src/core/cards.ts':'25bd5df153885e8ae1445bbd41bed52dbf7ce9a2c97c1b8bb19a97326455fd57',
 }},
 'hold-v1':{purpose:'Diagnostic: baseline cards, first-ID placement, no ordinary attack/final transfer'},
 'largest-gap-v1':{purpose:'Diagnostic: baseline except largest positive source-target army-gap attack'},
 'tactical-v1':{purpose:'Experimental T137 campaign objective/stopping plus allocation/movement; no adoption claim',parameters:Object.fromEntries([...Object.entries(ALLOCATION_PARAMETERS).map(([k,v])=>[`allocation.${k}`,v]),...Object.entries(MOVEMENT_PARAMETERS).map(([k,v])=>[`movement.${k}`,v]),...Object.entries(OFFENSIVE_PARAMETERS).map(([k,v])=>[`offensive.${k}`,v])])},
 'movement-v1':{purpose:'Experimental T135 movement plus allocation-v1; frozen attacks/cards, no adoption claim',parameters:Object.fromEntries([...Object.entries(ALLOCATION_PARAMETERS).map(([k,v])=>[`allocation.${k}`,v]),...Object.entries(MOVEMENT_PARAMETERS).map(([k,v])=>[`movement.${k}`,v])])},
 'allocation-v1':{purpose:'Experimental T133 allocation/capture; frozen fallback, no adoption/strength claim',parameters:ALLOCATION_PARAMETERS},
});
/** T191: every arena policy, frozen comparators included, is the same player with the forfeit guard around it:
 * with the rule off the guard passes the decision through; with it on, no seat attacks from two armies. */
export function decideArenaPolicy(id:string,view:ComputerStrategicView):Action|null {
 if(!Object.hasOwn(POLICY_DESCRIPTORS,id))throw Error(`Unknown policy ${id}`);
 return avoidForfeit(view,v=>decideUnguarded(id,v));
}
function decideUnguarded(id:string,view:ComputerStrategicView):Action|null {
 if(!Object.hasOwn(POLICY_DESCRIPTORS,id))throw Error(`Unknown policy ${id}`);
 if(id==='standard-v1')return decideTacticalAction(view);
 if(id==='hard-c1')return decideHardAction(view);
 if(id==='hard-c2')return decideHardAction(view,'hard-c2');
 if(id==='hard-c2x')return decideHardAction(view,'hard-c2x');
 if(id==='hard-c3')return decideHardAction(view,'hard-c3');
 if(id==='hard-c4')return decideHardAction(view,'hard-c4');
 if(REPLY_WEIGHTS[id])return decideHardAction(view,'hard-c4',LOOKAHEAD_PARAMETERS,REPLY_WEIGHTS[id]);
 if(id==='probe-heavy-c3')return decideHardAction(view,'hard-c3',HEAVY_LOOKAHEAD);
 if(id==='tactical-v1'){
  const action=planAllocation(view).action??baseline031(view);
  const offensive=planOffensive(view);if(offensive.action)return offensive.action;
  return action?.kind==='friendlyMove'||action?.kind==='endTurn'?planMovement(view).action??action:action;
 }
 if(id==='movement-v1'){
  const action=planAllocation(view).action??baseline031(view);
  return action?.kind==='friendlyMove'||action?.kind==='endTurn'?planMovement(view).action??action:action;
 }
 if(id==='allocation-v1')return planAllocation(view).action??baseline031(view);
 const action=baseline031(view);
 if(id==='baseline-031'||!action||view.pendingRaid||view.pendingDiscard||view.pendingCapture)return action;
 if(id==='hold-v1'){
  if(view.phase==='attack')return {kind:'endTurn'};
  if(view.phase==='reinforce'&&view.reinforcementPool>0){
   const country=view.countries.filter(c=>c.owner===view.playerId).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)[0];
   return country?{kind:'reinforce',province:country.id,amount:view.reinforcementPool}:null;
  }
 }
 if(id==='largest-gap-v1'&&view.phase==='attack'&&view.attacksThisTurn<view.attackBudget){
  const countries=new Map(view.countries.map(c=>[c.id,c]));
  const gap=(a:Extract<Action,{kind:'attack'}>)=>countries.get(a.from)!.armies-countries.get(a.to)!.armies;
  const key=(a:Extract<Action,{kind:'attack'}>)=>`${a.from}/${a.to}`;
  const choices=view.attackPairs.filter(a=>gap(a)>0).sort((a,b)=>gap(b)-gap(a)||(key(a)<key(b)?-1:key(a)>key(b)?1:0));
  if(choices[0])return {...choices[0]};
 }
 return action;
}
