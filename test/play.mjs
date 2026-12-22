import puppeteer from 'puppeteer-core';
const ids = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});
const page = await browser.newPage();
await page.setViewport({ width: 430, height: 932 });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160)); });
const out = [];
for (const id of ids) {
  await page.goto('http://localhost:8811/?play=' + encodeURIComponent(id) + '&nosw=1', { waitUntil: 'load' });
  let res = { id };
  try {
    await page.waitForFunction("document.title.startsWith('T:')", { timeout: 25000 });
    // wait up to 20s for actual playback progress
    const t0 = Date.now();
    let ok = false;
    while (Date.now() - t0 < 20000) {
      const st = await page.evaluate(() => {
        const v = document.getElementById('video');
        return { t: v.currentTime, rs: v.readyState, err: v.error ? v.error.code : 0, paused: v.paused, w: v.videoWidth, h: v.videoHeight, title: document.title };
      });
      if (st.t > 0.4 && st.rs >= 2 && st.w > 0) { ok = true; res.state = st; break; }
      res.state = st;
      await new Promise((r) => setTimeout(r, 1200));
    }
    res.playing = ok;
    res.details = await page.evaluate(() => ({
      name: document.getElementById('dt-name').textContent,
      meta: document.getElementById('dt-meta').textContent,
      epg: document.getElementById('epg-now').textContent.trim().slice(0, 120),
    }));
  } catch (e) {
    res.error = e.message.slice(0, 120);
    res.title = await page.evaluate(() => document.title);
  }
  out.push(res);
}
console.log(JSON.stringify({ out, errors: [...new Set(errors)].slice(0, 8) }, null, 1));
await browser.close();
