import {updateButtonLabelProgress} from './buttonLabels';
import {textCommands} from './textCommands';
import {h} from './dom';
import {GameHelp} from './help';
import {NextGameSettingsDialog} from './nextGameSettings';
import {SettingsPrompt} from './settingsPrompt';
/** Entry presentation only. Creating the match belongs to the explicit Start callback. */
export class GameLauncher {
 readonly el=h('section',{id:'game-launcher',class:'card setup-card game-launcher'});
 private stopText:(()=>void)|null=null;
 private readonly settings=new NextGameSettingsDialog();
 private readonly help=new GameHelp();
 private readonly title=h('h2',{id:'game-launcher-settings-title'},'Settings');
 private readonly fields=h('div',{id:'launcher-fields',class:'game-settings',role:'region','aria-labelledby':'game-launcher-settings-title',tabindex:0},this.settings.inlineContent());
 private readonly status=h('p',{role:'alert',class:'match-error'});
 private readonly start=h('button',{id:'start-game',type:'button',class:'primary'},'Start game');
 private readonly demo=h('button',{id:'start-demo',type:'button'},'Watch demo');
 private readonly resume=h('button',{id:'resume-game',type:'button',class:'primary'},'Resume saved game');
 /** T208 (owner, 2026-12-27): nobody passes through the settings to play; this button opens them. */
 private readonly more=h('button',{id:'launcher-settings',type:'button','aria-expanded':'false','aria-controls':'launcher-fields'},'Settings');
 private readonly recovery=h('button',{id:'download-recovery-game',type:'button',hidden:true},'Download saved data');
 /** T192: names a setting to discover, beside the button that opens them. */
 private readonly prompt=new SettingsPrompt(undefined,undefined,()=>this.start.focus());
 constructor(hasSaved:boolean,actions:{start:()=>Promise<void>|void;resume:()=>Promise<void>|void;recovery:()=>void;demo:()=>void}){
  this.help.button.textContent='Help';this.help.button.classList.add('launcher-help');this.help.button.setAttribute('aria-label','Help');this.help.button.title='Help';document.body.append(this.help.dialog);
  this.start.onclick=()=>{void actions.start();};this.resume.onclick=()=>{void actions.resume();};this.recovery.onclick=actions.recovery;this.more.onclick=()=>this.showSettings(this.el.dataset['settings']!=='open');
  this.demo.onclick=actions.demo;
  this.fields.addEventListener('focusin',event=>{
   if(matchMedia('(max-height:400px)').matches&&event.target instanceof HTMLSelectElement)
    event.target.closest('.next-game-setting')?.scrollIntoView({block:'nearest',inline:'nearest'});
  });
  this.fields.addEventListener('change',()=>this.prompt.refresh());
  this.prompt.show();
  // T208: a saved game adds Resume above New game; both start play directly, with the kept settings.
  this.resume.hidden=!hasSaved;this.start.textContent=hasSaved?'New game':'Start game';this.start.classList.toggle('primary',!hasSaved);
  this.title.textContent=hasSaved?'Next game settings':'Settings';this.showSettings(false);this.el.dataset['mode']=hasSaved?'saved':'configure';
  updateButtonLabelProgress(0);this.stopText=textCommands(document.body);
  this.el.append(h('header',{class:'game-launcher-head'},h('h1',{},'Malpaco'),this.help.button),h('div',{class:'game-launcher-actions'},this.resume,this.start,this.demo,this.more,this.prompt.el),this.title,this.fields,this.status,this.recovery);
 }
 private showSettings(open:boolean):void {this.fields.hidden=!open;this.title.hidden=!open;this.more.setAttribute('aria-expanded',String(open));this.el.dataset['settings']=open?'open':'closed';if(open)this.settings.refresh();}
 busy(value:boolean):void {for(const n of this.el.querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button,select'))n.disabled=value;this.el.setAttribute('aria-busy',String(value));}
 error(message:string):void {this.busy(false);this.status.textContent=message;this.recovery.hidden=false;}
 dispose():void {this.stopText?.();this.stopText=null;this.settings.dispose();this.help.dispose();this.el.remove();}
}
