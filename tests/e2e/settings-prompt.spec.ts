import {openLauncherSettings} from './shell';
import {expect,test} from '@playwright/test';
import type {Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';

const SCORES='malpaco:scoreboard',KEY='malpaco:seed-game:7';
test.beforeEach(({},info)=>test.skip(info.project.name!=='1280x800','explicit viewports'));
const board=(games:number)=>({version:2,totals:{won:games,lost:0,gaveUp:0},byRules:{defender:{won:games,lost:0,gaveUp:0}},recent:[],ids:[]});
/** A browser that has finished `games` games, seeded once so later writes are kept. */
async function finished(page:Page,games:number){
 await page.addInitScript(([key,value])=>{if(sessionStorage.getItem('t192'))return;sessionStorage.setItem('t192','1');localStorage.setItem(key!,value!);},[SCORES,JSON.stringify(board(games))]);
}
const line=(page:Page)=>page.locator('#settings-prompt');
async function contained(page:Page,selector:string){
 const r=(await page.locator(selector).boundingBox())!,v=page.viewportSize()!;
 expect(r.x).toBeGreaterThanOrEqual(0);expect(r.y).toBeGreaterThanOrEqual(0);expect(r.x+r.width).toBeLessThanOrEqual(v.width);expect(r.y+r.height).toBeLessThanOrEqual(v.height);
 return r;
}
function shot(page:Page,name:string){mkdirSync('artifacts/T192',{recursive:true});return page.screenshot({path:`artifacts/T192/${name}.png`,animations:'disabled'});}

for(const size of [{width:390,height:844},{width:1280,height:800}]){
 const at=`${size.width}x${size.height}`;
 test(`${at}: after one finished game the line shows and Start game works without touching it`,async({page})=>{
  await page.setViewportSize(size);await finished(page,1);await page.goto('/?seed=7');
  await expect(line(page)).toBeVisible();await expect(line(page)).toContainText('Try changing Computer strength for your next game.');
  const prompt=await contained(page,'#settings-prompt'),start=await contained(page,'#start-game');
  expect(prompt.y,'the line sits under Start game').toBeGreaterThanOrEqual(start.y+start.height);
  expect((await contained(page,'#dismiss-settings-prompt')).height).toBeGreaterThanOrEqual(44);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
  await shot(page,`launcher-due-${at}`);
  await page.locator('#start-game').click();await expect(page.locator('[data-country]')).toHaveCount(46,{timeout:60000});
  await expect(line(page)).toHaveCount(0);
 });
 test(`${at}: with no finished game the line is absent`,async({page})=>{
  await page.setViewportSize(size);await page.goto('/?seed=7');
  await expect(page.locator('#start-game')).toBeVisible();await expect(line(page)).toBeHidden();
  await shot(page,`launcher-first-visit-${at}`);
 });
}

test('dismissing hides the line until a reload; changing a next-game setting ends it',async({page})=>{
 await finished(page,4);await page.goto('/?seed=7');await expect(line(page)).toContainText('Failed attack');
 await page.getByRole('button',{name:'Dismiss suggestion',exact:true}).click();
 await expect(line(page)).toBeHidden();await expect(page.locator('#start-game')).toBeFocused();
 await page.reload();await expect(line(page)).toBeVisible();
 await openLauncherSettings(page);await page.getByLabel('Computer turn speed',{exact:true}).selectOption('fast');await expect(line(page)).toBeVisible();
 await page.getByLabel('Map size',{exact:true}).selectOption('72');await expect(line(page)).toBeHidden();
 await page.reload();await expect(page.locator('#start-game')).toBeVisible();await expect(line(page)).toBeHidden();
});

test('not during play or on the result screen; beside the saved-game settings and on the next launcher after the first game',async({page})=>{
 await page.goto('/?seed=7');await page.locator('#start-game').click();await expect(page.locator('[data-country]')).toHaveCount(46,{timeout:60000});
 await expect(line(page)).toHaveCount(0);
 // A kept, unfinished game with the line due: the launcher shows the next game's settings, so the line too.
 await page.evaluate(([key,value])=>localStorage.setItem(key!,value!),[SCORES,JSON.stringify(board(1))]);
 await page.reload();await expect(page.locator('#resume-game')).toBeVisible();await expect(line(page)).toBeVisible();
 // The first finished game, for real: give it up.
 await page.evaluate(key=>localStorage.removeItem(key),SCORES);await page.reload();
 await page.locator('#resume-game').click();await expect(page.locator('[data-country]')).toHaveCount(46,{timeout:60000});
 await page.locator('#new-game-button').click();await page.locator('#give-up-confirm').click();
 await expect(page.locator('#give-up-dialog')).toBeHidden();await expect(page.locator('#phase-announcement[data-kind="countdown"]')).toBeVisible({timeout:60000});await expect(line(page)).toHaveCount(0);
 await page.reload();
 await expect(line(page)).toContainText('Computer strength');
});

// T156's sizes: the launcher still fits without scrolling with the line shown.
for(const size of [{width:820,height:1180},{width:1180,height:820},{width:1024,height:600},{width:1280,height:800}])test(`${size.width}x${size.height}: the launcher fits with the line shown`,async({page})=>{
 await page.setViewportSize(size);await finished(page,1);await page.goto('/?seed=7');await expect(line(page)).toBeVisible();await openLauncherSettings(page);
 const overflow=await page.locator('#game-launcher').evaluate(el=>{const fields=el.querySelector<HTMLElement>('.game-settings')!;return {card:el.scrollHeight-el.clientHeight,fields:fields.scrollHeight-fields.clientHeight};});
 expect(overflow.card).toBeLessThanOrEqual(1);expect(overflow.fields).toBeLessThanOrEqual(1);
 for(const selector of ['#settings-prompt','#next-game-failed-attack','#next-game-combat-note'])await contained(page,selector);
 await shot(page,`launcher-fits-${size.width}x${size.height}`);
});
