import {expect} from '@playwright/test';
import {_android as android} from 'playwright';
import type {Page} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {deserializeVersionedMatch} from '../../src/core/match-save';
import {activePlayer} from '../../src/core';
import {parseScoreboard} from '../../src/ui/scoreboard';

const config=JSON.parse(process.argv[2]!) as {oldApk:string;newApk:string;serial:string;out:string;adb:string};
const app='io.github.diegoami.malpaco.debug';
const slot='malpaco:current-game';
const adb=(args:string[])=>execFileSync(config.adb,['-s',config.serial,...args],{encoding:'utf8',timeout:120000}).trim();
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
const sha=(path:string)=>createHash('sha256').update(readFileSync(path)).digest('hex');
let device: Awaited<ReturnType<typeof android.devices>>[number]|undefined;
const errors:string[]=[];
const checks:string[]=[];

function check(name:string){checks.push(name);console.log('PASS',name);}
function start(){adb(['shell','am','start','-n',`${app}/io.github.diegoami.malpaco.MainActivity`]);}
async function attach(){
 if(!device){const devices=await android.devices({omitDriverInstall:true});device=devices.find(d=>d.serial()===config.serial);if(!device)throw Error('Requested emulator is not available: '+config.serial);}
 let pid='';
 await expect.poll(()=>{try{pid=adb(['shell','pidof',app]);return pid;}catch{return '';}},{timeout:30000}).not.toBe('');
 const webview=await device.webView({pkg:app,socketName:'webview_devtools_remote_'+pid},{timeout:30000});
 const page=await webview.page();
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 return page;
}
async function launch(){
 start();
 const page=await attach();
 await expect(page.locator('#game-launcher')).toBeVisible({timeout:60000});
 return page;
}
async function restartClean(){
 adb(['shell','am','force-stop',app]);
 await device?.close();device=undefined;
}
const entries=(page:Page)=>page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('malpaco:')).sort().map(k=>[k,localStorage.getItem(k)!])));
const stateOf=async(page:Page)=>{const raw=await page.evaluate(k=>localStorage.getItem(k),slot);if(!raw)throw Error('No current game stored');return deserializeVersionedMatch(raw).state;};
async function waitHumanPlacement(page:Page){
 const countdown=page.locator('#phase-announcement[data-kind="countdown"]');
 if(await countdown.isVisible().catch(()=>false))await expect(countdown).toBeHidden({timeout:15000});
 for(let n=0;n<240;n++){
  const resume=page.locator('#resume-turn-button');
  if(await resume.isVisible().catch(()=>false))await resume.click().catch(()=>{});
  const raw=await page.evaluate(k=>localStorage.getItem(k),slot).catch(()=>null);
  if(raw){
   const state=deserializeVersionedMatch(raw).state;
   if(activePlayer(state)?.kind==='human'&&state.phase==='reinforce'&&state.reinforcementPool>0&&await page.locator('#placement-pool').isVisible().catch(()=>false))return state;
   if(activePlayer(state)?.kind==='computer'){
    const forward=page.locator('#fast-forward-button');
    if(await forward.isVisible().catch(()=>false))await forward.click().catch(()=>{});
   }
  }
  await wait(500);
 }
 throw Error('No human placement turn reached');
}
async function placeOne(page:Page){
 const before=await waitHumanPlacement(page),action=before;
 const own=action.map.provinces.find(p=>action.ownerOf[p.id]===activePlayer(action)!.id)!.id;
 const rawBefore=await page.evaluate(k=>localStorage.getItem(k),slot);
 await page.locator(`[data-country="${own}"]`).click();
 await expect.poll(async()=>await page.evaluate(k=>localStorage.getItem(k),slot),{timeout:30000}).not.toBe(rawBefore);
 const kept=deserializeVersionedMatch((await page.evaluate(k=>localStorage.getItem(k),slot))!);
 return {seed:kept.options.seed,history:kept.state.history};
}
async function giveUpToNewGame(page:Page){
 await page.locator('#open-game-menu').click();
 await page.locator('#new-game-button').click();
 // Builds before T210 ask once; later ones start at once.
 const confirm=page.locator('#give-up-confirm');
 await expect(confirm.or(page.locator('#game-launcher, .instant-start, #phase-announcement[data-kind="countdown"]').filter({visible:true})).first()).toBeVisible({timeout:30000});
 if(await confirm.isVisible())await confirm.click();
 // Builds before T208 return to the launcher here; later ones start the next game at once.
 await expect(page.locator('#game-launcher, .instant-start, #phase-announcement[data-kind="countdown"]').filter({visible:true}).first()).toBeVisible({timeout:30000});
 if(await page.locator('#game-launcher').isVisible())await page.locator('#start-game').click();
 await expect(page.locator('#geographic-map [data-country]')).toHaveCount(46,{timeout:60000});
}

