import {COMPUTER_SPEEDS,readComputerSpeed,saveComputerSpeed,computerSpeedLabel} from './computerSpeed';
import {defaultOptions,MAP_TYPE_CHOICES,resolveMapType} from '../core/options';
import type {GameOptions,StartingArmiesRange,EventFrequency,MapTypeChoice} from '../core/options';
import {h} from './dom';
import {readButtonLabels,saveButtonLabels} from './buttonLabels';
import {storage} from './storage';
export const NEXT_GAME_SETTINGS_KEY='malpaco:next-game-settings';
export type ComputerOpponents=1|2|3;
const RANGES:readonly StartingArmiesRange[]=['1-2','1-3','1-4'];
const FREQUENCIES:readonly EventFrequency[]=['Off','Rare','Normal','Often'];
export type CombatRulesChoice='defender'|'legacy';
/** T188: the computers' strength for new games. Hard is a table of three different computers (computer-levels.ts), not one stronger player. */
export type ComputerStrengthChoice='Standard'|'Hard';
const STRENGTHS:readonly ComputerStrengthChoice[]=['Standard','Hard'];
const strength=(v:unknown):v is ComputerStrengthChoice=>STRENGTHS.includes(v as ComputerStrengthChoice);
/** T190: what an attack worn down to one army costs in new games: only the armies, or the original's country, turn and card. */
export type FailedAttackChoice='keep'|'forfeit';
export const FAILED_ATTACK_LABELS:Readonly<Record<FailedAttackChoice,string>>={keep:'Attacker keeps its country',forfeit:'Attacker loses it (original)'};
const failedAttack=(v:unknown):v is FailedAttackChoice=>v==='keep'||v==='forfeit';
export const STRENGTH_LABELS:Readonly<Record<ComputerStrengthChoice,string>>={Standard:'Standard',Hard:'Hard (a mixed table)'};
const combatRules=(v:unknown):v is CombatRulesChoice=>v==='defender'||v==='legacy';
/** T180: version 6 adds the map type; versions 1–5 keep their choices and take `seed` (Seed picks).
 * T188: version 7 adds the computer strength and the failed-attack field; versions 1–6 keep their choices and take Standard and `keep`.
 * T190: `forfeit` is that field's second value; a version 7 record without the field reads as `keep`.
 * T208: Archipelago is the default (owner, 2026-12-27). A record holds every setting once any one is changed, so `seed`
 * in versions 1–7 is the old default, not a choice: it reads as Archipelago. From version 8 `seed` is a choice and is kept. */
