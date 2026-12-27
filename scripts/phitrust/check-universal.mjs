import {readFileSync} from 'node:fs';
import {verifyUniversal} from './verify-universal.mjs';
try {
  if(process.argv.length!==3) throw Error('Usage: node scripts/phitrust/check-universal.mjs <manifest.json>');
  const report=verifyUniversal(readFileSync(process.argv[2],'utf8'));
  console.log(JSON.stringify(report,null,2));
  if(report.status!=='PASS') process.exitCode=1;
} catch(error){console.error(error.message);process.exitCode=1;}
