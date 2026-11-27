// Bounded static text analysis. No robot code is executed or evaluated.
export const extension = path => (path.match(/\.[^./]+$/)?.[0] || '').toLowerCase();
export function mask(line, language) {
 let out='',quote=null;
 for(let i=0;i<line.length;i++) {const ch=line[i];
  if(quote){out+=' ';if(ch===quote){if(line[i+1]===quote){out+=' ';i++;}else quote=null;}continue;}
  if(ch==='"'||language!=='krl'&&ch==="'"){quote=ch;out+=' ';continue;}
  if(language==='krl'&&ch===';'||language==='tp'&&ch==='!'||language==='karel'&&line.slice(i,i+2)==='--')return out+' '.repeat(line.length-i);
  out+=ch;
 }return out;
}
export function sourceLanguage(path,text='') {const ext=extension(path);return ['.src','.dat','.sub'].includes(ext)?'krl':ext==='.ls'&&/^\s*\/PROG\b/im.test(text)?'tp':ext==='.kl'?'karel':'text';}
export function positionRecords(text,path='') {
 const language=sourceLanguage(path,text),out=[];
 if(language==='tp') {
  const lines=text.split(/\r\n|\r|\n/);let inPos=false,current=null,group='Group';
  for(let i=0;i<lines.length;i++){const raw=lines[i];if(/^\s*\/POS\s*$/i.test(raw)){inPos=true;continue;}if(/^\s*\/END\b/i.test(raw))break;if(!inPos)continue;
   const start=raw.match(/^\s*P\[(\d+)(?:\s*:\s*([^\]]*))?\]\s*\{/i);
   if(start){current={id:'P['+Number(start[1])+']',name:start[2]||'',line:i+1,endLine:i+1,fields:[]};out.push(current);group='Group';}
   if(!current)continue;current.endLine=i+1;
   // Process group markers and fields in source order, including one-line blocks.
   const pattern=/\bGP(\d+)\s*:|\b(UF|UT|X|Y|Z|W|P|R|J\d+|E\d+)\s*[:=]\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?)(?:\s*(mm|deg)\b)?|\bCONFIG\s*:\s*'([^']*)'/gi;
   for(const m of raw.matchAll(pattern)){if(m[1])group='GP'+m[1];else if(m[5]!==undefined)current.fields.push({key:group+' CONFIG',name:'CONFIG',group,value:m[5],unit:'',category:'configuration'});else current.fields.push({key:group+' '+m[2].toUpperCase(),name:m[2].toUpperCase(),group,value:m[3],unit:m[4]?.toLowerCase()||'',category:['UF','UT'].includes(m[2].toUpperCase())?'frame':'position'});}
   if(/\}\s*;/.test(raw))current=null;
  }
 }else if(language==='krl'){
  const clean=text.split(/\r\n|\r|\n/).map(l=>mask(l,'krl')).join('\n');
  // Literal taught data only: excludes expressions, offsets and runtime assignments.
  const pattern=/\b(?:DECL\s+)?(?:GLOBAL\s+)?(E6POS|POS|FRAME|E6AXIS|AXIS)\s+([\w$]+(?:\s*\[\s*\d+\s*\])?)\s*=\s*\{([^{}]*)\}/gi;
  for(const m of clean.matchAll(pattern)){const fields=[];for(const f of m[3].matchAll(/\b(X|Y|Z|A|B|C|S|T|A[1-6]|E\d+)\s+([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?)(?=\s*(?:,|$))/gi)){const name=f[1].toUpperCase();fields.push({key:name,name,group:m[1].toUpperCase(),value:f[2],unit:['X','Y','Z'].includes(name)?'mm':/^(?:A|B|C|A[1-6])$/.test(name)?'deg':'',category:['S','T'].includes(name)?'configuration':m[1].toUpperCase()==='FRAME'?'frame':'position'});}
   out.push({id:m[2].replace(/\s/g,''),name:m[1].toUpperCase(),line:clean.slice(0,m.index).split('\n').length,endLine:clean.slice(0,m.index+m[0].length).split('\n').length,fields});
  }
 }return out;
}
export function comparePositions(before,after,path){const a=positionRecords(before,path),b=positionRecords(after,path),rows=[];
 for(const id of new Set([...a,...b].map(p=>p.id))){const x=a.filter(p=>p.id===id),y=b.filter(p=>p.id===id);
  if(x.length>1||y.length>1){rows.push({id,field:'Definition',before:'Duplicate / ambiguous',after:'Inspect source',category:'unresolved',delta:null});continue;}
  if(!x.length||!y.length){rows.push({id,field:'Definition',before:x.length?'Present':'Not present',after:y.length?'Present':'Removed',category:'position',delta:null});continue;}
  if(x[0].name!==y[0].name)rows.push({id,field:'Name / type',before:x[0].name,after:y[0].name,category:'metadata',delta:null});
  const left=new Map(x[0].fields.map(f=>[f.key,f])),right=new Map(y[0].fields.map(f=>[f.key,f]));
  for(const key of new Set([...left.keys(),...right.keys()])){const l=left.get(key),r=right.get(key);if(l?.value===r?.value&&l?.unit===r?.unit)continue;const numeric=l&&r&&Number.isFinite(Number(l.value))&&Number.isFinite(Number(r.value));
   rows.push({id,field:key,before:l?l.value+(l.unit?' '+l.unit:''):'Not present',after:r?r.value+(r.unit?' '+r.unit:''):'Removed',category:(r||l).category,unit:r?.unit||l?.unit||'',delta:numeric?Number(r.value)-Number(l.value):null});}
 }return rows;}
