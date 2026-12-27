'use strict';
(() => {
const C = FormMemoryCore, say = t => { document.getElementById('backupStatus').textContent = t; };
document.getElementById('backup').onclick = event => {
  const panel = document.getElementById('backupPanel');
  panel.hidden = !panel.hidden; event.currentTarget.setAttribute('aria-expanded', String(!panel.hidden));
};
document.getElementById('importButton').onclick = () => document.getElementById('import').click();
document.getElementById('export').onclick = async () => {
  try {
    const all = await chrome.storage.local.get(null), records = [];
    for (const [name, set] of Object.entries(all)) {
      if (!name.startsWith('answers:')) continue;
      for (const record of Object.values(set)) {
        const scope = name.slice(8);
        const fileData = record.type === 'file' ? await FormMemoryFiles.get(scope, record.key) : undefined;
        records.push({scope, record, fileData});
      }
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify({format: 'form-memory-backup', version: 1, records}, null, 2)], {type: 'application/json'}));
    const a = document.createElement('a'); a.href = url; a.download = 'FormMemory-backup.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000); say(`Exported ${records.length} answers.`);
  } catch (e) { say('Export failed: ' + e.message); }
};
const goodFile = f => typeof f.name === 'string' && Number.isInteger(f.size) && f.size <= 10 * 1024 * 1024 && /^data:[^,]*;base64,[A-Za-z0-9+/=]*$/.test(f.data);
document.getElementById('import').onchange = async event => {
  try {
    const backup = JSON.parse(await event.target.files[0].text());
    if (backup.format !== 'form-memory-backup' || !Array.isArray(backup.records)) throw new Error('This is not a Form Memory backup file');
    let added = 0, ignored = 0;
    for (const {scope, record, fileData} of backup.records) {
      const isFile = record?.type === 'file';
      const valid = typeof scope === 'string' && scope && record && record.key === C.key(record) &&
        (isFile ? !C.blocked(record) && Array.isArray(fileData) && fileData.length > 0 && fileData.length <= 3 && fileData.every(goodFile) : C.validateRecord(record));
      if (!valid) { ignored++; continue; }
      const name = `answers:${scope}`, set = (await chrome.storage.local.get(name))[name] || {};
      if (set[record.key] && String(set[record.key].updatedAt || '') >= String(record.updatedAt || '')) { ignored++; continue; }
      if (isFile) await FormMemoryFiles.put(scope, record.key, fileData);
      set[record.key] = record; await chrome.storage.local.set({[name]: set}); added++;
    }
    say(`Imported ${added} answers. ${ignored} were older, duplicate or invalid.`);
    document.getElementById('refresh').click();
  } catch (e) { say('Import failed: ' + e.message); }
  event.target.value = '';
};
})();
