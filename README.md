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

Paths are case-sensitive. Renames appear as an added and a removed file. Empty folders, timestamps, permissions, symlink targets and archive metadata are not compared. No robot connection, editing, merging or restore operation is included.

## Text review

The side-by-side view aligns line numbers and highlights deletions and insertions. Changed-lines mode retains three lines of context around edits. The spacing checkbox affects this view only: exact byte status and totals never change. Encoding and line-ending information help explain byte changes with no visible line edits.

Text previews accept up to **2 MB and 12,000 lines per file**. Full-file byte comparisons still apply beyond these preview limits. For large rewrites, the viewer explicitly uses a single changed block instead of attempting expensive fine-grained alignment. Long views and file lists have Show more controls.

UTF-8 and BOM-marked UTF-16 are supported; undecodable UTF-8 falls back to Windows-1252, identified in the viewer. Binary detection is heuristic. Files recognized as binary have an exact byte status and no text preview. Text review normalizes line endings for alignment; it does not change the source files.

## Reports and privacy

All reports export the **entire comparison**, regardless of the current search/filter. Inventory reports contain relative paths, statuses and file sizes, plus errors where applicable; HTML and JSON include the two backup labels and comparison time. A saved text review includes the selected file's text and current spacing setting. It is a review document, not a patch to apply.

Selected file contents remain in tab memory. The app does not upload backups, run analytics, contact controllers or store file contents. Reload or Clear removes the selection. Only theme preference is saved in localStorage. The hosted page needs a network connection to load its assets; the local package works offline through its local server. Reports you download can contain sensitive filenames or program text, so share the report you intend to share.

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

No package installation or build step is required. To run tests with Node.js installed: `node --test tests/engine.test.mjs`.

## Engineering scope

This tool identifies file differences; it does not understand or validate robot behavior. Review controller/software applicability, dependencies and the original source context when evaluating edits. It is an independent utility, not a KUKA product.

## Hosting on Vercel

This is a static app: Framework **Other**, no build or install command, output directory **dist**. The root `vercel.json` declares these settings. Python, tests and fictional example folders are not served by the hosted app. The production URL is public; the source repository is private. Selecting a backup does not upload it or grant other visitors access to it.

The initial deployment was published directly from the reviewed source files. GitHub and Vercel are separate until a Vercel Git connection is explicitly configured; a push alone does not update this deployment.
