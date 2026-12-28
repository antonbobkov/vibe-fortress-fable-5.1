/**
 * The outdoors' light on the graphical map (23 § Graphical mode › The cut, Lighting). Glyph mode
 * keeps step 9's whole lighting steps (the scene's `lighting`); the graphical map has a few **steady
 * lights** and passes from one to another evenly.
 *
 * - **A steady light** ({@link SkyLight}) is how many lighting steps (`DIM_FACTOR` each) the outdoor
 *   tiles are darkened by, and whether the sky is the night's: a clear day none, a gloomy day
 *   {@link ISO_GLOOM_STEPS} (half a step overcast or in rain, a whole one in a storm, so a storm's
 *   flash reads against a dark sky), the night one step, two under a storm, and fog a step more. It is
 *   a key of the cached static layers: a layer is drawn in a steady light or not at all.
 * - **Dusk and dawn** ({@link skyNow}) are the passage between the day's light and the night's, over
 *   {@link ISO_TWILIGHT_HOURS} game hours round 06's sunset and sunrise. The view is drawn in both
 *   lights and the one it goes to is laid over the other at a growing share (`DrawList.over`), so the
 *   whole picture changes at once, by less than a shade a frame, and nothing is built as it does. With
 *   Reduced motion the light keeps the day's until sunset and the night's until sunrise.
 * - **What is shown** ({@link LightShown}) follows that: it begins a passage only once the view is
 *   built in the light it goes to, or has waited {@link ISO_LIGHT_WAIT_MS} for it, and moves no faster than one passage in {@link ISO_LIGHT_SHIFT_MS},
 *   which is also how a change of the weather (a sky clouding over, fog) comes.
 */

import { TICKS_PER_HOUR } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import { DIM_FACTOR, ISO_GLOOM_STEPS, ISO_LIGHT_PARTS, ISO_TWILIGHT_AFTER, ISO_TWILIGHT_AHEAD_HOURS, ISO_TWILIGHT_HOURS, ISO_LIGHT_EASE_MS, ISO_LIGHT_SHIFT_MS, ISO_LIGHT_WAIT_MS } from '../constants';

/** The weather reader's part the light reads (06 § Interfaces). */
interface DaylightReader {
  daylightHours(): readonly [number, number];
}

/** A steady light, as one number (a part of the layers' key): its lighting steps in parts, and the night's sky as the lowest bit. */
export type SkyLight = number;

export const skyLight = (steps: number, night: boolean): SkyLight => Math.round(steps * ISO_LIGHT_PARTS) * 2 + (night ? 1 : 0);

/** The lighting steps a steady light darkens the outdoors by. */
export const stepsOf = (light: SkyLight): number => (light >> 1) / ISO_LIGHT_PARTS;

/** Whether a steady light has the night's sky. */
export const nightOf = (light: SkyLight): boolean => (light & 1) === 1;

/** The light the clock and the weather ask for: `t` (0 … 1) of the way from one steady light to another; the light a passage soon to begin goes to. */
export interface SkyNow {
  readonly from: SkyLight;
  readonly to: SkyLight;
  readonly t: number;
  readonly coming: SkyLight | null;
}

/** A passage's hours: how far (0 … 1) the hour `h` is into the `span` hours of which `before` lie before `at`; below 0 before them, past 1 after. */
const into = (h: number, at: number, before: number, span: number): number => (h - (at - before)) / span;

/** Eased at both ends, so a passage has no moment it begins or stops. */
const eased = (t: number): number => t * t * (3 - 2 * t);

/** The outdoors' light by 06's hours and weather: steady by day and by night, part way through dusk and dawn. */
export function skyNow(readers: ReaderSet, daylight: boolean, weather: string | null, reducedMotion: boolean): SkyNow {
  const fog = weather === 'fog' ? 1 : 0;
  const day = skyLight(((weather === null ? undefined : ISO_GLOOM_STEPS[weather]) ?? 0) + fog, false);
  const night = skyLight((weather === 'storm' ? 2 : 1) + fog, true);
  const now = daylight ? day : night;
  const steady: SkyNow = { from: now, to: now, t: 0, coming: null };
  if (reducedMotion || !readers.has('06')) return steady;
  const [rise, set] = readers.of<DaylightReader>('06').daylightHours();
  const span = ISO_TWILIGHT_HOURS;
  const after = span * ISO_TWILIGHT_AFTER;
  const cal = readers.calendar;
  const h = cal.hour + (cal.tick % TICKS_PER_HOUR) / TICKS_PER_HOUR;
  // Dusk, most of it before sunset; dawn is its mirror, most of it after sunrise. A flag against the hours (06 sets it at its
  // weather tick, an hour late at most) is dusk's or dawn's own part; before sunset or sunrise it is what the picture was asked for.
  const dusk = into(h, set, span - after, span);
  if (dusk > 0 && dusk < 1 && (daylight || cal.hour >= set)) return { from: day, to: night, t: eased(dusk), coming: night };
  const dawn = into(h, rise, after, span);
  if (dawn > 0 && dawn < 1 && (!daylight || cal.hour >= rise)) return { from: night, to: day, t: eased(dawn), coming: day };
  const soon = ISO_TWILIGHT_AHEAD_HOURS / span;
  return { ...steady, coming: daylight && dusk <= 0 && dusk > -soon ? night : !daylight && dawn <= 0 && dawn > -soon ? day : null };
}

