(function (root) {
  'use strict';
  const C = root.FormMemoryCore;
  const selector = 'input,textarea,select,mat-select,[role="combobox"],[role="checkbox"],[role="radio"],[contenteditable="true"],.iti__selected-flag';
  const visible = el => !!el && el.isConnected && !el.closest('[hidden],[aria-hidden="true"]') && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && !!el.getClientRects().length;
  const rawClean = s => C.text(s).replace(/\s*\*\s*$/, '');
  const clean = v => rawClean(String(v || '').replace(/SVGs not supported by this browser\.?/gi, ' ').replace(/\(\s*optional\s*\)/gi, ' ')).replace(/^[\s*]+|[\s*]+$/g, '');
  function labelInfo(el) {
    const usable=s=>clean(s) && !C.placeholder(clean(s));
    const associated=[...(el.labels||[])].map(l=>clean(l.textContent)).filter(usable).join(' ');
    const question=el.closest('.control-field')?.previousElementSibling;
    if(associated && !/^choose date$/i.test(associated)) return {text:associated,source:'associated label'};
    const aria=clean(el.getAttribute('aria-label'));
    if(usable(aria)) return {text:aria,source:'aria-label'};
    const groupRefs=el.matches('input[type="radio"],[role="radio"],input[type="checkbox"],[role="checkbox"]')?(el.closest('fieldset,[role="group"],[role="radiogroup"]')?.getAttribute('aria-labelledby')||'').split(/\s+/):[];
    const refs=(el.getAttribute('aria-labelledby')||'').split(/\s+/).filter(id=>id&&!/select-value/.test(id)&&!groupRefs.includes(id)).map(id=>el.ownerDocument.getElementById(id)?.textContent||'').filter(usable).join(' ');
    if(usable(refs)) return {text:clean(refs),source:'aria-labelledby'};
    const compound=(el.closest('.control-field')?.querySelectorAll('input:not([type="hidden"]),textarea,select,mat-select').length||0)>1;
    const questionInfo=question && !question.querySelector('input,select,textarea,mat-select') && usable(question.textContent) ? {text:clean(question.textContent),source:'question text'} : null;
    if(questionInfo && !compound)return questionInfo;
    // TalentRecruit's mat-label is a sibling, not an associated HTML label.
    let p = el.parentElement;
    for (let i = 0; p && i < 5; i++, p = p.parentElement) {
      const labels = [...p.querySelectorAll('mat-label,label')].filter(l => !l.closest('[role="option"]') && usable(l.textContent));
      if (labels.length === 1 && !/^choose date$/i.test(clean(labels[0].textContent))) return {text:clean(labels[0].textContent),source:'nearby label'};
      if (labels.length > 1) break;
    }
    for(const attr of ['placeholder','data-placeholder','title','formcontrolname','name','data-testid','id']) {
      const v=el.getAttribute(attr);
      if(usable(v) && !((attr==='id'||attr==='name')&&/^(mat-|radix-|react-|input-?\d|field-?\d)/.test(v))) return {text:clean(v),source:attr};
    }
    let current=el;
    for(let i=0;current && i<5;i++,current=current.parentElement) {
      const prev=current.previousElementSibling;
      if(prev && !prev.querySelector(selector) && !prev.matches(selector) && usable(prev.textContent) && clean(prev.textContent).length<160) return {text:clean(prev.textContent),source:'preceding text'};
    }
    if(questionInfo)return questionInfo;
    if(associated)return {text:associated,source:'associated label'};
    return {text:'',source:'structure'};
  }
  const nearLabel=el=>labelInfo(el).text;
  function kind(el) {
    if (el.matches('.iti__selected-flag')) return 'phone-country';
    if (el.matches('mat-select')) return el.getAttribute('aria-multiselectable') === 'true' || el.hasAttribute('multiple') ? 'custom-multiselect' : 'custom-select';
    if (el.matches('select')) return el.multiple ? 'multiselect' : 'select';
    if (el.matches('[role="combobox"]')) return el.matches('input') ? 'autocomplete' : 'custom-select';
    if (el.matches('[role="checkbox"]')) return 'checkbox';
    if (el.matches('[role="radio"]')) return 'radio';
    if (el.matches('[contenteditable="true"]')) return 'rich-text';
    if (el.matches('textarea')) return 'textarea';
    return el.type || 'text';
  }
  function section(el) {
    if(el.matches('input[type="radio"],[role="radio"],input[type="checkbox"],[role="checkbox"]')) {
      const q=clean(el.closest('.control-field')?.previousElementSibling?.textContent);
      if(q) return q;
    }
    const group = el.closest('fieldset,[role="group"],[role="radiogroup"]');
    if (!group) return '';
    const named = (group.getAttribute('aria-labelledby') || '').split(/\s+/).map(id => el.ownerDocument.getElementById(id)?.textContent || '').join(' ');
    return clean(group.querySelector('legend')?.textContent || group.getAttribute('aria-label') || named);
  }
  function phoneValue(el) {
    const flag = el.querySelector('.iti__flag');
    const iso = [...(flag?.classList || [])].find(x => /^iti__[a-z]{2}$/.test(x))?.slice(5) || '';
    return iso ? `${iso}|${C.text(el.querySelector('.selected-dial-code,.iti__selected-dial-code')?.textContent)}` : '';
  }
  function value(el, type) {
    if (type === 'phone-country') return phoneValue(el);
    if (type === 'file') return [...(el.files || [])].map(f => f.name).join(', ');
    if (type === 'checkbox' || type === 'radio') return el.matches('input') ? el.checked : el.getAttribute('aria-checked') === 'true';
    if (type === 'select' || type === 'multiselect') {
      const selected = [...el.selectedOptions].filter(o => !o.disabled && !C.placeholder(o.textContent) && o.value !== '').map(o => C.text(o.textContent));
      return type === 'select' ? selected[0] || '' : selected;
    }
    if (type.startsWith('custom-')) {
      if (el.classList.contains('mat-select-empty') || el.classList.contains('mat-mdc-select-empty')) return type === 'custom-multiselect' ? [] : '';
      const selected = C.text(el.querySelector('.mat-select-value-text,.mat-mdc-select-value-text')?.textContent || el.getAttribute('aria-valuetext') || el.textContent);
      return C.placeholder(selected) ? '' : selected;
    }
    return el.isContentEditable ? el.textContent : el.value || '';
  }
  function describe(el) {
    const type = kind(el);
    const info=labelInfo(el); let label = info.text;
    if (el.matches('input[type="tel"]') && el.closest('.iti')) label = 'Mobile';
    if (type === 'phone-country') label = 'Mobile — country code';
    if (type === 'file' && (!label || el.dataset.ui === 'resume' || /choose file|drag|drop/i.test(label) || info.source==='preceding text' || /^(preview|reupload|browse file)$/i.test(label))) label = /image|png|jpg|jpeg/i.test(el.accept) ? 'Profile photo' : 'Resume / attachment';
    const f = {label: label || 'Unlabelled field', type, name: el.getAttribute('formcontrolname') || el.name || '', id: el.id || '', autocomplete: el.autocomplete || '', placeholder: el.getAttribute('placeholder') || '', section: section(el)};
    f.labelSource=info.source;
    f.aliases=[f.placeholder,el.getAttribute('data-placeholder'),el.getAttribute('aria-label'),el.title].filter(Boolean);
    f.widget=el.matches('.mat-datepicker-input,[data-mat-calendar]')?'datepicker':'';
    f.accept=el.accept||'';
    // Small local wrapper catches unlabeled split OTP inputs without treating the stepper's
    // always-visible "Authentication" heading as an active OTP form.
    const local = el.closest('fieldset,ng-otp-input,[class*="otp"],[id*="otp"]');
    f.context = local && /otp|verification|one.time|passcode/i.test((local.className || '') + ' ' + local.id + ' ' + local.textContent) ? 'OTP verification' : '';
    let wrapper = el.parentElement;
    for (let depth = 0; wrapper && depth < 3; depth++, wrapper = wrapper.parentElement) {
      const hint = C.text(wrapper.textContent);
      if (hint.length < 500 && /\b(otp|one.time (password|code)|verification code|passcode)\b/i.test(hint)) { f.context = 'OTP verification'; break; }
    }
    if (type === 'radio') f.name = `${f.name}|${el.value || el.getAttribute('aria-label') || label}`;
    f.blocked = C.blocked(f);
    f.required = el.required || el.getAttribute('aria-required') === 'true' || /\*/.test(el.closest('.form-group')?.querySelector('mat-label,label')?.textContent || el.parentElement?.querySelector('mat-label,label')?.textContent || '');
    f.disabled = !!el.disabled || (!!el.readOnly&&!f.widget) || el.getAttribute('aria-disabled') === 'true';
    f.key = C.key(f);
    f.value = f.blocked ? '' : value(el, type);
    if(f.widget && !f.blocked) f.dateISO=parseDate(f.value);
    f.options = el.matches('select') ? [...el.options].filter(o => !o.disabled).map(o => C.text(o.textContent)) : [];
    return f;
  }
  function scan(doc = document) {
    const els = [...doc.querySelectorAll(selector)].filter(el => {
      if (el.closest('[data-form-memory-ui]')) return false;
      if (el.matches('input[type="hidden"],input[type="submit"],input[type="button"],input[type="reset"],input[type="image"]')) return false;
      if (el.closest('[role="listbox"],.country-dropdown,.iti__country-list,ngx-mat-select-search,.mat-select-search-inner')) return false;
      // A custom wrapper owns its inner input; don't record the same value twice.
      if (el.parentElement?.closest('mat-select,[role="checkbox"],[role="radio"]')) return false;
      return visible(el) || (el.type === 'file' && visible(el.parentElement));
    });
    const fields = els.map(el => ({el, data: describe(el)}));
    const shape=JSON.stringify(fields.map(f=>[f.data.label,f.data.type,f.data.name,f.data.placeholder]));
    let hash=2166136261;for(const char of shape) hash=Math.imul(hash^char.charCodeAt(0),16777619);
    fields.forEach((f,index)=>{
      if(f.data.label!=='Unlabelled field') return;
      f.data.label=`Field ${index+1} (${f.data.type})`;
      f.data.section=`Form structure ${(hash>>>0).toString(16)}`;
      f.data.key=C.key(f.data);f.data.structural=true;
    });
    const counts = new Map();
    for (const f of fields) counts.set(f.data.key, (counts.get(f.data.key) || 0) + 1);
    for (const f of fields) f.data.ambiguous = counts.get(f.data.key) > 1 || f.data.label === 'Unlabelled field';
    return fields;
  }
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function until(fn, timeout = 3000) {
    const start = Date.now();
    do { const result = fn(); if (result) return result; await sleep(80); } while (Date.now() - start < timeout);
    return null;
  }
  function nativeSet(el, val, commit=true) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val);
    el.dispatchEvent(new Event('input', {bubbles: true}));
    if(commit) {el.dispatchEvent(new Event('change', {bubbles: true}));el.dispatchEvent(new Event('blur', {bubbles: true}));}
  }
  const panelSelector = '[role="listbox"],.mat-select-panel,.mat-mdc-select-panel,.mat-autocomplete-panel,ng-dropdown-panel,.ant-select-dropdown,.p-dropdown-panel,.select2-results__options,.choices__list--dropdown,.dropdown-menu.show,[class*="select__menu"]';
  const optionSelector = '[role="option"],mat-option,.ng-option,.ant-select-item-option,.p-dropdown-item,.select2-results__option,.choices__item--selectable,.dropdown-item,[class*="select__option"]';
  const opened = new WeakMap();
  const visiblePanels = () => [...document.querySelectorAll(panelSelector)].filter(visible);
  function panelFor(el) {
    const ids = [el.getAttribute('aria-controls'), el.getAttribute('aria-owns'), el.id ? el.id + '-panel' : ''].filter(Boolean).flatMap(s => s.split(/\s+/));
    for (const id of ids) { const p = document.getElementById(id); if (visible(p) && (p.matches(panelSelector) || p.querySelector(optionSelector))) return p; }
    if (visible(opened.get(el))) return opened.get(el);
    const panels = visiblePanels();
    return panels.length === 1 ? panels[0] : null;
  }
  function optionText(el) { return C.text(el.querySelector('.mat-option-text,.mdc-list-item__primary-text')?.textContent || el.textContent); }
  function optionsFor(el) { return [...(panelFor(el)?.querySelectorAll(optionSelector) || [])].filter(o => visible(o) && o.getAttribute('aria-disabled') !== 'true' && !o.matches('[disabled],.mat-option-disabled,.mat-mdc-option-disabled,.ng-option-disabled')); }
  // Tags, classes and ARIA attributes only: no text or values, so logs hold no answers.
  function shape(el) {
    if (!el) return null;
    const one = n => `<${n.tagName.toLowerCase()}${['id','class','role','type','aria-expanded','aria-haspopup','aria-controls','aria-owns','readonly','disabled'].filter(a => n.hasAttribute(a)).map(a => ` ${a}="${n.getAttribute(a).slice(0,100)}"`).join('')}>`;
    return {control: one(el), parents: [el.parentElement, el.parentElement?.parentElement].filter(Boolean).map(one), children: [...el.querySelectorAll('*')].slice(0, 8).map(one)};
  }
  function press(target) {
    const view = target.ownerDocument.defaultView;
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
      const Event = type.startsWith('pointer') && view.PointerEvent || view.MouseEvent;
      target.dispatchEvent(new Event(type, {bubbles: true, cancelable: true, button: 0, pointerType: 'mouse'}));
      if (type === 'mousedown') target.focus?.();
    }
  }
  const key = (el, name, code) => el.dispatchEvent(new KeyboardEvent('keydown', {key: name, code: name === ' ' ? 'Space' : name, keyCode: code, which: code, bubbles: true, cancelable: true}));
  // Libraries open on different events, so try each in turn and stop at the first that works.
  async function openSelect(el) {
    if (panelFor(el) && el.getAttribute('aria-expanded') === 'true') return panelFor(el);
    await until(() => !visiblePanels().length, 800);
    const before = new Set(visiblePanels());
    const trigger = el.querySelector('.mat-select-trigger,.mat-mdc-select-trigger,[data-slot="select-trigger"],.ng-select-container,.ant-select-selector') || el.closest('.ng-select-container,.ant-select-selector,[class*="select__control"]') || el;
    const arrow = el.closest('mat-form-field,ng-select,.ant-select,[class*="select"]')?.querySelector('.mat-select-arrow-wrapper,.mat-mdc-select-arrow-wrapper,.ng-arrow-wrapper,[class*="indicator"],[class*="arrow"]');
    const found = () => { const fresh = visiblePanels().filter(p => !before.has(p)); if (fresh.length) opened.set(el, fresh[fresh.length - 1]); const linked = el.getAttribute('aria-controls') || el.getAttribute('aria-owns'); const panel = panelFor(el); return panel && (fresh.length || linked || !before.has(panel)) ? panel : null; };
    const attempts = [['mouse press', () => { el.focus(); press(trigger); }], ['click', () => trigger.click()], ['ArrowDown', () => key(el, 'ArrowDown', 40)],
      ['Enter', () => key(el, 'Enter', 13)], ['Space', () => key(el, ' ', 32)], ['arrow icon', () => { if (arrow) { press(arrow); arrow.click(); } }], ['host click', () => el.click()]];
    for (const [name, act] of attempts) {
      act();
      const panel = await until(found, 400);
      if (panel) { C.log('Info', `Dropdown opened by ${name}`); return panel; }
    }
    C.log('Error', 'Dropdown did not open', {tried: attempts.map(a => a[0]), ...shape(el)});
    return null;
  }
  async function findOption(el,target) {
    C.log('Info', 'Looking for the saved option', {optionsVisible: optionsFor(el).length});
    const exact=()=>C.pick(optionsFor(el),optionText,target);
    const wait=()=>waitForOption(()=>optionsFor(el),exact,()=>panelFor(el));
    let option=await wait();if(option)return option;
    const panel=panelFor(el),search=panel?.querySelector('input:not([type="hidden"])')||(el.matches('input:not([readonly])')?el:el.querySelector('input:not([type="hidden"]):not([readonly])'));
    if(search){for(const query of C.queries(target)){search.focus();nativeSet(search,query,false);search.dispatchEvent(new KeyboardEvent('keyup',{key:query.slice(-1),bubbles:true}));option=await wait();if(option)return option;}nativeSet(search,'',false);await sleep(300);}
    const scroller=panel?.querySelector('cdk-virtual-scroll-viewport')||panel;
    if(scroller && scroller.scrollHeight>scroller.clientHeight && scroller.clientHeight>0){
      scroller.scrollTop=0;
      for(let n=0;n<60;n++){scroller.dispatchEvent(new Event('scroll',{bubbles:true}));await sleep(80);option=exact();if(option)return option;if(scroller.scrollTop+scroller.clientHeight>=scroller.scrollHeight)break;scroller.scrollTop+=Math.max(1,scroller.clientHeight-20);}
    }
    return until(exact,1500);
  }
  function closePanel(el) {
    el.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true}));
    const backdrop = document.querySelector('.cdk-overlay-backdrop');
    if (visible(backdrop)) backdrop.click();
  }
  const busy = panel => [...(panel || document).querySelectorAll('[aria-busy="true"],mat-spinner,mat-progress-spinner,.mat-mdc-progress-spinner,.ng-spinner-loader,.ant-spin-spinning,.select__loading-indicator')].some(visible)
    || !!panel && /\b(loading|searching|please wait)\b/i.test(panel.textContent);
  // Returns as soon as the match appears. Otherwise gives up once the list has settled, or after 20 seconds.
  async function waitForOption(read, find, panel = () => null) {
    const start = Date.now(); let last = null, changed = Date.now();
    for (;;) {
      const found = find(); if (found) return found;
      const list = read(), signature = list.map(o => o.textContent).join('|');
      if (signature !== last) { last = signature; changed = Date.now(); }
      const quiet = Date.now() - changed;
      if (Date.now() - start > 20000 || !busy(panel()) && quiet > (list.length ? 3000 : 6000)) return null;
      await sleep(100);
    }
  }
  function typeText(input, text) {
    input.focus(); nativeSet(input, '', false);
    for (let i = 1; i <= text.length; i++) {
      input.dispatchEvent(new KeyboardEvent('keydown', {key: text[i - 1], bubbles: true}));
      nativeSet(input, text.slice(0, i), false);
      input.dispatchEvent(new KeyboardEvent('keyup', {key: text[i - 1], bubbles: true}));
    }
  }
  async function autocompleteFill(el, label, current) {
    const queries = C.queries(label);
    let seen = 0;
    for (const [n, query] of queries.entries()) {
      el.blur(); await until(() => !visiblePanels().length, 500);
      el.focus(); el.click(); typeText(el, query);
      const option = await waitForOption(() => optionsFor(el), () => C.pick(optionsFor(el), optionText, label), () => panelFor(el));
      seen = optionsFor(el).length;
      C.log('Info', `Suggestion search ${n + 1} of ${queries.length}`, {typedCharacters: query.length, suggestions: seen, matched: !!option});
      if (!option) continue;
      const picked = optionText(option);
      option.click();
      const accepted = () => [picked, label, label.split(',')[0]].some(v => C.sameOption(el.value, v));
      return await until(accepted, 2000) ? {status: 'filled', detail: 'Picked the matching suggestion'} : {status: 'manual', detail: 'Website changed/rejected the value; review this field'};
    }
    C.log('Error', 'No suggestion matched', {lastSuggestionCount: seen, ...shape(el)});
    closePanel(el); nativeSet(el, current);
    return {status: 'manual', detail: 'No matching suggestion; choose it manually'};
  }
  function parseDate(value) {
    const s=C.text(value);if(!s) return '';
    let y,m,d;let match=s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if(match) [,y,m,d]=match.map(Number);
    else {
      const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
      match=s.match(/^(\d{1,2})[\s/-]+([a-z]+|\d{1,2})[\s/,-]+(\d{4})$/i);
      if(match){d=+match[1];m=/^\d+$/.test(match[2])?+match[2]:months.indexOf(match[2].slice(0,3).toLowerCase())+1;y=+match[3];}
      else {match=s.match(/^([a-z]+)\s+(\d{1,2}),?\s+(\d{4})$/i);if(match){m=months.indexOf(match[1].slice(0,3).toLowerCase())+1;d=+match[2];y=+match[3];}}
    }
    const date=new Date(y,m-1,d,12);return y>1900&&m>0&&m<=12&&d>0&&date.getDate()===d?`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`:'';
  }
  async function calendarFill(el,saved) {
    const iso=saved.dateISO||parseDate(saved.value);if(!iso) return {status:'manual',detail:'Date format not recognised; choose this date once while recording'};
    const [year,month,day]=iso.split('-').map(Number);
    const toggle=el.closest('mat-form-field,.form-group,.text-group')?.querySelector('mat-datepicker-toggle button,button[aria-label*="calendar"]');
    if(!toggle) return {status:'manual',detail:'Calendar button not found'};
    toggle.click();
    const calendar=await until(()=>[...document.querySelectorAll('mat-calendar,.mat-calendar')].find(visible));
    if(!calendar) return {status:'manual',detail:'Calendar did not open'};
    const button=calendar.querySelector('.mat-calendar-period-button');button?.click();await sleep(100);
    let yearCell;
    for(let attempt=0;attempt<12;attempt++) {
      const cells=[...calendar.querySelectorAll('.mat-calendar-body-cell')];
      yearCell=cells.find(c=>C.text(c.textContent)===String(year));if(yearCell) break;
      const years=cells.map(c=>Number(C.text(c.textContent))).filter(n=>n>1900);
      if(!years.length) break;
      const nav=calendar.querySelector(year<Math.min(...years)?'.mat-calendar-previous-button':'.mat-calendar-next-button');
      if(!nav||nav.disabled)break;nav.click();await sleep(100);
    }
    if(!yearCell||yearCell.classList.contains('mat-calendar-body-disabled')){closePanel(el);return {status:'manual',detail:'Saved year is unavailable'};}
    yearCell.click();await sleep(100);
    const monthName=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][month-1];
    const monthCell=[...calendar.querySelectorAll('.mat-calendar-body-cell')].find(c=>C.text(c.textContent).toUpperCase()===monthName);
    if(!monthCell||monthCell.classList.contains('mat-calendar-body-disabled')){closePanel(el);return {status:'manual',detail:'Saved month is unavailable'};}
    monthCell.click();await sleep(100);
    const dayCell=[...calendar.querySelectorAll('.mat-calendar-body-cell')].find(c=>C.text(c.textContent)===String(day));
    if(!dayCell||dayCell.classList.contains('mat-calendar-body-disabled')){closePanel(el);return {status:'manual',detail:'Saved day is unavailable'};}
    dayCell.click();await sleep(160);
    return parseDate(el.value)===iso?{status:'filled',detail:'Date selected in calendar'}:{status:'manual',detail:'Calendar value did not match; review date'};
  }
  async function fileFill(el,files,overwrite) {
    if(el.files.length&&!overwrite) return {status:'skipped',detail:'Existing attachment kept'};
    if(!files.length)return {status:'manual',detail:'No saved file bytes; choose the file while recording'};
    const dt=new DataTransfer();
    for(const f of files){
      const bytes=Uint8Array.from(atob(f.data.split(',')[1]),c=>c.charCodeAt(0));
      if(bytes.length!==f.size) throw new Error('Saved file is incomplete; record it again');
      const accept=(el.accept||'').toLowerCase().split(',').map(s=>s.trim()).filter(Boolean);
      if(accept.length&&!accept.some(a=>a.startsWith('.')?f.name.toLowerCase().endsWith(a):a.endsWith('/*')?f.type.startsWith(a.slice(0,-1)):f.type===a)) return {status:'manual',detail:'Saved file type is not accepted by this upload'};
      dt.items.add(new File([bytes],f.name,{type:f.type,lastModified:f.lastModified}));
    }
    el.files=dt.files;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
    await sleep(200);return {status:'filled',detail:'File attached; verify the website finished uploading it'};
  }
  async function fill(el, saved, overwrite) {
    const f = describe(el);
    if (f.blocked || f.disabled) return {status: 'manual', detail: f.blocked || 'Edit this field yourself'};
    const current = f.value;
    if(f.type==='file')return fileFill(el,saved.fileData||[],overwrite);
    if (C.same(current, saved.value)) return {status: 'unchanged', detail: 'Already matches'};
    const phoneIsEmpty = f.type === 'phone-country' && !el.closest('.iti')?.querySelector('input[type="tel"]')?.value;
    if (!overwrite && !phoneIsEmpty && !C.empty(current) && current !== false) return {status: 'skipped', detail: 'Existing value kept'};
    const wanted = saved.value;
    let chosenText = '';
    if(f.widget==='datepicker')return calendarFill(el,saved);
    if (f.type === 'checkbox' || f.type === 'radio') {
      if (f.type === 'radio' && !wanted) return {status: 'skipped', detail: 'Only selected radio answers are replayed'};
      if (typeof wanted !== 'boolean') throw new Error('Saved value type does not match');
      if (current !== wanted) el.click();
    } else if (f.type === 'select' || f.type === 'multiselect') {
      const targets = Array.isArray(wanted) ? wanted : [wanted];
      const enabled = () => [...el.options].filter(o => !o.disabled);
      const choose = () => targets.map(t => C.pick(enabled(), o => o.textContent, t));
      const found = await waitForOption(enabled, () => { const all = choose(); return all.every(Boolean) ? all : null; }) || choose();
      if (found.some(o => !o)) return {status: 'manual', detail: 'Saved option missing or ambiguous'};
      [...el.options].forEach(o => { o.selected = found.includes(o); });
      el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true}));
    } else if (f.type === 'phone-country') {
      el.click();
      const iso = String(wanted).split('|')[0];
      const option = await until(() => [...(el.closest('.iti')?.querySelectorAll('.iti__country') || [])].find(o => o.querySelector(`.iti__${CSS.escape(iso)}`)));
      if (!option) { el.click(); return {status: 'manual', detail: 'Choose the saved phone country manually'}; }
      option.click();
    } else if (f.type === 'autocomplete') {
      return autocompleteFill(el, C.text(saved.optionLabel || wanted), current);
    } else if (f.type.startsWith('custom-')) {
      if (!await openSelect(el)) return {status: 'manual', detail: 'Dropdown did not open; current value restored'};
      if (f.type === 'custom-multiselect') {
        // Store individual option texts when the user opens a multiselect. Never split
        // on commas: a single option may contain commas.
        if (!Array.isArray(wanted)) { closePanel(el); return {status: 'manual', detail: 'Open this multiselect once while recording to learn its selections'}; }
        const choose = () => wanted.map(t => C.pick(optionsFor(el), optionText, t));
        const chosen = await waitForOption(() => optionsFor(el), () => { const all = choose(); return all.every(Boolean) ? all : null; }, () => panelFor(el));
        if (!chosen) { closePanel(el); return {status: 'manual', detail: 'Some saved options are unavailable'}; }
        for (const o of optionsFor(el)) if ((o.getAttribute('aria-selected') === 'true') !== chosen.includes(o)) o.click();
        closePanel(el);
        return {status: 'filled', detail: 'Selected saved options'};
      }
      const targetText=saved.optionLabel||wanted;
      const option = await findOption(el,targetText);
      if (!option) { C.log('Error', 'No matching option', {optionCount: optionsFor(el).length, panel: shape(panelFor(el))}); closePanel(el); return {status: 'manual', detail: 'No exact dropdown match; choose it manually'}; }
      chosenText = optionText(option);
      option.click();
    } else if (f.type === 'rich-text') {
      el.textContent = String(wanted); el.dispatchEvent(new Event('input', {bubbles: true}));
    } else {
      let text = String(wanted);
      if (f.type === 'date') text = parseDate(text) || text;
      if (f.type === 'number') text = text.replace(/,/g, '');
      nativeSet(el, text);
    }
    const accepted=()=>{
      const live=el.isConnected?el:scan().find(x=>x.data.key===f.key)?.el;
      if(!live)return false;
      const actual=value(live,f.type);
      return C.same(actual,wanted) || (f.type==='select' && C.sameOption(actual,wanted)) || (f.type==='date' && actual===parseDate(wanted)) || (f.type==='number' && actual===String(wanted).replace(/,/g,'')) || ((f.type.startsWith('custom-')||f.type==='autocomplete') && typeof actual==='string' && (C.sameOption(actual,saved.optionLabel||wanted)||!!chosenText&&C.sameOption(actual,chosenText)));
    };
    if(!await until(accepted,2000)) return {status: 'manual', detail: 'Website changed/rejected the value; review this field'};
    return {status: 'filled', detail: 'Filled'};
  }
  root.FormMemoryFields = {scan, describe, value, fill, visible, optionsFor, optionText, panelFor, selector, parseDate, fileFill};
})(globalThis);
