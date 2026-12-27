import {openLauncherSettings} from './shell';
// T181: Continents and Pangea on screen. One coast per landmass, a heavy border between
// macroregions, "Germany (Europe) · +4 when held whole" for a chosen region, and ocean routes
// drawn apart from sea lanes yet played like them.
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {expect,test} from '@playwright/test';
import type {Browser,Page} from '@playwright/test';
import {apply,attackTargets} from '../../src/core';
import {decideTacticalAction} from '../../src/core/computer';
import {computerView} from '../../src/core/computer-view';
import {deserializeVersionedMatch,serializeVersionedMatch} from '../../src/core/match-save';
import type {Action,GameMap,GameState} from '../../src/core/types';

test.beforeEach(({},info)=>test.skip(info.project.name!=='1280x800','one project'));
type Kind='continents'|'pangea';
const LABEL:Record<Kind,string>={continents:'Continents',pangea:'Pangea (Atlantis)'};
// [designed] Seeds that generate in one or two attempts at each size (measured), so a cold
// presentation stays well inside the 60 s map budget.
const SEEDS:Record<Kind,Record<46|72|96,number>>={continents:{46:3,72:2,96:3},pangea:{46:3,72:4,96:4}};

const area=(map:GameMap,id:string)=>{const p=map.provinces.find(x=>x.id===id)!,i=map.islands.find(x=>x.id===p.island)!,l=map.landmasses!.find(x=>x.id===i.landmass)!;return `${i.name} (${l.name}) · +${i.bonus} when held whole`;};
/** Distinct pairs of macroregions with a land border between two of their regions. */
const adjacencies=(map:GameMap)=>{const of=new Map(map.provinces.map(p=>[p.id,p.island]));return new Set(map.provinces.flatMap(p=>p.borders.filter(b=>of.get(b)!==p.island).map(b=>[p.island,of.get(b)!].sort().join('|'))));};

async function start(page:Page,kind:Kind,size:46|72|96):Promise<{seed:number;text:string}> {
 const seed=SEEDS[kind][size];
 await page.goto(`/?seed=${seed}`);await expect(page.locator('#game-launcher')).toBeVisible();await openLauncherSettings(page);
 await page.getByLabel('Map type',{exact:true}).selectOption({label:LABEL[kind]});
 await page.getByLabel('Map size',{exact:true}).selectOption(`${size}`);
 await page.getByRole('button',{name:'Start game',exact:true}).click();
 await expect(page.locator('#geographic-map [data-country]')).toHaveCount(size,{timeout:60000});
 return {seed,text:(await page.evaluate(k=>localStorage.getItem(k),`malpaco:seed-game:${seed}`))!};
}
/** Plays on with the computer policy for every seat (the human's too) until `stop` holds or the game would end. */
function playOn(text:string,stop:(s:GameState)=>boolean,limit=6000):string {
 const loaded=deserializeVersionedMatch(text),actions:Action[]=[...loaded.state.history];let state=loaded.state;
 for(let i=0;i<limit&&!stop(state);i++){
  const action=decideTacticalAction(computerView(state));if(!action)break;
  const next=apply(state,action);if(!next.ok)throw Error(next.error);
  if(next.state.phase==='finished'||next.state.phase==='human-loss')break;
  state=next.state;actions.push(action);
 }
 return serializeVersionedMatch(loaded.options,actions,loaded.identity);
}
/** Opens a kept game of `seed` from its saved text. */
async function resume(page:Page,seed:number,text:string,size:number){
 await page.goto('about:blank');await page.goto(`/?seed=${seed}`);
 await page.evaluate(([k,v])=>localStorage.setItem(k!,v!),[`malpaco:seed-game:${seed}`,text]);
 await page.reload();await page.locator('#resume-game').click();
 await expect(page.locator('#geographic-map [data-country]')).toHaveCount(size,{timeout:60000});
}

