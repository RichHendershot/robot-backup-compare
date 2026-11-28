export const CATALOG = [
  ['KUKA','.src .dat .sub','KRL source, data and Submit files','Text'],
  ['FANUC','.ls','Program / KAREL listing or log; inspect content','Text'],
  ['FANUC','.dg','Diagnostic snapshot/report','Text'],
  ['FANUC','.kl','KAREL source','Text'],
  ['FANUC','.va','ASCII variable listing','Text'],
  ['FANUC','.cf','KCL command text','Text'],
  ['FANUC','.tp','Compiled teach pendant program; use an LS listing','Metadata only'],
  ['FANUC','.pc','Compiled KAREL p-code; use original KL source','Metadata only'],
  ['FANUC','.vr .sv .io','Controller variable/system/I/O binary data','Metadata only'],
  ['General','.txt .log .ini .xml .csv .json .htm .stm','Readable configuration, log or page source; never executed','Text if readable'],
  ['General','Images, archives and other binary files','Listed without decompilation or archive extraction','Metadata only']
];
export function ext(path) { const name=path.split('/').pop();return name.includes('.')?name.slice(name.lastIndexOf('.')).toLowerCase():''; }
const binary = new Set(['.tp','.pc','.vr','.sv','.io','.bin','.img','.zip','.7z','.gz','.tar','.bmp','.png','.jpg','.jpeg','.gif','.pdf','.exe','.dll']);
export function classify(path,text='') {
  const extension=ext(path);
  if(binary.has(extension)) return {brand:['.tp','.pc','.vr','.sv','.io'].includes(extension)?'FANUC':'General',language:'binary',kind:'Binary / compiled',readable:false};
  if(['.src','.dat','.sub'].includes(extension)) return {brand:'KUKA',language:'krl',kind:extension==='.dat'?'KRL data':extension==='.sub'?'Submit source':'KRL source',readable:true};
  if(extension==='.ls') {
    const tp=/^\s*\/PROG\s+\S+/im.test(text)&&/^\s*\/MN\s*$/im.test(text);
    return {brand:'FANUC',language:tp?'tp':'text',kind:tp?'TP text listing':'Listing / log',readable:true};
  }
  if(extension==='.kl')return {brand:'FANUC',language:'karel',kind:'KAREL source',readable:true};
  if(['.dg','.va','.cf'].includes(extension))return {brand:'FANUC',language:'text',kind:extension==='.dg'?'Diagnostic report':extension==='.va'?'Variable listing':'KCL command text',readable:true};
  return {brand:'General',language:'text',kind:'Text / configuration',readable:true};
}
// Mask comments and strings while preserving character offsets. Never evaluate robot code.
export function maskLine(line,language) {
  let out='',quote=null;
  for(let i=0;i<line.length;i++){
    const c=line[i];
    if(quote){out+=' ';if(c===quote){if(line[i+1]===quote){out+=' ';i++;}else quote=null;}continue;}
    if(c==='"'||(language!=='krl'&&c==="'")){quote=c;out+=' ';continue;}
    if((language==='krl'&&c===';')||(language==='karel'&&line.slice(i,i+2)==='--')||(language==='tp'&&c==='!'))return out+' '.repeat(line.length-i);
    out+=c;
  }
  return out;
}
export function parseSource(text,language,path) {
  const lines=text.split(/\r\n|\r|\n/),symbols=[],calls=[];
  if(!['krl','tp','karel'].includes(language))return {symbols,calls};
  let scope=path.split('/').pop().replace(/\.[^.]+$/,'').toUpperCase();
  let section='';
  for(let i=0;i<lines.length;i++){
    const raw=lines[i],line=maskLine(raw,language);let match;
    if(language==='krl') {
      match=line.match(/^\s*(?:GLOBAL\s+)?(DEF|DEFFCT|DEFDAT)\s+(?:(?:BOOL|INT|REAL|CHAR|FRAME|POS|E6POS|AXIS|E6AXIS)\s+)?([\w$]+)/i);
      if(match){scope=match[2].toUpperCase();symbols.push({name:match[2],kind:match[1].toUpperCase(),line:i+1});continue;}
      for(const m of line.matchAll(/\b([A-Z_][\w$]*)\s*\(/gi)) {
        if(!['IF','WHILE','FOR','SWITCH','RETURN'].includes(m[1].toUpperCase()))calls.push({name:m[1],scope,line:i+1,type:'Static candidate'});
      }
    } else if(language==='tp') {
      if((match=line.match(/^\s*\/PROG\s+([\w]+)/i))){scope=match[1].toUpperCase();symbols.push({name:match[1],kind:'PROGRAM',line:i+1});}
      if(/^\s*\/MN\s*$/i.test(line)){section='MN';continue;}
      if(/^\s*\/(?:POS|END|ATTR|APPL)\b/i.test(line)){section='';continue;}
      if(section==='MN')for(const m of line.matchAll(/\b(CALL|RUN)\s+([A-Z_][\w]*)/gi)) {
        if(!/^(?:R|PR|SR|AR)$/i.test(m[2])||!line.slice(m.index+m[0].length).trimStart().startsWith('['))calls.push({name:m[2],scope,line:i+1,type:m[1].toUpperCase()});
      }
    } else {
      if((match=line.match(/^\s*(PROGRAM|ROUTINE)\s+([A-Z_][\w]*)/i))){scope=match[2].toUpperCase();symbols.push({name:match[2],kind:match[1].toUpperCase(),line:i+1});continue;}
      for(const m of line.matchAll(/\b([A-Z_][\w]*)\s*\(/gi))if(!['IF','WHILE','FOR'].includes(m[1].toUpperCase()))calls.push({name:m[1],scope,line:i+1,type:'Static candidate'});
    }
  }
  return {symbols,calls};
}
export function resolveCalls(entries,entry) {
  const index=new Map();
  for(const file of entries)for(const symbol of file.symbols||[]){if(symbol.kind==='DEFDAT')continue;const key=file.brand+':'+symbol.name.toUpperCase();if(!index.has(key))index.set(key,[]);index.get(key).push({path:file.path,line:symbol.line,name:symbol.name});}
  return (entry.calls||[]).map(call=>({...call,targets:index.get(entry.brand+':'+call.name.toUpperCase())||[]}));
}
export function companions(entries,entry) {
  const root=entry.path.replace(/\.[^.]+$/,'').toLowerCase();
  const pairs={'.src':['.dat'],'.dat':['.src'],'.tp':['.ls'],'.ls':['.tp'],'.pc':['.kl','.va'],'.kl':['.pc','.va'],'.vr':['.va'],'.sv':['.va'],'.io':['.va'],'.va':['.vr','.sv','.io','.kl']};
  return entries.filter(e=>e.path!==entry.path&&e.path.replace(/\.[^.]+$/,'').toLowerCase()===root&&(pairs[ext(entry.path)]||[]).includes(ext(e.path)));
}
export function findMatches(entries,query,caseSensitive=false,max=500) {
  if(!query)return {matches:[],truncated:false};
  const needle=caseSensitive?query:query.toLowerCase(),matches=[];
  for(const entry of entries){if(entry.text==null)continue;
    const lines=entry.text.split(/\r\n|\r|\n/);
    for(let i=0;i<lines.length;i++)if((caseSensitive?lines[i]:lines[i].toLowerCase()).includes(needle)){
      if(matches.length>=max)return {matches,truncated:true};
      matches.push({path:entry.path,line:i+1,text:lines[i]});
    }
  }
  return {matches,truncated:false};
}
