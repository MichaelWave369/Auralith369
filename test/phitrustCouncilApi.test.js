import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {PROFILE,reviewCouncilPlan,reviewCouncilRole,reviewApiRouteCoverage,compareApiContracts,reviewOpenApiPaths} from '../scripts/phitrust/review-council-api.mjs';
import {PROFILE as UNIVERSAL} from '../scripts/phitrust/verify-universal.mjs';
const j=JSON.stringify;
const sha=s=>'sha256:'+createHash('sha256').update(s).digest('hex');
const sample=readFileSync(new URL('./fixtures/phitrust-thinktank-public-sample.json',import.meta.url),'utf8');
const baseline=readFileSync(new URL('../docs/evidence/phitrust-r8/thinktank-api-routes.json',import.meta.url),'utf8');
const plan=(mode='council')=>({...JSON.parse(sample),mode,maxRoleTurns:{council:5,trio:3,audit:2}[mode]});
const check=p=>reviewCouncilPlan(j(p),sha(j(p)));
const context=(p)=>({profile:PROFILE,contractSha256:sha(j(p)),role:'challenger',seatId:'local',model:p.model,action:'deliberate',
  notBefore:'2026-12-26T00:00:00.000Z',expiresAt:'2026-12-27T00:00:00.000Z',at:'2026-12-26T01:00:00.000Z',revoked:false,delegated:false});
const cap=(method,path,id='op')=>({id,description:'Synthetic operation.',inputSchema:{type:'object',properties:{},required:[],additionalProperties:false},outputSchema:null,
  annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false,openWorldHint:false,untrustedContentHint:true,consequentialHint:true},binding:{method,path}});
const api=()=>({profile:UNIVERSAL,source:{id:'think-tank-bridge',kind:'api-contract',revision:JSON.parse(baseline).source.revision},capabilities:[cap('GET','/health')]});
test('real pinned public ThinkTank sample matches exact bytes and no authority',()=>{
  assert.equal(sha(sample),'sha256:3664caa06fdf3f0c588f90823f0abbd0a5c6e12be2aea09ca96d8c699e748893');
  const r=reviewCouncilPlan(sample,sha(sample));assert.equal(r.status,'PASS');
  assert.deepEqual(r.scheduledRoles,['dreamer','builder','challenger','archivist','vessie']);
  assert.equal(r.operatorApproved,false);assert.equal(r.authorization,'NONE');assert.ok(!j(r).includes('gemma3'));
});
test('all three local Council mode budgets are exact and other modes refuse',()=>{
  for(const mode of ['council','trio','audit'])assert.equal(check(plan(mode)).status,'PASS');
  assert.equal(check({...plan(),mode:'solo'}).status,'FAIL');
  assert.equal(check({...plan('trio'),maxRoleTurns:5}).status,'FAIL');
});
test('plan rejects altered exact bytes, authority flags, unknown fields and bad budgets',()=>{
  assert.equal(reviewCouncilPlan(sample+' ',sha(sample)).status,'FAIL');
  for(const field of ['allowRemoteProviders','browserAutoRun','executionAuthorityGranted','externalDoneAttested'])
    assert.equal(check({...plan(),[field]:true}).status,'FAIL');
  assert.equal(check({...plan(),approval:true}).status,'FAIL');
  assert.equal(check({...plan(),maxSessionSeconds:601}).status,'FAIL');
});
test('Council role scope is hypothetical, rejects revoked, delegated and expired context',()=>{
  const p=plan('audit'),c=context(p),r=reviewCouncilRole(j(p),j(c));
  assert.equal(r.status,'DECLARED_MATCH');assert.equal(r.identityAuthenticated,false);assert.equal(r.authorization,'NONE');
  for(const change of [{revoked:true},{delegated:true},{at:c.expiresAt},{at:'2026-12-25T23:59:59.000Z'}]){
    assert.equal(reviewCouncilRole(j(p),j({...c,...change})).status,'FAIL');
  }
});
test('role review denies unscheduled roles, remote seat, other model, external action, stale digest',()=>{
  const p=plan('audit'),c=context(p);
  for(const change of [{role:'builder'},{seatId:'openai'},{model:'other'},{action:'execute'},{contractSha256:'sha256:'+'0'.repeat(64)}])
    assert.equal(reviewCouncilRole(j(p),j({...c,...change})).status,'FAIL');
});
test('actual pinned bridge inventory has 26 unique literal routes and no runtime claim',()=>{
  const b=JSON.parse(baseline);assert.equal(b.routes.length,26);
  assert.equal(new Set(b.routes.map(r=>r.method+r.path)).size,26);assert.equal(b.runtimeVerified,false);
  const a=api();a.capabilities.push(cap('GET','/providers/status','status'),cap('POST','/providers/invoke','invoke'));
  const report=reviewApiRouteCoverage(baseline,j(a));
  assert.equal(report.status,'PASS');assert.equal(report.unclaimedSourceRoutes,23);assert.equal(report.responseCompatibilityVerified,false);
});
test('API route coverage denies wrong verb, path, or revision',()=>{
  for(const c of [cap('POST','/health'),cap('GET','/not-declared')]){
    const a=api();a.capabilities=[c];assert.equal(reviewApiRouteCoverage(baseline,j(a)).status,'FAIL');
  }
  const a=api();a.source.revision='other';assert.equal(reviewApiRouteCoverage(baseline,j(a)).status,'FAIL');
});
test('API drift compares exact capability metadata even when route names stay the same',()=>{
  const a=api(),b=structuredClone(a);b.source.revision='new';
  assert.equal(compareApiContracts(j(a),j(b)).status,'UNCHANGED');
  b.capabilities[0].inputSchema.properties.q={type:'string',description:'Query'};
  assert.deepEqual(compareApiContracts(j(a),j(b)).changed,['GET /health']);
  b.capabilities[0]=cap('POST','/providers/invoke');
  const r=compareApiContracts(j(a),j(b));assert.deepEqual(r.removed,['GET /health']);assert.deepEqual(r.added,['POST /providers/invoke']);
  assert.equal(r.semanticCompatibilityVerified,false);
});
test('API drift reports annotation/output changes and refuses unrelated source IDs',()=>{
  const a=api(),b=structuredClone(a);b.capabilities[0].annotations.openWorldHint=true;
  assert.equal(compareApiContracts(j(a),j(b)).status,'DRIFT');
  b.source.id='unrelated';assert.equal(compareApiContracts(j(a),j(b)).status,'FAIL');
});
test('OpenAPI path review is local membership only, refuses unresolved path reference',()=>{
  const spec={openapi:'3.1.0',paths:{'/health':{get:{responses:{'200':{description:'ok'}}}}}};
  const r=reviewOpenApiPaths(j(spec),j(api()));assert.equal(r.status,'PASS');assert.equal(r.semanticCompatibilityVerified,false);
  spec.paths['/health']={$ref:'https://invalid.example/path.json'};
  assert.equal(reviewOpenApiPaths(j(spec),j(api())).status,'FAIL');
  delete spec.paths['/health'];assert.equal(reviewOpenApiPaths(j(spec),j(api())).status,'FAIL');
});
test('malformed inputs fail closed',()=>{
  assert.equal(reviewCouncilPlan('{}',sha('{}')).status,'FAIL');
  assert.equal(reviewCouncilRole('{}','{}').status,'FAIL');
  assert.equal(reviewApiRouteCoverage('{}','{}').status,'FAIL');
  assert.equal(compareApiContracts('{}','{}').status,'FAIL');
  assert.equal(reviewOpenApiPaths('{}','{}').status,'FAIL');
});
