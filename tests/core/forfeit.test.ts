import {describe,expect,it,test} from 'vitest';
import {apply,computerAction,computerView,createGeographicGame,defaultOptions,DeterministicRng,forfeitIslandRules,forfeitMatchIdentity,friendlySources,deserializeVersionedMatch,serializeVersionedMatch,islandRulesFor} from '../../src/core';
import type {CardKind,GameOptions,GameState} from '../../src/core';
import {position} from './helpers';

// T190: the original's failed attack (owner decisions #499, decision 7; C-CMB-09).
type Ties='reroll'|'defender';
const options=(ties:Ties,forfeit=true,change:Partial<GameOptions>={}):GameOptions=>({...defaultOptions(),seed:11,islandRules:1,eventFrequency:'Off',...(ties==='defender'?{combatPreset:'defender-v1' as const}:{}),...(forfeit?{failedAttack:'forfeit' as const}:{}),...change});
function start(o:GameOptions):GameState {const made=createGeographicGame(o,islandRulesFor(o),{},2);if(!made.ok)throw Error(made.errors.join('; '));return structuredClone(made.state);}
/** Seat `seat` attacks from two armies into `defenders`, with dice (a searched RNG state) that go `loser`'s way. */
function staged(o:GameOptions,seat:number,loser:'attacker'|'defender'='attacker',attackers=2,defenders=3){
 const s=start(o),me=s.players[seat]!.id;
 const from=s.map.provinces.find(p=>s.ownerOf[p.id]===me&&[...p.borders,...p.seaLanes].some(id=>s.ownerOf[id]!==me))!;
 const to=[...from.borders,...from.seaLanes].find(id=>s.ownerOf[id]!==me)!;
 s.currentPlayer=seat;s.phase='attack';s.reinforcementPool=0;s.armies[from.id]=attackers;s.armies[to]=defenders;
 for(let seed=0;seed<100;seed++){
  s.rng=new DeterministicRng(seed).snapshot();const r=apply(s,{kind:'attack',from:from.id,to});
  if(r.ok&&r.outcome!.attackerLosses===(loser==='attacker'?1:0))return {s,me,from:from.id,to,enemy:s.ownerOf[to]!,action:{kind:'attack' as const,from:from.id,to}};
 }
 throw Error('no dice found');
}
function play(s:GameState,action:Parameters<typeof apply>[1]){const r=apply(s,action);if(!r.ok)throw Error(r.error);return r;}
const five:CardKind[]=['Anchor','Compass','Lantern','Surge','Raid'];

describe.each(['reroll','defender'] as const)('the original failed attack, %s ties',ties=>{
 it.each([0,1,2,3])('seat %i loses the source to the defender with one army and its turn ends at once',seat=>{
  const f=staged(options(ties),seat),{state,outcome}=play(f.s,f.action);
  expect(outcome).toMatchObject({attackerLosses:1,captured:false,penalty:true,attacker:f.me,defender:f.enemy});
  expect([state.ownerOf[f.from],state.armies[f.from],state.armies[f.to]]).toEqual([f.enemy,1,3]);
  // The next seat is already at its cards: no End turn action, and no friendly move for the attacker.
  expect(state.currentPlayer).toBe((seat+1)%4);expect(state.phase).toBe('cards');
  expect(state.history).toEqual([f.action]);expect(state.log.at(-1)).toMatchObject({event:'turn_ended',player:f.me});
  expect(friendlySources(state)).toEqual([]);
  // Nothing else changed hands or size.
  for(const p of f.s.map.provinces)if(p.id!==f.from)expect([state.ownerOf[p.id],state.armies[p.id]]).toEqual([f.s.ownerOf[p.id],f.s.armies[p.id]]);
 });
 it('earns no card after an earlier capture: no draw, and no pending discard with a full hand',()=>{
  const f=staged(options(ties),0);
  for(const hand of [[] as CardKind[],five]){
   f.s.capturedThisTurn=true;f.s.cards!.hands[f.me]=[...hand];const before=structuredClone(f.s.cards!);
   const {state}=play(f.s,f.action);
   expect(state.cards).toEqual(before);expect(state.currentPlayer).toBe(1);expect(state.capturedThisTurn).toBe(false);
   // The same turn ended by hand does earn: a card, or the discard that precedes it.
   const ended=play(f.s,{kind:'endTurn'}).state;
   if(hand.length)expect(ended.cards!.pendingDiscard).toEqual({player:f.me});else expect(ended.cards!.drawPile.length).toBe(before.drawPile.length-1);
  }
 });
 it('only one army left forfeits: a lost exchange above it, and a won one, keep the country and the turn',()=>{
  for(const f of [staged(options(ties),0,'attacker',3),staged(options(ties),0,'defender')]){
   const {state,outcome}=play(f.s,f.action);
   expect(outcome).toMatchObject({penalty:false,endsPhase:false});expect(state.ownerOf[f.from]).toBe(f.me);expect([state.phase,state.currentPlayer]).toEqual(['attack',0]);
  }
 });
 it('eliminates an attacker whose last country goes, and its hand is discarded; the others play on',()=>{
  const f=staged(options(ties),1);for(const p of f.s.map.provinces)if(f.s.ownerOf[p.id]===f.me&&p.id!==f.from)f.s.ownerOf[p.id]=f.enemy;
  f.s.capturedThisTurn=true;f.s.cards!.hands[f.me]=['Anchor'];
  const {state}=play(f.s,f.action);
  expect(state.players[1]!.eliminated).toBe(true);expect(state.cards!.hands[f.me]).toEqual([]);expect(state.cards!.discardPile).toEqual(['Anchor']);
  expect(state.log.slice(-2)).toMatchObject([{event:'eliminated',player:f.me},{event:'turn_ended',player:f.me}]);
  expect(state.result).toBeUndefined();expect(state.currentPlayer).toBe(2);
 });
 it('gives the defender the win when the attacker was the last rival',()=>{
  const f=staged(options(ties),1);for(const p of f.s.map.provinces)if(p.id!==f.from)f.s.ownerOf[p.id]=f.enemy;
  for(const p of f.s.players)p.eliminated=p.id!==f.me&&p.id!==f.enemy;
  const {state}=play(f.s,f.action);
  expect(state).toMatchObject({phase:'finished',winner:f.enemy,result:{reason:'conquest'}});expect(state.log.at(-1)).toMatchObject({event:'victory',player:f.enemy});
 });
 it('offers the watch-or-stop choice when the only human loses its last country, and watching plays on',()=>{
  const f=staged(options(ties),0);let other=0;for(const p of f.s.map.provinces)if(f.s.ownerOf[p.id]===f.me&&p.id!==f.from)f.s.ownerOf[p.id]=f.s.players[1+other++%3]!.id;
  const {state}=play(f.s,f.action);
  expect(state).toMatchObject({phase:'human-loss',winner:'',result:{reason:'no-human-left'}});
  expect(play(state,{kind:'watchComputers'}).state).toMatchObject({phase:'cards',currentPlayer:1});
 });
 it('with the rule off the exchange only costs the army: country, turn and capture flag stay',()=>{
  const f=staged(options(ties,false),0);f.s.capturedThisTurn=true;
  const {state,outcome}=play(f.s,f.action);
  expect(outcome).toMatchObject({attackerLosses:1,defenderLosses:0,penalty:false,endsPhase:false});
  expect({...state,rng:null}).toEqual({...f.s,rng:null,armies:{...f.s.armies,[f.from]:1},log:[...f.s.log,outcome],history:[f.action]});
 });
 it('differs from the rules without it in the failed attack alone',()=>{
  const on=islandRulesFor(options(ties)),off=islandRulesFor(options(ties,false));
  expect(on.id).not.toBe(off.id);expect(on.combat.ties).toBe(ties);
  expect({...on,id:off.id,combat:{...on.combat,failurePenalty:'none'}}).toEqual(off);
 });
});

