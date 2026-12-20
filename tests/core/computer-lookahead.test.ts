import {describe,expect,it} from 'vitest';
import {decideComputerAction,decideHardAction} from '../../src/core';
import {planTurn,LOOKAHEAD_PARAMETERS} from '../../src/core/computer-lookahead';
import {planOffensiveLarge} from '../../src/core/computer-campaign-large';
import {planOffensive} from '../../src/core/computer-offensive';
import {planHardAction} from '../../src/core/computer-hard';
import {combat,c,RECORDED,short,board,fill} from './recorded-attack-views';

describe('whole-turn lookahead (T187, hard-c3)',()=>{
 it('states its budget, and a full tree cannot outgrow it',()=>{
  expect(LOOKAHEAD_PARAMETERS.maxAttacks).toBe(3);
  expect(LOOKAHEAD_PARAMETERS.shortlist).toEqual([4,2,1]);
  // Leaves of a full tree: 4 failed at depth 1, 8 at depth 2, 8 failed and 8 final at depth 3,
  // and the stop board: 29 board evaluations, each one position.
  const full=[4,8,8,8].reduce((n,x)=>n+x,0)+1;
  expect(full).toBeLessThanOrEqual(LOOKAHEAD_PARAMETERS.maxPositions);
 });

 it('on a recorded position where the best first exchange leads to a worse turn, chooses the plan with the higher bound; hard-c2x does not',()=>{
  const view=RECORDED[0]!;
  // Standard's planner gives up on budget here; its single-battle successor (hard-c2x's large
  // planner) opens 33 -> 20, the best first exchange on its own.
  expect(planOffensive(view).reason).toBe('budget');
  expect(planOffensiveLarge(view).action).toMatchObject({kind:'attack',from:'province_33',to:'province_20'});
  const turn=planTurn(view);
  expect(turn.reason).toBe('candidate');
  expect(turn.attacks.map(short)).toEqual(['21->23','23->19','19->39']);
  expect(turn.utility!.lower).toBeGreaterThan(0);
  // Every first attack of the shortlist with the best plan that starts with it. The chosen one
  // has the higher bound; the turn after 33 -> 20 is worth a sixth less.
  const byFirst=new Map(turn.ranked.map(r=>[short(r.attack),r]));
  expect([...byFirst.keys()].sort()).toEqual(['21->20','21->23','33->20','8->20']);
  expect(byFirst.get('33->20')!.plan.map(short)).toEqual(['33->20','21->23','20->22']);
  expect(byFirst.get('33->20')!.lower).toBeGreaterThan(0);
  expect(byFirst.get('33->20')!.lower).toBeLessThan(turn.utility!.lower*5/6);
  expect(turn.utility!.lower).toBe(Math.max(...turn.ranked.map(r=>r.lower)));
  // hard-c3 opens its plan's first battle; hard-c2x the single-battle one.
  expect(decideHardAction(view,'hard-c3')).toEqual({kind:'attack',from:'province_21',to:'province_23'});
  expect(planHardAction(view,'hard-c3')).toMatchObject({reason:'standard',offensive:'lookahead'});
  expect(decideHardAction(view,'hard-c2x')).toEqual({kind:'attack',from:'province_33',to:'province_20'});
 });

 it('plans a chain: a battle is followed from the country it captures',()=>{
  // S (20) takes T1 (3) and the stack that moves in (16) then takes T2 (2), which only T1 reaches.
  const view=board([c('S','me',20,['T1']),c('T1','other',3,['S','T2']),c('T2','other',2,['T1']),...fill(43)]);
  const turn=planTurn(view);
  expect(turn.reason).toBe('candidate');
  expect(turn.attacks).toEqual([{kind:'attack',from:'S',to:'T1'},{kind:'attack',from:'T1',to:'T2'}]);
  expect(turn.utility!.lower).toBeGreaterThan(0);
  expect(turn.campaigns).toBe(2);
 });

 it('charges a battle its casualties from the turn\'s exchanges: a chain that outruns them is not planned (T187 review R1)',()=>{
  // S (20) takes T1 (2) and the stack moves on to T2 (1). One attack action is one exchange, so
  // taking T1 spends at least its two armies: with two exchanges left, none remain for T2,
  // which the plan used to model with an exchange the first battle had already spent.
  const countries=[c('S','me',20,['T1']),c('T1','other',2,['S','T2']),c('T2','other',1,['T1']),...fill(43)];
  const tight=board(countries,{attacksThisTurn:44});
  expect(tight.attackBudget-tight.attacksThisTurn).toBe(2);
  expect(planTurn(tight).attacks).toEqual([{kind:'attack',from:'S',to:'T1'}]);
  // The same chain with exchanges to spare is still planned whole.
  expect(planTurn(board(countries)).attacks).toEqual([{kind:'attack',from:'S',to:'T1'},{kind:'attack',from:'T1',to:'T2'}]);
 });

 it('keeps a capture that reaches the domination target as the win, and searches no further (T187 review R2)',()=>{
  // The attacker holds 34 of 46 countries, the target is 35: taking T1 wins. T2 behind it is a
  // 3-army country the planner used to add, so that a failed second battle dropped the win.
  const own=Array.from({length:33},(_,i)=>c(`M${i}`,'me',1,[]));
  const view=board([c('S','me',20,['T1']),c('T1','other',1,['S','T2']),c('T2','other',3,['T1']),...own,...fill(10)]);
  expect(view.countries.length).toBe(46);
  const turn=planTurn(view);
  expect(turn.attacks).toEqual([{kind:'attack',from:'S',to:'T1'}]);
  // The chance of the win is the capture's: a 20-army stack takes a 1-army country almost surely.
  expect(turn.winningChance!.lower).toBeGreaterThan(0.999*turn.winningChance!.scale);
 });

 it('stops when no plan is worth more than stopping, where the script and the single-battle planner would act',()=>{
  const view=RECORDED[3]!;
  expect(planOffensive(view).reason).toBe('budget');
  expect(decideComputerAction(view)).toMatchObject({kind:'attack'});
  const turn=planTurn(view);
  expect(turn.reason).toBe('stop');
  expect(turn.attacks).toEqual([]);
  expect(turn.action?.kind).not.toBe('attack');
  expect(turn.ranked.map(r=>short(r.attack))).toEqual(['45->44','45->43']);
  for(const r of turn.ranked){expect(r.lower).toBeLessThanOrEqual(0);expect(r.winning).toBe(0);}
 });

 it('works within its declared budget on every recorded view',()=>{
  for(const view of RECORDED){
   const turn=planTurn(view);
   expect(turn.positions).toBeGreaterThan(0);
   expect(turn.positions).toBeLessThanOrEqual(LOOKAHEAD_PARAMETERS.maxPositions);
   expect(turn.modelCells).toBeLessThanOrEqual(LOOKAHEAD_PARAMETERS.modelCellBudget);
  }
 });

 it('gives the same decision when hidden hands, the draw pile or the RNG snapshot change',()=>{
  const view=RECORDED[0]!;
  const baseline=planTurn(view);
  // What other seats hold is hidden: only the counts are public, and the plan does not read them.
  for(const handCounts of [{},{seat1:0,seat2:0},{seat1:5,seat2:5},{seat1:3,seat2:2,x:4}]){
   expect(planTurn({...view,handCounts})).toEqual(baseline);
  }
  // The draw pile's order and content are hidden; its size is public and one public fact is
  // used (a capture earns a card while cards remain), so sizes are varied within that fact.
  for(const drawCount of [1,11,39])for(const discardCount of [1,21,39])for(const discardTop of [null,'Anchor','Shield','Squall'] as const){
   expect(planTurn({...view,drawCount,discardCount,discardTop})).toEqual(baseline);
  }
  // No stream may reach the policy: a view whose stream and hidden-pile fields throw if read
  // decides the same, twice.
  const guarded={...view,ownHand:[...view.ownHand]};
  for(const field of ['rng','computerRngs','cards','seed','drawPile','hands'])Object.defineProperty(guarded,field,{get(){throw Error(`${field} read`);},configurable:true});
  expect(planTurn(guarded)).toEqual(baseline);
  expect(planTurn(guarded)).toEqual(planTurn(guarded));
 });

 it('plans nothing outside a free attack phase, or without a stronger stack to attack with',()=>{
  const view=RECORDED[0]!;
  expect(planTurn({...view,phase:'reinforce'})).toMatchObject({reason:'phase',action:null,positions:0});
  expect(planTurn({...view,pendingRaid:true}).reason).toBe('phase');
  expect(planTurn({...view,pendingDiscard:true}).reason).toBe('phase');
  expect(planTurn({...view,pendingCapture:true}).reason).toBe('phase');
  expect(planTurn({...view,attacksThisTurn:view.attackBudget}).reason).toBe('phase');
  const even=board([c('S','me',5,['T']),c('T','other',5,['S']),...fill(44)]);
  expect(planTurn(even)).toMatchObject({reason:'phase',action:null,positions:0});
 });
});
