import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.E2E_PORT) || 3060;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return undefined;
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/config`);
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server did not respond at ${url} within ${timeoutMs}ms`);
}

async function main() {
  const server = spawn('node', ['dist-server/server/index.js'], {
    cwd: PROJECT_ROOT,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(PORT),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  server.stdout.on('data', (d) => process.stdout.write(`[server] ${d}`));
  server.stderr.on('data', (d) => process.stderr.write(`[server] ${d}`));

  let browser;
  try {
    await waitForServer(BASE_URL);
    const executablePath = findChromeExecutable();
    browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    });

    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });

    // Serve existing clips immediately so we preview the player without regenerating videos
    await page.route('**/api/videos', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}');
      await route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({
          operationName: `interaction:existing_${body.pathId}`,
          status: 'painting',
        }),
      });
    });

    await page.route('**/api/videos/status*', async (route) => {
      const url = new URL(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          operationName: url.searchParams.get('operationName'),
          status: 'ready',
        }),
      });
    });

    await page.route('**/api/videos/content*', async (route) => {
      const url = new URL(route.request().url());
      const op = url.searchParams.get('operationName') || '';
      const pathId = op.split('_').pop() || 'expected';
      const demoRes = await fetch(`${BASE_URL}/api/demo-videos/${pathId}`);
      const buf = Buffer.from(await demoRes.arrayBuffer());
      await route.fulfill({
        status: 200,
        contentType: 'video/mp4',
        body: buf,
      });
    });

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });

    const [pathsRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/paths')),
      page.getByRole('button', { name: 'Reveal my three lives' }).click(),
    ]);
    if (!pathsRes.ok()) {
      throw new Error(`POST /api/paths failed: ${pathsRes.status()}`);
    }

    await page.waitForFunction(
      () => document.querySelectorAll('[data-path-id] video').length === 3,
      undefined,
      { timeout: 15000 },
    );

    await page.waitForTimeout(1200);

    const cardsReport = await page.evaluate(() =>
      ['expected', 'alternative', 'wildcard'].map((id) => {
        const frame = document.querySelector(
          `[data-path-id="${id}"] .pond-video-frame`,
        );
        const video = frame?.querySelector('video');
        return {
          pathId: id,
          overlayChildren: frame ? frame.children.length - 1 : -1,
          yearBadges: document.querySelectorAll(
            `[data-path-id="${id}"] .video-year-badge`,
          ).length,
          muted: video?.muted,
          loop: video?.loop,
          autoplay: video?.autoplay,
          currentTime: video ? Number(video.currentTime.toFixed(2)) : 0,
        };
      }),
    );

    console.log('[e2e] Previewed all 3 video players:', cardsReport);

    for (const c of cardsReport) {
      if (c.overlayChildren !== 0 || c.yearBadges !== 0) {
        throw new Error(`${c.pathId} still has overlay elements inside .pond-video-frame`);
      }
      if (!c.muted || !c.loop || !c.autoplay) {
        throw new Error(`${c.pathId} missing muted autoplay loop`);
      }
    }

    console.log('[e2e] All 3 cards confirmed clean playback with zero app overlays!');
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('[e2e] Failed:', err);
  process.exit(1);
});
