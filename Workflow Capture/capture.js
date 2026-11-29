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
function show(id){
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
  clearTimeout(timer);current=null;selection++;
  show('setup');$('#auto').disabled=true;
  for(const img of [$('#thumb'),$('#full')])img.removeAttribute('src');
  $('#save').removeAttribute('href');
  try{
    info=await request('info');
    $('#source').textContent=info.host;
    setMode(preserveMode?$('#mode-website').checked:!info.workflow);
    $('#auto').disabled=false;
  }catch(e){show('none');$('#source').textContent='No website tab selected';errorMessage(e);}
}
async function selectFormat(){
  const turn=++selection, fmt=$('#format').value, save=$('#save');
  save.removeAttribute('href');save.setAttribute('aria-disabled','true');save.textContent='Preparing '+fmt.toUpperCase()+'…';
  $('#inspect').disabled=true;$('#inspect').textContent='Inspect full size';$('#inspect').setAttribute('aria-pressed','false');
  $('#full').hidden=true;$('#thumb').hidden=false;
  const pixels=current.w.toLocaleString()+' × '+current.h.toLocaleString()+' pixels';
  $('#format-note').textContent=current.website?[pixels,current.warning].filter(Boolean).join(' · '):['pdf','svg'].includes(fmt)?'Vector text and lines stay sharp at any zoom.':pixels;
  try{
    const url=await request('format',{format:fmt});
    if(turn!==selection)return;
    save.href=url;save.download=current.name+'.'+(fmt==='jpeg'?'jpg':fmt);save.textContent='Save '+fmt.toUpperCase();
    save.removeAttribute('aria-disabled');$('#inspect').disabled=false;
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
    show('result');$('#dimensions').textContent=s.dimensions;$('#thumb').src=s.preview;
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
$('#auto').onclick=start;
$('#fit-capture').onclick=()=>request('fit').then(display,errorMessage);
$('#again').onclick=async()=>{await request('reset');await setup(true);};
$('#cancel').onclick=async()=>{clearTimeout(timer);await request('cancel');await setup(true);$('#status').textContent='Capture cancelled.';};
$('#retry-assets').onclick=async()=>{
  try{
    if(!await chrome.permissions.request({origins:current.origins})){ $('#status').textContent='The current export is still available.';return; }
    await display(await request('retry'));
  }catch(e){errorMessage(e);}
};
$('#format').onchange=selectFormat;
$('#inspect').onclick=()=>{
  const full=$('#full'),expand=full.hidden;
  if(expand)full.src=$('#format').value==='pdf'?current.preview:$('#save').href;
  full.hidden=!expand;$('#thumb').hidden=expand;
  $('#inspect').textContent=expand?'Fit preview':'Inspect full size';$('#inspect').setAttribute('aria-pressed',String(expand));
};
try{await display(await request('status'));}catch(e){errorMessage(e);}
