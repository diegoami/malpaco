import {test,expect} from '@playwright/test';
import type {Browser,Page} from '@playwright/test';
import {humanHandFixture} from './event-fixture';
import {deserializeVersionedMatch,serializeVersionedMatch} from '../../src/core';
import {apply} from '../../src/core/rules';
import {neighbours} from '../../src/core/map';
import {resumeSaved} from './shell';

/** A real retained player game in placement, paused so the map is still while we measure. */
function placementFixture(){
 const f=humanHandFixture(),loaded=deserializeVersionedMatch(f.text);
 let state=f.state;if(state.phase==='cards'){const r=apply(state,{kind:'skipCards'});if(!r.ok)throw Error(r.error);state=r.state;}
 return serializeVersionedMatch(loaded.options,state.history,loaded.identity);
}
async function open(browser:Browser,size:{width:number;height:number},mode='text',paused=true,touch=false){
 const context=await browser.newContext({viewport:size,...(touch?{hasTouch:true,isMobile:true}:{})});const page=await context.newPage();
 const text=placementFixture();
 await page.addInitScript(({text,mode,paused})=>{localStorage.setItem('malpaco:current-game',text);localStorage.setItem('malpaco:current-game-meta',JSON.stringify({id:'map-space',paused}));localStorage.setItem('malpaco:button-labels',mode);},{text,mode,paused});
 await page.goto('/');await expect(page.getByRole('button',{name:'Resume saved game',exact:true})).toBeVisible();await resumeSaved(page);
 await expect(page.locator('#geographic-map [data-country]')).toHaveCount(46,{timeout:60000});
 await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(150);
 return {context,page,text};
}
/** Screen-space union of every country shape: how much of the viewport the fitted map really uses. */
async function mapExtent(page:Page){
 return page.locator('#geographic-map [data-country] .cell').evaluateAll(cells=>{
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const c of cells){const r=c.getBoundingClientRect();left=Math.min(left,r.left);top=Math.min(top,r.top);right=Math.max(right,r.right);bottom=Math.max(bottom,r.bottom);}
  return {left,top,right,bottom,width:right-left,height:bottom-top};
 });
}
/** A command shown as its symbol only: the words are not painted. */
async function expectIcon(button:import('@playwright/test').Locator,shape:string){
 await expect(button.locator(`svg[data-command-shape="${shape}"]`)).toBeVisible();expect(await button.evaluate(n=>parseFloat(getComputedStyle(n).fontSize))).toBe(0);
}
const box=async(locator:import('@playwright/test').Locator)=>(await locator.boundingBox())!;
const overlap=(a:{x:number;y:number;width:number;height:number},b:{x:number;y:number;width:number;height:number})=>Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));

test.beforeEach(({},info)=>test.skip(info.project.name!=='1280x800','explicit viewport matrix'));

