import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const files=['filter','settings','forms','renderer','sky','gestures','music','app'];
const js=files.map(name=>fs.readFileSync(path.join(root,'src',name+'.js'),'utf8')).join('\n');
const output="(()=>{\n'use strict';\n"+js+'\n})();\n';
new Function(output); // syntax check only
fs.writeFileSync(path.join(root,'site','starlit.js'),output);
console.log('Compiled classic browser script',Buffer.byteLength(output),'bytes');
