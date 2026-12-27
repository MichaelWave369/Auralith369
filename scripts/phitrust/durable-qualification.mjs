// R10 synthetic-only custody layer. Linux/POSIX test directory, no live dispatch.
// Durable journal replay reuses R9; no production policy or credential migration.
import {createPublicKey,KeyObject,randomBytes,sign,verify} from 'node:crypto';
import {closeSync,fsyncSync,lstatSync,mkdirSync,mkdtempSync,openSync,readFileSync,renameSync,rmdirSync,unlinkSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {canonicalJson as canon,sha256,createQualificationHarness} from './qualification-harness.mjs';
export const PROFILE='phitrust.durable-synthetic-qualification.v1';
const DOMAIN='phitrust.synthetic-ledger-event.v1';
const MAX_EVENTS=256,MAX_BYTES=8_000_000,MAX_INPUT=16_384;
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,ks)=>obj(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const hash=x=>typeof x==='string'&&/^sha256:[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(x);
const pin=k=>sha256(k.export({type:'spki',format:'der'}));
const pub=k=>k instanceof KeyObject&&k.type==='public'&&k.asymmetricKeyType==='ed25519';
const bytes=r=>Buffer.from(DOMAIN+'\0'+canon(r),'utf8');
const base={profile:PROFILE,scope:'synthetic-durable-review-only',authorization:'NONE',runtimeAuthorized:false,executionPerformed:false,productionIdentityVerified:false};
const deny=reason=>({...base,decision:'DENY',reason});
const requireOk=(x,code)=>{if(!x)throw Error(code);};
function configDescriptor(c){
  requireOk(pub(c.issuerKey)&&pub(c.brokerPublicKey)&&c.subjectKeys instanceof Map,'INVALID_PUBLIC_KEYS');
  requireOk(typeof c.clock==='function'&&id(c.brokerId)&&id(c.issuerId),'INVALID_CONFIG');
  const subjectPins=[...c.subjectKeys].map(([id,key])=>{requireOk(pub(key),'INVALID_PUBLIC_KEYS');return {id,keyPin:pin(key)};}).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const brokerPin=pin(c.brokerPublicKey),issuerPin=pin(c.issuerKey);
  requireOk(![issuerPin,...subjectPins.map(s=>s.keyPin)].includes(brokerPin),'BROKER_KEY_REUSE');
  const minimumEpoch=c.minimumEpoch??1;
  // Independently exercise R9's trust-anchor validation at setup.
  createQualificationHarness({...c,minimumEpoch,clock:()=>0});
  return {brokerId:c.brokerId,issuerId:c.issuerId,minimumEpoch,brokerPin,issuerPin,subjectPins};
}
function signer(c,key){
  requireOk(key instanceof KeyObject&&key.type==='private'&&key.asymmetricKeyType==='ed25519'&&
    pin(createPublicKey(key))===pin(c.brokerPublicKey),'BROKER_SIGNER_MISMATCH');
  return key;
}
const checkpoint=(header,seq,head)=>({ledgerId:header.ledgerId,sequence:seq,headSha256:head});
const genesis=header=>sha256(canon(header));
const headOf=(record,signature)=>sha256(canon({record,signature}));
function syncDir(dir){const fd=openSync(dir,'r');try{fsyncSync(fd);}finally{closeSync(fd);}}
function writeAtomic(dir,data){
  const text=canon(data);
  requireOk(Buffer.byteLength(text)<=MAX_BYTES,'LEDGER_SIZE_LIMIT');
  const temp=join(dir,'.pending-'+randomBytes(12).toString('hex'));
  let fd=null;
  try{
    fd=openSync(temp,'wx',0o600);writeFileSync(fd,text,'utf8');fsyncSync(fd);closeSync(fd);fd=null;
    renameSync(temp,join(dir,'journal.json'));syncDir(dir);
  }finally{
    if(fd!==null)closeSync(fd);
    try{unlinkSync(temp);}catch(e){if(e.code!=='ENOENT')throw e;}
  }
}
function privateDir(dir){
  const s=lstatSync(dir);
  requireOk(s.isDirectory()&&!s.isSymbolicLink()&&(s.mode&0o077)===0,'UNSAFE_LEDGER_DIRECTORY');
}
function readJournal(dir){
  const path=join(dir,'journal.json'),s=lstatSync(path);
  requireOk(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&(s.mode&0o077)===0&&s.size<=MAX_BYTES,'UNSAFE_LEDGER_FILE');
  const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(readFileSync(path));
  const data=JSON.parse(text);
  requireOk(canon(data)===text&&exact(data,['header','events'])&&Array.isArray(data.events)&&data.events.length<=MAX_EVENTS,'INVALID_LEDGER');
  return data;
}
function validSignature(key,record,signature){
  if(typeof signature!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(signature))return false;
  const b=Buffer.from(signature,'base64url');
  return b.length===64&&b.toString('base64url')===signature&&verify(null,bytes(record),key,b);
}
function validInputs(kind,inputs){
  return Array.isArray(inputs)&&inputs.length===(kind==='install'?2:kind==='evaluate'?4:-1)&&
    inputs.every(x=>typeof x==='string'&&Buffer.byteLength(x)<=MAX_INPUT);
}
function apply(h,kind,inputs){return kind==='install'?h.installPolicy(...inputs):h.evaluate(...inputs);}
function checkAnchor(a,h,heads){
  requireOk(exact(a,['ledgerId','sequence','headSha256'])&&a.ledgerId===h.ledgerId&&Number.isSafeInteger(a.sequence)&&a.sequence>=0&&
    a.sequence<heads.length&&hash(a.headSha256)&&a.headSha256===heads[a.sequence],'CHECKPOINT_ROLLBACK_OR_FORK');
}
function replay(data,c,descriptor,anchor){
  const {header,events}=data;
  requireOk(exact(header,['profile','ledgerId','config'])&&header.profile===PROFILE&&id(header.ledgerId)&&
    canon(header.config)===canon(descriptor),'LEDGER_CONFIGURATION_MISMATCH');
  let time=0;
  const h=createQualificationHarness({...c,clock:()=>time});
  let prev=genesis(header);
  const heads=[prev];
  for(const [i,event] of events.entries()){
    requireOk(exact(event,['record','signature','inputs']),'INVALID_EVENT');
    const {record,signature,inputs}=event;
    requireOk(exact(record,['profile','ledgerId','sequence','previousSha256','operation','clock','inputsSha256','result'])&&
      record.profile===PROFILE&&record.ledgerId===header.ledgerId&&record.sequence===i+1&&record.previousSha256===prev&&
      validInputs(record.operation,inputs)&&record.inputsSha256===sha256(canon(inputs))&&
      validSignature(c.brokerPublicKey,record,signature),'EVENT_INTEGRITY_FAILURE');
    // null faithfully replays an invalid/throwing fixture clock.
    requireOk(record.clock===null||(Number.isSafeInteger(record.clock)&&record.clock>=0),'INVALID_EVENT_CLOCK');
    time=record.clock;
    const result=apply(h,record.operation,inputs);
    requireOk(canon(result)===canon(record.result),'REPLAY_RESULT_MISMATCH');
    prev=headOf(record,signature);heads.push(prev);
  }
  checkAnchor(anchor,header,heads);
  return {h,head:prev,checkpoint:checkpoint(header,events.length,prev),setTime:n=>{time=n;}};
}
// Initializes a NEW isolated test directory. Never initializes an existing path.
export function createSyntheticLedger(parent,config){
  requireOk(process.platform==='linux','LINUX_FIXTURE_ONLY');
  const descriptor=configDescriptor(config),dir=mkdtempSync(join(resolve(parent),'phitrust-r10-'));
  privateDir(dir);
  const header={profile:PROFILE,ledgerId:randomBytes(16).toString('hex'),config:descriptor};
  writeAtomic(dir,{header,events:[]});
  syncDir(resolve(parent));
  return {directory:dir,checkpoint:checkpoint(header,0,genesis(header))};
}
// Caller retains checkpoint outside ledger directory. No automatic stale-lock removal.
export function openSyntheticLedger({directory,checkpoint:anchor,config,brokerPrivateKey}){
  requireOk(process.platform==='linux','LINUX_FIXTURE_ONLY');
  const dir=resolve(directory),descriptor=configDescriptor(config),key=signer(config,brokerPrivateKey);
  // Copy trust anchors and the checkpoint, not caller-owned mutable containers.
  const cfg={...config,subjectKeys:new Map(config.subjectKeys)};
  let floor=structuredClone(anchor);
  function locked(fn){
    let acquired=false;
    try{
      privateDir(dir);
      try{mkdirSync(join(dir,'writer.lock'),{mode:0o700});acquired=true;}catch(e){if(e.code==='EEXIST')return deny('LEDGER_BUSY_OR_INTERRUPTED');throw e;}
      const data=readJournal(dir),state=replay(data,cfg,descriptor,floor);
      floor=structuredClone(state.checkpoint);
      const result=fn(data,state);
      rmdirSync(join(dir,'writer.lock'));acquired=false;
      syncDir(dir);
      return result;
    }catch{
      return deny('LEDGER_INTEGRITY_OR_CUSTODY_REFUSED');
    }finally{
      // Only remove the empty lock created by this invocation, never a lock
      // observed from another process or left behind by a terminated writer.
      if(acquired)try{rmdirSync(join(dir,'writer.lock'));syncDir(dir);}catch{}
    }
  }
  function run(operation,inputs){
    if(!validInputs(operation,inputs))return deny('INVALID_FIXTURE_INPUT');
    return locked((data,state)=>{
      if(data.events.length>=MAX_EVENTS)return deny('JOURNAL_CAPACITY');
      let clock;try{clock=cfg.clock();}catch{clock=null;}
      if(!Number.isSafeInteger(clock)||clock<0)clock=null;
      state.setTime(clock);
      const result=apply(state.h,operation,inputs);
      const record={profile:PROFILE,ledgerId:data.header.ledgerId,sequence:data.events.length+1,previousSha256:state.head,
        operation,clock,inputsSha256:sha256(canon(inputs)),result};
      const signature=sign(null,bytes(record),key).toString('base64url');
      data.events.push({record,signature,inputs});
      writeAtomic(dir,data); // commit before any positive receipt escapes
      const next=checkpoint(data.header,record.sequence,headOf(record,signature));
      floor=structuredClone(next);
      return {...base,decision:result.decision,reason:result.reason??null,syntheticBrokerReceipt:{record,signature},checkpoint:next};
    });
  }
  return Object.freeze({installPolicy:(...inputs)=>run('install',inputs),evaluate:(...inputs)=>run('evaluate',inputs),
    snapshot:()=>locked((_,state)=>({...base,decision:'READ_ONLY_SYNTHETIC_SNAPSHOT',checkpoint:state.checkpoint,state:state.h.snapshot()}))});
}
export function verifySyntheticReceipt(receipt,brokerPublicKey,expectedCheckpoint){
  try{
    const {record,signature}=receipt;
    return pub(brokerPublicKey)&&exact(receipt,['record','signature'])&&record.profile===PROFILE&&
      record.result?.runtimeAuthorized===false&&record.result?.executionPerformed===false&&record.result?.authorization==='NONE'&&
      validSignature(brokerPublicKey,record,signature)&&exact(expectedCheckpoint,['ledgerId','sequence','headSha256'])&&
      canon(expectedCheckpoint)===canon({ledgerId:record.ledgerId,sequence:record.sequence,headSha256:headOf(record,signature)});
  }catch{return false;}
}
