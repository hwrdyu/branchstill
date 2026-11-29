const {chromium}=require('playwright-core'),fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict'),{PNG}=require('pngjs');
const production=path.resolve(__dirname,'../Workflow Capture'), out=path.resolve(__dirname,'test-results');fs.mkdirSync(out,{recursive:true});
(async()=>{
const profile=fs.mkdtempSync(require('os').tmpdir()+'/branchstill-page-');
const html=`<!doctype html><style>*{box-sizing:border-box}html,body{margin:0}header{position:sticky;top:0;height:64px;background:#112233}main{height:2500px;background:#abcdef}footer{height:108px;background:#6600aa}</style><header></header><main><h1 style="margin:0">Local page capture fixture</h1><input type=password value="PRIVATE_VALUE"></main><iframe src="/embed" style="display:block;border:0;width:100%;height:160px"></iframe><img alt="fixture" style="display:block;width:100%;height:40px" src="/stripe.svg"><footer></footer>`;
const server=http.createServer((req,res)=>{if(req.url==='/stripe.svg'){res.setHeader('Content-Type','image/svg+xml');res.end('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="#008811"/></svg>');return;}res.setHeader('Content-Type','text/html');res.end(req.url==='/embed'?'Embedded fixture':html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let ctx;
try{
const launch=()=>chromium.launchPersistentContext(profile,{headless:true,viewport:null,executablePath:process.env.BRANCHSTILL_CHROME || chromium.executablePath(),args:['--remote-debugging-port=0','--enable-unsafe-extension-debugging','--window-size=1300,900','--disable-extensions-except='+production,'--load-extension='+production]});
ctx=await launch();
const p=ctx.pages()[0];await p.goto('http://127.0.0.1:'+server.address().port);
await p.evaluate(()=>scrollTo(0,730));await p.waitForTimeout(150);
const start=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight,scrollY,innerWidth,innerHeight]);
const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');const extId=new URL(worker.url()).hostname;
const root=await ctx.browser().newBrowserCDPSession(), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const target=(await root.send('Target.getTargets',{filter:[{type:'tab'}]})).targetInfos.find(t=>t.url===p.url());
const counts=()=>worker.evaluate(async()=>[(await chrome.tabs.query({})).length,(await chrome.windows.getAll()).length]);
const before=await counts();await root.send('Extensions.triggerAction',{id:extId,targetId:target.targetId});
let popup;
for(let i=0;i<40&&!popup;i++){await sleep(100);popup=(await root.send('Target.getTargets')).targetInfos.find(t=>t.url.endsWith('/capture.html'));}
assert.ok(popup);assert.equal((await worker.evaluate(()=>chrome.runtime.getContexts({contextTypes:['POPUP']}))).length,1);assert.deepEqual(await counts(),before);
const [port]=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split(/\r?\n/);
const ws=new WebSocket('ws://127.0.0.1:'+port+'/devtools/page/'+popup.targetId);
await new Promise(r=>ws.addEventListener('open',r,{once:true}));let seq=0;const pending=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){let cb=pending.get(m.id);pending.delete(m.id);m.error?cb[1](Error(m.error.message)):cb[0](m.result);}};
function cmd(method,params={}){return new Promise((ok,no)=>{const id=++seq;pending.set(id,[ok,no]);ws.send(JSON.stringify({id,method,params}));});}
async function ev(expression){const r=await cmd('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description);return r.result.value;}
async function until(expr){for(let i=0;i<200;i++){if(await ev(expr))return;await sleep(100);}throw Error('Timeout: '+expr+'; '+await ev('document.body.innerText'));}
const q=id=>'document.querySelector('+JSON.stringify('#'+id)+')';
const click=id=>ev(q(id)+'.click()');
await until(q('source')+'.textContent.includes("127.0.0.1")');

// The renderer accepts the static elements used by workflow drawings.
const checked=await ev(`(async()=>{
  const {workflowMarkup}=await import('./workflow-markup.js');
  const fragment=workflowMarkup({width:100,height:100,html:'<div><span>Demo</span><form></form><img alt="sample" src="https://example.invalid/sample.png"><svg><defs><marker id="arrow"/></defs><use href="#arrow"/></svg></div>'});
  return [fragment.querySelector('span').textContent,!!fragment.querySelector('form'),fragment.querySelector('img').hasAttribute('src'),fragment.querySelector('use').getAttribute('href')];
})()`);
assert.deepEqual(checked,['Demo',false,false,'#arrow']);
await click('mode-website');
await p.evaluate(()=>{window.movements=[];for(const e of ['scroll','resize','focus','blur'])addEventListener(e,()=>movements.push(e));});
await click('auto'); await until('!'+q('result')+'.hidden || '+q('status')+'.textContent.length>0');
assert.ok(await ev('!'+q('result')+'.hidden'),await ev(q('status')+'.textContent'));
const dest=fs.mkdtempSync(path.join(out,'website-'));await root.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:dest});
for(const fmt of ['png','pdf','jpeg','svg']){
await ev(q('format')+'.value='+JSON.stringify(fmt)+';'+q('format')+".dispatchEvent(new Event('change'))");
await until(q('save')+'.textContent==='+JSON.stringify('Save '+fmt.toUpperCase()));await click('save');
const ext=fmt==='jpeg'?'jpg':fmt;
for(let i=0;i<100&&!fs.readdirSync(dest).some(x=>x.endsWith('.'+ext));i++)await sleep(100);
const f=fs.readdirSync(dest).find(x=>x.endsWith('.'+ext));assert.ok(f?.startsWith('Branchstill-page-'));console.log(fmt,fs.statSync(path.join(dest,f)).size);
if(fmt==='png'){
const pic=PNG.sync.read(fs.readFileSync(path.join(dest,f)));assert.equal(pic.height,start[1]*2);assert.equal(pic.width,start[0]*2);
const color=y=>[...pic.data.subarray((pic.width*y+pic.width-80)*4,(pic.width*y+pic.width-80)*4+3)];
assert.deepEqual(color(4),[17,34,51]);assert.deepEqual(color(1000),[171,205,239]);assert.deepEqual(color(pic.height-2),[102,0,170]);assert.deepEqual(color(pic.height-240),[0,136,17]);
}
}
assert.deepEqual(await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight,scrollY,innerWidth,innerHeight]),start);
assert.deepEqual(await p.evaluate(()=>movements),[]);assert.equal(await p.locator('iframe').count(),1);assert.deepEqual(await counts(),before);
console.log('Full document, including first and last rows, verified at 2x; original scroll and viewport preserved.',dest);
await click('again');
await until('!'+q('setup')+'.hidden && !'+q('auto')+'.disabled');
await p.locator('main').evaluate(el=>el.style.height='8400px');
await ev('document.querySelectorAll("input[name=density]")[0].click()');
await click('auto');
await until('!'+q('result')+'.hidden && '+q('save')+'.textContent==="Save PNG" && '+q('thumb')+'.naturalHeight>8400');
const actions=await ev(`Array.from(document.querySelectorAll('#result .actions > *'),el=>{
  const rect=el.getBoundingClientRect();
  return {id:el.id,top:rect.top,left:rect.left};
})`);
assert.deepEqual(actions.map(el=>el.id),['save','again']);
assert.equal(actions[0].top,actions[1].top);
assert.ok(actions[0].left<actions[1].left);
assert.ok(await ev("document.querySelectorAll('#result #again').length===1 && !document.querySelector('#inspect')"));
await click('again');await until('!'+q('setup')+'.hidden && !'+q('auto')+'.disabled');await ev('document.querySelector("[name=mode][value=workflow]").click()');await click('auto');await until(q('status')+'.textContent.includes("No workflow cards")');
// Include a real workflow drawing alongside the two website captures.
await p.evaluate(()=>{
  document.title='Synthetic welcome workflow';
  document.body.innerHTML='<div class="vue-flow" style="position:relative;width:640px;height:420px"><div class="vue-flow__transformationpane"><div class="vue-flow__node" style="width:180px;height:60px">Send welcome</div></div></div>';
});
await click('auto');
await until('!'+q('result')+'.hidden && '+q('save')+'.textContent==="Save SVG"');
ws.close();
await ctx.close();
ctx=await launch();
const library=ctx.pages()[0];
await library.goto('chrome-extension://'+extId+'/capture.html');
await library.locator('#history-toggle:enabled').click();
await library.waitForFunction(()=>document.querySelectorAll('.history-open').length===3);
const rows=library.locator('.history-open');
assert.match(await rows.first().innerText(),/Workflow/);
await rows.first().click();
await library.waitForFunction(()=>document.querySelector('#save').textContent==='Save SVG');
assert.match(await library.locator('#save').evaluate(a=>fetch(a.href).then(r=>r.text())),/Send welcome/);
for(const fmt of ['pdf','png','jpeg']){
  await library.locator('#format').selectOption(fmt);
  await library.waitForFunction(f=>document.querySelector('#save').textContent==='Save '+f.toUpperCase(),fmt);
  const size=await library.locator('#save').evaluate(a=>fetch(a.href).then(r=>r.blob()).then(b=>b.size));
  assert.ok(size>0);
}
await library.locator('#again').click();
await library.waitForFunction(()=>document.querySelector('#result').hidden);
await library.locator('#history-toggle').click();
await rows.last().click();
await library.waitForFunction(()=>document.querySelector('#save').textContent==='Save PNG');
const restored=await library.locator('#thumb').evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight];});
assert.deepEqual(restored,[start[0]*2,start[1]*2]);
await library.locator('#history-toggle').click();
await library.locator('#history-list button[aria-label]').first().click();
await library.waitForFunction(()=>document.querySelectorAll('.history-open').length===2);
await library.locator('#clear-history').click();
await library.locator('#keep-history').click();
assert.equal(await rows.count(),2);
await library.locator('#clear-history').click();
await library.locator('#confirm-clear').click();
await library.waitForFunction(()=>document.querySelector('#history-summary').textContent.includes('next completed capture'));
assert.equal(await rows.count(),0);
const capCheck=await library.evaluate(async()=>{
  const {listHistory,saveHistory,readHistory,clearHistory}=await import('./history.js');
  for(let i=0;i<21;i++)await saveHistory({id:String(i),created:i},new Blob(['demo']));
  const entries=await listHistory(), removed=await readHistory('0');
  await clearHistory();
  return [entries.length,entries[0].id,!!removed.entry,!!removed.blob];
});
assert.deepEqual(capCheck,[20,'20',false,false]);
console.log('Restored website and workflow history after Chrome restart, regenerated files, and verified delete and clear.');
}finally{await ctx?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
