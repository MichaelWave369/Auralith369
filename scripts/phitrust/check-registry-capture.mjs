import {readFileSync} from 'node:fs';
import {reviewRegistryCapture} from './review-registry-capture.mjs';
try{
  if(process.argv.length!==4)throw Error('Usage: node scripts/phitrust/check-registry-capture.mjs <source-baseline.json> <local-capture.json>');
  const r=reviewRegistryCapture(readFileSync(process.argv[2],'utf8'),readFileSync(process.argv[3],'utf8'));
  console.log(JSON.stringify(r,null,2));
  // A matching inventory alone is not a qualifying contract.
  if(r.status!=='PASS'||r.contractStatus!=='PASS')process.exitCode=1;
}catch(e){console.error(e.message);process.exitCode=1;}
