// R6 capture review. Supplied evidence only — never connects, invokes, or authorizes.
import {createHash} from 'node:crypto';
import {verifyUniversal} from './verify-universal.mjs';
import {projectToolRegistry} from './project-tool-registry.mjs';
export const CAPTURE_PROFILE='phitrust.registry-capture.v1';
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const str=x=>typeof x==='string'&&x.trim().length>0;
const exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const canonical=x=>JSON.stringify(x,(_,v)=>obj(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const digest=x=>'sha256:'+createHash('sha256').update(canonical(x)).digest('hex');
function parse(text) {
  if(typeof text!=='string'||Buffer.byteLength(text)>1_000_000) throw Error('size');
  const value=JSON.parse(text), queue=[[value,0]];
  while(queue.length){
    const [v,d]=queue.pop();
    if(d>40||(typeof v==='number'&&!Number.isFinite(v))) throw Error('limit');
    if(v!==null&&typeof v==='object')for(const x of Object.values(v))queue.push([x,d+1]);
  }
  return value;
}
export function reviewRegistryCapture(baselineText,captureText){
  const findings=[];
  const add=code=>findings.push(code);
  const base={profile:CAPTURE_PROFILE,scope:'supplied-capture-review-only',runtimeVerified:false,authorization:'NONE'};
  const fail=()=>({...base,status:'FAIL',findings,contractStatus:'NOT_EVALUATED'});
  let b,c;
  try{b=parse(baselineText);c=parse(captureText);}catch{add('INVALID_JSON');return fail();}
  if(!obj(b)||b.profile!=='phitrust.registry-source.v1'||b.scope!=='source-declaration-only'||b.authorization!=='NONE'||
    b.runtimeVerified!==false||!obj(b.source)||!str(b.source.id)||!['native-tool','mcp-server'].includes(b.source.kind)||
    typeof b.source.revision!=='string'||!/^[a-f0-9]{40}$/.test(b.source.revision)||!Array.isArray(b.declarations)||!b.declarations.length||
    !b.declarations.every(d=>obj(d)&&str(d.name))||new Set(b.declarations.map(d=>d.name)).size!==b.declarations.length){
    add('INVALID_SOURCE_BASELINE');return fail();
  }
  const {id,kind,revision}=b.source;
  if(!obj(c)||c.profile!==CAPTURE_PROFILE||!exact(c.source,['id','kind','revision'])||
    c.source.id!==id||c.source.kind!==kind||c.source.revision!==revision){add('SOURCE_MISMATCH');return fail();}
  let tools=[];
  if(kind==='native-tool'){
    if(!exact(c,['profile','source','tools'])||!Array.isArray(c.tools)){add('INVALID_NATIVE_CAPTURE');return fail();}
    tools=c.tools;
  }else{
    if(!exact(c,['profile','source','serverInfo','protocolVersion','pages'])||
      !obj(c.serverInfo)||!str(c.serverInfo.name)||!str(c.serverInfo.version)||!str(c.protocolVersion)||
      !Array.isArray(c.pages)||c.pages.length===0||c.pages.length>256){add('INVALID_MCP_CAPTURE');return fail();}
    // For the current pinned PhiOS baseline, source declares FastMCP("PhiOS").
    if(id==='phios'&&c.serverInfo.name!=='PhiOS'){add('SERVER_NAME_MISMATCH');return fail();}
    let cursor=null;
    const seen=new Set();
    for(const [i,p] of c.pages.entries()){
      if(!exact(p,['cursor','tools','nextCursor'])||p.cursor!==cursor||!Array.isArray(p.tools)||
        !(p.nextCursor===null||str(p.nextCursor))||(i>0&&cursor===null)||
        (p.nextCursor!==null&&seen.has(p.nextCursor))){add('INVALID_CURSOR_CHAIN');return fail();}
      tools.push(...p.tools);
      cursor=p.nextCursor;
      if(cursor!==null)seen.add(cursor);
    }
    if(cursor!==null){add('INCOMPLETE_PAGINATION');return fail();}
  }
  if(!tools.length||!tools.every(t=>obj(t)&&str(t.name))){add('INVALID_TOOLS');return fail();}
  const actual=new Map(tools.map(t=>[t.name,t]));
  const expected=new Map(b.declarations.map(t=>[t.name,t]));
  if(actual.size!==tools.length)add('DUPLICATE_TOOL');
  const missing=[...expected.keys()].filter(n=>!actual.has(n)).sort();
  const extra=[...actual.keys()].filter(n=>!expected.has(n)).sort();
  if(missing.length||extra.length)add('INVENTORY_DRIFT');
  if(kind==='native-tool'){
    for(const [name,t] of actual){
      const d=expected.get(name);
      if(!exact(t,['name','schema','permission'])||!obj(t.schema)||!str(t.permission)){
        add('INVALID_NATIVE_DESCRIPTOR');continue;
      }
      if(d&&(canonical(d.schema)!==canonical(t.schema)||d.permission!==t.permission))add('NATIVE_DECLARATION_DRIFT');
    }
  }
  let report=null;
  if(kind==='mcp-server'&&!findings.length){
    try{report=verifyUniversal(projectToolRegistry(c.source,tools));}catch{add('INVALID_TOOL_PROJECTION');}
  }
  return {...base,status:findings.length?'FAIL':'PASS',findings:[...new Set(findings)],toolCount:tools.length,missing,extra,
    captureSha256:digest(c),baselineSha256:digest(b),
    contractStatus:report?.status??(kind==='native-tool'?'NOT_NORMALIZED':'NOT_EVALUATED'),
    contractFindings:report?.findings??[],contractMetadataSha256:report?.metadataSha256??null};
}
