importScripts('core.js','assets.js');
const C = FormMemoryCore;
const ready = chrome.storage.local.setAccessLevel({accessLevel: 'TRUSTED_CONTEXTS'});
let writes = Promise.resolve();
function serial(fn) { const task = writes.then(fn); writes = task.catch(() => {}); return task; }
const tabKey = id => `tab:${id}`;
async function tabState(id) { return (await chrome.storage.session.get(tabKey(id)))[tabKey(id)] || {recording: false, frames: {}}; }
async function setTab(id, state) { await chrome.storage.session.set({[tabKey(id)]: state}); }
async function records(scope) { return (await chrome.storage.local.get(`answers:${scope}`))[`answers:${scope}`] || {}; }
async function allRecords() {
  const all = await chrome.storage.local.get(null), out = [];
  for (const [name, set] of Object.entries(all)) if (name.startsWith('answers:')) for (const record of Object.values(set)) out.push({...record, scope: name.slice(8)});
  return out;
}
// Connection log: printed in the service worker console and copied into the application tab's console.
const trail = [];
function note(level, message, details) { C.log(level, message, details); trail.push([level, message, details === undefined ? '' : JSON.stringify(details)]); if (trail.length > 60) trail.shift(); }
function printLines(lines) {
  const colors = {Error: '#ff4d4f', Warn: '#ffa940', OK: '#52c41a', Info: '#40a9ff'};
  for (const [level, message, details] of lines) console.log(`%c[${level}]%c [FormMemory] ${message} ${details}`, `color:${colors[level]};font-weight:bold`, 'color:inherit');
}
async function showTrail(tabId) {
  const lines = trail.splice(0);
  try { await chrome.scripting?.executeScript({target: {tabId}, func: printLines, args: [lines]}); }
  catch (e) { C.log('Error', 'This page does not allow extensions: ' + e.message); }
}
// Ask every frame to register again, adding the scripts where they are missing.
async function connect(tabId) {
  if (!chrome.scripting) return;
  const ping = async () => {
    if (!globalThis.__formMemoryConnect) return {loaded: false, page: location.origin + location.pathname};
    try { await globalThis.__formMemoryConnect(); return {loaded: true, connected: true, page: location.origin + location.pathname}; }
    catch (e) { return {loaded: true, connected: false, error: e.message, page: location.origin + location.pathname}; }
  };
  try {
    // Top frame first: a new page there clears the old frame list.
    for (const target of [{tabId}, {tabId, allFrames: true}]) {
      let frames = await chrome.scripting.executeScript({target, func: ping});
      const missing = frames.filter(f => f.result && !f.result.loaded).map(f => f.frameId);
      if (missing.length) {
        note('Warn', 'Scripts were missing; adding them now', {frames: missing.length});
        await chrome.scripting.executeScript({target: {tabId, frameIds: missing}, files: ['core.js', 'fields.js', 'content.js']});
        frames = await chrome.scripting.executeScript({target, func: ping});
      }
      if (target.allFrames) for (const f of frames) note(f.result?.connected ? 'OK' : 'Error', f.result?.connected ? 'Frame connected' : 'Frame did not connect', {frame: f.frameId, ...f.result});
    }
  } catch (e) { note('Error', 'Cannot reach this tab: ' + e.message); }
}
async function broadcast(tabId, command) {
  const state = await tabState(tabId);
  const replies = await Promise.all(Object.entries(state.frames).map(async ([frameId, frame]) => {
    try { return await chrome.tabs.sendMessage(tabId, command, {documentId: frame.documentId}); }
    catch (e) {
      note('Warn', `Frame ${frameId} did not answer ${command.type}: ${e?.message}`);
      await serial(async()=>{const latest=await tabState(tabId);if(latest.frames[frameId]?.documentId===frame.documentId){delete latest.frames[frameId];if(latest.progress)delete latest.progress[frameId];await setTab(tabId,latest);}});
      return null;
    }
  }));
  const live=replies.filter(Boolean);
  if (!live.length) note('Error', `No frame answered ${command.type}`, {registeredFrames: Object.keys(state.frames).length});
  for (const r of live) if (r.error) note('Error', `${command.type} failed in the page: ${r.error}`);
  return live.length ? live : [{error:'No active form connection. Refresh the application tab, then try again.'}];
}
const originOf = url => { try { return new URL(url).origin; } catch { return ''; } };
// Embedded frames from other websites (ads, widgets) never receive the shared answers.
// Same parent domain, e.g. appcareer.example.com inside jobs.example.com (and name.co.uk style).
const domainOf = url => { try { const p = new URL(url).hostname.split('.'); return p.slice(p.at(-1).length === 2 && p.at(-2)?.length <= 3 ? -3 : -2).join('.'); } catch { return ''; } };
const ownFrame = sender => !sender.frameId || domainOf(sender.url) === domainOf(sender.tab.url);
async function fromContent(message, sender) {
  const tabId = sender.tab.id;
  const scope = C.scope(sender.url, sender.tab.url);
  if (!scope) throw new Error('Unsupported page');
  if (message.type === 'PROGRESS') return serial(async()=>{
    const state=await tabState(tabId);
    state.progress ||= {};
    state.progress[sender.frameId]={...message.progress,documentId:sender.documentId,at:Date.now()};
    await setTab(tabId,state); return {ok:true};
  });
  if (message.type === 'SAVE_FILES') return serial(async()=>{
    if(!(await tabState(tabId)).recording) return {saved:0};
    const field=message.field, files=message.files;
    if(!field || field.type!=='file' || field.blocked || field.ambiguous || C.blocked(field) || field.key!==C.key(field)) throw new Error('File field could not be identified');
    if(!Array.isArray(files)||!files.length||files.length>3||files.some(f=>typeof f.name!=='string'||f.name.length>250||!Number.isInteger(f.size)||f.size<0||f.size>10*1024*1024||typeof f.data!=='string'||!/^data:[^,]*;base64,[A-Za-z0-9+/=]*$/.test(f.data)||f.data.length>14*1024*1024)) throw new Error('Choose up to 3 files, at most 10 MB each');
    await FormMemoryFiles.put(scope,field.key,files);
    const answers=await records(scope);
    answers[field.key]={...field,value:files.map(f=>f.name).join(', '),files:files.map(({data,...metadata})=>metadata),updatedAt:new Date().toISOString()};
    await chrome.storage.local.set({[`answers:${scope}`]:answers});return {saved:files.length,record:answers[field.key]};
  });
  if(message.type==='GET_FILES') return {files:await FormMemoryFiles.get(message.from||scope,message.key)||[]};
  if (message.type === 'HELLO') {
    return serial(async () => {
      const state = await tabState(tabId);
      if(sender.frameId===0 && state.frames[0] && state.frames[0].documentId!==sender.documentId){state.frames={};state.progress={};}
      // Recording stops when the tab moves to another website.
      if (sender.frameId === 0) { const site = originOf(sender.url); if (state.site && state.site !== site) state.recording = false; state.site = site; }
      state.frames[sender.frameId] = {documentId: sender.documentId, scope};
      await setTab(tabId, state);
      return {recording: state.recording, scope, answers: await records(scope), shared: ownFrame(sender) ? C.profile(await allRecords()) : {}};
    });
  }
  if (message.type === 'SAVE') {
    return serial(async () => {
      if (!(await tabState(tabId)).recording) return {saved: 0};
      const answers = await records(scope);
      let saved = 0;
      for (const field of (message.fields || []).slice(0, 400)) {
        if (!C.validateRecord(field) || !C.canSave(field) || field.key !== C.key(field)) continue;
        answers[field.key] = {...field, updatedAt: new Date().toISOString()};
        saved++;
      }
      await chrome.storage.local.set({[`answers:${scope}`]: answers});
      return {saved};
    });
  }
  throw new Error('Unknown content request');
}
async function fromPopup(message) {
  const tabId = message.tabId;
  if (['STATUS', 'FILL', 'RECORD'].includes(message.type)) {
    const tab = await chrome.tabs.get?.(tabId).catch(() => null);
    let page = 'unknown'; try { const u = new URL(tab.url); page = u.origin + u.pathname; } catch {}
    note('Info', `Popup asked for ${message.type}`, {page, version: chrome.runtime.getManifest?.().version});
    await connect(tabId);
  }
  if (message.type === 'STATUS') {
    const state = await tabState(tabId);
    const live = (await broadcast(tabId, {type: 'SCAN'})).filter(v => v && Array.isArray(v.fields));
    const saved = await allRecords();
    return {recording: state.recording, frames: live, saved, progress:state.progress||{}};
  }
  if (message.type === 'PROGRESS_STATUS') return {progress:(await tabState(tabId)).progress||{}};
  if (message.type === 'RECORD') {
    // Flush pending keystrokes while the worker still accepts recording writes.
    if (!message.enabled) await broadcast(tabId, {type: 'MODE', recording: false});
    await serial(async () => { const state = await tabState(tabId); state.recording = !!message.enabled; await setTab(tabId, state); });
    return broadcast(tabId, {type: 'MODE', recording: !!message.enabled});
  }
  if (message.type === 'FILL') {
    await serial(async()=>{const state=await tabState(tabId);state.progress={};await setTab(tabId,state);});
    return broadcast(tabId, {type: 'FILL', overwrite: !!message.overwrite, key: message.key});
  }
  if (message.type === 'FORGET') {
    await serial(async () => {
      // Forget every copy of this answer, so another website's copy cannot bring it back.
      const all = await allRecords();
      const target = all.find(r => r.scope === message.scope && r.key === message.key);
      const id = target && C.sharedId(target);
      for (const r of all.filter(r => r === target || (id && C.sharedId(r) === id))) {
        const answers = await records(r.scope);
        if (r.type === 'file') await FormMemoryFiles.remove(r.scope, r.key);
        delete answers[r.key];
        await chrome.storage.local.set({[`answers:${r.scope}`]: answers});
      }
    });
    return broadcast(tabId, {type: 'RELOAD',forgottenKey:message.key,scope:message.scope});
  }
  if (message.type === 'ENABLE') {
    const tab = await chrome.tabs.get(tabId), u = new URL(tab.url);
    if (!['https:', 'http:'].includes(u.protocol)) throw new Error('Open a normal website first.');
    const origin = `${u.protocol}//${u.hostname}/*`;
    if (!(await chrome.permissions.contains({origins: [origin]}))) throw new Error('Website permission was not granted.');
    const id = 'site-' + Array.from(u.hostname).map(c => c.charCodeAt(0).toString(16)).join('');
    if (!(await chrome.scripting.getRegisteredContentScripts({ids: [id]})).length) {
      await chrome.scripting.registerContentScripts([{id, matches: [origin], js: ['core.js','fields.js','content.js'], allFrames: true, runAt: 'document_idle'}]);
    }
    await chrome.scripting.executeScript({target: {tabId, allFrames: true}, files: ['core.js','fields.js','content.js']});
    return {ok: true};
  }
  throw new Error('Unknown extension request');
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const trusted = !sender.tab && sender.url?.startsWith(chrome.runtime.getURL(''));
  if (!sender.tab && !trusted) return;
  ready.then(() => sender.tab ? fromContent(message, sender) : fromPopup(message).finally(() => ['STATUS', 'FILL', 'RECORD'].includes(message.type) && showTrail(message.tabId)))
    .then(respond, error => { note('Error', `${message.type} failed: ${error.message}`, {from: sender.tab ? 'page' : 'popup'}); if (message.tabId) showTrail(message.tabId); respond({error: error.message}); });
  return true;
});
// Sites enabled one at a time in older versions would otherwise be registered twice.
chrome.runtime.onInstalled?.addListener(() => chrome.scripting.unregisterContentScripts().catch(() => {}));
chrome.tabs.onRemoved.addListener(tabId => { chrome.storage.session.remove(tabKey(tabId)); });
