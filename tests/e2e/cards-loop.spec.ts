import {visitGame} from './shell';
import {expectPaintedLabel} from "./helpers/review-layout";
import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';
import {activePlayer,apply,classifyCardSet,defaultOptions,raidCardsRules,serializeVersionedMatch,deserializeVersionedMatch} from '../../src/core';
import type {GameOptions,GameState} from '../../src/core';
import {createGeographicGame,mapGeneratorFor} from '../../src/core/geographic-game';
import {resolveMapType} from '../../src/core/options';
import {defenderIslandRules} from '../../src/core/combat-presets';
import {decideComputerAction} from '../../src/core/computer';
import {computerView} from '../../src/core/computer-view';
import {GEOGRAPHIC_V2_RAID_CARD_MATCH_IDENTITY} from '../../src/core/match-save';
import {nextGameOptions,defaultNextGameSettings} from '../../src/ui/nextGameSettings';

const ROOT='malpaco:current-game';
const read=(p:Page)=>p.evaluate(k=>localStorage.getItem(k),ROOT);
const savedState=async(p:Page)=>deserializeVersionedMatch((await read(p))!).state;
function humanFirstSeed(){
 for(let seed=0;seed<60;seed++){
  const options=nextGameOptions(seed,defaultNextGameSettings());
  const made=createGeographicGame(options,defenderIslandRules(options),{},mapGeneratorFor(resolveMapType(options.mapType,seed),2));
  if(made.ok&&activePlayer(made.state)?.kind==='human'&&made.state.phase==='cards')return seed;
 }
 throw Error('No human-first seed');
}
function handOf(s:GameState){return s.cards?.hands[s.players.find(p=>p.kind==='human')!.id]??[];}
function hasSet(s:GameState){const h=handOf(s);for(let i=0;i<h.length;i++)for(let j=i+1;j<h.length;j++)for(let k=j+1;k<h.length;k++)if(classifyCardSet([h[i]!,h[j]!,h[k]!]))return true;return false;}
function playedCardsWithSet(){
 for(let seed=1;seed<120;seed++){
  const options:GameOptions={...defaultOptions(),seed,seats:[{kind:'human'},{kind:'computer'},{kind:'computer'},{kind:'computer'}],computerStrengths:['Normal','Normal','Normal'],dominationWin:true,roundLimit:null,names:'seed'};
  const game=createGeographicGame(options,raidCardsRules(options),{},2);if(!game.ok)continue;let s=game.state;
  for(let n=0;n<1500&&!s.result&&!(activePlayer(s)?.kind==='human'&&s.phase==='cards'&&hasSet(s));n++){const r=apply(s,decideComputerAction(computerView(s))!);if(!r.ok)throw Error(r.error);s=r.state;}
  if(activePlayer(s)?.kind==='human'&&s.phase==='cards'&&hasSet(s))return {state:s,text:serializeVersionedMatch(options,s.history,GEOGRAPHIC_V2_RAID_CARD_MATCH_IDENTITY)};
 }
 throw Error('No human cards-with-set position');
}

test.beforeEach(({},info)=>test.skip(info.project.name!=='1280x800','explicit viewport matrix'));

