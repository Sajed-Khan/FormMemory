const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const {JSDOM}=require('jsdom');
function setup(html) {
  const dom=new JSDOM(html,{url:'https://appcareer.talentrecruit.com/career-page?sortName=dicetek',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window;w.HTMLElement.prototype.getClientRects=function(){return this.hidden||this.style.display==='none'?[]:[{width:100,height:30}]};
  for(const file of ['core.js','fields.js'])w.eval(fs.readFileSync(path.join(__dirname,'..',file),'utf8'));
  return {w,doc:w.document,F:w.FormMemoryFields,C:w.FormMemoryCore};
}
test('TalentRecruit sibling labels identify all first-step control types',()=>{
  const {F,w}=setup(`<div><mat-label>First Name (As per passport) *</mat-label><input formcontrolname="firstname" id="mat-input-0"></div><div><mat-label>Current Salary Currency *</mat-label><mat-select formcontrolname="currencycode1" role="combobox" id="mat-select-4" class="mat-select-empty"><span>Select none</span></mat-select></div><div><mat-label>Expected Salary *</mat-label><input formcontrolname="expectedannualsalary" type="number"></div><div><mat-label>Current Location *</mat-label><input role="combobox" formcontrolname="currentlocation"></div><div class="iti"><div class="iti__selected-flag"><div class="iti__flag iti__ae"></div><div class="selected-dial-code">+971</div></div><input type="tel" placeholder="050 1234567"></div><div><input type="file" accept=".pdf"></div>`);
  const list=F.scan().map(f=>f.data);
  assert.equal(list.length,7);assert.equal(list[0].label,'First Name (As per passport)');assert.equal(list[1].type,'custom-select');assert.equal(list[1].value,'');assert.equal(list[3].type,'autocomplete');assert.equal(list[4].value,'ae|+971');assert.equal(list[5].label,'Mobile');assert.equal(list[6].type,'file');w.close();
});
test('dropdown search inputs and hidden controls are excluded; duplicate labels are ambiguous',()=>{
  const {F,w}=setup(`<div role="listbox"><input aria-label="dropdown search"></div><input type="hidden" name="token"><div><label>Name</label><input></div><div><label>Name</label><input></div>`);
  assert.equal(F.scan().length,2);assert.ok(F.scan().every(f=>f.data.ambiguous));w.close();
});
test('OTP values never appear in snapshots and cannot be filled',async()=>{
  const {F,doc,w}=setup('<label for="code">Email verification code</label><input id="code" value="654321"><input type="password" value="secret">');
  assert.ok(F.scan().every(f=>f.data.value===''&&f.data.blocked));
  const r=await F.fill(doc.querySelector('input'),{value:'000000'},true);assert.equal(r.status,'manual');assert.equal(doc.querySelector('input').value,'654321');w.close();
});
test('unlabelled split OTP controls are blocked by nearby challenge text',()=>{
  const {F,w}=setup('<div><p>Enter the OTP from your email</p><input id="digit1" maxlength="1" value="1"><input id="digit2" maxlength="1" value="2"></div>');
  assert.ok(F.scan().every(f=>f.data.blocked && f.data.value===''));w.close();
});
test('native inputs dispatch framework events; existing values are preserved',async()=>{
  const {F,doc,w}=setup('<label for="name">First name</label><input id="name">');const el=doc.querySelector('input');let events=[];
  for(const type of ['input','change','blur'])el.addEventListener(type,()=>events.push(type));
  assert.equal((await F.fill(el,{value:'Example'},false)).status,'filled');assert.deepEqual(events,['input','change','blur']);
  assert.equal((await F.fill(el,{value:'Different'},false)).status,'skipped');assert.equal(el.value,'Example');w.close();
});
test('native selects map by option text and never guess unavailable options',async()=>{
  const {F,doc,w}=setup('<label for="country">Country</label><select id="country"><option value="">Select none</option><option value="99">United Arab Emirates</option></select>');const el=doc.querySelector('select');
  assert.equal((await F.fill(el,{value:'United Arab Emirates'},false)).status,'filled');assert.equal(el.value,'99');
  assert.equal((await F.fill(el,{value:'Missing'},true)).status,'manual');assert.equal(el.value,'99');w.close();
});
test('native multiselect and checkbox preserve arrays and booleans',async()=>{
  const {F,doc,w}=setup('<label for="s">Skills</label><select id="s" multiple><option>A, B</option><option>C</option></select><label for="c">Relocate</label><input type="checkbox" id="c">');
  assert.equal((await F.fill(doc.querySelector('select'),{value:['A, B','C']},true)).status,'filled');
  assert.equal((await F.fill(doc.querySelector('input'),{value:true},false)).status,'filled');assert.equal(doc.querySelector('input').checked,true);w.close();
});
test('Angular dropdown opens its linked panel and selects exact option',async()=>{
  const {F,doc,w}=setup('<div><mat-label>Current Country</mat-label><mat-select id="mat-select-2" role="combobox" class="mat-select-empty"><span class="mat-select-value-text">Select none</span></mat-select></div><div id="mat-select-2-panel" role="listbox" hidden><div role="option">United Arab Emirates</div><div role="option">United States</div></div>');
  const el=doc.querySelector('mat-select'),p=doc.querySelector('[role=listbox]');el.onclick=()=>p.hidden=false;
  p.firstElementChild.onclick=()=>{el.classList.remove('mat-select-empty');el.firstElementChild.textContent='United Arab Emirates';p.hidden=true;};
  assert.equal((await F.fill(el,{value:'United Arab Emirates'},false)).status,'filled');w.close();
});
test('autocomplete commits the exact suggestion instead of leaving uncommitted text',async()=>{
  const {F,doc,w}=setup('<label for="city">Current Location</label><input id="city" role="combobox" aria-controls="places"><div id="places" role="listbox" hidden><div role="option">Dubai, United Arab Emirates</div></div>');
  const el=doc.querySelector('input'),p=doc.querySelector('[role=listbox]');let selected=false;
  el.addEventListener('input',()=>{p.hidden=false});p.firstElementChild.onclick=()=>{selected=true;el.value=p.firstElementChild.textContent;p.hidden=true};
  assert.equal((await F.fill(el,{value:'Dubai, United Arab Emirates'},false)).status,'filled');assert.equal(selected,true);w.close();
});
test('new questionnaire fields are discovered after DOM replacement; navigation buttons are not fields',()=>{
  const {F,doc,w}=setup('<label>First Name<input></label><button>Next</button>');assert.equal(F.scan().length,1);
  doc.body.innerHTML='<label>Notice period<textarea></textarea></label><label>Experience<input type="number"></label><button>Back to Jobs</button><button>Next</button>';
  assert.deepEqual(Array.from(F.scan(),f=>f.data.type),['textarea','number']);w.close();
});
test('phone country replaces default only while number is empty and uses ISO rather than shared dial code',async()=>{
  const {F,doc,w}=setup('<div class="iti"><div class="iti__selected-flag"><div class="iti__flag iti__in"></div><div class="selected-dial-code">+91</div></div><input type="tel"><ul><li class="iti__country"><div class="iti__flag iti__ae"></div></li></ul></div>');
  w.CSS={escape:s=>s};const el=doc.querySelector('.iti__selected-flag');doc.querySelector('li').onclick=()=>{el.firstElementChild.className='iti__flag iti__ae';el.lastElementChild.textContent='+971'};
  assert.equal((await F.fill(el,{value:'ae|+971'},false)).status,'filled');doc.querySelector('input').value='501234567';
  assert.equal((await F.fill(el,{value:'in|+91'},false)).status,'skipped');w.close();
});
test('custom multiselect preserves commas within a selected option',async()=>{
  const {F,doc,w}=setup('<div><mat-label>Skills</mat-label><mat-select id="skills" multiple role="combobox" class="mat-select-empty"></mat-select></div><div id="skills-panel" role="listbox" hidden><div role="option" aria-selected="false">A, B</div><div role="option" aria-selected="true">C</div></div>');
  const el=doc.querySelector('mat-select'),p=doc.querySelector('[role=listbox]');el.onclick=()=>p.hidden=false;for(const o of p.children)o.onclick=()=>o.setAttribute('aria-selected',String(o.getAttribute('aria-selected')!=='true'));
  assert.equal((await F.fill(el,{value:['A, B']},true)).status,'filled');assert.equal(p.children[0].getAttribute('aria-selected'),'true');assert.equal(p.children[1].getAttribute('aria-selected'),'false');w.close();
});
