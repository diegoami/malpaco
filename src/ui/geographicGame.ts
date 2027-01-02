import {defenderMatchIdentity,forfeitMatchIdentity,islandRulesFor} from '../core/combat-presets';
import {GameLauncher} from './gameLauncher';
import {configurableRaidCardsRules} from '../core/state';
import {createGame,defaultOptions,raidCardsRules} from '../core';
import type {GameOptions,GameState} from '../core';
import {createGeographicGame,mapGeneratorFor} from '../core/geographic-game';
import {resolveMapType} from '../core/options';
import type {MapType} from '../core/options';
import {NAME_THEMES,THEME_LABELS} from '../core/flavour-names';
import type {NameChoice} from '../core/flavour-names';
import type {MatchGeography} from '../core/geographic-game';
import {createPresentationService} from './generatedGeographyPresentationService';
import type {MatchLoadContext} from './referenceMatchFiles';
import type {GeographicGameResult} from '../core/geographic-game';
import {deserializeVersionedMatch,GEOGRAPHIC_MATCH_IDENTITY,GEOGRAPHIC_RAID_CARD_MATCH_IDENTITY,GEOGRAPHIC_V2_MATCH_IDENTITY,GEOGRAPHIC_V2_RAID_CARD_MATCH_IDENTITY,GEOGRAPHIC_V2_CONFIGURABLE_CARD_MATCH_IDENTITY,GEOGRAPHIC_EVENT_MATCH_IDENTITY,GEOGRAPHIC_V3_CONFIGURABLE_CARD_MATCH_IDENTITY,GEOGRAPHIC_V3_EVENT_MATCH_IDENTITY,REFERENCE_MATCH_IDENTITY,PANGEA_EVENT_MATCH_IDENTITY,PANGEA_DEFENDER_MATCH_IDENTITY,CONTINENTS_EVENT_MATCH_IDENTITY,CONTINENTS_DEFENDER_MATCH_IDENTITY,identityMapType} from '../core/match-save';
import type {LoadedVersionedMatch,MatchIdentity} from '../core/match-save';
import {GeographicMapView} from './geographicMapView';
import {GeneratedMapView} from './generatedMapView';
import {ReferenceMapView} from './referenceMapView';
import {ReferenceBattleGame} from './referenceBattleGame';
import type {BattlePreferences} from './referenceBattleGame';
import {ReferenceMatchFiles} from './referenceMatchFiles';
import type {MatchPresentation} from './matchPresentation';
import {h} from './dom';
import {addGame,browserScores,parseScoreboard,totalsLine} from './scoreboard';
import type {BattleSpeed} from './battleController';
import {nextGameOptions,readNextGameSettings} from './nextGameSettings';
import {storage} from './storage';
import {demoMatch} from './demoGame';

/** Stage selection is shared by creation and its save/presentation identity.
 * Card hands currently support a spectator or one human. Shared human hands
 * keep the historical stage until the private handover workflow is available.
 */