/** T208 (owner choice, 2026-12-27): on a phone the map takes the screen, between two slim bars or two rails. */
// `least`: the share of the short side the fitted map must use (0.7.2-rc.1 used .88, .64, .77 and, in landscape, .68, .66).
const PHONES:{width:number;height:number;least:number;touch?:boolean}[]=[
 {width:390,height:844,least:.92},{width:390,height:664,least:.78},{width:360,height:740,least:.92},{width:320,height:640,least:.91},
 {width:844,height:390,least:.92},{width:740,height:360,least:.92},{width:667,height:375,least:.78},{width:568,height:320,least:.74},
 // T209: tablets are touch screens; the 0.7.2-rc.3 panel left the map .61 and .65 of the short side.
 {width:800,height:1280,least:.78,touch:true},{width:601,height:962,least:.75,touch:true},{width:1280,height:800,least:.76,touch:true},{width:962,height:601,least:.72,touch:true},{width:1024,height:768,least:.6,touch:true},
];
const CONTROLS=['#new-game-button','#open-game-menu','#game-help-button','#open-hand','#map-fit','#map-zoom-out','#map-zoom-in'];
for(const {least,touch,...size} of PHONES)for(const mode of ['text','icons'])test(`${size.width}x${size.height} ${mode}: the map fills the space between slim ${touch?'tablet':'phone'} controls and never jumps`,async({browser})=>{
 test.setTimeout(60000);
 const {context,page,text}=await open(browser,size,mode,false,touch);
 try{
  // The depth of a bar or rail: the control, its edge and its gap.
  const target=touch?60:44,bar=touch?{top:64,bottom:68,left:68,right:96}:{top:48,bottom:52,left:52,right:68};
  const upright=size.height>size.width,rows=page.locator('#turn-tracker .turn-row'),pool=page.locator('#placement-pool');
  await expect(rows).toHaveCount(4);await expect(page.locator('#resume-turn-button')).toBeHidden();await expect(pool).toBeVisible();
  // Every control is a 44px target on screen, and none covers another.
  const boxes=[];
  for(const id of CONTROLS){const r=await box(page.locator(id));expect(r.width,id).toBeGreaterThanOrEqual(target);expect(r.height,id).toBeGreaterThanOrEqual(target);boxes.push({id,...r});}
  for(const id of ['#new-game-button','#open-game-menu','#open-hand'])await expect(page.locator(id).locator('svg.mobile-command-symbol')).toBeVisible();
  boxes.push({id:'pool',...await box(pool)});
  for(const [i,row] of (await rows.all()).entries()){
   boxes.push({id:`row${i}`,...await box(row)});
   await expect(row.locator('.turn-colour-mark')).toBeVisible();await expect(row.locator('.turn-countries')).toBeVisible();await expect(row.locator('.turn-colour')).toBeHidden();
   const label=await row.getAttribute('aria-label');expect(label).toMatch(/Blue|Orange|Green|Purple/);expect(label).toMatch(/regions/);expect(await row.getAttribute('title')).toBe(label);
   expect(await row.evaluate(n=>parseFloat(getComputedStyle(n).fontSize))).toBeGreaterThanOrEqual(touch?28:18);
   // A two-digit count never spills out of its entry.
   expect(await row.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(0);
  }
  for(const a of boxes){
   expect(a.x,a.id).toBeGreaterThanOrEqual(0);expect(a.y,a.id).toBeGreaterThanOrEqual(0);expect(a.x+a.width,a.id).toBeLessThanOrEqual(size.width);expect(a.y+a.height,a.id).toBeLessThanOrEqual(size.height);
   for(const b of boxes)if(a!==b)expect(overlap(a,b),`${a.id} over ${b.id}`).toBe(0);
  }
  // The controls keep to the bars (portrait) or rails (landscape); the map has the rest and covers none of them.
  for(const r of boxes)expect(upright?r.y+r.height<=bar.top||r.y>=size.height-bar.bottom:r.x+r.width<=bar.left||r.x>=size.width-bar.right,r.id).toBe(true);
  const extent=await mapExtent(page),map={x:extent.left,y:extent.top,width:extent.width,height:extent.height};
  for(const r of boxes)expect(overlap(map,r),`map under ${r.id}`).toBe(0);
  const free=upright?size.width:size.height;
  expect((upright?extent.width:extent.height)/free,'share of the short side the map uses').toBeGreaterThanOrEqual(least);
  expect(await page.locator('#geographic-map').getAttribute('data-camera-rotation')).toBe(upright?'90':'0');
  // The guidance is out of sight but still announced.
  await expect(page.locator('#turn-guidance-title')).toHaveText('Your turn');expect((await box(page.locator('.turn-guidance'))).width).toBeLessThanOrEqual(1);
  // End turn takes the same slot, so placing the last army does not move the map.
  const slot=await box(pool),viewBox=await page.locator('#geographic-map').getAttribute('viewBox');
  const state=deserializeVersionedMatch(text).state,own=Object.keys(state.ownerOf).find(id=>state.ownerOf[id]===state.players[state.currentPlayer]!.id)!;
  await expect(page.locator('#phase-announcement')).toBeHidden({timeout:10000});
  for(let n=0;n<state.reinforcementPool;n++)await page.locator(`[data-country="${own}"]`).press('Enter');
  const end=page.locator('#end-turn-button');await expect(end).toBeVisible();const eb=await box(end);
  for(const k of ['x','y','width','height'] as const)expect(Math.abs(eb[k]-slot[k]),`slot ${k}`).toBeLessThanOrEqual(1);
  expect(await end.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(0);
  // T211: End turn, Attack and Move are icons even when Text is chosen, and keep their names for a screen reader.
  await expectIcon(end,'end-turn');await expect(end).toHaveAccessibleName(/end turn/i);
  expect(await page.locator('#geographic-map').getAttribute('viewBox')).toBe(viewBox);
 }finally{await context.close();}
});
for(const size of [{width:390,height:844},{width:320,height:640},{width:844,height:390},{width:568,height:320},{width:800,height:1280,touch:true},{width:1280,height:800,touch:true}] as {width:number;height:number;touch?:boolean}[])for(const mode of ['text','icons'])test(`${size.width}x${size.height} ${mode}: Resume takes the action slot while paused, and Settings hides it`,async({browser})=>{
 test.setTimeout(60000);
 const {context,page,text}=await open(browser,{width:size.width,height:size.height},mode,true,size.touch);
 try{
  const resume=page.locator('#resume-turn-button'),before=await page.locator('#geographic-map').getAttribute('viewBox');
  await expect(resume).toBeVisible();await expect(resume).toHaveAccessibleName('Resume game');await expect(page.locator('#placement-pool')).toBeHidden();await expect(page.locator('#turn-tracker .turn-row').first()).toBeVisible();
  const r=await box(resume);expect(r.width).toBeGreaterThanOrEqual(44);expect(r.height).toBeGreaterThanOrEqual(44);expect(r.x+r.width).toBeLessThanOrEqual(size.width);expect(r.y+r.height).toBeLessThanOrEqual(size.height);
  expect(await resume.evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThanOrEqual(0);
  if(mode==='icons'){const g=await box(resume.locator('svg.mobile-command-symbol'));expect(g.x).toBeGreaterThanOrEqual(r.x);expect(g.x+g.width).toBeLessThanOrEqual(r.x+r.width);expect(g.y).toBeGreaterThanOrEqual(r.y);expect(g.y+g.height).toBeLessThanOrEqual(r.y+r.height);}
  await page.locator('#open-game-menu').click();await expect(page.locator('#game-focus-drawer')).toBeVisible();await expect(resume).toBeHidden();
  const card=await box(page.locator('#game-focus-drawer'));expect(card.y+card.height).toBeLessThanOrEqual(size.height);expect(card.height).toBeGreaterThanOrEqual(Math.min(size.height*.8,500));
  await page.locator('#close-game-drawer').click();await expect(resume).toBeVisible();
  await resume.click();await expect(resume).toBeHidden();await expect(page.locator('#placement-pool')).toBeVisible();
  expect(await page.locator('#geographic-map').getAttribute('viewBox')).toBe(before);
  expect(await page.evaluate(()=>localStorage.getItem('malpaco:current-game'))).toBe(text);
 }finally{await context.close();}
});
/** T211 (owner, 2026-12-28): "on tablet and mobile ... just use the icons". */
for(const size of [{width:390,height:844},{width:844,height:390},{width:800,height:1280},{width:1280,height:800}])for(const mode of ['text','auto'])test(`${size.width}x${size.height} ${mode}: Attack and Move are icons on the selected region`,async({browser})=>{
 test.setTimeout(60000);
 const {context,page,text}=await open(browser,size,mode,false,true);
 try{
  const state=deserializeVersionedMatch(text).state,seat=state.players[state.currentPlayer]!.id,own=Object.keys(state.ownerOf).filter(id=>state.ownerOf[id]===seat);
  // Armies go where both commands are possible: an own neighbour and an enemy one.
  const links=(id:string)=>neighbours(state.map.provinces.find(p=>p.id===id)!);
  const from=own.find(id=>links(id).some(n=>state.ownerOf[n]===seat)&&links(id).some(n=>state.ownerOf[n]!==seat))!;
  await expect(page.locator('#phase-announcement')).toBeHidden({timeout:10000});
  for(let n=0;n<state.reinforcementPool;n++)await page.locator(`[data-country="${from}"]`).press('Enter');
  const attack=page.locator('#province-action-button'),move=page.locator('#province-move-button');
  if(!await attack.isVisible())await page.locator(`[data-country="${from}"]`).press('Enter');
  await expectIcon(attack,'attack');await expectIcon(move,'move');await expect(attack).toHaveAccessibleName(/^Attack/);await expect(move).toHaveAccessibleName('Move armies from here');
  for(const b of [attack,move]){const r=await box(b);expect(r.width).toBeGreaterThanOrEqual(44);expect(r.width).toBeLessThanOrEqual(60);expect(r.height).toBeGreaterThanOrEqual(44);}
 }finally{await context.close();}
});
test('turning the phone moves the controls between bars and rails; a computer window of tablet size keeps its words and panel',async({browser})=>{
 test.setTimeout(60000);
 const {context,page}=await open(browser,{width:390,height:844},'text',false);
 try{
  const menu=page.locator('#open-game-menu');expect((await box(menu)).y).toBeLessThan(10);await expect(menu.locator('svg')).toBeVisible();
  await page.setViewportSize({width:844,height:390});await expect.poll(async()=>(await box(menu)).x).toBeLessThan(10);await expect(menu.locator('svg')).toBeVisible();
  await page.setViewportSize({width:820,height:1180});await expect(menu).toHaveText(/Settings/i);await expect(menu.locator('svg')).toHaveCount(0);await expect(page.locator('#turn-guidance-title')).toBeVisible();
 }finally{await context.close();}
});
