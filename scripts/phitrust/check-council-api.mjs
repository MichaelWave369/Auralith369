import {readFileSync} from 'node:fs';
import {reviewCouncilPlan,reviewCouncilRole,reviewApiRouteCoverage,compareApiContracts,reviewOpenApiPaths} from './review-council-api.mjs';
try{
  const [mode,a,b,...rest]=process.argv.slice(2);
  if(!a||!b||rest.length||!['plan','role','routes','drift','openapi'].includes(mode))
    throw Error('Usage: node scripts/phitrust/check-council-api.mjs plan|role|routes|drift|openapi <local-json-file> <sha256:hash-or-local-json-file>');
  const read=p=>new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(readFileSync(p));
  const funcs={role:reviewCouncilRole,routes:reviewApiRouteCoverage,drift:compareApiContracts,openapi:reviewOpenApiPaths};
  const report=mode==='plan'?reviewCouncilPlan(read(a),b):funcs[mode](read(a),read(b));
  console.log(JSON.stringify(report,null,2));
  if(!['PASS','UNCHANGED','DECLARED_MATCH'].includes(report.status))process.exitCode=1;
}catch(e){console.error(e.message);process.exitCode=1;}
