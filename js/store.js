// تخزين محلي: المفضلة، آخر ما شاهدت، إعدادات
import { STORE_KEY, RECENTS_MAX } from './config.js';
const DEFAULTS = { favorites: [], recents: [], volume: 0.9, muted: false, lastTab: 'countries', failed: {}, worked: {}, probedAt: 0 };
function read() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch (_) { return { ...DEFAULTS }; }
}
let state = read();
function write() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (_) {} }
export function getState() { return state; }
export function isFavorite(id) { return state.favorites.some((s) => s.id === id); }
export function toggleFavorite(channel) {
  if (isFavorite(channel.id)) state.favorites = state.favorites.filter((s) => s.id !== channel.id);
  else state.favorites = [channel, ...state.favorites];
  write();
  return isFavorite(channel.id);
}
export function getFavorites() { return state.favorites; }
export function addRecent(channel) {
  state.recents = [channel, ...state.recents.filter((s) => s.id !== channel.id)].slice(0, RECENTS_MAX);
  write();
}
export function getRecents() { return state.recents; }
export function clearRecents() { state.recents = []; write(); }
export function setVolume(v) { state.volume = Math.min(1, Math.max(0, v)); write(); }
export function setMuted(m) { state.muted = !!m; write(); }
export function setLastTab(t) { state.lastTab = t; write(); }
export function getLastTab() { return state.lastTab; }
export function markFailed(id) { if (!id) return; state.failed[id] = Date.now(); delete state.worked[id]; write(); }
export function markWorked(id) { if (!id) return; state.worked[id] = Date.now(); delete state.failed[id]; write(); }
export function scoreOf(id) {
  if (state.worked[id]) return 2;
  if (state.failed[id]) return 0;
  return 1;
}
export function failedCount() { return Object.keys(state.failed).length; }
export function setProbedAt(ts) { state.probedAt = ts; write(); }