export function changeOverview(before,after,path){const language=sourceLanguage(path,before||after),positions=comparePositions(before,after,path),a=positionRecords(before,path),b=positionRecords(after,path);
 const logic=(text,records)=>{const covered=new Set();records.forEach(p=>{for(let i=p.line;i<=p.endLine;i++)covered.add(i);});let inMotion=language!=='tp';return text.split(/\r\n|\r|\n/).flatMap((line,i)=>{if(language==='tp'){if(/^\s*\/MN\s*$/i.test(line)){inMotion=true;return [];}if(/^\s*\/(POS|END)\b/i.test(line)){inMotion=false;return [];}}if(covered.has(i+1)||!inMotion)return [];const s=mask(line,language).replace(language==='tp'?/^\s*\d+\s*:\s*/:/^\b\B/,'').trim();return s?[s]:[];}).join('\n');};
 const logicChanged=logic(before,a)!==logic(after,b),hasData=a.length+b.length>0;
 return {supported:['tp','krl'].includes(language),logicChanged,positions,labels:[...(logicChanged?['Program logic']:[]),...new Set(positions.map(r=>({position:'Coordinates / joints',frame:'Frames / tools',configuration:'Configuration',metadata:'Position metadata',unresolved:'Unresolved positions'})[r.category])),...(!logicChanged&&!positions.length&&before!==after?[hasData?'Other text / formatting':'Text / metadata']:[])]};
}
export function guardrailRows(rows,limits){return rows.map(row=>{let limit=null;
 if(row.category==='position'&&row.delta!==null)limit=row.unit==='mm'?limits.linear:row.unit==='deg'?limits.angular:null;
 return {...row,limit,flag:row.category==='frame'||row.category==='configuration'||limit!==null&&Math.abs(row.delta)>limit,reason:row.category==='frame'?'Frame or tool changed':row.category==='configuration'?'Configuration changed':limit!==null&&Math.abs(row.delta)>limit?'Exceeds '+limit+' '+row.unit:''};});}
