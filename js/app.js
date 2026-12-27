// تليفزيون محمود أبو المجد — منطق التطبيق
import { countryName, ARAB_COUNTRIES, ARAB_SET, catAr, qualityLabel } from './config.js';
import { loadData, searchChannels } from './data.js';
import * as store from './store.js';
import { player, enterFullscreen, exitFullscreen, isFullscreen } from './player.js';
import { initWorldMap, worldMapSize } from './map.js';
import { loadGuide, nowNext } from './epg.js';
import { quietProbe } from './probe.js';
import { esc, debounce, toast, channelRow, emptyState, skeletonRows, logoSrc, flagImg, flagEmoji, hhmm } from './ui.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const state = {
  tab: 'countries', data: null, country: null, channels: [], currentList: [],
  mapReady: false, epgTimer: null, epgChannel: null, verified: [], lastError: null, onlyWorking: false,
};

/* ============ التنقل ============ */
function showTab(tab) {
  state.tab = tab;
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + tab));
  $$('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  store.setLastTab(tab);
  if (tab === 'map') ensureMap();
  if (tab === 'favorites') renderFavorites();
  if (tab === 'recents') renderRecents();
  if (tab === 'search') setTimeout(() => $('#search-input').focus(), 120);
  window.scrollTo({ top: 0 });
}

/* ============ ترتيب حسب تجربة الشبكة ============ */
function sortByScore(list) {
  return list.slice().sort((x, y) => {
    const d = store.scoreOf(y.id) - store.scoreOf(x.id);
    if (d) return d;
    return x.name.localeCompare(y.name, 'ar');
  });
}

function renderVerified() {
  const box = $('#verified-list');
  if (!box) return;
  if (!state.verified.length) { $('#verified-section').classList.add('hidden'); return; }
  $('#verified-section').classList.remove('hidden');
  box.innerHTML = state.verified.slice(0, 24).map((v) => `
    <button class="vcard" data-id="${esc(v.i)}">
      <img src="${esc(v.g || './icons/station-fallback.svg')}" alt="" loading="lazy" onerror="this.onerror=null;this.src='./icons/station-fallback.svg'">
      <span>${esc(v.n)}</span>
    </button>`).join('');
  box.onclick = (ev) => {
    const b = ev.target.closest('.vcard');
    if (!b) return;
    const ch = state.data.channels.find((c) => c.id === b.dataset.id);
    if (ch) openPlayer(ch, state.data.byCountry.get(ch.code));
  };
}

/* ============ الدول ============ */
function renderCountries() {
  const q = ($('#country-filter').value || '').trim().toLowerCase();
  const all = state.data.countries.map((c) => ({ ...c, ar: countryName(c.c, c.n) }));
  const filtered = q ? all.filter((c) => c.ar.toLowerCase().includes(q) || c.c.toLowerCase().includes(q) || (c.n || '').toLowerCase().includes(q)) : all;
  const arab = filtered.filter((c) => ARAB_SET.has(c.c)).sort((a, b) => ARAB_COUNTRIES.indexOf(a.c) - ARAB_COUNTRIES.indexOf(b.c));
  const rest = filtered.filter((c) => !ARAB_SET.has(c.c)).sort((a, b) => a.ar.localeCompare(b.ar, 'ar'));
  const card = (c) => `
    <button class="country-card" data-code="${esc(c.c)}">
      ${flagImg(c.c)}
      <span class="country-name">${esc(c.ar)}</span>
      <span class="country-count">${c.t} قناة</span>
    </button>`;
  let html = '';
  if (arab.length) html += `<h3 class="group-title">الدول العربية</h3><div class="country-grid">${arab.map(card).join('')}</div>`;
  if (rest.length) html += `<h3 class="group-title">باقي دول العالم</h3><div class="country-grid">${rest.map(card).join('')}</div>`;
  if (!filtered.length) html = emptyState('🔍', 'مفيش دولة بالاسم ده', 'جرّب اسم تاني أو كود الدولة.');
  $('#countries-list').innerHTML = html;
}

