# Robot Backup Compare

**[Open the live app](https://robot-backup-compare.vercel.app/)** · **[Private source repository](https://github.com/RichHendershot/robot-backup-compare)**

A read-only web app for comparing two extracted robot backup folders. It uses the orange and gray appearance, rotating sun/moon switch and animated orange circuit halos from KUKA Knowledge.

## Start here

Open the published link, or run the project locally:

**Mac:** Double-click `Start Mac.command`. If macOS will not run the shortcut, open Terminal in this project folder and run `python3 serve.py`.

**Windows:** Double-click `Start Windows.bat`. Alternatively, open PowerShell in this folder and run `py serve.py` (or `python serve.py`). Python 3 must be installed.

Open **http://127.0.0.1:8800/** and keep the terminal open. Stop the server with Ctrl+C. If that port is already in use, run `python3 serve.py --port 8801` on Mac or `py serve.py --port 8801` on Windows and open the printed address.

Run through a server rather than double-clicking `dist/index.html`; JavaScript modules and the comparison worker need HTTP. The local server requires no internet connection and serves only the app's `dist` folder.

## Backups inside the same project folder

Use **Folders** mode. For this layout:

```text
My Project/
  Backup Monday/
    KRC/...
  Backup Friday/
    KRC/...
```

Choose `Backup Monday` as A and `Backup Friday` as B. The app compares their contents relative to those selected roots. Do not select `My Project` for both sides, as that compares the same folder with itself.

## Compare two individual files

Choose **Files** mode, select one baseline file and one candidate file, then click **Compare files**. The files can live in the same folder and have different names. The selected pair is compared directly by bytes instead of matched by name. Reports identify both filenames. Switching modes clears the current selections and results. The demo returns to Folders mode.

## Compare your backups

1. Select **Folders** mode and extract each ZIP/archive into its own folder. Direct archive import is not included.
2. Choose **baseline folder (A)**: the earlier or trusted reference backup.
3. Choose **candidate folder (B)**: the later backup being reviewed.
4. Pick equivalent root folders. Their outer names can differ, but paths underneath must correspond. For example, select the two folders that both contain `KRC`, rather than `KRC` itself in just one backup.
5. Click **Compare backups**. Progress is shown; click Cancel comparison if needed.
6. Review totals, search relative paths, filter statuses or extensions, and select a file.
7. Export an HTML, CSV or JSON inventory, or save a text review for the selected file.

**Explore a demo** loads entirely fictional KRL/configuration files. These are demonstration text, not programs to run on a controller. The `examples` folders let you try the actual folder picker with the same data.

## Meaning of each status

- **Changed:** matching relative paths with different sizes or bytes.
- **Added:** present only in candidate B.
- **Removed:** present only in baseline A.
- **Identical:** all bytes match, regardless of timestamps.
- **Could not read:** a matching file could not be read; it is never counted as identical.

Paths are case-sensitive. Renames appear as an added and a removed file. Empty folders, timestamps, permissions, symlink targets and archive metadata are not compared. No robot connection, merging or restore operation is included. Comparison stays read-only; selected readable files can be handed off to Robot Program Explorer for deliberate editing.

## Text review

The side-by-side view aligns line numbers and highlights deletions and insertions. Changed-lines mode retains three lines of context around edits. The spacing checkbox affects this view only: exact byte status and totals never change. Encoding and line-ending information help explain byte changes with no visible line edits.

Text previews accept up to **2 MB and 12,000 lines per file**. Full-file byte comparisons still apply beyond these preview limits. For large rewrites, the viewer explicitly uses a single changed block instead of attempting expensive fine-grained alignment. Long views and file lists have Show more controls.

UTF-8 and BOM-marked UTF-16 are supported; undecodable UTF-8 falls back to Windows-1252, identified in the viewer. Binary detection is heuristic. Files recognized as binary have an exact byte status and no text preview. Text review normalizes line endings for alignment; it does not change the source files.

## Reports and privacy

All reports export the **entire comparison**, regardless of the current search/filter. Reports contain relative paths, statuses, sizes, errors, applied review rules, change groups and parsed position/frame/configuration differences; HTML and JSON include the two backup labels and comparison time. A saved text review includes the selected file's text and current spacing setting. It is a review document, not a patch to apply.

Selected file contents remain in tab memory. The app does not upload backups, run analytics, contact controllers or store file contents. Reload or Clear removes the selection. Theme, ignore rules and explicitly saved label profiles are stored locally. Review notes persist only if Remember review notes is enabled. Source file contents are not persisted by this app. The hosted page needs a network connection to load its assets; the local package works offline through its local server. Reports you download can contain sensitive filenames or program text, so share the report you intend to share.

## Source tour

- `dist/index.html` — accessible page structure and controls.
- `dist/styles.css` — responsive layout, surfaces and readable diff colors.
- `dist/appearance.css` / `appearance.js` — rotating theme switch and orange circuit animation; reduced-motion support.
- `dist/app.js` — folder selection, comparison workflow, filters, text viewer and exports.
- `dist/engine.mjs` — pure helpers for paths, chunked byte comparison, line alignment, encoding detection and CSV escaping.
- `dist/diff-worker.js` — performs line alignment away from the interface thread.
- `dist/demo.mjs` — fictional demo inputs.
- `tests/engine.test.mjs` — Node regression tests.
- `serve.py` — local server, restricted to `dist` and loopback.

No package installation or build step is required. To run tests with Node.js installed: `node --test tests/*.test.mjs`.

## Engineering scope

This tool identifies file differences and parses a limited set of literal source data; it does not validate robot behavior. Review controller/software applicability, dependencies and the original source context when evaluating edits. It is an independent utility, not a KUKA product.

## Hosting on Vercel

This is a static app: Framework **Other**, no build or install command, output directory **dist**. The root `vercel.json` declares these settings. Python, tests and fictional example folders are not served by the hosted app. The production URL is public; the source repository is private. Selecting a backup does not upload it or grant other visitors access to it.

The initial deployment was published directly from the reviewed source files. GitHub and Vercel are separate until a Vercel Git connection is explicitly configured; a push alone does not update this deployment.

## Ignore expected review differences

Expand **Review ignore rules** after comparing. Rules start disabled unless you previously enabled them in this browser.

- **Path patterns:** one per line. `*.log` matches filenames anywhere; `Logs/**` matches all paths under Logs; `**/cache/*.tmp` matches cache files at any depth. `*` stays within one path component, `**` crosses directories and `?` matches one character. Matching is case-insensitive; the underlying byte/path comparison is still case-sensitive.
- **Text-line rules:** one literal phrase per line, matched case-insensitively. The matching line is omitted only from the review text and timestamp-only assessment. These are not arbitrary regular expressions.
- **Known timestamp headers:** omits complete CREATE DATE, MODIFIED DATE, CREATED, MODIFIED, TIMESTAMP and BACKUP DATE header lines. Dates within ordinary program instructions are not removed by this preset.
- **Use logs + timestamp preset** fills a starting point; **Apply review rules** applies and remembers the controls.

Rules mark a path ignored or classify a changed file as “only ignored text lines differ.” Exact byte status never becomes Identical because of an ignore rule. Read errors always remain included. **Show ignored files** brings those paths back into the review. Original line numbers are retained in text previews after omitting lines. Reports always include the complete inventory and state which rules were applied, regardless of the current file filters. Selected ignored files may remain open until you select another file, with an explicit ignored note.

## Position-aware comparisons

Readable FANUC TP-style `.LS` listings expose changes in local P coordinates/joints, UF/UT and CONFIG. KUKA `.SRC`, `.DAT` and `.SUB` source can expose typed literal POS/E6POS, AXIS/E6AXIS and FRAME data. Group the file list by Program logic, Coordinates / joints, Frames / tools or Configuration. The selected-file panel shows parsed fields, before/after values and signed deltas above the full text difference.

Executable source changes are separated from recognized literal data blocks. Metadata, comments, unparsed expressions and formatting remain visible in the source diff. Dynamic expressions, live PR/register values, offsets and kinematics are not evaluated. External-axis units are not assumed. Duplicate position IDs are reported as ambiguous. Text analysis uses the same **2 MB / 12,000-line per-file** limits as previews; beyond those limits, the exact byte inventory remains available and semantic details are not claimed.

## Handoff reports

**Export report** produces HTML, JSON or CSV for the entire comparison, including ignored files, active rules, change groups and parsed position details. The standalone HTML report is printable and uses no remote assets or executable scripts. Position values are now included in reports; share them as source-derived engineering information. CSV serializes detailed position rows as JSON within its positionChanges field. **Save text diff** remains a separate source-text review document, not an executable patch.

## Move from comparison into editing

Select a readable file, choose **Candidate B** or **Baseline A**, then click **Open in Explorer**. The named Explorer tab receives original bytes and (for B) the A baseline directly through browser messaging. Files are never uploaded or included in the URL. Accept the import in Explorer before editing. Its Review changes dialog can compare the working draft against A or the imported candidate. Original filesystem handles are not transferred; reconnect the matching original deliberately in Explorer if you want to save back over it.

If the browser blocks the new tab, choose **Download editor package**, open Explorer, then **Import comparison**. This JSON package contains source bytes; keep it with the same care as the original files. Binary/compiled files cannot be edited as source. Direct transfer is limited to 2 MB per file; the package validator bounds and checks paths and contents. Local direct handoff expects Explorer running at `http://127.0.0.1:8802/`; use the downloaded package if you run it on another port.

New source modules: `dist/workbench.mjs` (shared literal-data analysis), `dist/review-tools.mjs` (ignore rules, structured reports), and `dist/transfer.mjs` (validated browser handoff). The demo now includes fictional FANUC LS and KUKA position/frame changes as well as timestamp-only changes.

## Workspace labels and label profiles

Expand **Workspace labels** to enter plant, project/job, cell, robot and backup date information. Compare has separate baseline/candidate dates; Explorer shows the imported version's backup date. Labels describe the current workspace and accompany handoffs and reports. They do not automatically identify a robot or verify applicability. Confirm them when selecting a different project. **Save label profile** stores only these labels locally; use the profile menu to reuse them. Profiles are not automatically applied to newly opened tabs. Clear current labels leaves saved profiles intact.

## File and backup fingerprints

Reports identify app versions and SHA-256 fingerprints. Compare hashes every selected file, including binary and large files, in 1 MB chunks. Each complete backup fingerprint hashes a canonical JSON list of `[relativePath, size, fileSha256]` entries sorted by case-sensitive path. Outer folder names, dates, empty directories and filesystem permissions are excluded. Changing an inner path, size or byte changes the fingerprint. File mode uses each selected file's actual name. A read failure is explicit and prevents a combined complete fingerprint for that side. If byte status and independently read hashes disagree, the file is marked unreadable rather than trusted.

Fingerprints describe the bytes read file by file; they do not make a live backup atomic or validate robot behavior. Keep originals stable while comparing. Identity labels remain user-supplied metadata.

## Review checklist and engineering notes

For a selected file pair, choose **Not reviewed**, **Reviewed**, **Needs investigation** or **Intentionally changed**, then enter engineering notes. Changes are held immediately in this tab and included in HTML, JSON and CSV reports. Filter the file list by review state; the progress line counts every state.

Notes are keyed by the relative path and exact baseline/candidate SHA-256 pair. The same filename with different content does not inherit a completed review. Files without usable hashes receive a session-specific key. **Remember review notes in this browser** is off by default; enabling it stores up to 2,000 review entries locally. Disabling it removes the saved note cache but keeps the current tab's notes. Export a report for a separate copy. Notes and saved label profiles can contain project information; neither is synced between devices or uploaded.

## Related-file handoff and returned drafts

**Include related files** is on by default beside Open in Explorer. For folder comparisons, the handoff scans readable KRL/LS/KAREL source (up to 32 MB), follows supported static calls, and includes same-location source/data companions. Same-directory call targets take priority. Ambiguous definitions across robots are not guessed. Source scan failures and package limits are listed as omitted related items in Explorer. The handoff is bounded to 20 files, 2 MB per file and 8 MB total decoded package bytes, including A baseline copies. Individual-file mode sends only the explicitly selected file.

In Explorer, edit the files and choose **Send drafts to Compare**. When the original Compare tab remains open, it receives a new **Explorer drafts ready for review** notice. Accept it to open a separate original-versus-draft review with per-file SHA-256 hashes, notes, position details and source differences. Original bytes are checked against the exact current comparison/session before claiming a match. The original A/B backup comparison, its annotations and disk files stay intact.

**Import draft review** opens an Explorer JSON package when tabs are closed or the apps are offline. Such a package includes both original and edited bytes. The app verifies that the included original bytes match their claimed SHA-256, then clearly identifies whether those originals also match the current A/B comparison. An independent imported package does not prove that its supplied original is your on-disk backup. The separate draft report can be exported as HTML.

New modules: `dist/session.mjs` holds identity, review models, streaming fingerprints and related-file planning; `dist/identity-ui.mjs` renders workspace labels and locally saved profiles. The raw comparison and save permissions remain separate from review metadata.