for(const kind of ['continents','pangea'] as const)for(const size of [46,96] as const)test(`${LABEL[kind]} at ${size}: one coast per landmass, heavy macroregion borders, region details, ocean routes`,async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const {seed,text}=await start(page,kind,size),map=deserializeVersionedMatch(text).state.map;
 const svg=page.locator('#geographic-map');
 await expect(svg).toHaveAttribute('aria-label',kind==='pangea'?'Generated Pangea map':'Generated Continents map');
 // The board paints: every region has a shape, and each landmass one coast.
 const shapes=await svg.locator('[data-country] .country-shape').evaluateAll(ns=>ns.map(n=>(n.getAttribute('d')??'').length));
 expect(shapes).toHaveLength(size);expect(Math.min(...shapes)).toBeGreaterThan(10);
 await expect(svg.locator('.coast')).toHaveCount(map.landmasses!.length);
 expect(await svg.locator('.coast').evaluateAll(ns=>ns.map(n=>(n as HTMLElement).dataset['landmass']))).toEqual(map.landmasses!.map(l=>l.id));
 await expect(svg.locator('.coast').first()).toBeVisible();
 // One border path per pair of neighbouring macroregions, at least twice as heavy as a region border.
 const pairs=adjacencies(map);
 expect(pairs.size).toBeGreaterThan(0);
 const borders=svg.locator('.macro-border');
 await expect(borders).toHaveCount(pairs.size);
 expect((await borders.evaluateAll(ns=>ns.map(n=>(n as HTMLElement).dataset['between']!))).sort()).toEqual([...pairs].sort());
 const widths=await page.evaluate(()=>{const w=(s:string)=>parseFloat(getComputedStyle(document.querySelector(`#geographic-map ${s}`)!).strokeWidth);return {region:w('[data-country] .cell'),macro:w('.macro-border')};});
 expect(widths.region).toBeGreaterThan(0);expect(widths.macro).toBeGreaterThanOrEqual(2*widths.region);
 // Ocean routes: each drawn once with the ocean-route class, and each is an ordinary sea lane.
 const routes=(map.oceanRoutes??[]).map(r=>[...r].sort().join('|'));
 if(kind==='continents')expect(routes.length).toBeGreaterThan(0);
 await expect(svg.locator('.ocean-route')).toHaveCount(routes.length);
 expect((await svg.locator('.lane.ocean-route').evaluateAll(ns=>ns.map(n=>(n as HTMLElement).dataset['edge']!))).sort()).toEqual([...routes].sort());
 const base=deserializeVersionedMatch(text).state,human=base.players.find(p=>p.kind==='human')!.id,enemy=base.players.find(p=>p.id!==human)!.id;
 for(const r of map.oceanRoutes??[])for(const [a,b] of [r,[r[1],r[0]]] as const){
  const staged:GameState={...base,phase:'attack',currentPlayer:base.players.findIndex(p=>p.id===human),ownerOf:{...base.ownerOf,[a]:human,[b]:enemy},armies:{...base.armies,[a]:5,[b]:1}};
  expect(attackTargets(staged,a),`${a} → ${b}`).toContain(b);
 }
 // The UI: play on to a human attack turn where an ocean route (or, on Pangea, any border
 // between macroregions) leads from the human's region to an enemy's, then choose it by clicks.
 const crossing=(s:GameState)=>kind==='continents'?(s.map.oceanRoutes??[]).flatMap(r=>[r,[r[1],r[0]] as const]):s.map.provinces.flatMap(p=>p.borders.filter(b=>s.map.provinces.find(q=>q.id===b)!.island!==p.island).map(b=>[p.id,b] as const));
 const ready=(s:GameState)=>s.phase==='attack'&&s.players[s.currentPlayer]?.id===human&&!s.pendingCapture&&crossing(s).some(([a,b])=>s.ownerOf[a]===human&&s.ownerOf[b]!==human&&attackTargets(s,a).includes(b));
 const staged=playOn(text,ready),state=deserializeVersionedMatch(staged).state;
 expect(ready(state)).toBe(true);
 const [from,to]=crossing(state).find(([a,b])=>state.ownerOf[a]===human&&state.ownerOf[b]!==human&&attackTargets(state,a).includes(b))!;
 await resume(page,seed,staged,size);
 await expect(svg).toHaveAttribute('data-input-blocked','false',{timeout:30000});
 const click=async(id:string)=>{const box=(await svg.locator(`[data-country="${id}"] .count`).boundingBox())!;await page.mouse.click(box.x+box.width/2,box.y+box.height/2);};
 await click(from);
 await expect(svg.locator(`[data-country="${from}"]`)).toHaveAttribute('data-selected','true');
 // A click on a region shows its country, continent and bonus.
 await expect(svg.locator('.name-top .area')).toHaveText(area(state.map,from));
 await expect(svg.locator('.name-top .area')).toBeVisible();
 await expect(svg.locator(`[data-country="${to}"]`)).toHaveAttribute('data-target','true');
 if(kind==='continents')await expect(svg.locator(`.lane.ocean-route[data-edge="${[from,to].sort().join('|')}"]`)).toHaveClass(/active/);
 await click(to);
 await expect(svg.locator(`[data-country="${to}"]`)).toHaveClass(/target/);
 expect(errors).toEqual([]);
});