export interface NextGameSettings {readonly version:8;readonly computerStrength:ComputerStrengthChoice;readonly failedAttack:FailedAttackChoice;readonly mapType:MapTypeChoice;readonly combatRules:CombatRulesChoice;readonly mapSize:46|72|96;readonly computerOpponents:ComputerOpponents;readonly startingArmiesRange:StartingArmiesRange;readonly eventFrequency:EventFrequency}
export interface NextGameStore {get():string|null;set(text:string):void}
const mapSize=(v:unknown):v is 46|72|96=>v===46||v===72||v===96;
const opponents=(v:unknown):v is ComputerOpponents=>v===1||v===2||v===3;
const mapType=(v:unknown):v is MapTypeChoice=>(MAP_TYPE_CHOICES as readonly unknown[]).includes(v);
/** The launcher's names for the map types (owner decisions #480). */
export const MAP_TYPE_LABELS:Readonly<Record<MapTypeChoice,string>>={seed:'Seed picks',archipelago:'Archipelago',continents:'Continents',pangea:'Pangea (Atlantis)'};
export const defaultNextGameSettings=():NextGameSettings=>({version:8,computerStrength:'Standard',failedAttack:'keep',mapType:'archipelago',combatRules:'defender',computerOpponents:3,startingArmiesRange:'1-3',eventFrequency:'Normal',mapSize:46});
export function parseNextGameSettings(text:string|null):NextGameSettings {
 try{
  const v:unknown=text?JSON.parse(text):null;
  if(v&&typeof v==='object'&&!Array.isArray(v)){
   const p=v as Record<string,unknown>;
   if(opponents(p.computerOpponents)){
    if(p.version===3&&mapSize(p.mapSize))return {...defaultNextGameSettings(),computerOpponents:p.computerOpponents,mapSize:p.mapSize};
    if(p.version===1||p.version===2)return {...defaultNextGameSettings(),computerOpponents:p.computerOpponents};
    const size=p.mapSize===undefined?46:p.mapSize;
    const current=(p.version===7||p.version===8)&&strength(p.computerStrength)&&(p.failedAttack===undefined||failedAttack(p.failedAttack));
    if((p.version===4||((p.version===5||p.version===6||current)&&(p.version===5||mapType(p.mapType)))&&combatRules(p.combatRules))&&mapSize(size)&&RANGES.includes(p.startingArmiesRange as StartingArmiesRange)&&FREQUENCIES.includes(p.eventFrequency as EventFrequency))return {version:8,computerStrength:current?p.computerStrength as ComputerStrengthChoice:'Standard',failedAttack:current&&failedAttack(p.failedAttack)?p.failedAttack:'keep',mapType:p.version===8||((p.version===6||p.version===7)&&p.mapType!=='seed')?p.mapType as MapTypeChoice:'archipelago',combatRules:p.version===4?'defender':p.combatRules as CombatRulesChoice,mapSize:size,computerOpponents:p.computerOpponents,startingArmiesRange:p.startingArmiesRange as StartingArmiesRange,eventFrequency:p.eventFrequency as EventFrequency};
   }
  }
 }catch{/* Invalid preferences cannot invalidate a kept match. */}
 return defaultNextGameSettings();
}
export const browserNextGames:NextGameStore={get:()=>storage.getItem(NEXT_GAME_SETTINGS_KEY),set:text=>storage.setItem(NEXT_GAME_SETTINGS_KEY,text)};
export function readNextGameSettings(store:NextGameStore=browserNextGames):NextGameSettings {try{return parseNextGameSettings(store.get());}catch{return defaultNextGameSettings();}}
function save(change:Partial<NextGameSettings>,store:NextGameStore):boolean {try{store.set(JSON.stringify({...readNextGameSettings(store),...change}));return true;}catch{return false;}}
export function saveNextGameSettings(value:unknown,store:NextGameStore=browserNextGames):boolean {return opponents(value)&&save({computerOpponents:value},store);}
export function saveStartingArmySettings(value:unknown,store:NextGameStore=browserNextGames):boolean {return RANGES.includes(value as StartingArmiesRange)&&save({startingArmiesRange:value as StartingArmiesRange},store);}
export function saveEventFrequencySettings(value:unknown,store:NextGameStore=browserNextGames):boolean {return FREQUENCIES.includes(value as EventFrequency)&&save({eventFrequency:value as EventFrequency},store);}
export function saveComputerStrengthSettings(value:unknown,store:NextGameStore=browserNextGames):boolean {return strength(value)&&save({computerStrength:value},store);}
export function saveMapSizeSettings(value:unknown,store:NextGameStore=browserNextGames):boolean {return mapSize(value)&&save({mapSize:value},store);}
export function saveMapTypeSettings(value:unknown,store:NextGameStore=browserNextGames):boolean {return mapType(value)&&save({mapType:value},store);}
export function saveCombatRulesSettings(value:unknown,store:NextGameStore=browserNextGames):boolean {return combatRules(value)&&save({combatRules:value},store);}
export function saveFailedAttackSettings(value:unknown,store:NextGameStore=browserNextGames):boolean {return failedAttack(value)&&save({failedAttack:value},store);}
/** A snapshot only for a fresh game. Old saved options/rate identities remain untouched.
 * T180: the map type is resolved here (Seed picks draws from the seed's own map-type stream), so a
 * game's options name the type it was built with. Archipelago options keep their earlier shape (no
 * `mapType`, numbered names at 72/96); Continents and Pangea carry the type and no T94 theme, since
 * they are always lore-named.
 */
