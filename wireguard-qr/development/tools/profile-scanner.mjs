// node tools/profile-scanner.mjs --samples=24 --grids=1x1,2x1,3x2,5x4 --workers=1,2,auto
// A frozen synthetic video isolates scanner cost. There is no physical camera,
// animation, packet collection, disk I/O or transfer-rate measurement here.
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  samples: { type: 'string', default: '20' },
  grids: { type: 'string', default: '1x1,2x1,3x2,4x2,5x4' },
  workers: { type: 'string', default: '1,auto' },
  bytes: { type: 'string', default: '384' }
} });
const samples = Number(values.samples), bytes = Number(values.bytes);
const grids = values.grids.split(','), limits = values.workers.split(',');
if (!Number.isInteger(samples) || samples < 1 || samples > 1000 || ![384, 600].includes(bytes)
  || grids.some(grid => !/^[1-5]x[1-4]$/.test(grid)) || limits.some(limit => !/^(?:auto|[1-4])$/.test(limit))) {
  throw new Error('Expected --samples=1..1000 --grids=1x1,2x1,...,5x4 --workers=1,2,3,4,auto --bytes=384|600');
}

// Serve the real classic worker, including its importScripts dependency,
// from an ephemeral loopback origin isolated from the installed application.
const files = new Map();
for (const name of ['qr-camera', 'qr-core', 'qr-render', 'qr-decoder-worker']) {
  files.set('/' + name + '.js', await readFile(new URL('../../assets/' + name + '.js', import.meta.url)));
}
const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html' });
    response.end('<!doctype html><script src="qr-core.js"></script><script src="qr-render.js"></script><script src="qr-camera.js"></script>');
  } else if (files.has(path)) {
    response.writeHead(200, { 'Content-Type': 'text/javascript' });
    response.end(files.get(path));
  } else response.writeHead(404).end();
});

async function profile({ grid, limits, samples, bytes }) {
  const [columns, rows] = grid.split('x').map(Number);
  const canvas = document.createElement('canvas');
  const width = canvas.width = 1920, height = canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#eee';
  ctx.fillRect(0, 0, width, height);
  const payloads = [];
  for (let i = 0; i < columns * rows; i++) {
    // Same size as a compact source packet, fixed seed for the exact pixels.
    let seed = 0x7d1b3a19 + i;
    const packet = Uint8Array.from({ length: bytes + 40 }, () => {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      return seed & 255;
    });
    packet[0] = i;
    payloads.push(packet);
    const qr = document.createElement('canvas');
    WGRender.drawQR(WGQR.encodeBytes(packet), qr, {
      cssWidth: Math.min(width / columns, height / rows) - 16, pixelRatio: 1, integerScale: true
    });
    ctx.drawImage(qr, Math.round((i % columns + 0.5) * width / columns - qr.width / 2),
      Math.round((Math.floor(i / columns) + 0.5) * height / rows - qr.height / 2));
  }
  const video = document.createElement('video');
  video.muted = true;
  const stream = canvas.captureStream(0);
  video.srcObject = stream;
  const output = [];
  try {
    stream.getVideoTracks()[0].requestFrame();
    await video.play();
    for (const limit of limits) {
      const scanner = WGCamera.createScanner({
        columns, rows, decode: WGQR.decodePixels, workerUrl: './qr-decoder-worker.js',
        maxWorkers: limit === 'auto' ? undefined : Number(limit)
      });
      try {
        const scans = [];
        for (let i = -6; i < samples; i++) {
          const sample = await scanner.scanAsync(video, { discoverGrid: true });
          if (sample.decoder !== 'worker') throw new Error('Unexpected fallback during profiling');
          if (i < 0) continue;
          const seen = new Set();
          for (const result of sample.results) {
            const id = result.bytes[0], expected = payloads[id];
            if (!expected || seen.has(id) || expected.length !== result.bytes.length
              || !expected.every((byte, index) => byte === result.bytes[index])) throw new Error('Incorrect synthetic bytes');
            seen.add(id);
          }
          scans.push({ ...sample, result: null, results: null, count: seen.size });
        }
        const percentile = (key, p = 0.5) => {
          const times = scans.map(s => s[key]).sort((a, b) => a - b);
          return Number(times[Math.ceil(times.length * p) - 1].toFixed(2));
        };
        output.push({
          grid, limit, workers: percentile('workerCount'),
          read: scans.reduce((sum, s) => sum + s.count, 0) + '/' + (columns * rows * samples),
          captureMs: percentile('captureMs'), decodingMs: percentile('decodingMs'),
          trackingMs: percentile('trackingMs'), totalMs: percentile('decodeMs'), p95Ms: percentile('decodeMs', 0.95)
        });
      } finally { scanner.dispose(); }
    }
    return output;
  } finally {
    stream.getTracks().forEach(track => track.stop());
    video.srcObject = null;
  }
}

let browser;
try {
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:' + server.address().port + '/');
  const cores = await page.evaluate(() => navigator.hardwareConcurrency);
  console.log(`Chromium ${browser.version()}, hardwareConcurrency=${cores}. Synthetic 1920×1080, ${bytes}+40 B/QR.`);
  console.log(`Medians and p95 from ${samples} scans after 6 warm-ups. Scanner timings exclude file transfer.`);
  const results = [];
  for (const grid of grids) results.push(...await page.evaluate(profile, { grid, limits, samples, bytes }));
  console.table(results);
} finally {
  await browser?.close();
  server.close();
}
