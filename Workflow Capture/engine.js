import {makeDrawing,makePdf,makeRaster} from './scene.js';
import {pagePng,pageSvg} from './website.js';
let job;
function state(){ return job?{...job.view}:{state:'idle'}; }
function dispose(j){
  if(!j)return;
  j.controller.abort();
  for(const url of Object.values(j.urls))URL.revokeObjectURL(url);
  if(j.previous)dispose(j.previous);
}
function clear(){
  dispose(job);
  job=null;
}
async function sourceCall(j,op,extra={}){
  const reply=await chrome.runtime.sendMessage({target:'source',source:j.source,id:j.id,op,scale:j.scale,...extra});
  if(reply?.error)throw Error(reply.error);
  return reply?.value;
}
async function run(j,fit){
  const signal=j.controller.signal, website=j.view.website;
  try{
    let blob,base;
    if(website){
      const s=await sourceCall(j,'website');
      try {
        const parts=[];
        for(let offset=0;offset<s.length;offset+=2097152){
          signal.throwIfAborted();
          const part=await sourceCall(j,'chunk',{offset});
          if(!part)throw Error('The page snapshot expired. Start a new capture.');
          parts.push(part);
        }
        s.markup=parts.join('');
      } finally {await sourceCall(j,'release').catch(()=>{});}
      signal.throwIfAborted();
      j.view.phase='Rendering the full page…';
      j.drawing={width:s.width,height:s.height};
      j.view.w=s.pixelWidth;j.view.h=s.pixelHeight;
      blob=await pagePng(s,signal);base='png';
      const notes=[];
      if(s.scale<j.scale)notes.push('Resolution adjusted to fit the whole page.');
      if(s.embedded)notes.push('Embedded widgets or video may appear blank.');
      if(s.missing)notes.push(s.missing+' image request(s) failed.');
      j.view.warning=notes.join(' ');
      j.view.origins=s.origins;
      j.view.dimensions='Full page · '+s.height.toLocaleString()+' CSS px tall';
    }else{
      const graph=await sourceCall(j,fit?'fitAndPrepare':'prepare');
      signal.throwIfAborted();
      if(graph.needsFit){Object.assign(j.view,{state:'fit',message:graph.message});return;}
      j.view.phase='Drawing the workflow preview…';
      j.drawing=await makeDrawing(graph,signal);
      blob=j.drawing.svg;base='svg';j.view.w=j.drawing.width*j.scale;j.view.h=j.drawing.height*j.scale;
      j.view.dimensions=graph.count+(graph.count===1?' card':' cards')+' · '+graph.edges+(graph.edges===1?' connector':' connectors');
    }
    signal.throwIfAborted();
    j.files[base]=Promise.resolve(blob);
    j.urls[base]=URL.createObjectURL(blob);
    Object.assign(j.view,{state:'ready',base,preview:j.urls[base]});
    dispose(j.previous);j.previous=null;
  }catch(e){
    if(job!==j)return;
    if(j.previous){
      job=j.previous;j.previous=null;dispose(j);
      job.view.warning='Image retry failed. Your earlier export is available. '+e.message;
    }else{j.view.state='error';j.view.message=signal.aborted?'Capture cancelled.':e.message;}
  }
}
function start(source,website,scale,fit,previous=null){
  if(job?.view.state==='busy')return state();
  if(!previous)clear();
  const name='Branchstill-'+(website?'page-'+source.host.replace(/[^a-z0-9.-]/gi,'-'):'workflow')+'-'+new Date().toISOString().slice(0,19).replace(/[T:]/g,'-');
  job={id:crypto.randomUUID(),source,scale,previous,controller:new AbortController(),files:{},urls:{},view:{state:'busy',website,host:source.host,name,phase:website?'Reading the page and its images…':'Reading workflow cards and connectors…'}};
  run(job,fit);
  return state();
}
async function makeFile(j,fmt){
  if(fmt==='pdf' && j.view.website){const {pagePdf}=await import('./vendor/pdf-export.js');return pagePdf(await j.files.png,j.drawing.width,j.drawing.height);}
  if(fmt==='svg' && j.view.website)return pageSvg(await j.files.png,j.view.w,j.view.h);
  if(fmt==='pdf')return makePdf(j.drawing);
  if(fmt==='png')return (await makeRaster(j.drawing,j.scale,j.controller.signal)).blob;
  if(fmt!=='jpeg')throw Error('Unknown export format.');
  const png=await file(j,'png');
  const image=await createImageBitmap(png);
  try{const canvas=new OffscreenCanvas(image.width,image.height);canvas.getContext('2d',{alpha:false}).drawImage(image,0,0);return canvas.convertToBlob({type:'image/jpeg',quality:.98});}finally{image.close();}
}
function file(j,fmt){
  return j.files[fmt] ||= makeFile(j,fmt).catch(e=>{delete j.files[fmt];throw e;});
}
async function handle(m){
  if(m.op==='status')return state();
  if(m.op==='start')return start(m.source,m.website,m.scale,false);
  if(m.op==='fit' && job?.view.state==='fit')return start(job.source,false,job.scale,true);
  if(m.op==='retry' && job?.view.state==='ready')return start(job.source,true,job.scale,false,job);
  if(m.op==='cancel'||m.op==='reset'){clear();return state();}
  if(m.op==='format' && job?.view.state==='ready'){
    const j=job,blob=await file(j,m.format);
    j.controller.signal.throwIfAborted();
    return j.urls[m.format] ||= URL.createObjectURL(blob);
  }
  throw Error('Open Branchstill to start a capture.');
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  if(m.target!=='engine' || sender.id!==chrome.runtime.id || sender.url!==chrome.runtime.getURL('background.js'))return;
  handle(m).then(value=>reply({value}),e=>reply({error:e.message}));return true;
});