/* ============ قنوات الدولة ============ */
function openCountry(code, name) {
  const chans = state.data.byCountry.get(code) || [];
  state.country = { code, name: name || countryName(code) };
  state.channels = sortByScore(chans);
  state.currentList = state.channels;
  $('#channels-title').innerHTML = flagImg(code, 'flag small-flag') + ' <span>' + esc(state.country.name) + '</span>';
  $('#channels-count').textContent = chans.length ? `${chans.length} قناة — دوس على أي قناة تشغّلها` : '';
  renderChannels();
  showTab('channels');
  try { history.replaceState({ country: code }, '', '#country=' + code); } catch (_) {}
}

function renderChannels() {
  const box = $('#channels-list');
  const list = state.onlyWorking ? state.channels.filter((c) => store.scoreOf(c.id) > 0) : state.channels;
  if (state.onlyWorking && !list.length) {
    box.innerHTML = emptyState('📡', 'مفيش قنوات متأكد إنها شغالة عندك', 'دوس تاني على «الشغالة عندي بس» تشوف كل القنوات.');
    return;
  }
  if (!list.length) {
    box.innerHTML = emptyState('📺', 'مفيش قنوات متاحة في الدولة دي', 'القنوات اللي ليها لينك علني شغال بس هي اللي بتظهر.');
    return;
  }
  box.innerHTML = `<ul class="channel-list">${list.map((ch) => channelRow(ch, {
    active: player.current && player.current.id === ch.id, fav: store.isFavorite(ch.id),
  })).join('')}</ul>`;
  bindList(box, list);
}

function bindList(box, list) {
  box._list = list;
  box.onclick = (ev) => {
    const li = ev.target.closest('.channel');
    if (!li) return;
    const ch = (box._list || []).find((s) => s.id === li.dataset.id);
    if (!ch) return;
    const act = ev.target.closest('[data-act]');
    if (act && act.dataset.act === 'fav') {
      const on = store.toggleFavorite(ch);
      li.querySelector('.fav-btn').classList.toggle('on', on);
      toast(on ? 'اتضافت للمفضلة ❤️' : 'اتشالت من المفضلة');
      if (state.tab === 'favorites') renderFavorites();
    } else {
      openPlayer(ch, box._list);
    }
  };
}

/* ============ المفضلة والآخر ============ */
function renderFavorites() {
  const list = sortByScore(store.getFavorites());
  const box = $('#favorites-list');
  if (!list.length) {
    box.innerHTML = emptyState('❤️', 'مفيش قنوات في المفضلة', 'دوس على القلب جنب أي قناة تفضل تلاقيها هنا.');
    return;
  }
  box.innerHTML = `<ul class="channel-list">${list.map((ch) => channelRow(ch, { showCountry: true, active: player.current && player.current.id === ch.id, fav: true })).join('')}</ul>`;
  bindList(box, list);
}
function renderRecents() {
  const list = store.getRecents();
  const box = $('#recents-list');
  if (!list.length) {
    box.innerHTML = emptyState('🕘', 'لسه مشاهدتش حاجة', 'أول قناة تشغّلها هتظهر هنا.');
    return;
  }
  box.innerHTML = `<ul class="channel-list">${list.map((ch) => channelRow(ch, { showCountry: true, active: player.current && player.current.id === ch.id, fav: store.isFavorite(ch.id) })).join('')}</ul>`;
  bindList(box, list);
}

/* ============ البحث ============ */
function wireSearch() {
  const input = $('#search-input');
  const box = $('#search-results');
  const run = debounce(() => {
    const q = input.value.trim();
    $('#search-clear').classList.toggle('hidden', !q);
    if (q.length < 2) { box.innerHTML = emptyState('🔎', 'اكتب اسم قناة', 'مثلًا: الجزيرة، BBC، MBC، Rotana'); return; }
    const results = sortByScore(searchChannels(state.data, q));
    if (!results.length) { box.innerHTML = emptyState('🤷', 'مفيش نتايج', 'جرّب جزء من الاسم بالعربي أو الإنجليزي.'); return; }
    box.innerHTML = `<ul class="channel-list">${results.map((ch) => channelRow(ch, { showCountry: true, active: player.current && player.current.id === ch.id, fav: store.isFavorite(ch.id) })).join('')}</ul>`;
    bindList(box, results);
  }, 220);
  input.addEventListener('input', run);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
  $('#search-clear').addEventListener('click', () => { input.value = ''; run(); input.focus(); });
  box.innerHTML = emptyState('🔎', 'اكتب اسم قناة', 'مثلًا: الجزيرة، BBC، MBC، Rotana');
}

