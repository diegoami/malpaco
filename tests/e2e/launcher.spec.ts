import {openLauncherSettings} from './shell';
import {expect,test} from '@playwright/test';
import {defaultOptions} from '../../src/core/options';
import {serializeVersionedMatch,deserializeVersionedMatch,GEOGRAPHIC_V2_RAID_CARD_MATCH_IDENTITY} from '../../src/core/match-save';
test.beforeEach(({},info)=>test.skip(info.project.name!=='1280x800','one project'));
test('the start screen shows only the way to play; Settings opens on request and makes no game before Start',async({page})=>{
 await page.goto('/?seed=7');await expect(page.locator('#game-launcher')).toBeVisible();await expect(page.getByRole('button',{name:'Start game',exact:true})).toBeVisible();await expect(page.locator('[data-country]')).toHaveCount(0);expect(await page.evaluate(()=>localStorage.getItem('malpaco:seed-game:7'))).toBeNull();await expect(page.locator('#game-launcher .game-settings')).toBeHidden();await expect(page.locator('#launcher-settings')).toHaveAttribute('aria-expanded','false');await openLauncherSettings(page);await expect(page.locator('#launcher-settings')).toHaveAttribute('aria-expanded','true');await page.getByLabel('Starting armies',{exact:true}).selectOption('1-4');await page.getByLabel('Disasters and production',{exact:true}).selectOption('Off');await page.getByLabel('Computer opponents',{exact:true}).selectOption('1');await page.getByRole('button',{name:'Start game',exact:true}).click();await expect(page.locator('[data-country]')).toHaveCount(46,{timeout:60000});const raw=await page.evaluate(()=>localStorage.getItem('malpaco:seed-game:7'));const g=deserializeVersionedMatch(raw!);expect(g.options.seed).toBe(7);expect(g.options.startingArmiesRange).toBe('1-4');expect(g.options.eventFrequency).toBe('Off');expect(g.options.seats).toHaveLength(2);
});

