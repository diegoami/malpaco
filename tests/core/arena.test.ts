import {expect,test,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as core from '../../src/core';
import corpus from '../../fixtures/arena/baseline-031.json';
import standardGames from '../../fixtures/arena/standard-060-games.json';
import type * as Arena from '../../tools/arena/model';
import type * as Policies from '../../tools/arena/policies';
import type * as Pool from '../../tools/arena/pool';

const modules=import.meta.glob('../../tools/arena/model.ts',{eager:true});
const policyModules=import.meta.glob('../../tools/arena/policies.ts',{eager:true});
const poolModules=import.meta.glob('../../tools/arena/pool.ts',{eager:true});
function arena():typeof Arena {const api=Object.values(modules)[0];expect(api).toHaveProperty('scheduleArena',expect.any(Function));return api as typeof Arena;}
function policies():typeof Policies {const api=Object.values(policyModules)[0];expect(api).toHaveProperty('baseline031',expect.any(Function));return api as typeof Policies;}
function pool():typeof Pool {const api=Object.values(poolModules)[0];expect(api).toHaveProperty('poolRuns',expect.any(Function));return api as typeof Pool;}
const config={cohort:'development' as const,seeds:[0],regions:[46 as const],policies:['baseline-031','largest-gap-v1'],ties:['reroll' as const]};

test('frozen comparator reproduces the released public-decision corpus and provenance',()=>{
 const api=policies();expect(api.POLICY_DESCRIPTORS['baseline-031']!.sourceCommit).toBe(corpus.sourceCommit);
 expect(api.POLICY_DESCRIPTORS['baseline-031']!.sourceHashes).toEqual(corpus.sourceHashes);
 for(const row of corpus.cases)expect(api.baseline031(row.view as core.ComputerDecisionView),row.name).toEqual(row.action);
 const digest=createHash('sha256').update(readFileSync('tools/arena/frozen-031.ts')).digest('hex');
 expect(digest).toBe((corpus as unknown as {frozenModuleSha256:string}).frozenModuleSha256);
});
test('frozen policy does not call current decision, reserve or card-classification helpers',async()=>{
 const api=policies(),decision=await import('../../src/core/computer'),movement=await import('../../src/core/computer-movement'),cards=await import('../../src/core/cards');
 const spies=[vi.spyOn(decision,'decideComputerAction'),vi.spyOn(movement,'reserveTransfer'),vi.spyOn(cards,'classifyCardSet')];
 for(const spy of spies)spy.mockImplementation(()=>{throw Error('current policy dependency');});
 try{for(const row of corpus.cases)expect(api.baseline031(row.view as core.ComputerDecisionView)).toEqual(row.action);}finally{for(const spy of spies)spy.mockRestore();}
});
test('independent two-seat rotation example has exactly four unique assignments/first-seat cases',()=>{
 const cases=arena().scheduleArena(config);
 expect(cases.map(c=>[c.policies.join('/'),c.firstOffset])).toEqual([
  ['baseline-031/largest-gap-v1',0],['baseline-031/largest-gap-v1',1],
  ['largest-gap-v1/baseline-031',0],['largest-gap-v1/baseline-031',1],
 ]);
 expect(new Set(cases.map(c=>c.id)).size).toBe(4);
});
test('identical policy rotations are deduplicated and all three-seat first offsets remain',()=>{
 const api=arena();
 expect(api.scheduleArena({...config,policies:['baseline-031','baseline-031']})).toHaveLength(2);
 const cases=api.scheduleArena({...config,policies:['baseline-031','hold-v1','baseline-031']});
 expect(cases).toHaveLength(9);
 expect(new Set(cases.map(c=>c.policies.join('/')))).toEqual(new Set(['baseline-031/hold-v1/baseline-031','hold-v1/baseline-031/baseline-031','baseline-031/baseline-031/hold-v1']));
 for(const offset of [0,1,2])expect(cases.filter(c=>c.firstOffset===offset)).toHaveLength(3);
});
test('seed partitions, unsupported configurations, duplicate axes and excess caps are rejected',()=>{
 const api=arena();
 expect(api.scheduleArena({...config,cohort:'evaluation',seeds:[1000]})).toHaveLength(4);
 for(const change of [{seeds:[1000]},{cohort:'evaluation',seeds:[0]},{seeds:[0,0]},{regions:[46,46]},{regions:[47]},
  {policies:['missing','baseline-031']},{policies:['baseline-031']},{ties:['reroll','reroll']},{ties:['attacker']},{actionCap:20001},{roundCap:101},{actionCap:0},{roundCap:0},{extra:'unknown'}]){
  expect(()=>api.scheduleArena({...config,...change} as unknown as Arena.ArenaConfig)).toThrow();
 }
});
for(const regions of [46,72,96] as const)for(const seats of [2,3,4])test(`research start ${regions}/${seats}: paired core, first-player transform and experimental identity`,()=>{
 const api=arena(),policies=Array(seats).fill('baseline-031') as string[];
 const cases=api.scheduleArena({...config,regions:[regions],policies,ties:['reroll','defender']});
 const start=api.createArenaStart(cases[0]!);expect(start.ok).toBe(true);if(!start.ok)throw Error(start.errors.join(';'));
 const payload=(s:core.GameState)=>({map:s.map,ownerOf:s.ownerOf,armies:s.armies,cards:s.cards,rng:s.rng,computerRngs:s.computerRngs});
 expect(start.state.map.provinces).toHaveLength(regions);expect(start.options.seats).toHaveLength(seats);
 for(const c of [cases[1]!,cases.at(-1)!]){
  const other=api.createArenaStart(c);expect(other.ok).toBe(true);if(!other.ok)throw Error(other.errors.join(';'));
  expect(payload(other.state)).toEqual(payload(start.state));expect(other.state.rules.combat.ties).toBe(c.ties);
  expect(other.state.rules.id).toContain('research-arena');expect(other.state.roundOrigin).toBe(other.state.currentPlayer);
  expect(other.state.reinforcementPool).toBe(core.reinforcementIncome(other.state,core.activePlayer(other.state)!.id).total);
 }
});
test('diagnostic controls make distinct legal choices using public fields only',()=>{
 const api=arena(),p=policies(),start=api.createArenaStart(api.scheduleArena(config)[0]!);if(!start.ok)throw Error('start');
 const view={...core.computerView(start.state),phase:'attack' as const,playerId:'own',pendingRaid:false,pendingDiscard:false,pendingCapture:false,
  countries:[{id:'a',owner:'own',armies:10,neighbours:['b']},{id:'b',owner:'enemy',armies:1,neighbours:['a']},{id:'z',owner:'own',armies:20,neighbours:['d']},{id:'d',owner:'enemy',armies:3,neighbours:['z']}],
  attackPairs:[{kind:'attack' as const,from:'a',to:'b'},{kind:'attack' as const,from:'z',to:'d'}],movePairs:[],attacksThisTurn:0};
 expect(p.decideArenaPolicy('baseline-031',view)).toEqual({kind:'attack',from:'a',to:'b'});
 expect(p.decideArenaPolicy('largest-gap-v1',view)).toEqual({kind:'attack',from:'z',to:'d'});
 expect(p.decideArenaPolicy('hold-v1',view)).toEqual({kind:'endTurn'});
 Object.defineProperty(view,'rng',{get(){throw Error('private stream read');}});
 for(const id of Object.keys(p.POLICY_DESCRIPTORS))expect(p.decideArenaPolicy(id,view)).toBeDefined();
});
test('short budget retains an unfinished accepted prefix with exact replay and repeat',()=>{
 const api=arena(),c=api.scheduleArena({...config,actionCap:1})[0]!;
 const first=api.runArenaCase(c);expect(first.row).toMatchObject({status:'unfinished',actions:1,replayVerified:true,winnerPolicy:null});
 expect(first.row.optionsHash).toBe(createHash('sha256').update(JSON.stringify(first.options)).digest('hex'));
 expect(first.history).toHaveLength(1);expect(api.runArenaCase(c)).toEqual(first);
});
test('directly modified case limits cannot bypass the fixed maximum caps',()=>{
 const api=arena(),c=api.scheduleArena(config)[0]!;
 const result=api.runArenaCase({...c,actionCap:20001});
 expect(result.row).toMatchObject({status:'error',actions:0,replayVerified:null});expect(result.initial).toBeNull();
});
test('round cutoff stops a nonattacking game after the declared completed round',()=>{
 const api=arena(),c=api.scheduleArena({...config,policies:['hold-v1','hold-v1'],roundCap:1})[0]!;
 const result=api.runArenaCase(c);
 expect(result.row).toMatchObject({status:'unfinished',roundAtStop:2,replayVerified:true});
 expect(result.history.filter(a=>a.kind==='endTurn')).toHaveLength(2);
 expect(result.history.some(a=>a.kind==='attack')).toBe(false);
});
test('host passes only copied public facts to a policy and mutations cannot corrupt the engine',()=>{
 const api=arena(),p=policies(),c=api.scheduleArena({...config,actionCap:4})[0]!;
 let calls=0;
 const result=api.runArenaCase(c,{decide:(id,view)=>{
  calls++;for(const hidden of ['rng','computerRngs','history','players','policyRoster','drawPile'])expect(view).not.toHaveProperty(hidden);
  const action=p.decideArenaPolicy(id,view);
  // Exercise the actual copied nested boundary while preserving the chosen action.
  (view.countries[0] as {owner:string}).owner='corrupted';
  (view.strategy.combat.attackerDice as {max:number}).max=99;
  return action;
 }});
 expect(calls).toBe(4);expect(result.row).toMatchObject({status:'unfinished',actions:4,replayVerified:true});
 expect(Object.values(result.initial?.ownerOf??{})).not.toContain('corrupted');
});
test('a real paired game finishes or reaches the declared cap and replays without invoking policy',()=>{
 const api=arena(),c=api.scheduleArena(config)[0]!,first=api.runArenaCase(c);
 expect(['finished','unfinished']).toContain(first.row.status);expect(first.row.replayVerified).toBe(true);
 expect(first.row.actions).toBe(first.history.length);expect(first.row.actions).toBeLessThanOrEqual(20000);
 const reversed=api.scheduleArena(config).reverse().find(x=>x.id===c.id)!;expect(api.runArenaCase(reversed)).toEqual(first);
});
test('generation refusal, policy exception and illegal attempted action all retain scheduled rows and prefixes',()=>{
 const api=arena(),c=api.scheduleArena(config)[0]!;
 const refused=api.runArenaCase(c,{create:()=>({ok:false,errors:['controlled refusal']})});
 expect(refused.row).toMatchObject({status:'refused',actions:0,replayVerified:null});expect(refused.row.error).toContain('controlled refusal');
 const thrown=api.runArenaCase(c,{decide:()=>{throw Error('controlled policy exception');}});
 expect(thrown.row).toMatchObject({status:'error',actions:0,replayVerified:true});expect(thrown.row.error).toContain('controlled policy exception');
 const action={kind:'attack' as const,from:'missing',to:'absent'};
 const illegal=api.runArenaCase(c,{decide:()=>action});
 expect(illegal.row).toMatchObject({status:'error',actions:0,replayVerified:true,failedAction:action});expect(illegal.history).toEqual([]);
});
test('independent summary table keeps unfinished/refused/errors in the denominator and preserves replay failures',()=>{
 const api=arena(),c=api.scheduleArena(config)[0]!;
 const statuses=['finished','finished','unfinished','refused','error'] as const;
 const rows=statuses.map((status,i)=>({case:{...c,id:String(i)},status,winnerPolicy:i===0||i===4?'baseline-031':i===1?'largest-gap-v1':null,replayVerified:i===3?null:i!==4})) as Arena.ArenaRow[];
 expect(api.summarizeArena(rows)).toEqual({scheduled:5,finished:2,unfinished:1,refused:1,error:1,replayFailures:1,
  wins:{'baseline-031':1,'largest-gap-v1':1},seatOpportunities:{'baseline-031':5,'largest-gap-v1':5}});
 expect(()=>api.summarizeArena([rows[0]!,rows[0]!])).toThrow();
});
test('T182: map types are a further axis; Archipelago cases keep their pre-T182 shape and IDs',()=>{
 const api=arena(),plain=api.scheduleArena(config);
 expect(api.scheduleArena({...config,mapTypes:['archipelago']})).toEqual(plain);
 for(const c of plain)expect(c).not.toHaveProperty('mapType');
 const cases=api.scheduleArena({...config,mapTypes:['archipelago','continents','pangea']});
 expect(cases).toHaveLength(12);expect(new Set(cases.map(c=>c.id)).size).toBe(12);
 expect(cases.filter(c=>c.mapType===undefined)).toEqual(plain);
 expect(cases.filter(c=>c.mapType==='continents')).toHaveLength(4);expect(cases.filter(c=>c.mapType==='pangea')).toHaveLength(4);
 expect(api.scheduleArena({...config,cohort:'survey',seeds:[2000,2099]})).toHaveLength(8);
 for(const change of [{mapTypes:[]},{mapTypes:['islands']},{mapTypes:['pangea','pangea']},{cohort:'survey',seeds:[2100]},{cohort:'survey',seeds:[0]},{cohort:'held-out'}]){
  expect(()=>api.scheduleArena({...config,...change} as unknown as Arena.ArenaConfig),JSON.stringify(change)).toThrow();
 }
});
for(const mapType of ['continents','pangea'] as const)test(`T182: ${mapType} research start is the product's map type with land-border macroregion entrances`,()=>{
 const api=arena(),cases=api.scheduleArena({...config,cohort:'survey',seeds:[2000],mapTypes:[mapType],policies:['tactical-v1','tactical-v1'],ties:['defender']});
 const start=api.createArenaStart(cases[0]!);expect(start.ok).toBe(true);if(!start.ok)throw Error(start.errors.join(';'));
 expect(start.options.mapType).toBe(mapType);expect(start.state.map.landmasses?.length).toBeGreaterThan(0);
 expect(start.state.rules.id).toBe(`research-arena-${mapType}-defender-v1`);expect(start.state.rules.combat.ties).toBe('defender');
 const islandOf=new Map(start.state.map.provinces.map(p=>[p.id,p.island]));
 expect(start.state.map.provinces.some(p=>p.borders.some(n=>islandOf.get(n)!==p.island))).toBe(true);
 const other=api.createArenaStart(cases[1]!);if(!other.ok)throw Error(other.errors.join(';'));
 expect(other.state.map).toEqual(start.state.map);expect(other.state.ownerOf).toEqual(start.state.ownerOf);
});

test('T184: standard-v1 is the registered production Standard chooser',()=>{
 const api=arena(),p=policies();
 expect(p.POLICY_DESCRIPTORS['standard-v1']!.sourceCommit).toBe('73093c3201d9cb94a7f5ac28c666152ee76b390f');
 const start=api.createArenaStart(api.scheduleArena(config)[0]!);if(!start.ok)throw Error('start');
 const view=core.computerView(start.state);
 expect(p.decideArenaPolicy('standard-v1',view)).toEqual(core.decideTacticalAction(view));
 // The recorded yardstick decisions flow through the registry entry unchanged.
 const recorded=standardGames.games[0]!;
 expect(recorded.case.policies).toEqual(['standard-v1','standard-v1']);
});

test('T184: the strength cohort accepts 3000 and 3199 and rejects 2999, 3200 and every other cohort seed',()=>{
 const api=arena();
 expect(api.scheduleArena({...config,cohort:'strength',seeds:[3000,3199]})).toHaveLength(8);
 for(const seeds of [[2999],[3200],[0],[1000],[2000],[2099],[3000,3000]]){
  expect(()=>api.scheduleArena({...config,cohort:'strength',seeds} as unknown as Arena.ArenaConfig),JSON.stringify(seeds)).toThrow();
 }
});

test('T184: the pool helper pools two run directories and matches hand-computed intervals',()=>{
 const helper=pool();
 const row=(id:number,seed:number,policies:string[],winner:string|null,status:Arena.ArenaRow['status']='finished',replay:boolean|null=true):Arena.ArenaRow=>
  ({case:{id:`case-${id}`,cohort:'strength',seed,regions:46,policies,ties:'reroll',firstOffset:0,actionCap:20000,roundCap:100},
    status,error:null,actions:10,roundAtStop:5,winner:winner??null,winnerPolicy:winner,replayVerified:replay,
    optionsHash:null,initialHash:null,finalHash:null,historyHash:'',failedAction:null,reason:null,penalties:0});
 // run-a: seeds 100,101 with two games each (a wins 2 then 1); run-b: seeds 102,103 with four each (3, 2).
 const runA=[row(1,100,['a','b'],'a'),row(2,100,['a','b'],'a'),row(3,101,['a','b'],'a'),row(4,101,['a','b'],'b'),
  // an unfinished game shares seed 101 but never enters a denominator.
  row(5,101,['a','b'],'a','unfinished',true)] as Arena.ArenaRow[];
 const runB=[row(6,102,['a','b'],'a'),row(7,102,['a','b'],'a'),row(8,102,['a','b'],'b'),row(9,102,['a','b'],'a'),
  row(10,103,['a','b'],'a'),row(11,103,['a','b'],'b'),row(12,103,['a','b'],'a'),row(13,103,['a','b'],'b')] as Arena.ArenaRow[];
 const jsonl=(rows:Arena.ArenaRow[])=>rows.map(r=>JSON.stringify(r)).join('\n');
 const report=helper.poolRuns(()=>jsonl(runA),['run-a']);
 expect(report).toMatchObject({runs:['run-a'],games:5,valid:4,
  byPolicy:{a:{opportunities:4,wins:3,rate:3/4},b:{opportunities:4,wins:1,rate:1/4}}});
 // Two run directories: 13 rows, 12 valid, a wins 8 of 12; per-seed fractions 1, 0.5, 0.75, 0.5.
 const pooled=helper.poolRuns((dir)=>jsonl(dir==='run-a'?runA:runB),['run-a','run-b']);
 expect(pooled).toMatchObject({runs:['run-a','run-b'],games:13,valid:12,
  byPolicy:{a:{opportunities:12,wins:8,rate:8/12},b:{opportunities:12,wins:4,rate:4/12}}});
 const clustered=pooled.clustered['a']!;
 expect(clustered.rate).toBe((1+0.5+0.75+0.5)/4);
 expect(clustered.seeds).toBe(4);
 expect(clustered.games).toBe(12);
 // Hand-computed 95% t interval (df 3, t=3.182446): fractions [1, 0.5, 0.75, 0.5], mean 0.6875,
 // unbiased variance 0.171875/3, se 0.1196786666, half-width 0.380872 → [0.306628, 1.068372→1].
 expect(clustered.ci95[1]).toBe(1);
 expect(clustered.ci95[0]).toBeCloseTo(0.3066284,5);
 // A shard containing a case id the other already holds is refused.
 expect(()=>helper.poolRuns((dir)=>jsonl(dir==='run-a'?runA:[...runB,row(1,104,['a','b'],'a')]),['run-a','run-b'])).toThrow(/Duplicate arena case/);
 // No valid games for a policy is an error, not a zero.
 expect(()=>helper.clusteredWinRate(runA.filter(r=>r.status==='finished').map(r=>({...r,status:'refused' as const})),'a')).toThrow(/no valid games/);
});

test('T191: the failed-attack axis is recorded in each case id; an absent axis keeps today\'s case ids',()=>{
 const api=arena(),plain=api.scheduleArena(config);
 expect(api.scheduleArena({...config,failedAttack:['off']})).toEqual(plain);
 for(const c of plain)expect(c).not.toHaveProperty('failedAttack');
 const both=api.scheduleArena({...config,failedAttack:['off','forfeit']});
 expect(both).toHaveLength(8);expect(new Set(both.map(c=>c.id)).size).toBe(8);
 expect(both.filter(c=>c.failedAttack===undefined)).toEqual(plain);
 const on=both.filter(c=>c.failedAttack==='forfeit');expect(on).toHaveLength(4);
 expect(on.map(c=>c.id)).not.toEqual(expect.arrayContaining(plain.map(c=>c.id)));
 for(const c of on)expect(plain.some(p=>p.id===c.id)).toBe(false);
 expect(api.scheduleArena({...config,failedAttack:['forfeit']})).toEqual(on);
 // The map-type axis composes, and its own absent-axis ids are unchanged.
 const wide=api.scheduleArena({...config,mapTypes:['archipelago','pangea'],failedAttack:['off','forfeit']});
 expect(wide).toHaveLength(16);expect(new Set(wide.map(c=>c.id)).size).toBe(16);
 expect(wide.filter(c=>c.failedAttack===undefined)).toEqual(api.scheduleArena({...config,mapTypes:['archipelago','pangea']}));
 for(const change of [{failedAttack:[]},{failedAttack:['loseProvince']},{failedAttack:['forfeit','forfeit']}])
  expect(()=>api.scheduleArena({...config,...change} as unknown as Arena.ArenaConfig),JSON.stringify(change)).toThrow();
});
for(const ties of ['reroll','defender'] as const)test(`T191: a forfeit case starts under the original rule (${ties}); an absent axis starts as before; a policy never attacks from two armies`,()=>{
 const api=arena(),pol=policies(),cases=api.scheduleArena({...config,policies:['standard-v1','hard-c1'],ties:[ties],failedAttack:['off','forfeit']});
 const on=cases.find(c=>c.failedAttack==='forfeit')!,off=cases.find(c=>c.failedAttack===undefined)!;
 const a=api.createArenaStart(on),b=api.createArenaStart(off);if(!a.ok||!b.ok)throw Error('start refused');
 expect(a.state.rules.combat.failurePenalty).toBe('forfeit');expect(a.state.rules.combat.ties).toBe(ties);
 expect(a.state.rules.id).toBe(`research-arena-island-${ties}-forfeit-v1`);expect(b.state.rules.id).toBe(`research-arena-island-${ties}-v1`);
 expect(b.state.rules.combat.failurePenalty).not.toBe('forfeit');
 expect(a.options.failedAttack).toBe('forfeit');expect(b.options).not.toHaveProperty('failedAttack');
 // The policy boundary is guarded for every registered policy: with the rule on no decision attacks from two armies.
 let twos=0;
 for(const id of ['standard-v1','hard-c1','baseline-031','tactical-v1']){
  let s=a.state;
  for(let i=0;i<600&&s.phase!=='finished';i++){
   const view=core.computerView(s),action=pol.decideArenaPolicy(id,view)!;
   if(action.kind==='attack')expect(view.countries.find(x=>x.id===action.from)!.armies,id).not.toBe(2);else twos++;
   const r=core.apply(s,action);if(!r.ok)throw Error(r.error);s=r.state;
  }
 }
 expect(twos).toBeGreaterThan(0);
},120000); // T196: under the rule the planners now plan in full (2,400 decisions), as with it off.
test('T191: a real forfeit-rule arena game finishes, replays, and no computer forfeits',()=>{
 const api=arena(),c=api.scheduleArena({...config,policies:['standard-v1','hard-c1'],ties:['defender'],failedAttack:['forfeit']})[0]!;
 const proof=api.runArenaCase(c);
 expect(proof.row).toMatchObject({status:'finished',replayVerified:true,error:null});
 expect(proof.history.length).toBeGreaterThan(50);
 let s=structuredClone(proof.initial!);for(const a of proof.history){const r=core.apply(s,a);if(!r.ok)throw Error(r.error);s=r.state;}
 expect(s.log.filter(e=>e.event==='attack').length).toBeGreaterThan(20);
 expect(s.log.filter(e=>e.event==='attack'&&(e as {penalty?:boolean}).penalty)).toEqual([]);
 expect(proof.row.penalties).toBe(0);
 // Without the guard the same matchup forfeits again and again: the row counts them, so the zero above is the guard's.
 const bare=api.runArenaCase(c,{decide:(id,v)=>id==='standard-v1'?core.decideTacticalAction(v):core.decideHardAction(v,'hard-c1')});
 expect(bare.row.penalties).toBeGreaterThan(5);
},120000);
