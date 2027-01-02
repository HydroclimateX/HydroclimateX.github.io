const ORCID = '0000-0002-3472-0829';
const ROOT = 'https://raw.githubusercontent.com/HydroclimateX/HydroclimateX.github.io/main/data/';
const KEY = 'publications-v1';
const API = 'https://api.crossref.org/works?filter=orcid:' + ORCID + '&rows=1000&select=DOI,title,author,container-title,published,type';
const normalize = s => String(s ?? '').replace(/&amp;/gi, '&').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const doi = s => String(s ?? '').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').toLowerCase();
const allowed = new Map([['journal-article', 'article'], ['proceedings-article','conference'], ['book-chapter','chapter']]);
const authorMatches = work => Array.isArray(work.author) && work.author.some(a => String(a.ORCID ?? '').replace(/^https?:\/\/orcid.org\//i,'') === ORCID && String(a.family ?? '').toLowerCase() === 'jiang');
const titleOf = work => work.title?.[0];
function assertRecords(records) {
  if (!Array.isArray(records) || !records.length || records.some(p => !p || typeof p.title !== 'string' || !p.title.trim() || !Number.isInteger(p.year))) throw Error('Invalid publication list');
  return records;
}
export function merge(base, prior, works) {
  const list = assertRecords(base).map(p => ({...p}));
  // GitHub curated records are authoritative. Preserve previously verified API additions.
  for (const p of prior || []) {
    const d = doi(p.doi), t = normalize(p.title);
    if (!list.some(x => (d && doi(x.doi) === d) || normalize(x.title) === t)) list.push({...p});
    else if (d) {
      const matches = list.filter(x => normalize(x.title) === t);
      if (matches.length === 1 && !matches[0].doi && !list.some(x => doi(x.doi) === d)) matches[0].doi = p.doi;
    }
  }
  let added = 0, enriched = 0;
  for (const w of works) {
    if (!authorMatches(w) || !/^10\.\d{4,9}\/.+/i.test(w.DOI || '') || typeof titleOf(w) !== 'string') continue;
    if (list.some(p => doi(p.doi) === doi(w.DOI))) continue;
    const titles = list.filter(p => normalize(p.title) === normalize(titleOf(w)));
    if (titles.length) {
      if (titles.length === 1 && !titles[0].doi) { titles[0].doi = w.DOI; enriched++; }
      continue;
    }
    if (!allowed.has(w.type)) continue;
    const year = w.published?.['date-parts']?.[0]?.[0];
    if (!Number.isInteger(year) || year < 1900 || year > new Date().getUTCFullYear() + 1) continue;
    const authors = w.author.map(a => [a.given, a.family].filter(Boolean).join(' ')).filter(Boolean).join(', ');
    if (!authors) continue;
    list.push({title:titleOf(w), authors, venue:w['container-title']?.[0] || '', year, type:allowed.get(w.type), doi:w.DOI, source:'Crossref / ORCID'});
    added++;
  }
  return {publications:list.sort((a,b)=>b.year-a.year), added, enriched};
}
async function getJSON(url, fetcher) {
  const r = await fetcher(url, {headers:{Accept:'application/json'}, signal:AbortSignal.timeout(20000)});
  if (!r.ok) throw Error('Upstream HTTP '+r.status);
  return r.json();
}
export async function refresh(env, fetcher = fetch, stamp = new Date().toISOString()) {
  const old = await env.PUBLICATIONS_CACHE.get(KEY, 'json');
  try {
    const [base, scholar, crossref] = await Promise.all([
      getJSON(ROOT+'scholar-publications.json',fetcher),
      getJSON(ROOT+'scholar-stats.json',fetcher),
      getJSON(API,fetcher)]);
    assertRecords(base);
    if (!scholar || scholar.user !== '4iVouPYAAAAJ' || !Number.isFinite(scholar.citations) || !Number.isFinite(scholar.hIndex) || !Number.isFinite(Date.parse(scholar.syncedAt || scholar.updatedAt))) throw Error('Invalid Scholar snapshot');
    const items = crossref.message?.items, total = crossref.message?.['total-results'];
    if (crossref.status !== 'ok' || !Array.isArray(items) || !items.length || total !== items.length || !items.some(authorMatches)) throw Error('Incomplete Crossref results');
    const merged = merge(base, old?.publications, items);
    const out = {schema:1, source:'Crossref / ORCID + curated GitHub snapshot', checkedAt:stamp, lastSuccessfulRefresh:stamp, scholarSyncedAt:scholar.syncedAt || scholar.updatedAt, scholar, result:'success', crossrefRecords:items.length, added:merged.added, enriched:merged.enriched, publications:merged.publications};
    await env.PUBLICATIONS_CACHE.put(KEY, JSON.stringify(out));
    return out;
  } catch (error) {
    if (old?.lastSuccessfulRefresh && old.publications?.length) {
      const safe = {...old, checkedAt:stamp, result:'failure', error:String(error.message).slice(0,200)};
      await env.PUBLICATIONS_CACHE.put(KEY, JSON.stringify(safe));
      return safe;
    }
    console.warn('Publications refresh failed:', error.message);
    throw error;
  }
}
const response = (body,status=200) => Response.json(body,{status,headers:{'Access-Control-Allow-Origin':'*','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}});
export default {
  async scheduled(_event,env,ctx) {ctx.waitUntil(refresh(env));},
  async fetch(request,env) {
    if (request.method !== 'GET') return response({error:'Read-only API'},405);
    const path = new URL(request.url).pathname;
    if (!['/api/v1/publications','/api/v1/stats','/health'].includes(path)) return response({error:'Not found'},404);
    const cache = await env.PUBLICATIONS_CACHE.get(KEY,'json');
    if (!cache?.lastSuccessfulRefresh || !cache.publications?.length) return response({result:'uninitialized'},503);
    const {publications, scholar, ...status}=cache;
    if (path === '/health') return response({...status, count:publications.length});
    if (path === '/api/v1/stats') return response({scholar, ...status, citationSource:'Google Scholar snapshot'});
    return response({...status, publications});
  }
};
