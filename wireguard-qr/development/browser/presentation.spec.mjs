import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 720 } });

async function openPresentation(page, columns) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
  });
  await page.goto('./');
  await expect(page.locator('#choose-file')).toBeEnabled();
  if (columns > 1) {
    await page.locator('#transfer-settings > summary').click();
    await page.selectOption('#qr-columns', String(columns));
  }
  await page.setInputFiles('#file-input', {
    name: 'presentation.bin', mimeType: 'application/octet-stream',
    buffer: Buffer.alloc(columns > 1 ? 50000 : 100, 77)
  });
  const toggle = page.locator('#presentation-toggle');
  await expect(page.locator('#expand-qr')).toBeVisible();
  await expect(toggle).toBeHidden();
  await page.locator('#expand-qr').click();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
}

test('fullscreen playback stays aligned when controls fade and Tab reveals them', async ({ page }) => {
  await openPresentation(page, 2);
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id)).toBe('qr-result');
  const pair = page.locator('#qr-pair');
  const controls = page.locator('#series-controls');
  const play = page.locator('#animation-toggle');
  await play.click();
  await expect(play).toHaveAttribute('aria-pressed', 'true');
  await expect(pair).toBeInViewport({ ratio: 1 });
  const before = await pair.boundingBox();
  expect(before.width).toBeGreaterThan(1152);
  expect(before.height).toBeGreaterThan(600);
  await expect(controls).toHaveCSS('opacity', '0');
  await expect(page.locator('.qr-view-actions')).toHaveCSS('opacity', '0');
  await expect(play).toHaveAttribute('aria-pressed', 'true');
  expect(await pair.boundingBox()).toEqual(before);
  await page.keyboard.press('Tab');
  await expect(controls).toHaveCSS('opacity', '1');
  await expect(page.locator('#qr-result :focus')).toHaveCount(1);
  expect(await pair.boundingBox()).toEqual(before);

  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
  await expect(page.locator('#presentation-toggle')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#close-expanded')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#expand-qr')).toBeFocused();
});

test('a denied fullscreen request keeps the QR in the tab and pointer movement restores controls', async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
  });
  await openPresentation(page, 1);
  await expect(page.locator('#presentation-status')).toContainText('Widok w karcie');
  const qr = page.locator('#qr-canvas');
  await expect(qr).toBeInViewport({ ratio: 1 });
  const before = await qr.boundingBox();
  expect(before.height).toBeGreaterThan(600);
  const actions = page.locator('.qr-view-actions');
  await expect(actions).toHaveCSS('opacity', '0');
  await page.mouse.move(640, 360);
  await expect(actions).toHaveCSS('opacity', '1');
  expect(await qr.boundingBox()).toEqual(before);
  await page.locator('#presentation-toggle').click();
  await expect(page.locator('#close-expanded')).toBeVisible();
  await expect(page.locator('#presentation-toggle')).toBeFocused();
});
