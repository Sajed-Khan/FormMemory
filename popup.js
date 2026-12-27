'use strict';
const $ = id => document.getElementById(id);
let tab, state, view = 'live', busy = false;
let progressTimer;
function paintProgress(progress=state?.progress||{}){
  const parts=Object.values(progress).filter(p=>Date.now()-p.at<300000);
  const running=parts.some(p=>p.running);
  if(parts.length){
    const sum=k=>parts.reduce((n,p)=>n+(p[k]||0),0),total=sum('total'),done=sum('completed');
    $('progressTitle').textContent=running?'Filling application':'Last fill completed';
    $('progressCount').textContent=`${done} / ${total}`;$('progress').value=total?100*done/total:0;
    $('progress').setAttribute('aria-label','Fill progress');
    $('progressDetail').textContent=running?(parts.find(p=>p.running)?.label||'Working…'):`${sum('filled')} filled · ${sum('manual')} missing or need attention · ${sum('skipped')} kept/skipped`;
  }else if(state){
    const fields=state.frames.flatMap(f=>f.fields).filter(f=>!f.blocked),saved=fields.filter(f=>f.saved!==undefined).length;
    $('progressTitle').textContent='Saved coverage for this page';$('progressCount').textContent=`${saved} / ${fields.length}`;
    $('progress').value=fields.length?100*saved/fields.length:0;$('progress').setAttribute('aria-label','Saved field coverage');
    $('progressDetail').textContent=state.recording?'Recording entries and files locally.':'Record missing fields once to increase coverage.';
  }
}
function jsonData(){return {version:3,extensionVersion:'1.4.0',exportedAt:new Date().toISOString(),recording:state.recording,fileContentsIncluded:false,lastFillProgress:state.progress||{},frameErrors:state.frames.map(f=>f.error).filter(Boolean),savedAnswers:state.saved,detectedFields:state.frames.flatMap(frame=>frame.fields.map(({value,saved,...f})=>({...f,scope:frame.scope,currentValue:f.blocked?'[excluded]':value,savedValue:saved})))};}
function startProgress(){clearInterval(progressTimer);progressTimer=setInterval(async()=>{try{paintProgress((await call('PROGRESS_STATUS')).progress);}catch{}},300);}
async function call(type, extra = {}) {
  const result = await chrome.runtime.sendMessage({type, tabId: tab.id, ...extra});
  if (result?.error) throw new Error(result.error);
  return result;
}
function notice(message, error = false) { $('notice').textContent = message; $('notice').classList.toggle('error', error); }
function node(tag, className, text) { const el = document.createElement(tag); if (className) el.className = className; if (text != null) el.textContent = text; return el; }
function displayValue(card, value, f) {
  if (typeof value === 'boolean') { card.append(node('div','value',value ? '✓ Yes / checked' : 'No / unchecked')); return; }
  if (/select/.test(f.type) && f.options?.length) {
    const select = node('select','value'); select.disabled = true; select.setAttribute('aria-label', f.label + ' saved selection');
    select.multiple = Array.isArray(value);
    const values = Array.isArray(value) ? value : [value];
    for (const label of [...new Set([...f.options, ...values])]) { const opt = node('option','',label); opt.selected = values.includes(label); select.append(opt); }
    card.append(select);
  } else {
    const shown = Array.isArray(value) ? value.join('\n') : String(value ?? '');
    const el = node(shown.length > 90 || f.type === 'textarea' || f.type === 'rich-text' ? 'textarea' : 'input','value');
    el.readOnly = true; el.value = shown; el.placeholder = 'Not saved yet'; el.setAttribute('aria-label',f.label + ' value'); card.append(el);
  }
}
function render() {
  $('mode').textContent = state.recording ? 'Recording' : 'Paused'; $('mode').classList.toggle('on',state.recording);
  $('record').textContent = state.recording ? 'Pause recording' : 'Start recording'; $('record').classList.toggle('recording',state.recording);
  const live = state.frames.flatMap(frame => frame.fields.map(f => ({...f,scope:frame.scope})));
  $('liveCount').textContent = live.length; $('savedCount').textContent = state.saved.length;
  $('enableArea').hidden = state.frames.length > 0;
  $('liveTab').classList.toggle('selected',view === 'live'); $('savedTab').classList.toggle('selected',view === 'saved');
  $('jsonTab').classList.toggle('selected',view==='json');$('jsonPanel').hidden=view!=='json';$('fields').hidden=view==='json';$('search').parentElement.hidden=view==='json';
  if(view==='json')$('jsonView').textContent=JSON.stringify(jsonData(),null,2);
  paintProgress();
  $('fields').replaceChildren();
  const query = $('search').value.toLowerCase();
  const list = (view === 'live' ? live : state.saved).filter(f => [f.label,f.type,JSON.stringify(view === 'live' ? f.saved : f.value)].join(' ').toLowerCase().includes(query));
  if (!list.length) $('fields').append(node('p','empty',view === 'saved' ? 'No saved answers yet. Record your first application on the website.' : 'No matching fields on this page. Navigate to the form and refresh.'));
  for (const f of list) {
    const card = node('article','card'); const top = node('div','card-top'); top.append(node('strong','',f.label + (f.required ? ' *' : '')),node('span','type',f.type)); card.append(top);
    const saved = view === 'saved' ? f.value : f.saved;
    if(f.labelSource)card.append(node('div','source','Identified by '+f.labelSource));
    if (f.section) card.append(node('div','meta',f.section));
    if (f.blocked) card.append(node('div','note warn',f.blocked));
    else if (f.type === 'file') {
      for(const file of f.files||[])card.append(node('div','filemeta',`${file.name} · ${(file.size/1024).toFixed(1)} KB · saved locally`));
      if(!f.files?.length)card.append(node('div','note','Choose this file on the website with recording on to save it locally.'));
      if(f.result)card.append(node('div','note',f.result.detail));
      if(saved!==undefined){const forget=node('button','','Forget file');forget.onclick=()=>run(async()=>{await call('FORGET',{scope:f.scope,key:f.savedKey||f.key});await refresh();});card.append(forget);}
    }
    else {
      card.append(node('div','meta',saved === undefined ? 'On website · not saved' : 'Saved answer'));
      displayValue(card,saved === undefined ? f.value : saved,f);
      if (view === 'live' && saved !== undefined && !FormMemoryCore.same(saved,f.value)) card.append(node('div','note',`On website: ${FormMemoryCore.empty(f.value) ? 'empty' : typeof f.value === 'boolean' ? (f.value ? 'checked' : 'unchecked') : Array.isArray(f.value) ? f.value.join(', ') : f.value}`));
      if (f.ambiguous) card.append(node('div','note warn','Ambiguous label — not recorded or filled.'));
      if (f.result) card.append(node('div','note ' + (f.result.status === 'filled' ? 'good' : 'warn'),f.result.detail));
      if (f.updatedAt) card.append(node('div','meta','Saved ' + new Date(f.updatedAt).toLocaleString()));
      if (saved !== undefined) {
        const actions = node('div','row-actions');
        if (view === 'live') { const fill = node('button','','Fill field'); fill.onclick = () => run(async () => { await call('FILL',{key:f.key,overwrite:$('overwrite').checked}); await refresh(); notice('Field processed. Review its status below.'); }); actions.append(fill); }
        const forget = node('button','','Forget'); forget.onclick = () => run(async () => { await call('FORGET',{scope:f.scope,key:f.savedKey||f.key}); await refresh(); notice('Saved answer removed. Recording can learn a new entry.'); }); actions.append(forget); card.append(actions);
      }
    }
    $('fields').append(card);
  }
}
async function refresh() {
  state = await call('STATUS'); render();
  const errors = state.frames.map(f=>f.error).filter(Boolean);
  if (errors.length) notice(errors.join(' · '),true);
}
async function run(fn) {
  if (busy) return; busy = true; for (const b of document.querySelectorAll('button')) b.disabled = true;
  try { await fn(); } catch (e) { notice(e.message,true); }
  finally { busy = false; for (const b of document.querySelectorAll('button')) b.disabled = false; }
}
$('record').onclick = () => run(async () => { await call('RECORD',{enabled:!state.recording}); await refresh(); notice(state.recording ? 'Recording this tab. Complete each page normally; close this popup to type.' : 'Paused. Your saved answers are kept.'); });
$('fill').onclick = () => run(async () => {
  startProgress();
  notice('Filling saved answers. Keep this application tab open…');
  const replies = await call('FILL',{overwrite:$('overwrite').checked}); await refresh();
  const results = replies.flatMap(r=>r?.results || []);
  const errors=replies.filter(r=>r?.error).map(r=>r.error);
  notice(errors.length ? errors.join(' · ') : results.length ? `${results.filter(r=>r.status === 'filled').length} filled · ${results.filter(r=>['manual','unsaved'].includes(r.status)).length} missing or need attention. Review the fields below.` : 'No saved answers matched this page yet. Record your entries first.',errors.length>0);
});
$('backup').onclick = () => chrome.tabs.create({url: chrome.runtime.getURL('data.html')});
$('refresh').onclick = () => run(async()=>{await refresh();notice('Fields refreshed.');});
$('liveTab').onclick = () => {view='live';render();}; $('savedTab').onclick = () => {view='saved';render();}; $('jsonTab').onclick=()=>{view='json';render();};$('search').oninput = () => render();
$('downloadJson').onclick=()=>{const blob=new Blob([JSON.stringify(jsonData(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='FormMemory-saved-answers.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('enable').onclick = async () => {
  try {
    const u = new URL(tab.url); if (!['https:','http:'].includes(u.protocol)) throw new Error('Open a website first.');
    const granted = await chrome.permissions.request({origins:[`${u.protocol}//${u.hostname}/*`]});
    if (!granted) return notice('Website access was not granted.',true);
    await run(async()=>{await call('ENABLE');await refresh();notice('Website enabled. Start recording when ready.');});
  } catch(e) {notice(e.message,true);}
};
(async()=>{try{[tab]=await chrome.tabs.query({active:true,currentWindow:true});await refresh();startProgress();notice(state.recording ? 'Recording is on for this tab. Continue filling the website.' : 'Start recording before entering your first answers.');}catch(e){notice(e.message,true);}})();