test('the legacy loseProvince rules still take the country and only end the attacks',()=>{
 const s=position({sulo:['blue',2],frostkabo:['amber',2]});s.capturedThisTurn=true;
 for(let seed=0;;seed++){
  s.rng=new DeterministicRng(seed).snapshot();const {state,outcome}=play(s,{kind:'attack',from:'sulo',to:'frostkabo'});
  if(!outcome!.penalty)continue;
  // Blue held only Sulo, yet the legacy rules neither eliminate it here nor pass the turn.
  expect(state).toMatchObject({phase:'redeploy',currentPlayer:s.currentPlayer,capturedThisTurn:true});
  expect(state.ownerOf['sulo']).toBe('amber');expect(state.players.some(p=>p.eliminated)).toBe(false);expect(state.log.at(-1)).toEqual(outcome);break;
 }
});

test('a computer starts its turn with a fresh attack count after the seat before it forfeits',()=>{
 const f=staged(options('defender'),0),{state}=play(f.s,f.action);
 expect(computerView(f.s).attacksThisTurn).toBe(0);expect(computerView(state).attacksThisTurn).toBe(0);
 const held=staged(options('defender'),0,'attacker',3);expect(computerView(play(held.s,held.action).state).attacksThisTurn).toBe(1);
});

for(const [ties,level] of [['reroll','Standard'],['defender','Hard']] as const)test(`an all-computer ${level} game under the rule (${ties} ties) finishes, without a forfeit (T191), and replays from its save`,()=>{
 const o=options(ties,true,{seats:[{kind:'computer'},{kind:'computer'},{kind:'computer'}],computerStrengths:[level,level,level],roundLimit:20});
 const made=createGeographicGame(o,forfeitIslandRules(o),{},2);if(!made.ok)throw Error(made.errors.join('; '));
 let s=made.state;for(let n=0;n<20_000&&!s.result;n++){const a=computerAction(s);if(!a)throw Error('no action');s=play(s,a).state;}
 expect(s.phase).toBe('finished');expect(s.log.filter(e=>e.event==='attack').length).toBeGreaterThan(0);
 // T191: a computer never attacks from two armies under the rule, the only attack that can forfeit (the forfeits themselves are staged above).
 expect(s.log.filter(e=>e.event==='attack'&&e.penalty)).toEqual([]);
 const identity=forfeitMatchIdentity(2,ties==='defender'?'island-defender-forfeit':'island-forfeit');
 expect(deserializeVersionedMatch(serializeVersionedMatch(o,s.history,identity)).state).toEqual(s);
},120_000);
