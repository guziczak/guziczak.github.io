import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const file = (name, buffer, mimeType = 'application/octet-stream') => ({ name, buffer, mimeType });
const content = n => Buffer.from(Array.from({ length: n }, (_, i) => (i * 53 + i % 7) & 255));

async function open(page) {
  // All tests explicitly deny real camera requests. Only canvas streams are used below.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
  });
  await page.goto('./');
  await expect(page.locator('#choose-file')).toBeEnabled();
}

async function download(page, id = 'download-file') {
  const [item] = await Promise.all([page.waitForEvent('download'), page.locator('#' + id).click()]);
  const name = item.suggestedFilename();
  return file(name, await readFile(await item.path()), name.endsWith('.png') ? 'image/png' : 'application/octet-stream');
}

async function scan(page, images) {
  await page.setInputFiles('#image-input', images);
  await expect(page.locator('#choose-image')).toBeEnabled();
}

async function exportFrames(page, input, mode) {
  await page.locator('#transfer-settings > summary').click();
  await page.selectOption('#transfer-mode', mode);
  await page.setInputFiles('#file-input', input);
  await expect(page.locator('#frame-position')).toContainText('opis pliku');
  const frames = [await download(page, 'download-qr')];
  for (let i = 1; i <= Math.ceil(input.buffer.length / 384); i++) {
    await page.locator('#next-frame').click();
    await expect(page.locator('#frame-position')).toContainText('fragment ' + i);
    frames.push(await download(page, 'download-qr'));
  }
  return frames;
}

async function camera(page) {
  await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    let frame;
    window.displayQR = async png => {
      const image = new Image();
      image.src = png;
      await image.decode();
      frame = image;
    };
    navigator.mediaDevices.getUserMedia = async constraints => {
      window.requestedVideo = constraints.video;
      const stream = canvas.captureStream(12);
      const timer = setInterval(() => {
        if (!stream.active) { clearInterval(timer); return; }
        g.fillStyle = '#ececec';
        g.fillRect(0, 0, canvas.width, canvas.height);
        if (frame) g.drawImage(frame, 320, 40, 640, 640);
      }, 80);
      return stream;
    };
  });
}

async function project(sender, receiver, selector = '#qr-canvas') {
  const png = await sender.locator(selector).evaluate(canvas => canvas.toDataURL());
  await receiver.evaluate(data => window.displayQR(data), png);
}

test.beforeEach(async ({ page }) => { await open(page); });

test('installable manifest and offline cache cover only the application shell', async ({ page, baseURL }) => {
  await expect(page.locator('#offline-state')).toContainText('gotowa do pracy offline');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.enable');
  const manifest = await cdp.send('Page.getAppManifest');
  expect(manifest.errors).toEqual([]);
  expect(manifest.url).toBe(baseURL + 'manifest.webmanifest');
  expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    const cache = await caches.open(names.find(name => name.startsWith('wgqr:')));
    const expected = [...document.querySelectorAll('script[src], link[href]')].map(e => e.src || e.href);
    for (const path of ['index.html', 'assets/icon-512.png', 'assets/qr-decoder-worker.js?v=5', 'assets/qr-encoder-worker.js?v=4']) {
      expected.push(new URL(path, location.href).href);
    }
    return { expected: [...new Set(expected)].sort(), actual: (await cache.keys()).map(req => req.url).sort() };
  });
  expect(cached.actual).toEqual(cached.expected);
});

