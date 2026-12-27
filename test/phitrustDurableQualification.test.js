import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {POLICY,REQUEST,canonicalJson as canon,sha256,signedBytes} from '../scripts/phitrust/qualification-harness.mjs';
import {createSyntheticLedger,openSyntheticLedger,verifySyntheticReceipt} from '../scripts/phitrust/durable-qualification.mjs';
import {PROFILE as UNIVERSAL,verifyUniversal} from '../scripts/phitrust/verify-universal.mjs';
const NOW=1_800_000_000_000;
const payload='{"query":"synthetic"}';
const contract=canon({profile:UNIVERSAL,source:{id:'fixture',kind:'native-tool',revision:'v1'},capabilities:[{
  id:'query',description:'Synthetic.',inputSchema:{type:'object',properties:{},required:[],additionalProperties:false},outputSchema:null,
  annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false,untrustedContentHint:true,consequentialHint:false},binding:{tool:'query'}
}]});
const binding={subject:'seat-a',source:'fixture',capability:'query',contractSha256:verifyUniversal(contract).metadataSha256,payloadSha256:sha256(payload)};
function setup(t){
  const root=mkdtempSync(join(tmpdir(),'phitrust-r10-test-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const issuer=generateKeyPairSync('ed25519'),subject=generateKeyPairSync('ed25519'),broker=generateKeyPairSync('ed25519');
  let time=NOW;
  const config={brokerId:'fixture-broker',issuerId:'fixture-issuer',issuerKey:issuer.publicKey,
    brokerPublicKey:broker.publicKey,subjectKeys:new Map([['seat-a',subject.publicKey]]),clock:()=>time};
  const created=createSyntheticLedger(root,config);
  const file=join(created.directory,'journal.json');
  const open=(checkpoint=created.checkpoint,c=config,key=broker.privateKey)=>openSyntheticLedger({directory:created.directory,checkpoint,config:c,brokerPrivateKey:key});
  const policy={profile:POLICY,issuer:'fixture-issuer',audience:'fixture-broker',epoch:1,notBefore:NOW-1000,expiresAt:NOW+120_000,
    revokedSubjects:[],revokedGrants:[],rules:[{id:'grant-a',...binding,effect:'allow'}]};
  const signed=(domain,value,key)=>{const text=canon(value);return [text,sign(null,signedBytes(domain,text),key).toString('base64url')];};
  const install=(h,p=policy)=>h.installPolicy(...signed(POLICY,p,issuer.privateKey));
  const req=(p=policy,i=1)=>({profile:REQUEST,audience:'fixture-broker',epoch:p.epoch,policySha256:sha256(canon(p)),
    grantId:'grant-a',...binding,nonce:i.toString(16).padStart(32,'0'),notBefore:NOW-100,expiresAt:NOW+30_000});
  const inputs=(p=policy,i=1)=>[...signed(REQUEST,req(p,i),subject.privateKey),contract,payload];
  return {root,created,file,open,install,inputs,policy,config,broker,issuer,subject,setTime:n=>{time=n;}};
}
const options={skip:process.platform!=='linux'};
test('signed broker receipt binds exact checkpoint; restart preserves consumed nonce',options,t=>{
  const s=setup(t),h=s.open(),p=s.install(h),r=h.evaluate(...s.inputs());
  assert.equal(p.decision,'POLICY_INSTALLED_FOR_SIMULATION');assert.equal(r.decision,'SIMULATED_ALLOW');assert.equal(r.runtimeAuthorized,false);
  assert.equal(verifySyntheticReceipt(r.syntheticBrokerReceipt,s.broker.publicKey,r.checkpoint),true);
  assert.equal(verifySyntheticReceipt(r.syntheticBrokerReceipt,s.issuer.publicKey,r.checkpoint),false);
  const tampered=structuredClone(r.syntheticBrokerReceipt);tampered.record.result.decision='DENY';
  assert.equal(verifySyntheticReceipt(tampered,s.broker.publicKey,r.checkpoint),false);
  const reopened=s.open(r.checkpoint),again=reopened.evaluate(...s.inputs());
  assert.equal(again.reason,'REPLAY');assert.equal(reopened.snapshot().state.consumedNonceCount,1);
});
test('persisted revocation and policy epoch survive restart; rollback cannot erase revoked grants',options,t=>{
  const s=setup(t),h=s.open();s.install(h);
  const p={...s.policy,epoch:2,revokedGrants:['grant-a']};
  const r=s.install(h,p),reopened=s.open(r.checkpoint);
  assert.equal(reopened.evaluate(...s.inputs(p)).reason,'REVOKED');
  assert.equal(s.install(reopened,s.policy).reason,'POLICY_ROLLBACK_OR_REPLAY');
  assert.equal(s.install(reopened,{...s.policy,epoch:3}).reason,'REVOCATION_ROLLBACK');
  assert.equal(reopened.snapshot().state.revokedGrantCount,1);
});
test('external checkpoint refuses even a previously valid signed truncated journal',options,t=>{
  const s=setup(t),h=s.open(),p=s.install(h),old=readFileSync(s.file),r=h.evaluate(...s.inputs());
  writeFileSync(s.file,old);
  assert.equal(s.open(r.checkpoint).snapshot().decision,'DENY');
  assert.equal(h.snapshot().decision,'DENY'); // same handle tracks its advancing floor
  assert.equal(s.open(p.checkpoint).snapshot().decision,'READ_ONLY_SYNTHETIC_SNAPSHOT'); // stale external anchor cannot prove newer history
});
test('tamper with a signed event, missing journal or mismatched trust anchors fails closed',options,t=>{
  const s=setup(t),h=s.open(),p=s.install(h),original=readFileSync(s.file);
  const data=JSON.parse(original);data.events[0].record.clock+=1;writeFileSync(s.file,canon(data));
  assert.equal(s.open(p.checkpoint).snapshot().decision,'DENY');
  writeFileSync(s.file,original);
  const other=generateKeyPairSync('ed25519');
  assert.equal(s.open(p.checkpoint,{...s.config,issuerKey:other.publicKey}).snapshot().decision,'DENY');
  assert.throws(()=>s.open(p.checkpoint,s.config,other.privateKey),/BROKER_SIGNER/);
  rmSync(s.file);assert.equal(s.open(p.checkpoint).snapshot().decision,'DENY');assert.equal(existsSync(s.file),false);
});
test('clock high-water and latch survive restart, including denied operations',options,t=>{
  const s=setup(t),h=s.open(),p=s.install(h);s.setTime(NOW+20);
  const d=h.evaluate(...s.inputs(s.policy,1));assert.equal(d.decision,'SIMULATED_ALLOW');
  s.setTime(NOW+1);const reopened=s.open(d.checkpoint),r=reopened.evaluate(...s.inputs(s.policy,2));
  assert.equal(r.reason,'CLOCK_UNTRUSTED');s.setTime(NOW+100);
  assert.equal(s.open(r.checkpoint).evaluate(...s.inputs(s.policy,3)).reason,'CLOCK_UNTRUSTED');
});
const moduleUrl=new URL('../scripts/phitrust/durable-qualification.mjs',import.meta.url).href;
const childSource=`
import {readFileSync} from 'node:fs';
import {createPublicKey,createPrivateKey} from 'node:crypto';
import {openSyntheticLedger} from ${JSON.stringify(moduleUrl)};
const x=JSON.parse(readFileSync(0,'utf8'));
const config={brokerId:x.brokerId,issuerId:x.issuerId,issuerKey:createPublicKey(x.issuer),
 brokerPublicKey:createPublicKey(x.broker),subjectKeys:new Map([['seat-a',createPublicKey(x.subject)]]),clock:()=>x.time};
const h=openSyntheticLedger({directory:x.directory,checkpoint:x.checkpoint,config,brokerPrivateKey:createPrivateKey(x.privateKey)});
const result=h.evaluate(...x.inputs);
if(x.loseReceipt)process.exit(result.decision==='SIMULATED_ALLOW'?17:18);
console.log(JSON.stringify(result));
`;
function child(s,checkpoint,loseReceipt=false){
  const publicPem=k=>k.export({type:'spki',format:'pem'}).toString();
  const input={directory:s.created.directory,checkpoint,brokerId:s.config.brokerId,issuerId:s.config.issuerId,time:NOW,
    issuer:publicPem(s.issuer.publicKey),subject:publicPem(s.subject.publicKey),broker:publicPem(s.broker.publicKey),
    privateKey:s.broker.privateKey.export({type:'pkcs8',format:'pem'}).toString(),inputs:s.inputs(),loseReceipt};
  return new Promise((resolve,reject)=>{
    const p=spawn(process.execPath,['--input-type=module','-e',childSource],{stdio:['pipe','pipe','pipe']});
    let out='',err='';p.stdout.on('data',x=>out+=x);p.stderr.on('data',x=>err+=x);p.on('error',reject);
    p.on('close',code=>resolve({code,out,err}));p.stdin.end(JSON.stringify(input));
  });
}
test('two independent processes cannot both consume the same signed nonce',options,async t=>{
  const s=setup(t),p=s.install(s.open());
  const results=await Promise.all([child(s,p.checkpoint),child(s,p.checkpoint)]);
  assert.ok(results.every(x=>x.code===0),JSON.stringify(results.map(x=>({code:x.code,err:x.err}))));
  const rs=results.map(x=>JSON.parse(x.out));assert.equal(rs.filter(r=>r.decision==='SIMULATED_ALLOW').length,1);
  assert.ok(rs.some(r=>['LEDGER_BUSY_OR_INTERRUPTED','REPLAY'].includes(r.reason)));
  assert.equal(s.open(p.checkpoint).evaluate(...s.inputs()).reason,'REPLAY');
});
test('commit then lost response still consumes nonce after reopening',options,async t=>{
  const s=setup(t),p=s.install(s.open()),r=await child(s,p.checkpoint,true);
  assert.equal(r.code,17);assert.equal(r.out,'');
  assert.equal(s.open(p.checkpoint).evaluate(...s.inputs()).reason,'REPLAY');
});
test('abandoned writer lock is never removed or bypassed',options,async t=>{
  const s=setup(t),p=s.install(s.open()),lock=join(s.created.directory,'writer.lock');
  const proc=spawn(process.execPath,['-e','require("node:fs").mkdirSync(process.argv[1],{mode:0o700});process.exit(23)',lock]);
  const code=await new Promise((resolve,reject)=>{proc.on('error',reject);proc.on('close',resolve);});
  assert.equal(code,23);assert.equal(s.open(p.checkpoint).snapshot().reason,'LEDGER_BUSY_OR_INTERRUPTED');
  assert.equal(existsSync(lock),true);
});
test('returned checkpoint cannot mutate the handle rollback floor',options,t=>{
  const s=setup(t),h=s.open(),p=s.install(h),old=readFileSync(s.file);
  const r=h.evaluate(...s.inputs());
  Object.assign(r.checkpoint,p.checkpoint);
  writeFileSync(s.file,old);
  assert.equal(h.snapshot().decision,'DENY');
});
test('journal capacity refuses without deleting historical records',options,t=>{
  const s=setup(t),h=s.open();
  for(let i=0;i<256;i++)assert.equal(h.evaluate('','','','').reason,'NO_CURRENT_POLICY');
  const before=readFileSync(s.file);
  assert.equal(h.evaluate('','','','').reason,'JOURNAL_CAPACITY');
  assert.deepEqual(readFileSync(s.file),before);
  assert.equal(h.snapshot().checkpoint.sequence,256);
});
