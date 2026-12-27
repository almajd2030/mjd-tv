// تحميل بيانات القنوات
let cache = null;
export function normalize(s) {
  return String(s || '').toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim();
}
export async function loadData() {
  if (cache) return cache;
  const res = await fetch('./data/tv.json');
  if (!res.ok) throw new Error('data ' + res.status);
  const raw = await res.json();
  const channels = raw.channels.map((c) => ({
    id: c.i, name: c.n, code: c.c, logo: c.g, url: c.u, w: c.w, h: c.h,
    cats: c.k || [], ua: c.a || '', ref: c.r || '', epg: c.e || '', proto: c.s || 'https',
    alts: c.x || [],
  }));
  const byCountry = new Map();
  for (const ch of channels) {
    if (!byCountry.has(ch.code)) byCountry.set(ch.code, []);
    byCountry.get(ch.code).push(ch);
  }
  for (const list of byCountry.values()) list.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const searchIndex = channels.map((ch) => ({ ch, key: normalize(ch.name) }));
  cache = { generated: raw.generated, checked: raw.checked, channels, countries: raw.countries, byCountry, searchIndex };
  return cache;
}
export function searchChannels(data, q, limit = 120) {
  const k = normalize(q);
  if (k.length < 2) return [];
  const out = [];
  for (const row of data.searchIndex) {
    if (row.key.includes(k)) out.push(row.ch);
    if (out.length >= limit) break;
  }
  return out;
}
