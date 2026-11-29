import {listHistory,readHistory,deleteHistory,clearHistory} from './history.js';
import {file as exportFile} from './export.js';
const $=selector=>document.querySelector(selector);
const port=chrome.runtime.connect({name:'toolbar-capture'});
const waiting=new Map();
let sequence=0, selection=0, info, current, timer;
port.onMessage.addListener(({id,value,error})=>{
  const pending=waiting.get(id);
  if(!pending)return;
  waiting.delete(id);
  if(error)pending.reject(Error(error));else pending.resolve(value);
});
port.onDisconnect.addListener(()=>{
  for(const p of waiting.values())p.reject(Error('Reopen Branchstill to check the capture.'));
  waiting.clear();
});
function request(op,params={}){
  return new Promise((resolve,reject)=>{
    const id=++sequence;
    waiting.set(id,{resolve,reject});
    port.postMessage({id,op,...params});
  });
}
let archive, navigation=0;
const historyToggle=$('#history-toggle');
historyToggle.hidden=chrome.extension.inIncognitoContext;
function releaseArchive(){
  if(!archive)return;
  archive.controller.abort();
  for(const url of Object.values(archive.urls)) URL.revokeObjectURL(url);
  archive=null;
}
function show(id){
  const browsing=id==='history';
  $('.sourcebar .eyelabel').textContent=browsing?'History':archive?'Captured site':'Source tab';
  historyToggle.disabled=id==='busy';
  historyToggle.textContent=browsing?'Back':'History';
  historyToggle.setAttribute('aria-expanded',String(browsing));
  for(const section of document.querySelectorAll('section'))section.hidden=section.id!==id;
  $('#status').textContent='';
}
function errorMessage(e){$('#status').textContent=e.message;}
function setMode(website){
  $(website?'#mode-website':'input[value=workflow]').checked=true;
  $('#capture-label').textContent=website?'Capture full page':'Capture workflow only';
  $('#busy h1').textContent=website?'Capturing website':'Capturing workflow';
  $('#resolution-hint').textContent=website?'Long pages use the highest resolution that fits.':'Applies to PNG and JPEG. SVG and PDF scale freely.';
  $('#setup .tip').textContent=website?'Capture the loaded page from top to bottom.':'Expand the branches you want in your demo workflow.';
  $('#format option[value=svg]').textContent=website?'SVG · Embedded image':'SVG · Vector';
  $('#auto').hidden=false;$('#fit-capture').hidden=true;
}
document.querySelectorAll('[name=mode]').forEach(el=>el.onchange=()=>setMode($('#mode-website').checked));
async function setup(preserveMode=false){
  clearTimeout(timer);releaseArchive();current=null;selection++;
  const revision=++navigation;
  show('setup');$('#auto').disabled=true;
  $('#thumb').removeAttribute('src');
  $('#save').removeAttribute('href');
  try{
    info=await request('info');
    if(revision!==navigation)return;
    $('#source').textContent=info.host;
    setMode(preserveMode?$('#mode-website').checked:!info.workflow);
    $('#auto').disabled=false;
  }catch(e){if(revision!==navigation)return;show('none');$('#source').textContent='No website tab selected';errorMessage(e);}
}
async function selectFormat(){
  const turn=++selection, fmt=$('#format').value, save=$('#save');
  save.removeAttribute('href');save.setAttribute('aria-disabled','true');save.textContent='Preparing '+fmt.toUpperCase()+'…';
  const pixels=current.w.toLocaleString()+' × '+current.h.toLocaleString()+' pixels';
  $('#format-note').textContent=current.website?[pixels,current.warning].filter(Boolean).join(' · '):['pdf','svg'].includes(fmt)?'Vector text and lines stay sharp at any zoom.':pixels;
  if(current.historyWarning)$('#format-note').textContent+=' · '+current.historyWarning;
  try{
    let url;
    if(archive){
      const opened=archive, blob=await exportFile(opened,fmt);
      if(turn!==selection || opened!==archive)return;
      url=opened.urls[fmt] ||= URL.createObjectURL(blob);
    }else url=await request('format',{format:fmt});
    if(turn!==selection)return;
    save.href=url;save.download=current.name+'.'+(fmt==='jpeg'?'jpg':fmt);save.textContent='Save '+fmt.toUpperCase();
    save.removeAttribute('aria-disabled');
  }catch(e){if(turn===selection){save.textContent='Export unavailable';errorMessage(e);}}
}
async function display(s){
  clearTimeout(timer);current=s;
  if(!s || s.state==='idle'){await setup();return;}
  $('#source').textContent=s.host;
  setMode(s.website);
  if(s.state==='busy'){
    show('busy');$('#phase').textContent=s.phase;
    timer=setTimeout(()=>request('status').then(display,errorMessage),250);
  }else if(s.state==='ready'){
    show('result');$('#result h1').textContent=archive?'Saved capture':'Capture ready';$('#dimensions').textContent=s.dimensions;$('#thumb').src=s.preview;
    $('#format').value=s.base;
    $('#format option[value=png]').disabled=s.w*s.h>180000000||Math.max(s.w,s.h)>120000;
    $('#format option[value=jpeg]').disabled=s.w*s.h>80000000||Math.max(s.w,s.h)>32767;
    $('#retry-assets').hidden=!s.origins?.length;
    await selectFormat();
  }else if(s.state==='fit'){
    show('setup');$('#auto').hidden=true;$('#fit-capture').hidden=false;$('#status').textContent=s.message;
  }else{
    await request('reset');await setup(true);$('#status').textContent=s.message;
  }
}
async function start(){
  const website=$('#mode-website').checked;
  try{
    if(!website && info?.permission && !await chrome.permissions.request({origins:[info.permission]}))throw Error('Allow access to the embedded workflow builder to capture it.');
    show('busy');
    $('#phase').textContent=website?'Reading the full page…':'Reading workflow cards and connectors…';
    await display(await request('start',{website,scale:Number($('input[name=density]:checked').value)}));
  }catch(e){await setup(true);errorMessage(e);}
}
const dateFormat=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});

