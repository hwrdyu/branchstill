import {elementToSVG} from './vendor/dom-svg.js';
import {workflowMarkup} from './workflow-markup.js';

const serialize = node => new XMLSerializer().serializeToString(node);

// This frame belongs to the extension popup. No rendering code runs in the builder.
function drawingFrame(width, height) {
  const frame = document.createElement('iframe');
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden','true');
  frame.style.cssText = 'position:fixed;left:0;top:0;clip-path:inset(100%);pointer-events:none;border:0;';
  frame.style.width = Math.min(width,4096)+'px';
  frame.style.height = Math.min(height,4096)+'px';
  document.body.append(frame);
  frame.contentDocument.body.style.cssText = 'margin:0;overflow:hidden;background:white;';
  return frame;
}

// Each builder edge may be in its own SVG while sharing marker definitions.
// Keep fragment references in the common coordinate space of the exported graph.
function rememberSvgReferences(sheet) {
  const originals=[];
  for (const el of sheet.querySelectorAll('svg *')) {
    el.dataset.branchstillIndex=String(originals.length);
    const refs={};
    for (const name of ['marker-start','marker-mid','marker-end','clip-path','mask','fill','stroke','filter']) {
      const value=el.style.getPropertyValue(name);
      if (value.includes('url(')) refs[name]=value.replace(/url\(["']?#([^"')]+)["']?\)/g,'url(#$1)');
    }
    originals.push({id:el.id,refs});
  }
  return originals;
}

function normalizeSvg(svg,originals) {
  for (const el of svg.querySelectorAll('[data-branchstill-index]')) {
    const source=originals[Number(el.dataset.branchstillIndex)];
    el.removeAttribute('data-branchstill-index');
    if (source.id) el.id=source.id;
    // The converter provides presentation attributes. Preserve SVG geometry
    // supplied by CSS, excluding the CSS path() syntax used by Chromium.
    for (const name of ['x','y','width','height','cx','cy','r','rx','ry','stop-color','stop-opacity','offset','display','visibility','transform']) {
      const value=el.style.getPropertyValue(name);
      if (value && !['none','auto','normal','inline','visible'].includes(value) && !el.hasAttribute(name)) el.setAttribute(name,value);
    }
    if (el.style.display==='none') el.setAttribute('display','none');
    el.removeAttribute('style');
    for (const [name,value] of Object.entries(source.refs)) el.setAttribute(name,value);
  }
}

export async function makeDrawing(graph, signal) {
  const content = workflowMarkup(graph);
  const {width,height} = graph;
  const frame = drawingFrame(width,height);
  try {
    const doc = frame.contentDocument;
    const sheet = doc.createElement('div');
    sheet.style.cssText = 'position:relative;overflow:visible;background:white;width:'+width+'px;height:'+height+'px';
    sheet.append(doc.importNode(content,true));
    doc.body.append(sheet);
    // decode() can wait for a paint in a hidden frame. The converter needs
    // loaded image resources and performs its own synchronous drawing.
    await Promise.all([...sheet.querySelectorAll('img[src]')].map(el=>{
      el.loading='eager';
      if(el.complete)return;
      return new Promise(resolve=>{el.onload=el.onerror=resolve;});
    }));
    signal.throwIfAborted();
    const originals=rememberSvgReferences(sheet);
    const svg = elementToSVG(sheet,{keepLinks:false}).documentElement;
    normalizeSvg(svg,originals);
    // Strip converter metadata (including the extension URL) from the saved drawing.
    [...svg.childNodes].filter(node=>node.nodeType===8).forEach(node=>node.remove());
    const markup = serialize(svg);
    return {width,height,markup,svg:new Blob([markup],{type:'image/svg+xml'})};
  } finally { frame.remove(); }
}

// dom-to-svg expresses CSS overflow as a mask made of opaque white rectangles.
// PDF clipping paths can express the same union without discarding coverage.
function convertOverflowClips(svg) {
  const ns=svg.namespaceURI;
  for (const mask of svg.querySelectorAll('mask[id^="mask-for-"]')) {
    const group=mask.parentElement;
    if (group.getAttribute('mask')!=='url(#'+mask.id+')' || group.hasAttribute('clip-path')) continue;
    const rectangles=[...mask.children];
    if (!rectangles.length || !rectangles.every(el=>el.localName==='rect' && el.getAttribute('fill')==='#ffffff')) continue;
    if (rectangles.every(r=>Number(r.getAttribute('width'))===0 || Number(r.getAttribute('height'))===0)) {
      // Zero-area editor overlays must not paint. Keep referenceable definitions.
      const defs=svg.ownerDocument.createElementNS(ns,'defs');
      group.replaceWith(defs);defs.append(group);
      continue;
    }
    const clip=svg.ownerDocument.createElementNS(ns,'clipPath');
    clip.id=mask.id;
    clip.setAttribute('clipPathUnits','userSpaceOnUse');
    for (const rect of rectangles) clip.append(rect);
    const defs=svg.ownerDocument.createElementNS(ns,'defs');
    defs.append(clip);
    mask.replaceWith(defs);
    group.setAttribute('clip-path','url(#'+clip.id+')');
    group.removeAttribute('mask');
  }
}

export async function makePdf(drawing) {
  const {pdfFile} = await import('./vendor/pdf-export.js');
  const frame = drawingFrame(drawing.width,drawing.height);
  try {
    const doc = frame.contentDocument;
    const svg = doc.importNode(new DOMParser().parseFromString(drawing.markup,'image/svg+xml').documentElement,true);
    convertOverflowClips(svg);
    doc.body.append(svg);
    return await pdfFile(svg,drawing.width,drawing.height);
  } finally { frame.remove(); }
}

export async function makeRaster(drawing, factor, signal) {
  const {renderPng} = await import('./png.js');
  const root = new DOMParser().parseFromString(drawing.markup,'image/svg+xml').documentElement;
  const rect = {x:0,y:0,w:drawing.width,h:drawing.height};
  return renderPng({rect,factor,signal,progress(){},async grab(x,y,w,h){
    root.setAttribute('viewBox',[x,y,w,h].join(' '));
    root.setAttribute('width',w*factor);
    root.setAttribute('height',h*factor);
    const src = URL.createObjectURL(new Blob([serialize(root)],{type:'image/svg+xml'}));
    try {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = new OffscreenCanvas(w*factor,h*factor);
      const ctx = canvas.getContext('2d',{alpha:false});
      ctx.fillStyle = 'white';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0);
      return canvas.transferToImageBitmap();
    } finally { URL.revokeObjectURL(src); }
  }});
}
