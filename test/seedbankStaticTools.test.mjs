import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,copyFileSync,mkdtempSync,rmSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
const pins=[
  {
    "path": "public/tools/contrastforge/app.js",
    "seedPath": "app.js",
    "seedManifest": "77d2c881e5c1b5e308b724af36e2a53f6cbd22f29fc0f6715e2b9e8e16572aed",
    "bytes": 7367,
    "sha256": "3a1d2ee091395f2002f3e13d8e9e847831ba5ab4d9c38c478da9ddeea6102f24"
  },
  {
    "path": "public/tools/contrastforge/core.js",
    "seedPath": "core.js",
    "seedManifest": "77d2c881e5c1b5e308b724af36e2a53f6cbd22f29fc0f6715e2b9e8e16572aed",
    "bytes": 6973,
    "sha256": "9c21e791742e44918e91602e78e87974895a304e505c472ccac5bbc65a861677"
  },
  {
    "path": "public/tools/contrastforge/index.html",
    "seedPath": "index.html",
    "seedManifest": "77d2c881e5c1b5e308b724af36e2a53f6cbd22f29fc0f6715e2b9e8e16572aed",
    "bytes": 3946,
    "sha256": "4902ddf8b0398338a813ed766cb17b71973fa94e81bd806f9690bfaa60f4e58a"
  },
  {
    "path": "public/tools/contrastforge/LICENSE",
    "seedPath": "LICENSE",
    "seedManifest": "77d2c881e5c1b5e308b724af36e2a53f6cbd22f29fc0f6715e2b9e8e16572aed",
    "bytes": 1072,
    "sha256": "80e84604ad37169eadbb79913e94ec200267f8c8b505fbe9c50a8ca00ef195b5"
  },
  {
    "path": "public/tools/contrastforge/README.md",
    "seedPath": "README.md",
    "seedManifest": "77d2c881e5c1b5e308b724af36e2a53f6cbd22f29fc0f6715e2b9e8e16572aed",
    "bytes": 3615,
    "sha256": "04a500a71514d05ffb92fccfd5311cca870c9662520730119d9c44ab6d7b9818"
  },
  {
    "path": "public/tools/contrastforge/style.css",
    "seedPath": "style.css",
    "seedManifest": "77d2c881e5c1b5e308b724af36e2a53f6cbd22f29fc0f6715e2b9e8e16572aed",
    "bytes": 2197,
    "sha256": "867844c9348ba167f22d5b59ffa21e730e31364a5d049abda045f1dd780440d5"
  },
  {
    "path": "test/fixtures/seedbank/contrastforge/test-cjs.fixture",
    "seedPath": "test.cjs",
    "seedManifest": "77d2c881e5c1b5e308b724af36e2a53f6cbd22f29fc0f6715e2b9e8e16572aed",
    "bytes": 6463,
    "sha256": "6846e973c51d71a0ed0ff04231f98ade695ebe7ac860fdedecb6cb65d047b464"
  },
  {
    "path": "public/tools/contactsheet/app.js",
    "seedPath": "app.js",
    "seedManifest": "19741fdb59f1d3ee74ad70b80701d4495709d457af08edfcc8ffe70ad3dba36c",
    "bytes": 7000,
    "sha256": "2a24e480f2e2873298c777fa80ead876815219e43f6f0e76a907e4a5db198cf9"
  },
  {
    "path": "public/tools/contactsheet/core.js",
    "seedPath": "core.js",
    "seedManifest": "19741fdb59f1d3ee74ad70b80701d4495709d457af08edfcc8ffe70ad3dba36c",
    "bytes": 8570,
    "sha256": "8b6945617137ba4682c9244ded0c053b39165c57f4cd2ac3ea0fa6f4f7d8bba8"
  },
  {
    "path": "public/tools/contactsheet/index.html",
    "seedPath": "index.html",
    "seedManifest": "19741fdb59f1d3ee74ad70b80701d4495709d457af08edfcc8ffe70ad3dba36c",
    "bytes": 3429,
    "sha256": "40df2dcb32955c034f0317eab9b1561984e917f731a9c7ab3ba9f4644740d0b7"
  },
  {
    "path": "public/tools/contactsheet/LICENSE",
    "seedPath": "LICENSE",
    "seedManifest": "19741fdb59f1d3ee74ad70b80701d4495709d457af08edfcc8ffe70ad3dba36c",
    "bytes": 1072,
    "sha256": "80e84604ad37169eadbb79913e94ec200267f8c8b505fbe9c50a8ca00ef195b5"
  },
  {
    "path": "public/tools/contactsheet/README.md",
    "seedPath": "README.md",
    "seedManifest": "19741fdb59f1d3ee74ad70b80701d4495709d457af08edfcc8ffe70ad3dba36c",
    "bytes": 3383,
    "sha256": "2b0d706b393784b95d88efafa746827988d9addf3ae40b4e8ced1c6c86f15a95"
  },
  {
    "path": "public/tools/contactsheet/style.css",
    "seedPath": "style.css",
    "seedManifest": "19741fdb59f1d3ee74ad70b80701d4495709d457af08edfcc8ffe70ad3dba36c",
    "bytes": 2657,
    "sha256": "dd3afaa6c6a7652722fda6c0540888612a2d63c9ceb7f0a7454ab635dd50993a"
  },
  {
    "path": "test/fixtures/seedbank/contactsheet/test-cjs.fixture",
    "seedPath": "test.cjs",
    "seedManifest": "19741fdb59f1d3ee74ad70b80701d4495709d457af08edfcc8ffe70ad3dba36c",
    "bytes": 8066,
    "sha256": "82e4148d8d4161640af299a8848b7c1a36194ff83f423da9ef023683ee0e413e"
  }
];
const digest=b=>createHash('sha256').update(b).digest('hex');
test('standalone visual workbench byte pins, CSP, link and no editor coupling',()=>{
 for(const f of pins){const b=readFileSync(join(root,f.path));assert.equal(b.length,f.bytes);assert.equal(digest(b),f.sha256);}
 const page=readFileSync(join(root,'public/tools/index.html'),'utf8');
 assert.match(page,/href="\.\.\/index\.html"/);
 for(const slug of ['contrastforge','contactsheet']){
  assert.ok(page.includes('href="'+slug+'/index.html"'));
  const h=readFileSync(join(root,'public/tools',slug,'index.html'),'utf8');
  const s=readFileSync(join(root,'public/tools',slug,'app.js'),'utf8');
  assert.match(h,/connect-src 'none'/);
  assert.doesNotMatch(s,/\blocalStorage\b|\bsessionStorage\b|\bfetch\s*\(|\bpostMessage\s*\(|\bAuralith\./);
 }
});
for(const slug of ['contrastforge','contactsheet'])test('exact original '+slug+' pure and fixture DOM tests',()=>{
 const dir=mkdtempSync(join(tmpdir(),'auralith-static-seed-'+slug+'-'));
 try{
  for(const f of pins.filter(f=>f.path.includes('/'+slug+'/')))copyFileSync(join(root,f.path),join(dir,f.seedPath));
  const env={...process.env};delete env.NODE_TEST_CONTEXT;const r=spawnSync(process.execPath,['--test','--test-reporter=spec','test.cjs'],{cwd:dir,env,encoding:'utf8',timeout:30000});
  assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/tests 6(?:\r?\n|$)/);assert.match(r.stdout,/pass 6(?:\r?\n|$)/);assert.match(r.stdout,/fail 0(?:\r?\n|$)/);console.log(r.stdout);
 }finally{const actual=realpathSync(dir),boundary=realpathSync(tmpdir()),rel=relative(boundary,actual);assert.ok(rel&&!rel.startsWith('..')&&!isAbsolute(rel)&&rel.startsWith('auralith-static-seed-'+slug+'-'));rmSync(actual,{recursive:true,force:true});}
});