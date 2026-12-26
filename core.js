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
  const api = {text, norm, words, empty, placeholder, blocked, scope, key, same, canSave, validateRecord, hint, hints, match};
  root.FormMemoryCore = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
