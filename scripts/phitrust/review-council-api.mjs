// R8 offline declaration review. Never calls a provider, API, or authority broker.
import {createHash} from 'node:crypto';
import {verifyUniversal} from './verify-universal.mjs';
export const PROFILE='phitrust.council-api-review.v1';
const base={profile:PROFILE,runtimeVerified:false,authorization:'NONE'};
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,fields)=>obj(v)&&Object.keys(v).length===fields.length&&fields.every(k=>Object.hasOwn(v,k));
const str=v=>typeof v==='string'&&v.trim().length>0;
const hash=v=>typeof v==='string'&&/^sha256:[a-f0-9]{64}$/.test(v);
const stamp=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&
  Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const canonical=v=>JSON.stringify(v,(_,x)=>obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const bytesDigest=v=>'sha256:'+createHash('sha256').update(v).digest('hex');
const digest=v=>bytesDigest(canonical(v));
const fail=(scope,code)=>({...base,scope,status:'FAIL',findings:[code]});
function parse(text){
  if(typeof text!=='string'||Buffer.byteLength(text)>1_000_000)throw Error('size');
  const v=JSON.parse(text),q=[[v,0]];
  while(q.length){const [x,d]=q.pop();if(d>40||(typeof x==='number'&&!Number.isFinite(x)))throw Error('limit');
    if(x!==null&&typeof x==='object')for(const child of Object.values(x))q.push([child,d+1]);}
  return v;
}
const roles=Object.freeze({council:Object.freeze(['dreamer','builder','challenger','archivist','vessie']),
  trio:Object.freeze(['dreamer','builder','challenger']),audit:Object.freeze(['challenger','archivist'])});
const fields=['schema','mode','directive','provider','model','maxRoleTurns','maxSessionSeconds',
  'allowRemoteProviders','browserAutoRun','executionAuthorityGranted','externalDoneAttested'];

// Stricter offline intersection of reviewed Vessie producer / ThinkTank consumer
// constraints. This is not the original runner or its approval command.
export function reviewCouncilPlan(text,expectedSha256){
  const scope='council-inert-plan-only';
  let p;
  if(typeof text!=='string'||Buffer.byteLength(text)>8192)return fail(scope,'PLAN_SIZE');
  if(!hash(expectedSha256)||bytesDigest(text)!==expectedSha256)return fail(scope,'PLAN_DIGEST_MISMATCH');
  try{p=parse(text);}catch{return fail(scope,'INVALID_JSON');}
  if(!exact(p,fields)||p.schema!=='phi-thinktank-local-council.v0.1'||p.provider!=='ollama-local-only')
    return fail(scope,'PLAN_SCHEMA');
  if(typeof p.mode!=='string'||!Object.hasOwn(roles,p.mode))return fail(scope,'PLAN_MODE');
  if(typeof p.directive!=='string'||p.directive.trim().length<5||p.directive.length>1200||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(p.directive))return fail(scope,'PLAN_DIRECTIVE');
  if(/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{30,}\b|\bsk-[A-Za-z0-9_-]{25,}\b/i.test(p.directive))
    return fail(scope,'PLAN_SECRET_PATTERN');
  if(typeof p.model!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,89}$/.test(p.model)||p.model.includes('..'))return fail(scope,'PLAN_MODEL');
  if(p.maxRoleTurns!==roles[p.mode].length||!Number.isInteger(p.maxSessionSeconds)||p.maxSessionSeconds<30||p.maxSessionSeconds>600)
    return fail(scope,'PLAN_BUDGET');
  if(['allowRemoteProviders','browserAutoRun','executionAuthorityGranted','externalDoneAttested'].some(k=>p[k]!==false))
    return fail(scope,'PLAN_AUTHORITY');
  return {...base,scope,status:'PASS',findings:[],contractSha256:expectedSha256,mode:p.mode,scheduledRoles:[...roles[p.mode]],
    maxRoleTurns:p.maxRoleTurns,maxSessionSeconds:p.maxSessionSeconds,issuerAuthenticated:false,operatorApproved:false};
}

// Hypothetical policy context, NOT a lease/grant. Role label != agent identity.
export function reviewCouncilRole(text,contextText){
  const scope='council-role-scope-review-only';
  let c,p;
  try{c=parse(contextText);p=parse(text);}catch{return fail(scope,'INVALID_JSON');}
  if(!exact(c,['profile','contractSha256','role','seatId','model','action','notBefore','expiresAt','at','revoked','delegated'])||
     c.profile!==PROFILE||!stamp(c.notBefore)||!stamp(c.expiresAt)||!stamp(c.at)||c.notBefore>=c.expiresAt||
     typeof c.revoked!=='boolean'||typeof c.delegated!=='boolean')return fail(scope,'INVALID_CONTEXT');
  const plan=reviewCouncilPlan(text,c.contractSha256);
  if(plan.status!=='PASS')return fail(scope,'INVALID_PLAN');
  if(c.revoked)return fail(scope,'REVOKED_CONTEXT');
  if(c.delegated)return fail(scope,'DELEGATION_NOT_SUPPORTED');
  if(c.at<c.notBefore||c.at>=c.expiresAt)return fail(scope,'OUTSIDE_REVIEW_WINDOW');
  if(c.seatId!=='local'||c.model!==p.model||!plan.scheduledRoles.includes(c.role)||c.action!=='deliberate')
    return fail(scope,'ROLE_SCOPE_MISMATCH');
  return {...base,scope,status:'DECLARED_MATCH',findings:[],contractSha256:plan.contractSha256,
    contextSha256:digest(c),identityAuthenticated:false,issuerAuthenticated:false,timeAuthenticated:false,operatorApproved:false};
}