export function nextGameOptions(seed:number,settings:NextGameSettings=readNextGameSettings()):GameOptions {
 const type=resolveMapType(settings.mapType,seed),{names:_themed,...lore}=defaultOptions();
 return {...(type==='archipelago'?defaultOptions():{...lore,mapType:type}),seed,...(settings.mapSize===46?{}:{regionCount:settings.mapSize,...(type==='archipelago'?{names:'numbered' as const}:{})}),islandRules:1,...(settings.combatRules==='defender'?{combatPreset:'defender-v1' as const}:{}),...(settings.failedAttack==='forfeit'?{failedAttack:'forfeit' as const}:{}),startingArmiesRange:settings.startingArmiesRange,eventFrequency:settings.eventFrequency,seats:[{kind:'human'},...Array.from({length:settings.computerOpponents},()=>({kind:'computer' as const}))],computerStrengths:Array.from({length:settings.computerOpponents},()=>settings.computerStrength)};
}
export class NextGameSettingsDialog {
 readonly button=h('button',{id:'next-game-settings-button',type:'button','aria-label':'Settings for the next game'},'Settings');
 readonly dialog=h('dialog',{id:'next-game-settings-dialog',class:'game-help next-game-settings','aria-labelledby':'next-game-settings-title'});
 private readonly close=h('button',{id:'close-next-game-settings',type:'button'},'Close');
 private readonly opponents=h('select',{id:'next-game-opponents'},...[1,2,3].map(n=>h('option',{value:String(n)},String(n))));
 private readonly starting=h('select',{id:'next-game-starting-armies'},...RANGES.map(v=>h('option',{value:v},v.replace('-','–'))));
 private readonly frequency=h('select',{id:'next-game-event-frequency'},...FREQUENCIES.map(v=>h('option',{value:v},v)));
 private readonly type=h('select',{id:'next-game-map-type'},...MAP_TYPE_CHOICES.map(v=>h('option',{value:v},MAP_TYPE_LABELS[v])));
 private readonly size=h('select',{id:'next-game-map-size'},...[46,72,96].map(n=>h('option',{value:String(n)},`${n} regions`)));
 private readonly strength=h('select',{id:'next-game-computer-strength',title:'Hard seats three different computers; Help explains each'},...STRENGTHS.map(v=>h('option',{value:v},STRENGTH_LABELS[v])));
 private readonly combat=h('select',{id:'next-game-combat-rules','aria-describedby':'next-game-combat-note'},h('option',{value:'defender'},'Defender wins ties'),h('option',{value:'legacy'},'Legacy (reroll ties)'));
 private readonly failed=h('select',{id:'next-game-failed-attack',title:'An attack worn down to one army with the defender standing','aria-describedby':'next-game-combat-note'},...(['keep','forfeit'] as const).map(v=>h('option',{value:v},FAILED_ATTACK_LABELS[v])));
 private readonly error=h('p',{role:'alert',class:'match-error'});
 private readonly speed=h('select',{id:'computer-turn-speed','aria-describedby':'button-labels-note'},...COMPUTER_SPEEDS.map(value=>h('option',{value},computerSpeedLabel(value))));
 private readonly labels=h('select',{id:'button-labels','aria-describedby':'button-labels-note'},h('option',{value:'text'},'Text'),h('option',{value:'icons'},'Icons'),h('option',{value:'auto'},'Text 2 turns, then Icons'));
 constructor(private readonly store:NextGameStore=browserNextGames,onOpen?:()=>void,onClose?:()=>void){
  this.close.onclick=()=>this.dialog.close();
  const field=(name:string,select:HTMLSelectElement)=>h('div',{class:'next-game-setting'},h('label',{for:select.id},name),select);
  this.dialog.append(h('header',{class:'game-help-head'},h('h2',{id:'next-game-settings-title'},'Settings'),this.close),field('Button labels',this.labels),field('Computer turn speed',this.speed),h('p',{id:'button-labels-note',class:'card-note'},'These display choices apply now and to future games. Automatic mode shows text for your first two turns, then icons. Map tools and amount controls always use symbols.'),field('Computer opponents',this.opponents),field('Computer strength',this.strength),field('Starting armies',this.starting),field('Disasters and production',this.frequency),field('Map type',this.type),field('Map size',this.size),field('Combat rules',this.combat),field('Failed attack',this.failed),h('p',{id:'next-game-combat-note',class:'card-note'},'For new games. Kept games retain their combat rules.'),this.error);
  this.button.onclick=()=>{onOpen?.();this.refresh();this.dialog.showModal();this.opponents.focus();};
  const edited=(ok:boolean)=>{if(ok)this.error.textContent='';else{this.refresh();this.error.textContent='Could not keep these settings on this device. Your current game is unchanged.';}};
  this.strength.onchange=()=>edited(saveComputerStrengthSettings(this.strength.value,this.store));
  this.opponents.onchange=()=>edited(saveNextGameSettings(Number(this.opponents.value),this.store));
  this.starting.onchange=()=>edited(saveStartingArmySettings(this.starting.value,this.store));
  this.type.onchange=()=>edited(saveMapTypeSettings(this.type.value,this.store));
  this.size.onchange=()=>edited(saveMapSizeSettings(Number(this.size.value),this.store));
  this.combat.onchange=()=>edited(saveCombatRulesSettings(this.combat.value,this.store));
  this.failed.onchange=()=>edited(saveFailedAttackSettings(this.failed.value,this.store));
  this.frequency.onchange=()=>edited(saveEventFrequencySettings(this.frequency.value,this.store));
  this.speed.onchange=()=>{if(saveComputerSpeed(this.speed.value))this.error.textContent='';else{this.speed.value=readComputerSpeed();this.error.textContent='Could not keep the computer speed setting on this device.';}};
  this.labels.onchange=()=>{if(saveButtonLabels(this.labels.value))this.error.textContent='';else{this.labels.value=readButtonLabels();this.error.textContent='Could not keep the button display setting on this device.';}};
  this.dialog.addEventListener('close',()=>onClose?.());
 }
 inlineContent():HTMLElement {const content=h('div',{class:'next-game-settings'});for(const n of [...this.dialog.children])if(n.tagName!=='HEADER')content.append(n);this.refresh();return content;}
 refresh():void {const s=readNextGameSettings(this.store);this.labels.value=readButtonLabels();this.speed.value=readComputerSpeed();this.opponents.value=String(s.computerOpponents);this.strength.value=s.computerStrength;this.starting.value=s.startingArmiesRange;this.frequency.value=s.eventFrequency;this.combat.value=s.combatRules;this.failed.value=s.failedAttack;this.type.value=s.mapType;this.size.value=String(s.mapSize);this.error.textContent='';}
 dispose():void {this.dialog.remove();}
}
