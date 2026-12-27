import { createAuralithSiteTools } from '../../src/lib/auralithSiteTools.js';
import { validateWebMcpContracts } from './validate-webmcp.mjs';

// The factory may read the SDK schema but must not call runtime methods.
const inert = new Proxy({schema:'auralith.sdk.v1'}, {
  get(target,key) {
    if (key==='schema') return target.schema;
    throw new Error('Unexpected runtime access during contract audit: '+String(key));
  },
});
const report=validateWebMcpContracts(createAuralithSiteTools(inert));
console.log(JSON.stringify(report,null,2));
if(report.status!=='PASS') process.exitCode=1;
