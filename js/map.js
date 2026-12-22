// خريطة العالم لاختيار الدولة
import { TILE_URL, TILE_ATTRIB, countryName, ARAB_SET } from './config.js';
const LEAFLET_JS = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
const LEAFLET_CSS = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';
let leafletPromise = null, geoPromise = null, world = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = LEAFLET_CSS; document.head.appendChild(link);
    const s = document.createElement('script');
    s.src = LEAFLET_JS; s.async = true;
    s.onload = () => (window.L ? resolve(window.L) : reject(new Error('leaflet')));
    s.onerror = () => reject(new Error('leaflet-load'));
    document.head.appendChild(s);
  });
  return leafletPromise;
}
function loadGeo() {
  if (geoPromise) return geoPromise;
  geoPromise = fetch('./data/countries.json').then((r) => { if (!r.ok) throw new Error('geo'); return r.json(); });
  return geoPromise;
}
function centroid(f) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  let best = null, bestArea = 0;
  for (const poly of polys) {
    const ring = poly[0] || [];
    let area = 0;
    for (let i = 0; i < ring.length - 1; i++) area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    area = Math.abs(area) / 2;
    if (area > bestArea) { bestArea = area; best = ring; }
  }
  if (!best || !best.length) return null;
  let sx = 0, sy = 0;
  for (const p of best) { sx += p[0]; sy += p[1]; }
  return [sy / best.length, sx / best.length];
}
export async function initWorldMap(el, { onSelect, counts }) {
  const L = await loadLeaflet();
  const geo = await loadGeo();
  const map = L.map(el, { center: [24, 16], zoom: 2, minZoom: 1, zoomSnap: 0.25, maxZoom: 6, zoomControl: true, attributionControl: false, worldCopyJump: true, preferCanvas: true });
  L.tileLayer(TILE_URL, { attribution: TILE_ATTRIB, maxZoom: 19 }).addTo(map);
  const countMap = counts || new Map();
  const styleFor = (code) => {
    const has = countMap.has(code);
    return { fillColor: has ? '#7c5cff' : '#5ef2d6', fillOpacity: has ? 0.42 : 0.06, color: has ? '#a99bff' : '#3a4870', weight: has ? 0.9 : 0.5 };
  };
  const layer = L.geoJSON(geo, {
    style: (f) => styleFor(f.properties.c),
    onEachFeature: (f, lyr) => {
      const code = f.properties.c;
      const n = countMap.get(code) || 0;
      lyr.bindTooltip(countryName(code) + (n ? ` — ${n} قناة` : ' — مفيش قنوات'), { sticky: true, direction: 'top', className: 'map-tip' });
      lyr.on('mouseover', () => lyr.setStyle({ weight: 1.8, color: '#8ff5e0', fillOpacity: 0.62 }));
      lyr.on('mouseout', () => layer.resetStyle(lyr));
      lyr.on('click', () => onSelect(code, countryName(code)));
    },
  }).addTo(map);
  const labels = L.layerGroup();
  geo.features.forEach((f) => {
    const code = f.properties.c;
    const n = countMap.get(code) || 0;
    if (!(n >= 25 || (ARAB_SET.has(code) && n > 0))) return;
    const c = centroid(f);
    if (!c) return;
    const m = L.marker(c, { icon: L.divIcon({ className: 'country-label', html: `<span>${countryName(code)}</span><b>${n}</b>`, iconSize: [0, 0] }), keyboard: false, zIndexOffset: 500 });
    m.on('click', () => onSelect(code, countryName(code)));
    labels.addLayer(m);
  });
  const sync = () => {
    const show = map.getZoom() >= 2.25;
    if (show && !map.hasLayer(labels)) map.addLayer(labels);
    if (!show && map.hasLayer(labels)) map.removeLayer(labels);
  };
  map.on('zoomend', sync);
  try { map.fitBounds([[-56, -166], [76, 176]], { padding: [6, 6] }); } catch (_) {}
  sync();
  world = { map };
  return world;
}
export function worldMapSize() { if (world) setTimeout(() => world.map.invalidateSize(), 60); }
