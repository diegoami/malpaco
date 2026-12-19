import {describe,expect,it} from 'vitest';
import {createGame,defaultOptions} from '../../src/core';
import {computerView} from '../../src/core/computer-view';
import {findLeader,leaderThresholds,LEADER_ADJUSTED,LEADER_COUNTRIES,LEADER_RATIO} from '../../src/core/computer-leader';
import type {ComputerStrategicView} from '../../src/core/computer-view';

/** A synthetic 46-country public view: `holdings` maps seat id -> country count, evenly split
 * across the board, one shared combat shape (malpaco). Deterministic ids: s1..s46. */
function view46(holdings:Record<string,number>,overrides:Partial<ComputerStrategicView>={}):ComputerStrategicView {
 const countries=Object.entries(holdings).flatMap(([owner,count],gi)=>Array.from({length:count},(_,i)=>({
  id:`c${gi}_${i}`,owner,armies:2,neighbours:[] as string[],
 })));
 return {
  strategy:{islands:[],combat:{attackRule:'classic',attackRatio:1,minArmiesToAttack:2,attackerDice:{max:1,minus:1},defenderDice:{max:1,minus:0},ties:'reroll',failurePenalty:'none',capture:'all'},
   reinforcementDivisor:3,turnSequence:'reinforcement',turnOrder:Object.keys(holdings),roundOrder:Object.keys(holdings),
   round:2,roundLimit:null,dominationTarget:35,capture:null,capturedThisTurn:false},
  playerId:'me',phase:'reinforce',cardStage:null,pendingCapture:false,pendingDiscard:false,pendingRaid:false,
  ownHand:[],handCounts:{},drawCount:0,discardCount:0,discardTop:null,reinforcementPool:0,
  countries,attackPairs:[],movePairs:[],attacksThisTurn:0,attackBudget:countries.length,...overrides,
 };
}

describe('the leader check (T185)',()=>{
 it('uses the design thresholds at the product\'s 46-region shape',()=>{
  expect([LEADER_COUNTRIES,LEADER_ADJUSTED,LEADER_RATIO]).toEqual([28,22,1.5]);
  expect(leaderThresholds(46,35)).toEqual({countries:28,adjusted:22,ratio:1.5});
 });

 it('scales both counts with the domination target at 72 and 96 regions',()=>{
  expect(leaderThresholds(72,54)).toEqual({countries:43,adjusted:34,ratio:1.5});
  expect(leaderThresholds(96,72)).toEqual({countries:58,adjusted:45,ratio:1.5});
 });

 it('falls back to the country ratio when domination is off',()=>{
  expect(leaderThresholds(46,null)).toEqual({countries:28,adjusted:22,ratio:1.5});
  expect(leaderThresholds(96,null)).toEqual({countries:Math.round(28*96/46),adjusted:Math.round(22*96/46),ratio:1.5});
 });

 it('finds a runaway seat by count and by adjusted ratio',()=>{
  // 30 of 46: over the count threshold (28).
  expect(findLeader(view46({me:6,L:30,x:10}))?.id).toBe('L');
  // 24 of 46: under 28, but at least 22 and at least 1.5 times the next largest (12).
  expect(findLeader(view46({me:10,L:24,x:12}))?.id).toBe('L');
  // 23 of 46: over 22 adjusted, but under 1.5 times the next largest (20).
  expect(findLeader(view46({me:3,L:23,x:20}))).toBeNull();
  // 20 of 46: under both thresholds even against tiny opponents.
  expect(findLeader(view46({me:12,L:20,x:14}))).toBeNull();
  // A close race never produces a leader: 24 against 22 fails the ratio.
  expect(findLeader(view46({me:0,L:24,x:22}))).toBeNull();
 });

 it('scales the counts on synthetic 96-country boards',()=>{
  const board=(L:number,me:number,x:number)=>view46({me,L,x},{strategy:{
   islands:[],combat:{attackRule:'classic',attackRatio:1,minArmiesToAttack:2,attackerDice:{max:1,minus:1},defenderDice:{max:1,minus:0},ties:'reroll',failurePenalty:'none',capture:'all'},
   reinforcementDivisor:3,turnSequence:'reinforcement',turnOrder:['me','L','x'],roundOrder:['me','L','x'],
   round:2,roundLimit:null,dominationTarget:72,capture:null,capturedThisTurn:false} as ComputerStrategicView['strategy'],
   playerId:'me',phase:'reinforce'});
  // 40 of 96: under the scaled count threshold (58) and under 45 adjusted.
  expect(findLeader(board(40,20,36))).toBeNull();
  // 45 of 96 with the next seat at 26: over 45 adjusted and at least 1.5 times the next.
  expect(findLeader(board(45,26,25))?.id).toBe('L');
  // 58 of 96: over the scaled count threshold.
  expect(findLeader(board(58,20,18))?.id).toBe('L');
  // 45 against a 31-seat neighbour: over adjusted but under the 1.5 ratio, so no leader.
  expect(findLeader(board(45,20,31))).toBeNull();
 });

 it('breaks a tie on the top count deterministically to the smaller seat id, in either order',()=>{
  // 30 each: both over the count threshold (28), so the tie-break alone decides.
  expect(findLeader(view46({aaa:30,bbb:30}))!.id).toBe('aaa');
  expect(findLeader(view46({bbb:30,aaa:30}))!.id).toBe('aaa');
  // A tie under the count threshold is no leader at all: the ratio is 1 against an equal count.
  expect(findLeader(view46({bbb:23,aaa:23}))).toBeNull();
 });

 it('reads no seat kinds: a human leader and a computer leader give the same real projection',()=>{
  // Two real games that differ only in the leader seat's controller kind. The projection
  // (computerView) copies no controller flag, so the counts the leader check reads are equal.
  const made=createGame({...defaultOptions(),seed:5,seats:[{kind:'human'},{kind:'human'},{kind:'human'}],computerStrengths:[]});
  if(!made.ok)throw Error(made.errors.join('; '));
  const human=structuredClone(made.state),me=human.players[0]!.id,leader=human.players[1]!.id;
  for(const province of human.map.provinces.slice(0,30))human.ownerOf[province.id]=leader;
  for(const province of human.map.provinces.slice(30))human.ownerOf[province.id]=me;
  const computer={...human,players:human.players.map((p,i)=>i===1?{...p,kind:'computer' as const}:p)};
  const a=computerView(human),b=computerView(computer);
  expect(a).toEqual(b);
  // The projection's shape: no key names a controller kind anywhere in the view.
  expect(JSON.stringify([a,b])).not.toMatch(/"kind":"(human|computer)"/);
  expect(findLeader(a)).toEqual({id:leader,countries:30});
  expect(findLeader(b)).toEqual(findLeader(a));
 });
});