const report:Record<string,unknown>={};
try{
 // A fresh install must start empty; then establish settings, a scoreboard row and a current match.
 try{adb(['uninstall',app]);}catch{/* not installed */}
 adb(['install','-r',config.oldApk]);
 let page=await launch();
 check('older signed debug build launches offline');
 if(await page.locator('#launcher-settings').isVisible())await page.locator('#launcher-settings').click();
 await page.locator('#next-game-opponents').selectOption('2');
 await page.locator('#next-game-computer-strength').selectOption('Hard');
 await page.locator('#next-game-failed-attack').selectOption('forfeit');
 await page.locator('#button-labels').selectOption('icons');
 await page.locator('#computer-turn-speed').selectOption('fast');
 await expect.poll(async()=>JSON.parse((await page.evaluate(()=>localStorage.getItem('malpaco:next-game-settings'))!)??'{}').computerStrength).toBe('Hard');
 await page.locator('#start-game').click();
 await expect(page.locator('#geographic-map [data-country]')).toHaveCount(46,{timeout:60000});
 const first=await placeOne(page);
 check('settings and a played placement are written');
 await giveUpToNewGame(page);
 const second=await placeOne(page);
 const expected=await entries(page);
 const score=parseScoreboard(expected['malpaco:scoreboard']??null);
 if(score.totals.gaveUp<1)throw Error('Expected a scoreboard entry after giving up the first game');
 if(!expected['malpaco:current-game']||!expected['malpaco:current-game-meta']||!expected['malpaco:next-game-settings'])throw Error('Missing expected records');
 if(JSON.parse(expected['malpaco:next-game-settings']!).computerStrength!=='Hard'||JSON.parse(expected['malpaco:next-game-settings']!).computerOpponents!==2)throw Error('Settings were not kept');
 // By seed: two different games whose first placement is on the same region number have equal histories.
 report.seeds=[first.seed,second.seed];
 if(second.seed===first.seed)throw Error(`Second game was not a fresh match (seed ${second.seed})`);
 report.expected={keys:Object.keys(expected),sha256:createHash('sha256').update(JSON.stringify(expected)).digest('hex'),scoreboard:score.totals,settings:JSON.parse(expected['malpaco:next-game-settings']!)};
 check('match, scoreboard and next-game/presentation settings are committed');

 await restartClean();
 const beforeClear=adb(['shell','run-as',app,'ls','files/malpaco-snapshots']);
 adb(['shell','run-as',app,'rm','-rf','app_webview']);
 let afterClear='(absent)';try{afterClear=adb(['shell','run-as',app,'ls','app_webview']);}catch{}
 report.snapshotFiles=beforeClear;
 report.webViewAfterClear=afterClear;
 page=await launch();
 expect(await entries(page)).toEqual(expected);
 await expect(page.locator('#resume-game')).toBeVisible({timeout:15000});
 check('cleared WebView storage is restored from the native snapshot before start');
 await page.locator('#resume-game').click();
 await expect(page.locator('#geographic-map [data-country]')).toHaveCount(46,{timeout:60000});
 expect(await page.evaluate(k=>localStorage.getItem(k),slot)).toBe(expected['malpaco:current-game']);
 expect((await stateOf(page)).history).toEqual(second.history);
 check('the restored match continues with the exact replay bytes');
 await restartClean();

 adb(['install','-r',config.newApk]);
 page=await launch();
 expect(await entries(page)).toEqual(expected);
 await expect(page.locator('#resume-game')).toBeVisible({timeout:15000});
 await expect(page.locator('#next-game-opponents')).toHaveValue('2');
 await expect(page.locator('#next-game-computer-strength')).toHaveValue('Hard');
 await expect(page.locator('#next-game-failed-attack')).toHaveValue('forfeit');
 await expect(page.locator('#button-labels')).toHaveValue('icons');
 await expect(page.locator('#computer-turn-speed')).toHaveValue('fast');
 check('a newer same-signed APK installed over it keeps all settings and the match');
 await page.locator('#resume-game').click();
 await expect(page.locator('#geographic-map [data-country]')).toHaveCount(46,{timeout:60000});
 expect(await page.evaluate(k=>localStorage.getItem(k),slot)).toBe(expected['malpaco:current-game']);
 expect((await stateOf(page)).history).toEqual(second.history);
 expect(errors).toEqual([]);
 check('no JavaScript or console errors; exact continuation after update');
 report.passed=true;
}catch(error){
 report.passed=false;report.error=String(error);
}finally{
 try{if(device){await device.close();}}catch{}
 try{adb(['shell','am','force-stop',app]);}catch{}
 report.oldApk={path:config.oldApk,sha256:sha(config.oldApk)};
 report.newApk={path:config.newApk,sha256:sha(config.newApk)};
 report.device={api:adb(['shell','getprop','ro.build.version.sdk']),model:adb(['shell','getprop','ro.product.model']),webview:adb(['shell','dumpsys','webviewupdate'])};
 report.checks=checks;report.errors=errors;
 writeFileSync(join(config.out,'REPORT.json'),JSON.stringify(report,null,2)+'\n');
 console.log('Storage upgrade report:',join(config.out,'REPORT.json'));
}
if(report.passed!==true)process.exitCode=1;
