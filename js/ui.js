// عناصر واجهة مشتركة
import { FALLBACK_LOGO, countryName, catAr, qualityLabel } from './config.js';
export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function debounce(fn, ms = 300) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
export function toast(message, kind = 'info') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.className = 'toast show ' + kind;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.className = 'toast'; }, 3600);
}
export function logoSrc(ch) {
  const g = ch && ch.logo;
  return g && /^https?:\/\//i.test(g) ? g : FALLBACK_LOGO;
}
export function flagEmoji(code) {
  if (!code || code.length !== 2) return '🌍';
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0)));
}
export function flagImg(code, cls = 'flag') {
  const cc = (code || '').toLowerCase();
  const emoji = flagEmoji(code);
  if (!code || code.length !== 2) return `<span class="${cls}">${emoji}</span>`;
  return `<span class="${cls}"><span class="flag-emoji">${emoji}</span><img src="https://flagcdn.com/w80/${cc}.png" alt="" loading="lazy" onerror="this.remove()"></span>`;
}
export function channelMeta(ch) {
  const bits = [];
  if (ch.h) bits.push(qualityLabel(ch.h));
  if (ch.cats && ch.cats.length) bits.push(catAr(ch.cats[0]));
  return bits.join(' · ');
}
const ONERR = "this.onerror=null;this.src='" + FALLBACK_LOGO + "'";
export function channelRow(ch, { showCountry = false, active = false, fav = false } = {}) {
  const tags = [];
  if (ch.h) tags.push(`<span class="tag q">${qualityLabel(ch.h)}</span>`);
  if (ch.cats && ch.cats.length) tags.push(`<span class="tag">${esc(catAr(ch.cats[0]))}</span>`);
  if (ch.proto === 'http') tags.push('<span class="tag http">تشغيل في التطبيق</span>');
  if (showCountry) tags.push(`<span class="tag country">${esc(countryName(ch.code))}</span>`);
  return `
    <li class="channel${active ? ' active' : ''}" data-id="${esc(ch.id)}">
      <button class="channel-play" data-act="play" aria-label="تشغيل ${esc(ch.name)}">
        <img class="channel-logo" loading="lazy" decoding="async" src="${esc(logoSrc(ch))}" onerror="${ONERR}" alt="">
        <span class="play-badge" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>
        </span>
      </button>
      <div class="channel-info" data-act="play">
        <p class="channel-name">${esc(ch.name)}</p>
        <p class="channel-sub">${tags.join('')}</p>
      </div>
      <button class="icon-btn fav-btn${fav ? ' on' : ''}" data-act="fav" aria-label="المفضلة" aria-pressed="${fav}">
        <svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 21s-7.5-4.6-9.3-9A5.4 5.4 0 0 1 12 6.3 5.4 5.4 0 0 1 21.3 12c-1.8 4.4-9.3 9-9.3 9z" fill="currentColor"/></svg>
      </button>
    </li>`;
}
export function emptyState(icon, title, text) {
  return `<div class="empty"><div class="empty-icon">${icon}</div><h3>${esc(title)}</h3><p>${esc(text)}</p></div>`;
}
export function skeletonRows(n = 8) {
  let out = '';
  for (let i = 0; i < n; i++) out += `<li class="channel skeleton"><span class="sk-logo"></span><span class="sk-lines"><span></span><span></span></span></li>`;
  return `<ul class="channel-list">${out}</ul>`;
}
export function hhmm(d) {
  try { return new Intl.DateTimeFormat('ar-EG', { hour: '2-digit', minute: '2-digit' }).format(d); }
  catch (_) { return ''; }
}
