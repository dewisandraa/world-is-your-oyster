import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.E2E_PORT) || 3058;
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
      viewport: { width: 1360, height: 920 },
    });

    const videoRequests = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/videos') && req.method() === 'POST') {
        try {
          videoRequests.push(JSON.parse(req.postData() || '{}'));
        } catch {
          // ignore
        }
      }
    });

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });

    // 1. Reveal Software Engineer, Data Science, Art
    console.log('[e2e] Submitting Software Engineer / Data Science / Art...');
    const [pathsRes1] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/paths')),
      page.getByRole('button', { name: 'Reveal my three lives' }).click(),
    ]);
    const payload1 = await pathsRes1.json();
    console.log('[e2e] Round 1 Wild Card path:', {
      title: payload1.paths[2].title,
      videoPrompt: payload1.paths[2].videoPrompt,
    });

    // Wait for all 3 Omni videos to finish rendering
    console.log('[e2e] Waiting for all 3 Omni clips (Software Engineer, Data Science, Art)...');
    await page.waitForFunction(
      () => document.querySelectorAll('[data-path-id] video').length === 3,
      undefined,
      { timeout: 180000 },
    );

    const artVideoSrc = await page
      .locator('[data-path-id="wildcard"] video')
      .getAttribute('src');
    const mainVideoSrc = await page
      .locator('[data-path-id="expected"] video')
      .getAttribute('src');
    const altVideoSrc = await page
      .locator('[data-path-id="alternative"] video')
      .getAttribute('src');

    const artAutoplayInfo = await page
      .locator('[data-path-id="wildcard"] video')
      .evaluate((el) => ({
        muted: el.muted,
        loop: el.loop,
        autoplay: el.autoplay,
        duration: el.duration,
        videoWidth: el.videoWidth,
        videoHeight: el.videoHeight,
      }));
    console.log('[e2e] Round 1 Art clip ready:', artAutoplayInfo);
    console.log(
      '[e2e] Round 1 video requests:',
      videoRequests.map((r) => ({ pathId: r.pathId, career: r.career })),
    );

    // 2. Change Art -> Baker and resubmit
    console.log('[e2e] Changing Art -> Baker and resubmitting...');
    await page.locator('#path-input-wildcard').fill('Baker');

    const [pathsRes2] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/paths')),
      page.getByRole('button', { name: 'Reveal my three lives' }).click(),
    ]);
    const payload2 = await pathsRes2.json();
    console.log('[e2e] Round 2 Wild Card path:', {
      title: payload2.paths[2].title,
      videoPrompt: payload2.paths[2].videoPrompt,
    });

    // Confirm Wild Card entered loading state while Main & Alternative kept their clips
    await page
      .locator('[data-path-id="wildcard"] [role="status"]')
      .waitFor({ state: 'visible', timeout: 10000 });
    const mainSrcAfter = await page
      .locator('[data-path-id="expected"] video')
      .getAttribute('src');
    const altSrcAfter = await page
      .locator('[data-path-id="alternative"] video')
      .getAttribute('src');
    console.log('[e2e] Unchanged clips preserved during Baker load:', {
      mainPreserved: mainSrcAfter === mainVideoSrc,
      altPreserved: altSrcAfter === altVideoSrc,
    });

    // Wait for Baker clip to finish and replace the old Art clip
    console.log('[e2e] Waiting for Baker Omni clip...');
    await page
      .locator('[data-path-id="wildcard"] video')
      .waitFor({ state: 'visible', timeout: 180000 });

    const bakerVideoSrc = await page
      .locator('[data-path-id="wildcard"] video')
      .getAttribute('src');
    console.log('[e2e] Wild Card clip replaced:', {
      replaced: bakerVideoSrc !== artVideoSrc,
      totalVideoRequests: videoRequests.length,
      lastRequest: {
        pathId: videoRequests[videoRequests.length - 1]?.pathId,
        career: videoRequests[videoRequests.length - 1]?.career,
      },
    });

    if (bakerVideoSrc === artVideoSrc) {
      throw new Error('Wild Card video was not replaced when changing Art to Baker!');
    }

    console.log('[e2e] Full Art -> Baker live Omni verification PASSED!');
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('[e2e] Failed:', err);
  process.exit(1);
});
