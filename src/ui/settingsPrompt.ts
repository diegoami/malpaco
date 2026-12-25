import {h} from './dom';
import {browserScores,parseScoreboard,played} from './scoreboard';
import type {ScoreStore} from './scoreboard';
import {browserNextGames,defaultNextGameSettings,readNextGameSettings} from './nextGameSettings';
import type {NextGameStore} from './nextGameSettings';
/** T192 [designed] (owner decisions #499, decision 9): one line on the launcher that names a setting
 * to try. The order is fixed; the names are the launcher's field labels. */
export const PROMPT_SETTINGS=['Computer strength','Failed attack','Map type','Map size','Combat rules'] as const;
export type PromptSetting=typeof PROMPT_SETTINGS[number];
/** [designed] Due after games 1, 4, 7, …: every third finished game from the first. */
const EVERY=3;
/** The setting to name, or null when the line is not due. Nothing is stored: the due game's number
 * gives the place in the order, and any next-game setting off its default ends the prompt. */
export function duePromptSetting(scores:ScoreStore=browserScores,prefs:NextGameStore=browserNextGames):PromptSetting|null {
 const games=played(parseScoreboard(scores.get()).totals);
 if(games%EVERY!==1)return null;
 const settings=readNextGameSettings(prefs),defaults=defaultNextGameSettings();
 if((Object.keys(defaults) as (keyof typeof defaults)[]).some(key=>settings[key]!==defaults[key]))return null;
 return PROMPT_SETTINGS[(games-1)/EVERY%PROMPT_SETTINGS.length]!;
}
/** Dismissal lasts until the launcher is next shown; it is never stored. */
export class SettingsPrompt {
 private readonly text=h('span');
 private readonly close=h('button',{type:'button',id:'dismiss-settings-prompt','aria-label':'Dismiss suggestion',title:'Dismiss suggestion'},'×');
 readonly el=h('p',{id:'settings-prompt',class:'settings-prompt'},this.text,this.close);
 private dismissed=false;
 constructor(private readonly scores:ScoreStore=browserScores,private readonly prefs:NextGameStore=browserNextGames,onDismiss?:()=>void){
  this.el.hidden=true;
  this.close.onclick=()=>{this.dismissed=true;this.refresh();onDismiss?.();};
 }
 /** The launcher is shown: an earlier dismissal no longer applies. */
 show():void {this.dismissed=false;this.refresh();}
 /** A setting changed: the line follows it without undoing a dismissal. */
 refresh():void {
  const name=this.dismissed?null:duePromptSetting(this.scores,this.prefs);
  this.el.hidden=name===null;this.text.textContent=name===null?'':`Try changing ${name} for your next game.`;
 }
}
