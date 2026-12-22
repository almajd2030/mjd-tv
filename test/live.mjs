import puppeteer from 'puppeteer-core';
const BASE = 'https://almajd2030.github.io/mjd-tv/?v=' + Date.now();
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 1 });
await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 45000 });
await page.waitForSelector('.country-card', { timeout: 20000 });
await new Promise((r) => setTimeout(r, 700));
await page.screenshot({ path: '/tmp/live-countries.png' });
const note = await page.evaluate(() => document.getElementById('countries-note').textContent);
// channels of Egypt
await page.evaluate(() => document.querySelector('.country-card[data-code="EG"]').click());
await new Promise((r) => setTimeout(r, 900));
await page.screenshot({ path: '/tmp/live-eg.png' });
const egCount = await page.evaluate(() => document.getElementById('channels-count').textContent);
// play first channel in EG list that is https
const res = await page.evaluate(async () => {
  const items = [...document.querySelectorAll('.channel')];
  const target = items.find((el) => !el.querySelector('.tag.http')) || items[0];
  target.querySelector('[data-act="play"]').click();
  return { id: target.dataset.id, name: target.querySelector('.channel-name').textContent };
});
let played = null;
const t0 = Date.now();
while (Date.now() - t0 < 25000) {
  const st = await page.evaluate(() => {
    const v = document.getElementById('video');
    return { t: v.currentTime, rs: v.readyState, w: v.videoWidth, paused: v.paused };
  });
  if (st.t > 0.5 && st.rs >= 2) { played = st; break; }
  await new Promise((r) => setTimeout(r, 1500));
}
await page.screenshot({ path: '/tmp/live-player.png' });
await page.setViewport({ width: 932, height: 430, deviceScaleFactor: 1 });
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: '/tmp/live-landscape.png' });
const details = await page.evaluate(() => ({
  name: document.getElementById('dt-name').textContent,
  country: document.getElementById('dt-country').textContent.trim(),
  meta: [...document.querySelectorAll('#dt-meta li')].map((li) => li.textContent),
  epg: document.getElementById('epg-now').textContent.trim().slice(0, 140),
  status: document.getElementById('ps-status-text').textContent,
}));
console.log(JSON.stringify({ note, egCount, res, played, details, errs }, null, 1));
await browser.close();