const KEY='malpaco:current-game';
async function keep(page:import('@playwright/test').Page,raw:string){await page.addInitScript(([key,text])=>{if(sessionStorage.getItem('launcher-once'))return;sessionStorage.setItem('launcher-once','1');localStorage.setItem(key!,text!);localStorage.setItem(key+'-meta',JSON.stringify({id:'kept-launcher',paused:true}));},[KEY,raw]);}
test('saved entry offers Resume first, does not run or rewrite it, and one tap plays it with no second Resume',async({page})=>{
 const raw=serializeVersionedMatch({...defaultOptions(),seed:7},[],GEOGRAPHIC_V2_RAID_CARD_MATCH_IDENTITY);await keep(page,raw);await page.goto('/');await expect(page.locator('#resume-game')).toBeVisible();await expect(page.locator('#start-game')).toHaveText(/New game/i);await expect(page.locator('#game-launcher .game-settings')).toBeHidden();await expect(page.locator('[data-country]')).toHaveCount(0);expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(raw);
 await page.locator('#resume-game').click();await expect(page.locator('[data-country]')).toHaveCount(46,{timeout:60000});await expect(page.locator('#resume-turn-button')).toBeHidden();await expect(page.locator('#game-pause-button')).toHaveAttribute('aria-label','Pause game');
 await expect.poll(()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k+'-meta')!),KEY)).toEqual({id:'kept-launcher',paused:false});
});
test('saved New game sits beside its settings; Cancel returns to the saved map with exact bytes',async({page})=>{
 const raw=serializeVersionedMatch({...defaultOptions(),seed:7},[],GEOGRAPHIC_V2_RAID_CARD_MATCH_IDENTITY);await keep(page,raw);await page.goto('/');const meta=await page.evaluate(k=>localStorage.getItem(k+'-meta'),KEY);
 await openLauncherSettings(page);await page.getByLabel('Starting armies',{exact:true}).selectOption('1-2');expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(raw);await page.locator('#start-game').click();await expect(page.locator('#give-up-cancel')).toBeVisible({timeout:60000});await page.locator('#give-up-cancel').click();await expect(page.locator('[data-country]')).toHaveCount(46,{timeout:60000});await expect(page.locator('#game-launcher')).toHaveCount(0);expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(raw);expect(await page.evaluate(k=>localStorage.getItem(k+'-meta'),KEY)).toBe(meta);
 await page.locator('#new-game-button').click();await page.locator('#give-up-confirm').click();await expect.poll(async()=>{const raw=await page.evaluate(k=>localStorage.getItem(k),KEY);return raw===null?7:deserializeVersionedMatch(raw).options.seed;},{timeout:60000}).not.toBe(7);await expect(page.locator('#game-launcher')).toHaveCount(0);await expect(page.locator('[data-country]')).toHaveCount(46);const fresh=deserializeVersionedMatch((await page.evaluate(k=>localStorage.getItem(k),KEY))!);expect(fresh.identity.rules.id).toBe('island-defender');expect(fresh.state.rules.combat.ties).toBe('defender');expect(fresh.options.combatPreset).toBe('defender-v1');expect(fresh.options.startingArmiesRange).toBe('1-2');expect(fresh.options.seed).not.toBe(7);
});
test('saved New game Start asks once; Cancel keeps the match and Confirm replaces it directly',async({page})=>{
 const raw=serializeVersionedMatch({...defaultOptions(),seed:7},[],GEOGRAPHIC_V2_RAID_CARD_MATCH_IDENTITY);await keep(page,raw);await page.goto('/');
 await openLauncherSettings(page);await page.getByLabel('Starting armies',{exact:true}).selectOption('1-2');
 await page.locator('#start-game').click();await expect(page.locator('#give-up-cancel')).toBeVisible({timeout:60000});
 const dialog=page.getByRole('dialog',{name:'Start a new game?'});await expect(dialog).toContainText('Are you sure?');
 await page.locator('#give-up-cancel').click();await expect(page.locator('[data-country]')).toHaveCount(46,{timeout:60000});expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(raw);
 await page.reload();await expect(page.locator('#start-game')).toBeVisible();
 await page.locator('#start-game').click();await expect(page.locator('#give-up-confirm')).toBeVisible({timeout:60000});
 await page.locator('#give-up-confirm').click();
 await expect(page.locator('#game-launcher')).toHaveCount(0);await expect(page.locator('[data-country]')).toHaveCount(46,{timeout:60000});
 const fresh=deserializeVersionedMatch((await page.evaluate(k=>localStorage.getItem(k),KEY))!);expect(fresh.options.seed).not.toBe(7);expect(fresh.options.startingArmiesRange).toBe('1-2');
});

test('unreadable saved bytes survive entry and failed Resume; Start keeps a recovery copy',async({page})=>{
 const raw='{unknown saved game';await keep(page,raw);await page.goto('/');expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(raw);await page.locator('#resume-game').click();await expect(page.getByRole('alert').filter({hasText:'cannot be opened'})).toBeVisible();expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(raw);
 await page.locator('#start-game').click();await expect(page.locator('[data-country]')).toHaveCount(46,{timeout:60000});const backups=await page.evaluate(key=>Object.keys(localStorage).filter(k=>k.startsWith(key+'-recovery:')).map(k=>JSON.parse(localStorage.getItem(k)!)),KEY);expect(backups).toHaveLength(1);expect(backups[0].game).toBe(raw);
});
test('a recovery write failure blocks replacement and keeps unreadable bytes downloadable',async({page})=>{
 const raw='{"future":true}';await keep(page,raw);await page.goto('/');await page.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.includes('-recovery:'))throw Error('quota');return original.call(this,k,v);};});await page.locator('#start-game').click();await expect(page.getByRole('alert').filter({hasText:'could not be preserved'})).toBeVisible();expect(await page.evaluate(k=>localStorage.getItem(k),KEY)).toBe(raw);await expect(page.locator('[data-country]')).toHaveCount(0);const download=page.waitForEvent('download');await page.locator('#download-recovery-game').click();expect((await download).suggestedFilename()).toBe('malpaco-saved-data.json');
});