export function geographicSetupIdentity(options:GameOptions,manual=false,generator:1|2=setupGenerator()):MatchIdentity {
 const humanCount=options.seats.filter(seat=>seat.kind==='human').length,raid=!manual&&humanCount<=1;
 // T180: Pangea and Continents exist only in the stages new player games use (island rules, either combat).
 const type=resolveMapType(options.mapType,options.seed);
 if(type!=='archipelago'){
  if(!raid||options.islandRules!==1)throw Error('Continents and Pangea maps need island rules and at most one human seat.');
  if(options.failedAttack==='forfeit')return forfeitMatchIdentity(type==='pangea'?4:5,options.combatPreset==='defender-v1'?'island-defender-forfeit':'island-forfeit');
  return options.combatPreset==='defender-v1'?(type==='pangea'?PANGEA_DEFENDER_MATCH_IDENTITY:CONTINENTS_DEFENDER_MATCH_IDENTITY):(type==='pangea'?PANGEA_EVENT_MATCH_IDENTITY:CONTINENTS_EVENT_MATCH_IDENTITY);
 }
 if(generator===2&&raid&&options.failedAttack==='forfeit')return forfeitMatchIdentity(options.regionCount===undefined?2:3,options.combatPreset==='defender-v1'?'island-defender-forfeit':'island-forfeit');
 if(generator===2&&raid&&options.combatPreset==='defender-v1')return defenderMatchIdentity(options.regionCount===undefined?2:3);
 if(generator===2&&raid&&options.islandRules===1)return options.regionCount===undefined?GEOGRAPHIC_EVENT_MATCH_IDENTITY:GEOGRAPHIC_V3_EVENT_MATCH_IDENTITY;
 if(generator===2&&raid&&options.reinforcementDivisor!==undefined)return options.regionCount===undefined?GEOGRAPHIC_V2_CONFIGURABLE_CARD_MATCH_IDENTITY:GEOGRAPHIC_V3_CONFIGURABLE_CARD_MATCH_IDENTITY;
 return generator===2?(raid?GEOGRAPHIC_V2_RAID_CARD_MATCH_IDENTITY:GEOGRAPHIC_V2_MATCH_IDENTITY):(raid?GEOGRAPHIC_RAID_CARD_MATCH_IDENTITY:GEOGRAPHIC_MATCH_IDENTITY);
}
/** New games grow their islands (T95, geographic/2); `?generator=1` keeps the frozen witness maps. */
export function setupGenerator():1|2 {
 return typeof location!=='undefined'&&new URLSearchParams(location.search).get('generator')==='1'?1:2;
}
type Accepted=Extract<GeographicGameResult,{ok:true}>;
interface SetupDependencies {
 create:(options:GameOptions)=>GeographicGameResult;
 report:(result:Extract<GeographicGameResult,{ok:false}>)=>void;
 mount:(options:GameOptions,result:Accepted)=>void;
}
/** Shared by the mounted form and deterministic refusal/retry acceptance. */
export function createGeographicSetupController(dependencies:SetupDependencies){
 return {start(options:GameOptions){const result=dependencies.create(options);if(result.ok)dependencies.mount(options,result);else dependencies.report(result);}};
}

/**
 * T96/T100: the player's current game, kept in this browser only; private modes simply do not
 * resume. A slot holds the versioned save text and, beside it, `{id,paused}` (the id records the
 * game on the scoreboard once). The root page has one slot, and each `?seed=N` its own.
 */
const STORED_GAME='malpaco:current-game';
interface Slot {readonly game:string;readonly meta:string}
interface GameMeta {id:string;paused:boolean;eventAck?:number;eventMarksCleared?:number}
const local={
 get:(key:string):string|null=>{try{return storage.getItem(key);}catch{return null;}},
 set:(key:string,text:string|null)=>{try{if(text===null)storage.removeItem(key);else storage.setItem(key,text);}catch{/* not kept */}},
};
const readMeta=(slot:Slot):GameMeta|null=>{try{const v=JSON.parse(local.get(slot.meta)??'null');return v&&typeof v.id==='string'&&v.id?{id:v.id,paused:v.paused===true,...(Number.isSafeInteger(v.eventAck)&&v.eventAck>=0?{eventAck:v.eventAck}:{}),...(Number.isSafeInteger(v.eventMarksCleared)&&v.eventMarksCleared>=0?{eventMarksCleared:v.eventMarksCleared}:{})}:null;}catch{return null;}};
/** T180: the presentation label of a generated map type. */
const MAP_LABELS:Readonly<Record<MapType,string>>={archipelago:'Generated islands',continents:'Continents',pangea:'Pangea (Atlantis)'};
const randomSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]!;
const newGameId=()=>`${Date.now().toString(36)}-${randomSeed().toString(36)}`;

