import {expect,test} from '@playwright/test';
import {deserializeVersionedMatch} from '../../src/core/match-save';
import {openSurface,openLauncherSettings} from './shell';
const ROOT='malpaco:seed-game:7',PREF='malpaco:next-game-settings';
const read=(p:import('@playwright/test').Page,k=ROOT)=>p.evaluate(k=>localStorage.getItem(k),k);
test.beforeEach(({},info)=>test.skip(info.project.name!=='1280x800','viewports per case'));
// T188: the Computer strength row reads Standard by default; choosing Hard applies to the next game, is
// kept by the saved game across a reload, and Help names the running game's strength.
for(const [width,height] of [[390,844],[1280,800]] as const)test(`${width}x${height}: choose Hard, start, save and reload: the choice persists; the default row reads Standard`,async({page})=>{
 test.setTimeout(150000);await page.setViewportSize({width,height});
 await page.goto('/?seed=7');await expect(page.locator('#game-launcher')).toBeVisible();await openLauncherSettings(page);
 const strength=page.getByLabel('Computer strength',{exact:true});
 await expect(strength).toHaveValue('Standard');await expect(strength.locator('option')).toHaveText(['Standard','Hard (a mixed table)']);
 expect(await strength.evaluate(n=>n.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
 await strength.selectOption('Hard');
 expect(JSON.parse((await read(page,PREF))!)).toMatchObject({version:8,computerStrength:'Hard',failedAttack:'keep'});
 await page.locator('#start-game').click();await expect(page.locator('[data-country]')).toHaveCount(46,{timeout:60000});
 expect(deserializeVersionedMatch((await read(page))!).options.computerStrengths).toEqual(['Hard','Hard','Hard']);
 await page.getByRole('button',{name:'Help',exact:true}).click();
 await expect(page.locator('#game-help-computer-strength')).toContainText('The computers play at Hard strength.');await expect(page.locator('#game-help-computer-strength')).toContainText('different table, not a stronger computer');
 await page.locator('#close-game-help').click();
 // A later choice for the next game does not change the running one: the game stays Hard, and so does Help.
 const running=(await read(page))!;
 await openSurface(page,'menu');const dialog=page.getByRole('dialog',{name:'Settings',exact:true});await dialog.getByLabel('Computer strength',{exact:true}).selectOption('Standard');
 expect(await read(page)).toBe(running);await dialog.getByRole('button',{name:'Return to map',exact:true}).click();
 await page.getByRole('button',{name:'Help',exact:true}).click();await expect(page.locator('#game-help-computer-strength')).toContainText('Hard strength');await page.locator('#close-game-help').click();
 await openSurface(page,'menu');await dialog.getByLabel('Computer strength',{exact:true}).selectOption('Hard');await dialog.getByRole('button',{name:'Return to map',exact:true}).click();
 // The saved game resumes with Hard, and the next-game choice is still Hard.
 await page.reload();await page.locator('#resume-game').click();await expect(page.locator('[data-country]')).toHaveCount(46,{timeout:60000});
 expect(deserializeVersionedMatch((await read(page))!).options.computerStrengths).toEqual(['Hard','Hard','Hard']);
 await page.getByRole('button',{name:'Help',exact:true}).click();await expect(page.locator('#game-help-computer-strength')).toContainText('Hard strength');await page.locator('#close-game-help').click();
 await openSurface(page,'menu');await expect(page.getByRole('dialog',{name:'Settings',exact:true}).getByLabel('Computer strength',{exact:true})).toHaveValue('Hard');
});
