/**
 * Entry point.
 *
 * `01-architecture/simulation-core.md` § Startup sequence: the font, then `launch.ts`, which shows the main menu and
 * brings the game up behind it. What this file and the front import is the page's first load, and is kept small
 * (`scripts/build-check.mjs`); a failure is reported where a player can see it.
 */

import { launch } from '@app/launch';
import { CELL_PX_ZOOM_1 } from '@core/constants';
import { BUNDLED_FONT_FAMILY } from '@render/constants';
import './style.css';

async function start(): Promise<void> {
  const fonts = await document.fonts.load(`${CELL_PX_ZOOM_1}px ${BUNDLED_FONT_FAMILY}`);
  if (fonts.length === 0) throw new Error('Bundled font did not load');
  await launch();
}

void start().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  // The canvas is not up, so this is the only place left to say it.
  document.body.innerHTML = '<div style="color:#FF5555;font:14px monospace;padding:16px"><pre></pre><button type="button">Load the page again</button></div>';
  (document.querySelector('pre') as HTMLElement).textContent = `Deepholm failed to start: ${message}`;
  (document.querySelector('button') as HTMLElement).addEventListener('click', () => window.location.reload());
});
