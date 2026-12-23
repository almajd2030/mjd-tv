// فحص خفيف على شبكة المستخدم: بيشوف السيرفر بيرد ولا محجوب — من غير تنزيل فيديو
import { getState, markFailed, markWorked } from './store.js';

const PROBE_MAX = 50;

function reachable(url) {
  return new Promise((resolve) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => { try { ctrl.abort(); } catch (_) {} resolve('timeout'); }, 7000);
    fetch(url, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal })
      .then(() => { clearTimeout(t); resolve('ok'); })
      .catch((e) => { clearTimeout(t); resolve(e && e.name === 'AbortError' ? 'timeout' : 'blocked'); });
  });
}

// بيفحص بهدوء أول 50 قناة (أو قنوات دولة معينة) ويعلّم النتايج
export async function quietProbe(channels, onDone) {
  const st = getState();
  if (st.probedAt && Date.now() - st.probedAt < 12 * 3600e3) return;
  const list = (channels || []).filter((c) => c.proto !== 'http').slice(0, PROBE_MAX);
  let i = 0;
  const workers = new Array(4).fill(0).map(async () => {
    while (i < list.length) {
      const ch = list[i++];
      const r = await reachable(ch.url);
      if (r === 'ok') markWorked(ch.id);
      else markFailed(ch.id);
      await new Promise((x) => setTimeout(x, 250));
    }
  });
  await Promise.all(workers);
  try { localStorage.setItem('mjd-tv:probed', String(Date.now())); } catch (_) {}
  if (onDone) onDone();
}