/* ============ الخريطة ============ */
async function ensureMap() {
  if (state.mapReady) { worldMapSize(); return; }
  const counts = new Map(state.data.countries.map((c) => [c.c, c.t]));
  try {
    await initWorldMap($('#world-map'), { counts, onSelect: (code, name) => openCountry(code, name) });
    state.mapReady = true;
    worldMapSize();
    $('#map-hint').textContent = 'دوس على أي دولة في الخريطة تشوف قنواتها';
  } catch (e) {
    $('#world-map').innerHTML = '<p class="map-fail">الخريطة مش راضية تفتح. جرّب تحدّث الصفحة.</p>';
  }
}

/* ============ شاشة المشاهدة ============ */
function openPlayer(ch, list) {
  if (list) state.currentList = list;
  $('#player-screen').classList.add('open');
  document.body.classList.add('no-scroll');
  renderDetails(ch);
  player.play(ch);
}

function closePlayer() {
  $('#player-screen').classList.remove('open');
  document.body.classList.remove('no-scroll');
  exitFullscreen();
}

function langOf(code) {
  const c = state.data.countries.find((x) => x.c === code);
  return c && c.l && c.l.length ? c.l.join(' / ') : '';
}

function renderDetails(ch) {
  $('#ps-name').textContent = ch.name;
  $('#ps-sub').textContent = [countryName(ch.code), catAr((ch.cats || [])[0] || '')].filter(Boolean).join(' · ');
  $('#dt-logo').src = logoSrc(ch);
  $('#dt-name').textContent = ch.name;
  $('#dt-country').innerHTML = flagImg(ch.code, 'flag small-flag') + ' ' + esc(countryName(ch.code));
  const meta = [];
  meta.push(`<li><b>البلد</b> ${esc(countryName(ch.code))}</li>`);
  const lg = langOf(ch.code);
  if (lg) meta.push(`<li><b>اللغة</b> ${esc(lg)}</li>`);
  if (ch.cats && ch.cats.length) meta.push(`<li><b>التصنيف</b> ${esc(ch.cats.map(catAr).join(' / '))}</li>`);
  if (ch.h) meta.push(`<li><b>الدقة</b> ${esc(qualityLabel(ch.h))}${ch.w ? ' (' + ch.w + '×' + ch.h + ')' : ''}</li>`);
  meta.push(`<li><b>البث</b> ${ch.proto === 'http' ? 'غير مشفّر — يشتغل في التطبيق' : 'HLS مشفّر'}</li>`);
  $('#dt-meta').innerHTML = meta.join('');
  $('#ps-fav').classList.toggle('on', store.isFavorite(ch.id));
  renderEpg(ch);
}

function setStatus(kind, text) {
  const el = $('#ps-status');
  el.className = 'ps-status' + (kind ? ' ' + kind : '');
  $('#ps-status-text').textContent = text;
}

function showError(d) {
  const ov = $('#ps-overlay');
  ov.style.display = 'grid';
  const sp = $('#ps-spinner');
  sp.className = 'ps-spinner err';
  sp.innerHTML = '<span></span><p>' + esc(d.message || 'القناة مش شغالة دلوقتي.') + '</p>' +
    '<button id="ps-retry-other" class="ps-btn-retry" type="button">جرّب قناة تانية</button>';
  const btn = document.getElementById('ps-retry-other');
  if (btn) btn.onclick = () => playNext();
}

function playNext() {
  const list = state.currentList && state.currentList.length ? state.currentList : state.channels;
  if (!list || !list.length) return;
  const cur = player.current;
  let i = cur ? list.findIndex((c) => c.id === cur.id) : -1;
  i = (i + 1) % list.length;
  const ch = list[i];
  renderDetails(ch);
  player.play(ch);
}

function showOverlay(mode, message) {
  const ov = $('#ps-overlay');
  const sp = $('#ps-spinner');
  if (!mode) { ov.style.display = 'none'; return; }
  ov.style.display = 'grid';
  sp.className = 'ps-spinner';
  sp.innerHTML = '<span></span><p>' + esc(message || '') + '</p>';
}

