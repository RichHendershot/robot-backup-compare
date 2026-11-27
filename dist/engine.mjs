// Pure comparison helpers: usable by both the browser and Node's test runner.
export const STATUS_LABELS = { changed: 'Changed', added: 'Added', removed: 'Removed', unchanged: 'Identical', unreadable: 'Could not read' };
export function extension(path) {
  const name = path.split('/').pop();
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot).toLowerCase() : '(no extension)';
}
export function indexFiles(files) {
  const map = new Map();
  let root = '';
  for (const file of files) {
    const relative = file.webkitRelativePath || file.name;
    const parts = relative.split('/');
    if (parts.length > 1) root ||= parts[0];
    const path = parts.length > 1 ? parts.slice(1).join('/') : parts[0];
    if (!path) continue;
    if (map.has(path)) throw new Error('Duplicate relative path: ' + path + '. Choose one backup root folder.');
    map.set(path, file);
  }
  return { map, name: root || 'Selected files' };
}
// Explicit pairing lets file mode compare different names without classifying a rename.
export function comparisonMaps(a, b, mode) {
  if (mode !== 'files') return [a.map, b.map];
  if (a.map.size !== 1 || b.map.size !== 1) throw new Error('Choose exactly one file for A and one for B.');
  const before = [...a.map.values()][0], after = [...b.map.values()][0];
  const label = before.name === after.name ? before.name : before.name + ' vs ' + after.name;
  return [new Map([[label, before]]), new Map([[label, after]])];
}
export async function equalBytes(a, b, cancelled = () => false) {
  if (a.size !== b.size) return false;
  const chunkSize = 1024 * 1024;
  for (let offset = 0; offset < a.size; offset += chunkSize) {
    if (cancelled()) throw new Error('Comparison cancelled');
    const [x, y] = await Promise.all([a.slice(offset, offset + chunkSize).arrayBuffer(), b.slice(offset, offset + chunkSize).arrayBuffer()]);
    const left = new Uint8Array(x), right = new Uint8Array(y);
    for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return false;
  }
  return true;
}
export async function compareMaps(a, b, progress = () => {}, cancelled = () => false) {
  const paths = [...new Set([...a.keys(), ...b.keys()])].sort();
  const records = [];
  for (let i = 0; i < paths.length; i++) {
    if (cancelled()) throw new Error('Comparison cancelled');
    const path = paths[i], before = a.get(path), after = b.get(path);
    let status, error;
    if (!before) status = 'added';
    else if (!after) status = 'removed';
    else {
      try { status = await equalBytes(before, after, cancelled) ? 'unchanged' : 'changed'; }
      catch (e) { if (cancelled()) throw e; status = 'unreadable'; error = e.message; }
    }
    records.push({ path, status, extension: extension(path), before, after, error });
    progress(i + 1, paths.length);
    // Give rendering, cancellation and input events time even for small files.
    if (i % 30 === 0) await new Promise(resolve => setTimeout(resolve, 0));
  }
  return records;
}
export function decodeText(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (data[0] === 255 && data[1] === 254) return { text: new TextDecoder('utf-16le').decode(data), encoding: 'UTF-16 LE' };
  if (data[0] === 254 && data[1] === 255) return { text: new TextDecoder('utf-16be').decode(data), encoding: 'UTF-16 BE' };
  let controls = 0;
  for (const byte of data) {
    if (byte === 0) return null;
    if (byte < 32 && byte !== 9 && byte !== 10 && byte !== 13 && byte !== 12) controls++;
  }
  if (controls > Math.max(2, data.length * .01)) return null;
  try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(data), encoding: 'UTF-8' }; }
  catch { return { text: new TextDecoder('windows-1252').decode(data), encoding: 'Windows-1252 (fallback)' }; }
}
function lines(text) { return text === '' ? [] : text.split(/\r\n|\n|\r/); }
export function textDiff(before, after, ignoreSpacing = false) {
  const a = lines(before), b = lines(after);
  const normalize = line => ignoreSpacing ? line.replace(/[\t ]+/g, ' ').trim() : line;
  const aa = a.map(normalize), bb = b.map(normalize);
  let start = 0, endA = a.length, endB = b.length;
  while (start < endA && start < endB && aa[start] === bb[start]) start++;
  while (endA > start && endB > start && aa[endA - 1] === bb[endB - 1]) { endA--; endB--; }
  const ops = [];
  for (let i = 0; i < start; i++) ops.push({ type: 'equal', a: i + 1, b: i + 1, left: a[i], right: b[i] });
  const n = endA - start, m = endB - start;
  let coarse = false;
  if (n * m > 1500000) {
    // Bounded fallback keeps very large rewrites responsive and never invents matches.
    coarse = true;
    for (let i = start; i < endA; i++) ops.push({ type: 'delete', a: i + 1, left: a[i] });
    for (let j = start; j < endB; j++) ops.push({ type: 'insert', b: j + 1, right: b[j] });
  } else {
    const width = m + 1, table = new Uint32Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      table[i * width + j] = aa[start + i] === bb[start + j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && aa[start + i] === bb[start + j]) {
        ops.push({ type: 'equal', a: start + i + 1, b: start + j + 1, left: a[start + i], right: b[start + j] }); i++; j++;
      } else if (i < n && (j === m || table[(i + 1) * width + j] >= table[i * width + j + 1])) {
        ops.push({ type: 'delete', a: start + i + 1, left: a[start + i] }); i++;
      } else { ops.push({ type: 'insert', b: start + j + 1, right: b[start + j] }); j++; }
    }
  }
  for (let i = endA, j = endB; i < a.length; i++, j++) ops.push({ type: 'equal', a: i + 1, b: j + 1, left: a[i], right: b[j] });
  return { ops, coarse, removed: ops.filter(x => x.type === 'delete').length, added: ops.filter(x => x.type === 'insert').length };
}
export function alignRows(ops) {
  const rows = [];
  for (let i = 0; i < ops.length;) {
    if (ops[i].type === 'equal') { rows.push({ left: ops[i], right: ops[i], equal: true }); i++; continue; }
    const left = [], right = [];
    while (i < ops.length && ops[i].type !== 'equal') {
      (ops[i].type === 'delete' ? left : right).push(ops[i]); i++;
    }
    for (let j = 0; j < Math.max(left.length, right.length); j++) rows.push({ left: left[j], right: right[j], equal: false });
  }
  return rows;
}
export function contextRows(rows, changedOnly) {
  if (!changedOnly) return rows;
  const keep = new Set();
  for (let i = 0; i < rows.length; i++) if (!rows[i].equal) for (let j = Math.max(0, i - 3); j <= Math.min(rows.length - 1, i + 3); j++) keep.add(j);
  const result = []; let skipped = 0;
  for (let i = 0; i < rows.length; i++) {
    if (!keep.has(i)) { skipped++; continue; }
    if (skipped) result.push({ gap: skipped });
    skipped = 0; result.push(rows[i]);
  }
  if (skipped) result.push({ gap: skipped });
  return result;
}
export function reportRecords(records) {
  return records.map(r => ({ path: r.path, status: r.status, type: r.extension, baselineBytes: r.before?.size ?? null, candidateBytes: r.after?.size ?? null, error: r.error || '' }));
}
export function csvCell(value) {
  let s = String(value ?? '');
  // Spreadsheet formula injection protection for untrusted filenames.
  if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
export function textMetadata(text) {
  const crlf = (text.match(/\r\n/g) || []).length;
  const lf = (text.match(/(?<!\r)\n/g) || []).length;
  const cr = (text.match(/\r(?!\n)/g) || []).length;
  const endings = [crlf && 'CRLF', lf && 'LF', cr && 'CR'].filter(Boolean).join(' + ') || 'No line breaks';
  return endings;
}
