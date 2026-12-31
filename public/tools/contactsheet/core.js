(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.ContactSheet=factory();})(globalThis,function(){
'use strict';
const SCHEMA='contactsheet369.catalog.v1',MAX_ITEMS=12,MAX_FILE=4194304,MAX_PIXELS=8000000,MAX_DIM=4000,MAX_BACKUP=65536,ID=/^[A-Z][A-Z0-9_-]{0,31}$/,SHA=/^[0-9a-f]{64}$/;
const FLAGS=['UNREVIEWED','KEEP_REPORTED','REVISIT_REPORTED','EXCLUDE_REPORTED'];
function fail(s){throw Error(s)}
function exact(o,k){if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).length!==k.length||!k.every(x=>Object.hasOwn(o,x)))fail('Unexpected or missing fields')}
function id(s){if(typeof s!=='string'||!ID.test(s))fail('Use uppercase alias, letter first, max 32')}
function words(s,max,required=false){if(typeof s!=='string'||s.length>max||s!==s.trim()||required&&!s||s&&!/^[A-Za-z0-9][A-Za-z0-9 .,_!?()-]*$/.test(s))fail('Use bounded plain text beginning with a letter/digit')}
function empty(){return {schema:SCHEMA,entries:[]}}
function metadata(x){exact(x,['width','height','bytes','colorType']);if(!Number.isInteger(x.width)||!Number.isInteger(x.height)||x.width<1||x.height<1||x.width>MAX_DIM||x.height>MAX_DIM||x.width*x.height>MAX_PIXELS||!Number.isInteger(x.bytes)||x.bytes<57||x.bytes>MAX_FILE||![2,6].includes(x.colorType))fail('Invalid bounded PNG metadata');return {...x}}
const sig=[137,80,78,71,13,10,26,10];
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function crc32(b,start,end){let v=0xffffffff;for(let i=start;i<end;i++)v=crcTable[(v^b[i])&255]^(v>>>8);return (v^0xffffffff)>>>0}
function parseChunks(b){if(!(b instanceof Uint8Array)||b.length<57||b.length>MAX_FILE||!sig.every((x,i)=>b[i]===x))fail('Expected bounded PNG bytes');const v=new DataView(b.buffer,b.byteOffset,b.byteLength);let i=8,m=null,idat=false,done=false,chunks=0,dataSize=0,parts=[];while(i<b.length){if(++chunks>256||i+12>b.length)fail('Invalid PNG chunk bound');const n=v.getUint32(i),end=i+12+n;if(end>b.length)fail('Truncated PNG chunk');const t=String.fromCharCode(...b.subarray(i+4,i+8));if(crc32(b,i+4,i+8+n)!==v.getUint32(i+8+n))fail('PNG chunk CRC mismatch');
 if(t==='IHDR'){if(m||i!==8||n!==13||b[i+16]!==8||![2,6].includes(b[i+17])||b[i+18]!==0||b[i+19]!==0||b[i+20]!==0)fail('Only 8-bit non-interlaced RGB/RGBA PNG supported');m=metadata({width:v.getUint32(i+8),height:v.getUint32(i+12),bytes:b.length,colorType:b[i+17]})}
 else if(t==='IDAT'){if(!m||done)fail('Unexpected PNG image data');idat=true;dataSize+=n;parts.push(b.subarray(i+8,i+8+n))}
 else if(t==='IEND'){if(!m||!idat||dataSize===0||n!==0||end!==b.length)fail('Invalid PNG end');done=true}
 else fail('Unsupported PNG chunk; only IHDR/IDAT/IEND allowed');i=end;if(done)break}
 if(!done||!m)fail('Missing final PNG chunk');return {metadata:m,parts,dataSize};}
