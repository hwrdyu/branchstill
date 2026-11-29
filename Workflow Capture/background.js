import {extractGraph} from './graph.js';

const builderOrigin = 'https://client-app-automation-workflows.leadconnectorhq.com';
const panelUrl = chrome.runtime.getURL('capture.html');
const engineUrl = chrome.runtime.getURL('engine.html');
let creating;
const imageJobs = new Map();
async function engineExists() {
  return (await chrome.runtime.getContexts({documentUrls:[engineUrl]})).length > 0;
}
async function ensureEngine() {
  if (await engineExists()) return;
  creating ||= chrome.offscreen.createDocument({url:'engine.html',reasons:['BLOBS','DOM_PARSER'],justification:'Finish and retain the selected capture while the toolbar is closed.'}).finally(()=>creating=null);
  await creating;
}
function identify(builder) {
  const embedded = [...document.querySelectorAll('iframe[src]')].some(f=>{try{return new URL(f.src).origin===builder;}catch{return false;}});
  return {href:location.href, embedded, workflow:embedded || /\/workflow(?:s)?(?:\/|$)/i.test(location.pathname) || !!document.querySelector('.vue-flow,.react-flow')};
}
async function selected() {
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if (!/^https?:\/\//.test(tab?.url || '')) throw Error('Open Branchstill on a website or demo workflow.');
  const [page]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:identify,args:[builderOrigin]});
  return {...page.result,title:(tab.title || "").slice(0,200),incognito:tab.incognito,tabId:tab.id,documentId:page.documentId,host:new URL(page.result.href).host};
}
async function sourceCall({source,op,offset,id,scale}) {
  const target={tabId:source.tabId,documentIds:[source.documentId]};
  if (op==='chunk' || op==='release') {
    const [part]=await chrome.scripting.executeScript({target,func:(id,offset,release)=>globalThis.branchstillChunk?.(id,offset,release),args:[id,offset||0,op==='release']});
    return part?.result;
  }
  const check=async()=>{
    const [page]=await chrome.scripting.executeScript({target,func:()=>location.href});
    if(page?.result!==source.href) throw Error('The original page navigated. Start a new capture.');
  };
  await check();
  if (op==='website'){
    await chrome.scripting.executeScript({target,files:['vendor/website-capture.js']});
    let snapshot;
    imageJobs.set(id,source);
    try {
      [snapshot]=await chrome.scripting.executeScript({target,func:(factor,id)=>globalThis.branchstillReadPage(factor,id),args:[scale,id]});
    } finally { imageJobs.delete(id); }
    await check();
    if(!snapshot?.result || snapshot.result.error) throw Error(snapshot?.result?.error || 'The source page closed during capture.');
    return snapshot.result;
  }
  if(!['prepare','fitAndPrepare'].includes(op)) throw Error('Unknown capture operation.');
  const frames=await chrome.scripting.executeScript({target:{tabId:source.tabId,allFrames:true},world:'MAIN',func:extractGraph,args:[new URL(source.href).origin,builderOrigin,op==='fitAndPrepare']});
  await check();
  const failure=frames.find(f=>f.result?.error || f.error);
  if(failure) throw Error(failure.result?.error || failure.error.message);
  const graphs=frames.map(f=>f.result).filter(Boolean);
  if(!graphs.length) throw Error('No workflow cards were found. Open the Builder tab or choose Website page.');
  if(graphs.length!==1) throw Error('More than one workflow is open. Select a single workflow.');
  return graphs[0];
}
async function readImage(url) {
  const parsed=new URL(url);
  if(!/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password || !await chrome.permissions.contains({origins:[parsed.origin+'/*']})) return null;
  const res=await fetch(parsed,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!res.ok || Number(res.headers.get('content-length'))>16000000) return null;
  if(!res.body)return null;
  const reader=res.body.getReader(), parts=[];
  let received=0;
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      received+=value.byteLength;
      if(received>16000000){await reader.cancel();return null;}
      parts.push(value);
    }
  } finally {reader.releaseLock();}
  let blob=new Blob(parts,{type:res.headers.get('content-type') || ''});
  if(!blob.type.startsWith('image/')){
    const bytes=new Uint8Array(await blob.slice(0,16).arrayBuffer());
    const header=String.fromCharCode(...bytes);
    let type;
    if(header.startsWith('RIFF') && header.slice(8,12)==='WEBP')type='image/webp';
    else if(bytes[0]===137 && header.slice(1,4)==='PNG')type='image/png';
    else if(bytes[0]===255 && bytes[1]===216 && bytes[2]===255)type='image/jpeg';
    else if(/^GIF8[79]a/.test(header))type='image/gif';
    else if(header.slice(4,8)==='ftyp' && ['avif','avis'].includes(header.slice(8,12)))type='image/avif';
    else return null;
    blob=blob.slice(0,blob.size,type);
  }
  return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  const active=msg.target==='image' && imageJobs.get(msg.jobId);
  if(active && sender.id===chrome.runtime.id && sender.tab?.id===active.tabId &&
     sender.documentId===active.documentId && sender.frameId===0 && sender.url===active.href){
    readImage(msg.url).then(reply,()=>reply(null));return true;
  }
  if(msg.target!=='source' || sender.url!==engineUrl) return;
  sourceCall(msg).then(value=>reply({value}),e=>reply({error:e.message}));return true;
});
chrome.runtime.onConnect.addListener(port=>{
  if(port.name!=='toolbar-capture' || port.sender?.url!==panelUrl)return;
  let source,closed=false;
  port.onDisconnect.addListener(()=>closed=true);
  async function handle(msg){
    if(msg.op==='info'){
      source=await selected();
      return {host:source.host,workflow:source.workflow,permission:source.embedded?builderOrigin+'/*':null};
    }
    if(msg.op==='status' && !await engineExists())return {state:'idle'};
    if(msg.op==='start'){
      if(!source)throw Error('Reopen Branchstill on your source tab.');
      await ensureEngine();
    }
    const result=await chrome.runtime.sendMessage({...msg,target:'engine',source:msg.op==='start'?source:undefined});
    if(result?.error)throw Error(result.error);
    return result?.value;
  }
  port.onMessage.addListener(msg=>{handle(msg).then(value=>{if(!closed)port.postMessage({id:msg.id,value});},e=>{if(!closed)port.postMessage({id:msg.id,error:e.message});});});
});
