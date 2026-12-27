import test from 'node:test';
import assert from 'node:assert/strict';
import {PROFILE,KINDS,verifyUniversal,reviewCouncil} from '../scripts/phitrust/verify-universal.mjs';
import {projectToolRegistry} from '../scripts/phitrust/project-tool-registry.mjs';
import {createAuralithSiteTools} from '../src/lib/auralithSiteTools.js';
const json=JSON.stringify;
const annotations={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false,untrustedContentHint:true,consequentialHint:false};
const schema={type:'object',properties:{query:{type:'string',description:'Query'}},required:['query'],additionalProperties:false};
const binding={webmcp:{tool:'query'},'native-tool':{tool:'query'},'mcp-server':{server:'demo',tool:'query'},
  'local-provider':{provider:'demo',model:'model',operation:'query'},'room-service':{room:'studio',service:'catalog',operation:'query'},
  'api-contract':{method:'GET',path:'/catalog'}};
const manifest=kind=>({profile:PROFILE,source:{id:'demo',kind,revision:'fixture-v1'},capabilities:[{
  id:'query',description:'Query fixture',inputSchema:structuredClone(schema),outputSchema:null,annotations:{...annotations},binding:{...binding[kind]}}]});
for(const kind of KINDS) test(kind+' normalized metadata profile',()=>{
  const m=manifest(kind), first=verifyUniversal(json(m));
  assert.equal(first.status,'PASS',json(first.findings));
  assert.equal(first.runtimeVerified,false);
  assert.deepEqual(first,verifyUniversal(json(m)));
  m.source.revision='fixture-v2';
  assert.notEqual(verifyUniversal(json(m)).metadataSha256,first.metadataSha256);
});
test('real 17 Auralith descriptors project without runtime access',()=>{
  const inert=new Proxy({schema:'auralith.sdk.v1'},{get(t,k){if(k==='schema')return t.schema;throw Error('Unexpected runtime access');}});
  const report=verifyUniversal(projectToolRegistry({id:'auralith',kind:'webmcp',revision:'e60a2ce10da7ae298447053a2eab7cebc9965316'},createAuralithSiteTools(inert)));
  assert.equal(report.capabilityCount,17);
  assert.equal(report.status,'PASS',json(report.findings));
});
test('MCP and native projections never call tools or invent missing annotations',()=>{
  const descriptor={name:'query',description:'Query',inputSchema:schema,annotations:{...annotations},execute(){throw Error('must not execute');}};
  for(const kind of ['native-tool','mcp-server']){
    const source={id:'demo',kind,revision:'fixture-v1'};
    assert.equal(verifyUniversal(projectToolRegistry(source,[descriptor])).status,'PASS');
    delete descriptor.annotations.consequentialHint;
    assert.equal(verifyUniversal(projectToolRegistry(source,[descriptor])).status,'FAIL');
    descriptor.annotations.consequentialHint=false;
  }
});
test('fails on malformed JSON, empty registry, missing hints, conflicting effects, duplicate and invalid bindings',()=>{
  assert.equal(verifyUniversal('{').status,'FAIL');
  assert.equal(verifyUniversal('null').status,'FAIL');
  assert.equal(verifyUniversal(json({...manifest('webmcp'),capabilities:[]})).status,'FAIL');
  const m=manifest('room-service');
  m.capabilities[0].annotations.destructiveHint=true;
  delete m.capabilities[0].annotations.openWorldHint;
  m.capabilities[0].inputSchema.required=['wrong'];
  m.capabilities.push(structuredClone(m.capabilities[0]));
  const report=verifyUniversal(json(m));
  assert.equal(report.status,'FAIL');
  for(const code of ['CONFLICTING_EFFECTS','EXPLICIT_BOOLEAN_REQUIRED','INVALID_REQUIRED','INVALID_OR_DUPLICATE_ID','DUPLICATE_BINDING'])assert.ok(report.findings.some(f=>f.code===code),code);
  const api=manifest('api-contract');api.capabilities[0].binding.path='https://example.com';
  assert.equal(verifyUniversal(json(api)).status,'FAIL');
});
test('Council offline review defaults to deny, binds exact source and digest, rejects expired and wildcard rules, deny overrides',()=>{
  const m=json(manifest('room-service')), metadataSha256=verifyUniversal(m).metadataSha256;
  const request={agent:'ori',source:'demo',capability:'query',metadataSha256,at:'2026-12-26T00:00:00.000Z'};
  const rule={agent:'ori',source:'demo',capability:'query',metadataSha256,effect:'allow',notBefore:'2026-12-25T00:00:00.000Z',expiresAt:'2026-12-27T00:00:00.000Z'};
  const review=(rules,r=request,contract=m)=>reviewCouncil(contract,json({rules}),json(r));
  assert.equal(review([]).decision,'DENY');
  assert.equal(review([rule]).decision,'DECLARED_MATCH');
  assert.equal(review([rule]).runtimeAuthorized,false);
  assert.equal(review([rule,{...rule,effect:'deny'}]).reason,'EXPLICIT_DENY');
  assert.equal(review([rule],{...request,at:rule.expiresAt}).reason,'NO_CURRENT_EXACT_RULE');
  for(const r of [{...request,agent:'astra'},{...request,source:'other'},{...request,metadataSha256:'sha256:'+'0'.repeat(64)}])assert.equal(review([rule],r).decision,'DENY');
  assert.equal(review([{...rule,agent:'*'}]).reason,'INVALID_RULE');
  assert.equal(review([{...rule,conditions:{approval:true}}]).reason,'INVALID_RULE');
  const changed=manifest('room-service');changed.source.revision='v2';
  assert.equal(review([rule],request,json(changed)).decision,'DENY');
});
