#!/usr/bin/env node
// Prints version, rc and version_code for this run (and writes them to GITHUB_OUTPUT).
// A tag ref must be v<package version>-rc.<n>; any other ref is a dry run (rc 0).
import {appendFile,readFile} from 'node:fs/promises';
import {rcOfTag,versionCode} from './release.mjs';
const {version}=JSON.parse(await readFile(new URL('../../package.json',import.meta.url),'utf8'));
const rc=process.env.GITHUB_REF_TYPE==='tag'?rcOfTag(process.env.GITHUB_REF_NAME??'',version):0;
const lines=`version=${version}\nrc=${rc}\nversion_code=${versionCode(version,rc)}\n`;
process.stdout.write(lines);
if(process.env.GITHUB_OUTPUT)await appendFile(process.env.GITHUB_OUTPUT,lines);
