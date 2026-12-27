import {readFileSync} from 'node:fs';
import {reviewProviderInventory,reviewRoomAtlas} from './review-provider-room.mjs';
try{
  const [mode,source,contract,...rest]=process.argv.slice(2);
  if(!source||rest.length||!['provider','room'].includes(mode)||(mode==='provider'&&!contract))
    throw Error('Usage: node scripts/phitrust/check-provider-room.mjs provider|room <local-inventory-or-atlas.json> [contract.json]');
  const read=p=>readFileSync(p,'utf8');
  const r=mode==='provider'?reviewProviderInventory(read(source),read(contract)):
    reviewRoomAtlas(read(source),contract?read(contract):undefined);
  console.log(JSON.stringify(r,null,2));
  // Provider success means inventory membership and metadata only. A room candidate
  // remains unqualified until the existing binding format is independently reviewed.
  if(r.status!=='PASS'||(contract&&(r.contractStatus!=='PASS'||r.membershipStatus!=='DECLARED_MATCH'||mode==='room')))process.exitCode=1;
}catch(e){console.error(e.message);process.exitCode=1;}
