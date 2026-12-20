import {describe,expect,it} from 'vitest';
import {planTurn,LOOKAHEAD_PARAMETERS} from '../../src/core/computer-lookahead';
import {estimateAttackCampaign,CAMPAIGN_MAX_CELLS} from '../../src/core/computer-campaign';
import {planSearchTurn,replyCost,SEARCH_PARAMETERS} from '../../src/core/computer-search';
import {planHardAction} from '../../src/core/computer-hard';
import {c,RECORDED,short,board,fill} from './recorded-attack-views';
import type {ComputerCountry,ComputerStrategicView} from '../../src/core/computer-view';

/** A board with three seats in turn order me, o1, o2, and the cost the reply model charges it. */
const three=(countries:ComputerCountry[])=>board(countries,{attackBudget:46,strategy:{...board([]).strategy,turnOrder:['me','o1','o2'],roundOrder:['me','o1','o2']}});
const BUDGET=LOOKAHEAD_PARAMETERS.modelCellBudget;
const costOf=(view:ComputerStrategicView)=>replyCost(view)(view,BUDGET)!;
/** The reply model charges the board as given, not a plan's: a filler of far-away countries keeps
 * the seats' country counts, and so their incomes, apart from the pairs under test. */
const far=(owner:string,n:number)=>Array.from({length:n},(_,i)=>c(`${owner}_far${i}`,owner,1,[]));

