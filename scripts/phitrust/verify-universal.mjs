// ΦTrust Universal v1 — offline, JSON-only evidence; no capability invocation.
import {createHash} from 'node:crypto';
export const PROFILE = 'phitrust.universal.contract.v1';
export const KINDS = ['webmcp','native-tool','mcp-server','local-provider','room-service','api-contract'];
const hints = ['readOnlyHint','destructiveHint','idempotentHint','openWorldHint','untrustedContentHint','consequentialHint'];
const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const id = v => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const str = v => typeof v === 'string' && v.trim().length > 0;
const types = new Set(['object','array','string','number','integer','boolean','null']);
const stamp = v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const canonical = v => JSON.stringify(v, (_,x)=>obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const digest = v => 'sha256:'+createHash('sha256').update(canonical(v)).digest('hex');
const hash = v => typeof v === 'string' && /^sha256:[0-9a-f]{64}$/.test(v);

function parse(text) {
  if (typeof text !== 'string' || Buffer.byteLength(text)>1_000_000) throw Error('INVALID_JSON_SIZE');
  const parsed = JSON.parse(text);
  const queue = [[parsed,0]];
  while (queue.length) {
    const [v,depth] = queue.pop();
    if(depth>40) throw Error('JSON_DEPTH_LIMIT');
    if(typeof v==='number' && !Number.isFinite(v)) throw Error('NONFINITE_NUMBER');
    if(v!==null && typeof v==='object') for(const child of Object.values(v)) queue.push([child,depth+1]);
  }
  return parsed;
}

export function verifyUniversal(text) {
  const findings=[];
  const add=(path,code)=>findings.push({path,code});
  const receipt=(manifest=null)=>({profile:PROFILE,scope:'declared-metadata-only',status:findings.length?'FAIL':'PASS',
    capabilityCount:Array.isArray(manifest?.capabilities)?manifest.capabilities.length:0,
    metadataSha256:manifest===null?null:digest(manifest),findings,authorization:'NOT_EVALUATED',runtimeVerified:false});
  let m;
  try {m=parse(text);} catch {add('$','INVALID_OR_LIMITED_JSON');return receipt();}
  const keys=(v,allowed,p)=>{for(const k of Object.keys(v)) if(!allowed.includes(k)) add(p+'.'+k,'UNKNOWN_FIELD');};
  function schema(s,p,root=false,described=false) {
    if(!obj(s)){add(p,'SCHEMA_NOT_OBJECT');return;}
    const t=Array.isArray(s.type)?s.type:[s.type];
    if(!t.length||new Set(t).size!==t.length||!t.every(x=>types.has(x))) add(p+'.type','INVALID_TYPE');
    if(described&&!str(s.description)) add(p+'.description','MISSING_DESCRIPTION');
    if(root&&(s.type!=='object'||s.additionalProperties!==false)) add(p,'ROOT_MUST_BE_CLOSED_OBJECT');
    // A metadata profile, not full JSON Schema or validation of actual arguments.
    if(root||Object.hasOwn(s,'properties')||Object.hasOwn(s,'required')){
      if(!obj(s.properties)||!Array.isArray(s.required)){add(p,'OBJECT_MEMBERS_REQUIRED');return;}
      if(new Set(s.required).size!==s.required.length||s.required.some(k=>typeof k!=='string'||!Object.hasOwn(s.properties,k))) add(p+'.required','INVALID_REQUIRED');
      for(const [k,v] of Object.entries(s.properties)) schema(v,p+'.properties.'+k,false,true);
    }
    if(Object.hasOwn(s,'items')) schema(s.items,p+'.items');
  }
  if(!obj(m)){add('$','MANIFEST_NOT_OBJECT');return receipt(m);}
  keys(m,['profile','source','capabilities'],'$');
  if(m.profile!==PROFILE) add('profile','UNKNOWN_PROFILE');
  if(!obj(m.source)) add('source','SOURCE_REQUIRED');
  else {
    keys(m.source,['id','kind','revision'],'source');
    if(!id(m.source.id)||!str(m.source.revision)||!KINDS.includes(m.source.kind)) add('source','INVALID_SOURCE');
  }
  if(!Array.isArray(m.capabilities)||!m.capabilities.length){add('capabilities','EMPTY_REGISTRY');return receipt(m);}
  const seen=new Set(), bindings=new Set();
  for(const [i,c] of m.capabilities.entries()){
    const p='capabilities.'+i;
    if(!obj(c)){add(p,'CAPABILITY_NOT_OBJECT');continue;}
    keys(c,['id','description','inputSchema','outputSchema','annotations','binding'],p);
    if(!id(c.id)||seen.has(c.id)) add(p+'.id','INVALID_OR_DUPLICATE_ID');
    seen.add(c.id);
    if(!str(c.description)) add(p+'.description','MISSING_DESCRIPTION');
    schema(c.inputSchema,p+'.inputSchema',true);
    // null explicitly records absence; no response validation is implied.
    if(c.outputSchema!==null) schema(c.outputSchema,p+'.outputSchema');
    if(!obj(c.annotations)) add(p+'.annotations','ANNOTATIONS_REQUIRED');
    else {
      keys(c.annotations,hints,p+'.annotations');
      for(const h of hints) if(typeof c.annotations[h]!=='boolean') add(p+'.annotations.'+h,'EXPLICIT_BOOLEAN_REQUIRED');
      if(c.annotations.readOnlyHint===true&&c.annotations.destructiveHint===true) add(p+'.annotations','CONFLICTING_EFFECTS');
    }
    const fields={webmcp:['tool'], 'native-tool':['tool'], 'mcp-server':['server','tool'],
      'local-provider':['provider','model','operation'], 'room-service':['room','service','operation'],
      'api-contract':['method','path']};
    const kind=m.source?.kind, required=typeof kind==='string'&&Object.hasOwn(fields,kind)?fields[kind]:null;
    if(!obj(c.binding)||!required){add(p+'.binding','BINDING_REQUIRED');continue;}
    keys(c.binding,required,p+'.binding');
    const bindingKey=canonical(c.binding);
    if(bindings.has(bindingKey)) add(p+'.binding','DUPLICATE_BINDING');
    bindings.add(bindingKey);
    if(kind==='api-contract'){
      if(!['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'].includes(c.binding.method)||
        typeof c.binding.path!=='string'||!/^\/(?!\/)[^\s?#]*$/.test(c.binding.path)) add(p+'.binding','INVALID_API_OPERATION');
    } else for(const field of required) if(!id(c.binding[field])) add(p+'.binding.'+field,'INVALID_BINDING');
  }
  return receipt(m);
}

// Review hypothetical Council permission records only. No token, grant, broker call
// or runtime authorization is produced. Exact snapshot/subject/capability matching.
export function reviewCouncil(manifestText, policyText, requestText) {
  const deny=reason=>({profile:PROFILE,scope:'offline-policy-review',decision:'DENY',reason,runtimeAuthorized:false});
  const report=verifyUniversal(manifestText);
  if(report.status!=='PASS') return deny('INVALID_CONTRACT');
  let m,p,r;
  try {m=parse(manifestText);p=parse(policyText);r=parse(requestText);} catch{return deny('INVALID_JSON');}
  const exact=(x,fields)=>obj(x)&&Object.keys(x).length===fields.length&&fields.every(k=>Object.hasOwn(x,k));
  if(!exact(p,['rules'])||!Array.isArray(p.rules)||!exact(r,['agent','source','capability','metadataSha256','at'])||!id(r.agent)||!id(r.capability)||!stamp(r.at)||
    r.source!==m.source.id||r.metadataSha256!==report.metadataSha256||
    !m.capabilities.some(c=>c.id===r.capability)) return deny('INVALID_REQUEST_OR_SNAPSHOT');
  for(const rule of p.rules) if(!exact(rule,['agent','source','capability','metadataSha256','effect','notBefore','expiresAt'])||!id(rule.agent)||!id(rule.source)||!id(rule.capability)||
    !hash(rule.metadataSha256)||!['allow','deny'].includes(rule.effect)||!stamp(rule.notBefore)||!stamp(rule.expiresAt)||
    rule.notBefore>=rule.expiresAt) return deny('INVALID_RULE');
  const matches=p.rules.filter(x=>x.agent===r.agent&&x.source===r.source&&x.capability===r.capability&&
    x.metadataSha256===r.metadataSha256&&x.notBefore<=r.at&&r.at<x.expiresAt);
  if(matches.some(x=>x.effect==='deny')) return deny('EXPLICIT_DENY');
  if(!matches.some(x=>x.effect==='allow')) return deny('NO_CURRENT_EXACT_RULE');
  return {profile:PROFILE,scope:'offline-policy-review',decision:'DECLARED_MATCH',reason:'EXACT_RULE_MATCH',runtimeAuthorized:false};
}
