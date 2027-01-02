/**
 * What ends with a file's process when it has one of its own, and must be ended by hand in a shared one
 * (docs/process/testing-strategy.md § Shared processes): a game left running by a test would go on drawing its frames
 * and answering keys through every file after it. Vitest makes the jsdom page once a process, not once a file.
 */
type Listen = (type: string, listener: unknown, options?: unknown) => void;
interface Target {
  addEventListener: Listen;
  removeEventListener: Listen;
}
type Start = (...args: unknown[]) => unknown;

const TIMERS = [
  ['setTimeout', 'clearTimeout'],
  ['setInterval', 'clearInterval'],
  ['setImmediate', 'clearImmediate'],
  ['requestAnimationFrame', 'cancelAnimationFrame'],
] as const;

/** From now on remember the timers started and the listeners put on the page; the function returned ends them all and empties the page. */
export function watchLeftovers(): () => void {
  const scope = globalThis as unknown as Record<string, unknown>;
  const ends: (() => void)[] = [];
  for (const [start, stop] of TIMERS) {
    const begin = scope[start] as Start | undefined;
    const end = scope[stop] as Start | undefined;
    if (begin === undefined || end === undefined) continue;
    const begun = new Set<unknown>();
    // `util.promisify(setTimeout)` and the like live on the function itself.
    const watched = Object.defineProperties((...args: unknown[]): unknown => {
      const id = begin(...args);
      begun.add(id);
      return id;
    }, Object.getOwnPropertyDescriptors(begin));
    scope[start] = watched;
    ends.push(() => {
      for (const id of begun) end(id);
      scope[start] = begin;
    });
  }
  const page = (scope['document'] ?? null) as (Document & Target) | null;
  if (page !== null) {
    for (const target of [scope as unknown as Target, page]) {
      const inherited = !Object.hasOwn(target, 'addEventListener');
      const add = target.addEventListener;
      const added: Parameters<Listen>[] = [];
      target.addEventListener = (...args) => {
        added.push(args);
        add.apply(target, args);
      };
      ends.push(() => {
        for (const args of added) target.removeEventListener(...args);
        if (inherited) delete (target as Partial<Target>).addEventListener;
        else target.addEventListener = add;
      });
    }
    const { title } = page;
    const html = page.documentElement;
    ends.push(() => {
      page.head.replaceChildren();
      page.body.replaceChildren();
      for (const el of [html, page.head, page.body]) for (const name of el.getAttributeNames()) el.removeAttribute(name);
      page.title = title;
      page.head.replaceChildren();
      localStorage.clear();
      sessionStorage.clear();
    });
  }
  return () => {
    for (const end of ends) end();
  };
}
