import {expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';

/** Enough of an element for GameHelp to build its dialog: a text, children and their joined text. */
class Node_ {
 children:(Node_|string)[]=[];id='';
 set textContent(v:string){this.children=[v];}
 get textContent():string{return this.children.map(c=>typeof c==='string'?c:c.textContent).join('');}
 append(...nodes:(Node_|string)[]){this.children.push(...nodes);}
 addEventListener(){}
 find(id:string):Node_|undefined{for(const c of this.children)if(typeof c!=='string'){const hit=c.id===id?c:c.find(id);if(hit)return hit;}return undefined;}
}
vi.mock('../../src/ui/dom',()=>({h:(_tag:string,attrs:Record<string,unknown>,...children:(Node_|string)[])=>{const n=new Node_();n.id=String(attrs['id']??'');n.append(...children);return n;}}));
vi.mock('../../src/ui/icons',()=>({glyph:()=>new Node_()}));
import {GameHelp,HOW_TO} from '../../src/ui/help';

// T190: Help states the running game's failed-attack rule where it said "A source reduced to one army stays yours".
const KEEPS='A source reduced to one army stays yours.',LOSES='A source reduced to one army while the defender stands is lost';
function help(){const g=new GameHelp(),dialog=g.dialog as unknown as Node_;return {g,all:()=>dialog.textContent,attack:()=>dialog.find('game-help-attack-rules')!.textContent,rules:()=>dialog.find('game-help-combat-rules')!.textContent};}

it('states the running rule in the Attack rules paragraph, for either tie rule',()=>{
 const {g,all,attack,rules}=help();
 for(const [ties,tied] of [['defender','Defender wins tied rolls.'],['reroll','Legacy: tied rolls reroll.']] as const){
  g.setCombatRules(ties,'forfeit');
  expect(attack()).toContain('Each side rolls one six-sided die');expect(attack()).toContain(LOSES);
  for(const words of ['with one army','your turn ends at once with no friendly move','you earn no card that turn'])expect(attack()).toContain(words);
  expect(all()).not.toContain('stays yours');expect(rules()).toBe(`${tied} A failed attack loses its country and ends the turn.`);
  g.setCombatRules(ties,'none');
  expect(attack()).toContain(KEEPS);expect(all()).not.toContain(LOSES);expect(rules()).toBe(tied);
 }
});

it('without a running game (the launcher) names both rules and the setting that chooses',()=>{
 expect(help().attack()).toContain('stays yours, unless the game was started with Attacker loses it (original) under Failed attack');
});

it('Help and the player guide describe the setting',()=>{
 const settings=HOW_TO.find(([t])=>t==='Settings')![1],guide=readFileSync('docs/play.md','utf8');
 for(const text of [settings,guide])for(const words of ['Failed attack','Attacker loses it (original)','Attacker keeps its country'])expect(text).toContain(words);
 expect(guide).toContain('a kept game keeps its rule');
});
