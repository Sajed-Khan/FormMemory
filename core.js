(function (root) {
  'use strict';
  const text = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const norm = value => text(value).normalize('NFKC').toLowerCase().replace(/[\u2013\u2014]/g, '-').replace(/[*:]+$/g, '').trim();
  const words = value => norm(String(value ?? '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' '));
  const empty = value => value == null || value === '' || (Array.isArray(value) && !value.length);
  const placeholder = value => /^(select|choose)(\s+(none|one|an?\s+.*|option|country|currency|period|value))?\s*[.\u2026]*$/i.test(text(value)) || /^--.*--$/.test(text(value));
  function blocked(field) {
    const s = words([field.label, field.name, field.id, field.autocomplete, field.placeholder, field.context].join(' '));
    if (field.type === 'password' || /\b(otp\d*|one time|verification|verify code|security code|authentication code|auth code|passcode|password|captcha|cvv|cvc|credit card|card number|cc number|cc exp)\b/.test(s) || /^(code|pin)$/i.test(text(field.label))) return 'Private authentication/payment field — never saved or filled';
    if (/\b(consent|terms and conditions|privacy policy|i agree|i accept|declaration)\b/.test(s)) return 'Consent — complete yourself';
    return '';
  }
  function scope(url, topUrl) {
    try {
      const u = new URL(url), top = new URL(topUrl || url);
      if (u.hostname === 'dicetek.talentrecruit.com' || (u.hostname === 'appcareer.talentrecruit.com' && (top.hostname === 'dicetek.talentrecruit.com' || norm(u.searchParams.get('sortName')) === 'dicetek'))) return 'dicetek.talentrecruit.com';
      if (u.hostname === 'appcareer.talentrecruit.com') return u.origin + '/' + norm(u.searchParams.get('sortName') || 'unknown');
      return u.origin;
    } catch { return ''; }
  }
  function key(field) {
    // Exact, semantic matching: generated Angular IDs and URL job IDs are never keys.
    return JSON.stringify([norm(field.section), norm(field.label), field.type, norm(field.name || '')]);
  }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  const hint = value => norm(value).replace(/^(please\s+)?(enter( your)?|start typing to choose|select|choose)\s+/,'');
  const useful = value => !!hint(value) && !/^(unlabelled field|none|dd[ /-]|choose date|date$|select none)/i.test(hint(value));
  const hints = f => [...new Set([f.label,f.placeholder,f.name,...(f.aliases||[])].filter(useful).map(hint))];
  const compatible = (a,b) => a===b || (['text','date','datepicker'].includes(a) && ['text','date','datepicker'].includes(b));
  function match(field, answers, currentFields = [field]) {
    if (field.blocked || field.ambiguous) return null;
    if (answers[field.key]) return answers[field.key];
    const candidates=Object.values(answers).filter(a=>!a.blocked && compatible(a.type,field.type) && (!a.section || !field.section || norm(a.section)===norm(field.section)) && hints(a).some(h=>hints(field).includes(h)));
    if(candidates.length!==1) return null;
    const a=candidates[0];
    const destinations=currentFields.filter(f=>compatible(f.type,a.type)&&(!a.section || !f.section || norm(a.section)===norm(f.section))&&hints(a).some(h=>hints(f).includes(h)));
    return destinations.length===1 ? a : null;
  }
  function canSave(field) { return !blocked(field) && !field.blocked && field.type !== 'file' && !field.ambiguous && !empty(field.value) && !(typeof field.value === 'string' && placeholder(field.value)); }
  function validateRecord(record) {
    return record && typeof record.key === 'string' && record.key.length < 2000 && typeof record.label === 'string' && record.label.length <= 600 && typeof record.type === 'string' && !blocked(record) && !record.blocked && record.type !== 'file' && !record.ambiguous && JSON.stringify(record.value ?? '').length <= 20000 && (typeof record.value === 'string' || typeof record.value === 'boolean' || (Array.isArray(record.value) && record.value.every(v => typeof v === 'string')));
  }
  // Shared profile: one answer per meaning, reused across websites.
  const concepts = [
    ['first_name', /^(first|given|fore) ?name$/], ['middle_name', /^middle ?name$/], ['last_name', /^(last|family|sur) ?name$/],
    ['full_name', /^(full ?name|name|candidate name|applicant name)$/], ['email', /^(e ?mail|e ?mail (address|id))$/],
    ['phone', /^(phone|mobile|telephone|contact|cell)( (number|no\.?))?$/], ['birth_date', /^(date of birth|birth ?date|dob)$/],
    ['gender', /^(gender|sex)$/], ['nationality', /^nationality$/], ['country', /^(country|country of residence)$/],
    ['city', /^(city|current city|town)$/], ['address', /^(address|street address|current address)$/],
    ['postal_code', /^(postal code|post code|postcode|zip|zip code)$/], ['linkedin', /^linked ?in( (url|profile|profile url|link))?$/],
    ['github', /^git ?hub( (url|profile|profile url|link))?$/], ['portfolio', /^(portfolio|personal website)( (url|link|website))?$/],
    ['current_company', /^(current|present) (company|employer|organi[sz]ation)( name)?$/],
    ['current_title', /^(current|present) (job title|designation|position|role)$/],
    ['notice_period', /^notice period( \(?(in )?days\)?)?$/], ['expected_salary', /^expected (salary|ctc)$/], ['current_salary', /^current (salary|ctc)$/],
    ['resume', /^(resume|cv|curriculum vitae|resume \/ attachment|(upload )?(your )?(resume|cv))$/], ['photo', /^(profile )?(photo|picture)$/]
  ];
  const autocompletes = {'given-name':'first_name','additional-name':'middle_name','family-name':'last_name',name:'full_name',email:'email','tel':'phone',bday:'birth_date','street-address':'address','address-level2':'city','postal-code':'postal_code','country-name':'country',country:'country'};
  const clean = v => words(v).replace(/^[\s*]+/, '').replace(/\s*\(?\bas (per|in|on)( your)? passport\b\)?/, '').replace(/\s*\(optional\)/, '').replace(/^(please )?((enter|select|choose|upload) )?(your )?/, '').replace(/[?.*:]+$/g, '').trim();
  const textual = ['text','email','tel','url','number','search','textarea','rich-text','date','datepicker','select','custom-select','autocomplete'];
  const group = type => textual.includes(type) ? 'value' : ['multiselect','custom-multiselect'].includes(type) ? 'multi' : type;
  function concept(f) {
    const auto = autocompletes[norm(f.autocomplete).split(' ').pop()];
    if (auto) return auto;
    const label = clean(f.label);
    return concepts.find(([, re]) => re.test(label))?.[0] || '';
  }
  function sharedId(f) {
    if (!f || f.structural) return '';
    const g = group(f.type), label = clean(f.label), question = clean(f.section);
    // Choices only mean something together with their question.
    if (g === 'radio') return question ? `radio|${question}|${label}` : '';
    if (g === 'checkbox') return label && !/^(yes|no)$/.test(label) || question ? `checkbox|${question}|${label}` : '';
    const known = concept(f);
    if (known) return `${g}|${known}`;
    return useful(f.label) ? `${g}|${question}|${label}` : '';
  }
  function profile(records) {
    const out = {}, chosen = {};
    for (const r of [...records].sort((a, b) => String(a.updatedAt || '').localeCompare(String(b.updatedAt || '')))) {
      const id = sharedId(r);
      if (!id || blocked(r) || r.ambiguous || empty(r.value)) continue;
      out[id] = r;
      if (r.type === 'radio' && r.value === true) chosen[clean(r.section)] = id;
    }
    for (const [id, r] of Object.entries(out)) if (r.type === 'radio' && chosen[clean(r.section)] !== id) delete out[id];
    return out;
  }
  // Radio buttons can reuse an answer first given in a text box or dropdown.
  const days = v => {
    const t = norm(v); if (/^immediate/.test(t)) return [0, 0];
    const n = t.match(/\d+/g); if (!n || !/day|week|month/.test(t)) return null;
    const unit = /month/.test(t) ? 30 : /week/.test(t) ? 7 : 1, low = n[0] * unit;
    if (/^(>|more|over|above)/.test(t)) return [low + 1, Infinity];
    return [low, (n[1] || n[0]) * unit];
  };
  function choiceFor(field, shared) {
    const question = {label: field.section}, known = concept(question);
    const saved = shared[known ? `value|${known}` : `value||${clean(field.section)}`];
    if (!saved) return null;
    const answer = saved.optionLabel || saved.value;
    const a = known === 'notice_period' && days(answer), o = a && days(field.label);
    const fits = o ? a[0] >= o[0] && a[1] <= o[1] : sameOption(field.label, answer);
    return fits ? {...saved, type: 'radio', value: true, optionLabel: undefined} : null;
  }
  function lookup(field, answers, shared, currentFields = [field]) {
    const local = match(field, answers, currentFields);
    if (local || field.blocked || field.ambiguous) return local;
    const id = sharedId(field);
    if (!id || currentFields.filter(f => sharedId(f) === id).length > 1) return null;
    return shared[id] || (field.type === 'radio' ? choiceFor(field, shared) : null);
  }
  const synonyms = [['uae','united arab emirates'],['usa','us','united states','united states of america'],['uk','united kingdom'],['male','m'],['female','f'],['immediate','immediately','0 days'],['1 month','30 days','one month'],['2 months','60 days','two months'],['3 months','90 days','three months']];
  synonyms.push(['czech republic','czechia']);
  const plain = v => norm(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\./g, '').replace(/[,()/-]/g, ' ').replace(/\s+/g, ' ').trim();
  // Words that do not change which place or choice is meant. "Democratic", "South" etc. do.
  const filler = ['of','the','republic','kingdom','state','federation'];
  const significant = v => { const all = plain(v).split(' '), kept = all.filter(w => !filler.includes(w)); return (kept.length ? kept : all).sort().join(' '); };
  function sameOption(a, b) {
    const x = plain(a), y = plain(b);
    return x === y || significant(a) === significant(b) || synonyms.some(s => [x, significant(a)].some(v => s.includes(v)) && [y, significant(b)].some(v => s.includes(v)));
  }
  // Exact wording wins; an equivalent wording is used only when exactly one option fits.
  function pick(options, textOf, wanted) {
    const exact = options.filter(o => plain(textOf(o)) === plain(wanted));
    const found = exact.length ? exact : options.filter(o => sameOption(textOf(o), wanted));
    return found.length === 1 ? found[0] : null;
  }
  // What to type into a search box: the part before the first comma, then single key words.
  function queries(label) {
    const first = text(label).split(',')[0].trim();
    const keywords = first.split(/\s+/).filter(w => w.length > 2 && !filler.includes(w.toLowerCase())).sort((a, b) => b.length - a.length);
    return [...new Set([first, ...keywords.slice(0, 2)])].filter(Boolean);
  }
  const colors = {Error:'#ff4d4f', Warn:'#ffa940', OK:'#52c41a', Info:'#40a9ff'};
  // Console log for debugging. Callers pass labels and page structure, never answer values.
  function log(level, message, details) {
    const line = [`%c[${level}]%c [FormMemory] ${message}`, `color:${colors[level]};font-weight:bold`, 'color:inherit'];
    console.log(...line, ...(details === undefined ? [] : [JSON.stringify(details)]));
  }
  const api = {pick, queries, log, concept, sharedId, profile, lookup, sameOption, group, text, norm, words, empty, placeholder, blocked, scope, key, same, canSave, validateRecord, hint, hints, match};
  root.FormMemoryCore = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
