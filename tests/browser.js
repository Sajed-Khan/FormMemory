const fixture = document.getElementById('fixture'), out = document.getElementById('results'), F = FormMemoryFields, C = FormMemoryCore;
const assert = (condition, message) => { if (!condition) throw new Error(message) };
document.getElementById('run').onclick = async () => {
  out.replaceChildren(); let passed = 0, failed = 0; document.getElementById('run').disabled = true;
  const check = async (name, fn) => { const li = document.createElement('li'); try { await fn(); passed++; li.textContent = 'PASS — ' + name; li.className = 'pass' } catch (e) { failed++; li.textContent = 'FAIL — ' + name + ': ' + e.message; li.className = 'fail' } out.append(li); document.getElementById('summary').textContent = passed + ' passed / ' + failed + ' failed'; };
  await check('Empty labels fall back to placeholders', async () => { fixture.innerHTML = '<div><label></label><input placeholder="Please Enter Your Full name as per passport"></div>'; assert(F.scan(fixture)[0].data.label === 'Please Enter Your Full name as per passport', 'Placeholder lost'); });
  await check('Questionnaire sibling text names custom selects', async () => { fixture.innerHTML = '<div><div>Marital Status</div><div class="control-field"><mat-select role="combobox"></mat-select></div></div>'; assert(F.scan(fixture)[0].data.label === 'Marital Status', 'Question lost'); });
  await check('Real input/change events update normal fields', async () => { fixture.innerHTML = '<label>Experience<input type="number"></label>'; const input = fixture.querySelector('input'); let changes = 0; input.onchange = () => changes++; assert((await F.fill(input, { value: '5' }, false)).status === 'filled' && changes === 1, 'Input event failed'); });
  await check('Dropdown trigger child opens and selects the exact option', async () => { fixture.innerHTML = '<label>Country</label><mat-select id="country" role="combobox" class="mat-select-empty"><div class="mat-select-trigger"><span class="mat-select-value-text">Select none</span></div></mat-select><div id="country-panel" role="listbox" hidden><div role="option">United Arab Emirates</div></div>'; const el = fixture.querySelector('mat-select'), panel = fixture.querySelector('[role=listbox]'); el.querySelector('.mat-select-trigger').onclick = () => panel.hidden = false; panel.firstChild.onclick = () => { el.classList.remove('mat-select-empty'); el.querySelector('span').textContent = 'United Arab Emirates'; panel.hidden = true }; assert((await F.fill(el, { value: 'United Arab Emirates' }, false)).status === 'filled', 'Dropdown failed'); });
  await check('Autocomplete commits before blur closes the suggestions', async () => { fixture.innerHTML = '<label>Location<input role="combobox" aria-controls="suggestions"></label><div id="suggestions" role="listbox" hidden><div role="option">Dubai</div></div>'; const input = fixture.querySelector('input'), panel = fixture.querySelector('[role=listbox]'); input.oninput = () => panel.hidden = false; input.onblur = () => panel.hidden = true; panel.firstChild.onclick = () => { input.value = 'Dubai'; panel.hidden = true }; assert((await F.fill(input, { value: 'Dubai' }, false)).status === 'filled', 'Autocomplete failed'); });
  await check('Read-only calendar selects year, month and day without timezone shift', async () => {
    fixture.innerHTML = '<mat-form-field><label>Date of Birth</label><input class="mat-datepicker-input" readonly><mat-datepicker-toggle><button>Open calendar</button></mat-datepicker-toggle></mat-form-field><mat-calendar class="mat-calendar" hidden><button class="mat-calendar-period-button">Choose month and year</button><div id="calendarCells"></div></mat-calendar>';
    const input = fixture.querySelector('input'), cal = fixture.querySelector('mat-calendar'), cells = fixture.querySelector('#calendarCells');
    fixture.querySelector('mat-datepicker-toggle button').onclick = () => cal.hidden = false;
    const cell = (text, click) => { cells.replaceChildren(); const el = document.createElement('div'); el.className = 'mat-calendar-body-cell'; el.textContent = text; el.onclick = click; cells.append(el); };
    cal.querySelector('button').onclick = () => cell('1995', () => cell('FEB', () => cell('14', () => { input.value = '14 Feb 1995'; cal.hidden = true })));
    assert((await F.fill(input, { value: '14 Feb 1995' }, false)).status === 'filled', 'Calendar failed'); assert(input.value === '14 Feb 1995', 'Date shifted');
  });
  await check('CV bytes persist in IndexedDB and replay into a real FileList', async () => {
    fixture.innerHTML = '<label>Resume<input type="file" accept=".txt"></label>';
    const file = { name: 'form-memory-test-cv.txt', type: 'text/plain', size: 12, lastModified: 0, data: 'data:text/plain;base64,' + btoa('Test CV only') };
    await FormMemoryFiles.put('self-test', 'cv', [file]); const stored = await FormMemoryFiles.get('self-test', 'cv');
    const input = fixture.querySelector('input'); let changed = false; input.onchange = () => changed = true;
    const result = await F.fileFill(input, stored, false); assert(result.status === 'filled' && changed, 'File attachment failed'); assert(await input.files[0].text() === 'Test CV only', 'File bytes differ'); await FormMemoryFiles.remove('self-test', 'cv');
  });
  await check('Photo file replay preserves PNG bytes and MIME type', async () => {
    fixture.innerHTML = '<label>Photo<input type="file" accept="image/*"></label>';
    const data = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=', file = { name: 'test-photo.png', type: 'image/png', size: atob(data).length, lastModified: 0, data: 'data:image/png;base64,' + data };
    const input = fixture.querySelector('input'); assert((await F.fileFill(input, [file], false)).status === 'filled', 'Photo failed'); assert(input.files[0].type === 'image/png' && input.files[0].size === file.size, 'Photo differs');
  });
  await check('OTP values are excluded from detection snapshots', async () => { fixture.innerHTML = '<div>Enter OTP<input value="123456"></div>'; assert(F.scan(fixture)[0].data.blocked && F.scan(fixture)[0].data.value === '', 'OTP leaked'); });
  await check('New step fields are detected after replacing the form', async () => { fixture.innerHTML = '<label>Notice period<textarea></textarea></label>'; assert(F.scan(fixture)[0].data.label === 'Notice period', 'Next step lost'); });
  fixture.replaceChildren(); document.getElementById('run').disabled = false; document.getElementById('summary').textContent = `Completed: ${passed} passed / ${failed} failed`;
};
