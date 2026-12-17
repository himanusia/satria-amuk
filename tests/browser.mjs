// Shared Playwright launcher. Uses the Chromium build already cached on this machine.
import { chromium } from 'playwright';
import os from 'node:os';
import path from 'node:path';

export const CHROME = path.join(
  os.homedir(),
  'Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
);

export async function launch(extra = {}) {
  return chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
    ...extra,
  });
}
