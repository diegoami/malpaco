import {expect,test} from 'vitest';
import {saveMapTypeSettings,defaultNextGameSettings,parseNextGameSettings,readNextGameSettings,saveCombatRulesSettings,saveNextGameSettings,saveStartingArmySettings,saveEventFrequencySettings,saveMapSizeSettings,saveComputerStrengthSettings,saveFailedAttackSettings,nextGameOptions} from '../../src/ui/nextGameSettings';
import type {NextGameStore} from '../../src/ui/nextGameSettings';
import {validateGameOptions} from '../../src/core/options';
for(const version of [1,2,3])for(const count of [1,2,3] as const)test(`v${version} migrates ${count} opponents and drops obsolete rate only from future preferences`,()=>{
 const old={version,computerOpponents:count,reinforcementDivisor:7,mapSize:46},text=JSON.stringify(old),settings=parseNextGameSettings(text);expect(settings).toEqual({...defaultNextGameSettings(),computerOpponents:count});expect(JSON.stringify(old)).toBe(text);
 const o=nextGameOptions(7,settings);expect(validateGameOptions(o)).toEqual(o);expect(o.seats).toHaveLength(count+1);expect(o.computerStrengths).toEqual(Array(count).fill('Standard'));expect(o.islandRules).toBe(1);expect(Object.hasOwn(o,'reinforcementDivisor')).toBe(false);
});
for(const range of ['1-2','1-3','1-4'] as const)for(const frequency of ['Off','Rare','Normal','Often'] as const)test(`${range} / ${frequency} remains independent from opponent edits`,()=>{
 let text=JSON.stringify({version:2,computerOpponents:2,reinforcementDivisor:1});const store:NextGameStore={get:()=>text,set:v=>{text=v;}};
 expect(saveStartingArmySettings(range,store)).toBe(true);expect(saveEventFrequencySettings(frequency,store)).toBe(true);expect(saveNextGameSettings(1,store)).toBe(true);expect(readNextGameSettings(store)).toEqual({version:8,computerStrength:'Standard',failedAttack:'keep',mapType:'archipelago',combatRules:'defender',mapSize:46,computerOpponents:1,startingArmiesRange:range,eventFrequency:frequency});
 const o=nextGameOptions(8,readNextGameSettings(store));expect(o.startingArmiesRange).toBe(range);expect(o.eventFrequency).toBe(frequency);expect(o.seats).toHaveLength(2);
 const before=text;for(const v of [null,'1-5',3,''])expect(saveStartingArmySettings(v,store)).toBe(false);for(const v of [null,'Never',0])expect(saveEventFrequencySettings(v,store)).toBe(false);for(const v of [0,4,'2'])expect(saveNextGameSettings(v,store)).toBe(false);expect(text).toBe(before);
 const full:NextGameStore={get:()=>text,set:()=>{throw Error('quota');}};expect(saveStartingArmySettings('1-4',full)).toBe(false);expect(saveEventFrequencySettings('Off',full)).toBe(false);expect(saveNextGameSettings(3,full)).toBe(false);expect(text).toBe(before);
});
for(const text of [null,'{','[]','{}','{"version":4,"computerOpponents":2}','{"version":5,"computerOpponents":2}','{"version":1,"computerOpponents":4}'])test(`invalid preferences retain defaults: ${text}`,()=>expect(parseNextGameSettings(text)).toEqual(defaultNextGameSettings()));
test('new options snapshot never changes earlier options or a frozen preference',()=>{
 const preference=Object.freeze({...defaultNextGameSettings(),startingArmiesRange:'1-4' as const}),old=nextGameOptions(7),before=JSON.stringify(old);expect(nextGameOptions(8,preference).startingArmiesRange).toBe('1-4');expect(JSON.stringify(old)).toBe(before);expect(readNextGameSettings({get:()=>{throw Error('blocked');},set:()=>{}})).toEqual(defaultNextGameSettings());
});

