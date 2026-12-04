// Loads data/village-sample into a running Qaryati API through its public endpoints (validation, audit log and RBAC apply).
// Usage: QARYATI_ADMIN_EMAIL=... QARYATI_ADMIN_PASSWORD=... node scripts/load-village-data.js [--force]
const fs = require('fs');
const BASE = process.env.QARYATI_API_URL || 'http://localhost:8090/api/v1';
const email = process.env.QARYATI_ADMIN_EMAIL;
const password = process.env.QARYATI_ADMIN_PASSWORD;
if (!email || !password) { console.error('Set QARYATI_ADMIN_EMAIL and QARYATI_ADMIN_PASSWORD (an ADMIN or EDITOR account).'); process.exit(1); }
const data = require('../data/village-sample');
const force = process.argv.includes('--force');
let token;
const call = async (method, path, body) => {
  const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  return { status: r.status, body: t ? JSON.parse(t) : null };
};
const fails = [];
const ok = async (label, p) => { const r = await p; if (r.status >= 300 && r.status !== 409) fails.push(`${label}: ${r.status} ${JSON.stringify(r.body?.error || r.body).slice(0, 300)}`); return r; };
const slug = (s) => s.toLowerCase();
(async () => {
  token = (await call('POST', '/auth/login', { email, password })).body.data.accessToken;
  const govs = (await call('GET', '/governorates?limit=100')).body.data;
  const gov = (n) => govs.find((g) => slug(g.nameEn).includes(slug(n)));
  let villages = (await call('GET', '/villages?limit=100')).body.data;
  const srcCache = {};
  const getSource = async (title, url) => {
    if (srcCache[url]) return srcCache[url];
    const r = await call('POST', '/sources', { title: title.slice(0, 255), url });
    if (r.status < 300) return (srcCache[url] = r.body.data.id);
    const all = (await call('GET', '/sources?limit=100')).body.data;
    const f = all.find((s) => s.url === url); if (f) return (srcCache[url] = f.id);
    throw new Error('source ' + url + ' ' + r.status);
  };
  for (const d of data) {
    const g = gov(d.gov); if (!g) { fails.push('no governorate ' + d.gov); continue; }
    let vil = villages.find((x) => slug(x.currentNameEn || '') === slug(d.en) || x.currentNameAr === d.ar);
    if (!vil) {
      const r = await call('POST', '/villages', { currentNameAr: d.ar, currentNameEn: d.en, governorateId: g.id, nameOrigin: d.origin || undefined });
      if (r.status >= 300) { fails.push(`create ${d.en}: ${r.status} ${JSON.stringify(r.body?.error)}`); continue; }
      vil = r.body.data;
    } else if (d.origin) await ok(`origin ${d.en}`, call('PATCH', `/villages/${vil.id}`, { nameOrigin: d.origin }));
    const id = vil.id;
    const existing = await call('GET', `/heritage/${id}`);
    if (!force && existing.body?.data?.length) { console.log('skip (already filled):', d.en); continue; }
    for (const [name, language, type] of d.names) await ok(`name ${d.en}/${name}`, call('POST', `/villages/${id}/names`, { name, language, type }));
    await ok(`geo ${d.en}`, call('PUT', `/geography/${id}`, d.geo));
    for (const [name, type, km] of d.nearby) await ok(`nearby ${d.en}/${name}`, call('POST', `/nearby-places/${id}`, { name, type, distanceKm: km }));
    const sid = await getSource(`Wikipedia (EN): ${d.title}`, `https://en.wikipedia.org/wiki/${encodeURIComponent(d.title.replace(/ /g, '_'))}`);
    for (const [year, population] of d.pop) await ok(`pop ${d.en}/${year}`, call('POST', '/population', { villageId: id, sourceId: sid, year, population }));
    await ok(`overview ${d.en}`, call('POST', '/history', { entryType: 'OVERVIEW', villageId: id, baseRevision: null, summary: d.overview, sources: d.src }));
    for (const [year, title, certainty] of d.events) await ok(`event ${d.en}/${year}`, call('POST', '/history', { entryType: 'EVENT', villageId: id, title: title.slice(0, 255), startDate: { year }, isApproximate: certainty !== 'CONFIRMED', certainty, description: 'مصدر ويب غير موثّق — Unverified web source', sources: d.src.slice(0, 1) }));
    for (const [category, name, description] of d.heritage) await ok(`heritage ${d.en}/${name}`, call('POST', '/heritage', { villageId: id, category, name, description, sources: d.src.slice(0, 1) }));
    for (const [type, name, description, historicalPeriod] of d.landmarks) await ok(`landmark ${d.en}/${name}`, call('POST', '/landmarks', { villageId: id, type, name, description, historicalPeriod, sources: d.src.slice(0, 1) }));
    for (const [nameAr, nameEn, description] of d.agri) await ok(`agri ${d.en}/${nameAr}`, call('POST', `/villages/${id}/agricultural-products`, { nameAr, nameEn, description }));
    for (const [nameAr, nameEn, sector, description] of d.economy) await ok(`econ ${d.en}/${nameAr}`, call('POST', `/economy/${id}`, { nameAr, nameEn, sector, description }));
    for (const [nameAr, nameEn, category, description] of d.facilities) await ok(`facility ${d.en}/${nameAr}`, call('POST', '/facilities', { villageId: id, nameAr, nameEn, category, description }));
    console.log('done', d.en);
  }
  console.log(fails.length ? 'FAILS:\n' + fails.join('\n') : 'no failures');
})().catch((e) => { console.error('failed:', e); process.exit(1); });
