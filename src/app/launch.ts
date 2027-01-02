/**
 * The launch of the page (`01-architecture/architecture-overview.md` § The parts of the page): the front with the main
 * menu or the intro at once, the game fetched and set up behind it, and then the game in its place.
 */

import { createStorage } from '@platform/storage';
import { domCanvasFactory, type CanvasLike } from '@platform/canvas';
import { isMac } from '@platform/browser';
import { InputSource, swallowedByDefault, type EventTargetLike } from '@platform/input';
import { prefersReducedMotion } from '@platform/motion';
import { firstContent } from '@content/first';
import { DEFAULT_USER_SETTINGS } from '@ui/settings';
import { Front } from './front';
import { loadGraphics } from './graphics-slot';
import { loadPart, PartError, troubleNow, type Trouble } from './parts';
import { newestPlayable, SaveManager } from './save-manager';
import { launchDisplay, SettingsStore } from './settings-store';
import { inSlices, type Pace, pause, seen, sliceMs } from './slices';

/** After so long the menu says that the game is taking long to come, ms. */
const SLOW_MS = 15_000;
/** A game that did not come is asked for again after so long, ms. */
const AGAIN_MS = 5000;

/** The newest save's line; a store that cannot be read has none, and the game says why when one is opened. */
async function newestLine(saves: SaveManager): Promise<{ fortress: string; year: number } | null> {
  try {
    const save = newestPlayable(await saves.list());
    return save === null ? null : { fortress: save.header.fortress, year: save.header.calendar.year };
  } catch {
    return null;
  }
}

export async function launch(): Promise<void> {
  const under = document.getElementById('screen');
  if (under === null) throw new Error('no canvas element');
  const testBuild = import.meta.env.MODE === 'test';
  const query = new URLSearchParams(window.location.search);
  const storage = createStorage();
  const store = new SettingsStore(storage);
  const stored = await store.load();
  const preferences = stored?.preferences ?? { ...DEFAULT_USER_SETTINGS, reducedMotion: prefersReducedMotion() };
  const display = launchDisplay(testBuild ? query : null) ?? preferences.display;
  // `?playground`, and a test build's `?start=` and `?intro=on`, open something of the game's at once.
  const straight = query.has('playground') || (testBuild && (query.has('start') || query.get('intro') === 'on'));

  const canvas = document.createElement('canvas');
  canvas.id = 'front';
  document.body.append(canvas);
  const front = new Front({
    canvas: canvas as unknown as CanvasLike,
    createCanvas: domCanvasFactory(document),
    width: window.innerWidth,
    height: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio || 1,
    registry: firstContent(),
    settings: { ...preferences, display },
    keymapOverrides: stored?.keymapOverrides ?? [],
    newest: await newestLine(new SaveManager(storage)),
    straight,
    reload: () => void again(),
  });
  let stale = true;
  const again = async (): Promise<void> => {
    // Without a line the page itself would be gone.
    if ((await troubleNow()) === 'offline') { front.trouble('offline'); stale = true; } else window.location.reload();
  };

  const { intro, introSeen } = preferences;
  if (!testBuild && !straight && (intro === 'always' || (intro === 'first time' && !introSeen))) {
    front.playIntro();
    if (!introSeen) await store.save({ ...preferences, introSeen: true }, front.keymap.overrides()).catch(() => {});
  }

  const input = new InputSource(window as unknown as EventTargetLike, canvas as unknown as EventTargetLike, {
    onKey: (key) => { front.key(key); stale = true; },
    onPointerDown: (p) => { front.pointerDown(p); stale = true; },
    onPointerMove: (p) => { front.pointerMove(p); stale = true; },
    onPointerUp: (p) => { front.pointerUp(p); stale = true; },
  }, {
    toLocal: (x, y) => { const rect = canvas.getBoundingClientRect(); return { x: x - rect.left, y: y - rect.top }; },
    swallow: (key) => swallowedByDefault(key) || ((key.ctrl || /^F\d{1,2}$/.test(key.key)) && front.keymap.binds(key)),
    mac: isMac(),
  });
  input.attach();
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('mouseleave', () => { front.pointerLeave(); stale = true; });
  const fit = (): void => { front.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1); stale = true; };
  window.addEventListener('resize', fit);
  let over = false;
  const frame = (): void => {
    if (over) return;
    if (stale || front.moving) { stale = false; front.render(); }
    requestAnimationFrame(frame);
  };
  frame();

  const say = (why: Trouble | 'slow' | null): void => { front.trouble(why); stale = true; };
  const theGame = async (): Promise<typeof import('./game')> => {
    let gone = false;
    for (;;) {
      const slow = setTimeout(() => say('slow'), SLOW_MS);
      try {
        const part = await loadPart(() => import('./game'));
        say(null);
        return part;
      } catch (error) {
        const why = error instanceof PartError ? error.trouble : 'broken';
        say(why);
        // The file is gone for good: only the page can be loaded again.
        if (why === 'newer') await new Promise(() => {});
        // The line is back and still it does not come: the browser holds on to a script that failed without it. There is nothing here to lose.
        if (gone && why === 'broken') { window.location.reload(); await new Promise(() => {}); }
        gone = why === 'offline';
      } finally {
        clearTimeout(slow);
      }
      await Promise.race([pause(AGAIN_MS), new Promise((done) => { window.addEventListener('online', done, { once: true }); })]);
    }
  };
  const slice = (): number => sliceMs(front.chosen !== null);
  // The art's code comes beside the game, not after it, and pictures are drawn between the menu's frames for as long as
  // the game is on its way: none is waited for, the game draws what it wants when it wants it. Whether it came, the game asks.
  let come = false;
  const art = async (): Promise<void> => {
    if (display !== 'graphics') return;
    try {
      const { art: sheet } = await loadGraphics();
      if (!straight) await inSlices((function* () { for (const step of sheet.rest()) { if (come) return; yield step; } })(), { sliceMs: slice, rest: () => pause(0) });
    } catch { /* The game says that it cannot. */ }
  };
  const drawn = art();
  const { boot } = await theGame();
  come = true;
  await drawn;
  // The rest is set up in slices too, though some are longer: not while the intro plays, and after what was just
  // drawn has been seen. What opens at once has no menu to keep moving.
  const pace: Pace = { sliceMs: slice, rest: async () => { do { await front.quiet(); await pause(0); } while (front.moving); } };
  if (!straight) { await seen(); await pace.rest(); }
  const game = await boot({ storage, ...(straight ? {} : { front, pace }) });
  over = true;
  input.dispose();
  window.removeEventListener('resize', fit);
  canvas.remove();
  if (!straight) game.goOnFrom(front);
}