// #496: on a phone the area line of a region near the screen edge ran off the screen. Every
// region in turn takes focus; its name and area lines must stay inside the visible map.
test('on a phone the name and area lines of every region stay on screen',async({browser})=>{
 test.setTimeout(180000);
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),page=await context.newPage();
 await start(page,'pangea',46);
 const outside=await page.evaluate(()=>{
  const svg=document.querySelector<SVGSVGElement>('#geographic-map')!,view=svg.getBoundingClientRect();
  const left=Math.max(view.left,0),right=Math.min(view.right,window.innerWidth),bad:string[]=[];
  for(const node of svg.querySelectorAll<SVGGElement>('[data-country]')){
   node.dispatchEvent(new FocusEvent('focus'));
   for(const line of svg.querySelectorAll<SVGTextElement>('.name-top .name, .name-top .area')){
    const box=line.getBoundingClientRect();
    if(box.width&&(box.left<left-0.5||box.right>right+0.5))bad.push(`${node.dataset['country']} ${line.getAttribute('class')} ${Math.round(box.left)}..${Math.round(box.right)}`);
   }
   node.dispatchEvent(new FocusEvent('blur'));
  }
  return bad;
 });
 expect(outside).toEqual([]);
 await context.close();
});

/**
 * Owner screenshots (Done-when 3), only when MACROREGION_EVIDENCE_DIR is set: Continents and
 * Pangea at 46/72/96, phone portrait and desktop, start, middle and late game.
 */
test('screenshots for owner judgement',async({browser})=>{
 const root=process.env['MACROREGION_EVIDENCE_DIR'];
 test.skip(!root,'set MACROREGION_EVIDENCE_DIR to take the owner screenshots');
 test.setTimeout(1800000);mkdirSync(root!,{recursive:true});
 const share=(s:GameState)=>Math.max(...s.players.map(p=>Object.values(s.ownerOf).filter(o=>o===p.id).length))/s.map.provinces.length;
 const view=async(b:Browser,phone:boolean)=>{const c=await b.newContext(phone?{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}:{viewport:{width:1280,height:800},deviceScaleFactor:2});return c.newPage();};
 for(const kind of ['continents','pangea'] as const)for(const size of [46,72,96] as const){
  const page=await view(browser,false),{seed,text}=await start(page,kind,size);
  // Each stage rests on the human's attack phase, so no computer-turn banner covers the board.
  // Seats carry no `kind` in a saved state; the human is the seat marked human, else seat 0.
  const human=(s:GameState)=>Math.max(0,s.players.findIndex(p=>p.kind==='human'));
  const mine=(s:GameState)=>s.phase==='attack'&&s.currentPlayer===human(s)&&!s.pendingCapture;
  const stages={start:playOn(text,mine),middle:playOn(text,s=>share(s)>=.4&&mine(s)),late:playOn(text,s=>share(s)>=.7&&mine(s))};
  for(const phone of [false,true]){
   const p=phone?await view(browser,true):page;
   for(const [stage,saved] of Object.entries(stages)){
    await resume(p,seed,saved,size);await p.waitForTimeout(3000);
    for(const id of ['#fold-world-event'])if(await p.locator(`${id}:visible`).count())await p.locator(id).click();
    await expect(p.locator('#phase-announcement')).toBeHidden({timeout:20000});
    await p.waitForTimeout(400);
    await p.screenshot({path:join(root!,`${kind}-${size}-${phone?'phone':'desktop'}-${stage}.png`)});
   }
   if(phone)await p.context().close();
  }
  await page.context().close();
 }
});