/* ============ دليل البرامج ============ */
async function renderEpg(ch) {
  const nowEl = $('#epg-now');
  const nextEl = $('#epg-next');
  state.epgChannel = ch;
  if (!ch.epg) {
    nowEl.innerHTML = '<span class="epg-note">دليل البرامج مش متاح للقناة دي — بنعرض بيانات القناة بس.</span>';
    nextEl.textContent = '';
    return;
  }
  nowEl.innerHTML = '<span class="epg-note">بندوّر على دليل البرامج…</span>';
  nextEl.textContent = '';
  const ids = new Set(state.data.channels.filter((c) => c.epg).map((c) => c.epg));
  const guide = await loadGuide(ids);
  if (state.epgChannel !== ch) return;
  if (!guide) {
    nowEl.innerHTML = '<span class="epg-note">تعذّر تحميل دليل البرامج دلوقتي — بيانات القناة معروضة. جرّب تاني بعد شوية.</span>';
    return;
  }
  paintEpg(ch);
  clearInterval(state.epgTimer);
  state.epgTimer = setInterval(() => { if (state.epgChannel) paintEpg(state.epgChannel); }, 60000);
}

function paintEpg(ch) {
  const nowEl = $('#epg-now');
  const nextEl = $('#epg-next');
  const info = nowNext(ch.epg);
  if (!info) {
    nowEl.innerHTML = '<span class="epg-note">مفيش برامج مسجّلة للقناة دي في الدليل.</span>';
    nextEl.textContent = '';
    return;
  }
  const cur = info.now;
  nowEl.innerHTML = `${esc(cur.title)}
    <span class="epg-time">${info.isLive ? 'بث مباشر · ' : ''}${hhmm(cur.start)} — ${hhmm(cur.stop)}</span>
    <div class="epg-bar"><i style="width:${info.pct.toFixed(1)}%"></i></div>`;
  nextEl.innerHTML = info.next ? `بعد كده: <b>${esc(info.next.title)}</b> · ${hhmm(info.next.start)}` : '';
}

/* ============ أزرار المشغّل ============ */
function wirePlayer() {
  $('#ps-back').addEventListener('click', closePlayer);
  $('#ps-play').addEventListener('click', () => player.toggle());
  $('#ps-fav').addEventListener('click', () => {
    if (!player.current) return;
    const on = store.toggleFavorite(player.current);
    $('#ps-fav').classList.toggle('on', on);
    toast(on ? 'اتضافت للمفضلة ❤️' : 'اتشالت من المفضلة');
  });
  const vol = $('#ps-vol');
  vol.value = Math.round(store.getState().volume * 100);
  vol.addEventListener('input', () => player.setVolume(vol.value / 100));
  $('#ps-mute').addEventListener('click', () => {
    player.setMuted(!player.video.muted);
    $('#ps-mute').style.opacity = player.video.muted ? '.5' : '1';
  });
  $('#ps-full').addEventListener('click', async () => {
    const stage = $('#ps-stage');
    if (isFullscreen()) await exitFullscreen();
    else await enterFullscreen(stage);
  });
  // إخفاء الأزرار باللمس
  let hideT = null;
  const stage = $('#ps-stage');
  const wake = () => {
    stage.classList.remove('hide-ui');
    clearTimeout(hideT);
    hideT = setTimeout(() => { if (player.playing && !player.video.paused) stage.classList.add('hide-ui'); }, 4000);
  };
  stage.addEventListener('click', wake);
  stage.addEventListener('mousemove', wake);
  stage.addEventListener('touchstart', wake, { passive: true });

  window.addEventListener('player:state', () => {
    const playing = player.playing;
    $('#ps-play').classList.toggle('playing', playing);
    wake();
  });
  window.addEventListener('player:channel', () => {
    if (!player.current) return;
    $$('.channel').forEach((el) => el.classList.toggle('active', el.dataset.id === player.current.id));
  });
  window.addEventListener('player:status', (ev) => {
    const d = ev.detail || {};
    if (d.state === 'loading') { setStatus('', 'بنجهّز'); showOverlay('loading', 'بنجهّز القناة…'); }
    else if (d.state === 'buffering') { setStatus('', 'بيحمّل'); showOverlay('loading', 'بيحمّل البث…'); }
    else if (d.state === 'live') {
      setStatus('live', 'شغالة');
      showOverlay(null);
      if (player.current) store.markWorked(player.current.id);
    }
    else if (d.state === 'paused') { setStatus('', 'متوقفة'); showOverlay(null); }
    else if (d.state === 'retry') { setStatus('', 'بيجرّب لينك تاني'); showOverlay('loading', 'بيجرّب مصدر تاني…'); }
    else if (d.state === 'error') {
      setStatus('err', 'مش شغالة');
      state.lastError = d;
      if (player.current) store.markFailed(player.current.id);
      showError(d);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (!$('#player-screen').classList.contains('open')) return;
    if (e.key === 'Escape') closePlayer();
    if (e.key === ' ') { e.preventDefault(); player.toggle(); }
  });
  document.addEventListener('fullscreenchange', () => { worldMapSize(); });
}

/* ============ التثبيت ============ */
let installEvent = null;
function wireInstall() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; $('#btn-install').classList.remove('hidden'); });
  $('#btn-install').addEventListener('click', async () => {
    if (!installEvent) return;
    installEvent.prompt();
    await installEvent.userChoice;
    installEvent = null;
    $('#btn-install').classList.add('hidden');
  });
  window.addEventListener('appinstalled', () => $('#btn-install').classList.add('hidden'));
}

