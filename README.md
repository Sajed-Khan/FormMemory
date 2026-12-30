# Form Memory 1.9

1.9: the popup reconnects frames itself, and writes a `[FormMemory]` connection log to the application tab console.

1.8: runs on all https sites by default (replaces the per-site enable steps below), matches more label wordings, keeps shared answers out of other sites' embedded frames, and stops recording when a tab changes website.

1.7: reads labels on Workable-style forms, ignores required stars and "as per passport", and fills radio choices from saved answers.

1.6: all dropdown types wait for slow lists (up to 20 seconds), search by key words, and accept equivalent wording.

1.5: suggestion boxes are searched by the first part of the saved answer; export/import is inside the popup.

1.4: better dropdown opening, console log (filter for `FormMemory`), dark popup.

## New in 1.3

- Answers are reused across websites, matched by meaning (for example Mobile and Phone). This replaces the separate-storage behaviour described below. Forget removes the answer everywhere.
- Fill rechecks the page up to twice and retries empty fields.
- Fields with nothing saved get a red outline.
- "Export / import answers" saves or restores all answers and files. The backup is not encrypted.
- Other websites still need "Enable on this website" once.
- Not yet tested in a live browser.

# Form Memory 1.2

Personal Brave/Chrome extension that records answers directly from job application forms and reuses them on request. No AI, server, account or runtime install is needed.

## 1.2 replay fixes

This update prunes obsolete iframe connections instead of repeating misleading Page changed messages. It waits for upload activity and temporarily disabled controls, reacquires replacement controls, and retries failed non-file fills once. Upload waiting is bounded to 15 seconds; very slow parsers may still need Fill again after completion. Files are never automatically retried.

Dropdowns support Angular panels without listbox roles, keyboard/host fallbacks, in-panel search, bounded virtual-list scrolling, and delayed selection verification. Only exact options are selected. Grouped salary controls retain their own labels; radio matching respects the parent question. Preview/Reupload text no longer renames file fields. JSON includes extension version, progress, frame errors and per-field results after filling.

Existing saved answers and file bytes are retained. No need to record all answers again. Fields that were never saved still need recording once. Version 1.2 was verified with automated fixtures only; no computer-use tools were used for this update.

## First install

Place the FormMemory folder at your preferred permanent location. Open `brave://extensions`, turn on Developer mode, click Load unpacked and select the folder directly containing manifest.json. Pin the extension, then refresh any application tab that was already open.

## Record on the website

Click **Start recording**, close the popup and complete the website normally. The extension learns populated fields and later edits, including framework updates that do not fire normal input events. Use Next and Back yourself; recording remains on for that browser tab across application steps. Close the tab, restart the browser, or click Pause to stop recording. Saved data persists.

Field identification tries nonempty associated labels, ARIA labels, nearby question text, placeholders, titles, form names and stable IDs. The TalentRecruit questionnaire's `.control-field` question text is supported. Truly unnamed controls receive a structural identifier tied to the exact form layout. Such fallback matches are intentionally invalidated if the form structure changes. Repeated indistinguishable labels still require manual review.

The **This page** view shows each field's type, identification source, saved value and fill result. **Saved** lists stored answers from all visited steps for the current site. **JSON** shows saved records, detected field identities, save timestamps where available, and file metadata. Download JSON exports answers and metadata, not file contents; this version does not import JSON.

## CV and profile photo

With recording enabled, select your CV and photo through the website's upload controls. TalentRecruit's resume drop zone is also supported. The extension stores the file bytes locally in its IndexedDB database, separately from answer JSON. Limit: 10 MB per file, at most 3 files per control.

Open the popup and wait until the filename and size say **saved locally** before leaving the page. On later applications, **Fill this page** reconstructs the saved File objects and attaches them to the matching file inputs. This can immediately start the website's normal upload/parser process. Check that the site's upload and resume parsing have finished before proceeding; if parsing overwrites answers, run Fill again afterward. File extension/MIME accept restrictions are respected. Saved file contents are never included in the JSON viewer or download.

**Forget file** removes its saved bytes and metadata. Selecting the file again with recording enabled saves a new copy. Local storage is not encrypted.

## Fill later applications

On each page, click **Fill this page**, wait for progress to finish, then review the results and click Next yourself. The progress bar counts processed fields, including fields needing manual attention; 100% does not mean all answers were available or accepted. The separate counts distinguish filled, missing/manual and kept/skipped values. Before any fill, the bar shows saved coverage of the current page.

Existing website values are preserved by default. Enable **Replace existing answers** to overwrite them. The default phone country can be replaced when its adjacent number is empty. Missing dropdown options are never guessed. Dropdowns use their actual trigger; autocomplete waits for an exact suggestion before committing. Angular read-only datepickers use year/month/day selection rather than writing a UTC date string.

To update a saved answer, edit it on the website with recording enabled. Forget removes it; normal background sampling will not immediately recreate it. Editing the field, or explicitly restarting recording, can learn it again. Clearing a website input alone does not delete its saved answer.

## Manual steps and privacy

- OTP, passwords, security/payment codes and consent controls remain excluded. The extension never reads your email, solves CAPTCHA, clicks Next, accepts terms or submits an application.
- Answers and files remain in this browser profile. No analytics, cloud sync or AI API. Clicking Fill puts saved information into the destination website.
- The Dicetek outer page and embedded TalentRecruit page are both supported. Other sites require explicit enablement and use separate answer storage. Unusual widgets, closed shadow roots and additional cross-origin iframe hosts may need adapters.
- The old installed extension was inspected on the real questionnaire. The earlier 1.1 adapters were exercised in Brave against local fixtures, including real FileList/DataTransfer and IndexedDB. The 1.2 changes were tested with automated fixtures only. The updated unpacked extension has not yet been run end to end on a live Dicetek application. See VERIFICATION.md for exact scope.

## Development

`npm install --ignore-scripts` installs the test-only JSDOM 20.0.3 dependency. `npm test` runs tests. The extension itself needs neither command. Open `tests/browser.html` in Brave to run additional adapter tests without sending data to a job website.

Runtime files: core.js (matching and exclusions), fields.js (DOM controls), content.js (record/refill lifecycle), background.js (tab messages and answer storage), assets.js (file database), popup.html/popup.js/popup.css/popup-v11.css (viewer and progress). No external runtime scripts.
