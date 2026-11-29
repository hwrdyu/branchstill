import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import './build-website.mjs';
const paths = [['convert.mjs','dom-svg.js'],['pdf-entry.mjs','pdf-export.js'],['sanitize-entry.mjs','sanitizer.js']];
for(const [entry,file] of paths){
  await build({
    entryPoints:[fileURLToPath(new URL(entry,import.meta.url))],
    outfile:fileURLToPath(new URL('../Workflow Capture/vendor/'+file,import.meta.url)),
    bundle:true,platform:'browser',format:'esm',minify:true
  });
}
