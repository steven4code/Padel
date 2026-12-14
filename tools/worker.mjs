// Sites deploys one Worker module. Embed the canonical validator without shipping Node dependencies.
import fs from 'node:fs';
const path='dist/server/index.js';
const source=fs.readFileSync('dist/client/match.mjs','utf8');
const worker=fs.readFileSync(path,'utf8').split('// BEGIN GENERATED VALIDATOR')[0].trimEnd();
const generated=source.split('// Prior-only')[0].replace(/^export /gm,'').trim();
const output=worker+'\n\n// BEGIN GENERATED VALIDATOR (node tools/worker.mjs)\n'+generated+'\n';
if(process.argv.includes('--check')){
 if(fs.readFileSync(path,'utf8')!==output)throw Error('Refresh Worker with node tools/worker.mjs');
}else fs.writeFileSync(path,output);
