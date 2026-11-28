import {APP_VERSIONS,normalizeIdentity,identityLabel,normalizeReview,REVIEW_STATES,reviewKey,fingerprintRecords,manifestFingerprint,hashBytes,relatedSelection,catalogEntry} from './session.mjs';
import {bindIdentity} from './identity-ui.mjs';
import {changeOverview} from './workbench.mjs';
import {parseRules,reviewText,analyzeRecord,createReport} from './review-tools.mjs';
import {encodeBase64,decodeBase64,validateDraftPackage,allowedPeer} from './transfer.mjs';
import { indexFiles, comparisonMaps, compareMaps, STATUS_LABELS, alignRows, contextRows, reportRecords, csvCell, decodeText, textMetadata,textDiff } from './engine.mjs';
import { demoBackups } from './demo.mjs';
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
const size = value => value == null ? 'Not present' : value < 1024 ? value + ' B' : value < 1048576 ? (value / 1024).toFixed(1) + ' KB' : (value / 1048576).toFixed(1) + ' MB';
let a = null, b = null, records = [], selected = null, running = false, generation = 0, previewGeneration = 0;
let comparedAt = '', isDemo = false, worker = null, workerRequest = 0, visibleFiles = 200, visibleRows = 2000;
let previewData = null, activeDiff = null, compareMode = 'folders',rules=parseRules(),analysisGeneration=0,handoffWindow=null,handoffToken='',handoffPackage=null,handoffTarget='';
let comparisonSession=crypto.randomUUID(),manifests=null,pendingDraftPacket=null,draftRecords=[],draftProvenance='',notesCache=new Map(),rememberNotes=false;
const identityUI=bindIdentity($('identityHost'),'compare');
const compareLabel = () => compareMode === 'files' ? 'Compare files' : 'Compare backups';
const media = matchMedia('(prefers-color-scheme: dark)');
let preference = 'system';
try { preference = localStorage.getItem('robot-backup-compare-theme') || 'system'; } catch {}
function applyTheme() {
  const dark = preference === 'system' ? media.matches : preference === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  AppAppearance.syncButton($('themeToggle'), dark);
}
applyTheme(); media.addEventListener('change', applyTheme);
$('themeToggle').onclick = () => {
  preference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('robot-backup-compare-theme', preference); } catch {}
  applyTheme();
};
$('help').onclick = () => $('helpDialog').showModal();
$('closeHelp').onclick = () => $('helpDialog').close();
function message(text, error = false) { $('message').textContent = text; $('message').classList.toggle('error', error); }
function updateSources() {
  for (const [key, source] of [['A', a], ['B', b]]) {
    $('name' + key).textContent = source?.name || (compareMode === 'files' ? (key === 'A' ? 'Baseline file' : 'Candidate file') : (key === 'A' ? 'Earlier backup' : 'Later backup'));
    $('detail' + key).textContent = source ? source.map.size.toLocaleString() + (compareMode === 'files' ? ' file · ' : ' files · ') + size([...source.map.values()].reduce((sum, f) => sum + f.size, 0)) + (isDemo ? ' · Fictional demo' : ' · Selected locally') : (compareMode === 'files' ? 'Choose one file. Both files may be in the same folder and have different names.' : (key === 'A' ? 'Choose the earlier backup subfolder inside your project.' : 'Choose the later backup subfolder inside the same project, or another location.'));
  }
  $('compare').disabled = !a?.map.size || !b?.map.size;
  if (!running) $('compare').textContent = compareLabel();
}
function cancelPreview() { previewGeneration++; worker?.terminate(); worker = null; activeDiff = null; previewData = null; }
function resetResults() {
  generation++; analysisGeneration++;comparisonSession=crypto.randomUUID();manifests=null; running = false; cancelPreview(); records = []; selected = null;
  $('results').hidden = true; $('welcome').hidden = false;
  $('compare').textContent = compareLabel();
  for (const id of ['inputA','inputB','demo']) $(id).disabled = false;
  for (const radio of document.querySelectorAll('[name="compareMode"]')) radio.disabled = false;
}
function setCompareMode(mode) {
  resetResults(); a = null; b = null; isDemo = false; compareMode = mode;
  for (const radio of document.querySelectorAll('[name="compareMode"]')) radio.checked = radio.value === mode;
  for (const key of ['A','B']) {
    const input = $('input' + key), label = 'Choose ' + (key === 'A' ? 'baseline' : 'candidate') + (mode === 'files' ? ' file' : ' folder');
    input.value = ''; input.toggleAttribute('webkitdirectory', mode === 'folders'); input.multiple = mode === 'folders';
    input.setAttribute('aria-label', label); $('pick' + key).textContent = label;
  }
  $('sources').setAttribute('aria-label', mode === 'files' ? 'Choose two files' : 'Choose extracted backup folders');
  $('modeHint').textContent = mode === 'files' ? 'Choose any two individual files, even with different names or inside the same folder.' : 'Same project folder? Choose its earlier backup subfolder as A and its later backup subfolder as B.';
  $('selectionNote').textContent = mode === 'files' ? 'Select one file for each side. Your original files are never modified.' : 'Extract ZIP backups first. Select the two backup subfolders, not their shared project folder.';
  updateSources(); message(mode === 'files' ? 'Choose two files to compare directly.' : 'Choose two backup subfolders, or explore the fictional demo.');
}
for (const radio of document.querySelectorAll('[name="compareMode"]')) radio.onchange = () => setCompareMode(radio.value);
for (const key of ['A','B']) $('input' + key).onchange = event => {
  try {
    const source = indexFiles(event.target.files);
    if (compareMode === 'files') {
      if (source.map.size !== 1) throw new Error('Choose one file per side in Files mode.');
      source.name = [...source.map.values()][0].name;
    }
    if (!source.map.size) { message('No files were selected. Your current selection has been kept.'); return; }
    resetResults(); isDemo = false;
    if (key === 'A') a = source; else b = source;
    updateSources(); message(compareMode === 'files' ? 'File selected. Choose the other file and compare.' : 'Backup subfolder selected. Choose the other backup subfolder and compare.');
  } catch (error) { message(error.message, true); }
  event.target.value = '';
};
$('clear').onclick = () => { resetResults(); a = null; b = null; isDemo = false; updateSources(); message(compareMode === 'files' ? 'Cleared. Choose two files.' : 'Cleared. Choose two backup subfolders or explore the demo.'); };
$('demo').onclick = async () => {
  setCompareMode('folders'); const demo = demoBackups(); a = demo.a; b = demo.b; isDemo = true; updateSources(); await runComparison();
};
$('compare').onclick = () => {
  if (running) { resetResults(); updateSources(); message('Comparison cancelled. Your folder selections are still available.'); }
  else runComparison();
};
async function runComparison() {
  if (!a?.map.size || !b?.map.size) return;
  resetResults(); running = true; const token = generation;
  $('compare').textContent = 'Cancel comparison';
  for (const id of ['inputA','inputB','demo']) $(id).disabled = true;
  for (const radio of document.querySelectorAll('[name="compareMode"]')) radio.disabled = true;
  message('Comparing file contents…');
  try {
    const [leftMap, rightMap] = comparisonMaps(a, b, compareMode);
    const result = await compareMaps(leftMap, rightMap, (done, total) => {
      if (done % 10 === 0 || done === total) message('Comparing ' + done.toLocaleString() + ' of ' + total.toLocaleString() + ' files…');
    }, () => token !== generation);
    if (token !== generation) return;
    const analyzed=[];for(let i=0;i<result.length;i++){if(token!==generation)return;analyzed.push(await analyzeRecord(result[i],rules));if(i%20===0){message('Reviewing change groups '+(i+1)+' / '+result.length+'…');await new Promise(r=>setTimeout(r,0));}}if(token!==generation)return;const fingerprinted=await fingerprintRecords(analyzed,compareMode,(done,total)=>message('Fingerprinting '+done+' / '+total+' file pairs…'),()=>token!==generation);if(token!==generation)return;records=fingerprinted.records;manifests=fingerprinted.manifests;for(const record of records)record.review=normalizeReview(notesCache.get(annotationKey(record)));renderFingerprints(); comparedAt = new Date().toISOString();
    $('results').hidden = false; $('welcome').hidden = true;
    $('resultTitle').textContent = isDemo ? 'Fictional training comparison' : compareMode === 'files' ? 'File comparison' : 'Backup differences';
    $('status').value = 'all'; $('search').value = ''; visibleFiles = 200;
    $('extension').innerHTML = '<option value="all">All types</option>' + [...new Set(records.map(r => r.extension))].sort().map(ext => '<option value="' + esc(ext) + '">' + esc(ext) + '</option>').join('');
    renderStats(); renderFiles();
    const problem = records.filter(r => r.status === 'unreadable').length;
    message((isDemo ? 'Demo ready. ' : 'Comparison complete. ') + records.length.toLocaleString() + (compareMode === 'files' ? ' file pair reviewed.' : ' relative paths reviewed.') + (problem ? ' ' + problem + ' files could not be read; review them before relying on the totals.' : ' File status reflects exact bytes.'));
    const first = records.find(r => r.status === 'changed' && /\.src$/i.test(r.path)) || records.find(r => r.status !== 'unchanged') || records[0];
    if (first) selectFile(first.path);
  } catch (error) { if (token === generation) message('Comparison could not finish: ' + error.message, true); }
  finally {
    if (token === generation) {
      running = false; $('compare').textContent = compareLabel();
      for (const id of ['inputA','inputB','demo']) $(id).disabled = false;
  for (const radio of document.querySelectorAll('[name="compareMode"]')) radio.disabled = false;
      updateSources();
    }
  }
}
function renderStats() {
  const entries = [['changed','Changed'],['added','Added'],['removed','Removed'],['unchanged','Identical'],['unreadable','Could not read']];
  $('stats').innerHTML = entries.map(([status, name]) => '<div class="stat ' + status + '"><strong>' + records.filter(r => r.status === status).length.toLocaleString() + '</strong><span>' + name + '</span></div>').join('');
}
function filteredRecords() {
  const query = $('search').value.trim().toLowerCase(), status = $('status').value, ext = $('extension').value,group=$('changeGroup').value,reviewState=$('reviewStateFilter').value;
  return records.filter(r => (reviewState==='all'||normalizeReview(r.review).state===reviewState)&&($('showIgnored').checked||!r.ignored)&&(group==='all'||group==='logic'&&r.overview?.logicChanged||group!=='logic'&&r.overview?.positions.some(p=>p.category===group))&&(!query || r.path.toLowerCase().includes(query)) && (ext === 'all' || r.extension === ext) && (status === 'everything' || (status === 'all' ? r.status !== 'unchanged' : r.status === status)));
}
function renderFiles() {
  renderReviewProgress();const files = filteredRecords();
  $('fileCount').textContent = files.length.toLocaleString() + ' / ' + records.length.toLocaleString()+' · '+records.filter(r=>r.ignored).length+' ignored';
  $('fileList').innerHTML = files.length ? files.slice(0, visibleFiles).map(r => {
    const parts = r.path.split('/'), name = parts.pop(), dir = parts.join('/') || 'Root folder';
    return '<button class="file-item" data-path="' + esc(r.path) + '" aria-current="' + (selected?.path === r.path) + '"><span class="file-top"><span class="file-name">' + esc(name) + '</span><span class="badge ' + r.status + '">' + STATUS_LABELS[r.status] + '</span></span><span class="file-dir">' + esc(dir) + '</span><span class="change-tags">'+esc((r.overview?.labels||[]).join(' · '))+(r.ignored?' · Ignored':'')+'</span><span class="review-badge">'+esc(REVIEW_STATES[normalizeReview(r.review).state])+'</span></button>';
  }).join('') + (files.length > visibleFiles ? '<button class="secondary load-more" data-more="true">Show more files</button>' : '') : '<div class="no-preview">No files match these filters.</div>';
}
$('fileList').onclick = event => {
  const button = event.target.closest('button'); if (!button) return;
  if (button.dataset.more) { visibleFiles += 200; renderFiles(); }
  else selectFile(button.dataset.path);
};
for (const id of ['search','status','extension','showIgnored','changeGroup','reviewStateFilter']) $(id).addEventListener(id === 'search' ? 'input' : 'change', () => { visibleFiles = 200; renderFiles(); });
async function selectFile(path) {
  cancelPreview(); const token = previewGeneration;
  selected = records.find(r => r.path === path); if (!selected) return;renderAnnotation();
  visibleRows = 2000; renderFiles();
  $('empty').hidden = true; $('fileReview').hidden = false;
  $('selectedPath').textContent = selected.path;
  $('selectedStatus').textContent = STATUS_LABELS[selected.status];
  $('selectedMeta').textContent = 'A: ' + size(selected.before?.size) + '   /   B: ' + size(selected.after?.size);
  $('labelA').textContent = 'A · ' + a.name; $('labelB').textContent = 'B · ' + b.name;
  $('diffSummary').textContent = ''; $('exportDiff').disabled = true;$('openExplorer').disabled=true;$('downloadReview').disabled=true;renderSemantic();
  $('diffView').innerHTML = '<div class="no-preview">Reading text preview…</div>';
  $('previewNote').textContent = 'File content stays in this browser.';
  if (selected.status === 'unreadable') { noPreview('This file could not be read. ' + selected.error); return; }
  if ([selected.before,selected.after].some(f => f && f.size > 2 * 1024 * 1024)) { noPreview('Text preview is limited to 2 MB per file. The file comparison above still covers the full contents.'); return; }
  try {
    const values = await Promise.all([selected.before, selected.after].map(async file => file ? decodeText(await file.arrayBuffer()) : { text:'', encoding:'Not present' }));
    if (token !== previewGeneration) return;
    if (values.some(value => value === null)) { noPreview('Binary content detected. File status is based on an exact byte comparison; no text preview is available.'); return; }
    if (values.some(value => value.text.split(/\r\n|\r|\n/).length > 12000)) { noPreview('Text preview is limited to 12,000 lines per file. The full file was still compared byte for byte.'); return; }
    $('openExplorer').disabled=false;$('downloadReview').disabled=false;previewData = { before: values[0].text, after: values[1].text, encodingA: values[0].encoding, encodingB: values[1].encoding };
    await computePreview(token);
  } catch (error) { if (token === previewGeneration) noPreview('Preview unavailable: ' + error.message); }
}
function noPreview(text) { $('previewNote').textContent = text; $('diffView').innerHTML = '<div class="no-preview">' + esc(text) + '</div>'; }
function computePreview(token = previewGeneration) {
  if (!previewData) return;
  worker?.terminate(); worker = new Worker('./diff-worker.js', { type:'module' });
  const id = ++workerRequest;
  $('diffView').innerHTML = '<div class="no-preview">Calculating line differences…</div>';
  $('exportDiff').disabled = true;
  worker.onmessage = event => {
    if (token !== previewGeneration || event.data.id !== id) return;
    if (event.data.error) { noPreview(event.data.error); return; }
    activeDiff = event.data.result;for(const op of activeDiff.ops){if(op.a)op.a=filteredA.lineMap[op.a-1]??op.a;if(op.b)op.b=filteredB.lineMap[op.b-1]??op.b;} $('exportDiff').disabled = false; renderDiff(); worker.terminate(); worker = null;
  };
  worker.onerror = () => { if (token === previewGeneration) noPreview('The text comparison worker could not start. Open this app through its local server or hosted link.'); worker?.terminate(); worker = null; };
  const filteredA=reviewText(previewData.before,rules),filteredB=reviewText(previewData.after,rules);worker.postMessage({ id, before:filteredA.text, after:filteredB.text, ignoreSpacing:$('ignoreWhitespace').checked });
}
$('ignoreWhitespace').onchange = () => { visibleRows = 2000; computePreview(); };
$('changesOnly').onchange = () => { visibleRows = 2000; if (activeDiff) renderDiff(); };
function renderDiff() {
  const diff = activeDiff;
  $('diffSummary').textContent = '+' + diff.added + ' / −' + diff.removed + ' lines';
  let note = 'A: ' + previewData.encodingA + ' · ' + textMetadata(previewData.before) + ' | B: ' + previewData.encodingB + ' · ' + textMetadata(previewData.after) + '. ';
  if(rules.enabled)note+='Review text rules active: ignored lines are omitted; displayed line numbers refer to original source. ';if (diff.coarse) note += 'Large rewrite: the changed middle is shown as one block to keep the preview responsive. ';
  if ($('ignoreWhitespace').checked) note += 'Spacing ignored in this view only. ';
  if (!diff.added && !diff.removed && selected.status === 'changed') note += 'Bytes differ but no line edits are visible with these settings. Check spacing, encoding, BOM and line endings. ';
  $('previewNote').textContent = note;
  let rows = contextRows(alignRows(diff.ops), $('changesOnly').checked);
  if (!diff.added && !diff.removed && $('changesOnly').checked) {
    $('diffView').innerHTML = '<div class="no-preview">No line changes in this view. Turn off “Changed lines only” to read the text.</div>'; return;
  }
  function cell(op, side) {
    const value = side === 'left' ? op?.left : op?.right;
    const number = side === 'left' ? op?.a : op?.b;
    const type = op?.type;
    return '<td class="' + (type === 'delete' ? 'deleted' : type === 'insert' ? 'inserted' : '') + '">' + (op ? '<div class="code-line"><span class="line-number">' + (number ?? '') + '</span><span class="line-text">' + esc(value) + '</span></div>' : '') + '</td>';
  }
  $('diffView').innerHTML = '<table class="diff-table"><tbody>' + rows.slice(0,visibleRows).map(row => row.gap ? '<tr class="gap-row"><td colspan="2">' + row.gap + ' unchanged lines hidden</td></tr>' : '<tr>' + cell(row.left,'left') + cell(row.right,'right') + '</tr>').join('') + '</tbody></table>' + (rows.length > visibleRows ? '<button id="moreRows" class="secondary load-more">Show more lines (' + (rows.length-visibleRows) + ' remaining)</button>' : '');
  if ($('moreRows')) $('moreRows').onclick = () => { visibleRows += 2000; renderDiff(); };
}
function download(name, text, mime) {
  const url = URL.createObjectURL(new Blob([text], { type:mime }));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('export').onclick = () => {
 if(!records.length||running)return;const format=$('reportFormat').value,metadata={mode:compareMode,comparedAt,baseline:a.name,candidate:b.name,fictionalDemo:isDemo,rules,identity:identityUI.get(),appVersions:APP_VERSIONS,fingerprints:manifests,basis:'Exact bytes and complete inventory. Ignore rules affect review inclusion only. Static literal data analysis, not motion validation.'};
 download('backup-comparison-'+comparedAt.slice(0,10)+'.'+format,createReport(records,metadata,format),format==='html'?'text/html;charset=utf-8':format==='json'?'application/json':'text/csv;charset=utf-8');message('Exported the complete inventory, active review rules and parsed change details, including ignored files.');
};
$('exportDiff').onclick = () => {
  if (!activeDiff || !selected) return;
  const header = ['Robot Backup Compare — text review', 'Path: ' + selected.path, 'Workspace: '+identityLabel(identityUI.get()),'App versions: '+JSON.stringify(APP_VERSIONS),'SHA-256 A: '+(selected.hashes?.before||'Unavailable'),'SHA-256 B: '+(selected.hashes?.after||'Unavailable'),'Review: '+REVIEW_STATES[normalizeReview(selected.review).state],'Notes: '+normalizeReview(selected.review).notes, 'A: ' + a.name, 'B: ' + b.name, 'Compared: ' + comparedAt, 'Spacing ignored: ' + $('ignoreWhitespace').checked, 'Line endings: A ' + textMetadata(previewData.before) + '; B ' + textMetadata(previewData.after), 'Review rules: '+JSON.stringify(rules), 'Review document only; not an executable patch.', ''];
  const text = activeDiff.ops.map(op => (op.type==='delete'?'-':op.type==='insert'?'+':' ') + ' ' + (op.type==='insert'?op.right:op.left)).join('\n');
  download(selected.path.split('/').pop() + '-review.txt', header.join('\n') + '\n' + text, 'text/plain;charset=utf-8');
};
updateSources();

function renderSemantic(){const overview=selected?.overview;$('semanticReview').innerHTML=(selected?.ignored?'<p class="ignored-note">Ignored in the review: '+esc(selected.ignoreReason)+'. Exact byte status is retained.</p>':'')+(!overview?'<p class="muted">'+esc(selected?.analysisError||'No supported text analysis for this file, or it exceeds analysis limits.')+'</p>':'<h4>'+esc(overview.labels.join(' · ')||'No parsed changes')+'</h4><p class="muted">Static literal data review. Source differences remain below; expressions and runtime values are not evaluated.</p>'+(overview.positions.length?'<div class="semantic-table"><table><thead><tr><th>Position</th><th>Field / group</th><th>Baseline A</th><th>Candidate B</th><th>Delta</th></tr></thead><tbody>'+overview.positions.slice(0,500).map(v=>'<tr><td>'+esc(v.id)+'</td><td>'+esc(v.field)+'<small>'+esc(v.category)+'</small></td><td>'+esc(v.before)+'</td><td>'+esc(v.after)+'</td><td>'+esc(v.delta===null?'—':(v.delta>0?'+':'')+Number(v.delta.toFixed(6))+(v.unit?' '+v.unit:''))+'</td></tr>').join('')+'</tbody></table></div>'+(overview.positions.length>500?'<p>First 500 rows shown; the full report contains all parsed rows.</p>':''):''));}
function readRuleControls(){return parseRules({enabled:$('rulesEnabled').checked,paths:$('rulePaths').value,lines:$('ruleLines').value,timestamps:$('ruleTimestamps').checked});}
function syncRuleControls(){$('rulesEnabled').checked=rules.enabled;$('rulePaths').value=rules.paths.join('\n');$('ruleLines').value=rules.lines.join('\n');$('ruleTimestamps').checked=rules.timestamps;$('ruleSummary').textContent=rules.enabled?'On':'Off';}
try{const saved=JSON.parse(localStorage.getItem('robot-compare-rules')||'null');if(saved)rules=parseRules({...saved,paths:saved.paths.join('\n'),lines:saved.lines.join('\n')});}catch{}syncRuleControls();
$('rulePreset').onclick=()=>{$('rulesEnabled').checked=true;$('rulePaths').value='*.log\nLogs/**';$('ruleTimestamps').checked=true;$('ruleStatus').textContent='Preset loaded. Apply review rules to update the review.';};
$('applyRules').onclick=async()=>{if(running){message('Wait for comparison to finish before changing rules.');return;}let next;try{next=readRuleControls();}catch(error){$('ruleStatus').textContent=error.message;return;}const token=generation,analysisToken=++analysisGeneration;$('applyRules').disabled=true;$('export').disabled=true;$('compare').disabled=true;$('ruleStatus').textContent='Applying review rules…';try{const updated=[];for(const record of records){updated.push(await analyzeRecord(record,next));if(token!==generation||analysisToken!==analysisGeneration)return;}rules=next;records=updated;try{localStorage.setItem('robot-compare-rules',JSON.stringify(rules));}catch{}syncRuleControls();if(records.length){const path=selected?.path;renderStats();renderFiles();if(path)await selectFile(path);}$('ruleStatus').textContent=records.filter(r=>r.ignored).length+' files ignored for review. Exact statuses and report inventory are unchanged.';}catch(error){$('ruleStatus').textContent='Rules could not be applied: '+error.message;}finally{$('applyRules').disabled=false;$('export').disabled=false;updateSources();}};
async function editorPackage(){
 const record=selected,baselineName=a?.name,candidateName=b?.name,mode=compareMode,side=$('handoffSide').value,source=side==='after'?b:a,sessionId=comparisonSession,include=$('includeRelated').checked,recordSnapshot=records.slice(),identity=identityUI.get();if(!record)throw new Error('Select a readable source file first.');const file=record[side];if(!file)throw new Error('That version is not present. Choose the available side.');
 const selectedPath=mode==='files'?file.name:record.path,files=[],skipped=[],catalog=[];let scanBytes=0,total=0;
 if(include&&mode==='folders')for(const [path,item] of source.map){if(!/\.(?:src|dat|sub|ls|kl)$/i.test(path)||item.size>2*1048576)continue;if(scanBytes+item.size>32*1048576){skipped.push({path,reason:'Related-source scan limit (32 MB)'});continue;}scanBytes+=item.size;try{const decoded=decodeText(await item.arrayBuffer());if(decoded)catalog.push(catalogEntry(path,decoded.text));}catch(e){skipped.push({path,reason:'Related source could not be read'});}if(catalog.length%30===0)await new Promise(r=>setTimeout(r,0));}
 const plan=include&&mode==='folders'?relatedSelection(catalog,selectedPath):{paths:[selectedPath],skipped:[]};if(!plan.paths.includes(selectedPath))plan.paths.unshift(selectedPath);skipped.push(...plan.skipped);
 for(const path of plan.paths){const item=path===selectedPath?file:source.map.get(path),origin=path===selectedPath?record:recordSnapshot.find(r=>r.path===path);try{if(!item||item.size>2*1048576)throw new Error('File exceeds 2 MB or is unavailable');const bytes=await item.arrayBuffer();if(!decodeText(bytes))throw new Error('Binary / compiled content is excluded');const originHash=hashBytes(bytes);if(origin?.hashes?.[side]&&origin.hashes[side]!==originHash)throw new Error('File changed after comparison; reopen a stable backup');let baselineBytes;if(side==='after'&&origin?.before&&origin.before.size<=2*1048576){const original=await origin.before.arrayBuffer();if(decodeText(original))baselineBytes=original;}const amount=bytes.byteLength+(baselineBytes?.byteLength||0);if(total+amount>8*1048576)throw new Error('8 MB package limit');total+=amount;files.push({path,filename:item.name,bytes:encodeBase64(bytes),originHash,sourcePath:origin?.path||path,sourceSide:side,review:normalizeReview(origin?.review),...(baselineBytes?{baselineBytes:encodeBase64(baselineBytes)}:{})});}catch(e){if(path===selectedPath)throw e;skipped.push({path,reason:e.message});}}
 identity.backupDate=side==='after'?identity.candidateDate:identity.baselineDate;return {app:'robot-review-package',version:1,sessionId,identity,appVersions:APP_VERSIONS,baseline:baselineName,candidate:side==='after'?candidateName:baselineName,selectedPath,files,skipped};
}
$('downloadReview').onclick=async()=>{try{const data=await editorPackage();download('robot-editor-review.json',JSON.stringify(data), 'application/json');message('Editor package downloaded. In Explorer choose Import comparison, select this JSON file, and accept the import.');}catch(error){message(error.message,true);}};
$('openExplorer').onclick=()=>{if(!selected)return;handoffToken=crypto.randomUUID();handoffPackage=editorPackage();handoffPackage.catch(()=>{});handoffTarget=location.hostname==='127.0.0.1'||location.hostname==='localhost'?'http://127.0.0.1:8802':'https://robot-program-explorer.vercel.app';handoffWindow=window.open(handoffTarget+'/#review-transfer='+encodeURIComponent(handoffToken),'robot-program-explorer-review');if(!handoffWindow){message('The browser blocked the editor tab. Use Download editor package, then Import comparison in Explorer.',true);return;}message('Explorer opened. Accept the comparison import there; file data travels only between these browser tabs.');};
window.addEventListener('message',async event=>{if(!handoffWindow||event.source!==handoffWindow||event.origin!==handoffTarget||!allowedPeer(event.origin,'explorer')||event.data?.token!==handoffToken)return;try{if(event.data.type==='robot-draft-package'){offerDrafts(event.data.package);event.source.postMessage({type:'robot-drafts-received',token:event.data.token},event.origin);return;}if(event.data.type==='robot-review-ready'){const packet=await handoffPackage;handoffWindow.postMessage({type:'robot-review-package',token:handoffToken,package:packet},handoffTarget);}else if(event.data.type==='robot-review-received'){handoffPackage=null;message('Comparison received by Explorer. Accept the import in its tab to begin editing.');}}catch(error){message('Editor handoff failed: '+error.message,true);}});

function annotationKey(record){return reviewKey(record.path,record.before?(record.hashes?.before||'unavailable:'+comparisonSession):null,record.after?(record.hashes?.after||'unavailable:'+comparisonSession):null);}
try{rememberNotes=localStorage.getItem('robot-compare-remember-notes')==='true';if(rememberNotes)notesCache=new Map(JSON.parse(localStorage.getItem('robot-compare-review-notes')||'[]').slice(0,2000).map(([key,value])=>[key,normalizeReview(value)]));}catch{}$('rememberNotes').checked=rememberNotes;
function persistNotes(){if(!rememberNotes)return;try{localStorage.setItem('robot-compare-review-notes',JSON.stringify([...notesCache].slice(-2000)));$('annotationStatus').textContent='Review notes stored in this browser for this exact file pair.';}catch(error){$('annotationStatus').textContent='Notes remain in this tab, but local storage failed. Export a report to keep them.';}}
$('rememberNotes').onchange=()=>{rememberNotes=$('rememberNotes').checked;try{localStorage.setItem('robot-compare-remember-notes',String(rememberNotes));if(!rememberNotes)localStorage.removeItem('robot-compare-review-notes');else persistNotes();}catch{}$('annotationStatus').textContent=rememberNotes?'Review notes stored locally. Export a report for an independent copy.':'Notes stay in this tab; saved browser notes were removed. Export to keep them.';};
function renderReviewProgress(){const counts=Object.keys(REVIEW_STATES).map(state=>records.filter(r=>normalizeReview(r.review).state===state).length+' '+REVIEW_STATES[state].toLowerCase());$('reviewProgress').textContent=counts.join(' · ');}
function renderAnnotation(){if(!selected)return;const review=normalizeReview(selected.review);$('reviewState').value=review.state;$('reviewNotes').value=review.notes;$('selectedHashes').innerHTML=['before','after'].map(side=>'<p>'+esc(side==='before'?'A':'B')+': <code>'+esc(selected.hashes?.[side]||(selected[side]?'Unavailable':'Not present'))+'</code></p>').join('');$('annotationStatus').textContent=rememberNotes?'Notes are remembered locally for this exact path and SHA-256 pair.':'Notes stay in this tab. Export a report to keep a copy.';}
for(const id of ['reviewState','reviewNotes'])$(id).addEventListener(id==='reviewNotes'?'input':'change',()=>{if(!selected)return;selected.review=normalizeReview({state:$('reviewState').value,notes:$('reviewNotes').value,updatedAt:new Date().toISOString()});notesCache.set(annotationKey(selected),selected.review);persistNotes();renderFiles();});
function renderFingerprints(){if(!manifests)return;$('fingerprintSummary').innerHTML='<strong>Backup fingerprints · SHA-256</strong>'+['before','after'].map(side=>'<details><summary>'+esc(side==='before'?'Baseline A':'Candidate B')+' · '+manifests[side].files+' files · '+(manifests[side].complete?'Complete':'INCOMPLETE')+'</summary><code>'+esc(manifests[side].sha256||'No complete fingerprint: one or more files could not be hashed.')+'</code></details>').join('')+'<small>Paths, sizes and full file hashes form each fingerprint. Empty folders, permissions and timestamps are excluded. File-by-file reads are not an atomic controller snapshot. App '+APP_VERSIONS.compare+'</small>';}
function offerDrafts(data){const packet=validateDraftPackage(data);let matched=0;for(const file of packet.files){const record=records.find(r=>r.path===(file.sourcePath||file.path)),side=file.sourceSide||'after';if(packet.sessionId===comparisonSession&&record?.hashes?.[side]===file.originHash)matched++;}draftProvenance=matched===packet.files.length?'All original fingerprints match the current comparison.':'Independent draft package: '+matched+' / '+packet.files.length+' originals match this current comparison. Review uses the original bytes supplied in the package; it does not replace A or B.';pendingDraftPacket=packet;$('returnedDraftNotice').hidden=false;$('returnedDraftDescription').textContent=packet.files.length+' draft file(s) · '+identityLabel(packet.identity)+'. '+draftProvenance;}
$('dismissReturnedDrafts').onclick=()=>{pendingDraftPacket=null;$('returnedDraftNotice').hidden=true;};
$('draftImport').onchange=async event=>{try{const file=event.target.files[0];if(!file)return;if(file.size>12*1048576)throw new Error('Draft package exceeds 12 MB.');offerDrafts(JSON.parse(await file.text()));}catch(error){message(error.message,true);}event.target.value='';};
$('acceptReturnedDrafts').onclick=async()=>{if(!pendingDraftPacket)return;const packet=pendingDraftPacket;draftRecords=[];for(const file of packet.files){const original=decodeBase64(file.originalBytes),draft=decodeBase64(file.bytes),before=new File([original],file.filename),after=new File([draft],file.filename),hashes={before:hashBytes(original),after:hashBytes(draft)};const row=await analyzeRecord({path:file.path,before,after,status:hashes.before===hashes.after?'unchanged':'changed',extension:file.filename.match(/\.[^.]+$/)?.[0]?.toLowerCase()||'',hashes,review:file.review},parseRules());draftRecords.push(row);}draftRecords.packet=packet;draftRecords.provenance=draftProvenance;$('draftProvenance').textContent=draftProvenance+' · '+identityLabel(packet.identity);$('draftReviewRows').innerHTML=draftRecords.map((r,i)=>'<tr><td>'+esc(r.path)+'<small>SHA-256 original '+esc(r.hashes.before)+'</small><small>SHA-256 draft '+esc(r.hashes.after)+'</small></td><td>'+esc(REVIEW_STATES[normalizeReview(r.review).state])+'<small>'+esc(r.review.notes)+'</small></td><td>'+esc(r.overview?.labels.join(' · ')||'No parsed changes')+'</td><td><button class="secondary" data-draft-index="'+i+'">Inspect</button></td></tr>').join('');$('draftReviewDialog').showModal();await inspectDraft(0);};
async function inspectDraft(index){const r=draftRecords[index];if(!r)return;const [left,right]=await Promise.all([r.before,r.after].map(async file=>decodeText(await file.arrayBuffer())));$('draftReviewPath').textContent=r.path;if(!left||!right){$('draftDiff').textContent='Binary content cannot be shown as source.';return;}const diff=textDiff(left.text,right.text),rows=contextRows(alignRows(diff.ops),true);$('draftPositionSummary').innerHTML='<p>'+esc(r.overview?.labels.join(' · ')||'No parsed changes')+'</p>'+(r.overview?.positions.length?'<table class="draft-review-table"><thead><tr><th>Position</th><th>Field</th><th>Original</th><th>Draft</th><th>Delta</th></tr></thead><tbody>'+r.overview.positions.slice(0,500).map(v=>'<tr><td>'+esc(v.id)+'</td><td>'+esc(v.field)+'</td><td>'+esc(v.before)+'</td><td>'+esc(v.after)+'</td><td>'+esc(v.delta===null?'—':Number(v.delta.toFixed(6))+(v.unit?' '+v.unit:''))+'</td></tr>').join('')+'</tbody></table>':'');const cell=(op,side)=>'<td class="'+(op?.type==='insert'?'inserted':op?.type==='delete'?'deleted':'')+'">'+(op?'<small>'+esc(side==='left'?op.a:op.b)+'</small>'+esc(side==='left'?op.left:op.right):'')+'</td>';$('draftDiff').innerHTML='<table><tbody>'+rows.slice(0,2500).map(row=>row.gap?'<tr><td colspan="2">'+row.gap+' unchanged lines hidden</td></tr>':'<tr>'+cell(row.left,'left')+cell(row.right,'right')+'</tr>').join('')+'</tbody></table>'+(rows.length>2500?'<p>First 2,500 rows shown; full drafts remain available in Explorer.</p>':'');}
$('draftReviewRows').onclick=event=>{const button=event.target.closest('[data-draft-index]');if(button)inspectDraft(Number(button.dataset.draftIndex));};$('closeDraftReview').onclick=()=>$('draftReviewDialog').close();
$('exportDraftReport').onclick=()=>{if(!draftRecords.length)return;const packet=draftRecords.packet,metadata={mode:'Explorer draft review',comparedAt:new Date().toISOString(),baseline:'Original imported version',candidate:'Explorer working draft',identity:packet.identity,appVersions:APP_VERSIONS,provenance:draftRecords.provenance,fingerprints:Object.fromEntries(['before','after'].map(side=>[side,manifestFingerprint(draftRecords.map(r=>({path:r.path,size:r[side].size,sha256:r.hashes[side]})))])),rules:parseRules()};download('explorer-draft-review.html',createReport(draftRecords,metadata,'html'),'text/html;charset=utf-8');};
const incomingDraftToken=new URLSearchParams(location.hash.slice(1)).get('draft-transfer');window.addEventListener('message',event=>{if(!incomingDraftToken||!window.opener||event.source!==window.opener||!allowedPeer(event.origin,'explorer')||event.data?.type!=='robot-draft-package'||event.data.token!==incomingDraftToken)return;try{offerDrafts(event.data.package);window.opener.postMessage({type:'robot-drafts-received',token:incomingDraftToken},event.origin);}catch(e){message(e.message,true);}});if(incomingDraftToken&&window.opener){const origin=document.referrer?new URL(document.referrer).origin:'https://robot-program-explorer.vercel.app';if(allowedPeer(origin,'explorer'))window.opener.postMessage({type:'robot-draft-ready',token:incomingDraftToken},origin);}
