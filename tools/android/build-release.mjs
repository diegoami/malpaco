#!/usr/bin/env node
// Builds the unsigned, release-optimized APKs. It needs and reads no signing secret.
// arm64 is the published one; x86_64 exists for the emulator start check.
import {spawnSync} from 'node:child_process';
import {copyFile,mkdir,readdir,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {root,toolchainEnv} from './toolchain.mjs';
import {versionCode} from './release.mjs';

const {version}=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
const code=Number(process.env.MALPACO_VERSION_CODE??versionCode(version,0));
const env=await toolchainEnv();
env.CARGO_TARGET_DIR=join(root,'artifacts/android-cargo-target');
const apks=join(root,'src-tauri/gen/android/app/build/outputs/apk');
await rm(apks,{recursive:true,force:true});
const result=spawnSync(join(root,'node_modules/.bin/tauri'),['android','build','--apk','--split-per-abi',
 '--target','aarch64','x86_64','--config',JSON.stringify({bundle:{android:{versionCode:code}}}),'--ci','--','--locked'],
 {cwd:root,env,stdio:'inherit'});
if(result.error)throw result.error;
if(result.status!==0)process.exit(result.status??1);
const out=join(root,'artifacts/android-release/unsigned');
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
for(const [flavor,abi] of [['arm64','arm64-v8a'],['x86_64','x86_64']]){
 const directory=join(apks,flavor,'release');
 const found=(await readdir(directory)).filter(n=>n.endsWith('-unsigned.apk'));
 if(found.length!==1)throw Error(`Expected one unsigned APK in ${directory}; found ${found.join(',')||'none'}`);
 await copyFile(join(directory,found[0]),join(out,`${abi}.apk`));
}
console.log(`Unsigned release APKs (version ${version}, code ${code}):`,out);
