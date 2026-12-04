// Erzeugt PNG-Icons aus public/icons/icon.svg (benötigt Playwright/Chromium)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const dir = path.join(__dirname, '..', 'public', 'icons');
  const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shot = async (name, size, pad = 0, bg = 'transparent') => {
    await page.setViewportSize({ width: size, height: size });
    const inner = size - pad * 2;
    await page.setContent(`<html><body style="margin:0;background:${bg}"><div style="padding:${pad}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`);
    await page.screenshot({ path: path.join(dir, name), omitBackground: bg === 'transparent' });
  };
  await shot('icon-192.png', 192);
  await shot('icon-512.png', 512);
  await shot('icon-maskable-512.png', 512, 52, '#ff8a00');
  await shot('apple-touch-icon.png', 180, 0, '#ff8a00');
  await browser.close();
})();