/**
 * The share at which a picture in the light `to` is laid over the same in the light `from` for the
 * outdoors to be `t` of the way in lighting steps between them: a pixel is a colour times
 * `DIM_FACTOR ^ steps`, so the blend of the two is that colour at the steps between, whatever it is,
 * and one the light does not darken (the underground, a glow, a mark) is the same in both.
 */
export function shareOf(from: SkyLight, to: SkyLight, t: number): number {
  const d = stepsOf(to) - stepsOf(from);
  return d === 0 ? t : (1 - DIM_FACTOR ** (d * t)) / (1 - DIM_FACTOR ** d);
}

/** The light a renderer shows: a steady one, or on its way `t` of the way to another. */
export class LightShown {
  /** The light shown, and the one it is on its way to (null: none); a passage not begun yet has `t` 0. */
  from: SkyLight | null = null;
  to: SkyLight | null = null;
  t = 0;
  /** How long the passage has waited to begin, ms. */
  waited = 0;
  /** The time of the last frame, ms, and how long before it the one before was. */
  private at = 0;
  private frame = 0;

  /** Forget it: the next frame shows the light asked for at once. */
  reset(): void {
    this.from = null;
    this.to = null;
    this.t = 0;
  }

  /** The passage a frame draws or gets ready for; `atOnce` (or the first frame) shows what is asked for as it is. */
  aim(sky: SkyNow, atOnce: boolean): void {
    if (atOnce || this.from === null) {
      const passing = sky.t > 0 && sky.to !== sky.from;
      this.from = sky.from;
      this.to = passing ? sky.to : null;
      this.t = passing ? sky.t : 0;
      return;
    }
    if (this.to !== null) {
      const want = this.want(sky);
      if (this.t >= 1 && want >= 1) {
        this.from = this.to;
        this.to = null;
        this.t = 0;
      } else if (this.t <= 0 && this.to !== (sky.t > 0 ? sky.to : sky.from)) this.to = null;
    }
    if (this.to === null) {
      const next = sky.t > 0 ? sky.to : sky.from;
      if (next !== this.from) this.to = next;
    }
  }

  /** How far the light asked for is along the passage shown: one that ends elsewhere is finished first, or gone back on when it began there. */
  private want(sky: SkyNow): number {
    if (sky.t > 0 && this.to === sky.to) return sky.t;
    if (this.to === sky.from) return 1;
    return this.from === sky.from || this.from === sky.to ? 0 : 1;
  }

  /** The passage moved on by the frame's time toward what is asked for (`ms`, the presentation's clock); one whose view is not `ready` does not begin. */
  advance(sky: SkyNow, ms: number, ready: boolean): void {
    const dt = Math.max(0, ms - this.at);
    this.at = ms;
    this.frame = dt;
    this.waited = this.to === null || this.t > 0 ? 0 : this.waited + Math.min(dt, ISO_LIGHT_EASE_MS);
    if (this.to === null || (!ready && this.waited < ISO_LIGHT_WAIT_MS)) return;
    const want = this.want(sky);
    const most = dt / ISO_LIGHT_SHIFT_MS;
    this.t = Math.max(0, Math.min(1, this.t + Math.max(-most, Math.min(most, want - this.t))));
  }

  /** The ms of a frame to be spent on making the light waited for ready: `ease` for each 60th of a second a frame takes, and `most` at most, or once it has waited long. */
  spare(ease: number, most: number): number {
    return this.waited >= ISO_LIGHT_EASE_MS ? most : Math.max(ease, Math.min(most, (ease * this.frame * 60) / 1000));
  }

  /** Whether it shows the light asked for. */
  settled(sky: SkyNow): boolean {
    return this.to === null ? sky.t === 0 && this.from === sky.from : this.t === this.want(sky) && this.t < 1;
  }
}
