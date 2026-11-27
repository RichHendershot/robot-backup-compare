# Verification

Verified using fictional data only. No customer or production robot backups were opened.

- 12 Node regression tests passed: relative paths, same-size byte edits, chunk boundaries, case-sensitive matching, unreadable files, cancellation, line reconstruction, whitespace, context, large rewrites, binary/legacy text and CSV formula escaping.
- JavaScript syntax checks passed for the app and worker; Python launcher syntax parsed successfully.
- Browser demo produced expected counts: 7 changed, 1 added, 1 removed, 3 identical, 0 unreadable.
- Real folder-picker flow tested against examples/Baseline and examples/Candidate and produced the same totals.
- Selected KRL text showed correct line numbers, insertion/deletion highlights and +2 / -1 count.
- Binary file status stayed changed with an explicit no-text-preview explanation.
- Spacing-only edits remained changed in file totals when spacing was ignored in the viewer.
- Combined path search and extension filter, and added-status filtering, returned expected results.
- JSON and HTML reports downloaded; downloaded inventory and metadata verified.
- Both themes, rotating slider, animated circuit halos, narrow single-column and wide dual-pane layouts checked. No horizontal page overflow observed.
- Help dialog and Clear tested. Clear disables comparison until both folders are selected again.
- No browser console errors observed.

Limits: no production-sized backup benchmark, mobile folder picker compatibility or robot-specific semantic validation was performed. Byte comparison is generic; KRL programs in the demo are fictional, not executable engineering examples.

## File / folder mode update

- Actual browser file pickers selected original.src and updated.src from the same folder; one changed pair and the expected line edit were shown.
- Exported JSON identifies file mode, both filenames and the single changed pair.
- Switching back to Folders mode cleared results and disabled Compare until both backup subfolders were selected.
- Selected Baseline and Candidate as sibling folders under examples; expected totals remained 7 changed, 1 added, 1 removed and 3 identical.
- No browser console errors observed.


## November 27 workbench update

- Both apps: 49 Node regression tests pass (31 Explorer, 18 Compare), including all prior save/codec/backup and byte-diff tests.
- Explorer: direct call and local-position navigation, KUKA literal-data linking, navigation history, filtered comment search, contextual syntax cards and position-delta review checked with fictional source.
- Compare: fictional FANUC coordinate/frame/configuration/logic changes, logs/timestamp ignore preset, unchanged exact byte totals, full HTML report download and editor-package download checked in the browser.
- End-to-end: Compare opens Explorer, sends the selected candidate and A baseline between tabs, Explorer displays acceptance before import, then reviews A versus imported B. Save to original remains disabled for unconnected imports.
- Downloaded report inspected on disk for full inventory, applied rules and numeric details.
- No real robot source or customer backup used in verification. Static text checks do not establish executable validity or motion safety.