describe('the opponents\' replies (T195, hard-c4)',()=>{
 it('states its weight',()=>{
  expect(SEARCH_PARAMETERS.replyPercent).toBe(100);
 });

 it('charges nothing when no opponent can take anything of ours',()=>{
  const view=three([c('m','me',5,['a']),c('a','o1',2,['m']),...far('o1',2),...far('o2',3),...far('me',1)]);
  expect(costOf(view)).toMatchObject({cost:0});
 });

 it('charges the expected loss of an opponent\'s best attack when it lands on us',()=>{
  const view=three([c('m','me',2,['a']),c('a','o1',12,['m']),...far('o1',2),...far('o2',3),...far('me',1)]);
  const {cost}=costOf(view);
  expect(cost).toBeGreaterThan(0);
  // Weighted by the share: half the weight, half the cost (to the integer).
  expect(replyCost(view,{replyPercent:50})(view,BUDGET)!.cost).toBe(Math.floor(cost/2));
  expect(replyCost(view,{replyPercent:0})(view,BUDGET)!.cost).toBe(0);
 });

 it('charges nothing when the opponent has a better target elsewhere: only its best attack counts',()=>{
  // o1's stack borders our small country m and o2's last country z (an elimination).
  const bait=three([c('m','me',3,['a']),c('a','o1',12,['m','z']),c('z','o2',1,['a']),...far('o1',2),...far('me',1)]);
  expect(costOf(bait).cost).toBe(0);
  // Give o2 a second country and make z strong: now we are the better target.
  const noBait=three([c('m','me',3,['a']),c('a','o1',12,['m','z']),c('z','o2',11,['a']),...far('o2',1),...far('o1',2),...far('me',1)]);
  expect(costOf(noBait).cost).toBeGreaterThan(0);
 });

 it('sums the replies of different opponents, each one attack',()=>{
  const one=three([c('m1','me',2,['a1']),c('a1','o1',12,['m1']),c('m2','me',2,[]),...far('o1',2),...far('o2',3),...far('me',1)]);
  const both=three([c('m1','me',2,['a1']),c('a1','o1',12,['m1']),c('m2','me',2,['a2']),c('a2','o2',12,['m2']),...far('o1',2),...far('o2',2),...far('me',1)]);
  expect(costOf(both).cost).toBeGreaterThan(costOf(one).cost);
  // Two weak countries of ours next to one opponent's stack still cost one attack, not two.
  const twoNext=three([c('m1','me',2,['a1']),c('m2','me',2,['a1']),c('a1','o1',12,['m1','m2']),...far('o1',2),...far('o2',3),...far('me',1)]);
  const single=three([c('m1','me',2,['a1']),c('m2','me',2,[]),c('a1','o1',12,['m1']),...far('o1',2),...far('o2',3),...far('me',1)]);
  expect(costOf(twoNext).cost).toBe(costOf(single).cost);
 });

 it('counts the opponent\'s income on its attacking stack',()=>{
  // 3 armies against our 5 cannot capture on their own; with nine countries' income (3) they can,
  // with one country's income (the minimum, 2) they cannot.
  const rich=three([c('m','me',5,['a']),c('a','o1',3,['m']),...far('o1',8),...far('o2',3),...far('me',1)]);
  expect(costOf(rich).cost).toBeGreaterThan(0);
  const poor=three([c('m','me',5,['a']),c('a','o1',3,['m']),...far('o2',3),...far('me',1)]);
  expect(costOf(poor).cost).toBe(0);
 });

 it('is a pure function of the public board, and states the evaluator cells it spent',()=>{
  const view=RECORDED[0]!;
  const a=replyCost(view)(view,BUDGET),b=replyCost(view)(view,BUDGET);
  expect(a).toEqual(b);
  expect(a!.cells).toBeGreaterThan(0);
  // Cached campaigns cost nothing the second time within one decision.
  const model=replyCost(view);
  const first=model(view,BUDGET)!,second=model(view,BUDGET)!;
  expect(second.cost).toBe(first.cost);
  expect(second.cells).toBe(0);
 });

 it('changes the decision on recorded positions where the single worst threat is not the whole story',()=>{
  // Development seed 16 (RECORDED[0]): hard-c3 opens 21->23 for 12.1; with the replies charged
  // the best plan opens 33->20 (the plan hard-c2x opens with).
  const chain=RECORDED[0]!;
  expect(planTurn(chain).attacks.map(short)).toEqual(['21->23','23->19','19->39']);
  const searched=planSearchTurn(chain);
  expect(searched.attacks.map(short)).toEqual(['33->20','21->23','20->22']);
  // Development seed 12 (RECORDED[3]): hard-c3 stops; the replies make a plan worth more than stopping.
  const stop=RECORDED[3]!;
  expect(planTurn(stop).reason).toBe('stop');
  expect(planSearchTurn(stop)).toMatchObject({reason:'candidate'});
  expect(planSearchTurn(stop).attacks.map(short)).toEqual(['45->44']);
 });

 it('with the weight at zero is T187\'s lookahead, decision for decision',()=>{
  for(const view of RECORDED){
   const off=planSearchTurn(view,{replyPercent:0}),plain=planTurn(view);
   expect(off.action).toEqual(plain.action);
   expect(off.attacks).toEqual(plain.attacks);
   expect(off.utility).toEqual(plain.utility);
  }
 });

 it('works within its declared budget on every recorded view',()=>{
  for(const view of RECORDED){
   const turn=planSearchTurn(view);
   expect(turn.positions).toBeGreaterThan(0);
   expect(turn.positions).toBeLessThanOrEqual(LOOKAHEAD_PARAMETERS.maxPositions);
   expect(turn.modelCells).toBeLessThanOrEqual(LOOKAHEAD_PARAMETERS.modelCellBudget);
  }
  // A reply model that cannot value a board counts its leaf as the stop value; the decision
  // still completes inside the budget.
  const blind=planTurn(RECORDED[0]!,LOOKAHEAD_PARAMETERS,()=>null);
  expect(blind.positions).toBeLessThanOrEqual(LOOKAHEAD_PARAMETERS.maxPositions);
  // The replies' evaluator cells are charged to the decision's budget.
  expect(planSearchTurn(RECORDED[0]!).modelCells).toBeGreaterThan(planTurn(RECORDED[0]!).modelCells);
 });

 it('gives the same decision when hidden hands, the draw pile or the RNG snapshot change',()=>{
  const view=RECORDED[0]!;
  const baseline=planSearchTurn(view);
  for(const handCounts of [{},{seat1:0,seat2:0},{seat1:5,seat2:5},{seat1:3,seat2:2,x:4}])expect(planSearchTurn({...view,handCounts})).toEqual(baseline);
  for(const drawCount of [1,11,39])for(const discardCount of [1,21,39])for(const discardTop of [null,'Anchor','Shield','Squall'] as const){
   expect(planSearchTurn({...view,drawCount,discardCount,discardTop})).toEqual(baseline);
  }
  const guarded={...view,ownHand:[...view.ownHand]};
  for(const field of ['rng','computerRngs','cards','seed','drawPile','hands'])Object.defineProperty(guarded,field,{get(){throw Error(`${field} read`);},configurable:true});
  expect(planSearchTurn(guarded)).toEqual(baseline);
  expect(planSearchTurn(guarded)).toEqual(planSearchTurn(guarded));
 });

 it('is hard-c4: the chooser plays the search\'s first attack, and hard-c3 stays T187\'s',()=>{
  const chain=RECORDED[0]!;
  expect(planHardAction(chain,'hard-c4')).toMatchObject({reason:'standard',offensive:'lookahead'});
  expect(short(planHardAction(chain,'hard-c4').action as Extract<ComputerStrategicView['attackPairs'][number],{kind:'attack'}>)).toBe('33->20');
  expect(short(planHardAction(chain,'hard-c3').action as Extract<ComputerStrategicView['attackPairs'][number],{kind:'attack'}>)).toBe('21->23');
  expect(fill(0)).toEqual([]);
 });
 it('charges a reply the exact expected loss: the middle of the campaign\'s capture bounds times what the country is worth to us',()=>{
  // o1 holds 11 + 2 income = 13 against our 9 (one reply, one target); we hold 1 + 1 countries.
  const view=three([c('m','me',9,['a']),c('a','o1',11,['m']),...far('o1',2),...far('o2',3),...far('me',1)]);
  const campaign=estimateAttackCampaign({...view,playerId:'attacker',countries:[c('a','attacker',13,['d']),c('d','defender',9,['a'])],
   attackPairs:[],movePairs:[],attacksThisTurn:0,attackBudget:46},'a','d');
  if(campaign.kind!=='bounded')throw Error('campaign');
  expect(campaign.capture.upper).toBeGreaterThan(campaign.capture.lower);
  const mid=Math.floor((campaign.capture.lower+campaign.capture.upper)/2);
  // Our loss: one country (landValue 1) and the income that country is worth over the horizon (2):
  // three countries give max(2, floor(3/3)) = 2 and two give 2, so no income swing.
  expect(costOf(view).cost).toBe(mid*(LOOKAHEAD_PARAMETERS.landValue+LOOKAHEAD_PARAMETERS.incomeHorizon*0));
 });

 it('prefers an elimination, and breaks equal values by the first source and target id',()=>{
  // z is o2's last country and hard to take (13 against 12 captures about one time in six); m is
  // easy (13 against 3). Without the elimination bonus the easy country is the better attack
  // (0.99 against 0.80 of a value of 5); with it the elimination is (1.45): o1 attacks z, not us.
  const elim=three([c('m','me',3,['a']),c('a','o1',11,['m','z']),c('z','o2',12,['a']),...far('o1',2),...far('me',1)]);
  expect(costOf(elim).cost).toBe(0);
  const spared=three([c('m','me',3,['a']),c('a','o1',11,['m','z']),c('z','o2',12,['a']),...far('o2',1),...far('o1',2),...far('me',1)]);
  expect(costOf(spared).cost).toBeGreaterThan(0);
  // The same z with a second country of o2's: no elimination, so equal values and the first id wins.
  const tie=(mine:string,theirs:string)=>three([c(mine,'me',9,['a']),c('a','o1',11,[mine,theirs]),c(theirs,'o2',9,['a']),...far('o2',1),...far('o1',2),...far('me',1)]);
  expect(costOf(tie('m','z')).cost).toBeGreaterThan(0);
  expect(costOf(tie('z','m')).cost).toBe(0);
 });

 it('does no campaign work at weight zero, and refuses one it has no cells for (T195 review R2)',()=>{
  const view=RECORDED[1]!;
  expect(replyCost(view,{replyPercent:0})(view,0)).toEqual({cost:0,cells:0});
  expect(replyCost(view)(view,CAMPAIGN_MAX_CELLS-1)).toBeNull();
  // The same limit that made weight zero differ from the plain lookahead (315 000 cells) does not now.
  const limited={...LOOKAHEAD_PARAMETERS,modelCellBudget:315_000};
  for(const v of RECORDED){
   expect(planSearchTurn(v,{replyPercent:0},limited).action).toEqual(planTurn(v,limited).action);
   expect(planSearchTurn(v,{replyPercent:100},limited).modelCells).toBeLessThanOrEqual(Math.max(limited.modelCellBudget,planTurn(v,limited).modelCells));
  }
 });

 it('does not charge a reply on a board that holds the domination target: a won game has no replies (T195 review R1)',()=>{
  // We hold 34 of 46, one capture from the target (35); o1's stack could retake a weak country of ours.
  const mine=Array.from({length:32},(_,i)=>c(`g${i}`,'me',1,[]));
  const view=three([c('S','me',30,['T']),c('M','me',1,['A']),...mine,c('T','o2',1,['S']),c('A','o1',30,['M']),...far('o2',1),...far('o1',2),...far('me',0)]);
  const winning=(cs:readonly ComputerCountry[])=>cs.filter(x=>x.owner==='me').length>=35;
  const asked:boolean[]=[];
  const spy=planTurn(view,LOOKAHEAD_PARAMETERS,(board)=>{asked.push(winning(board.countries));return {cost:0,cells:0};});
  expect(spy.attacks.map(a=>a.to)).toContain('T');
  expect(asked.length).toBeGreaterThan(0);
  expect(asked.some(w=>w)).toBe(false);
 });
});