function inspect(b){return parseChunks(b).metadata;}
async function verifyRaster(parsed){
 const {metadata:m,parts,dataSize}=parsed;const stream=new Uint8Array(dataSize);let cursor=0;
 for(const part of parts){stream.set(part,cursor);cursor+=part.length;}
 if(dataSize<8||stream[0]%16!==8||(stream[0]>>>4)>7||((stream[0]<<8)+stream[1])%31!==0||(stream[1]&32)!==0)fail('Invalid or unsupported zlib header');
 if(typeof DecompressionStream!=='function'||typeof Blob!=='function')fail('Strict PNG decompression unavailable');
 const stride=1+m.width*(m.colorType===2?3:4),expected=stride*m.height;
 let count=0,a=1,b=0,reader;
 try{
  reader=new Blob([stream]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  while(true){const {value,done}=await reader.read();if(done)break;if(!(value instanceof Uint8Array)||count+value.length>expected)fail('PNG decompressed raster exceeds exact bound');
   for(const byte of value){if(count%stride===0&&byte>4)fail('Invalid PNG scanline filter');a=(a+byte)%65521;b=(b+a)%65521;count++;}
  }
  if(count!==expected)fail('PNG decompressed raster length mismatch');
  if(new DataView(stream.buffer).getUint32(dataSize-4)!==((b*65536+a)>>>0))fail('PNG zlib Adler-32 mismatch');
 }catch(e){if(reader)try{await reader.cancel()}catch{}fail('Strict PNG raster refused: '+e.message);}
 finally{if(reader)reader.releaseLock();}
}
function normalize(p){exact(p,['schema','entries']);if(p.schema!==SCHEMA||!Array.isArray(p.entries)||p.entries.length>MAX_ITEMS)fail('Invalid catalog or capacity');const ids=new Set(),hashes=new Set();const entries=p.entries.map(x=>{exact(x,['id','label','flag','source','sha256','metadata']);id(x.id);words(x.label,80,true);if(!FLAGS.includes(x.flag)||!['OWNER_REPORTED_OWN_PHOTO','SYNTHETIC_GEOMETRY'].includes(x.source)||typeof x.sha256!=='string'||!SHA.test(x.sha256)||ids.has(x.id)||hashes.has(x.sha256))fail('Invalid flag/source or duplicate alias/hash');ids.add(x.id);hashes.add(x.sha256);return {...x,metadata:metadata(x.metadata)}}).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);return {schema:SCHEMA,entries}}
async function hashBytes(b){if(!(b instanceof Uint8Array)||!globalThis.crypto?.subtle)fail('SHA-256 unavailable');return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')}
async function assess(b,owned){if(owned!==true)fail('Confirm this is your own photo before reading');const parsed=parseChunks(b);await verifyRaster(parsed);const sha256=await hashBytes(b);return {metadata:parsed.metadata,sha256}}
function add(p,e){p=normalize(p);return normalize({...p,entries:[...p.entries,e]})}
function edit(p,id,label,flag){p=normalize(p);if(!p.entries.some(x=>x.id===id))fail('Unknown alias');return normalize({...p,entries:p.entries.map(x=>x.id===id?{...x,label,flag}:x)})}
function remove(p,id){p=normalize(p);if(!p.entries.some(x=>x.id===id))fail('Unknown alias');return normalize({...p,entries:p.entries.filter(x=>x.id!==id)})}
function match(p,id,v){p=normalize(p);const x=p.entries.find(x=>x.id===id);if(!x||x.source!=='OWNER_REPORTED_OWN_PHOTO'||x.sha256!==v.sha256||canonical(x.metadata)!==canonical(v.metadata))fail('Selected bytes do not match recorded owner-photo metadata');return x}
function sample(){return normalize({schema:SCHEMA,entries:[{id:'DEMO-A',label:'Invented wide rectangle',flag:'KEEP_REPORTED',source:'SYNTHETIC_GEOMETRY',sha256:'1'.repeat(64),metadata:{width:600,height:300,bytes:120,colorType:2}},{id:'DEMO-B',label:'Invented tall rectangle',flag:'REVISIT_REPORTED',source:'SYNTHETIC_GEOMETRY',sha256:'2'.repeat(64),metadata:{width:300,height:600,bytes:130,colorType:6}},{id:'DEMO-C',label:'Invented square',flag:'UNREVIEWED',source:'SYNTHETIC_GEOMETRY',sha256:'3'.repeat(64),metadata:{width:400,height:400,bytes:140,colorType:2}}]})}
function csv(p){p=normalize(p);const rows=[['alias','label','manual_flag','source_claim','recorded_sha256','width','height','bytes','png_color_type'],...p.entries.map(x=>[x.id,x.label,x.flag,x.source,x.sha256,x.metadata.width,x.metadata.height,x.metadata.bytes,x.metadata.colorType])];return rows.map(x=>x.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n'}
function canonical(v){if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}'}
async function digest(v){return hashBytes(new TextEncoder().encode(v))}
async function backup(p){const payload={schema:'contactsheet369.backup.v1',authority:'NONE',catalog:normalize(p)};return canonical({payload,sha256:await digest(canonical(payload))})}
async function restore(raw){if(typeof raw!=='string'||new TextEncoder().encode(raw).length>MAX_BACKUP)fail('Backup too large');let e;try{e=JSON.parse(raw)}catch{fail('Invalid JSON')}exact(e,['payload','sha256']);exact(e.payload,['schema','authority','catalog']);if(e.payload.schema!=='contactsheet369.backup.v1'||e.payload.authority!=='NONE'||typeof e.sha256!=='string'||!SHA.test(e.sha256))fail('Invalid envelope');const p=normalize(e.payload.catalog);if(raw!==canonical(e)||canonical(p)!==canonical(e.payload.catalog))fail('Noncanonical backup');if(await digest(canonical(e.payload))!==e.sha256)fail('Hash mismatch');return p}
function decode(bytes){if(!(bytes instanceof Uint8Array)||bytes.byteLength>MAX_BACKUP)fail('Invalid or oversized file');return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}
return {MAX_ITEMS,MAX_FILE,MAX_PIXELS,MAX_DIM,MAX_BACKUP,FLAGS,empty,inspect,assess,hashBytes,normalize,add,edit,remove,match,sample,csv,canonical,digest,backup,restore,decode};
});
