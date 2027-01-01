/**
 * The parts of the page that come after its first (`01-architecture/architecture-overview.md` § The parts of the page):
 * the game itself, graphics mode's art, the raids' pages. Every one is fetched through {@link loadPart}, so that all
 * fail the same way: tried again, and then with a word for why and what to do.
 *
 * The site replaces every file at a release, and the old ones are gone. A page opened before it that asks for a part
 * after it asks for a file that is no more: only loading the page again helps, and the player has to be told.
 */

import { releaseOfPage } from './release';

/** Why a part did not come: no line; the site has a newer release than this page; or neither, and it cannot be told. */
export type Trouble = 'offline' | 'newer' | 'broken';

export class PartError extends Error {
  override readonly name = 'PartError';
  constructor(readonly trouble: Trouble, readonly why: string) {
    super(`a part of the game did not come (${trouble}): ${why}`);
  }
}

/** The waits before a part is asked for again, ms. */
export const PART_RETRY_MS: readonly number[] = [300, 1500];
/** So long the site has to answer when it is asked for its page, ms. */
const PAGE_ANSWER_MS = 5000;

/** What tells the troubles apart: this page's own script, and the page as the site has it now. */
export interface PageNow {
  /** The file name of the script this page was started by. */
  readonly script: string;
  /** The page's text as the site gives it now; it rejects when the site cannot be reached. */
  read(): Promise<string>;
  wait(ms: number): Promise<void>;
}

const browserPage = (): PageNow => ({
  script: new URL(document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? 'file:///').pathname.split('/').pop() ?? '',
  read: async () => {
    const answer = await fetch(window.location.pathname, { cache: 'no-store', signal: AbortSignal.timeout(PAGE_ANSWER_MS) });
    if (!answer.ok) throw new Error(`${answer.status}`);
    return answer.text();
  },
  wait: (ms) => new Promise((done) => { setTimeout(done, ms); }),
});

/** The release the site has now (`release.ts`), or null when it cannot be reached or names none. */
export async function siteRelease(page: Pick<PageNow, 'read'> = browserPage()): Promise<number | null> {
  try {
    return releaseOfPage(await page.read());
  } catch {
    return null;
  }
}

/** Whether the site can be reached, and has this page's release still. */
export async function troubleNow(page: PageNow = browserPage()): Promise<Trouble> {
  try {
    return (await page.read()).includes(page.script) ? 'broken' : 'newer';
  } catch {
    return 'offline';
  }
}

let names = 0;

/**
 * Another name for the script an import could not fetch, from the browser's message, or null when it names none.
 * Chromium and Safari keep a script that did not come as failed for as long as the page is open: asked for by the same
 * name it fails at once, though the line is back. The site gives the same file whatever follows the `?`.
 */
export function anotherName(message: string): string | null {
  const url = /https?:\/\/[^\s?"“”]+\.js/.exec(message)?.[0];
  return url === undefined ? null : `${url}?${(names += 1)}`;
}

/** The address of the script that `load` imports, as the built page has it written; Safari's message names none. */
export function addressIn(load: () => unknown, base: string): string {
  const file = /import\(\s*["'`](\.\/[^"'`]+\.js)["'`]/.exec(load.toString())?.[1];
  return file === undefined ? '' : new URL(file, base).href;
}

/**
 * Fetch a part: `load` is its `import()`, and `from` imports a script by its address. Asked for again after a moment,
 * twice (`base`: where the page's scripts are); then it rejects with a {@link PartError}.
 */
export async function loadPart<T>(load: () => Promise<T>, page?: PageNow, from = (url: string): Promise<unknown> => import(/* @vite-ignore */ url), base = import.meta.url): Promise<T> {
  let renamed: string | null = null;
  for (let tries = 0; ; tries += 1) {
    try {
      return await (renamed === null ? load() : (from(renamed) as Promise<T>));
    } catch (error) {
      renamed = anotherName(error instanceof Error ? error.message : String(error)) ?? anotherName(addressIn(load, base));
      const at = page ?? browserPage();
      const trouble = await troubleNow(at);
      const wait = PART_RETRY_MS[tries];
      if (trouble === 'newer' || wait === undefined) throw new PartError(trouble, error instanceof Error ? error.message : String(error));
      await at.wait(wait);
    }
  }
}
