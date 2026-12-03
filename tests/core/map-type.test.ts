// T180: the map type option, its seed-picked default and the geographic/4 and /5 save identities.
import {describe,expect,it} from 'vitest';
import {apply} from '../../src/core/rules';
import {decideTacticalAction} from '../../src/core/computer';
import {computerView} from '../../src/core/computer-view';
import {createGeographicGame,mapGeneratorFor} from '../../src/core/geographic-game';
import {generateGeographicBoard,PANGEA_GENERATOR,CONTINENTS_GENERATOR} from '../../src/core/geographic-board';
import {nameMap,loreRng} from '../../src/core/lore-names';
import {defaultOptions,MAP_TYPES,PINNED_ARCHIPELAGO_SEEDS,resolveMapType,validateGameOptions,OptionsError} from '../../src/core/options';
import type {GameOptions,MapType,MapTypeChoice} from '../../src/core/options';
import {defenderIslandRules,defenderMatchIdentity} from '../../src/core/combat-presets';
import {islandRules} from '../../src/core/state';
import {deserializeVersionedMatch,serializeVersionedMatch,serializeMatch,identityMapType,
 PANGEA_DEFENDER_MATCH_IDENTITY,PANGEA_EVENT_MATCH_IDENTITY,CONTINENTS_DEFENDER_MATCH_IDENTITY,CONTINENTS_EVENT_MATCH_IDENTITY,GEOGRAPHIC_EVENT_MATCH_IDENTITY} from '../../src/core/match-save';
import type {MatchIdentity} from '../../src/core/match-save';
import {nextGameOptions,defaultNextGameSettings} from '../../src/ui/nextGameSettings';
import {geographicSetupIdentity} from '../../src/ui/geographicGame';
import type {Action,GameState} from '../../src/core/types';

const settings=(mapType:MapTypeChoice,mapSize:46|72|96=46)=>({...defaultNextGameSettings(),mapType,mapSize});
const identityOf=(o:GameOptions):MatchIdentity=>geographicSetupIdentity(o,false,2);
const create=(o:GameOptions)=>{
 const rules=o.combatPreset==='defender-v1'?defenderIslandRules(o):islandRules(o);
 return createGeographicGame(o,rules,{},mapGeneratorFor(resolveMapType(o.mapType,o.seed),o.regionCount===undefined?2:3));
};
/** Plays `count` actions the computer policy chooses for whoever moves, the human seat included. */
function play(state:GameState,count:number):{state:GameState;actions:Action[]} {
 const actions:Action[]=[];
 for(let i=0;i<count;i++){if(state.phase==='finished'||state.phase==='human-loss')break;const action=decideTacticalAction(computerView(state));if(!action)break;const next=apply(state,action);if(!next.ok)throw Error(next.error);actions.push(action);state=next.state;}
 return {state,actions};
}

describe('each map type and size round-trips save → load → replay',()=>{
 for(const type of MAP_TYPES)for(const size of [46,72,96] as const)it(`${type} ${size}`,()=>{
  const options=nextGameOptions(3,settings(type,size)),identity=identityOf(options),created=create(options);
  if(!created.ok)throw Error(created.errors.join('; '));
  expect(created.state.map.provinces).toHaveLength(size);
  expect(identityMapType(identity)).toBe(type);
  const {state,actions}=play(created.state,60);
  expect(actions.length).toBeGreaterThan(10);
  const text=serializeVersionedMatch(options,actions,identity),loaded=deserializeVersionedMatch(text);
  expect(loaded.identity).toEqual(identity);
  expect(loaded.options).toEqual(validateGameOptions(options));
  expect(loaded.state).toEqual(state);
  expect(loaded.initialState).toEqual(created.state);
  expect(loaded.geography).toEqual(created.geography);
  expect(serializeVersionedMatch(loaded.options,loaded.state.history,loaded.identity)).toBe(text);
 },60000);
});

