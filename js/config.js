// تليفزيون محمود أبو المجد — إعدادات عامة
export const ARAB_COUNTRIES = [
  'EG', 'SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'JO', 'LB', 'SY', 'IQ', 'PS',
  'YE', 'SD', 'LY', 'TN', 'DZ', 'MA', 'MR', 'SO', 'DJ', 'KM',
];
export const ARAB_SET = new Set(ARAB_COUNTRIES);
export const FALLBACK_LOGO = './icons/station-fallback.svg';
export const STORE_KEY = 'mjd-tv:v1';
export const RECENTS_MAX = 40;
export const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIB = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
export const EPG_URL = 'https://broadcastatlas.com/guide.xml';
export const EPG_TTL = 6 * 3600e3;
export const CATEGORY_AR = {
  general: 'عام', news: 'أخبار', sports: 'رياضة', movies: 'أفلام', music: 'موسيقى',
  kids: 'أطفال', documentary: 'وثائقي', entertainment: 'ترفيه', comedy: 'كوميدي',
  education: 'تعليم', culture: 'ثقافة', religious: 'ديني', cooking: 'طبخ',
  travel: 'سفر', shop: 'تسويق', weather: 'طقس', science: 'علوم',
  lifestyle: 'أسلوب حياة', family: 'عائلة', series: 'مسلسلات',
  animation: 'رسوم متحركة', auto: 'سيارات', business: 'أعمال',
  outdoor: 'خارجي', public: 'عام', relax: 'استرخاء', classic: 'كلاسيكي',
  top: 'منوع', quiz: 'مسابقات', talk: 'حوارية', legislative: 'تشريعي',
};
export function catAr(k) { return CATEGORY_AR[k] || k; }
const displayNames = (() => { try { return new Intl.DisplayNames(['ar'], { type: 'region' }); } catch (_) { return null; } })();
export function countryName(code, fallback) {
  if (!code) return fallback || 'غير معروف';
  if (displayNames) {
    try { const n = displayNames.of(code.toUpperCase()); if (n && n !== code.toUpperCase()) return n; } catch (_) {}
  }
  return fallback || code;
}
export function qualityLabel(h) {
  if (!h) return '';
  if (h >= 2160) return '4K';
  if (h >= 1080) return '1080p';
  if (h >= 720) return '720p';
  if (h >= 576) return '576p';
  if (h >= 480) return '480p';
  if (h >= 360) return '360p';
  return h + 'p';
}
