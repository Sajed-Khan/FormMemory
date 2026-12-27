# Form Memory 1.2 verification

The supplied diagnostic export shows 18 of 19 first-page fields already matched saved records. No personal answer values or uploaded files from that export are included in this release.

Automated regression coverage includes stale iframe pruning, no-active-frame errors, disabled/replaced controls, delayed resume parsing before replay, grouped salary identities, question-scoped radio migration, stable file labels, generic date labels, searchable Angular overlays, keyboard fallback, virtual scrolling, delayed dropdown updates and replaced dropdown hosts. Existing recording, storage, JSON, file, OTP and consent tests remain included.

51 Node/JSDOM tests passed. Runtime JavaScript syntax, manifest references and ZIP contents were checked. Tests use synthetic answers. Upload ordering uses a simulated parser; this is not a live TalentRecruit integration test.

No computer-use tools were used for version 1.2. The earlier 10 Brave fixture checks applied to 1.1, not this release. Live 1.2 behavior is still unverified.

Install by replacing files in the same unpacked extension directory and clicking Reload at brave://extensions. Do not remove the extension. Refresh the application when ready, then use Fill this page. Retest both application steps. If a control still fails, export JSON after filling so its result and progress are included. Slow resume parsing beyond the bounded 15-second wait can require another fill after parsing finishes. OTP and submission stay manual.
