import test from 'node:test';
import assert from 'node:assert/strict';
import {validateWebMcpContracts} from '../scripts/phitrust/validate-webmcp.mjs';
import {createAuralithSiteTools} from '../src/lib/auralithSiteTools.js';

const descriptor=()=>({
  name:'demo.query',description:'Local query.',
  inputSchema:{type:'object',properties:{query:{type:'string',description:'Query text.'}},required:['query'],additionalProperties:false},
  annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false,untrustedContentHint:true,consequentialHint:false},
  execute(){throw Error('Validator must not execute tools');}
});
test('portable PhiTrust validator does not execute tools and produces stable evidence',()=>{
  const first=validateWebMcpContracts([descriptor()]);
  const second=validateWebMcpContracts([descriptor()]);
  assert.equal(first.status,'PASS');
  assert.equal(first.toolCount,1);
  assert.deepEqual(first,second);
  assert.match(first.metadataSha256,/^sha256:[a-f0-9]{64}$/);
  const changed=descriptor();changed.description='Revised description.';
  assert.notEqual(validateWebMcpContracts([changed]).metadataSha256,first.metadataSha256);
});
test('portable PhiTrust validator rejects empty registry, duplicate names and deficient metadata',()=>{
  assert.equal(validateWebMcpContracts([]).status,'FAIL');
  const bad=descriptor();
  bad.inputSchema.additionalProperties=true;
  delete bad.inputSchema.properties.query.description;
  delete bad.inputSchema.properties.query.type;
  bad.inputSchema.required=['query','absent','query'];
  delete bad.annotations.openWorldHint;
  bad.annotations.destructiveHint=true;
  const result=validateWebMcpContracts([bad,descriptor()]);
  assert.equal(result.status,'FAIL');
  const codes=result.findings.map(x=>x.code);
  for(const c of ['ROOT_NOT_CLOSED','DESCRIPTION_MISSING','TYPE_MISSING_OR_INVALID','REQUIRED_PROPERTY_UNKNOWN','REQUIRED_PROPERTY_DUPLICATE','BOOLEAN_HINT_MISSING','READ_ONLY_DESTRUCTIVE_CONFLICT','DUPLICATE_NAME'])assert.ok(codes.includes(c),c);
});
test('portable PhiTrust accepts explicit string/number types, optional properties and local or open-world tools',()=>{
  const tool=descriptor();
  tool.inputSchema.properties.query.type=['string','number'];
  tool.inputSchema.required=[];
  tool.annotations.openWorldHint=true;
  assert.equal(validateWebMcpContracts([tool]).status,'PASS');
  tool.inputSchema.properties.query.type=['string','string'];
  assert.equal(validateWebMcpContracts([tool]).status,'FAIL');
});
test('all 17 Auralith descriptors pass the shared profile without a runtime',()=>{
  const inert=new Proxy({schema:'auralith.sdk.v1'},{get(target,key){
    if(key==='schema')return target.schema;
    throw new Error('Unexpected runtime read: '+String(key));
  }});
  const actual=createAuralithSiteTools(inert);
  assert.equal(actual.length,17);
  const receipt=validateWebMcpContracts(actual);
  assert.equal(receipt.status,'PASS',JSON.stringify(receipt.findings));
  assert.equal(receipt.toolCount,17);
});