const methods=new Set(['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS']);
const routeKey=x=>x.method+' '+x.path;
const validRoute=x=>obj(x)&&methods.has(x.method)&&typeof x.path==='string'&&/^\/(?!\/)[^\s?#]*$/.test(x.path);
function readApi(text){
  const report=verifyUniversal(text);
  if(report.status!=='PASS')return null;
  const m=parse(text);
  return m.source.kind==='api-contract'?{m,report}:null;
}
export function reviewApiRouteCoverage(baselineText,contractText){
  const scope='api-literal-route-coverage-only';
  let b,a;
  try{b=parse(baselineText);a=readApi(contractText);}catch{return fail(scope,'INVALID_JSON');}
  if(!obj(b)||b.profile!=='phitrust.api-route-source.v1'||b.scope!=='literal-route-declarations-only'||b.runtimeVerified!==false||
    b.authorization!=='NONE'||!obj(b.source)||b.source.kind!=='api-contract'||!str(b.source.id)||!str(b.source.revision)||
    !Array.isArray(b.routes)||!b.routes.length||!b.routes.every(validRoute)||new Set(b.routes.map(routeKey)).size!==b.routes.length)
    return fail(scope,'INVALID_ROUTE_BASELINE');
  if(!a)return fail(scope,'INVALID_API_CONTRACT');
  if(a.m.source.id!==b.source.id||a.m.source.revision!==b.source.revision)return fail(scope,'SOURCE_MISMATCH');
  const routes=new Set(b.routes.map(routeKey)),claims=a.m.capabilities.map(x=>routeKey(x.binding));
  const missing=claims.filter(x=>!routes.has(x));
  return {...base,scope,status:missing.length?'FAIL':'PASS',findings:missing.length?['UNDECLARED_ROUTE']:[],
    sourceRouteCount:routes.size,contractRouteCount:claims.length,unmatchedContractRoutes:missing.length,
    unclaimedSourceRoutes:[...routes].filter(x=>!claims.includes(x)).length,baselineSha256:digest(b),
    contractSha256:a.report.metadataSha256,argumentCompatibilityVerified:false,responseCompatibilityVerified:false};
}

// Exact normalized contract comparison, not a semantic compatibility classifier.
export function compareApiContracts(beforeText,afterText){
  const scope='api-contract-drift-only';
  let a,b;try{a=readApi(beforeText);b=readApi(afterText);}catch{return fail(scope,'INVALID_JSON');}
  if(!a||!b)return fail(scope,'INVALID_API_CONTRACT');
  if(a.m.source.id!==b.m.source.id)return fail(scope,'SOURCE_MISMATCH');
  const before=new Map(a.m.capabilities.map(c=>[routeKey(c.binding),c]));
  const after=new Map(b.m.capabilities.map(c=>[routeKey(c.binding),c]));
  const removed=[...before.keys()].filter(k=>!after.has(k)).sort();
  const added=[...after.keys()].filter(k=>!before.has(k)).sort();
  const changed=[...before.keys()].filter(k=>after.has(k)&&digest(before.get(k))!==digest(after.get(k))).sort();
  return {...base,scope,status:removed.length||added.length||changed.length?'DRIFT':'UNCHANGED',findings:[],
    added,removed,changed,revisionChanged:a.m.source.revision!==b.m.source.revision,
    beforeSha256:a.report.metadataSha256,afterSha256:b.report.metadataSha256,semanticCompatibilityVerified:false};
}

// Optional local OpenAPI JSON path membership only. Never resolves references,
// reads server URLs, invokes operations, or claims full OpenAPI validation.
export function reviewOpenApiPaths(specText,contractText){
  const scope='openapi-path-membership-only';
  let s,a;try{s=parse(specText);a=readApi(contractText);}catch{return fail(scope,'INVALID_JSON');}
  if(!a)return fail(scope,'INVALID_API_CONTRACT');
  if(!obj(s)||typeof s.openapi!=='string'||!/^3\.[01]\.\d+$/.test(s.openapi)||!obj(s.paths))
    return fail(scope,'INVALID_OPENAPI_SHAPE');
  const routes=new Set();
  for(const [path,item] of Object.entries(s.paths)){
    if(path.startsWith('x-'))continue;
    if(!obj(item)||Object.hasOwn(item,'$ref')||!validRoute({method:'GET',path}))return fail(scope,'UNSUPPORTED_PATH_ITEM');
    for(const [key,operation] of Object.entries(item)){
      if(!methods.has(key.toUpperCase())||key!==key.toLowerCase())continue;
      if(!obj(operation)||Object.hasOwn(operation,'$ref'))return fail(scope,'UNSUPPORTED_OPERATION');
      routes.add(routeKey({method:key.toUpperCase(),path}));
    }
  }
  const claims=a.m.capabilities.map(c=>routeKey(c.binding));
  const missing=claims.filter(k=>!routes.has(k)).length;
  return {...base,scope,status:missing?'FAIL':'PASS',findings:missing?['UNDECLARED_ROUTE']:[],specRouteCount:routes.size,
    unmatchedContractRoutes:missing,unclaimedSpecRoutes:[...routes].filter(x=>!claims.includes(x)).length,
    specificationSha256:digest(s),contractSha256:a.report.metadataSha256,
    sourceRevisionAuthenticated:false,semanticCompatibilityVerified:false};
}
