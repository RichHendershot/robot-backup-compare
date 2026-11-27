import test from 'node:test';
import assert from 'node:assert/strict';
import { indexFiles, comparisonMaps, equalBytes, compareMaps, textDiff, alignRows, contextRows, decodeText, csvCell, textMetadata } from '../dist/engine.mjs';
const file = text => new Blob([text]);
test('matches relative paths independently of outer backup folder names', () => {
  const f = { name:'demo.src', webkitRelativePath:'Backup A/KRC/demo.src' };
  assert.equal(indexFiles([f]).map.get('KRC/demo.src'), f);
  assert.throws(() => indexFiles([f,f]), /Duplicate/);
});
test('byte comparison catches same-size edits and crosses chunk boundaries', async () => {
  assert.equal(await equalBytes(file('abc'),file('abd')),false);
  assert.equal(await equalBytes(file('abc'),file('abc')),true);
  assert.equal(await equalBytes(file(''),file('')),true);
  const a = new Uint8Array(1048580), b = new Uint8Array(a); b[b.length-1]=1;
  assert.equal(await equalBytes(file(a),file(b)),false);
});
test('all statuses, case-sensitive paths and unreadable files are explicit', async () => {
  const broken = {size:1,slice(){throw new Error('permission revoked')}};
  const a = new Map([['same',file('a')],['edit',file('a')],['gone',file('x')],['Case',file('x')],['bad',broken]]);
  const b = new Map([['same',file('a')],['edit',file('b')],['new',file('n')],['case',file('x')],['bad',file('x')]]);
  const rows = await compareMaps(a,b);
  assert.deepEqual(Object.fromEntries(rows.map(r=>[r.path,r.status])),{Case:'removed',bad:'unreadable',case:'added',edit:'changed',gone:'removed',new:'added',same:'unchanged'});
});
test('cancellation does not yield a partial successful report', async () => {
  await assert.rejects(compareMaps(new Map([['x',file('a')]]),new Map(),()=>{},()=>true), /cancelled/);
});
test('diff preserves source lines, handles repeated lines and inserts', () => {
  for (let k=0;k<60;k++) {
    const a=Array.from({length:k%11+1},(_,i)=>String((i+k)%4)).join('\n');
    const b=Array.from({length:k%9+1},(_,i)=>String((i+2*k)%5)).join('\n');
    const {ops}=textDiff(a,b);
    assert.equal(ops.filter(o=>o.type!=='insert').map(o=>o.left).join('\n'),a);
    assert.equal(ops.filter(o=>o.type!=='delete').map(o=>o.right).join('\n'),b);
    for(const o of ops) if(o.type==='equal') assert.equal(o.left,o.right);
  }
});
test('spacing affects preview only and line endings are reported', () => {
  assert.equal(textDiff('x = 1',' x   = 1 ',true).added,0);
  assert.equal(textDiff('x = 1',' x   = 1 ').added,1);
  assert.equal(textDiff('a\r\nb\r\n','a\nb\n').added,0);
  assert.equal(textMetadata('a\r\nb\n'),'CRLF + LF');
});
test('aligned replacements pair both line numbers and context hides distant equals', () => {
  const diff=textDiff('a\nb\nc','a\nx\nc');
  const row=alignRows(diff.ops)[1];
  assert.equal(row.left.a,2);assert.equal(row.right.b,2);
  const many=alignRows(textDiff(Array(30).fill('a').join('\n'),Array(30).fill('a').join('\n')).ops);
  assert.deepEqual(contextRows(many,true),[{gap:30}]);
});
test('large rewrites use bounded fallback and retain every line', () => {
  const d=textDiff(Array(1300).fill('a').join('\n'),Array(1300).fill('b').join('\n'));
  assert.equal(d.coarse,true); assert.equal(d.added,1300); assert.equal(d.removed,1300);
});
test('binary rejection, UTF-16 and legacy decoding', () => {
  assert.equal(decodeText(new Uint8Array([0,1,2])),null);
  assert.equal(decodeText(new Uint8Array([255,254,65,0])).text,'A');
  assert.match(decodeText(new Uint8Array([233])).encoding,/fallback/);
});
test('CSV filenames cannot become spreadsheet formulas', () => {
  assert.equal(csvCell('=SUM(1,2)'), '"\'=SUM(1,2)"');
  assert.equal(csvCell('a"b'), '"a""b"');
});

test('file mode explicitly pairs different names in the same folder', async () => {
  const before=new File(['old'], 'original.src'), after=new File(['new'], 'updated.src');
  const a={map:new Map([[before.name,before]])}, b={map:new Map([[after.name,after]])};
  const [left,right]=comparisonMaps(a,b,'files');
  const rows=await compareMaps(left,right);
  assert.equal(rows.length,1);assert.equal(rows[0].status,'changed');
  assert.equal(rows[0].before.name,'original.src');assert.equal(rows[0].after.name,'updated.src');
  assert.equal(rows[0].path,'original.src vs updated.src');
  const same=new File(['old'],'another-name.dat');
  const [x,y]=comparisonMaps(a,{map:new Map([[same.name,same]])},'files');
  assert.equal((await compareMaps(x,y))[0].status,'unchanged');
  assert.throws(()=>comparisonMaps({map:new Map()},b,'files'),/exactly one/);
});
test('folder mode retains independent relative paths under sibling backups', async () => {
  const a={map:new Map([['KRC/program.src',file('a')]])},b={map:new Map([['KRC/program.src',file('b')]])};
  const [left,right]=comparisonMaps(a,b,'folders');
  assert.equal(left,a.map);assert.equal(right,b.map);
  assert.equal((await compareMaps(left,right))[0].status,'changed');
});
