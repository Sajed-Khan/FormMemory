const test=require('node:test'),assert=require('node:assert/strict');const C=require('../core.js');
const f=(label,value,type='text',section='')=>{const r={label,value,type,section,name:label};r.key=C.key(r);return r;};
test('answers cross websites by meaning',()=>{
  const p=C.profile([f('Mobile Number','501','tel'),f('Country','UAE','select')]);
  assert.equal(C.lookup(f('Phone','','text'),{},p).value,'501');
  assert.equal(C.lookup(f('Country of residence','','custom-select'),{},p).value,'UAE');
  assert.ok(C.sameOption('UAE','United Arab Emirates'));
  assert.equal(C.lookup(f("Referee's email",'','email'),{},C.profile([f('Email','a@b.co','email')])),null);
});
test('radio answers need their question and the newest choice wins',()=>{
  const a={...f('Yes',true,'radio','Relocate?'),updatedAt:'2026-01-01'},b={...f('No',true,'radio','Relocate?'),updatedAt:'2026-02-01'};
  assert.deepEqual(Object.values(C.profile([a,b])).map(r=>r.label),['No']);
  assert.equal(C.sharedId(f('Yes',true,'radio')),'');
});
test('different wording matches, different places do not',()=>{
 const pick=(list,w)=>C.pick(list,x=>x,w);
 assert.equal(pick(['Republic of Czeck','Chad'],'Czeck'),'Republic of Czeck');
 assert.equal(pick(['Czechia'],'Czech Republic'),'Czechia');
 assert.equal(pick(['South Sudan'],'Sudan'),null);
 assert.equal(pick(['Democratic Republic of the Congo'],'Congo'),null);
 assert.equal(pick(['Nigeria'],'Niger'),null);
 assert.equal(pick(['Republic of the Congo','Congo'],'Congo'),'Congo');
});
test('label variations share a meaning',()=>{
 for(const l of ['Email','Email*','Email *','* Email','Email ID','EmailID','Email Address','E-mail address:','Enter your Email Id *','Candidate Email'])assert.equal(C.concept({label:l}),'email',l);
 for(const l of ['Mobile No.','Contact Number','Phone #'])assert.equal(C.concept({label:l}),'phone',l);
 for(const l of ["Referee's email",'Company Name','Emergency Contact Number','Alternate Email'])assert.equal(C.concept({label:l}),'',l);
});
