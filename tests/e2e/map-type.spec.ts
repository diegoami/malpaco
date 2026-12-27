import {openLauncherSettings} from './shell';
// T180: the launcher's Map type starts each kind of map by clicks, and the choice is kept.
import {expect,test} from '@playwright/test';
import {deserializeVersionedMatch,identityMapType} from '../../src/core/match-save';
import {resolveMapType} from '../../src/core/options';
import type {MapType,MapTypeChoice} from '../../src/core/options';
const PREF='malpaco:next-game-settings';
test.beforeEach(({},info)=>test.skip(info.project.name!=='1280x800','one project'));
// [designed] Fixed seeds that generate in about a second at these sizes (measured), so a cold
// presentation stays well inside the 60 s map budget the other launcher specs use.
const cases:readonly {choice:MapTypeChoice;label:string;seed:number;size:46|72|96}[]=[
 {choice:'archipelago',label:'Archipelago',seed:3,size:72},
 {choice:'continents',label:'Continents',seed:3,size:46},
 {choice:'pangea',label:'Pangea (Atlantis)',seed:3,size:96},
 {choice:'seed',label:'Seed picks',seed:2,size:46},
];
for(const {choice,label,seed,size} of cases)test(`${label} at ${size} regions starts from the launcher, paints and keeps the choice`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const expected:MapType=resolveMapType(choice,seed);
 await page.goto(`/?seed=${seed}`);await expect(page.locator('#game-launcher')).toBeVisible();await openLauncherSettings(page);
 const type=page.getByLabel('Map type',{exact:true});
 await expect(type).toHaveValue('archipelago');
 await expect(type.locator('option')).toHaveText(['Seed picks','Archipelago','Continents','Pangea (Atlantis)']);
 await type.selectOption({label});await page.getByLabel('Map size',{exact:true}).selectOption(`${size}`);
 await page.getByRole('button',{name:'Start game',exact:true}).click();
 const regions=page.locator('#geographic-map [data-country]');
 await expect(regions).toHaveCount(size,{timeout:60000});
 // Painted: every region has a drawn shape and a name, and the coasts are drawn.
 await expect(page.locator('#geographic-map .coast').first()).toBeVisible();
 const shapes=await page.locator('#geographic-map [data-country] .country-shape').evaluateAll(ns=>ns.map(n=>(n.getAttribute('d')??'').length));
 expect(shapes).toHaveLength(size);expect(Math.min(...shapes)).toBeGreaterThan(10);
 const box=await page.locator('#geographic-map').boundingBox();expect(box!.width).toBeGreaterThan(300);
 const saved=await page.evaluate(k=>localStorage.getItem(k),`malpaco:seed-game:${seed}`);
 const loaded=deserializeVersionedMatch(saved!);
 expect(identityMapType(loaded.identity)).toBe(expected);
 expect(loaded.state.map.provinces).toHaveLength(size);
 expect(loaded.options.mapType).toBe(expected==='archipelago'?undefined:expected);
 if(expected!=='archipelago')expect(loaded.state.map.provinces.every(p=>!/^Country \d+$/.test(p.name))).toBe(true);
 await page.screenshot({path:`artifacts/T180/map-type-${choice}-${size}.png`});
 expect(JSON.parse((await page.evaluate(k=>localStorage.getItem(k),PREF))!)).toMatchObject({version:8,mapType:choice,mapSize:size});
 // After a reload the kept game resumes, and the next game's Map type is still the choice.
 await page.reload();await expect(page.locator('#game-launcher')).toBeVisible();
 await expect(page.getByLabel('Map type',{exact:true})).toHaveValue(choice);
 await expect(page.getByLabel('Map size',{exact:true})).toHaveValue(`${size}`);
 await page.locator('#resume-game').click();await expect(regions).toHaveCount(size,{timeout:60000});
 expect(errors).toEqual([]);
});