export function searchWorkspace(entries,query,options={}) {if(!query)return {matches:[],truncated:false};const {scope='all',caseSensitive=false,extension:filter='all',brand='all',path='',max=500}=options;const q=caseSensitive?query:query.toLowerCase(),matches=[];
 for(const entry of entries){if(entry.text==null||filter!=='all'&&extension(entry.path)!==filter||brand!=='all'&&entry.brand!==brand||path&&!entry.path.toLowerCase().includes(path.toLowerCase()))continue;const language=entry.language||sourceLanguage(entry.path,entry.text),positions=positionRecords(entry.text,entry.path),covered=new Set();positions.forEach(p=>{for(let i=p.line;i<=p.endLine;i++)covered.add(i);});let posSection=false,inMotion=language!=='tp';
  const lines=entry.text.split(/\r\n|\r|\n/);for(let i=0;i<lines.length;i++){const raw=lines[i];if(language==='tp'){if(/^\s*\/MN\s*$/i.test(raw))inMotion=true;else if(/^\s*\/(?:ATTR|APPL|POS|END)\b/i.test(raw))inMotion=false;}if(/^\s*\/POS\s*$/i.test(raw)&&language==='tp')posSection=true;if(/^\s*\/END\b/i.test(raw)&&language==='tp')posSection=false;const clean=mask(raw,language);let candidate=raw;
   if(scope==='comments'){candidate=[...raw].map((c,j)=>clean[j]===c?' ':c).join(''); // strings excluded below
    const marker=language==='krl'?';':language==='tp'?'!':language==='karel'?'--':null;let at=-1;if(marker)for(let j=0;j<raw.length;j++)if(raw.slice(j,j+marker.length)===marker&&clean.slice(j).trim()===''){// Ensure marker is outside a string by masking prefix with a sentinel.
      if(mask(raw.slice(0,j)+'@',language).endsWith('@')){at=j;break;}}
    candidate=at<0?'':raw.slice(at);
   }else if(scope==='instructions'){candidate=covered.has(i+1)||posSection||!inMotion?'':clean;if(language==='tp'&&/^\s*\//.test(raw))candidate='';}
   else if(scope==='positions')candidate=covered.has(i+1)||posSection?raw:'';
   if((caseSensitive?candidate:candidate.toLowerCase()).includes(q)){if(matches.length>=max)return {matches,truncated:true};matches.push({path:entry.path,line:i+1,text:raw});}
  }
 }return {matches,truncated:false};}
export function referencesOnLine(entry,lineNumber,rawText){const line=rawText??entry.text?.split(/\r\n|\r|\n/)[lineNumber-1]??'',clean=mask(line,entry.language),refs=[];
 if(entry.language==='tp'){for(const m of clean.matchAll(/\bP\[\s*(\d+)(?:\s*:[^\]]*)?\]/gi))refs.push({name:'P['+Number(m[1])+']',type:'position',start:m.index,end:m.index+m[0].length,line:lineNumber});}
 for(const m of clean.matchAll(/[$A-Z_][\w$]*(?:\s*\[\s*\d+\s*\])?/gi))refs.push({name:m[0].replace(/\s/g,''),type:'symbol',start:m.index,end:m.index+m[0].length,line:lineNumber});return refs;}
export function buildReferenceIndex(entries){const index=new Map();const add=(key,target)=>{if(!index.has(key))index.set(key,[]);index.get(key).push(target);};for(const file of entries){for(const symbol of file.symbols||[])if(symbol.kind!=='DEFDAT')add(file.brand+':'+symbol.name.toUpperCase(),{path:file.path,line:symbol.line,name:symbol.name});if(file.text!=null)for(const p of positionRecords(file.text,file.path))add(file.language==='tp'?'position:'+file.path+':'+p.id.toUpperCase():file.brand+':'+p.id.toUpperCase(),{path:file.path,line:p.line,name:p.id});}return index;}
export function resolveReference(entries,entry,ref,index){if(index)return index.get(ref.type==='position'?'position:'+entry.path+':'+ref.name.toUpperCase():entry.brand+':'+ref.name.toUpperCase())||[];if(ref.type==='position')return positionRecords(entry.text,entry.path).filter(p=>p.id.toUpperCase()===ref.name.toUpperCase()).map(p=>({path:entry.path,line:p.line,name:p.id}));const name=ref.name.toUpperCase(),targets=[];
 for(const file of entries){if(file.brand!==entry.brand||file.text==null)continue;
  for(const s of file.symbols||[])if(s.name.toUpperCase()===name&&s.kind!=='DEFDAT')targets.push({path:file.path,line:s.line,name:s.name});
  if(entry.language==='krl')for(const p of positionRecords(file.text,file.path))if(p.id.toUpperCase()===name)targets.push({path:file.path,line:p.line,name:p.id});
 }return targets;}
export const SYNTAX_HELP=[
 {language:'tp',pattern:/\b(CALL|RUN)\b/i,title:'CALL / RUN',body:'CALL invokes another program. RUN starts a separate task where supported. Static targets are linked when their LS source is loaded; indirect calls need manual review.'},
 {language:'tp',pattern:/\b(?:J|L|C|A)\s+(?:P|PR)\[/i,title:'FANUC motion references',body:'J, L and C identify joint, linear and circular motion. P[n] refers to local /POS data; PR[n] refers to a position register and cannot be resolved from local P blocks. Speed, termination, offsets and active frames also affect motion.'},
 {language:'tp',pattern:/\b(?:UF|UT|UFRAME_NUM|UTOOL_NUM|CONFIG)\b/i,title:'Frames, tools and configuration',body:'UF and UT identify the user and tool frames associated with a position. CONFIG records robot configuration and turn information. A coordinate-only review does not establish equivalent physical motion.'},
 {language:'tp',pattern:/\b(?:DI|DO|RI|RO|UI|UO|GI|GO)\[/i,title:'FANUC I/O references',body:'The prefix identifies the I/O family; the bracketed number identifies its signal or group. Read direction and assignments in the controller configuration before interpreting an instruction.'},
 {language:'tp',pattern:/\b(?:R|PR|SR)\[/i,title:'FANUC registers',body:'R is a numeric register, PR a position register and SR a string register. Their live values are not resolved by this static source viewer.'},
 {language:'krl',pattern:/\b(?:PTP|LIN|CIRC)\b/i,title:'KRL motion instructions',body:'PTP, LIN and CIRC use different path behavior. Click a loaded literal target such as XP1 to inspect its data. Active $BASE, $TOOL, offsets and approximation also affect motion.'},
 {language:'krl',pattern:/\$(?:BASE|TOOL)|\bFRAME\b/i,title:'KRL frames and tools',body:'FRAME stores a Cartesian transformation (X, Y, Z, A, B, C). $BASE and $TOOL select transformations used by motion. FRAME literals are shown separately from position coordinates in change reviews.'},
 {language:'krl',pattern:/\b(?:E6POS|POS|E6AXIS|AXIS)\b/i,title:'KRL taught data',body:'E6POS/POS contain Cartesian data and may include status/turn values. AXIS/E6AXIS contain joint data. External-axis units depend on the machine configuration; this app does not assume mm or degrees for E axes.'},
 {language:'krl',pattern:/\b(?:DEF|DEFFCT|DEFDAT|DECL)\b/i,title:'KRL declarations',body:'DEF declares a procedure, DEFFCT a function, DEFDAT a data list and DECL a variable. Loaded routine and literal position names can be navigated; runtime expressions are not evaluated.'},
 {language:'karel',pattern:/\b(?:PROGRAM|ROUTINE|BEGIN|END)\b/i,title:'KAREL source structure',body:'PROGRAM and ROUTINE declare source units. BEGIN and END delimit their bodies. Compiled .PC files cannot be edited as KAREL source; use the original .KL file.'}
];
export function syntaxHelp(language,line=''){return SYNTAX_HELP.filter(h=>h.language===language&&h.pattern.test(line));}
