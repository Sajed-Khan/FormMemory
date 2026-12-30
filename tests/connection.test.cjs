const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');const C=require('../core.js');
test('popup reconnects a page with missing scripts',async()=>{
 const session={},local={};let handler,loaded=false;const printed=[];
 const area=d=>({get:async k=>k===null?structuredClone(d):{[k]:d[k]},set:async p=>Object.assign(d,structuredClone(p)),remove:async k=>delete d[k],setAccessLevel:async()=>{}});
 const sender={tab:{id:1,url:'https://a.com/x'},url:'https://a.com/x',frameId:0,documentId:'d'};
 const call=(m,s)=>new Promise(r=>handler(m,s,r));
 const chrome={storage:{local:area(local),session:area(session)},runtime:{getURL:()=>'chrome-extension://t/',onMessage:{addListener:f=>handler=f}},
  tabs:{get:async()=>({url:sender.tab.url}),onRemoved:{addListener(){}},sendMessage:async()=>({fields:[]})},
  scripting:{executeScript:async({files,args,func})=>{if(files){loaded=true;return [];}if(args){printed.push(...args[0]);return [];}if(loaded)await call({type:'HELLO'},sender);return [{frameId:0,result:{loaded,connected:loaded}}];}}};
 vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','background.js'),'utf8'),{chrome,FormMemoryCore:C,FormMemoryFiles:{},importScripts(){},URL,console:{log(){}}});
 const r=await call({type:'STATUS',tabId:1},{url:'chrome-extension://t/popup.html'});
 assert.equal(r.frames.length,1);assert.ok(printed.some(l=>/missing/.test(l[1])));
});
