import {expect,test} from '@playwright/test';
import {deserializeVersionedMatch} from '../../src/core/match-save';
import {reserveFixture} from '../helpers/reserve-fixtures';
import {defaultOptions} from '../../src/core/options';
import {createGeographicGame} from '../../src/core/geographic-game';
import {defenderIslandRules,defenderMatchIdentity} from '../../src/core/combat-presets';
import {serializeVersionedMatch} from '../../src/core/match-save';
import {visitGame,reloadGame,openSurface,startFromResult} from './shell';
const ROOT='malpaco:current-game',PREF='malpaco:next-game-settings',SCORES='malpaco:scoreboard';
const read=(p:import('@playwright/test').Page,k=ROOT)=>p.evaluate(k=>localStorage.getItem(k),k);
test.beforeEach(({},info)=>test.skip(info.project.name!=='1280x800','viewports per case'));
for(const width of [320,390,1280])test(`${width}: combat-only setting preserves old games,starts both presets and groups scores`,async({page},info)=>{
 test.setTimeout(150000);await page.setViewportSize({width,height:width===390?844:800});await page.clock.install();await page.clock.pauseAt(new Date());const f=reserveFixture(46);
 await page.addInitScript(({wire,root,pref,scores})=>{if(sessionStorage.getItem('combat-once'))return;sessionStorage.setItem('combat-once','1');localStorage.setItem(root,wire);localStorage.setItem(root+'-meta',JSON.stringify({id:'T143-old',paused:true}));localStorage.setItem(pref,JSON.stringify({version:4,mapSize:46,computerOpponents:3,startingArmiesRange:'1-3',eventFrequency:'Normal'}));localStorage.setItem(scores,JSON.stringify({version:1,totals:{won:1,lost:0,gaveUp:0},recent:[],ids:['earlier']}));},{wire:f.text,root:ROOT,pref:PREF,scores:SCORES});
 await visitGame(page,'/');await page.evaluate(()=>document.fonts.ready);const before=(await read(page))!;await openSurface(page,'menu');const settings=page.getByRole('dialog',{name:'Settings',exact:true}),combat=settings.getByLabel('Combat rules',{exact:true});
 // T180 adds Map type: the dialog's choices are the two display ones and the next-game settings (T188 adds Computer strength: nine).
 await expect(combat).toHaveValue('defender');await expect(settings.getByRole('combobox')).toHaveCount(9);await expect(settings.getByLabel('Button labels',{exact:true})).toHaveValue('auto');await expect(settings.getByLabel(/Computer AI/)).toHaveCount(0);
 expect(await combat.evaluate(n=>n.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);expect(await combat.evaluate(n=>parseFloat(getComputedStyle(n).fontSize))).toBeGreaterThanOrEqual(22);
 expect(await combat.evaluate(node=>{const n=node as HTMLSelectElement,s=getComputedStyle(n),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')!;ctx.font=`${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;return [...n.options].every(o=>{const text=s.textTransform==='uppercase'?o.text.toUpperCase():o.text,spacing=parseFloat(s.letterSpacing)||0;return ctx.measureText(text).width+spacing*text.length+parseFloat(s.paddingLeft)+parseFloat(s.paddingRight)+24<=n.clientWidth;});})).toBe(true);await combat.selectOption('legacy');await settings.getByLabel('Starting armies',{exact:true}).selectOption('1-4');await settings.getByLabel('Disasters and production',{exact:true}).selectOption('Off');expect(await read(page)).toBe(before);
 await settings.getByRole('button',{name:'Return to map',exact:true}).click();await reloadGame(page);expect(await read(page)).toBe(before);await openSurface(page,'menu');await expect(combat).toHaveValue('legacy');await settings.getByRole('button',{name:'Return to map',exact:true}).click();
 await page.getByRole('button',{name:'Help',exact:true}).click();await expect(page.locator('#game-help-combat-rules')).toHaveText('Legacy: tied rolls reroll.');await page.locator('#close-game-help').click();
 const fresh=async()=>{await page.locator('#new-game-button').click();await page.locator('#give-up-confirm').click();await startFromResult(page);return deserializeVersionedMatch((await read(page))!);};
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
