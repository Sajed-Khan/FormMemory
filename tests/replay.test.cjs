const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const C=require('../core.js');
test('keyboard fallback opens a select whose click handler does not open it',async()=>{
 const {w,d,F}=setup('<label>Period</label><mat-select id="s"><span class="mat-select-value-text"></span></mat-select><div id="s-panel" role="listbox" hidden><div role="option">Monthly</div></div>');
 const el=d.querySelector('mat-select'),panel=d.querySelector('[role=listbox]');el.onkeydown=e=>{if(e.key==='ArrowDown')panel.hidden=false};panel.firstChild.onclick=()=>{el.querySelector('span').textContent='Monthly';panel.hidden=true};
 assert.equal((await F.fill(el,{value:'Monthly'},true)).status,'filled');w.close();
});
test('virtual list scrolls to an exact option without choosing a partial match',async()=>{
 const {w,d,F}=setup('<label>Country</label><mat-select id="s"><span class="mat-select-value-text"></span></mat-select><div id="s-panel" role="listbox" hidden><cdk-virtual-scroll-viewport><div role="option">Example North</div></cdk-virtual-scroll-viewport></div>');
 const el=d.querySelector('mat-select'),panel=d.querySelector('[role=listbox]'),viewport=d.querySelector('cdk-virtual-scroll-viewport');
 Object.defineProperties(viewport,{scrollHeight:{value:500},clientHeight:{value:200}});el.onclick=()=>panel.hidden=false;
 viewport.onscroll=()=>{if(viewport.scrollTop>=180){viewport.firstChild.textContent='Example South';viewport.firstChild.onclick=()=>{el.querySelector('span').textContent='Example South';panel.hidden=true};}};
 assert.equal((await F.fill(el,{value:'Example South'},true)).status,'filled');w.close();
});
function setup(html){const dom=new JSDOM(html,{runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window;w.HTMLElement.prototype.getClientRects=function(){return this.hidden?[]:[{}]};for(const f of ['core.js','fields.js'])w.eval(fs.readFileSync(path.join(__dirname,'..',f),'utf8'));return {w,d:w.document,F:w.FormMemoryFields};}
test('compound salary question keeps currency, period and amount distinct',()=>{
 const {w,F}=setup('<div>Current Salary *</div><div class="control-field"><div><label>Current Salary Currency</label><mat-select></mat-select></div><div><label>Current Salary Period</label><mat-select></mat-select></div><div><label>Current Salary</label><input type="number"></div></div>');
 const fields=F.scan();assert.deepEqual(Array.from(fields,x=>x.data.label),['Current Salary Currency','Current Salary Period','Current Salary']);assert.ok(fields.every(x=>!x.data.ambiguous));w.close();
});
test('generic Choose Date label uses the actual question',()=>{const {w,F}=setup('<div>Expiry date</div><div class="control-field"><label>Choose Date<input class="mat-datepicker-input"></label></div>');assert.equal(F.scan()[0].data.label,'Expiry date');w.close();});
test('upload Preview action cannot rename resume identity',()=>{const {w,F}=setup('<div><span>Preview</span><input type="file" accept=".pdf"></div>');assert.equal(F.scan()[0].data.label,'Resume / attachment');w.close();});
test('old generated radio group names migrate within their own question only',()=>{
 const a={label:'Yes',type:'radio',section:'Can relocate?',name:'mat-radio-group-1|Yes',value:true};a.key=C.key(a);
 const f={...a,name:'mat-radio-group-44|Yes'};f.key=C.key(f);const other={...f,section:'Own a vehicle?'};other.key=C.key(other);
 assert.equal(C.match(f,{[a.key]:a},[f,other]),a);assert.equal(C.match(other,{[a.key]:a},[f,other]),null);
});
test('searchable Angular panel finds option even when aria-controls points to a search input',async()=>{
 const {w,d,F}=setup('<label>Currency</label><mat-select aria-controls="search"><span class="mat-select-trigger"><span class="mat-select-value-text"></span></span></mat-select><div class="mat-select-panel" hidden><input id="search"></div>');
 const el=d.querySelector('mat-select'),panel=d.querySelector('.mat-select-panel'),search=d.querySelector('input');
 el.querySelector('.mat-select-trigger').onclick=()=>panel.hidden=false;
 search.oninput=()=>{const o=d.createElement('mat-option');o.textContent='USD (United States dollar)';o.onclick=()=>{el.querySelector('.mat-select-value-text').textContent=o.textContent;panel.hidden=true};panel.append(o);};
 assert.equal((await F.fill(el,{value:'USD (United States dollar)'},true)).status,'filled');w.close();
});
test('dropdown waits for delayed application model update',async()=>{
 const {w,d,F}=setup('<label>Period</label><mat-select id="s"><span class="mat-select-trigger"><span class="mat-select-value-text"></span></span></mat-select><div id="s-panel" role="listbox" hidden><div role="option">Monthly</div></div>');
 const el=d.querySelector('mat-select'),panel=d.querySelector('[role=listbox]');el.querySelector('.mat-select-trigger').onclick=()=>panel.hidden=false;panel.firstChild.onclick=()=>{panel.hidden=true;w.setTimeout(()=>el.querySelector('span span').textContent='Monthly',500);};
 assert.equal((await F.fill(el,{value:'Monthly'},true)).status,'filled');w.close();
});
test('selection verifies replacement control instead of detached host',async()=>{
 const {w,d,F}=setup('<label>Period</label><mat-select id="s"><span class="mat-select-trigger"><span class="mat-select-value-text"></span></span></mat-select><div id="s-panel" role="listbox" hidden><div role="option">Monthly</div></div>');
 const el=d.querySelector('mat-select'),panel=d.querySelector('[role=listbox]');el.querySelector('.mat-select-trigger').onclick=()=>panel.hidden=false;panel.firstChild.onclick=()=>{const clone=el.cloneNode(true);clone.querySelector('span span').textContent='Monthly';el.replaceWith(clone);panel.hidden=true;};
 assert.equal((await F.fill(el,{value:'Monthly'},true)).status,'filled');w.close();
});
test('opens a dropdown that only reacts to mousedown, and logs no answer values',async()=>{
 const {w,d,F}=setup('<label>Period</label><div role="combobox" id="c"><span></span></div><div role="listbox" hidden><div role="option">Monthly</div></div>');
 const lines=[];w.console.log=(...a)=>lines.push(a.join(' '));
 const el=d.querySelector('#c'),panel=d.querySelector('[role=listbox]');el.addEventListener('mousedown',()=>panel.hidden=false);panel.firstChild.onclick=()=>{el.textContent='Monthly';panel.hidden=true};
 assert.equal((await F.fill(el,{value:'Monthly'},true)).status,'filled');assert.ok(lines.some(l=>l.includes('[Info]')));assert.ok(!lines.join().includes('Monthly'));w.close();
});
test('suggestion box that only answers a city search still gets the full location',async()=>{
 const {w,d,F}=setup('<label>Current Location</label><input role="combobox" aria-haspopup="true" id="a"><div role="listbox" hidden></div>');
 const el=d.querySelector('#a'),panel=d.querySelector('[role=listbox]'),full='Dubai, Dubai, United Arab Emirates';
 el.addEventListener('input',()=>{panel.innerHTML='';panel.hidden=el.value!=='Dubai';if(!panel.hidden){const o=d.createElement('div');o.setAttribute('role','option');o.textContent=full;o.onclick=()=>{el.value=full;panel.hidden=true};panel.append(o);}});
 assert.equal((await F.fill(el,{value:full,optionLabel:full},true)).status,'filled');assert.equal(el.value,full);w.close();
});
test('slow searchable list with different wording is waited for',async()=>{
 const {w,d,F}=setup('<label>Country</label><input role="combobox" aria-haspopup="true" id="a"><div role="listbox" hidden></div>');
 const el=d.querySelector('#a'),panel=d.querySelector('[role=listbox]');let timer;
 el.addEventListener('input',()=>{clearTimeout(timer);panel.hidden=true;panel.innerHTML='';if(el.value==='Czeck')timer=setTimeout(()=>{panel.hidden=false;const o=d.createElement('div');o.setAttribute('role','option');o.textContent='Republic of Czeck';o.onclick=()=>{el.value=o.textContent;panel.hidden=true};panel.append(o);},4000);});
 assert.equal((await F.fill(el,{value:'Czeck'},true)).status,'filled');assert.equal(el.value,'Republic of Czeck');w.close();
});
