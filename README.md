# Robot Backup Compare

Compare two robot backups, individual files, or robot folders inside the same project.

**[Open live app](https://robot-backup-compare.vercel.app/)** · [User guide](docs/USER_GUIDE.md) · [Verification](VERIFICATION.md)

## Features

- Added, removed, changed, and identical files with text differences.
- KUKA/FANUC position-change summaries and configurable review filters.
- SHA-256 fingerprints, workspace labels, and review notes.
- HTML/JSON reports and file handoff to [Program Explorer](https://robot-program-explorer.vercel.app/).
- Light/dark themes with reduced-motion support.

## Get started

Open the live app and try the demo, or select a **Baseline A** and **Candidate B**. Run the comparison, filter the results, then select a file to review its changes. Export a report when finished.

For local use, extract the repository and run from its folder:

- **macOS:** `python3 serve.py`
- **Windows:** `py serve.py`

Open **http://127.0.0.1:8800/** and keep the terminal open. The example backups are fictional training data.

## Development

Plain HTML, CSS, and JavaScript modules. Python 3 is needed only for the optional local server; Node.js runs the tests:

```sh
node --test tests/*.test.mjs
```

Selected backup contents are processed in the browser. Comparing is read-only; exported reports and transfer packages can contain filenames and source data. Static differences do not establish robot program validity or motion safety. Independent utility; not affiliated with KUKA or FANUC.
