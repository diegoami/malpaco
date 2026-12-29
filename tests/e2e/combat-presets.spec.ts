import {expectClearOf,hudControls} from './helpers/review-layout';
import {mkdirSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {apply,legalAttacks,neighbours,whyNot} from '../../src/core';
import type {GameState} from '../../src/core';
import {oddsLine} from '../../src/ui/captureOdds';
import {deserializeVersionedMatch} from '../../src/core/match-save';
import {reserveFixture} from '../helpers/reserve-fixtures';
import {defaultOptions} from '../../src/core/options';
import {createGeographicGame} from '../../src/core/geographic-game';
import {defenderIslandRules,defenderMatchIdentity} from '../../src/core/combat-presets';
import {serializeVersionedMatch} from '../../src/core/match-save';
import {activate,visitGame,reloadGame,openSurface,startFromResult,startGameIfNeeded,openLauncherSettings} from './shell';
const ROOT='malpaco:current-game',PREF='malpaco:next-game-settings',SCORES='malpaco:scoreboard';
const read=(p:import('@playwright/test').Page,k=ROOT)=>p.evaluate(k=>localStorage.getItem(k),k);
test.beforeEach(({},info)=>test.skip(info.project.name!=='1280x800','viewports per case'));
for(const width of [320,390,1280])test(`${width}: combat-only setting preserves old games,starts both presets and groups scores`,async({page},info)=>{
 test.setTimeout(150000);await page.setViewportSize({width,height:width===390?844:800});await page.clock.install();await page.clock.pauseAt(new Date());const f=reserveFixture(46);
 await page.addInitScript(({wire,root,pref,scores})=>{if(sessionStorage.getItem('combat-once'))return;sessionStorage.setItem('combat-once','1');localStorage.setItem(root,wire);localStorage.setItem(root+'-meta',JSON.stringify({id:'T143-old',paused:true}));localStorage.setItem(pref,JSON.stringify({version:4,mapSize:46,computerOpponents:3,startingArmiesRange:'1-3',eventFrequency:'Normal'}));localStorage.setItem(scores,JSON.stringify({version:1,totals:{won:1,lost:0,gaveUp:0},recent:[],ids:['earlier']}));},{wire:f.text,root:ROOT,pref:PREF,scores:SCORES});
 await visitGame(page,'/');await page.evaluate(()=>document.fonts.ready);const before=(await read(page))!;await openSurface(page,'menu');const settings=page.getByRole('dialog',{name:'Settings',exact:true}),combat=settings.getByLabel('Combat rules',{exact:true});
 // T180 adds Map type: the dialog's choices are the two display ones and the next-game settings (T188 adds Computer strength, T190 Failed attack: ten).
 await expect(combat).toHaveValue('defender');await expect(settings.getByRole('combobox')).toHaveCount(10);await expect(settings.getByLabel('Button labels',{exact:true})).toHaveValue('auto');await expect(settings.getByLabel(/Computer AI/)).toHaveCount(0);
 expect(await combat.evaluate(n=>n.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);expect(await combat.evaluate(n=>parseFloat(getComputedStyle(n).fontSize))).toBeGreaterThanOrEqual(22);
 expect(await combat.evaluate(node=>{const n=node as HTMLSelectElement,s=getComputedStyle(n),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')!;ctx.font=`${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;return [...n.options].every(o=>{const text=s.textTransform==='uppercase'?o.text.toUpperCase():o.text,spacing=parseFloat(s.letterSpacing)||0;return ctx.measureText(text).width+spacing*text.length+parseFloat(s.paddingLeft)+parseFloat(s.paddingRight)+24<=n.clientWidth;});})).toBe(true);await combat.selectOption('legacy');await settings.getByLabel('Starting armies',{exact:true}).selectOption('1-4');await settings.getByLabel('Disasters and production',{exact:true}).selectOption('Off');expect(await read(page)).toBe(before);
 await settings.getByRole('button',{name:'Return to map',exact:true}).click();await reloadGame(page);expect(await read(page)).toBe(before);await openSurface(page,'menu');await expect(combat).toHaveValue('legacy');await settings.getByRole('button',{name:'Return to map',exact:true}).click();
 await page.getByRole('button',{name:'Help',exact:true}).click();await expect(page.locator('#game-help-combat-rules')).toHaveText('Legacy: tied rolls reroll.');await page.locator('#close-game-help').click();
 const fresh=async()=>{await page.locator('#new-game-button').click();await startFromResult(page);return deserializeVersionedMatch((await read(page))!);};
 let loaded=await fresh();expect(loaded.identity.rules.id).toBe('island');expect(loaded.state.rules.combat.ties).toBe('reroll');expect(loaded.options.combatPreset).toBeUndefined();
 await openSurface(page,'menu');await combat.selectOption('defender');const kept=(await read(page))!;await settings.getByRole('button',{name:'Return to map',exact:true}).click();expect((deserializeVersionedMatch(kept)).state.rules.combat.ties).toBe('reroll');
 loaded=await fresh();expect(loaded.identity.rules.id).toBe('island-defender');expect(loaded.options.combatPreset).toBe('defender-v1');expect(loaded.state.rules.combat.ties).toBe('defender');expect(loaded.options.startingArmiesRange).toBe('1-4');expect(loaded.options.eventFrequency).toBe('Off');
 await openSurface(page,'menu');await page.clock.runFor(500);await page.screenshot({path:info.outputPath(`combat-settings-${width}.png`),animations:'disabled'});await settings.getByRole('button',{name:'Return to map',exact:true}).click();await page.getByRole('button',{name:'Help',exact:true}).click();await expect(page.locator('#game-help-combat-rules')).toHaveText('Defender wins tied rolls.');await page.locator('#close-game-help').click();
 await fresh();await openSurface(page,'menu');await page.getByRole('button',{name:'Scoreboard',exact:true}).click();const board=page.getByRole('dialog',{name:'Scoreboard',exact:true});await expect(board.locator('#scoreboard-played')).toHaveText('4');await board.getByLabel('Combat rules for scores').selectOption('defender');await expect(board.locator('#scoreboard-played')).toHaveText('1');await expect(board.locator('#scoreboard-gave-up')).toHaveText('1');await expect(board.locator('#scoreboard-rules')).toBeFocused();await page.clock.runFor(500);await page.screenshot({path:info.outputPath(`defender-scores-${width}.png`),animations:'disabled'});
 const scores=JSON.parse((await read(page,SCORES))!);expect(scores.totals).toEqual({won:1,lost:0,gaveUp:3});expect(scores.byRules.earlier.won).toBe(1);expect(scores.byRules.legacy.gaveUp).toBe(2);expect(scores.byRules.defender.gaveUp).toBe(1);await board.getByLabel('Combat rules for scores').selectOption('earlier');await expect(board.locator('#scoreboard-played')).toHaveText('1');await expect(board.locator('#scoreboard-empty')).toHaveText('No matching games in the last 20.');
});
test('failed combat preference write restores its stored choice without changing the active rule',async({page})=>{
 await page.clock.install();await page.clock.pauseAt(new Date());await visitGame(page,'/?seed=11');await openSurface(page,'menu');const key='malpaco:seed-game:11',before=(await read(page,key))!;
 await page.evaluate(pref=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===pref)throw new DOMException('Full','QuotaExceededError');return original.call(this,k,v);};},PREF);
 const settings=page.getByRole('dialog',{name:'Settings',exact:true}),combat=settings.getByLabel('Combat rules',{exact:true});await combat.selectOption('legacy');await expect(settings.getByRole('alert')).toContainText('Could not keep these settings');await expect(combat).toHaveValue('defender');expect(await read(page,key)).toBe(before);expect(deserializeVersionedMatch(before).state.rules.combat.ties).toBe('defender');
});

for(const width of [320,390,1280])for(const running of ['legacy','defender'] as const)test(`${width}: actual ${running} Help ignores opposite next-game setting`,async({page})=>{
 await page.setViewportSize({width,height:width===390?844:800});await page.clock.install();await page.clock.pauseAt(new Date());
 let wire=reserveFixture(46).text;
 if(running==='defender'){
  const options={...defaultOptions(),seed:11,islandRules:1 as const,combatPreset:'defender-v1' as const};
  const made=createGeographicGame(options,defenderIslandRules(options),{},2);if(!made.ok)throw Error(made.errors.join('; '));wire=serializeVersionedMatch(options,made.state.history,defenderMatchIdentity(2));
 }
 await page.addInitScript(text=>{if(sessionStorage.getItem('opposite-help'))return;sessionStorage.setItem('opposite-help','1');localStorage.setItem('malpaco:current-game',text);localStorage.setItem('malpaco:current-game-meta',JSON.stringify({id:'opposite-help',paused:true}));},wire);
 await visitGame(page,'/');const before=(await read(page))!;expect(deserializeVersionedMatch(before).state.rules.combat.ties).toBe(running==='legacy'?'reroll':'defender');
 await openSurface(page,'menu');const settings=page.getByRole('dialog',{name:'Settings',exact:true}),select=settings.getByLabel('Combat rules',{exact:true}),opposite=running==='legacy'?'defender':'legacy';
 await select.selectOption(running);await select.selectOption(opposite);await expect(select).toHaveValue(opposite);const nextPreference=await read(page,PREF);
 await settings.getByRole('button',{name:'Return to map',exact:true}).click();expect(await read(page)).toBe(before);
 await page.getByRole('button',{name:'Help',exact:true}).click();await expect(page.locator('#game-help-combat-rules')).toHaveText(running==='legacy'?'Legacy: tied rolls reroll.':'Defender wins tied rolls.');
 await page.locator('#close-game-help').click();expect(await read(page)).toBe(before);expect(await read(page,PREF)).toBe(nextPreference);
 await openSurface(page,'menu');await expect(select).toHaveValue(opposite);expect(await read(page)).toBe(before);
});

// T190: the original failed attack, from the launcher's choice to the forfeit. Seed 23's Archipelago
// gives the human the first turn; the engine names an attack from two armies that its next dice lose.
const FORFEIT_KEY='malpaco:seed-game:23';
async function firstAttack(page:import('@playwright/test').Page,forfeit:boolean){
 await page.clock.install();await page.clock.pauseAt(new Date());await page.goto('/?seed=23');await openLauncherSettings(page);
 const failed=page.getByLabel('Failed attack',{exact:true});
 await expect(failed).toHaveValue('keep');await expect(failed.locator('option')).toHaveText(['Attacker keeps its country','Attacker loses it (original)']);
 expect(await failed.evaluate(n=>n.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
 // The longer label is not cut off by its box.
 expect(await failed.evaluate(node=>{const n=node as HTMLSelectElement,s=getComputedStyle(n),ctx=document.createElement('canvas').getContext('2d')!;ctx.font=`${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;return [...n.options].every(o=>ctx.measureText(o.text).width+(parseFloat(s.letterSpacing)||0)*o.text.length+parseFloat(s.paddingLeft)+parseFloat(s.paddingRight)+20<=n.clientWidth);})).toBe(true);
 await page.getByLabel('Map type',{exact:true}).selectOption('archipelago');if(forfeit)await failed.selectOption('forfeit');
 return failed;
}
/** Places the opening pool away from the chosen pair, then returns the state in the attack phase and the pair. */
async function reachAttack(page:import('@playwright/test').Page){
 await startGameIfNeeded(page);let state=deserializeVersionedMatch((await read(page,FORFEIT_KEY))!).state;
 expect(state.currentPlayer).toBe(0);const pool=state.reinforcementPool,interior=state.map.provinces.find(p=>state.ownerOf[p.id]===state.players[0]!.id)!.id;
 for(let n=0;n<pool;n++)await activate(page.locator(`[data-country="${interior}"]`));
 await expect.poll(async()=>(state=deserializeVersionedMatch((await read(page,FORFEIT_KEY))!).state).phase).toBe('attack');
 const lost=(s:GameState,a:{from:string;to:string})=>{const r=apply(s,{kind:'attack',...a});return r.ok&&r.outcome!.attackerLosses===1&&r.state.armies[a.from]===1;};
 const pair=legalAttacks(state).flatMap(a=>a.kind==='attack'&&state.armies[a.from]===2&&lost(state,a)?[a]:[])[0]!;
 await page.locator(`[data-country="${pair.from}"]`).press('Shift+Enter');await page.locator(`[data-country="${pair.to}"]`).press('Shift+Enter');
 return {state,pair,from:state.map.provinces.find(p=>p.id===pair.from)!.name};
}
const stored=async(page:import('@playwright/test').Page)=>deserializeVersionedMatch((await read(page,FORFEIT_KEY))!);
for(const [width,height] of [[390,844],[1280,800]] as const)test(`${width}x${height}: the original failed attack loses the country and ends the turn, with its odds and result shown`,async({page})=>{
 test.setTimeout(150000);await page.setViewportSize({width,height});mkdirSync('artifacts/T190',{recursive:true});const shot=(name:string)=>page.screenshot({path:`artifacts/T190/${name}-${width}x${height}.png`,animations:'disabled'});
 await firstAttack(page,true);await shot('launcher');
 const {state,pair,from}=await reachAttack(page),odds=oddsLine(state,pair.from,pair.to)!,notice=page.locator('#active-seat-notice'),result=page.locator('#phase-announcement');
 expect((await stored(page)).identity.rules).toEqual({id:'island-defender-forfeit',version:1});
 await expect(page.locator('#turn-instruction')).toHaveText(odds);
 // T208: a phone has no turn widget on screen, so the notice shows the odds; elsewhere the widget does.
 const phone=width===390;if(phone){await expect(notice).toBeVisible();await expect(notice).toContainText(odds);}else await expect(notice).toBeHidden();await page.clock.runFor(3500);await shot('odds');
 // With the turn widget hidden the odds move to a notice, and back.
 if(!phone){await page.locator('#hide-turn-widget').click();await expect(notice).toBeVisible();await expect(notice).toContainText(odds);await page.locator('#show-turn-widget').click();await expect(notice).toBeHidden();}
 await page.locator('#province-action-button').click();
 // The result text names the lost country and its taker, and the turn has passed without End turn.
 const after=(await stored(page)).state,taker=['You','Orange','Green','Purple'][state.players.findIndex(p=>p.id===state.ownerOf[pair.to])]!;
 await expect(result).toBeVisible();await expect(result.locator('strong')).toHaveText(`${from} is lost!`);await expect(result.locator('span')).toHaveText(`The attack failed. ${taker} takes ${from}, your turn ends and you earn no card.`);
 expect(after.history.at(-1)).toEqual(pair);expect([after.currentPlayer,after.ownerOf[pair.from],after.armies[pair.from]]).toEqual([1,state.ownerOf[pair.to],1]);
 expect(after.cards!.hands[after.players[0]!.id]).toEqual([]);
 await expect(page.locator(`[data-country="${pair.from}"]`)).toHaveAttribute('data-owner',state.ownerOf[pair.to]!);
 await expect(page.locator('#turn-tracker')).toHaveAttribute('data-active-seat',state.players[1]!.id);await expect(page.locator('#province-action-button')).toBeHidden();await shot('forfeit');
 // It is told once: after its three seconds the banner names whoever is moving.
 await page.clock.runFor(3500);await expect(result).not.toContainText('is lost!');
 await page.getByRole('button',{name:'Help',exact:true}).click();await expect(page.locator('#game-help-attack-rules')).toContainText('is lost: the defender takes it with one army');await expect(page.locator('#game-help-combat-rules')).toHaveText('Defender wins tied rolls. A failed attack loses its country and ends the turn.');
 await page.locator('#game-help-attack-rules').scrollIntoViewIfNeeded();await shot('help');
});
for(const [width,height] of [[390,844],[1280,800]] as const)test(`${width}x${height}: a kept game keeps its country after a failed attack, whatever the next game's rule`,async({page})=>{
 test.setTimeout(150000);await page.setViewportSize({width,height});await firstAttack(page,false);await startGameIfNeeded(page);
 const kept=(await read(page,FORFEIT_KEY))!;await openSurface(page,'menu');const settings=page.getByRole('dialog',{name:'Settings',exact:true});
 await settings.getByLabel('Failed attack',{exact:true}).selectOption('forfeit');expect(await read(page,FORFEIT_KEY)).toBe(kept);await settings.getByRole('button',{name:'Return to map',exact:true}).click();
 // Settings pauses a player's game; reload and resume it with the other rule chosen for the next one.
 await reloadGame(page);expect(await read(page,FORFEIT_KEY)).toBe(kept);if(await page.locator('#resume-turn-button').isVisible())await page.locator('#resume-turn-button').click();
 const {pair}=await reachAttack(page);await expect(page.locator('#turn-instruction')).not.toContainText('Fought to the end');
 await page.locator('#province-action-button').click();
 const after=await stored(page);expect(after.identity.rules.id).toBe('island-defender');expect(after.state.history.at(-1)).toEqual(pair);
 expect([after.state.currentPlayer,after.state.phase,after.state.ownerOf[pair.from],after.state.armies[pair.from]]).toEqual([0,'attack',after.state.players[0]!.id,1]);
 await page.getByRole('button',{name:'Help',exact:true}).click();await expect(page.locator('#game-help-attack-rules')).toContainText('A source reduced to one army stays yours.');await page.locator('#close-game-help').click();
 await openSurface(page,'menu');await expect(settings.getByLabel('Failed attack',{exact:true})).toHaveValue('forfeit');
});

test.describe('T212 mobile notices', () => {
 test.use({hasTouch:true});
 for(const [width,height] of [[390,844],[844,390],[800,1280]] as const) test(`T212 #571 ${width}x${height}: odds and refusals leave the HUD clear`,async({page})=>{
  await page.setViewportSize({width,height});
  await firstAttack(page,true);
  const {state,pair}=await reachAttack(page);
  const notice=page.locator('#active-seat-notice');
  await expect(notice).toContainText(oddsLine(state,pair.from,pair.to)!);
  await expect.soft(notice).toBeInViewport({ratio:1});
  await expectClearOf(notice,hudControls(page),true);
  await page.screenshot({path:test.info().outputPath(`odds-${width}.png`)});

  const distant=state.map.provinces.find(p=>state.ownerOf[p.id]!==state.ownerOf[pair.from] && !neighbours(state.map.provinces.find(p=>p.id===pair.from)!).includes(p.id))!;
  await page.locator(`[data-country="${distant.id}"]`).press('Enter');
  await expect(notice).toContainText(whyNot(state,pair.from,distant.id));
  await expect(notice).toBeInViewport({ratio:1});
  await expectClearOf(notice,hudControls(page),true);
  await page.screenshot({path:test.info().outputPath(`refusal-${width}.png`)});
 });
});