for(const size of [46,72,96] as const)test(`map size ${size} migrates old choices and preserves starting/event edits`,()=>{
 let text=JSON.stringify({version:3,computerOpponents:2,reinforcementDivisor:7,mapSize:size});const store:NextGameStore={get:()=>text,set:v=>{text=v;}};
 expect(readNextGameSettings(store).mapSize).toBe(size);expect(saveStartingArmySettings('1-4',store)).toBe(true);expect(saveEventFrequencySettings('Off',store)).toBe(true);expect(saveNextGameSettings(1,store)).toBe(true);expect(readNextGameSettings(store).mapSize).toBe(size);
 expect(saveMapSizeSettings(46,store)).toBe(true);expect(readNextGameSettings(store).startingArmiesRange).toBe('1-4');expect(readNextGameSettings(store).eventFrequency).toBe('Off');
 const before=text;expect(saveMapSizeSettings(80,store)).toBe(false);expect(saveMapSizeSettings(72,{get:()=>text,set:()=>{throw Error('quota');}})).toBe(false);expect(text).toBe(before);
});
test('combat is the only new preference,defaults to defender,and preserves version4 settings',()=>{
 const original={version:4,mapSize:72,computerOpponents:2,startingArmiesRange:'1-4',eventFrequency:'Rare'},s=parseNextGameSettings(JSON.stringify(original));
 expect(s).toMatchObject({version:8,mapType:'archipelago',mapSize:72,computerOpponents:2,startingArmiesRange:'1-4',eventFrequency:'Rare',combatRules:'defender'});
 const o=nextGameOptions(11,s);expect(o.combatPreset).toBe('defender-v1');expect(validateGameOptions(o)).toEqual(o);expect(Object.hasOwn(s,'aiPolicy')).toBe(false);
});

test('Legacy combat persists independently and quota failures keep the last stored choice',()=>{
 let text=JSON.stringify(defaultNextGameSettings());const store:NextGameStore={get:()=>text,set:v=>{text=v;}};
 expect(saveCombatRulesSettings('legacy',store)).toBe(true);expect(nextGameOptions(11,readNextGameSettings(store)).combatPreset).toBeUndefined();
 expect(saveStartingArmySettings('1-4',store)).toBe(true);expect(readNextGameSettings(store).combatRules).toBe('legacy');
 const old=text;expect(saveCombatRulesSettings('attacker',store)).toBe(false);expect(saveCombatRulesSettings('defender',{get:()=>text,set:()=>{throw Error('quota');}})).toBe(false);expect(text).toBe(old);
});

// T208: Archipelago is the default. Before version 8 a stored `seed` was only the old default.
test('new players get Archipelago; an old stored Seed picks becomes it, a later choice of Seed picks is kept',()=>{
 expect(defaultNextGameSettings().mapType).toBe('archipelago');expect(parseNextGameSettings(null).mapType).toBe('archipelago');
 for(const seed of [1,2,3,4,5,6])expect(nextGameOptions(seed,defaultNextGameSettings()).mapType).toBeUndefined();
 const {version:_v,...rest}=defaultNextGameSettings();
 for(const version of [6,7]){
  expect(parseNextGameSettings(JSON.stringify({...rest,version,mapType:'seed',computerOpponents:2}))).toEqual({...defaultNextGameSettings(),computerOpponents:2});
  expect(parseNextGameSettings(JSON.stringify({...rest,version,mapType:'pangea'})).mapType).toBe('pangea');
 }
 let text:string|null=JSON.stringify({...rest,version:7,mapType:'seed'});const store:NextGameStore={get:()=>text,set:v=>{text=v;}};
 expect(saveMapTypeSettings('seed',store)).toBe(true);expect(JSON.parse(text!)).toMatchObject({version:8,mapType:'seed'});
 expect(saveMapSizeSettings(72,store)).toBe(true);expect(readNextGameSettings(store).mapType).toBe('seed');
});
// T188: version 7 carries the computer strength and the failed-attack field.
test('the strength round-trips Hard and is written with the failed-attack default',()=>{
 let text:string|null=null;const store:NextGameStore={get:()=>text,set:v=>{text=v;}};
 expect(readNextGameSettings(store).computerStrength).toBe('Standard');
 expect(saveComputerStrengthSettings('Hard',store)).toBe(true);
 expect(JSON.parse(text!)).toMatchObject({version:8,computerStrength:'Hard',failedAttack:'keep'});
 expect(readNextGameSettings(store)).toEqual({...defaultNextGameSettings(),computerStrength:'Hard'});
 expect(saveComputerStrengthSettings('Harder',store)).toBe(false);expect(saveComputerStrengthSettings(undefined,store)).toBe(false);
 expect(readNextGameSettings(store).computerStrength).toBe('Hard');
});
for(const version of [4,5,6])test(`version ${version} migrates to Standard and keeps its choices`,()=>{
 const old={version,mapSize:72,computerOpponents:2,startingArmiesRange:'1-4',eventFrequency:'Rare',combatRules:'legacy',...(version===6?{mapType:'pangea'}:{})};
 const text=JSON.stringify(old),s=parseNextGameSettings(text);
 expect(s).toMatchObject({version:8,computerStrength:'Standard',failedAttack:'keep',mapSize:72,computerOpponents:2,startingArmiesRange:'1-4',eventFrequency:'Rare',combatRules:version===4?'defender':'legacy',mapType:version===6?'pangea':'archipelago'});
 expect(JSON.stringify(old)).toBe(text);
});
for(const text of ['{"version":7,"computerOpponents":2,"computerStrength":"Easy","failedAttack":"keep","mapSize":46,"startingArmiesRange":"1-3","eventFrequency":"Normal","combatRules":"defender","mapType":"seed"}','{"version":7,"computerOpponents":2,"computerStrength":"Hard","failedAttack":"lose","mapSize":46,"startingArmiesRange":"1-3","eventFrequency":"Normal","combatRules":"defender","mapType":"seed"}'])
 test('an invalid version 7 record falls back to the defaults',()=>expect(parseNextGameSettings(text)).toEqual(defaultNextGameSettings()));
