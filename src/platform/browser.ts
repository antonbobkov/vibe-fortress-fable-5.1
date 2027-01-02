/**
 * Which browser and system the page is in, where the game does something else there: the keys of a Mac
 * (`02-systems/24-ui-and-input.md` § Input model), and how long a browser keeps the saves (`storage.ts`).
 */

/** What is read of `navigator`. */
export interface NavigatorLike {
  readonly userAgent: string;
  readonly platform?: string;
  readonly vendor?: string;
}

const here = (): NavigatorLike | null => (typeof navigator === 'undefined' ? null : navigator);

export const isMac = (at = here()): boolean => at !== null && /^Mac/.test(at.platform ?? '');

/** Safari itself: every browser on an iPhone has its engine, and their own names stand in their `userAgent`. */
export const isSafari = (at = here()): boolean =>
  at !== null && /^Apple/.test(at.vendor ?? '') && /\((?:Macintosh|iPhone|iPad)\b.* Version\/[\d.]+ .*Safari\//.test(at.userAgent) && !/(?:CriOS|FxiOS|EdgiOS)\//.test(at.userAgent);

/** Chrome, Edge and the others of Chrome's engine. */
export const isChromium = (at = here()): boolean => at !== null && / Chrome\/\d/.test(at.userAgent);
