#!/usr/bin/env node
// Start check of the signed, R8-optimized APK on a booted emulator. A release WebView is not
// debuggable, so this reads Android's accessibility tree: the launcher must render, a game must
// start, and after Home the Resume control must appear, which needs the MalpacoHost bridge that
// minification could strip.
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {APPLICATION_ID} from './release.mjs';

const [apk,evidence='artifacts/android-release/smoke']=process.argv.slice(2);
if(!apk)throw Error('Usage: release-smoke.mjs <signed apk> [evidence dir]');
await mkdir(evidence,{recursive:true});
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',maxBuffer:64*1024*1024});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let tree='';
function dump(){
 try{adb('shell','uiautomator','dump','/sdcard/ui.xml');tree=adb('exec-out','cat','/sdcard/ui.xml');}catch{tree='';}
 return [...tree.matchAll(/<node [^>]*>/g)].map(([node])=>{
  const attribute=name=>new RegExp(` ${name}="([^"]*)"`).exec(node)?.[1]??'';
  const [left,top,right,bottom]=(attribute('bounds').match(/\d+/g)??[0,0,0,0]).map(Number);
  return {label:`${attribute('text')} ${attribute('content-desc')}`.trim(),x:(left+right)/2,y:(top+bottom)/2,visible:right>left&&bottom>top};
 });
}
const tap=node=>adb('shell','input','tap',String(Math.round(node.x)),String(Math.round(node.y)));
async function find(pattern,what){
 const deadline=Date.now()+180000;let nodes=[];
 for(let attempt=0;Date.now()<deadline;attempt++){
  nodes=dump();
  const node=nodes.find(n=>n.visible&&pattern.test(n.label));
  if(node)return node;
  // The first dumps can precede the page. Only then look further down, and back up again.
  if(attempt>=5&&tree.includes(`package="${APPLICATION_ID}"`)){const [from,to]=attempt%6<3?['1500','900']:['900','1500'];adb('shell','input','swipe','500',from,'500',to,'300');}
  await sleep(2000);
 }
 // Actions artifacts are not readable everywhere; the log carries what was on screen.
 console.error('On screen:',JSON.stringify(nodes.map(n=>n.label).filter(Boolean)));
 const attempt=(...args)=>{try{return adb(...args).trim();}catch{return '(none)';}};
 console.error('Process:',attempt('shell','pidof',APPLICATION_ID));
 console.error(attempt('shell','dumpsys','activity','activities').split('\n').filter(l=>/ResumedActivity|malpaco/.test(l)).slice(0,10).join('\n'));
 console.error(adb('logcat','-d').split('\n').filter(l=>/malpaco|chromium|Tauri|RustStd|F DEBUG|linker|UnsatisfiedLink|ClassNotFound|NoSuchMethod| E AndroidRuntime/i.test(l)).slice(-80).join('\n'));
 throw Error(`Not on screen: ${what}`);
}
async function screenshot(name){await writeFile(join(evidence,name),execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:64*1024*1024}));}
const launch=()=>adb('shell','am','start','-W','-n',`${APPLICATION_ID}/.MainActivity`);
try{
 adb('install','-r',apk);
 adb('logcat','-c');
 console.log(launch());
 const start=await find(/start game/i,'the Start game button');
 await screenshot('launcher.png');
 const pid=adb('shell','pidof',APPLICATION_ID).trim();
 tap(start);
 await sleep(5000);
 await screenshot('game.png');
 adb('shell','input','keyevent','KEYCODE_HOME');
 await sleep(3000);
 launch();
 await find(/\bresume( game)?\b/i,'the Resume control after Home (MalpacoHost bridge)');
 await screenshot('resumed.png');
 if(adb('shell','pidof',APPLICATION_ID).trim()!==pid)throw Error('The app process restarted during the check');
 console.log('Release APK started, began a game and paused/resumed through MalpacoHost.');
}finally{
 await screenshot('last.png').catch(()=>{});
 await writeFile(join(evidence,'ui.xml'),tree);
 const log=adb('logcat','-d');
 await writeFile(join(evidence,'logcat.txt'),log);
 if(/FATAL EXCEPTION|Fatal signal/.test(log)){
  console.error(log.split('\n').filter(l=>/FATAL|Fatal signal|AndroidRuntime/.test(l)).slice(0,40).join('\n'));
  process.exitCode=1;
 }
}
