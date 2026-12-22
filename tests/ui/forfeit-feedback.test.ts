import {expect,it,vi} from 'vitest';
import {createGeographicGame,defaultOptions,DeterministicRng,apply,islandRulesFor} from '../../src/core';
import type {GameOptions,GameState} from '../../src/core';
import {BattleController} from '../../src/ui/battleController';
import {describeAttack} from '../../src/ui/resultDialog';
import {GameEventHistory} from '../../src/ui/gameEventLog';
import {position} from '../core/helpers';

// T190: what the player is told, and what stays selected, when an attack forfeits.
const options:GameOptions={...defaultOptions(),seed:11,islandRules:1,eventFrequency:'Off',failedAttack:'forfeit'};
function staged(seat:number){
 const made=createGeographicGame(options,islandRulesFor(options),{},2);if(!made.ok)throw Error();
 const s:GameState=structuredClone(made.state),me=s.players[seat]!.id,from=s.map.provinces.find(p=>s.ownerOf[p.id]===me&&p.borders.some(id=>s.ownerOf[id]!==me))!,to=from.borders.find(id=>s.ownerOf[id]!==me)!;
 s.currentPlayer=seat;s.phase='attack';s.reinforcementPool=0;s.armies[from.id]=2;s.armies[to]=3;
 for(let seed=0;;seed++){s.rng=new DeterministicRng(seed).snapshot();const r=apply(s,{kind:'attack',from:from.id,to});if(r.ok&&r.outcome!.penalty)return {s,from,to,after:r.state,outcome:r.outcome!};}
}
const scheduler={schedule:vi.fn(()=>1),cancel:()=>{}};

it('the player\'s forfeit clears the pair, stops the battle and keeps the outcome to tell',()=>{
 const f=staged(0),c=new BattleController(f.s,scheduler);
 expect(c.select(f.from.id,f.to)).toBe(true);expect(c.singleExchange()).toBe(true);
 expect(c.state).toEqual(f.after);expect(c.view).toMatchObject({from:null,to:null,running:false,paused:false,lastOutcome:{penalty:true},message:'The attack failed. The source country is lost and the turn ends.'});
 expect(scheduler.schedule).not.toHaveBeenCalled();
});
it('a computer\'s forfeit leaves no pair selected for the next seat',()=>{
 const f=staged(3),c=new BattleController(f.s,scheduler);
 expect(c.dispatchComputer({kind:'attack',from:f.from.id,to:f.to})).toBe(true);
 expect(c.state.currentPlayer).toBe(0);expect(c.view).toMatchObject({from:null,to:null});
});
it('the result text says who takes the country and that the turn ends without a card; the legacy penalty keeps its text',()=>{
 const f=staged(0);
 expect(describeAttack(f.after,f.outcome,()=>'Orange')).toEqual({kind:'lost',headline:`${f.from.name} is lost!`,detail:`The attack failed. Orange takes ${f.from.name}, your turn ends and you earn no card.`});
 const legacy=position({sulo:['blue',2]});
 expect(describeAttack(legacy,{...f.outcome,from:'sulo',to:'frostkabo',attacker:'blue',defender:'amber'}).detail).toBe('The attack failed. Amber takes Sulo and your attacks end for this turn.');
});
it('the event log records the forfeit, the handoff and the next seat\'s income',()=>{
 const f=staged(0),history=new GameEventHistory(options,f.s),[event]=history.append(f.after),notes=event!.notes.join(' ');
 expect(notes).toContain(`Failed attack: ${f.from.name} goes to`);expect(notes).toContain('The turn ends and earns no card.');
 expect(notes).toContain('Turn passes to Orange');expect(notes).toContain(`Orange unplaced reinforcement income: ${f.after.reinforcementPool}.`);
 expect(event!.regions.find(r=>r.id===f.from.id)!.description).toContain('Combat: 2 → 1');
});