test('a failed write keeps the old record and reports it',()=>{
 let text:string|null=JSON.stringify({...defaultNextGameSettings(),computerOpponents:2});
 const store:NextGameStore={get:()=>text,set:()=>{throw new Error('quota');}};
 expect(saveComputerStrengthSettings('Hard',store)).toBe(false);
 expect(readNextGameSettings(store)).toEqual({...defaultNextGameSettings(),computerOpponents:2});
});
test('a new game takes the chosen strength on every computer seat; the default is Standard',()=>{
 expect(nextGameOptions(1,{...defaultNextGameSettings(),computerOpponents:3}).computerStrengths).toEqual(['Standard','Standard','Standard']);
 const hard=nextGameOptions(1,{...defaultNextGameSettings(),computerOpponents:2,computerStrength:'Hard'});
 expect(hard.computerStrengths).toEqual(['Hard','Hard']);expect(()=>validateGameOptions(hard)).not.toThrow();
});

// T190: the failed-attack rule is version 7's second value of a field T188 already stored.
test('the failed-attack choice saves, changes only new games and stays independent of the tie rule',()=>{
 let text:string|null=null;const store:NextGameStore={get:()=>text,set:v=>{text=v;}},old=nextGameOptions(11,readNextGameSettings(store)),before=JSON.stringify(old);
 expect(Object.hasOwn(old,'failedAttack')).toBe(false);
 expect(saveFailedAttackSettings('forfeit',store)).toBe(true);expect(JSON.parse(text!)).toMatchObject({version:8,failedAttack:'forfeit'});
 for(const [ties,preset] of [['defender','defender-v1'],['legacy',undefined]] as const){
  expect(saveCombatRulesSettings(ties,store)).toBe(true);const o=nextGameOptions(11,readNextGameSettings(store));
  expect(o.failedAttack).toBe('forfeit');expect(o.combatPreset).toBe(preset);expect(validateGameOptions(o)).toEqual(o);
 }
 expect(JSON.stringify(old)).toBe(before);
 const kept=text;for(const v of ['lose','',null,1])expect(saveFailedAttackSettings(v,store)).toBe(false);expect(text).toBe(kept);
 expect(saveFailedAttackSettings('keep',store)).toBe(true);expect(Object.hasOwn(nextGameOptions(11,readNextGameSettings(store)),'failedAttack')).toBe(false);
});
test('a version 7 record without the field reads as keep and keeps its other choices',()=>{
 const {failedAttack:_absent,...record}={...defaultNextGameSettings(),computerStrength:'Hard' as const,mapSize:72 as const};
 expect(parseNextGameSettings(JSON.stringify(record))).toEqual({...record,failedAttack:'keep'});
});
for(const version of [4,5,6])test(`version ${version} cannot carry the original rule in: it takes keep`,()=>{
 const old={version,mapSize:72,computerOpponents:2,startingArmiesRange:'1-4',eventFrequency:'Rare',combatRules:'legacy',mapType:'pangea',failedAttack:'forfeit'};
 expect(parseNextGameSettings(JSON.stringify(old))).toMatchObject({version:8,mapSize:72,failedAttack:'keep'});
});
