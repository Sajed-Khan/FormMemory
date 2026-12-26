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