/* ============ بدء التشغيل ============ */
function wireNav() {
  $$('.tabbar button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  $('#btn-back').addEventListener('click', () => { showTab('countries'); try { history.replaceState({}, '', location.pathname); } catch (_) {} });
  $('#country-filter').addEventListener('input', debounce(renderCountries, 140));
  $('#countries-list').addEventListener('click', (ev) => {
    const card = ev.target.closest('.country-card');
    if (card) openCountry(card.dataset.code);
  });
  $('#btn-only-working').addEventListener('click', () => {
    state.onlyWorking = !state.onlyWorking;
    $('#btn-only-working').setAttribute('aria-pressed', String(state.onlyWorking));
    renderChannels();
  });
  $('#clear-recents').addEventListener('click', () => { store.clearRecents(); renderRecents(); });
  window.addEventListener('hashchange', () => {
    const m = /^#country=([A-Z]{2})$/.exec(location.hash);
    if (m) openCountry(m[1]);
  });
}

async function boot() {
  wireNav(); wireSearch(); wirePlayer(); wireInstall();
  if ('serviceWorker' in navigator && !location.search.includes('nosw')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }
  const last = store.getLastTab();
  showTab(['countries', 'map', 'search', 'favorites', 'recents'].includes(last) ? last : 'countries');
  try {
    state.data = await loadData();
  } catch (e) {
    $('#countries-list').innerHTML = emptyState('📡', 'مش قادر أحمّل قايمة القنوات', 'اتأكد من الإنترنت وجرّب تحديث الصفحة.');
    return;
  }
  try { state.verified = await (await fetch('./data/verified.json')).json(); } catch (_) { state.verified = []; }
  renderVerified();
  const total = state.data.channels.length;
  const chk = (state.data.checked || '').slice(0, 10);
  $('#countries-note').textContent = `${total} قناة شغالة في ${state.data.countries.length} دولة — كلها متجرّبة واحدة واحدة${chk ? `، آخر فحص ${chk}` : ''}.`;
  renderCountries();
  if (state.tab === 'favorites') renderFavorites();
  if (state.tab === 'recents') renderRecents();
  const m = /^#country=([A-Z]{2})$/.exec(location.hash);
  if (m) openCountry(m[1]);
  // فحص هادي في الخلفية لأول 50 قناة على شبكة المستخدم (مرة كل 12 ساعة)
  const qs0 = new URLSearchParams(location.search);
  if (!qs0.get('noprobe')) {
    const mine = state.data.byCountry.get('EG') || [];
    const sample = (mine.length >= 12 ? mine : state.data.channels).slice(0, 50);
    setTimeout(() => { quietProbe(sample, () => { store.setProbedAt(Date.now()); }); }, 4000);
  }
  const qs = new URLSearchParams(location.search);
  const testId = qs.get('play');
  if (testId) {
    const ch = state.data.channels.find((c) => c.id === testId) || state.data.channels[0];
    if (ch) {
      window.addEventListener('player:status', (ev) => {
        const v = player.video;
        document.title = 'T:' + (ev.detail || {}).state + '|rs=' + v.readyState + '|ns=' + v.networkState + '|err=' + (v.error ? v.error.code : 0) + '|' + ch.name;
      });
      openPlayer(ch, state.data.byCountry.get(ch.code));
    }
  }
}

window.MJDApp = { openCountry, showTab, state };
boot();