describe('new map types',()=>{
 it('are lore-named from their own stream, Archipelago keeps its naming',()=>{
  for(const [type,generator] of [['pangea',PANGEA_GENERATOR],['continents',CONTINENTS_GENERATOR]] as const){
   const options=nextGameOptions(3,settings(type)),created=create(options);if(!created.ok)throw Error(created.errors.join());
   const board=generateGeographicBoard(3,{regionCount:46},generator as typeof PANGEA_GENERATOR);if(!board.ok)throw Error('board');
   const named=nameMap(board.map,loreRng(3));
   expect(created.state.map.provinces.map(p=>p.name)).toEqual(named.provinces.map(p=>p.name));
   expect(created.state.map.islands.map(i=>i.name)).toEqual(named.islands.map(i=>i.name));
   expect(created.state.map.landmasses?.map(l=>l.name)).toEqual(named.landmasses?.map(l=>l.name));
   expect(created.state.map.provinces.some(p=>/^Country \d+$/.test(p.name))).toBe(false);
   expect(options.names).toBeUndefined();expect(options.mapType).toBe(type);
  }
  const large=nextGameOptions(3,settings('archipelago',96));expect(large.names).toBe('numbered');expect(Object.hasOwn(large,'mapType')).toBe(false);
  const small=nextGameOptions(3,settings('archipelago'));expect(small.names).toBe('seed');expect(Object.hasOwn(small,'mapType')).toBe(false);
 });
 it('take the defender or island stage on geographic/4 and /5',()=>{
  const legacy={...defaultNextGameSettings(),combatRules:'legacy' as const};
  expect(identityOf(nextGameOptions(1,settings('pangea')))).toEqual(PANGEA_DEFENDER_MATCH_IDENTITY);
  expect(identityOf(nextGameOptions(1,{...legacy,mapType:'pangea'}))).toEqual(PANGEA_EVENT_MATCH_IDENTITY);
  expect(identityOf(nextGameOptions(1,settings('continents')))).toEqual(CONTINENTS_DEFENDER_MATCH_IDENTITY);
  expect(identityOf(nextGameOptions(1,{...legacy,mapType:'continents'}))).toEqual(CONTINENTS_EVENT_MATCH_IDENTITY);
  expect(identityOf(nextGameOptions(1,settings('archipelago')))).toEqual(defenderMatchIdentity(2));
  expect(identityOf(nextGameOptions(1,settings('archipelago',72)))).toEqual(defenderMatchIdentity(3));
 });
});

describe("'seed' resolves deterministically",()=>{
 it('from its own stream: the same seed gives the same type, every time',()=>{
  for(let seed=0;seed<200;seed++){
   const type=resolveMapType('seed',seed);
   expect(MAP_TYPES).toContain(type);
   expect(resolveMapType('seed',seed)).toBe(type);
   expect(resolveMapType(validateGameOptions({...defaultOptions(),seed,mapType:'seed'}).mapType,seed)).toBe(type);
  }
  expect(resolveMapType('seed',0xffffffff)).toBe(resolveMapType('seed',0xffffffff));
 });
 it('Seed picks builds the same game as the explicit type it resolves to',()=>{
  for(const seed of [1,2,3,4,5,6]){
   const picked=nextGameOptions(seed,settings('seed')),explicit=nextGameOptions(seed,settings(resolveMapType('seed',seed)));
   expect(picked).toEqual(explicit);
   expect(Object.hasOwn(picked,'mapType')?picked.mapType:'archipelago').toBe(resolveMapType('seed',seed));
  }
  // An unresolved 'seed' in options builds the resolved type's board too.
  const seed=[...Array(60).keys()].find(s=>resolveMapType('seed',s)==='pangea')!;
  const explicit=create(nextGameOptions(seed,settings('pangea'))),raw=create({...nextGameOptions(seed,settings('pangea')),mapType:'seed'});
  if(!explicit.ok||!raw.ok)throw Error('board');expect(raw.state).toEqual(explicit.state);
 });
 it('keeps the long-pinned seeds on Archipelago',()=>{
  for(const seed of PINNED_ARCHIPELAGO_SEEDS)expect(resolveMapType('seed',seed)).toBe('archipelago');
 });
 it('all three types appear across seeds 1–60',()=>{
  const seen=new Map<MapType,number>();for(let seed=1;seed<=60;seed++){const t=resolveMapType('seed',seed);seen.set(t,(seen.get(t)??0)+1);}
  expect([...seen.keys()].sort()).toEqual([...MAP_TYPES].sort());
 });
});