async function openSaved(id){
  const revision=++navigation;
  const {entry,blob}=await readHistory(id);
  if(revision!==navigation)return;
  if(!entry || !blob){await showHistory();return;}
  const drawing={width:entry.width,height:entry.height};
  if(!entry.website)drawing.markup=await blob.text();
  if(revision!==navigation)return;
  releaseArchive();
  const preview=URL.createObjectURL(blob);
  const view={...entry,state:'ready',preview};
  archive={view,drawing,scale:entry.scale,files:{[entry.base]:Promise.resolve(blob)},
    urls:{[entry.base]:preview},controller:new AbortController()};
  await display(view);
}
function historyRow(entry){
  const row=document.createElement('li'), open=document.createElement('button'), remove=document.createElement('button');
  const title=document.createElement('strong'), source=document.createElement('small'), time=document.createElement('small');
  open.className='history-open';
  title.textContent=entry.title || entry.host;
  source.textContent=(entry.website?'Website':'Workflow')+' · '+entry.host;
  time.textContent=dateFormat.format(entry.created);
  open.append(title,source,time);
  open.onclick=()=>openSaved(entry.id).catch(errorMessage);
  remove.className='history-text';remove.textContent='Delete';
  remove.setAttribute('aria-label','Delete '+title.textContent+' from history');
  remove.onclick=async()=>{
    remove.disabled=true;
    try{await deleteHistory(entry.id);if(!$('#history').hidden)await showHistory();}
    catch(e){remove.disabled=false;errorMessage(e);}
  };
  row.append(open,remove);
  return row;
}
async function showHistory(){
  const revision=++navigation;
  clearTimeout(timer);selection++;releaseArchive();
  $('#thumb').removeAttribute('src');$('#save').removeAttribute('href');
  show('history');$('#source').textContent='Local capture library';
  $('#history-list').replaceChildren();$('#history-confirm').hidden=true;$('#clear-history').hidden=true;
  $('#history-summary').textContent='Loading captures…';
  const entries=await listHistory();
  if(revision!==navigation)return;
  $('#history-summary').textContent=entries.length?'Newest first · Up to 20 captures or 256 MiB on this device':'Your next completed capture will appear here.';
  $('#clear-history').hidden=!entries.length;
  $('#history-list').replaceChildren(...entries.map(historyRow));
}
historyToggle.onclick=async()=>{
  try{
    if($('#history').hidden)await showHistory();
    else{navigation++;await display(await request('status'));}
  }catch(e){errorMessage(e);}
};
$('#clear-history').onclick=()=>{$('#history-confirm').hidden=false;$('#clear-history').hidden=true;$('#keep-history').focus();};
$('#keep-history').onclick=()=>{$('#history-confirm').hidden=true;$('#clear-history').hidden=false;$('#clear-history').focus();};
$('#confirm-clear').onclick=async()=>{
  try{await clearHistory();if(!$('#history').hidden)await showHistory();}catch(e){errorMessage(e);}
};
$('#auto').onclick=start;
$('#fit-capture').onclick=()=>request('fit').then(display,errorMessage);
$('#again').onclick=async()=>{
  try {
    if(archive){
      const live=await request('status');
      releaseArchive();
      if(live.state==='busy'){await display(live);return;}
      if(live.state!=='idle')await request('reset');
    }else await request('reset');
    await setup(true);
  }catch(e){errorMessage(e);}
};
$('#cancel').onclick=async()=>{clearTimeout(timer);await request('cancel');await setup(true);$('#status').textContent='Capture cancelled.';};
$('#retry-assets').onclick=async()=>{
  try{
    if(!await chrome.permissions.request({origins:current.origins})){ $('#status').textContent='The current export is still available.';return; }
    await display(await request('retry'));
  }catch(e){errorMessage(e);}
};
$('#format').onchange=selectFormat;
try{await display(await request('status'));}catch(e){errorMessage(e);}
