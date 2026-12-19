// node tools/profile-transfer.mjs --grids=2x1,3x2 --rate=5 --bytes=384
// Two local copies of the app, connected only by the rendered QR pixels.
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import assert from 'node:assert/strict';

const { values } = parseArgs({ options: {
  grids: { type: 'string', default: '3x2' },
  rate: { type: 'string', default: '5' },
  bytes: { type: 'string', default: '384' }
} });
const grids = values.grids.split(','), rate = Number(values.rate), bytes = Number(values.bytes);
if (grids.some(grid => !/^[1-5]x[1-4]$/.test(grid)) || ![1, 2, 5, 10, 15, 20].includes(rate) || ![384, 600].includes(bytes)) {
  throw new Error('Expected --grids=1x1,...,5x4 --rate=1|2|5|10|15|20 --bytes=384|600');
}
const original = Buffer.alloc(100 * 1024);
let seed = 0x71525432;
for (let i = 0; i < original.length; i++) {
  seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
  original[i] = seed & 255;
}

const server = createServer(async (req, res) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=()');
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/') {
    res.setHeader('Content-Type', 'text/html');
    return res.end('<!doctype html><style>body{display:flex;margin:0}iframe{width:1920px;height:1080px;border:0}</style>' +
      '<iframe name="tx" src="index.html"></iframe><iframe name="rx" src="index.html"></iframe>');
  }
  if (/^\/(?:index\.html|app\.js|styles\.css|assets\/[\w-]+\.(?:js|svg|png))$/.test(path)) {
    try {
      const body = await readFile(new URL('../..' + path, import.meta.url));
      const mime = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', png: 'image/png' };
      res.setHeader('Content-Type', mime[path.split('.').at(-1)]);
      return res.end(body);
    } catch { /* Missing asset */ }
  }
  res.writeHead(404).end();
});

async function transfer({ grid, rate, bytes }) {
  const [cols, rows] = grid.split('x').map(Number);
  const tx = id => frames.tx.document.getElementById(id);
  const rx = id => frames.rx.document.getElementById(id);
  const change = (el, value) => { el.value = String(value); el.dispatchEvent(new Event('change', { bubbles: true })); };
  const wait = async (check, ms) => {
    const deadline = performance.now() + ms;
    while (!check()) {
      if (performance.now() > deadline) {
        throw new Error([tx('status-bar'), tx('auto-feedback-status'), rx('decode-message'), rx('receiving-count')]
          .map(el => el.textContent).join(' | '));
      }
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  };
  let playing = false;
  function camera(frame, sources, columns, lines) {
    frame.navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1920; canvas.height = 1080;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const stream = canvas.captureStream(30);
      const w = canvas.width / columns, h = canvas.height / lines;
      const timer = setInterval(() => {
        if (!stream.active) { clearInterval(timer); return; }
        ctx.fillStyle = '#eee';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (!playing) return;
        sources.forEach((source, i) => {
          if (source.width <= 1 || source.closest('[hidden]')) return;
          // Preserve the actual bitmap pitch whenever the whole QR fits.
          const side = Math.min(w - 12, h - 12, source.width);
          ctx.drawImage(source, Math.round((i % columns + 0.5) * w - side / 2),
            Math.round((Math.floor(i / columns) + 0.5) * h - side / 2), side, side);
        });
      }, 1000 / 30);
      return stream;
    };
  }
  change(tx('qr-columns'), cols); change(tx('qr-rows'), rows); change(tx('qr-density'), bytes);
  tx('speed-sample').click();
  await wait(() => !tx('qr-result').hidden && !tx('choose-file').disabled, 10000);
  tx('frame-rate').querySelector('input[value="' + rate + '"]').click();
  tx('expand-qr').click();
  rx('decode-tab').click(); rx('receiver-view-file').click();
  change(rx('scan-columns'), cols); change(rx('scan-rows'), rows);
  rx('auto-return-enabled').click();
  camera(frames.rx, [...tx('qr-pair').querySelectorAll('.qr-paper:not([hidden]) canvas')], cols, rows);
  camera(frames.tx, [rx('auto-return-canvas')], 1, 1);
  rx('start-camera').click(); tx('auto-feedback-start').click();
  await wait(() => rx('camera-video').readyState >= 2 && tx('auto-feedback-video').readyState >= 2, 10000);
  let displays = 0;
  new MutationObserver(() => displays++).observe(tx('frame-position'), { childList: true });
  const start = performance.now();
  playing = true;
  // Give the receiver the initial, paused display until the manifest arrives.
  // All timing, including reception of that first display, starts above.
  await wait(() => !rx('receiving-progress').hidden && !rx('auto-return-panel').hidden, 15000);
  const animationStart = performance.now();
  tx('animation-toggle').click();
  await wait(() => !rx('decoded-result').hidden && !rx('download-file').disabled,
    Math.max(60000, 3000 * 102400 / bytes / rate / cols / rows));
  const received = performance.now(), count = displays;
  await wait(() => tx('animation-toggle').disabled && tx('auto-feedback-status').textContent.includes('potwierdził'), 15000);
  const seconds = (received - start) / 1000;
  return { grid, bytes, initialHz: rate, finalHz: Number(tx('frame-rate').querySelector('input:checked').value),
    setupSeconds: +((animationStart - start) / 1000).toFixed(3),
    displays: count, displaysPerSec: +(count * 1000 / (received - animationStart)).toFixed(2), receiveSeconds: +seconds.toFixed(3),
    KiBps: +(100 / seconds).toFixed(2), confirmedSeconds: +((performance.now() - start) / 1000).toFixed(3) };
}

let browser;
try {
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  browser = await chromium.launch();
  console.log('Chromium ' + browser.version() + ', synthetic 1920×1080 canvas streams, 100 KiB, adaptive rate.');
  for (const grid of grids) {
    const page = await browser.newPage({ viewport: { width: 3840, height: 1080 }, serviceWorkers: 'block' });
    await page.addInitScript(() => {
      if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new Error('Physical cameras disabled'); };
    });
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    const result = await page.evaluate(transfer, { grid, rate, bytes });
    const [download] = await Promise.all([page.waitForEvent('download'),
      page.frame({ name: 'rx' }).locator('#download-file').click()]);
    assert.deepEqual(await readFile(await download.path()), original);
    console.table([{ ...result, verifiedBytes: original.length }]);
    await page.close();
  }
} finally {
  await browser?.close();
  server.close();
}