test('fresh human-first no-set start never shows Choose or skip cards, passes once after countdown, and placement works',async({page})=>{
 test.setTimeout(90000);
 const seed=humanFirstSeed(),key=`malpaco:seed-game:${seed}`;
 await page.setViewportSize({width:390,height:844});
 await page.clock.install();await page.clock.pauseAt(new Date());
 await page.goto(`/?seed=${seed}`);
 await page.getByRole('button',{name:'Start game',exact:true}).click();
 await expect(page.locator('[data-country]')).toHaveCount(46,{timeout:60000});
 await expect(page.locator('#phase-announcement')).toContainText('Game begins in 3');
 const assistive=await page.locator('section.card-interactions[aria-label="Cards"]').textContent();
 expect(assistive).toContain('No set available. The cards phase passes automatically.');
 expect(assistive).not.toContain('Skip to placement');
 // While the countdown holds the fresh game, the no-set phase must not open a choice or offer Skip.
 for(const elapsed of [0,1000,1000]){
  if(elapsed)await page.clock.runFor(elapsed);
  await expect(page.locator('#game-focus-drawer')).toBeHidden();
  await expect(page.getByRole('button',{name:'Skip cards',exact:true})).toHaveCount(0);
  await expect(page.locator('#turn-instruction')).not.toHaveText('Choose or skip cards');
  const current=deserializeVersionedMatch((await page.evaluate(k=>localStorage.getItem(k),key))!).state;
  expect(current.phase).toBe('cards');expect(current.history.filter(a=>a.kind==='skipCards')).toHaveLength(0);
 }
 await page.clock.runFor(1000);
 await expect(page.locator('#turn-guidance-title')).toHaveText('Your turn');
 await expect(page.locator('#turn-instruction')).toHaveText('Place armies');
 await expect(page.locator('#game-focus-drawer')).toBeHidden();
 await expect(page.getByRole('button',{name:'Skip cards',exact:true})).toHaveCount(0);
 const passed=deserializeVersionedMatch((await page.evaluate(k=>localStorage.getItem(k),key))!).state;
 expect(passed.phase).toBe('reinforce');expect(passed.history.at(-1)).toEqual({kind:'skipCards'});
 await page.clock.runFor(4000);
 const settled=deserializeVersionedMatch((await page.evaluate(k=>localStorage.getItem(k),key))!).state;
 expect(settled.history.filter(a=>a.kind==='skipCards')).toHaveLength(1);expect(settled.history).toHaveLength(passed.history.length);
 const own=settled.map.provinces.find(p=>settled.ownerOf[p.id]===activePlayer(settled)!.id)!.id,before=settled.armies[own]!;
 await page.locator(`[data-country="${own}"]`).click();
 await expect.poll(async()=>deserializeVersionedMatch((await page.evaluate(k=>localStorage.getItem(k),key))!).state.armies[own]).toBe(before+1);
});

test('with real sets, Skip is offered, advances once to placement, and the map immediately accepts placement',async({page})=>{
 test.setTimeout(90000);
 const f=playedCardsWithSet();
 await page.setViewportSize({width:390,height:844});
 await page.addInitScript(({text})=>{localStorage.setItem('malpaco:button-labels','text');localStorage.setItem('malpaco:current-game',text);localStorage.setItem('malpaco:current-game-meta',JSON.stringify({id:'cards-loop',paused:false}));},{text:f.text});
 await page.goto('/');await page.getByRole('button',{name:'Resume saved game',exact:true}).click();
 await expect(page.locator('#geographic-map [data-country]')).toHaveCount(46,{timeout:60000});
 await expect(page.locator('#game-focus-drawer')).toBeVisible();
 await expect(page.locator('#turn-instruction')).toHaveText('Choose or skip cards');
 const skip=page.getByRole('button',{name:'Skip cards',exact:true});await expect(skip).toBeVisible();
 await skip.click();
 await expect(page.locator('#game-focus-drawer')).toBeHidden();
 await expect(page.locator('#turn-instruction')).toHaveText('Place armies');
 await expect(skip).toHaveCount(0);
 const after=await savedState(page);
 expect(after.phase).toBe('reinforce');expect(after.history).toHaveLength(f.state.history.length+1);expect(after.history.at(-1)).toEqual({kind:'skipCards'});
 const own=after.map.provinces.find(p=>after.ownerOf[p.id]===activePlayer(after)!.id)!.id,before=after.armies[own]!;
 await page.locator(`[data-country="${own}"]`).click();
 await expect.poll(async()=>(await savedState(page)).armies[own]).toBe(before+1);
});

for(const [width,height] of [[390,844],[1280,800]] as const) test(`T212 #576 ${width}x${height}: Skip is painted with Icons selected`,async({page})=>{
 const f=playedCardsWithSet();
 await page.setViewportSize({width,height});
 await page.addInitScript(text=>{
  localStorage.setItem('malpaco:button-labels','icons');
  localStorage.setItem('malpaco:current-game',text);
  localStorage.setItem('malpaco:current-game-meta',JSON.stringify({id:'skip-label',paused:false}));
 },f.text);
 await visitGame(page,'/');
 const skip=page.getByRole('button',{name:'Skip cards',exact:true});
 await expectPaintedLabel(skip,'Skip');
 await page.screenshot({path:test.info().outputPath(`skip-${width}.png`)});
 await skip.click();
 await expect(page.locator('#turn-instruction')).toHaveText('Place armies');
});
