import {test,expect} from '@playwright/test';
import type {Browser,Page} from '@playwright/test';
import {humanHandFixture} from './event-fixture';
import {deserializeVersionedMatch,serializeVersionedMatch} from '../../src/core';
import {apply} from '../../src/core/rules';
import {visitGame} from './shell';

/** A real retained player game in placement, paused so the map is still while we measure. */
function placementFixture(){
 const f=humanHandFixture(),loaded=deserializeVersionedMatch(f.text);
 let state=f.state;if(state.phase==='cards'){const r=apply(state,{kind:'skipCards'});if(!r.ok)throw Error(r.error);state=r.state;}
 return serializeVersionedMatch(loaded.options,state.history,loaded.identity);
}
async function open(browser:Browser,size:{width:number;height:number},mode='text'){
 const context=await browser.newContext({viewport:size});const page=await context.newPage();
 const text=placementFixture();
 await page.addInitScript(({text,mode})=>{localStorage.setItem('malpaco:current-game',text);localStorage.setItem('malpaco:current-game-meta',JSON.stringify({id:'map-space',paused:true}));localStorage.setItem('malpaco:button-labels',mode);},{text,mode});
 await page.goto('/');await page.getByRole('button',{name:'Resume saved game',exact:true}).click();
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
const box=async(locator:import('@playwright/test').Locator)=>(await locator.boundingBox())!;
const overlap=(a:{x:number;y:number;width:number;height:number},b:{x:number;y:number;width:number;height:number})=>Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));

test.beforeEach(({},info)=>test.skip(info.project.name!=='1280x800','explicit viewport matrix'));

for(const size of [{width:390,height:844},{width:400,height:667},{width:360,height:640},{width:320,height:640}]){
 test(`portrait ${size.width}x${size.height}: player report is one shape/count strip and the map gains the height`,async({browser})=>{
  test.setTimeout(60000);
  const {context,page,text}=await open(browser,size,'text');
  try{
   const tracker=page.locator('#turn-tracker'),rows=page.locator('#turn-tracker .turn-row');
   await expect(rows).toHaveCount(4);
   const track=await box(tracker),hud=await box(page.locator('#game-status')),pool=await box(page.locator('#placement-pool')),camera=await box(page.locator('.map-camera-controls'));
   // Compact top chrome: old portrait tracker was 245px tall starting at y=128 (bottom 373) on 390x844.
   expect(track.y+track.height).toBeLessThanOrEqual(size.width<=320?230:215);
   expect(track.width).toBeGreaterThanOrEqual(280);expect(track.width).toBeLessThanOrEqual(size.width-12);
   const rowBoxes=await rows.evaluateAll(ns=>ns.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}));
   const centres=rowBoxes.map(r=>r.y+r.h/2);
   expect(Math.max(...centres)-Math.min(...centres),'four player entries share one line').toBeLessThanOrEqual(4);
   expect(Math.min(...rowBoxes.map(r=>r.x))).toBeGreaterThanOrEqual(0);
   expect(Math.max(...rowBoxes.map(r=>r.x+r.w))).toBeLessThanOrEqual(size.width-6);
   for(const row of await rows.all()){
    await expect(row.locator('.turn-colour')).toBeHidden();
    await expect(row.locator('.turn-colour-mark')).toBeVisible();
    await expect(row.locator('.turn-countries')).toBeVisible();
    const label=await row.getAttribute('aria-label');expect(label).toMatch(/Blue|Orange|Green|Purple/);expect(label).toMatch(/regions/);
    expect(await row.getAttribute('title')).toBe(label);
    expect(await row.evaluate(n=>parseFloat(getComputedStyle(n).fontSize))).toBeGreaterThanOrEqual(18);
   }
   expect(await page.locator('#turn-guidance-title').evaluate(n=>parseFloat(getComputedStyle(n).fontSize))).toBeGreaterThanOrEqual(20);
   for(const control of await tracker.locator('button:visible').all()){const r=await box(control);expect(r.width).toBeGreaterThanOrEqual(44);expect(r.height).toBeGreaterThanOrEqual(44);}
   expect(overlap(hud,track)).toBe(0);expect(overlap(pool,track)).toBe(0);
   // Controls stay reachable and clear of one another; the map below receives the reclaimed height.
   const extent=await mapExtent(page);
   expect(extent.height).toBeGreaterThanOrEqual(size.height>=844?540:size.height>=667?380:340);
   expect(extent.top).toBeGreaterThanOrEqual(track.y+track.height-4);
   expect(extent.bottom).toBeLessThanOrEqual(camera.y+4);
   expect(overlap({x:extent.left,y:extent.top,width:extent.width,height:extent.height},track)).toBe(0);
   expect(await page.locator('#geographic-map').getAttribute('data-camera-rotation')).toBe('90');
   // The +/− widget controls still resize the strip (or its type at the 320px width cap) without changing the save.
   const normal=track.width,titleFont=async()=>parseFloat(await page.locator('#turn-guidance-title').evaluate(n=>getComputedStyle(n).fontSize));
   const normalFont=await titleFont();
   await page.getByRole('button',{name:'Make turn widget smaller',exact:true}).click();expect((await box(tracker)).width).toBeLessThan(normal);
   await page.getByRole('button',{name:'Make turn widget larger',exact:true}).click();await page.getByRole('button',{name:'Make turn widget larger',exact:true}).click();
   if(size.width>320)expect((await box(tracker)).width).toBeGreaterThan(normal);else{expect((await box(tracker)).width).toBe(normal);expect(await titleFont()).toBeGreaterThan(normalFont);}
   const enlargedRows=await rows.evaluateAll(ns=>ns.map(n=>{const r=n.getBoundingClientRect();return r.y+r.height/2;}));
   expect(Math.max(...enlargedRows)-Math.min(...enlargedRows),'enlarged paused seat entries keep one line').toBeLessThanOrEqual(4);
   expect(await page.evaluate(()=>localStorage.getItem('malpaco:current-game'))).toBe(text);
  }finally{await context.close();}
 });
}
test('portrait Resume sits in the strip while paused and hides after resume without changing the map step',async({browser})=>{
 const {context,page}=await open(browser,{width:390,height:844},'icons');
 try{
  const resume=page.locator('#resume-turn-button'),tracker=page.locator('#turn-tracker');
  await expect(resume).toBeVisible();const rb=await box(resume),tb=await box(tracker);
  expect(rb.x+rb.width).toBeLessThanOrEqual(tb.x+tb.width+1);expect(rb.y+rb.height).toBeLessThanOrEqual(tb.y+tb.height+1);
  expect(rb.width).toBeGreaterThanOrEqual(44);expect(rb.height).toBeGreaterThanOrEqual(44);
  await expect(page.locator('#turn-guidance-title')).toHaveText('Paused');
  await resume.click();await expect(resume).toBeHidden();await expect(page.locator('#turn-guidance-title')).not.toHaveText('Paused');
 }finally{await context.close();}
});

