import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

// Keep the layout of embedded widgets while avoiding access to their documents.
// The renderer's default iframe hook would recursively clone a same-origin frame.
const renderer = fileURLToPath(import.meta.resolve('modern-screenshot'));
await build({
  entryPoints:[fileURLToPath(new URL('website-entry.mjs', import.meta.url))],
  outfile:fileURLToPath(new URL('../Workflow Capture/vendor/website-capture.js', import.meta.url)),
  bundle:true, format:'iife', platform:'browser', minify:true,
  plugins:[{
    name:'inert-embedded-content',
    setup(build) {
      build.onLoad({filter:/modern-screenshot[\\/]dist[\\/]index\.mjs$/}, async () => {
        const source = await readFile(renderer,'utf8');
        const signature = 'function cloneElement(node, context) {';
        if (!source.includes(signature)) throw Error('Review the renderer embed hook before upgrading.');
        return {contents:source.replace('onCloneEachNode?.(cloned2)', 'onCloneEachNode?.(cloned2, node)').replace('placeholderImage(imageDom)', 'placeholderImage(imageDom, url)').replace(signature, signature + `
          if (/^(IFRAME|OBJECT|EMBED|VIDEO)$/.test(node.tagName)) {
            const placeholder = node.ownerDocument.createElement(node.tagName === 'VIDEO' && (node.poster || node.readyState >= 2) ? 'img' : 'span');
            placeholder.dataset.branchstillEmbed = '1';
            if (placeholder.tagName === 'IMG' && node.poster) placeholder.src = node.poster;
            return placeholder;
          }`), loader:'js'};
      });
    }
  }]
});
