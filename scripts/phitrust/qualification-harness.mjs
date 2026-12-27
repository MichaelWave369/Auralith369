// R9 isolated, in-memory qualification only. No dispatch, callbacks, network,
// file writes, installed broker access, tokens, or production authority.
import {createHash,verify,KeyObject} from 'node:crypto';
import {verifyUniversal} from './verify-universal.mjs';

export const PROFILE='phitrust.enforcement-qualification.v1';
export const POLICY='phitrust.synthetic-policy.v1';
export const REQUEST='phitrust.synthetic-request.v1';
const MAX_POLICY_MS=3_600_000, MAX_REQUEST_MS=60_000, MAX_NONCES=1024;
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const hash=x=>typeof x==='string'&&/^sha256:[a-f0-9]{64}$/.test(x);
const time=x=>Number.isSafeInteger(x)&&x>=0;
export const canonicalJson=x=>JSON.stringify(x,(_,v)=>obj(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export const sha256=x=>'sha256:'+createHash('sha256').update(x).digest('hex');
// Distinct domains prevent policy/request substitution. Only used by this
// qualification protocol. Signing is intentionally left to ephemeral tests.
export function signedBytes(domain,text){
  if(![POLICY,REQUEST].includes(domain)||typeof text!=='string')throw Error('INVALID_DOMAIN');
  return Buffer.from(domain+'\0'+text,'utf8');
}
function parseCanonical(text){
  if(typeof text!=='string'||Buffer.byteLength(text)>1_000_000)throw Error('LIMIT');
  const value=JSON.parse(text),q=[[value,0]];
  while(q.length){
    const [v,d]=q.pop();
    if(d>40||(typeof v==='number'&&!Number.isFinite(v)))throw Error('LIMIT');
    if(v!==null&&typeof v==='object')for(const child of Object.values(v))q.push([child,d+1]);
  }
  // Exact canonical text rejects duplicate keys, trailing bytes, and ambiguous
  // formatting. Local JS profile; not a claim of cross-language JCS compliance.
  if(canonicalJson(value)!==text)throw Error('NON_CANONICAL');
  return value;
}
function publicEd25519(key){
  const k=key;
  if(!(k instanceof KeyObject)||k.type!=='public'||k.asymmetricKeyType!=='ed25519')throw Error('ED25519_PUBLIC_KEY_REQUIRED');
  return k;
}
const keyPin=k=>sha256(k.export({type:'spki',format:'der'}));
function verified(key,domain,text,signature){
  if(typeof signature!=='string'||! /^[A-Za-z0-9_-]{86}$/.test(signature))return false;
  const bytes=Buffer.from(signature,'base64url');
  if(bytes.length!==64||bytes.toString('base64url')!==signature)return false;
  try{return verify(null,signedBytes(domain,text),key,bytes);}catch{return false;}
}
const listIds=x=>Array.isArray(x)&&x.length<=1024&&x.every(id)&&new Set(x).size===x.length;
const scopeFields=['subject','source','capability','contractSha256','payloadSha256'];
const scopeValid=x=>id(x.subject)&&id(x.source)&&id(x.capability)&&hash(x.contractSha256)&&hash(x.payloadSha256);
const sameScope=(x,y)=>scopeFields.every(k=>x[k]===y[k]);
const base=Object.freeze({profile:PROFILE,scope:'synthetic-in-memory-only',runtimeAuthorized:false,executionPerformed:false,
  productionIdentityVerified:false,brokerAttested:false,authorization:'NONE'});
const refuse=reason=>({...base,decision:'DENY',reason});

// Trust anchors/clock are supplied by the isolated test host, not by signed
// documents. The harness has no ability to contact or act on a real broker.
export function createQualificationHarness({brokerId,issuerId,issuerKey,subjectKeys,clock,minimumEpoch=1}){
  if(!id(brokerId)||!id(issuerId)||typeof clock!=='function'||!(subjectKeys instanceof Map)||
    !subjectKeys.size||subjectKeys.size>128||!Number.isSafeInteger(minimumEpoch)||minimumEpoch<1)throw Error('INVALID_HARNESS_CONFIG');
  const issuer=publicEd25519(issuerKey),subjects=new Map(),pins=new Set([keyPin(issuer)]);
  for(const [subject,key] of subjectKeys){
    if(!id(subject)||subject===issuerId)throw Error('INVALID_SUBJECT');
    const k=publicEd25519(key),pin=keyPin(k);
    if(pins.has(pin))throw Error('KEY_REUSE');
    pins.add(pin);subjects.set(subject,k);
  }
  let policy=null,policySha256=null,lastTime=-1,clockFailed=false;
  const nonces=new Set(),revokedSubjects=new Set(),revokedGrants=new Set();
  function now(){
    if(clockFailed)return null;
    let n;
    try{n=clock();}catch{clockFailed=true;return null;}
    if(!time(n)||n<lastTime){clockFailed=true;return null;}
    lastTime=n;return n;
  }
  function installPolicy(text,signature){
    const n=now();if(n===null)return refuse('CLOCK_UNTRUSTED');
    let p;try{p=parseCanonical(text);}catch{return refuse('INVALID_POLICY_JSON');}
    if(!exact(p,['profile','issuer','audience','epoch','notBefore','expiresAt','revokedSubjects','revokedGrants','rules'])||
      p.profile!==POLICY||p.issuer!==issuerId||p.audience!==brokerId||!Number.isSafeInteger(p.epoch)||p.epoch<minimumEpoch||
      !time(p.notBefore)||!time(p.expiresAt)||p.expiresAt<=p.notBefore||p.expiresAt-p.notBefore>MAX_POLICY_MS||
      !listIds(p.revokedSubjects)||!listIds(p.revokedGrants)||!Array.isArray(p.rules)||p.rules.length>1024)
      return refuse('INVALID_POLICY');
    if(!verified(issuer,POLICY,text,signature))return refuse('ISSUER_SIGNATURE_INVALID');
    if(n<p.notBefore||n>=p.expiresAt)return refuse('POLICY_NOT_CURRENT');
    if(policy&&p.epoch<=policy.epoch)return refuse('POLICY_ROLLBACK_OR_REPLAY');
    const ids=new Set();
    for(const rule of p.rules){
      if(!exact(rule,['id',...scopeFields,'effect'])||!id(rule.id)||ids.has(rule.id)||
        !scopeValid(rule)||!subjects.has(rule.subject)||!['allow','deny'].includes(rule.effect))return refuse('INVALID_RULE');
      ids.add(rule.id);
    }
    if([...revokedSubjects].some(s=>!p.revokedSubjects.includes(s))||[...revokedGrants].some(g=>!p.revokedGrants.includes(g)))
      return refuse('REVOCATION_ROLLBACK');
    // Commit only after the entire candidate has been checked. Failures do not
    // replace the previous snapshot; that snapshot continues only until expiry.
    policy=p;policySha256=sha256(text);
    for(const s of p.revokedSubjects)revokedSubjects.add(s);
    for(const g of p.revokedGrants)revokedGrants.add(g);
    return {...base,decision:'POLICY_INSTALLED_FOR_SIMULATION',policyEpoch:p.epoch,policySha256,issuerKeySignatureVerified:true};
  }
  function evaluate(requestText,signature,contractText,payloadText){
    const n=now();if(n===null)return refuse('CLOCK_UNTRUSTED');
    if(!policy||n<policy.notBefore||n>=policy.expiresAt)return refuse('NO_CURRENT_POLICY');
    let r,m;
    try{r=parseCanonical(requestText);m=parseCanonical(contractText);}catch{return refuse('INVALID_REQUEST_OR_CONTRACT_JSON');}
    if(!exact(r,['profile','audience','epoch','policySha256','grantId',...scopeFields,'nonce','notBefore','expiresAt'])||
      r.profile!==REQUEST||r.audience!==brokerId||r.epoch!==policy.epoch||r.policySha256!==policySha256||!id(r.grantId)||!scopeValid(r)||
      typeof r.nonce!=='string'||!/^[a-f0-9]{32}$/.test(r.nonce)||!time(r.notBefore)||!time(r.expiresAt)||
      r.expiresAt<=r.notBefore||r.expiresAt-r.notBefore>MAX_REQUEST_MS||r.notBefore<policy.notBefore||r.expiresAt>policy.expiresAt)
      return refuse('INVALID_REQUEST_OR_POLICY_BINDING');
    const key=subjects.get(r.subject);
    if(!key||!verified(key,REQUEST,requestText,signature))return refuse('SUBJECT_SIGNATURE_INVALID');
    if(n<r.notBefore||n>=r.expiresAt)return refuse('REQUEST_NOT_CURRENT');
    if(revokedSubjects.has(r.subject)||revokedGrants.has(r.grantId))return refuse('REVOKED');
    const nonceKey=r.subject+':'+r.nonce;
    if(nonces.has(nonceKey))return refuse('REPLAY');
    if(nonces.size>=MAX_NONCES)return refuse('REPLAY_STORE_FULL');
    let report;
    try{report=verifyUniversal(contractText);}catch{return refuse('INVALID_CONTRACT');}
    // R5 metadata proof only; does not prove implementation, schema validity or
    // runtime argument semantics. Exact payload bytes are separately bound.
    if(report.status!=='PASS'||report.metadataSha256!==r.contractSha256||m.source.id!==r.source||
      !m.capabilities.some(c=>c.id===r.capability))return refuse('CONTRACT_MISMATCH');
    if(typeof payloadText!=='string'||Buffer.byteLength(payloadText)>1_000_000||sha256(payloadText)!==r.payloadSha256)
      return refuse('PAYLOAD_MISMATCH');
    if(policy.rules.some(x=>x.effect==='deny'&&sameScope(x,r)))return refuse('EXPLICIT_DENY');
    if(!policy.rules.some(x=>x.effect==='allow'&&x.id===r.grantId&&sameScope(x,r)))return refuse('NO_EXACT_GRANT');
    // Consume once before reporting a synthetic match. No external action follows.
    nonces.add(nonceKey);
    return {...base,decision:'SIMULATED_ALLOW',reason:'EXACT_SIGNED_MATCH',subjectKeySignatureVerified:true,
      policyEpoch:policy.epoch,policySha256,requestSha256:sha256(requestText),contractSha256:r.contractSha256,payloadSha256:r.payloadSha256};
  }
  function snapshot(){
    return {...base,policyEpoch:policy?.epoch??null,policySha256,consumedNonceCount:nonces.size,
      revokedSubjectCount:revokedSubjects.size,revokedGrantCount:revokedGrants.size,clockFailed};
  }
  return Object.freeze({installPolicy,evaluate,snapshot});
}
