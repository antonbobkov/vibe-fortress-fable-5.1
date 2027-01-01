/**
 * Which release of the game this page is (`04-implementation/save-format.md` § Releases): a number that goes up with every
 * release of the site, the unix seconds of the last change of `src/` on master. The site's build is given it
 * (`vite.config.ts`); any other build, and the tests, have none.
 */

declare const __RELEASE__: number | null | undefined;

/** This page's release, or null for a build that is not the site's. */
export const RELEASE: number | null = typeof __RELEASE__ === 'number' ? __RELEASE__ : null;

/** Whether `release`, a save's or the site's, is later than the page's `own`. Where one of them has no number it is not. */
export function isLater(release: unknown, own: number | null): boolean {
  return own !== null && typeof release === 'number' && release > own;
}

/** The release that a page of the site names in its text (`<meta name="release">`), or null when it names none. */
export function releaseOfPage(html: string): number | null {
  const named = /<meta name="release" content="(\d+)"/.exec(html);
  return named === null ? null : Number(named[1]);
}

/** A page looks so often whether the site has a newer release, ms. */
export const RELEASE_ASK_MS = 60 * 60_000;
/** After it has told of one, a page tells of a still newer one so much later, ms (a day): releases may come many times a day. */
export const RELEASE_TOLD_MS = 24 * RELEASE_ASK_MS;
/** Where the moment is a bad one, it is looked for a better one so much later, ms. */
export const RELEASE_WAIT_MS = 5000;

/** Asks the site for its release now and then, and says of a newer one that it is out, at most once a day. */
export class ReleaseWatch {
  private next: number | null = null;
  private asking = false;
  /** The newest release heard of. */
  private known: number | null;
  /** It has not been told yet. */
  private news = false;

  /** `ask` gives the site's release, or null when it cannot be told. */
  constructor(private readonly own: number | null, private readonly ask: () => Promise<number | null>) {
    this.known = own;
  }

  /** Once a frame. Whether to tell now of a newer release; `good` is whether the moment is one to ask and to tell. */
  look(nowMs: number, good: () => boolean): boolean {
    if (this.own === null || this.asking) return false;
    if (this.next === null) this.next = nowMs + RELEASE_ASK_MS;
    if (nowMs < this.next) return false;
    if (!good()) {
      this.next = nowMs + RELEASE_WAIT_MS;
      return false;
    }
    if (this.news) {
      this.news = false;
      this.next = nowMs + RELEASE_TOLD_MS;
      return true;
    }
    this.asking = true;
    void this.ask().catch(() => null).then((site) => {
      this.asking = false;
      if (isLater(site, this.known)) {
        this.known = site;
        this.news = true;
      } else this.next = nowMs + RELEASE_ASK_MS;
    });
    return false;
  }
}
