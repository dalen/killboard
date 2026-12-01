const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  chromium,
} = require('C:/Users/Trevor/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright-core');

const lockPaths = [
  path.join(os.tmpdir(), 'emissaryx-gear-preview-browser.lock'),
];
const chromePath =
  'C:/Users/Trevor/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe';
const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));
const maxBrowserRunMs = 120_000;

async function acquireLock() {
  while (true) {
    for (const lockPath of lockPaths) {
      try {
        const descriptor = fs.openSync(lockPath, 'wx');
        fs.writeFileSync(
          descriptor,
          JSON.stringify({ pid: process.pid, started: Date.now() }),
        );
        fs.closeSync(descriptor);
        return lockPath;
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        try {
          const { pid } = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
          if (Number.isInteger(pid)) process.kill(pid, 0);
          else if (Date.now() - fs.statSync(lockPath).mtimeMs > 60_000)
            fs.unlinkSync(lockPath);
        } catch (lockError) {
          if (lockError.code === 'EPERM') continue;
          try {
            fs.unlinkSync(lockPath);
          } catch {
            /* Another waiting run may have already removed it. */
          }
        }
      }
    }
    await wait(300);
  }
}

async function withGearPreviewBrowser(run) {
  const lockPath = await acquireLock();
  let browser;
  let runTimeout;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: chromePath,
      // Prefer the installed GPU. This machine has a working NVIDIA/ANGLE D3D11 path;
      // do not force SwiftShader unless a specific GPU-less environment requires it.
      args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle'],
      timeout: 20_000,
    });
    const timedRun = new Promise((_, reject) => {
      runTimeout = setTimeout(
        () =>
          reject(
            new Error(`Gear Preview browser run exceeded ${maxBrowserRunMs}ms`),
          ),
        maxBrowserRunMs,
      );
    });
    return await Promise.race([run(browser), timedRun]);
  } finally {
    clearTimeout(runTimeout);
    await browser?.close().catch(() => {});
    try {
      const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      if (lock.pid === process.pid) fs.unlinkSync(lockPath);
    } catch {
      /* A failed launch should not leave a persistent lock behind. */
    }
  }
}

module.exports = { withGearPreviewBrowser };
