import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CAPTURE_PROFILE,reviewRegistryCapture} from '../scripts/phitrust/review-registry-capture.mjs';
const load=id=>readFileSync(new URL('../docs/evidence/phitrust-r6/'+id+'-source.json',import.meta.url),'utf8');
const agentora=load('agentora'),phios=load('phios');
const source=b=>{const {id,kind,revision}=JSON.parse(b).source;return {id,kind,revision};};
const review=(b,c)=>reviewRegistryCapture(b,JSON.stringify(c));
const native=()=>({profile:CAPTURE_PROFILE,source:source(agentora),tools:JSON.parse(agentora).declarations.map(({name,schema,permission})=>({name,schema,permission}))});
const mcp=()=>{const tools=JSON.parse(phios).declarations.map(({name})=>({name}));
  return {profile:CAPTURE_PROFILE,source:source(phios),serverInfo:{name:'PhiOS',version:'synthetic'},protocolVersion:'synthetic',
    pages:[{cursor:null,tools:tools.slice(0,10),nextCursor:'page2'},{cursor:'page2',tools:tools.slice(10),nextCursor:null}]};};
test('actual pinned source manifests have six native and 33 MCP tools, no runtime authority',()=>{
  assert.equal(JSON.parse(agentora).declarations.length,6);
  assert.equal(JSON.parse(phios).declarations.length,33);
  for(const b of [agentora,phios]){const x=JSON.parse(b);assert.equal(x.runtimeVerified,false);assert.equal(x.authorization,'NONE');}
});
test('synthetic native export matches real declaration names/schema/permissions but is not normalized',()=>{
  const r=review(agentora,native());assert.equal(r.status,'PASS');assert.equal(r.contractStatus,'NOT_NORMALIZED');assert.equal(r.runtimeVerified,false);
  const c=native();c.tools[0].permission='different';assert.ok(review(agentora,c).findings.includes('NATIVE_DECLARATION_DRIFT'));
});
test('synthetic paginated MCP capture matches source names, absent metadata fails R5',()=>{
  const c=mcp(),r=review(phios,c);assert.equal(r.status,'PASS');assert.equal(r.toolCount,33);assert.equal(r.contractStatus,'FAIL');
  assert.equal(r.authorization,'NONE');assert.deepEqual(r,review(phios,c));
});
test('rejects missing, added, duplicate, wrong server or revision',()=>{
  for(const mutate of [c=>c.pages[0].tools.pop(),c=>c.pages[0].tools.push({name:'extra'}),
    c=>c.pages[1].tools.push(c.pages[0].tools[0]),c=>c.serverInfo.name='other',c=>c.source.revision='other']){
    const c=mcp();mutate(c);assert.equal(review(phios,c).status,'FAIL');
  }
});
test('rejects incomplete, broken, cyclic or trailing page chains',()=>{
  for(const mutate of [c=>c.pages.pop(),c=>c.pages[1].cursor='wrong',c=>c.pages[1].nextCursor='page2',
    c=>c.pages.push({cursor:null,tools:[],nextCursor:null})]){
    const c=mcp();mutate(c);assert.equal(review(phios,c).status,'FAIL');
  }
});
test('malformed evidence fails closed',()=>{
  assert.equal(reviewRegistryCapture('{}','{}').status,'FAIL');
  assert.equal(reviewRegistryCapture(phios,'{').status,'FAIL');
  const c=native();delete c.tools[0].schema;assert.equal(review(agentora,c).status,'FAIL');
});
