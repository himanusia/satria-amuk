// Shared Playwright launcher. Uses Playwright's bundled Chromium.
// Install it once with: npx playwright install chromium
// Optional override: PLAYWRIGHT_CHROMIUM_EXECUTABLE=/path/to/chrome
import { chromium } from 'playwright';

export async function launch(extra = {}) {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;
  return chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
    ...extra,
  });
}
