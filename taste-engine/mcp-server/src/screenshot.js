// Screenshots through Cloudflare Browser Rendering (free plan: about 10 browser-minutes a day).
import puppeteer from '@cloudflare/puppeteer';

const toBase64 = (buf) => {
  const bytes = new Uint8Array(buf); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

export async function screenshot(env, url, view = 'desktop') {
  if (!env.BROWSER) return { error: 'Browser Rendering is not connected to this server' };
  let browser;
  try {
    browser = await puppeteer.launch(env.BROWSER);
    const views = view === 'both' ? ['desktop', 'mobile'] : [view];
    const images = [];
    for (const v of views) {
      const page = await browser.newPage();
      const width = v === 'mobile' ? 390 : 1280, height = v === 'mobile' ? 844 : 800;
      await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: v === 'mobile', hasTouch: v === 'mobile' });
      await page.goto(url, { waitUntil: 'networkidle0', timeout: 25000 });
      await new Promise((r) => setTimeout(r, 1200));
      // Scroll through once so scroll-triggered content is revealed, then return to the top
      const total = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < Math.min(total, 12000); y += height * 0.8) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await new Promise((r) => setTimeout(r, 150)); }
      await page.evaluate(() => window.scrollTo(0, 0));
      await new Promise((r) => setTimeout(r, 900));
      const h = Math.min(await page.evaluate(() => document.documentElement.scrollHeight), v === 'mobile' ? 3200 : 5000);
      const buf = await page.screenshot({ type: 'jpeg', quality: 60, clip: { x: 0, y: 0, width, height: Math.max(height, h) }, captureBeyondViewport: true });
      images.push({ label: v === 'mobile' ? 'Mobile 390px' : 'Desktop 1280px', width, height: Math.max(height, h), data: toBase64(buf) });
      await page.close();
    }
    return { images };
  } catch (e) {
    const msg = String(e && e.message || e);
    return { error: /429|limit/i.test(msg) ? 'daily screenshot limit reached on the free plan (resets at midnight UTC)' : msg.slice(0, 200) };
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}
