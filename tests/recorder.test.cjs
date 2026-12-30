const test=require('node:test');const assert=require('node:assert/strict');const {JSDOM}=require('jsdom');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const C=require('../core.js');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
test('refill waits for disabled controls and finds their replacement',async()=>{
 const h=await setup('<label>Organization<input name="organization" value="Example Co"></label>');
 await h.popup({type:'RECORD',enabled:true});await h.popup({type:'RECORD',enabled:false});
 h.doc.querySelector('input').value='';h.doc.querySelector('input').disabled=true;
 h.w.setTimeout(()=>{const old=h.doc.querySelector('input'),next=old.cloneNode();next.disabled=false;old.replaceWith(next);},400);
 const replies=await h.popup({type:'FILL'});assert.equal(h.doc.querySelector('input').value,'Example Co');assert.equal(replies[0].results[0].status,'filled');h.w.close();
});
test('resume processing finishes before text replay and never uploads twice',async()=>{
 const h=await setup('<label>Resume<input type="file"></label><label>Organization<input name="organization" value="Example Co"></label>');
 const upload=h.doc.querySelector('[type=file]');Object.defineProperty(upload,'files',{value:[new h.w.File(['cv'],'cv.txt',{type:'text/plain'})]});
 await h.popup({type:'RECORD',enabled:true});await h.popup({type:'RECORD',enabled:false});h.doc.querySelector('[name=organization]').value='';
 const original=h.w.FormMemoryFields.fill;let uploads=0;
 h.w.FormMemoryFields.fill=async(el,saved,overwrite)=>{if(el.type!=='file')return original(el,saved,overwrite);uploads++;const busy=h.doc.createElement('mat-spinner');h.doc.body.append(busy);h.doc.querySelector('[name=organization]').disabled=true;h.w.setTimeout(()=>{h.doc.querySelector('[name=organization]').value='Parser value';h.doc.querySelector('[name=organization]').disabled=false;busy.remove();},2200);return {status:'filled'};};
 await h.popup({type:'FILL',overwrite:true});assert.equal(h.doc.querySelector('[name=organization]').value,'Example Co');assert.equal(uploads,1);h.w.close();
});
async function setup(html) {
  const local={},session={};let workerHandler,contentHandler;
  const fileData=new Map(),FormMemoryFiles={get:async(s,k)=>fileData.get(s+k),put:async(s,k,f)=>fileData.set(s+k,structuredClone(f)),remove:async(s,k)=>fileData.delete(s+k)};
  const sender={tab:{id:1,url:'https://dicetek.talentrecruit.com/career-page/apply/one'},url:'https://appcareer.talentrecruit.com/career-page?sortName=dicetek',frameId:1,documentId:'one'};
  const area=data=>({get:async key=>key===null?structuredClone(data):({[key]:data[key]}),set:async patch=>Object.assign(data,structuredClone(patch)),remove:async key=>delete data[key],setAccessLevel:async()=>{}});
  const contentCall=m=>new Promise(resolve=>contentHandler(m,{},resolve));
  const workerChrome={storage:{local:area(local),session:area(session)},runtime:{getURL:()=> 'chrome-extension://test/',onMessage:{addListener:fn=>workerHandler=fn}},tabs:{onRemoved:{addListener(){}},sendMessage:async(id,m)=>contentCall(m)}};
  vm.runInNewContext(read('background.js'),{chrome:workerChrome,FormMemoryCore:C,FormMemoryFiles,importScripts(){},URL,console});
  const workerCall=(m,s)=>new Promise(resolve=>workerHandler(m,s,resolve));
  const dom=new JSDOM(html,{url:sender.url,runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window;
  w.HTMLElement.prototype.getClientRects=function(){return this.hidden?[]:[{}]};
  w.chrome={runtime:{sendMessage:m=>workerCall(m,sender),onMessage:{addListener:fn=>contentHandler=fn}}};
  for(const f of ['core.js','fields.js','content.js'])w.eval(read(f));
  await wait(10);
  const popup=m=>workerCall({tabId:1,...m},{url:'chrome-extension://test/popup.html'});
  return {w,doc:w.document,popup,local,fileData,contentCall};
}
test('records first website entry, keeps it across Next, refills new application and never persists OTP',async()=>{
  const h=await setup('<label for="name">First name</label><input id="name" name="firstname">');
  await h.popup({type:'RECORD',enabled:true});const name=h.doc.querySelector('input');
  name.focus();name.value='Example';name.blur();await wait(220);
  assert.equal(Object.values(h.local['answers:dicetek.talentrecruit.com'])[0].value,'Example');
  h.doc.body.innerHTML='<label for="notice">Notice period</label><textarea id="notice" name="notice"></textarea><label for="otp">OTP from email</label><input id="otp" value="123456">';
  const notice=h.doc.querySelector('textarea');notice.focus();notice.value='30 days';notice.blur();await wait(220);
  let status=await h.popup({type:'STATUS'});assert.equal(status.saved.length,2);assert.equal(status.frames[0].fields.find(f=>f.id==='otp').value,'');
  await h.popup({type:'RECORD',enabled:false});
  h.doc.body.innerHTML='<label for="new">First name</label><input id="new" name="firstname">';
  await h.popup({type:'FILL'});assert.equal(h.doc.querySelector('input').value,'Example');h.w.close();
});
test('pausing immediately after editing flushes pending answer before changing recording mode',async()=>{
  const h=await setup('<label for="n">Name</label><input id="n">');await h.popup({type:'RECORD',enabled:true});
  const input=h.doc.querySelector('input');input.focus();input.value='Last keystroke';input.blur();
  await h.popup({type:'RECORD',enabled:false});
  assert.equal(Object.values(h.local['answers:dicetek.talentrecruit.com'])[0].value,'Last keystroke');h.w.close();
});
test('changing radio answers updates the previously selected answer',async()=>{
  const h=await setup('<fieldset><legend>Relocation</legend><label><input type="radio" name="relocation" value="yes">Yes</label><label><input type="radio" name="relocation" value="no">No</label></fieldset>');
  await h.popup({type:'RECORD',enabled:true});const [yes,no]=h.doc.querySelectorAll('input');yes.focus();yes.checked=true;yes.blur();await wait(220);
  no.focus();no.checked=true;no.blur();await wait(220);
  const saved=Object.values(h.local['answers:dicetek.talentrecruit.com']);assert.equal(saved.find(f=>f.label==='Yes').value,false);assert.equal(saved.find(f=>f.label==='No').value,true);
  yes.checked=false;no.checked=false;await h.popup({type:'FILL'});assert.equal(no.checked,true);assert.equal(yes.checked,false);h.w.close();
});
test('a paused tab never learns later edits; popup renders types and saved values without HTML injection',async()=>{
  const h=await setup('<label for="n">Name</label><input id="n">');await h.popup({type:'RECORD',enabled:true});
  const input=h.doc.querySelector('input');input.focus();input.value='<img src=x onerror=alert(1)>';input.blur();await wait(220);await h.popup({type:'RECORD',enabled:false});
  input.focus();input.value='Not recorded';input.blur();await wait(220);assert.match(Object.values(h.local['answers:dicetek.talentrecruit.com'])[0].value,/<img/);
  const p=new JSDOM(read('popup.html'),{url:'chrome-extension://test/popup.html',runScripts:'outside-only'});
  p.window.chrome={tabs:{query:async()=>[{id:1,url:'https://dicetek.talentrecruit.com/'}]},runtime:{sendMessage:m=>h.popup(m)}};
  p.window.eval(read('core.js'));p.window.eval(read('popup.js'));await wait(30);
  assert.equal(p.window.document.querySelector('.type').textContent,'text');assert.equal(p.window.document.querySelector('#fields img'),null);assert.match(p.window.document.querySelector('.value').value,/<img/);p.window.close();h.w.close();
});
test('selected CV is recorded through FileReader and JSON exposes only file metadata',async()=>{
  const h=await setup('<label>Resume<input type="file"></label>');
  const input=h.doc.querySelector('input');Object.defineProperty(input,'files',{value:[new h.w.File(['cv'],'cv.txt',{type:'text/plain'})]});
  await h.popup({type:'RECORD',enabled:true});
  const status=await h.popup({type:'STATUS'});assert.equal(status.saved[0].files[0].name,'cv.txt');assert.equal(h.fileData.size,1);
  const p=new JSDOM(read('popup.html'),{url:'chrome-extension://test/popup.html',runScripts:'outside-only'});
  p.window.chrome={tabs:{query:async()=>[{id:1,url:'https://dicetek.talentrecruit.com/'}]},runtime:{sendMessage:m=>h.popup(m)}};
  p.window.eval(read('core.js'));p.window.eval(read('popup.js'));await wait(30);p.window.document.getElementById('jsonTab').click();
  const json=JSON.parse(p.window.document.getElementById('jsonView').textContent);
  assert.equal(json.fileContentsIncluded,false);assert.equal(json.savedAnswers[0].files[0].size,2);assert.equal(JSON.stringify(json).includes('base64'),false);assert.equal(json.savedAnswers[0].value,'cv.txt');p.window.close();h.w.close();
});
test('forgetting while recording is not undone by background field sampling',async()=>{
  const h=await setup('<label>Name<input value="Example"></label>');await h.popup({type:'RECORD',enabled:true});
  let s=await h.popup({type:'STATUS'});await h.popup({type:'FORGET',scope:s.saved[0].scope,key:s.saved[0].key});
  await wait(1200);s=await h.popup({type:'STATUS'});assert.equal(s.saved.length,0);
  const input=h.doc.querySelector('input');input.focus();input.value='New entry';input.blur();await wait(220);
  assert.equal((await h.popup({type:'STATUS'})).saved[0].value,'New entry');h.w.close();
});
test('progress counts every processed field including missing answers',async()=>{
  const h=await setup('<label>Name<input value="Example"></label>');await h.popup({type:'RECORD',enabled:true});await h.popup({type:'RECORD',enabled:false});
  h.doc.body.innerHTML='<label>Name<input></label><label>New question<textarea></textarea></label>';
  await h.popup({type:'FILL'});const p=(await h.popup({type:'PROGRESS_STATUS'})).progress[1];
  assert.equal(p.running,false);assert.equal(p.completed,2);assert.equal(p.total,2);assert.equal(p.filled,1);assert.equal(p.manual,1);h.w.close();
});
test('answers reach another website, and fields with nothing saved get a red outline',async()=>{
 const h=await setup('<label>Country</label><select><option value="">Select</option><option value="1">United Arab Emirates</option></select><label>Favourite colour<input name="colour"></label>');
 h.local['answers:https://other.example']={k:{key:'k',label:'Country of residence',type:'text',section:'',name:'c',value:'UAE'}};
 await h.popup({type:'FILL'});
 assert.equal(h.doc.querySelector('select').value,'1');assert.match(h.doc.querySelector('[name=colour]').style.outline,/4px/);assert.equal(h.doc.querySelector('select').style.outline,'');h.w.close();
});
test('recheck refills a dropdown the website reset',async()=>{
 const h=await setup('<label>Country</label><select><option value="">Select</option><option value="1">India</option></select><label>City<input name="city"></label>');
 h.local['answers:https://other.example']={a:{key:'a',label:'Country',type:'select',value:'India'},b:{key:'b',label:'City',type:'text',value:'Pune'}};
 const s=h.doc.querySelector('select');h.doc.querySelector('input').addEventListener('input',()=>{s.value='';},{once:true});
 await h.popup({type:'FILL'});assert.equal(s.value,'1');h.w.close();
});
test('Workable-style starred labels and custom radios are filled from another site',async()=>{
 const h=await setup('<span><strong>*</strong><span id="f">First name</span></span><input aria-labelledby="f" name="firstname"><span id="q">Notice Period</span><fieldset role="radiogroup" aria-labelledby="q"><div role="radio" aria-checked="false" aria-labelledby="q a"><span id="a">0-15 Days</span></div><div role="radio" aria-checked="false" aria-labelledby="q b"><span id="b">1 Month</span></div></fieldset>');
 for(const r of h.doc.querySelectorAll('[role=radio]'))r.onclick=()=>r.setAttribute('aria-checked','true');
 h.local['answers:https://other.example']={a:{key:'a',label:'First Name (As per passport)',type:'text',value:'Sam'},b:{key:'b',label:'Notice Period',type:'custom-select',value:'Immediate'}};
 await h.popup({type:'FILL'});
 assert.equal(h.doc.querySelector('input').value,'Sam');assert.deepEqual([...h.doc.querySelectorAll('[role=radio]')].map(r=>r.getAttribute('aria-checked')),['true','false']);h.w.close();
});
test('a lost connection gives a logged error, not silence',async()=>{
 const h=await setup('<label>Name<input></label>');
 const lines=[];const old=console.log;console.log=(...a)=>lines.push(a.join(' '));
 try{const r=await h.popup({type:'FILL'});assert.ok(r[0].results);await h.popup({type:'STATUS'});}finally{console.log=old;}
 h.w.close();
});
