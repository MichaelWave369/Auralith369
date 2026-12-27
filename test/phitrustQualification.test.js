import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {POLICY,REQUEST,canonicalJson as canon,sha256,signedBytes,createQualificationHarness} from '../scripts/phitrust/qualification-harness.mjs';
import {PROFILE as UNIVERSAL,verifyUniversal} from '../scripts/phitrust/verify-universal.mjs';

const NOW=1_800_000_000_000;
const payload='{"query":"synthetic fixture"}';
const contract=canon({profile:UNIVERSAL,source:{id:'fixture',kind:'native-tool',revision:'v1'},capabilities:[{
  id:'query',description:'Synthetic no-op.',inputSchema:{type:'object',properties:{query:{type:'string',description:'Fixture'}},required:['query'],additionalProperties:false},outputSchema:null,
  annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false,untrustedContentHint:true,consequentialHint:false},binding:{tool:'query'}
}]});
const binding={subject:'seat-a',source:'fixture',capability:'query',contractSha256:verifyUniversal(contract).metadataSha256,payloadSha256:sha256(payload)};
const nonce=i=>i.toString(16).padStart(32,'0');
function setup(minimumEpoch=1){
  const issuer=generateKeyPairSync('ed25519'),a=generateKeyPairSync('ed25519'),b=generateKeyPairSync('ed25519');
  let now=NOW;
  const h=createQualificationHarness({brokerId:'fixture-broker',issuerId:'fixture-issuer',issuerKey:issuer.publicKey,
    subjectKeys:new Map([['seat-a',a.publicKey],['seat-b',b.publicKey]]),clock:()=>now,minimumEpoch});
  const policy={profile:POLICY,issuer:'fixture-issuer',audience:'fixture-broker',epoch:minimumEpoch,notBefore:NOW-1000,expiresAt:NOW+120_000,
    revokedSubjects:[],revokedGrants:[],rules:[{id:'grant-a',...binding,effect:'allow'}]};
  const signed=(domain,value,key)=>{const text=canon(value);return [text,sign(null,signedBytes(domain,text),key.privateKey).toString('base64url')];};
  const install=(p=policy,key=issuer)=>h.installPolicy(...signed(POLICY,p,key));
  const request=(p=policy,i=1)=>({profile:REQUEST,audience:'fixture-broker',epoch:p.epoch,policySha256:sha256(canon(p)),
    grantId:'grant-a',...binding,nonce:nonce(i),notBefore:NOW-100,expiresAt:NOW+30_000});
  const evaluate=(r=request(),key=a,c=contract,p=payload)=>h.evaluate(...signed(REQUEST,r,key),c,p);
  return {h,policy,issuer,a,b,install,request,evaluate,signed,setTime:n=>{now=n;}};
}
const denied=(r,reason)=>{assert.equal(r.decision,'DENY');assert.equal(r.reason,reason);assert.equal(r.runtimeAuthorized,false);};
test('signed issuer and subject prove exact synthetic scope without executing anything',()=>{
  const s=setup();
  denied(s.evaluate(),'NO_CURRENT_POLICY');
  assert.equal(s.install().decision,'POLICY_INSTALLED_FOR_SIMULATION');
  const r=s.evaluate();
  assert.equal(r.decision,'SIMULATED_ALLOW');assert.equal(r.executionPerformed,false);assert.equal(r.runtimeAuthorized,false);
  assert.equal(r.subjectKeySignatureVerified,true);assert.equal(r.brokerAttested,false);assert.equal(r.authorization,'NONE');
  assert.equal(s.h.snapshot().consumedNonceCount,1);
});
test('wrong issuer and tampered signed policy refuse atomically',()=>{
  const s=setup();denied(s.install(s.policy,s.b),'ISSUER_SIGNATURE_INVALID');
  const [text,sig]=s.signed(POLICY,s.policy,s.issuer);
  const altered=canon({...s.policy,epoch:2});
  denied(s.h.installPolicy(altered,sig),'ISSUER_SIGNATURE_INVALID');
  assert.equal(s.h.snapshot().policyEpoch,null);
  s.install();denied(s.h.installPolicy(text+' ',sig),'INVALID_POLICY_JSON');
  assert.equal(s.h.snapshot().policyEpoch,1);
});
test('wrong subject key, invalid signature and cross-domain signatures refuse',()=>{
  const s=setup();s.install();
  denied(s.evaluate(s.request(),s.b),'SUBJECT_SIGNATURE_INVALID');
  const [text,sig]=s.signed(POLICY,s.request(),s.a);
  denied(s.h.evaluate(text,sig,contract,payload),'SUBJECT_SIGNATURE_INVALID');
  denied(s.h.evaluate(text,'bad',contract,payload),'SUBJECT_SIGNATURE_INVALID');
});
test('broker audience, policy hash and epoch are exact',()=>{
  const s=setup();s.install();
  for(const c of [{audience:'other'},{epoch:2},{policySha256:'sha256:'+'0'.repeat(64)}])
    denied(s.evaluate({...s.request(),...c}),'INVALID_REQUEST_OR_POLICY_BINDING');
  denied(s.install({...s.policy,audience:'other'}),'INVALID_POLICY');
});
test('modified contracts, capability names and payload bytes deny',()=>{
  const s=setup();s.install();
  const changed=JSON.parse(contract);changed.source.revision='v2';
  denied(s.evaluate(s.request(),s.a,canon(changed)),'CONTRACT_MISMATCH');
  denied(s.evaluate({...s.request(),capability:'unlisted'}),'CONTRACT_MISMATCH');
  denied(s.evaluate(s.request(),s.a,contract,payload+' '),'PAYLOAD_MISMATCH');
  denied(s.evaluate({...s.request(),payloadSha256:sha256('other')},s.a,contract,'other'),'NO_EXACT_GRANT');
  assert.equal(s.h.snapshot().consumedNonceCount,0);
});
test('no wildcard, unknown scopes, duplicate grants or delegation fields',()=>{
  const s=setup();
  denied(s.install({...s.policy,rules:[{...s.policy.rules[0],subject:'*'}]}),'INVALID_RULE');
  denied(s.install({...s.policy,rules:[{...s.policy.rules[0],delegation:true}]}),'INVALID_RULE');
  denied(s.install({...s.policy,rules:[s.policy.rules[0],s.policy.rules[0]]}),'INVALID_RULE');
  denied(s.install({...s.policy,rules:[{...s.policy.rules[0],subject:'unregistered'}]}),'INVALID_RULE');
  s.install();
  denied(s.evaluate({...s.request(),delegated:true}),'INVALID_REQUEST_OR_POLICY_BINDING');
  denied(s.evaluate({...s.request(),grantId:'other'}),'NO_EXACT_GRANT');
});
test('explicit deny wins even when another grant matches',()=>{
  const s=setup(),p={...s.policy,rules:[...s.policy.rules,{...s.policy.rules[0],id:'deny-a',effect:'deny'}]};
  s.install(p);denied(s.evaluate(s.request(p)),'EXPLICIT_DENY');
});
test('request expiry, future windows and policy expiry use supplied clock',()=>{
  const s=setup();s.install();
  denied(s.evaluate({...s.request(),notBefore:NOW+10}),'REQUEST_NOT_CURRENT');
  denied(s.evaluate({...s.request(),expiresAt:NOW}),'REQUEST_NOT_CURRENT');
  s.setTime(s.policy.expiresAt);denied(s.evaluate(),'NO_CURRENT_POLICY');
});
test('clock regression latches fail closed for the instance',()=>{
  const s=setup();s.install();s.setTime(NOW-1);
  denied(s.evaluate(),'CLOCK_UNTRUSTED');s.setTime(NOW+1);
  denied(s.evaluate(),'CLOCK_UNTRUSTED');assert.equal(s.h.snapshot().clockFailed,true);
});
test('successful nonce cannot be replayed, even across signed policy epochs',()=>{
  const s=setup();s.install();assert.equal(s.evaluate().decision,'SIMULATED_ALLOW');denied(s.evaluate(),'REPLAY');
  const p={...s.policy,epoch:2};s.install(p);
  denied(s.evaluate(s.request()),'INVALID_REQUEST_OR_POLICY_BINDING');
  denied(s.evaluate(s.request(p)),'REPLAY');
  assert.equal(s.evaluate(s.request(p,2)).decision,'SIMULATED_ALLOW');
});
test('revoked grants and subjects deny and cumulative revocations cannot be erased',()=>{
  const s=setup();s.install();
  const p={...s.policy,epoch:2,revokedGrants:['grant-a']};s.install(p);
  denied(s.evaluate(s.request(p)),'REVOKED');
  denied(s.install({...s.policy,epoch:3}),'REVOCATION_ROLLBACK');
  assert.equal(s.h.snapshot().policyEpoch,2);
  const q={...p,epoch:3,revokedSubjects:['seat-a']};s.install(q);
  denied(s.evaluate(s.request(q,2)),'REVOKED');
  denied(s.install(p),'POLICY_ROLLBACK_OR_REPLAY');
});
test('minimum policy epoch and failed replacement retain previous valid snapshot',()=>{
  const s=setup(4);
  denied(s.install({...s.policy,epoch:3}),'INVALID_POLICY');s.install();
  denied(s.install({...s.policy,epoch:5,rules:[{...s.policy.rules[0],effect:'maybe'}]}),'INVALID_RULE');
  assert.equal(s.h.snapshot().policyEpoch,4);assert.equal(s.evaluate().decision,'SIMULATED_ALLOW');
});
test('noncanonical/duplicate JSON and oversized window refuse',()=>{
  const s=setup();s.install();
  const [text,sig]=s.signed(REQUEST,s.request(),s.a);
  denied(s.h.evaluate(text.replace('{','{"audience":"other",'),sig,contract,payload),'INVALID_REQUEST_OR_CONTRACT_JSON');
  denied(s.evaluate(s.request(),s.a,contract+' '),'INVALID_REQUEST_OR_CONTRACT_JSON');
  denied(s.evaluate({...s.request(),expiresAt:NOW+60_001}),'INVALID_REQUEST_OR_POLICY_BINDING');
});
test('trust anchors disallow key reuse and non-Ed25519 public keys',()=>{
  const a=generateKeyPairSync('ed25519'),b=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  const cfg={brokerId:'fixture-broker',issuerId:'fixture-issuer',issuerKey:a.publicKey,clock:()=>NOW};
  assert.throws(()=>createQualificationHarness({...cfg,subjectKeys:new Map([['seat-a',a.publicKey]])}),/KEY_REUSE/);
  assert.throws(()=>createQualificationHarness({...cfg,subjectKeys:new Map([['seat-a',b.publicKey]])}),/ED25519/);
  assert.throws(()=>createQualificationHarness({...cfg,subjectKeys:new Map([['seat-a',a.privateKey]])}),/ED25519/);
});
test('bounded replay store refuses rather than evicting history',()=>{
  const s=setup();s.install();
  for(let i=0;i<1024;i++)assert.equal(s.evaluate(s.request(s.policy,i)).decision,'SIMULATED_ALLOW');
  denied(s.evaluate(s.request(s.policy,1024)),'REPLAY_STORE_FULL');
  denied(s.evaluate(s.request(s.policy,0)),'REPLAY');
  assert.equal(s.h.snapshot().consumedNonceCount,1024);
});
