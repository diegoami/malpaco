import {defaultOptions} from '../../src/core/options';
import {createGeographicGame} from '../../src/core/geographic-game';
import {islandRules} from '../../src/core/state';
import {apply} from '../../src/core/rules';
import {computerView} from '../../src/core/computer-view';
import {decideComputerAction} from '../../src/core/computer';
import {GEOGRAPHIC_EVENT_MATCH_IDENTITY,serializeVersionedMatch,deserializeVersionedMatch} from '../../src/core/match-save';
import type {GameState,WorldEventKind} from '../../src/core';
const found=new Map<WorldEventKind,{state:GameState;text:string}>();
export function eventFixture(kind:WorldEventKind){
 if(!found.size)for(let seed=0;seed<40&&found.size<4;seed++){
  const options={...defaultOptions(),seed,islandRules:1 as const,eventFrequency:'Often' as const},r=createGeographicGame(options,islandRules(options),{},2);if(!r.ok)continue;let state=r.state;
  for(let n=0;n<3500&&!state.result&&found.size<4;n++){
   const prior=state.events?.sequence??0,action=decideComputerAction(computerView(state));if(!action)throw Error('no legal policy action');const next=apply(state,action);if(!next.ok)throw Error(next.error);state=next.state;
   const e=state.events?.latest;
   if(e&&(e.kind!=='storm'||e.changes.some(c=>c.armiesAfter<c.armiesBefore))&&e.sequence>prior&&!found.has(e.kind)&&state.players[state.currentPlayer]!.kind==='computer'&&state.players.some(p=>p.kind==='human'&&!p.eliminated))found.set(e.kind,{state,text:serializeVersionedMatch(options,state.history,GEOGRAPHIC_EVENT_MATCH_IDENTITY)});
  }
 }
 const result=found.get(kind);if(!result)throw Error('No ordinary '+kind+' fixture');return result;
}

export function queuedEventFixture(){
 for(let seed=0;seed<30;seed++){
  const options={...defaultOptions(),seed,islandRules:1 as const,eventFrequency:'Often' as const},made=createGeographicGame(options,islandRules(options),{},2);if(!made.ok)continue;let state=made.state;
  for(let n=0;n<2500&&!state.result;n++){
   if(state.players[state.currentPlayer]!.kind==='human'&&state.phase==='attack'&&state.capturedThisTurn){
    const probe=apply(state,{kind:'endTurn'});
    if(probe.ok&&(probe.state.events?.sequence??0)>(state.events?.sequence??0))return {before:state,after:probe.state,text:serializeVersionedMatch(options,state.history,GEOGRAPHIC_EVENT_MATCH_IDENTITY)};
   }
   const action=decideComputerAction(computerView(state));if(!action)break;const next=apply(state,action);if(!next.ok)throw Error(next.error);state=next.state;
  }
 }
 throw Error('No legal card reward plus world event');
}

export function humanCaptureFixture(){
 for(let seed=0;seed<12;seed++){
  const options={...defaultOptions(),seed,islandRules:1 as const,eventFrequency:'Off' as const},made=createGeographicGame(options,islandRules(options),{},2);if(!made.ok)continue;let state=made.state;
  for(let n=0;n<1000&&!state.result;n++){
   if(state.pendingCapture&&state.players[state.currentPlayer]!.kind==='human')return {state,text:serializeVersionedMatch(options,state.history,GEOGRAPHIC_EVENT_MATCH_IDENTITY)};
   const action=decideComputerAction(computerView(state));if(!action)break;const next=apply(state,action);if(!next.ok)throw Error(next.error);state=next.state;
  }
 }throw Error('No human capture fixture');
}

export function humanHandFixture(){
 const f=eightArmyDrawFixture(),loaded=deserializeVersionedMatch(f.text);let state=f.after;
 for(let n=0;n<5000&&!state.result&&state.players[state.currentPlayer]!.kind==='computer';n++){const action=decideComputerAction(computerView(state));if(!action)throw Error('No action before human hand');const next=apply(state,action);if(!next.ok)throw Error(next.error);state=next.state;}
 if(state.result||state.players[state.currentPlayer]!.kind!=='human')throw Error('No live human hand');
 return {state,text:serializeVersionedMatch(loaded.options,state.history,loaded.identity)};
}

export function eightArmyDrawFixture(){
 for(let seed=0;seed<30;seed++){
  const options={...defaultOptions(),seed,islandRules:1 as const,eventFrequency:'Off' as const},made=createGeographicGame(options,islandRules(options),{},2);if(!made.ok)continue;let state=made.state;
  for(let n=0;n<500&&!state.result;n++){
   const player=state.players[state.currentPlayer]!;
   if(player.kind==='human'&&state.phase==='attack'&&state.capturedThisTurn&&!state.pendingCapture&&state.cards!.hands[player.id]!.length<5){
    const next=apply(state,{kind:'endTurn'});if(next.ok&&next.state.cards!.hands[player.id]!.at(-1)==='Compass'&&next.state.cards!.hands[player.id]!.length===state.cards!.hands[player.id]!.length+1)return {before:state,after:next.state,text:serializeVersionedMatch(options,state.history,GEOGRAPHIC_EVENT_MATCH_IDENTITY)};
    break;
   }
   const action=decideComputerAction(computerView(state));if(!action)break;const next=apply(state,action);if(!next.ok)throw Error(next.error);state=next.state;
  }
 }throw Error('No ordinary 8-army draw fixture');
}

/** Keep the human's sets to reach a full-hand discard through legal actions. */
export function fullHandBeforeReward():string {
 for(let seed=0;seed<30;seed++){
  const options={...defaultOptions(),seed,islandRules:1 as const,eventFrequency:'Off' as const};
  const made=createGeographicGame(options,islandRules(options),{},2);
  if(!made.ok)continue;
  let state=made.state;
  for(let n=0;n<2500&&!state.result;n++){
   const player=state.players[state.currentPlayer]!;
   if(player.kind==='human'&&state.phase==='attack'&&state.capturedThisTurn&&state.cards!.hands[player.id]!.length===5){
    const reward=apply(state,{kind:'endTurn'});
    if(reward.ok&&reward.state.cards?.pendingDiscard)return serializeVersionedMatch(options,state.history,GEOGRAPHIC_EVENT_MATCH_IDENTITY);
   }
   const action=player.kind==='human'&&state.phase==='cards'?{kind:'skipCards' as const}:decideComputerAction(computerView(state));
   if(!action)break;
   const next=apply(state,action);if(!next.ok)throw Error(next.error);state=next.state;
  }
 }
 throw Error('No ordinary full-hand discard fixture');
}