for(const size of [{width:844,height:390},{width:667,height:375}]){
 test(`landscape ${size.width}x${size.height}: slim shape/count tracker and map-dominant fit`,async({browser})=>{
  test.setTimeout(60000);
  const {context,page,text}=await open(browser,size,'text');
  try{
   const tracker=page.locator('#turn-tracker'),rows=page.locator('#turn-tracker .turn-row');
   await expect(rows).toHaveCount(4);
   const track=await box(tracker),hud=await box(page.locator('#game-status')),pool=await box(page.locator('#placement-pool')),camera=await box(page.locator('.map-camera-controls'));
   expect(track.width,'narrow left tracker replaces the 248px card').toBeLessThanOrEqual(200);
   expect(track.y).toBeGreaterThanOrEqual(hud.y+hud.height-1);
   expect(track.y+track.height).toBeLessThanOrEqual(camera.y+1);
   expect(hud.height).toBeLessThanOrEqual(46);
   expect(overlap(hud,track)).toBe(0);expect(overlap(pool,track)).toBe(0);
   for(const row of await rows.all()){
    await expect(row.locator('.turn-colour')).toBeHidden();
    await expect(row.locator('.turn-colour-mark')).toBeVisible();
    await expect(row.locator('.turn-countries')).toBeVisible();
    const label=await row.getAttribute('aria-label');expect(label).toMatch(/Blue|Orange|Green|Purple/);expect(await row.getAttribute('title')).toBe(label);
    const r=await box(row);expect(r.x+r.width).toBeLessThanOrEqual(track.x+track.width+1);
   }
   for(const control of await tracker.locator('button:visible').all()){const r=await box(control);expect(r.width).toBeGreaterThanOrEqual(44);expect(r.height).toBeGreaterThanOrEqual(44);expect(r.x+r.width).toBeLessThanOrEqual(size.width);expect(r.y+r.height).toBeLessThanOrEqual(size.height);}
   // The map now fits almost the whole 390px height instead of the old ~258px free strip.
   const extent=await mapExtent(page);
   expect(extent.height).toBeGreaterThanOrEqual(size.height>=390?260:242);
   expect(extent.top).toBeGreaterThanOrEqual(hud.y+hud.height-4);
   expect(extent.bottom).toBeLessThanOrEqual(camera.y+4);
   expect(extent.right).toBeLessThanOrEqual(size.width+1);
   expect(overlap({x:extent.left,y:extent.top,width:extent.width,height:extent.height},track)).toBe(0);
   expect(await page.locator('#geographic-map').getAttribute('data-camera-zoom')).toBe('1');
   expect(await page.evaluate(()=>localStorage.getItem('malpaco:current-game'))).toBe(text);
  }finally{await context.close();}
 });
}


for(const size of [{width:844,height:390},{width:667,height:375}]){
 test(`landscape icons ${size.width}x${size.height}: Resume is a 44px button with its glyph inside`,async({browser})=>{
  test.setTimeout(60000);
  const {context,page}=await open(browser,size,'icons');
  try{
   const resume=page.locator('#resume-turn-button');await expect(resume).toBeVisible();
   await expect(resume).toHaveClass(/game-mobile-command/);
   const rb=await box(resume);
   expect(rb.width).toBeGreaterThanOrEqual(44);expect(rb.width).toBeLessThanOrEqual(48);
   expect(rb.height).toBeGreaterThanOrEqual(44);expect(rb.height).toBeLessThanOrEqual(48);
   const glyph=resume.locator('svg.mobile-command-symbol');await expect(glyph).toBeVisible();
   const gb=await box(glyph);
   expect(gb.x).toBeGreaterThanOrEqual(rb.x-1);expect(gb.y).toBeGreaterThanOrEqual(rb.y-1);
   expect(gb.x+gb.width).toBeLessThanOrEqual(rb.x+rb.width+1);expect(gb.y+gb.height).toBeLessThanOrEqual(rb.y+rb.height+1);
   expect(await resume.evaluate(n=>{const r=n.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!hit&&n.contains(hit);})).toBe(true);
   await expect(resume).toHaveAccessibleName('Resume game');
  }finally{await context.close();}
 });
}
