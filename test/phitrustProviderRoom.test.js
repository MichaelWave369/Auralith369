import test from 'node:test';
import assert from 'node:assert/strict';
import {PROFILE,reviewProviderInventory,reviewRoomAtlas} from '../scripts/phitrust/review-provider-room.mjs';
import {PROFILE as UNIVERSAL} from '../scripts/phitrust/verify-universal.mjs';
const j=JSON.stringify;
const src=(id,kind)=>({id,kind,revision:'fixture-v1'});
const provider=(id='phiserve',model='test-model')=>({profile:UNIVERSAL,source:src(id,'local-provider'),capabilities:[cap({provider:id,model,operation:'chat'})]});
const cap=binding=>({id:'candidate',description:'Synthetic candidate.',inputSchema:{type:'object',properties:{},required:[],additionalProperties:false},outputSchema:null,
  annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false,openWorldHint:false,untrustedContentHint:true,consequentialHint:true},binding});
const native=()=>({profile:PROFILE,source:src('phiserve','local-provider'),format:'phiserve.models.v1',inventory:{schema_version:1,models:{'test-model':'D:/private/weights.gguf'}}});
const tags=()=>({profile:PROFILE,source:src('ollama','local-provider'),format:'ollama.tags',inventory:{models:[{name:'test-model',model:'test-model',digest:'a'.repeat(64),details:{family:'example'}}]}});
const atlas=()=>({operation:'ΦHomeWeave369',roomCount:2,rooms:['01','02'].map(id=>({id,name:'Synthetic '+id,file:'fixture-'+id+'.jpg',approved:false,runtimeStatus:'NOT_QUALIFIED',capabilityBindings:[],modelBindings:[]}))});
const room=(id='01')=>({profile:UNIVERSAL,source:src('demo','room-service'),capabilities:[cap({room:id,service:'demo',operation:'list'})]});
test('PhiServe registry aliases match without reading or exposing weight paths',()=>{
  const c=native(),r=reviewProviderInventory(j(c),j(provider()));
  assert.equal(r.membershipStatus,'DECLARED_MATCH');assert.equal(r.modelBytesVerified,false);assert.equal(r.processVerified,false);
  assert.equal(r.operationVerified,false);assert.ok(!j(r).includes('private'));
  c.inventory.models['test-model']='different path';assert.equal(reviewProviderInventory(j(c),j(provider())).reducedInventorySha256,r.reducedInventorySha256);
});
test('Ollama tags and ps metadata are distinct but neither verifies a process',()=>{
  const c=tags(),r=reviewProviderInventory(j(c),j(provider('ollama')));
  assert.equal(r.declaredDigestCount,1);assert.equal(r.membershipStatus,'DECLARED_MATCH');
  c.format='ollama.ps';const p=reviewProviderInventory(j(c),j(provider('ollama')));
  assert.equal(p.processVerified,false);assert.notEqual(p.reducedInventorySha256,r.reducedInventorySha256);
});
test('PhiServe compatibility tags and process metadata use distinct provider identity',()=>{
  const c=tags();c.source=src('phiserve','local-provider');c.format='phiserve.tags';delete c.inventory.models[0].digest;
  const r=reviewProviderInventory(j(c),j(provider()));assert.equal(r.membershipStatus,'DECLARED_MATCH');
  assert.equal(r.declaredDigestCount,0);
  c.format='phiserve.ps';assert.equal(reviewProviderInventory(j(c),j(provider())).processVerified,false);
});
test('provider mismatch, absent alias, malformed digest and duplicates fail',()=>{
  assert.equal(reviewProviderInventory(j(native()),j(provider('phiserve','missing'))).membershipStatus,'FAIL');
  assert.equal(reviewProviderInventory(j(native()),j(provider('ollama'))).membershipStatus,'FAIL');
  const c=tags();c.inventory.models.push(c.inventory.models[0]);assert.equal(reviewProviderInventory(j(c),j(provider('ollama'))).status,'FAIL');
  c.inventory.models.pop();c.inventory.models[0].digest='fake';assert.equal(reviewProviderInventory(j(c),j(provider('ollama'))).status,'FAIL');
});
test('actual planning shape counts rooms and candidate matches never authorize',()=>{
  const a=atlas(),r=reviewRoomAtlas(j(a),j(room()));
  assert.equal(r.roomCount,2);assert.equal(r.notQualifiedCount,2);assert.equal(r.membershipStatus,'DECLARED_MATCH');
  assert.equal(r.bindingStatus,'UNBOUND');assert.equal(r.authorization,'NONE');assert.equal(r.serviceVerified,false);
  assert.equal(reviewRoomAtlas(j(a),j(room('03'))).membershipStatus,'FAIL');
});
test('existing binding and approved flags do not qualify a service',()=>{
  const a=atlas();a.rooms[0].approved=true;a.rooms[0].capabilityBindings.push({candidate:'unknown-format'});
  const r=reviewRoomAtlas(j(a),j(room()));assert.equal(r.bindingStatus,'EXISTING_BINDING_REVIEW_REQUIRED');
  assert.equal(r.approvedFlagCount,1);assert.equal(r.authorization,'NONE');
});
test('atlas rejects duplicate identities/count and digest detects changes',()=>{
  const a=atlas(),r=reviewRoomAtlas(j(a));a.rooms[0].name='Updated';assert.notEqual(reviewRoomAtlas(j(a)).atlasSha256,r.atlasSha256);
  a.rooms[0].id=a.rooms[1].id;assert.equal(reviewRoomAtlas(j(a)).status,'FAIL');
  assert.equal(reviewRoomAtlas(j({...atlas(),roomCount:3})).status,'FAIL');
});
test('malformed and invalid contract snapshots fail without implied execution',()=>{
  assert.equal(reviewRoomAtlas('null').status,'FAIL');assert.equal(reviewProviderInventory('{}','{}').status,'FAIL');
  assert.equal(reviewRoomAtlas(j(atlas()),'{}').contractStatus,'FAIL');
  assert.equal(reviewProviderInventory(j(native()),'{}').contractStatus,'FAIL');
});
