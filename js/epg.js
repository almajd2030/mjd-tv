// دليل البرامج: بنجيب ملف XMLTV حقيقي ونعرض منه اللي موجود بس — مفيش أسماء برامج مخترعة
import { EPG_URL, EPG_TTL } from './config.js';

let guidePromise = null;
let guide = null; // Map<epgId, Array<{start,stop,title,desc}>>

function parseXmltv(text, wanted) {
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  if (!doc || doc.getElementsByTagName('parsererror').length) return null;
  const map = new Map();
  const progs = doc.getElementsByTagName('programme');
  for (let i = 0; i < progs.length; i++) {
    const p = progs[i];
    const ch = p.getAttribute('channel');
    if (!ch || (wanted && !wanted.has(ch))) continue;
    const start = parseTime(p.getAttribute('start'));
    const stop = parseTime(p.getAttribute('stop'));
    if (!start || !stop) continue;
    const title = textOf(p, 'title');
    if (!title) continue;
    if (!map.has(ch)) map.set(ch, []);
    map.get(ch).push({ start, stop, title, desc: textOf(p, 'desc') });
  }
  for (const list of map.values()) list.sort((a, b) => a.start - b.start);
  return map;
}
function textOf(el, tag) {
  const n = el.getElementsByTagName(tag)[0];
  return n && n.textContent ? n.textContent.trim() : '';
}
function parseTime(s) {
  if (!s) return null;
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4})?$/.exec(s.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, se, tz] = m;
  const tzStr = tz ? tz.slice(0, 3) + ':' + tz.slice(3) : 'Z';
  const iso = `${y}-${mo}-${d}T${h}:${mi}:${se || '00'}${tzStr}`;
  const dt = new Date(iso);
  return isNaN(dt.getTime()) ? null : dt;
}

async function fetchText(url) {
  const cache = await caches.open('mjd-tv-epg');
  const hit = await cache.match(url);
  if (hit) {
    const ts = Number(hit.headers.get('x-fetched') || 0);
    if (Date.now() - ts < EPG_TTL) return await hit.text();
  }
  let text = null;
  const n = window.MJDNative;
  if (n && n.fetchText) {
    try { text = n.fetchText(url); } catch (_) { text = null; }
  }
  if (!text) {
    const res = await fetch(url, { cache: 'no-store' });
    if (res.ok) text = await res.text();
  }
  if (text) {
    try { await cache.put(url, new Response(text, { headers: { 'x-fetched': String(Date.now()) } })); } catch (_) {}
  }
  return text;
}

export function loadGuide(wantedIds) {
  if (guide) return Promise.resolve(guide);
  if (guidePromise) return guidePromise;
  guidePromise = (async () => {
    try {
      const text = await fetchText(EPG_URL);
      if (!text) return null;
      const wanted = wantedIds && wantedIds.size ? wantedIds : null;
      guide = parseXmltv(text, wanted);
      return guide;
    } catch (_) { return null; }
  })();
  return guidePromise;
}

export function nowNext(epgId) {
  if (!guide || !epgId) return null;
  const list = guide.get(epgId);
  if (!list || !list.length) return null;
  const now = Date.now();
  let i = list.findIndex((p) => p.start.getTime() <= now && p.stop.getTime() > now);
  if (i < 0) i = list.findIndex((p) => p.start.getTime() > now);
  if (i < 0) return null;
  const cur = list[i];
  const next = list[i + 1] || null;
  const isLive = cur.start.getTime() <= now && cur.stop.getTime() > now;
  const total = cur.stop - cur.start;
  const pct = isLive ? Math.min(100, Math.max(0, ((now - cur.start) / total) * 100)) : 0;
  return { now: cur, next, isLive, pct };
}
