(() => {
  'use strict';
  if (globalThis.__formMemoryLoaded) return;
  globalThis.__formMemoryLoaded = true;
  const C = FormMemoryCore, F = FormMemoryFields;
  let recording = false, answers = {}, shared = {}, scope = '', filling = false, lastError = '', fileError = '', timer, lastSaved = '';
  let saveWork = Promise.resolve(), fileWork = Promise.resolve();
  const pending = new Map(), results = new Map(), optionLabels = new WeakMap(), customSelections = new WeakMap(), knownOptions = new WeakMap(), fileSignatures = new WeakMap();
  const forgotten = new Set();
  async function send(message) { try { const r = await chrome.runtime.sendMessage(message); if (r?.error) throw new Error(r.error); return r; } catch (e) { lastError = e.message; throw e; } }
  async function init() { const s = await send({ type: 'HELLO' }); recording = s.recording; answers = s.answers; shared = s.shared || {}; scope = s.scope; }
  const find = (data, all) => C.lookup(data, answers, shared, all);
  // Thick red outline on fields left empty because nothing is saved for them.
  const marked = new Map();
  function mark(item) {
    let target = item.el;
    if (['file', 'radio', 'checkbox'].includes(item.data.type)) target = item.el.closest('label,mat-radio-button,mat-checkbox,ngx-file-drop') || item.el.parentElement || item.el;
    if (marked.has(target)) return;
    marked.set(target, { el: item.el, outline: target.style.getPropertyValue('outline'), priority: target.style.getPropertyPriority('outline') });
    target.style.setProperty('outline', '4px solid #d60000', 'important');
  }
  function unmark(target) { const old = marked.get(target); target.style.setProperty('outline', old.outline, old.priority); marked.delete(target); }
  const isBlank = data => C.empty(data.value) || data.value === false;
  function sweepMarks(all = fields()) {
    for (const [target, m] of marked) {
      const item = all.find(f => f.el === m.el);
      const answered = item && (!isBlank(item.data) || (item.data.type === 'radio' && all.some(o => o.data.type === 'radio' && o.data.section === item.data.section && o.data.value)));
      if (!item || answered) unmark(target);
    }
  }
  function fields() {
    return F.scan().map(f => {
      if (f.data.type.startsWith('custom-')) {
        if (f.el.getAttribute('aria-expanded') === 'true') {
          const options = F.optionsFor(f.el); if (options.length) knownOptions.set(f.el, options.map(F.optionText).slice(0, 300));
          if (f.data.type === 'custom-multiselect') customSelections.set(f.el, options.filter(o => o.getAttribute('aria-selected') === 'true').map(F.optionText));
        }
        if (knownOptions.has(f.el)) f.data.options = knownOptions.get(f.el);
      }
      if (f.data.type === 'custom-multiselect' && customSelections.has(f.el)) f.data.value = customSelections.get(f.el);
      if (optionLabels.has(f.el)) f.data.optionLabel = optionLabels.get(f.el);
      return f;
    });
  }
  function queue(f) {
    if (!recording || filling || forgotten.has(f.key) || !C.canSave(f)) return;
    if (C.same(answers[f.key]?.value, f.value) && C.same(answers[f.key]?.optionLabel, f.optionLabel)) return;
    pending.set(f.key, { ...f }); clearTimeout(timer); timer = setTimeout(() => flush(), 180);
  }
  async function flush() {
    clearTimeout(timer); if (!pending.size) return saveWork;
    const batch = [...pending.values()]; pending.clear();
    saveWork = saveWork.then(async () => {
      try { const r = await send({ type: 'SAVE', fields: batch }); if (r.saved) { for (const f of batch) answers[f.key] = f; lastSaved = new Date().toISOString(); } lastError = ''; }
      catch { for (const f of batch) if (!pending.has(f.key)) pending.set(f.key, f); }
    }); return saveWork;
  }
  const readFile = file => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve({ name: file.name, type: file.type, size: file.size, lastModified: file.lastModified, data: reader.result }); reader.onerror = () => reject(new Error('Unable to read ' + file.name)); reader.readAsDataURL(file); });
  function queueFile(item, chosenFiles = item.el.files) {
    if (!recording || filling || forgotten.has(item.data.key) || item.data.blocked || item.data.ambiguous || !chosenFiles?.length) return;
    const files = [...chosenFiles], signature = JSON.stringify(files.map(f => [f.name, f.size, f.lastModified]));
    if (fileSignatures.get(item.el) === signature) return;
    fileSignatures.set(item.el, signature);
    fileWork = fileWork.then(async () => {
      try {
        if (files.length > 3 || files.some(f => f.size > 10 * 1024 * 1024)) throw new Error('Each saved file must be 10 MB or smaller (up to 3 per field)');
        const data = await Promise.all(files.map(readFile));
        const r = await send({ type: 'SAVE_FILES', field: item.data, files: data });
        if (r.record) { answers[item.data.key] = r.record; lastSaved = new Date().toISOString(); fileError = ''; }
      } catch (e) { fileSignatures.delete(item.el); fileError = e.message; }
    });
  }
  function captureAll() { if (!recording || filling) return; for (const item of fields()) { if (item.data.type === 'file') queueFile(item); else queue(item.data); } }
  function changed(event) {
    if (!recording || filling || !event.isTrusted) return;
    const el = event.target.closest?.(F.selector); if (!el) return;
    const item = fields().find(f => f.el === el); if (!item) return;
    forgotten.delete(item.data.key);
    if (item.data.type === 'file') fileSignatures.delete(item.el);
    if (item.data.type === 'file') queueFile(item); else queue(item.data);
    if (item.data.type === 'radio') captureAll();
  }
  for (const name of ['input', 'change', 'click']) document.addEventListener(name, () => { if (marked.size) setTimeout(() => sweepMarks(), 100); }, true);
  for (const name of ['input', 'change', 'focusout']) document.addEventListener(name, changed, true);
  document.addEventListener('drop', event => {
    if (!event.isTrusted || !recording || filling || !event.dataTransfer?.files?.length) return;
    const container = event.target.closest?.('ngx-file-drop,.ngx-file-drop__drop-zone,.profile-pic-btn');
    const input = container?.querySelector('input[type="file"]');
    const item = fields().find(f => f.el === input); if (item) { forgotten.delete(item.data.key); queueFile(item, event.dataTransfer.files); }
  }, true);
  document.addEventListener('click', event => {
    if (!event.isTrusted || !recording || filling) return;
    const option = event.target.closest?.('[role="option"]');
    const owners = fields().filter(f => (f.el.getAttribute('aria-expanded') === 'true' || f.el === document.activeElement) && F.panelFor(f.el)?.contains(event.target));
    if (option && owners.length === 1) optionLabels.set(owners[0].el, F.optionText(option));
    const multis = owners.filter(f => f.data.type === 'custom-multiselect').map(f => ({ ...f, options: F.optionsFor(f.el) }));
    setTimeout(() => { for (const f of multis) customSelections.set(f.el, f.options.filter(o => o.getAttribute('aria-selected') === 'true').map(F.optionText)); captureAll(); }, 150);
    const button = event.target.closest?.('button,a,[role="button"],input[type="submit"]');
    if (button && /\b(next|back|continue|submit)\b/i.test(button.textContent || button.value || '')) { captureAll(); flush(); }
  }, true);
  document.addEventListener('keydown', event => {
    if (!event.isTrusted || !recording || filling) return;
    if (event.key === 'Enter') {
      const el = document.activeElement, active = document.getElementById(el?.getAttribute('aria-activedescendant'));
      if (active?.matches('[role="option"]')) optionLabels.set(el, F.optionText(active));
      captureAll(); flush();
    }
    if (['Enter', ' ', 'Tab', 'Escape', 'ArrowUp', 'ArrowDown'].includes(event.key)) setTimeout(captureAll, 150);
  }, true);
  // Calendar and parser updates do not always emit native input events.
  setInterval(() => { if (document.visibilityState !== 'hidden') captureAll(); if (marked.size && !filling) sweepMarks(); }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', () => flush());
  async function scanReply() {
    if (recording && !filling) { captureAll(); await flush(); await fileWork; }
    if (!filling) await init();
    const all = fields(), data = all.map(f => f.data);
    return {
      scope, recording, error: [lastError, fileError].filter(Boolean).join(' · '), lastSaved, pending: pending.size, fields: all.map(f => {
        const saved = find(f.data, data);
        return { ...f.data, saved: saved?.value, savedKey: saved?.key, files: saved?.files, result: results.get(f.data.key) };
      })
    };
  }
  async function refill(message) {
    if (filling) return { error: 'A fill is already running' };
    await flush(); await fileWork; await init(); filling = true; results.clear();
    const plan = fields().filter(f => !message.key || f.data.key === message.key);
    plan.sort((a, b) => Number(b.data.type === 'file') - Number(a.data.type === 'file') || Number(b.data.type === 'phone-country') - Number(a.data.type === 'phone-country'));
    let completed = 0, filled = 0, manual = 0, skipped = 0;
    const progress = (running, label = '') => send({ type: 'PROGRESS', progress: { running, total: Math.max(plan.length, completed), completed, filled, manual, skipped, label } }).catch(() => { });
    await progress(true);
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    async function settleUpload() {
      const started = Date.now(); let changed = Date.now();
      const observer = new MutationObserver(() => { changed = Date.now(); });
      observer.observe(document.body, { childList: true, subtree: true });
      try {
        while (Date.now() - started < 15000) {
          const busy = [...document.querySelectorAll('[aria-busy="true"],mat-progress-spinner,mat-spinner,.ngx-spinner-overlay')].some(F.visible);
          if (Date.now() - started >= 1800 && Date.now() - changed >= 700 && !busy) return;
          await wait(150);
        }
      } finally { observer.disconnect(); }
    }
    async function resolveReady(data) {
      const start = Date.now();
      do {
        const current = fields(); let found = current.filter(f => f.data.key === data.key);
        if (!found.length) { const candidate = C.match(data, Object.fromEntries(current.map(f => [f.data.key, f.data])), [data]); if (candidate) found = current.filter(f => f.data.key === candidate.key); }
        if (found.length === 1 && !found[0].data.disabled) return found[0];
        await wait(150);
      } while (Date.now() - start < 6000);
      return null;
    }
    async function fillOne(item, plan) {
        const saved = find(item.data, plan.map(f => f.data));
        let result;
        if (item.data.blocked) result = { status: 'skipped', detail: item.data.blocked };
        else if (item.data.ambiguous) result = { status: 'manual', detail: 'Repeated field identity; record with a distinct label or section' };
        else if (!saved) result = { status: 'unsaved', detail: 'Not recorded yet — enter an answer with recording on' };
        else try {
          const record = { ...saved };
          if (item.data.type === 'file') record.fileData = (await send({ type: 'GET_FILES', key: saved.key, from: saved.scope })).files;
          for (let attempt = 0; attempt < 2; attempt++) {
            const live = await resolveReady(item.data);
            if (!live) { result = { status: 'manual', detail: 'Control stayed unavailable after waiting for the page' }; break; }
            result = await F.fill(live.el, record, message.overwrite);
            if (item.data.type === 'file' || result.status !== 'manual') break;
            await wait(350);
          }
          if (item.data.type === 'file' && result.status === 'filled') await settleUpload();
        } catch (e) { result = { status: 'manual', detail: e.message }; }
        return result;
    }
    try {
      for (const item of plan) {
        const key = item.data.key; await progress(true, item.data.label);
        const result = await fillOne(item, plan);
        results.set(key, result); completed++;
        C.log(result.status === 'filled' ? 'OK' : ['manual', 'unsaved'].includes(result.status) ? (result.status === 'manual' ? 'Error' : 'Warn') : 'Info', `${item.data.label} (${item.data.type}): ${result.detail}`);
        if (result.status === 'filled') filled++; else if (result.status === 'manual' || result.status === 'unsaved') manual++; else skipped++;
        await progress(true, item.data.label);
        // Country/radio selections can reveal dependent controls on this same step.
        if (!message.key && plan.length < 150) { for (const next of fields()) if (!plan.some(p => p.data.key === next.data.key)) { plan.push(next); if (plan.length >= 150) break; } }
      }
      // Recheck everything: dropdowns often load late or get reset by a later choice.
      const matches = (data, saved) => C.same(data.value, saved.value) || (typeof data.value === 'string' && C.sameOption(data.value, saved.optionLabel || saved.value));
      for (let pass = 0; pass < 2 && !message.key; pass++) {
        await wait(600);
        let retried = 0;
        const all = fields(), data = all.map(f => f.data);
        for (const item of all) {
          const saved = find(item.data, data), before = results.get(item.data.key);
          if (!saved || item.data.blocked || item.data.ambiguous || item.data.type === 'file') continue;
          if (before?.status === 'skipped' || before?.status === 'unchanged' && !isBlank(item.data)) continue;
          if (matches(item.data, saved) || !(isBlank(item.data) || message.overwrite)) continue;
          await progress(true, 'Rechecking: ' + item.data.label);
          const again = await fillOne(item, all); results.set(item.data.key, again); retried++;
          C.log(again.status === 'manual' ? 'Error' : 'OK', `Recheck ${pass + 1}: ${item.data.label} (${item.data.type}): ${again.detail}`);
        }
        if (!retried) break;
      }
      sweepMarks();
      const all = fields(), data = all.map(f => f.data);
      for (const item of all) {
        if (message.key && item.data.key !== message.key) continue;
        if (item.data.blocked || item.data.type === 'phone-country') continue;
        const saved = find(item.data, data), before = results.get(item.data.key);
        const attached = item.data.type === 'file' && before?.status === 'filled';
        if (!saved && isBlank(item.data)) {
          if (!(item.data.type === 'radio' && all.some(o => o.data.type === 'radio' && o.data.section === item.data.section && (o.data.value || find(o.data, data)?.value)))) mark(item);
        } else if (saved && before?.status === 'filled' && !attached && isBlank(item.data) && saved.value !== false) results.set(item.data.key, { status: 'manual', detail: 'The website cleared this value; choose it manually' });
      }
      const list = [...results.values()];
      C.log('Info', `Fill finished on ${location.host}`, {fields: all.length, version: '1.9.0'});
      const count = (...k) => list.filter(r => k.includes(r.status)).length;
      completed = list.length; filled = count('filled'); manual = count('manual', 'unsaved'); skipped = count('skipped', 'unchanged');
      return { ok: true, results: list };
    } finally { filling = false; await progress(false); }
  }
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    const task = async () => {
      if (message.type === 'SCAN') return scanReply();
      if (message.type === 'RELOAD') {
        if (message.forgottenKey && message.scope === scope) {
          const all = fields();
          for (const item of all) if (item.data.key === message.forgottenKey || find(item.data, all.map(f => f.data))?.key === message.forgottenKey) { forgotten.add(item.data.key); pending.delete(item.data.key); }
          pending.delete(message.forgottenKey);
        }
        await init(); return { ok: true };
      }
      if (message.type === 'MODE') {
        if (!message.recording) { captureAll(); await flush(); await fileWork; }
        recording = message.recording;
        if (recording) { forgotten.clear(); captureAll(); await flush(); await fileWork; } return { ok: true };
      }
      if (message.type === 'FILL') return refill(message);
      return { error: 'Unknown command' };
    }; task().then(respond, e => respond({ error: e.message })); return true;
  });
  const page = location.origin + location.pathname;
  globalThis.__formMemoryConnect = init;
  C.log('Info', 'Content script loaded', {page, topFrame: window === window.top, version: chrome.runtime.getManifest?.().version});
  init().then(() => C.log('OK', 'Connected to the extension', {page}), e => C.log('Error', 'Could not connect to the extension: ' + e.message, {page}));
})();
