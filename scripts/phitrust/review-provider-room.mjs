// R7 offline inventory and atlas review. Never contacts a provider or launches a room.
import {createHash} from 'node:crypto';
import {verifyUniversal} from './verify-universal.mjs';
export const PROFILE='phitrust.provider-room-review.v1';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const str=v=>typeof v==='string'&&v.trim().length>0;
const alias=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const modelName=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,255}$/.test(v);
const exact=(x,fields)=>obj(x)&&Object.keys(x).length===fields.length&&fields.every(k=>Object.hasOwn(x,k));
const canonical=v=>JSON.stringify(v,(_,x)=>obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const digest=v=>'sha256:'+createHash('sha256').update(canonical(v)).digest('hex');
const base={profile:PROFILE,runtimeVerified:false,authorization:'NONE'};
function parse(text){
  if(typeof text!=='string'||Buffer.byteLength(text)>1_000_000)throw Error('size');
  const v=JSON.parse(text),q=[[v,0]];
  while(q.length){const [x,d]=q.pop();if(d>40||(typeof x==='number'&&!Number.isFinite(x)))throw Error('limit');
    if(x!==null&&typeof x==='object')for(const child of Object.values(x))q.push([child,d+1]);}
  return v;
}
const fail=(scope,code)=>({...base,scope,status:'FAIL',findings:[code]});

// Pure, local capture review. Native registry paths and provider model details
// are deliberately excluded from the receipt and from its reduced digest.
export function reviewProviderInventory(captureText,contractText){
  const scope='provider-inventory-only';
  let c,m;
  try{c=parse(captureText);m=parse(contractText);}catch{return fail(scope,'INVALID_JSON');}
  if(!exact(c,['profile','source','format','inventory'])||c.profile!==PROFILE||
    !exact(c.source,['id','kind','revision'])||!alias(c.source.id)||c.source.kind!=='local-provider'||
    !str(c.source.revision))return fail(scope,'INVALID_CAPTURE');
  const rows=[];
  if(c.format==='phiserve.models.v1'){
    if(c.source.id!=='phiserve'||!exact(c.inventory,['schema_version','models'])||c.inventory.schema_version!==1||
       !obj(c.inventory.models))return fail(scope,'INVALID_PHISERVE_REGISTRY');
    for(const [name,path] of Object.entries(c.inventory.models)){
      if(!alias(name)||!str(path))return fail(scope,'INVALID_MODEL_POINTER');
      rows.push({name,modelDigest:null});
    }
  }else if(['ollama.tags','ollama.ps','phiserve.tags','phiserve.ps'].includes(c.format)){
    if(c.source.id!==c.format.split('.')[0]||!exact(c.inventory,['models'])||!Array.isArray(c.inventory.models))
      return fail(scope,'INVALID_OLLAMA_METADATA');
    for(const r of c.inventory.models){
      if(!obj(r)||!modelName(r.name)||(Object.hasOwn(r,'model')&&r.model!==r.name))return fail(scope,'INVALID_MODEL_IDENTITY');
      let modelDigest=null;
      if(Object.hasOwn(r,'digest')){
        if(typeof r.digest!=='string'||! /^(?:sha256:)?[a-f0-9]{64}$/.test(r.digest))return fail(scope,'INVALID_DECLARED_DIGEST');
        modelDigest=r.digest.startsWith('sha256:')?r.digest:'sha256:'+r.digest;
      }
      rows.push({name:r.name,modelDigest});
    }
  }else return fail(scope,'UNKNOWN_INVENTORY_FORMAT');
  if(new Set(rows.map(r=>r.name)).size!==rows.length)return fail(scope,'DUPLICATE_MODEL');
  rows.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
  const contract=verifyUniversal(contractText);
  const result={...base,scope,status:'PASS',findings:[],captureFormat:c.format,modelCount:rows.length,
    declaredDigestCount:rows.filter(r=>r.modelDigest!==null).length,
    reducedInventorySha256:digest({source:c.source,format:c.format,models:rows}),
    contractStatus:contract.status,contractMetadataSha256:contract.metadataSha256,
    membershipStatus:'NOT_EVALUATED',modelBytesVerified:false,operationVerified:false,
    processVerified:false};
  if(contract.status!=='PASS')return result;
  if(m.source.kind!=='local-provider'||m.source.id!==c.source.id||m.source.revision!==c.source.revision||
    m.capabilities.some(x=>x.binding.provider!==c.source.id)){
    return {...result,membershipStatus:'FAIL',findings:['PROVIDER_SOURCE_MISMATCH']};
  }
  const names=new Set(rows.map(r=>r.name));
  const missing=m.capabilities.filter(x=>!names.has(x.binding.model)).length;
  return {...result,membershipStatus:missing?'FAIL':'DECLARED_MATCH',missingModelBindings:missing,
    findings:missing?['MODEL_NOT_IN_CAPTURE']:[]};
}

// Audits the saved HomeWeave planning shape without assigning services or
// mutating the atlas. A proposed repo, approved flag, or room name is not permission.
export function reviewRoomAtlas(atlasText,contractText){
  const scope='room-atlas-planning-only';
  let a;
  try{a=parse(atlasText);}catch{return fail(scope,'INVALID_JSON');}
  if(!obj(a)||a.operation!=='ΦHomeWeave369'||!Number.isSafeInteger(a.roomCount)||a.roomCount<1||
    !Array.isArray(a.rooms)||a.rooms.length!==a.roomCount)return fail(scope,'INVALID_ATLAS');
  const rooms=new Map();
  const names=new Set(),files=new Set();
  for(const r of a.rooms){
    if(!obj(r)||!alias(r.id)||!str(r.name)||!str(r.file)||typeof r.approved!=='boolean'||
      !str(r.runtimeStatus)||!Array.isArray(r.capabilityBindings)||!Array.isArray(r.modelBindings))
      return fail(scope,'INVALID_ROOM');
    if(rooms.has(r.id)||names.has(r.name)||files.has(r.file))return fail(scope,'DUPLICATE_ROOM_IDENTITY');
    rooms.set(r.id,r);names.add(r.name);files.add(r.file);
  }
  const rows=[...rooms.values()];
  const summary={...base,scope,status:'PASS',findings:[],atlasSha256:digest(a),roomCount:rows.length,
    approvedFlagCount:rows.filter(r=>r.approved).length,notQualifiedCount:rows.filter(r=>r.runtimeStatus==='NOT_QUALIFIED').length,
    capabilityBindingCount:rows.reduce((n,r)=>n+r.capabilityBindings.length,0),
    modelBindingCount:rows.reduce((n,r)=>n+r.modelBindings.length,0),
    contractStatus:'NOT_EVALUATED',membershipStatus:'NOT_EVALUATED',bindingStatus:'NOT_EVALUATED',
    serviceVerified:false};
  if(contractText===undefined)return summary;
  let m;
  try{m=parse(contractText);}catch{return {...summary,contractStatus:'FAIL',findings:['INVALID_CONTRACT_JSON']};}
  const contract=verifyUniversal(contractText);
  const result={...summary,contractStatus:contract.status,contractMetadataSha256:contract.metadataSha256};
  if(contract.status!=='PASS')return result;
  if(m.source.kind!=='room-service')return {...result,membershipStatus:'FAIL',findings:['WRONG_CONTRACT_KIND']};
  const missing=m.capabilities.filter(c=>!rooms.has(c.binding.room)).length;
  if(missing)return {...result,membershipStatus:'FAIL',missingRoomBindings:missing,findings:['UNKNOWN_ROOM']};
  const existingBindingReviewCount=m.capabilities.filter(c=>rooms.get(c.binding.room).capabilityBindings.length>0).length;
  const bound=existingBindingReviewCount>0;
  return {...result,membershipStatus:'DECLARED_MATCH',existingBindingReviewCount,unboundCandidateCount:m.capabilities.length-existingBindingReviewCount,bindingStatus:bound?'EXISTING_BINDING_REVIEW_REQUIRED':'UNBOUND',
    findings:[bound?'BINDING_SCHEMA_REVIEW_REQUIRED':'NO_DECLARED_SERVICE_BINDING']};
}
