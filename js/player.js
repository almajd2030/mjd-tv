// المشغّل: فيديو HLS واحد لكل التطبيق + شاشة كاملة + تشغيل في الخلفية
import { addRecent, setVolume, setMuted, getState } from './store.js';
import { FALLBACK_LOGO, countryName } from './config.js';

const video = document.getElementById('video');
video.preload = 'none';
video.volume = getState().volume;
video.muted = !!getState().muted;

let current = null;
let hls = null;
let token = 0;
let altIdx = 0;
let watchdog = null;

function clearWatchdog() { if (watchdog) { clearTimeout(watchdog); watchdog = null; } }
function armWatchdog(my, ch) {
  clearWatchdog();
  watchdog = setTimeout(() => {
    if (my !== token) return;
    if (video.currentTime > 0.5 && video.readyState >= 2) return;
    // جرّب اللينك البديل قبل ما نعلن الخطأ
    if (altIdx < ch.alts.length) { altIdx++; emit('status', { state: 'retry' }); attach(ch); return; }
    emit('status', { state: 'error', kind: 'timeout', message: 'القناة مش بترد — جرّب قناة تانية أو اضغط إعادة المحاولة.' });
  }, 16000);
}

export const player = {
  get current() { return current; },
  get video() { return video; },
  get playing() { return !!current && !video.paused; },
  play, toggle, stop, setVolume: setVol, setMuted: setMute, retry: () => current && attach(current),
};

function emit(type, detail) { window.dispatchEvent(new CustomEvent('player:' + type, { detail })); }

function loadHls() {
  if (window.Hls) return Promise.resolve(window.Hls);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = './vendor/hls.min.js';
    s.onload = () => (window.Hls ? resolve(window.Hls) : reject(new Error('hls')));
    s.onerror = () => reject(new Error('hls-load'));
    document.head.appendChild(s);
  });
}

function native() { return window.MJDNative || null; }

function updateMediaSession(ch) {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: ch.name,
      artist: countryName(ch.code),
      album: 'تليفزيون محمود أبو المجد',
      artwork: [{ src: ch.logo || FALLBACK_LOGO, sizes: '512x512', type: 'image/png' }],
    });
    navigator.mediaSession.setActionHandler('play', () => toggle());
    navigator.mediaSession.setActionHandler('pause', () => toggle());
    navigator.mediaSession.setActionHandler('stop', () => stop());
  } catch (_) {}
}

function teardown() {
  clearWatchdog();
  if (hls) { try { hls.destroy(); } catch (_) {} hls = null; }
  try { video.removeAttribute('src'); video.load(); } catch (_) {}
}

async function attach(ch) {
  const my = ++token;
  teardown();
  const url = (altIdx === 0 || !ch.alts[altIdx - 1]) ? ch.url : ch.alts[altIdx - 1];
  emit('status', { state: 'loading' });
  armWatchdog(my, ch);
  if (ch.proto === 'http' && location.protocol === 'https:' && !native()) {
    emit('status', { state: 'error', kind: 'mixed', message: 'القناة دي بتشتغل في التطبيق بس — بثها غير مشفّر والمتصفح بيمنعه.' });
    return;
  }
  const isHls = /\.m3u8(\?|$)/i.test(url);
  try {
    if (isHls && !video.canPlayType('application/vnd.apple.mpegurl')) {
      const Hls = await loadHls();
      if (my !== token) return;
      if (Hls.isSupported()) {
        hls = new Hls({
          enableWorker: true, lowLatencyMode: false,
          maxBufferLength: 20, backBufferLength: 20,
          startLevel: 0, capLevelToPlayerSize: true,
          manifestLoadingTimeOut: 20000, manifestLoadingMaxRetry: 1,
          levelLoadingTimeOut: 20000, fragLoadingTimeOut: 25000, fragLoadingMaxRetry: 2,
        });
        hls.loadSource(url);
        hls.attachMedia(video);
        hls.on(Hls.Events.ERROR, (_e, data) => {
          if (!data.fatal) return;
          if (altIdx < ch.alts.length && (data.type === Hls.ErrorTypes.NETWORK_ERROR || data.type === Hls.ErrorTypes.MEDIA_ERROR)) {
            altIdx++; emit('status', { state: 'retry' }); attach(ch); return;
          }
          emit('status', { state: 'error', ...classifyHls(data) });
        });
        return;
      }
    }
    video.src = url;
  } catch (e) {
    emit('status', { state: 'error', message: 'تعذّر تحميل مشغّل الفيديو.' });
  }
}

async function play(ch) {
  if (!ch || !ch.url) return;
  const same = current && current.id === ch.id;
  current = ch;
  altIdx = 0;
  if (!same) {
    addRecent(ch);
    updateMediaSession(ch);
    emit('channel', ch);
    await attach(ch);
  }
  try {
    await video.play();
  } catch (e) {
    emit('status', { state: 'paused' });
  }
  sync();
}

function toggle() {
  if (!current) return;
  if (video.paused) video.play().catch(() => {});
  else video.pause();
}

function stop() {
  token++;
  teardown();
  current = null;
  emit('channel', null);
  if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = null; } catch (_) {} }
}

function setVol(v) {
  video.volume = Math.min(1, Math.max(0, v));
  if (video.volume > 0 && video.muted) video.muted = false;
  setVolume(video.volume);
  emit('volume', video.volume);
}

function setMute(m) {
  video.muted = !!m;
  setMuted(video.muted);
  emit('volume', video.volume);
}

function sync() {
  const playing = !!current && !video.paused;
  if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'; } catch (_) {} }
  try {
    const n = native();
    if (n) { if (playing && current) n.playing(current.name); else n.paused(); }
  } catch (_) {}
  emit('state', { playing, channel: current });
}

video.addEventListener('playing', () => { clearWatchdog(); emit('status', { state: 'live' }); sync(); });
video.addEventListener('pause', sync);
video.addEventListener('waiting', () => emit('status', { state: 'buffering' }));
video.addEventListener('canplay', () => emit('status', { state: 'live' }));
video.addEventListener('error', () => {
  if (!current) return;
  if (altIdx < current.alts.length) { altIdx++; attach(current); return; }
  const code = video.error ? video.error.code : 0;
  const map = {
    1: { kind: 'aborted', message: 'التشغيل اتوقف. جرّب تاني.' },
    2: { kind: 'network', message: 'مش قادر أوصل للقناة — يمكن الشبكة بتحجبها.' },
    3: { kind: 'codec', message: 'صيغة البث غير مدعومة على الجهاز ده.' },
    4: { kind: 'unsupported', message: 'اللينك مش صالح للتشغيل.' },
  };
  emit('status', { state: 'error', code, ...(map[code] || { kind: 'unknown', message: 'القناة مش شغالة دلوقتي.' }) });
});

/* شاشة كاملة + تدوير أفقي */
export async function enterFullscreen(stageEl) {
  try {
    if (stageEl.requestFullscreen) await stageEl.requestFullscreen({ navigationUI: 'hide' });
    else if (stageEl.webkitRequestFullscreen) stageEl.webkitRequestFullscreen();
  } catch (_) {}
  try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch (_) {}
}
export async function exitFullscreen() {
  try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (_) {}
  try { if (document.fullscreenElement) await document.exitFullscreen(); } catch (_) {}
}
export function isFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
