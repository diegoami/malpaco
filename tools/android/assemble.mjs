#!/usr/bin/env node
// Gathers the pre-release files under their published names, with SHA-256 sums and install notes.
import {createHash} from 'node:crypto';
import {copyFile,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export async function assemble({version,signed,web,windows,output}){
 await rm(output,{recursive:true,force:true});await mkdir(output,{recursive:true});
 const apk=`malpaco-${version}-android-arm64.apk`,archive=`malpaco-${version}-playable.tar.gz`;
 const setup=`malpaco-${version}-windows-x64-setup.exe`,portable=`malpaco-${version}-windows-x64-portable.exe`;
 const sources=[[join(signed,'arm64-v8a.apk'),apk],[web,archive],[join(windows,setup),setup],[join(windows,portable),portable],
  [join(windows,'README-WINDOWS.txt'),`README-WINDOWS-${version}.txt`]];
 for(const [from,name] of sources)await copyFile(from,join(output,name));
 const sum=async name=>`${createHash('sha256').update(await readFile(join(output,name))).digest('hex')}  ${name}\n`;
 const sums={[`${apk}.sha256`]:[apk],[`${archive}.sha256`]:[archive],[`malpaco-${version}-windows-x64.sha256`]:[portable,setup]};
 for(const [file,names] of Object.entries(sums))await writeFile(join(output,file),(await Promise.all(names.map(sum))).join(''));
 const notes=`INSTALL-${version}.txt`;
 await writeFile(join(output,notes),installNotes(version));
 return [...sources.map(([,name])=>name),...Object.keys(sums),notes].sort();
}

export function installNotes(version){
 return `Malpaco ${version} - pre-release for testing

Android (arm64 phones and tablets, Android 7 or newer)
  Download malpaco-${version}-android-arm64.apk on the device and open it. Android asks once to
  allow installs from your browser or file app. A later build signed with the same key installs
  over this one. The debug prototype ("...malpaco.debug") is a separate app and can be removed.

Windows x64
  Run malpaco-${version}-windows-x64-setup.exe, or start malpaco-${version}-windows-x64-portable.exe
  without installing. The binaries are unsigned: SmartScreen may need "More info", "Run anyway".
  See README-WINDOWS-${version}.txt.

Any computer with Node 22 or newer
  Unpack malpaco-${version}-playable.tar.gz and follow PLAY.md inside it.

Android saves are kept in app-private device storage: earlier WebView data is imported,
clearing WebView site data and installing a later build signed with the same key keep the
match, scoreboard and settings, and a failed save keeps the last good record. Clearing app
data or uninstalling removes them.

Check a download against its .sha256 file.
`;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [version,signed,web,windows,output]=process.argv.slice(2);
 if(!output)throw Error('Usage: assemble.mjs <version> <signed dir> <web archive> <windows dir> <output dir>');
 console.log((await assemble({version,signed,web,windows,output})).join('\n'));
}
