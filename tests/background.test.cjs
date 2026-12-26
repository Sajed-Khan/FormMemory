const test=require('node:test');const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');const path=require('node:path');
const C=require('../core.js');
function worker(local={},session={}) {
  const fileData=new Map();const FormMemoryFiles={get:async(s,k)=>fileData.get(s+k),put:async(s,k,f)=>fileData.set(s+k,structuredClone(f)),remove:async(s,k)=>fileData.delete(s+k)};
  let handler;const area=data=>({get:async key=>key===null?structuredClone(data):({[key]:data[key]}),set:async patch=>Object.assign(data,JSON.parse(JSON.stringify(patch))),remove:async key=>{delete data[key]},setAccessLevel:async()=>{}});
  const chrome={storage:{local:area(local),session:area(session)},runtime:{getURL:()=> 'chrome-extension://test/',onMessage:{addListener:fn=>handler=fn}},tabs:{onRemoved:{addListener(){}},sendMessage:async()=>({scope:'dicetek.talentrecruit.com',fields:[]})}};
  const context=vm.createContext({chrome,FormMemoryCore:C,FormMemoryFiles,importScripts(){},URL,console});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../background.js'),'utf8'),context);
  return {local,session,fileData,chrome,send:(message,sender)=>new Promise(resolve=>handler(message,sender,resolve))};
}
const sender={tab:{id:1,url:'https://dicetek.talentrecruit.com/career-page/apply/job'},url:'https://appcareer.talentrecruit.com/career-page?sortName=dicetek',frameId:1,documentId:'doc'};
const popup={url:'chrome-extension://test/popup.html'};
test('stale iframe documents are pruned without hiding successful fill replies',async()=>{
 const w=worker();await w.send({type:'HELLO'},sender);await w.send({type:'HELLO'},{...sender,frameId:2,documentId:'live'});
 w.chrome.tabs.sendMessage=async(id,m,target)=>{if(target.documentId==='doc')throw new Error('Receiving end does not exist');return {ok:true,results:[{status:'filled'}]};};
 const replies=await w.send({type:'FILL',tabId:1},popup);assert.equal(replies.length,1);assert.equal(replies[0].ok,true);assert.equal(w.session['tab:1'].frames[1],undefined);assert.equal(w.session['tab:1'].frames[2].documentId,'live');
});
test('missing all frame connections gives one actionable error',async()=>{
 const w=worker();await w.send({type:'HELLO'},sender);w.chrome.tabs.sendMessage=async()=>{throw new Error('gone');};
 const replies=await w.send({type:'FILL',tabId:1},popup);assert.equal(replies.length,1);assert.match(replies[0].error,/Refresh the application tab/);
});
function field(label,value) {const f={label,value,name:label,type:'text',section:''};f.key=C.key(f);return f;}
test('recording is opt-in and answers persist through worker restart', async()=>{
  let w=worker();let r=await w.send({type:'HELLO'},sender);assert.equal(r.recording,false);
  assert.equal((await w.send({type:'SAVE',fields:[field('First name','Example')]},sender)).saved,0);
  await w.send({type:'RECORD',tabId:1,enabled:true},popup);
  assert.equal((await w.send({type:'SAVE',fields:[field('First name','Example')]},sender)).saved,1);
  w=worker(w.local,w.session);r=await w.send({type:'HELLO'},sender);assert.equal(Object.values(r.answers)[0].value,'Example');assert.equal(r.recording,true);
});
test('parallel saves merge, OTP cannot cross the persistence boundary, tab modes are separate',async()=>{
  const w=worker();await w.send({type:'HELLO'},sender);await w.send({type:'RECORD',tabId:1,enabled:true},popup);
  await Promise.all(Array.from({length:20},(_,i)=>w.send({type:'SAVE',fields:[field('Question '+i,String(i))]},sender)));
  await w.send({type:'SAVE',fields:[field('OTP','123456')]},sender);
  const r=await w.send({type:'HELLO'},sender);assert.equal(Object.keys(r.answers).length,20);
  assert.equal((await w.send({type:'HELLO'},{...sender,tab:{...sender.tab,id:2}})).recording,false);
});
test('new document on later step keeps recording; forgetting removes stored answer',async()=>{
  const w=worker();await w.send({type:'HELLO'},sender);await w.send({type:'RECORD',tabId:1,enabled:true},popup);
  const f=field('Notice period','30 days');await w.send({type:'SAVE',fields:[f]},sender);
  assert.equal((await w.send({type:'HELLO'},{...sender,documentId:'next-page'})).recording,true);
  await w.send({type:'FORGET',tabId:1,scope:'dicetek.talentrecruit.com',key:f.key},popup);
  assert.equal(Object.keys((await w.send({type:'HELLO'},sender)).answers).length,0);
});
test('file bytes are separate from answer JSON and forgetting deletes both',async()=>{
  const w=worker();await w.send({type:'HELLO'},sender);
  const f={label:'Resume',type:'file',name:'',value:'cv.txt'};f.key=C.key(f);
  const files=[{name:'cv.txt',type:'text/plain',size:2,lastModified:1,data:'data:text/plain;base64,Y3Y='}];
  assert.equal((await w.send({type:'SAVE_FILES',field:f,files},sender)).saved,0);
  await w.send({type:'RECORD',tabId:1,enabled:true},popup);
  assert.equal((await w.send({type:'SAVE_FILES',field:f,files},sender)).saved,1);
  const r=await w.send({type:'HELLO'},sender);assert.equal(r.answers[f.key].files[0].name,'cv.txt');assert.equal(JSON.stringify(r.answers).includes('base64'),false);
  assert.equal((await w.send({type:'GET_FILES',key:f.key},sender)).files[0].data,files[0].data);
  assert.equal((await w.send({type:'GET_FILES',key:f.key},{...sender,url:'https://other.example.com/',tab:{...sender.tab,url:'https://other.example.com/'}})).files.length,0);
  await w.send({type:'FORGET',tabId:1,scope:'dicetek.talentrecruit.com',key:f.key},popup);assert.equal(w.fileData.size,0);assert.equal(Object.keys(w.local['answers:dicetek.talentrecruit.com']).length,0);
});
test('oversized files are rejected and progress remains available after popup reopen',async()=>{
  const w=worker();await w.send({type:'HELLO'},sender);await w.send({type:'RECORD',tabId:1,enabled:true},popup);
  const f={label:'Resume',type:'file',name:'',value:'cv.txt'};f.key=C.key(f);
  assert.match((await w.send({type:'SAVE_FILES',field:f,files:[{name:'cv.txt',size:11*1024*1024,data:'data:text/plain;base64,Y3Y='}]},sender)).error,/10 MB/);
  await w.send({type:'PROGRESS',progress:{running:true,total:10,completed:4,filled:3,manual:1}},sender);
  const r=await w.send({type:'PROGRESS_STATUS',tabId:1},popup);assert.equal(r.progress[1].completed,4);assert.equal(r.progress[1].total,10);
});
