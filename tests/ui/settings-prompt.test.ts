import {afterEach,beforeEach,expect,test,vi} from 'vitest';
import {PROMPT_SETTINGS,SettingsPrompt,duePromptSetting} from '../../src/ui/settingsPrompt';
import type {NextGameStore} from '../../src/ui/nextGameSettings';
import {defaultNextGameSettings} from '../../src/ui/nextGameSettings';
import {addGame} from '../../src/ui/scoreboard';
import type {GameOutcome,ScoreStore} from '../../src/ui/scoreboard';

/** A scoreboard of `games` finished games, built by the real recorder. */
function scores(games:number):ScoreStore {
 let text:string|null=null;const store:ScoreStore={get:()=>text,set:v=>{text=v;}};
 const results:GameOutcome[]=['won','lost','gave-up'];
 for(let n=0;n<games;n++)addGame(store,{id:`g${n}`,date:'2026-12-23T00:00:00Z',result:results[n%3]!,rounds:9,countries:12,seed:n});
 return store;
}
const prefs=(value:unknown):NextGameStore=>({get:()=>value===null?null:JSON.stringify(value),set:()=>{throw Error('the prompt writes nothing');}});
const untouched=prefs(null);

test('the line is due after games 1, 4 and 7 and at no count between',()=>{
 for(const games of [0,2,3,5,6,8,9])expect(duePromptSetting(scores(games),untouched),String(games)).toBeNull();
 for(const games of [1,4,7])expect(duePromptSetting(scores(games),untouched),String(games)).not.toBeNull();
});
test('each due game names the next setting of the fixed order, wrapping after the last',()=>{
 expect(PROMPT_SETTINGS).toEqual(['Computer strength','Failed attack','Map type','Map size','Combat rules']);
 expect([1,4,7,10,13,16,19].map(games=>duePromptSetting(scores(games),untouched))).toEqual(['Computer strength','Failed attack','Map type','Map size','Combat rules','Computer strength','Failed attack']);
});
test('a stored record equal to the defaults, or an older one that reads as them, keeps the line',()=>{
 for(const record of [defaultNextGameSettings(),{version:2,computerOpponents:3},{version:4,computerOpponents:3,mapSize:46,startingArmiesRange:'1-3',eventFrequency:'Normal'}])
  expect(duePromptSetting(scores(1),prefs(record)),JSON.stringify(record)).toBe('Computer strength');
});
for(const change of [{computerStrength:'Hard'},{failedAttack:'forfeit'},{mapType:'pangea'},{mapSize:72},{combatRules:'legacy'},{computerOpponents:1},{startingArmiesRange:'1-4'},{eventFrequency:'Off'}])
 test(`the line is hidden once ${Object.keys(change)[0]} differs from its default`,()=>{
  for(const games of [1,4,7])expect(duePromptSetting(scores(games),prefs({...defaultNextGameSettings(),...change}))).toBeNull();
 });

/** The few DOM members `h` and the prompt use; no browser in the unit run. */
class ElementRecord {
 readonly attrs:Record<string,string>={};children:(ElementRecord|string)[]=[];hidden=false;onclick:(()=>void)|null=null;
 constructor(readonly tag:string){}
 setAttribute(name:string,value:string){this.attrs[name]=value;}
 append(...children:(ElementRecord|string)[]){this.children.push(...children);}
 get textContent():string{return this.children.map(c=>typeof c==='string'?c:c.textContent).join('');}
 set textContent(value:string){this.children=[value];}
}
beforeEach(()=>{vi.stubGlobal('document',{createElement:(tag:string)=>new ElementRecord(tag)});});
afterEach(()=>vi.unstubAllGlobals());
function launcher(store:ScoreStore,settings:NextGameStore,onDismiss?:()=>void){
 const prompt=new SettingsPrompt(store,settings,onDismiss),el=prompt.el as unknown as ElementRecord;
 const button=el.children.find((c):c is ElementRecord=>typeof c!=='string'&&c.tag==='button')!;
 return {prompt,el,dismiss:()=>button.onclick!()};
}

test('dismissing hides the line; showing the launcher again brings it back while still due',()=>{
 const store=scores(4),dismissed=vi.fn(),{prompt,el,dismiss}=launcher(store,untouched,dismissed);
 expect(el.hidden).toBe(true);
 prompt.show();expect(el.hidden).toBe(false);expect(el.textContent).toContain('Try changing Failed attack for your next game.');
 dismiss();expect(el.hidden).toBe(true);expect(dismissed).toHaveBeenCalledOnce();
 prompt.refresh();expect(el.hidden,'a settings change does not undo the dismissal').toBe(true);
 prompt.show();expect(el.hidden).toBe(false);
 // A new launcher, as after a reload, knows nothing of the dismissal either.
 dismiss();const next=launcher(store,untouched);next.prompt.show();expect(next.el.hidden).toBe(false);
});
test('the line follows a setting changed while the launcher is shown',()=>{
 let record:unknown=null;const {prompt,el}=launcher(scores(1),{get:()=>record===null?null:JSON.stringify(record),set:()=>{}});
 prompt.show();expect(el.hidden).toBe(false);
 record={...defaultNextGameSettings(),mapSize:96};prompt.refresh();expect(el.hidden).toBe(true);expect(el.textContent).not.toContain('Try');
});
