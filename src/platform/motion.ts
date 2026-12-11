/**
 * The system's motion preference (24 § Accessibility and comfort): the default of the Reduced
 * motion setting is the browser's `prefers-reduced-motion`.
 */

/** The system's `prefers-reduced-motion: reduce`, false where the platform has no `matchMedia`. */
export function prefersReducedMotion(): boolean {
  const host = globalThis as { matchMedia?: (query: string) => { matches: boolean } };
  return typeof host.matchMedia === 'function' && host.matchMedia('(prefers-reduced-motion: reduce)').matches === true;
}