describe('a mapType absent from old options is Archipelago',()=>{
 it('resolves to Archipelago and builds the same board as explicit Archipelago',()=>{
  const old={...defaultOptions(),seed:1994};
  expect(Object.hasOwn(validateGameOptions(old),'mapType')).toBe(false);
  expect(resolveMapType(old.mapType,old.seed)).toBe('archipelago');
  for(const generator of [1,2] as const){
   const before=createGeographicGame(old,undefined,{},generator),explicit=createGeographicGame({...old,mapType:'archipelago'},undefined,{},generator);
   if(!before.ok||!explicit.ok)throw Error('board');expect(explicit.state).toEqual(before.state);expect(explicit.geography).toEqual(before.geography);
  }
 });
 it('Seed picks never moves an Archipelago board: a seed that resolves to Archipelago gives the old board',()=>{
  const seed=[...Array(60).keys()].map(s=>s+1).find(s=>resolveMapType('seed',s)==='archipelago')!;
  const old={...defaultOptions(),seed,islandRules:1 as const,combatPreset:'defender-v1' as const};
  const before=createGeographicGame(old,defenderIslandRules(old),{},2),picked=create(nextGameOptions(seed,settings('seed')));
  if(!before.ok||!picked.ok)throw Error('board');expect(picked.state).toEqual(before.state);
 });
 it('an old save without mapType loads as Archipelago',()=>{
  const old={...defaultOptions(),seed:7,islandRules:1 as const},text=serializeVersionedMatch(old,[],GEOGRAPHIC_EVENT_MATCH_IDENTITY),loaded=deserializeVersionedMatch(text);
  expect(identityMapType(loaded.identity)).toBe('archipelago');expect(Object.hasOwn(loaded.options,'mapType')).toBe(false);
  expect(JSON.parse(text).options).not.toHaveProperty('mapType');
 });
});

describe('save identities refuse a map type that does not match',()=>{
 const pangea=nextGameOptions(3,settings('pangea'));
 const wire=(identity:MatchIdentity,options:unknown)=>JSON.stringify({format:'malpaco-match',version:2,boardGenerator:identity.boardGenerator,rules:identity.rules,actionSchemaVersion:identity.actionSchemaVersion,options,actions:[]});
 it.each([
  ['an unresolved seed',PANGEA_DEFENDER_MATCH_IDENTITY,{...pangea,mapType:'seed'}],
  ['the other new type',PANGEA_DEFENDER_MATCH_IDENTITY,{...pangea,mapType:'continents'}],
  ['no type on geographic/4',PANGEA_DEFENDER_MATCH_IDENTITY,(({mapType:_t,...o})=>o)(pangea)],
  ['a T94 theme on geographic/5',CONTINENTS_DEFENDER_MATCH_IDENTITY,{...pangea,mapType:'continents',names:'seed'}],
  ['a type on an Archipelago identity',defenderMatchIdentity(2),{...pangea,mapType:'archipelago'}],
  ['Pangea on an Archipelago identity',defenderMatchIdentity(2),pangea],
 ] as const)('%s',(_name,identity,options)=>{expect(()=>deserializeVersionedMatch(wire(identity,options))).toThrow(/map type/i);});
 it('refuses geographic/4 on other rules and a type in a version-1 save',()=>{
  expect(()=>deserializeVersionedMatch(wire({...PANGEA_DEFENDER_MATCH_IDENTITY,rules:{id:'victory',version:1},actionSchemaVersion:2},pangea))).toThrow(/unsupported/i);
  expect(()=>serializeMatch({...defaultOptions(),seed:3,mapType:'pangea'},[])).toThrow(/versioned rules identity/);
 });
 it('validates the option',()=>{
  expect(()=>validateGameOptions({...defaultOptions(),mapType:'islands'})).toThrow(OptionsError);
  for(const t of ['seed',...MAP_TYPES])expect(validateGameOptions({...defaultOptions(),mapType:t}).mapType).toBe(t);
 });
});