for (const [width, height] of [[1280, 720], [1366, 768], [390, 844]]) {
  test('primary actions fit without scrolling at ' + width + '×' + height, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const id of ['choose-file', 'start-camera']) {
      if (id === 'start-camera') await page.locator('#decode-tab').click();
      await expect(page.locator('#' + id)).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}

test('direct QR preserves bytes and a failed scan leaves the last result available', async ({ page }) => {
  const original = Buffer.from('\uFEFFżółw  😀\r\n\u0000');
  await page.setInputFiles('#file-input', file('test.bin', original));
  const image = await download(page, 'download-qr');
  await page.locator('#decode-tab').click();
  await scan(page, image);
  expect((await download(page)).buffer).toEqual(original);
  await scan(page, file('bad.png', Buffer.from('not an image'), 'image/png'));
  await expect(page.locator('#decode-message')).toContainText('Nie znaleziono');
  expect((await download(page)).buffer).toEqual(original);
  await page.locator('#start-camera').click();
  await expect(page.locator('#decode-message')).toContainText('Brak zgody');
  expect((await download(page)).buffer).toEqual(original);
  await page.locator('#clear-all').click();
  await expect(page.locator('#download-file')).toBeHidden();
});

test('alphabetically sorted exported PNGs reconstruct a five-part series', async ({ page }) => {
  const input = file('test-5.bin', content(1920));
  const images = await exportFrames(page, input, 'series');
  images.sort((a, b) => a.name.localeCompare(b.name));
  expect(images.at(-1).name).toContain('opis-pliku');
  await page.locator('#decode-tab').click();
  await scan(page, images);
  await expect(page.locator('#receiving-count')).toContainText('5 z 5');
  expect(await download(page)).toEqual(input);
});

test('OPFS progress survives resume guard, and a new verified result replaces old bytes after calibration', async ({ page }) => {
  const previous = file('old.bin', content(1010));
  const frames = await exportFrames(page, previous, 'large');
  await page.locator('#decode-tab').click();
  await page.locator('#large-receiver-options > summary').click();
  await page.locator('#enable-large-receiver').click();
  await expect(page.locator('#large-storage-details')).toBeVisible();
  await expect(page.locator('#choose-image')).toBeEnabled();
  await scan(page, frames.slice(0, 3));
  await expect(page.locator('#receiving-missing')).toContainText('2 / 3');
  await expect(page.locator('#large-resume')).toBeDisabled();
  await scan(page, frames.slice(3));
  expect(await download(page)).toEqual(previous);

  await camera(page);
  await page.locator('#receiver-view-calibration').click();
  await page.evaluate(async () => {
    const trial = window.WGCalibration.create({ grid: { columns: 1, rows: 1 }, landscapeOnly: true });
    const data = await window.WGResilient.createTransfer(new TextEncoder().encode('HELLO'), 'hello.txt', { compact: true });
    const show = bytes => {
      const qr = document.createElement('canvas');
      window.WGRender.drawQR(window.WGQR.encodeBytes(bytes), qr, { cssWidth: 640, pixelRatio: 1, integerScale: true });
      return window.displayQR(qr.toDataURL());
    };
    window.showManifest = () => show(data.manifestFrame());
    window.showData = () => show(data.frame(0));
    await show(trial.alignmentFrame(0, trial.alignmentIndex, true));
  });
  await page.locator('#start-camera').click();
  await expect(page.locator('#alignment-status')).toContainText('1/1');
  await page.locator('#receiver-view-file').click();
  await page.evaluate(() => window.showManifest());
  await expect(page.locator('#receiving-name')).toHaveText('hello.txt');
  await page.evaluate(() => window.showData());
  await expect(page.locator('#output-name')).toHaveValue('hello.txt');
  await expect(page.locator('#decoded-size')).toHaveText('5 B');
  expect(await download(page)).toEqual(file('hello.txt', Buffer.from('HELLO')));
});

test('short calibration is ready without a file and comparison remains available', async ({ page }) => {
  await page.locator('#calibration-options > summary').click();
  await expect(page.locator('#calibration-duration')).toContainText('6 · około 30 s');
  await page.locator('#start-calibration').click();
  await expect(page.locator('#begin-calibration')).toBeVisible();
  await expect(page.locator('#frame-position')).toContainText('1 × 1');
  await page.locator('#stop-calibration').click();
  await expect(page.locator('#choose-file')).toBeEnabled();
  await page.selectOption('#calibration-layout-scope', 'all');
  await expect(page.locator('#calibration-duration')).toContainText('66 · około 330 s');
});

test('laptop presentation keeps QR and playback visible, including after switching to calibration', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.setInputFiles('#file-input', file('transfer.bin', content(3100)));
  await expect(page.locator('#animation-toggle')).toBeInViewport({ ratio: 1 });
  await page.locator('#expand-qr').click();
  for (const id of ['qr-canvas', 'animation-toggle']) await expect(page.locator('#' + id)).toBeInViewport({ ratio: 1 });
  await page.locator('#animation-toggle').click();
  await expect(page.locator('#sender-metrics')).toBeVisible();
  await expect(page.locator('#qr-canvas')).toBeInViewport({ ratio: 1 });
  await page.locator('#start-calibration').click();
  await expect(page.locator('#begin-calibration')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#qr-canvas')).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(page.locator('#expand-qr')).toBeFocused();
});

test('two offline laptop windows exchange an animated QR series using only displayed pixels', async ({ page, context, browser, baseURL }) => {
  const other = await browser.newContext({ baseURL, viewport: { width: 1280, height: 720 } });
  try {
    const receiver = await other.newPage();
    await open(receiver);
    const workers = [];
    for (const laptop of [page, receiver]) {
      await expect(laptop.locator('#offline-state')).toContainText('gotowa do pracy offline');
      laptop.on('worker', worker => workers.push(new URL(worker.url()).pathname));
      await laptop.context().setOffline(true);
      await laptop.reload();
      await expect(laptop.locator('#offline-state')).toContainText('gotowa do pracy offline');
      await expect(laptop.locator('#choose-file')).toBeEnabled();
      expect(await laptop.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(baseURL + 'sw.js');
    }
    await camera(receiver);
    await receiver.locator('#decode-tab').click();
    const input = file('laptop.bin', content(3100));
    await page.setInputFiles('#file-input', input);
    await expect(page.locator('#frame-position')).toContainText('opis pliku');
    await page.locator('#expand-qr').click();
    await project(page, receiver);
    await receiver.locator('#start-camera').click();
    await expect(receiver.locator('#receiving-name')).toHaveText(input.name);
    expect(await receiver.evaluate(() => window.requestedVideo.facingMode)).toBeUndefined();
    await page.locator('#animation-toggle').click();
    await expect.poll(async () => {
      await project(page, receiver);
      return receiver.locator('#download-file').isVisible();
    }, { intervals: [120], timeout: 24000 }).toBe(true);
    expect(await download(receiver)).toEqual(input);
    await receiver.locator('#show-feedback').click();
    await camera(page);
    await project(receiver, page, '#feedback-canvas');
    await page.locator('#scan-feedback').click();
    await expect(page.locator('#animation-toggle')).toHaveText('Odbiór potwierdzony');
    expect(workers).toEqual(expect.arrayContaining(['/wireguard-qr/assets/qr-encoder-worker.js', '/wireguard-qr/assets/qr-decoder-worker.js']));
    const keys = await page.evaluate(async () => {
      const names = await caches.keys();
      return (await (await caches.open(names.find(name => name.startsWith('wgqr:')))).keys()).map(req => req.url);
    });
    expect(keys.every(url => url.startsWith(baseURL) && !url.includes(input.name))).toBe(true);
    expect(keys).toEqual(expect.arrayContaining([baseURL + 'assets/icon-512.png', baseURL + 'manifest.webmanifest']));
    await context.setOffline(false);
  } finally { await other.close(); }
});

for (const mode of ['series', 'large']) {
  test('automatic optical feedback works both ways offline · ' + mode, async ({ page, browser, baseURL }) => {
    const other = await browser.newContext({ baseURL, viewport: { width: 1280, height: 720 } });
    try {
      const receiver = await other.newPage();
      await open(receiver);
      for (const laptop of [page, receiver]) {
        await expect(laptop.locator('#offline-state')).toContainText('gotowa do pracy offline');
        await laptop.context().setOffline(true);
        await laptop.reload();
        await camera(laptop);
      }
      const input = file('optical.bin', content(3100));
      await page.locator('#transfer-settings > summary').click();
      await page.selectOption('#transfer-mode', mode);
      await page.setInputFiles('#file-input', input);
      await expect(page.locator('#frame-position')).toContainText('opis pliku');
      await receiver.locator('#decode-tab').click();
      if (mode === 'large') {
        await receiver.locator('#large-receiver-options > summary').click();
        await receiver.locator('#enable-large-receiver').click();
        await expect(receiver.locator('#large-storage-details')).toBeVisible();
      }
      await receiver.locator('#auto-return-enabled').check();
      await project(page, receiver);
      await receiver.locator('#start-camera').click();
      const ack = '#auto-return-canvas';
      await expect(receiver.locator(ack)).toBeInViewport({ ratio: 0.999 });
      await project(receiver, page, ack);
      await page.locator('#frame-rate input[value="5"] + span').click();
      await page.locator('#animation-toggle').click();
      expect(await page.evaluate(() => window.requestedVideo)).toBeUndefined();
      await page.locator('#auto-feedback-start').click();
      await expect(page.locator('#auto-feedback-status')).toContainText('Potwierdzono');
      await expect(page.locator('#animation-toggle')).toHaveAttribute('aria-pressed', 'true');
      if (mode === 'series') {
        // Replaying the same image must not keep a lost link alive.
        await expect(page.locator('#auto-feedback-status')).toContainText('Brak aktualnego potwierdzenia');
        await expect(page.locator('#animation-toggle')).toHaveAttribute('aria-pressed', 'true');
      }
      await expect.poll(async () => {
        await Promise.all([project(page, receiver), project(receiver, page, ack)]);
        return page.locator('#animation-toggle').isDisabled();
      }, { intervals: [110], timeout: 27000 }).toBe(true);
      await expect(page.locator('#animation-toggle')).toHaveText('Odbiór potwierdzony');
      await expect(page.locator('#auto-feedback-video')).toBeHidden();
      await expect(receiver.locator('#camera-box')).toBeHidden();
      await expect(receiver.locator(ack)).toBeInViewport({ ratio: 0.999 });
      expect(await download(receiver)).toEqual(input);
      await receiver.locator('#auto-return-enabled').uncheck();
      await expect(receiver.locator(ack)).toBeHidden();
    } finally { await other.close(); }
  });
}

test('camera denial and a late permission grant leave playback and privacy controls intact', async ({ page }) => {
  await page.setInputFiles('#file-input', file('test.bin', content(3100)));
  await page.locator('#animation-toggle').click();
  await page.locator('#auto-feedback-start').click();
  await expect(page.locator('#auto-feedback-status')).toContainText('Brak zgody');
  await expect(page.locator('#animation-toggle')).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
      window.grant = () => {
        const input = document.createElement('canvas').captureStream(5);
        window.delayedTrack = input.getVideoTracks()[0];
        resolve(input);
      };
    });
  });
  await page.locator('#auto-feedback-start').click();
  await page.locator('#auto-feedback-stop').click();
  await page.evaluate(() => window.grant());
  await expect.poll(() => page.evaluate(() => window.delayedTrack.readyState)).toBe('ended');
  await expect(page.locator('#auto-feedback-video')).toBeHidden();
  await expect(page.locator('#animation-toggle')).toHaveAttribute('aria-pressed', 'true');
});
