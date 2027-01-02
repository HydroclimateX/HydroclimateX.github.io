import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker, {refresh} from './worker.mjs';

const base = JSON.parse(fs.readFileSync(new URL('../data/scholar-publications.json', import.meta.url)));
const scholar = JSON.parse(fs.readFileSync(new URL('../data/scholar-stats.json', import.meta.url)));
const author = [{given:'Ze',family:'Jiang',ORCID:'https://orcid.org/0000-0002-3472-0829'}];
const known = base.find(p=>!p.doi && p.type==='article');
const work = (title, DOI, overrides={}) => ({title:[title], DOI, author, type:'journal-article', 'container-title':['Mock Journal'], published:{'date-parts':[[2026]]}, ...overrides});
const items = [work(known.title,'10.1234/mock-match'), work('Mock new article','10.1234/mock-new'), work('Mock foreign researcher','10.1234/mock-foreign',{author:[{family:'Jiang',ORCID:'https://orcid.org/0000-0000-0000-0000'}]}), work('Mock software','10.1234/mock-software',{type:'dataset'})];
let value;
const env={PUBLICATIONS_CACHE:{get:async()=>value,put:async(_k,v)=>{value=JSON.parse(v)}}};
const fetcher=async url=>Response.json(url.endsWith('scholar-publications.json')?base:url.endsWith('scholar-stats.json')?scholar:{status:'ok',message:{items,'total-results':items.length}});
const s=await refresh(env,fetcher,'2027-01-02T00:00:00Z');
assert.equal(s.publications.length,base.length+1);
assert.equal(s.enriched,1); assert.equal(s.added,1); assert.deepEqual(s.scholar,scholar);
for(const p of base){const q=s.publications.find(x=>x.title===p.title);assert.ok(q);for(const key of Object.keys(p))assert.deepEqual(q[key],p[key]);}
for(const d of ['10.1234/mock-foreign','10.1234/mock-software'])assert.ok(!s.publications.some(p=>p.doi===d));
const failure=await refresh(env,async()=>new Response('',{status:403}),'2027-02-01T01:00:00Z');
assert.equal(failure.result,'failure'); assert.equal(failure.lastSuccessfulRefresh,s.lastSuccessfulRefresh); assert.deepEqual(failure.publications,s.publications);
const truncated=await refresh(env,async url=>url.includes('/main/data/')?fetcher(url):Response.json({status:'ok',message:{items:items.slice(0,1),'total-results':items.length}}),'2027-02-02T01:00:00Z');
assert.equal(truncated.result,'failure'); assert.deepEqual(truncated.publications,s.publications);
const health = await worker.fetch(new Request('https://example.workers.dev/health'),env);
assert.equal(health.status,200); assert.equal((await health.json()).count,base.length+1);
assert.equal((await worker.fetch(new Request('https://example.workers.dev/api/v1/publications',{method:'POST'}),env)).status,405);
assert.equal((await worker.fetch(new Request('https://example.workers.dev/health'),{PUBLICATIONS_CACHE:{get:async()=>null}})).status,503);
console.log('PASS: precise ORCID match; preserve all existing records; separate Scholar metadata; failure and truncation retain verified cache; read-only API.');