export function mountGeographicGame(root:HTMLElement,dependencies:{create?:SetupDependencies["create"];mountAccepted?:SetupDependencies["mount"]}={}){
 const params=new URLSearchParams(location.search);
 let seed=params.get('seed')??'1994';
 const manual=params.get('control')==='manual';
 // T116: the player's entry offers Start/Resume. `?setup` and `control=manual` keep
 // the developer setup and its files.
 const instant=!manual&&!params.has('setup');
 const seedParam=params.get('seed');let fixedSeed=seedParam!==null&&/^\d+$/.test(seedParam)?Number(seedParam)>>>0:null;
 const seedSlot=(n:number):Slot=>({game:`malpaco:seed-game:${n}`,meta:`malpaco:seed-game-meta:${n}`});
 let slot:Slot|null=!instant?null:seedParam===null?{game:STORED_GAME,meta:`${STORED_GAME}-meta`}:fixedSeed!==null?seedSlot(fixedSeed):null;
 /** The kept meta of the game being resumed, consumed by the next mount. */
 let resuming:GameMeta|null=null;
 /** T208: the next mount follows a tap on Resume saved game, so it plays without a second Resume. */
 let resumeTapped=false;
 let launcher:GameLauncher|null=null;
 let seats=manual?'2':'4';
 let controllers:('human'|'computer')[]=manual?['human','human','human','human']:['human','computer','computer','computer'];
 let dominationWin=true,roundLimit:20|30|40|null=null,names:NameChoice='seed';
 const preferences:BattlePreferences={threshold:2,speed:'normal'};
 let current:ReferenceBattleGame|null=null,setupFiles:ReferenceMatchFiles|null=null;
 let demoTimer:number|undefined,demoCaption:ResizeObserver|null=null;
 let closed=false,epoch=0,pending:AbortController|null=null;
 let setupStatus:HTMLElement|null=null;
 let service:ReturnType<typeof createPresentationService>|null=null;
 const cancel=()=>{epoch++;pending?.abort();pending=null;if(setupStatus)setupStatus.textContent='';};
 const prepare=async(geography:MatchGeography,context?:MatchLoadContext)=>{
  cancel();
  const own=epoch,request=new AbortController();pending=request;
  const abort=()=>request.abort();context?.signal.addEventListener('abort',abort,{once:true});
  if(context?.signal.aborted)request.abort();
  const active=()=>!closed&&epoch===own&&!request.signal.aborted&&(context?.isCurrent()??true);
  let worker:ReturnType<typeof createPresentationService>|null=null;
  try {
   worker=service??(service=createPresentationService());
   const drawing=await worker.request(geography,request.signal);
   return active()?{drawing,isCurrent:active}:null;
  } catch(error) {
   const aborted=error instanceof Error&&error.name==='AbortError';
   if(!aborted&&epoch===own&&worker&&service===worker){worker.dispose();service=null;}
   if(active()&&!aborted)throw Error('Could not prepare this map. Try again.',{cause:error});
   return null;
  } finally {
   context?.signal.removeEventListener('abort',abort);
   if(epoch===own)pending=null;
  }
 };
 const dispose=()=>{
  if(demoTimer!==undefined){window.clearTimeout(demoTimer);demoTimer=undefined;}
  if(demoCaption){demoCaption.disconnect();demoCaption=null;root.style.removeProperty('--demo-caption-height');}
  launcher?.dispose();launcher=null;setupFiles?.dispose();setupFiles=null;current?.dispose();current=null;
 };
 // T208: New game starts the next game at once, with the kept settings; the launcher is only the page's entry.
 const mount=(options:GameOptions,state:GameState,given:MatchPresentation,loadedMatch=false,onNewGame?:()=>void)=>{
  // A version-1 game has no version-2 record to keep, and a `?seed` page never replaces the
  // player's kept game: it keeps its own game of that seed (T100).
  let presentation:MatchPresentation=given;
  if(instant&&!given.demoAdvance&&given.identity.boardGenerator.id!=='generated'){
   const meta=resuming??{id:newGameId(),paused:false},keep=slot&&(seedParam===null||options.seed===fixedSeed)?slot:null;resuming=null;
   if(keep)local.set(keep.meta,JSON.stringify(meta));
   // The scoreboard counts geographic player games with one human; Nine Isles never.
   const counted=given.identity.boardGenerator.id==='geographic'&&options.seats.filter(s=>s.kind==='human').length===1;
   const startedByPlayer=!loadedMatch||resumeTapped;resumeTapped=false;
   presentation={...given,player:{freshStart:!loadedMatch,startedByPlayer,persist:keep?text=>local.set(keep.game,text):()=>{},paused:meta.paused,eventAck:meta.eventAck??0,eventMarksCleared:meta.eventMarksCleared??0,
    remember:change=>{
     if(keep&&(change.eventAck!==undefined||change.eventMarksCleared!==undefined)){if(change.eventAck!==undefined)meta.eventAck=change.eventAck;if(change.eventMarksCleared!==undefined)meta.eventMarksCleared=change.eventMarksCleared;local.set(keep.meta,JSON.stringify(meta));}
     if(change.paused!==undefined&&keep){meta.paused=change.paused;local.set(keep.meta,JSON.stringify(meta));}
    },
    ...(counted?{record:game=>{addGame(browserScores,{...game,id:meta.id,date:new Date().toISOString()});},totals:()=>totalsLine(parseScoreboard(browserScores.get()).totals)}:{})}};
  }
  const app=new ReferenceBattleGame(state.map,options,onNewGame??(()=>{if(instant)void instantStart(true);else setup();}),state,preferences,onLoad,!manual,presentation);
  dispose();seed=String(options.seed);seats=String(options.seats.length);controllers=Array.from({length:4},(_,i)=>options.seats[i]?.kind??'human');dominationWin=options.dominationWin;roundLimit=options.roundLimit;names=options.names??'seed';
  root.id='geographic-game';root.className='geographic-game-root';root.dataset['seats']=seats;current=app;app.mount(root);
  // A loaded match replaces the card that held the file input: focus returns to the menu icon (#195).
  if(loadedMatch)app.focusMenu();
 };
 const onLoad=async(options:GameOptions,state:GameState,loaded?:LoadedVersionedMatch,context?:MatchLoadContext)=>{
  if(closed||context&&!context.isCurrent())return;
  // A13: a version-1 save (the legacy generated board) continues here; its origin is rebuilt
  // from its options exactly as its replay was, and it saves back as version 1.
  if(loaded?.formatVersion===1){
   const origin=createGame(options);if(!origin.ok)throw Error(`Cannot generate this saved game: ${origin.errors.join('; ')}.`);
   cancel();mount(options,state,{identity:loaded.identity,label:'Generated board (version 1 save)',initialState:origin.state,acceptsVersion1:true,createMap:(map,handlers)=>new GeneratedMapView(map,handlers)},true);return;
  }
  if(!loaded?.initialState)throw Error('Saved match has no supported replay origin.');
  const identity=loaded.identity;
  if(identity.boardGenerator.id==='geographic'){
   const geography=loaded.geography;if(!geography)throw Error('Saved geographic match has no reconstructed geography.');
   const prepared=await prepare(geography,context);if(!prepared?.isCurrent())return;const drawing=prepared.drawing;
   mount(options,state,{identity,label:MAP_LABELS[identityMapType(identity)],initialState:loaded.initialState,acceptsVersion1:true,createMap:(map,handlers)=>new GeographicMapView(map,geography,handlers,drawing)},true);
  }else if(identity.boardGenerator.id==='fixed-reference'){
   cancel();mount(options,state,{identity,label:'Nine Isles',initialState:loaded.initialState,acceptsVersion1:true,createMap:(map,handlers)=>new ReferenceMapView(map,handlers)},true);
  }else throw Error('Unsupported board identity. Use the legacy generated game route for v1 files.');
 };
 const createMatch=(options:GameOptions)=>(dependencies.create??(o=>createGeographicGame(o,geographicSetupIdentity(o,manual).rules.id.startsWith('island')?islandRulesFor(o):geographicSetupIdentity(o,manual).rules.id==='configurable-cards'?configurableRaidCardsRules(o):geographicSetupIdentity(o,manual).rules.id==='cards'?raidCardsRules(o):undefined,{},mapGeneratorFor(resolveMapType(o.mapType,o.seed),o.regionCount===undefined?setupGenerator():3))))(options);
 const startDemo=async(index:number)=>{
  cancel();dispose();root.id='geographic-setup';root.className='reference-setup geographic-setup';
  delete document.body.dataset['ready'];
  const status=h('p',{role:'status'},'Preparing demo…');
  const exit=h('button',{type:'button'},'Exit demo');exit.onclick=()=>{
   if(params.has('demo')){
    params.delete('demo');
    const url=new URL(location.href);url.searchParams.delete('demo');history.replaceState(history.state,'',url);
   }
   showEntry();
  };
  root.replaceChildren(h('div',{class:'card'},status,exit));
  try{
   for(let attempt=0;attempt<5;attempt++){
    const {options,caption}=demoMatch(index,randomSeed());
    const result=createGeographicGame(options,islandRulesFor(options),{},mapGeneratorFor(resolveMapType(options.mapType,options.seed),2));
    if(!result.ok)continue;
    const prepared=await prepare(result.geography);if(!prepared?.isCurrent())return;
    const advance=()=>{void startDemo(index+1);};
    mount(options,result.state,{
     identity:geographicSetupIdentity(options,false,2),label:MAP_LABELS[resolveMapType(options.mapType,options.seed)],initialState:result.state,
     player:{startedByPlayer:true},
     demoAdvance:ready=>{
      if(!ready){window.clearTimeout(demoTimer);demoTimer=undefined;}
      else if(demoTimer===undefined)demoTimer=window.setTimeout(advance,5000);
     },
     createMap:(map,handlers)=>new GeographicMapView(map,result.geography,handlers,prepared.drawing),
    },false,advance);
    const next=h('button',{type:'button'},'Next match');next.onclick=advance;
    const bar=h('footer',{class:'demo-caption'},h('p',{'aria-live':'polite'},caption),h('div',{class:'demo-controls'},next,exit));
    root.append(bar);
    const reserveCaption=()=>root.style.setProperty('--demo-caption-height',`${bar.offsetHeight}px`);
    reserveCaption();demoCaption=new ResizeObserver(reserveCaption);demoCaption.observe(bar);
    return;
   }
   status.textContent='Could not prepare a demo map. Exit and try again.';
  }catch{
   if(status.isConnected)status.textContent='Could not prepare the demo. Exit and try again.';
  }
 };
 /**
  * T96: a refresh resumes the player's game, then a new game starts on a random seed with one
  * human and three Standard computers, Domination on, no round limit, place names by seed.
  * `?seed=N` fixes the seed (a hidden route for tests and bug reports); T100 keeps it per seed.
  */
 const instantStart=async(fresh=false)=>{
  cancel();dispose();root.id='geographic-setup';root.className='reference-setup geographic-setup';
  // T208: the same banner as the countdown, from the moment of the tap, so nobody wonders whether it worked.
  const status=h('p',{role:'status',class:'match-error'},'Preparing game…');setupStatus=status;
  root.replaceChildren(h('div',{class:'instant-start game-starting'},h('strong',{},'New game'),status));
  const own=epoch,nextSettings=readNextGameSettings();
  for(let attempt=0;attempt<5&&!closed&&epoch===own;attempt++){
   let options=nextGameOptions(!fresh&&attempt===0&&/^\d+$/.test(params.get('seed')??'')?Number(params.get('seed'))>>>0:randomSeed(),nextSettings);
   if(setupGenerator()===1){const {reinforcementDivisor:_legacy,islandRules:_island,combatPreset:_combat,failedAttack:_failed,regionCount:_size,mapType:_type,...old}=options;options=old;}
   const result=createMatch(options);if(!result.ok)continue;
   try{
    const prepared=await prepare(result.geography);if(!prepared?.isCurrent())return;const drawing=prepared.drawing;
    // #260: New game on a `?seed` page moves the page to the new seed, so that seed's own record
    // keeps the game and a reload resumes it; the root game's record stays untouched.
    if(fresh&&seedParam!==null){fixedSeed=options.seed;slot=seedSlot(options.seed);params.set('seed',String(options.seed));history.replaceState(history.state,'',`${location.pathname}?${params}${location.hash}`);}
    mount(options,result.state,{identity:geographicSetupIdentity(options,manual),label:MAP_LABELS[resolveMapType(options.mapType,options.seed)],initialState:result.state,createMap:(map,handlers)=>new GeographicMapView(map,result.geography,handlers,drawing)});
   }catch(error){if(!closed)status.textContent=error instanceof Error?error.message:String(error);}
   return;
  }
  if(!closed&&epoch===own)status.textContent='Could not prepare a game. Reload the page to try again.';
 };
 const downloadRecovery=()=>{
  if(!slot)return;const raw=local.get(slot.game);if(raw===null)return;
  const blob=new Blob([JSON.stringify({format:'malpaco-recovery',version:1,game:raw,meta:local.get(slot.meta)},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='malpaco-saved-data.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),0);
 };
 const decodeSaved=(raw:string)=>{const loaded=deserializeVersionedMatch(raw);if(loaded.state.cards&&loaded.options.seats.filter(s=>s.kind==='human').length>1)throw Error('Private handover is not available.');return loaded;};
 const loadSaved=async(loaded:LoadedVersionedMatch)=>{
  const meta=slot?readMeta(slot):null;resuming=meta??{id:newGameId(),paused:false};if(resumeTapped)resuming={...resuming,paused:false};
  await onLoad(loaded.options,loaded.state,loaded);return current;
 };
 const showEntry=(fresh=false,message='')=>{
  cancel();dispose();resuming=null;resumeTapped=false;delete document.body.dataset['ready'];root.id='geographic-setup';root.className='reference-setup geographic-setup game-entry';
  const saved=slot?local.get(slot.game):null;
  const resume=async()=>{
   const raw=slot?local.get(slot.game):null;if(raw===null){showEntry(true);return;}
   const display=launcher;display?.busy(true);
   try{const loaded=decodeSaved(raw);resumeTapped=true;await loadSaved(loaded);}
   catch{resuming=null;resumeTapped=false;if(!launcher)showEntry(false,'This saved game cannot be opened by this version.');else launcher.error('This saved game cannot be opened by this version.');}
  };
  const start=async()=>{
   const display=launcher;display?.busy(true);const previousSlot=slot,raw=previousSlot?local.get(previousSlot.game):null,metaRaw=previousSlot?local.get(previousSlot.meta):null;
   if(raw!==null&&previousSlot){
    let loaded:LoadedVersionedMatch;
    try{loaded=decodeSaved(raw);}catch{
     try{storage.setItem(previousSlot.game+'-recovery:'+newGameId(),JSON.stringify({format:'malpaco-recovery',version:1,game:raw,meta:metaRaw}));}
     catch{display?.error('The saved data could not be preserved. Download it before replacing this game, or free storage and try again.');return;}
     resuming=null;await instantStart(fresh);return;
    }
    // T210: New game never asks. The unfinished saved game counts once as given up (its id keeps it single), without opening it.
    const human=loaded.state.players.filter(p=>p.kind!=='computer');
    if(!loaded.state.result&&human.length===1&&loaded.identity.boardGenerator.id==='geographic')addGame(browserScores,{id:(readMeta(previousSlot)??{id:newGameId()}).id,date:new Date().toISOString(),result:'gave-up',rounds:loaded.state.turnNumber,
     countries:loaded.state.map.provinces.filter(p=>loaded.state.ownerOf[p.id]===human[0]!.id).length,seed:loaded.options.seed,rules:{...loaded.identity.rules}});
    local.set(previousSlot.game,null);resuming=null;await instantStart(true);
   }else{resuming=null;await instantStart(fresh);}
  };
  launcher=new GameLauncher(!fresh&&saved!==null,{start,resume,recovery:downloadRecovery,demo:()=>{void startDemo(0);}});root.replaceChildren(launcher.el);if(message)launcher.error(message);
 };
 const setup=()=>{
  cancel();dispose();root.id='geographic-setup';root.className='reference-setup geographic-setup';
  const input=h('input',{id:'geographic-seed',type:'number',min:'0',max:'4294967295',required:'',value:seed});
  const count=h('select',{id:'geographic-seats'},...[2,3,4].map(n=>h('option',{value:String(n)},String(n))));count.value=seats;
  const fields=h('div',{class:'reference-controller-fields'});
  const draw=()=>fields.replaceChildren(...Array.from({length:Number(count.value)},(_,i)=>{
   const id=`geographic-control-${i+1}`,select=h('select',{id},h('option',{value:'human'},'Human'),h('option',{value:'computer'},'Computer'));
   select.value=controllers[i]!;select.onchange=()=>{controllers[i]=select.value as 'human'|'computer';};
   return h('div',{},h('label',{for:id},`Seat ${i+1} control`),select);
  }));count.onchange=draw;draw();
  const domination=h('input',{id:'geographic-domination',type:'checkbox'});domination.checked=dominationWin;
  const limit=h('select',{id:'geographic-round-limit'},h('option',{value:'off'},'Off'),...[20,30,40].map(n=>h('option',{value:String(n)},`${n} rounds`)));limit.value=String(roundLimit??'off');
  const victory=h('div',{class:'reference-victory-options'},h('div',{class:'reference-domination'},domination,h('label',{for:domination.id},'Domination win')),h('div',{},h('label',{for:limit.id},'Round limit'),limit));
  // T94: a regional theme names the islands and countries; By seed lets the seed choose one.
  const theme=h('select',{id:'geographic-names'},h('option',{value:'seed'},'By seed'),...NAME_THEMES.map(t=>h('option',{value:t},THEME_LABELS[t])));theme.value=names==='numbered'?'seed':names;
  const alert=h('p',{role:'alert'});
  const status=h('p',{role:'status',class:'match-error'});setupStatus=status;
  const mountAccepted=async(options:GameOptions,result:Accepted)=>{
   const own=epoch;alert.textContent='';
   try {
    const work=prepare(result.geography);status.textContent='Preparing game…';
    const prepared=await work;if(!prepared?.isCurrent())return;const drawing=prepared.drawing;
    mount(options,result.state,{identity:geographicSetupIdentity(options,manual),label:MAP_LABELS[resolveMapType(options.mapType,options.seed)],initialState:result.state,acceptsVersion1:true,createMap:(map,handlers)=>new GeographicMapView(map,result.geography,handlers,drawing)});
   }catch(error){if(!closed&&epoch===own+1)alert.textContent=error instanceof Error?error.message:String(error);}
   finally{if(epoch===own+1)status.textContent='';}
  };
  const controller=createGeographicSetupController({create:createMatch,report:result=>{alert.textContent=`This seed could not produce a valid board after ${result.attempts} attempts. Choose another seed and start again.`;},mount:dependencies.mountAccepted??((options,result)=>{void mountAccepted(options,result);})});
  const form=h('form',{class:'card setup-card victory-setup'},h('h1',{},'New geographic game'),h('p',{},manual?'Manual play on generated islands. Computer seats are driven manually.':'Play on generated islands against three Standard computers, or choose each seat’s controller. The seed fixes geography, deal and dice. Cards are enabled with zero or one human seat. Games with two or more human seats play without cards.'),h('label',{for:input.id},'Seed'),input,h('label',{for:count.id},'Seats'),count,fields,victory,h('label',{for:theme.id},'Place names'),theme,h('button',{type:'submit',class:'primary'},'Start game'),status,alert);
  form.onsubmit=e=>{e.preventDefault();cancel();setupFiles?.cancelPending();if(closed||!form.reportValidity())return;
   try{seed=input.value;seats=count.value;dominationWin=domination.checked;roundLimit=limit.value==='off'?null:Number(limit.value) as 20|30|40;names=theme.value as NameChoice;
    const kinds=Array.from({length:Number(seats)},(_,i)=>controllers[i]!);
    controller.start({...defaultOptions(),seed:Number(seed),seats:kinds.map(kind=>({kind})),computerStrengths:kinds.filter(kind=>kind==='computer').map(()=>'Standard' as const),dominationWin,roundLimit,names});
   }catch(error){alert.textContent=error instanceof Error?error.message:String(error);}
  };
  setupFiles=new ReferenceMatchFiles(onLoad,undefined,undefined,REFERENCE_MATCH_IDENTITY,true,cancel,true);form.append(setupFiles.el);root.replaceChildren(form);
 };
 if(instant&&params.has('demo'))void startDemo(0);
 else if(instant)showEntry();
 else setup();
 return ()=>{if(closed)return;closed=true;cancel();dispose();service?.dispose();service=null;};
}
