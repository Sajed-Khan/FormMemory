const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core.js');
test('scopes isolate other TalentRecruit clients and survive job link changes', () => {
  assert.equal(C.scope('https://appcareer.talentrecruit.com/career-page?sortName=dicetek&jobid=123'), 'dicetek.talentrecruit.com');
  assert.equal(C.scope('https://appcareer.talentrecruit.com/career-page?sortName=other'), 'https://appcareer.talentrecruit.com/other');
  assert.notEqual(C.scope('https://jobs.example.com/a'), C.scope('https://different.example.com/a'));
});
test('field keys ignore Angular IDs but separate current/expected salary and fieldsets', () => {
  const a = {label:'Current Salary',type:'number',name:'currentannualsalary',id:'mat-input-1'};
  assert.equal(C.key(a),C.key({...a,id:'mat-input-99'}));
  assert.notEqual(C.key(a),C.key({...a,label:'Expected Salary'}));
  assert.notEqual(C.key(a),C.key({...a,section:'Previous employment'}));
});
test('authentication and consent are excluded by label, name, autocomplete and context', () => {
  for(const field of [{label:'OTP'},{name:'otp1'},{name:'verificationCode'},{autocomplete:'one-time-code'},{type:'password'},{label:'Code'},{context:'OTP verification'},{label:'I agree to privacy policy'},{autocomplete:'cc-number'}]) assert.ok(C.blocked(field),JSON.stringify(field));
  for(const field of [{label:'Current Salary'},{label:'Postal Code'},{label:'Mobile — country code'},{label:'Email'}]) assert.equal(C.blocked(field),'');
});
test('empty, placeholder, upload and ambiguous values are never learned', () => {
  const f = {label:'Country',type:'select',value:'United Arab Emirates'};
  assert.equal(C.canSave(f),true);
  for(const patch of [{value:''},{value:[]},{value:'Select None'},{type:'file'},{ambiguous:true},{label:'OTP'}]) assert.equal(C.canSave({...f,...patch}),false);
  assert.equal(C.canSave({label:'Relocate',type:'checkbox',value:false}),true);
  assert.equal(C.canSave({label:'Salary',type:'number',value:'0'}),true);
});
test('worker validator rejects malformed and oversized values', () => {
  const field={label:'Name',type:'text',name:'name',value:'Example'};field.key=C.key(field);
  assert.ok(C.validateRecord(field));
  assert.ok(!C.validateRecord({...field,value:{data:'bad'}}));
  assert.ok(!C.validateRecord({...field,value:'x'.repeat(21000)}));
  assert.ok(!C.validateRecord({...field,label:'OTP'}));
});
