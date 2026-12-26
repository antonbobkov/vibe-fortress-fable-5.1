/**
 * The outdoors' light on the graphical map (23 § Graphical mode › The cut, Lighting): how many
 * lighting steps (`DIM_FACTOR` each) the outdoor tiles are darkened by this frame. Glyph mode keeps
 * step 9's whole steps (the scene's `lighting`); the graphical map steps its light in parts:
 *
 * - **Night** darkens the outdoors one step, two under a storm, as step 9 does.
 * - **A gloomy day** darkens it by {@link ISO_GLOOM_STEPS}: half a step overcast or in rain, a whole
 *   step in a storm, so a storm's flash reads against a dark sky.
 * - **Dusk and dawn**: over the last game hour before 06's sunset the light falls from the day's to
 *   the night's, and over the first hour after sunrise it rises back, in parts of a step
 *   ({@link ISO_LIGHT_PARTS}), so the evening comes in a few small changes and not in one frame.
 *   With Reduced motion the light keeps the day's until dusk and the night's until dawn.
 *
 * The answer is a whole number of parts, so each part is a key of the cached static layers (built
 * again over the next frames, the older ones standing in, as after any lighting step) and not a
 * new picture every frame.
 */

import { TICKS_PER_HOUR } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import { ISO_GLOOM_STEPS, ISO_LIGHT_PARTS } from '../constants';

/** The weather reader's part the light reads (06 § Interfaces). */
interface DaylightReader {
  daylightHours(): readonly [number, number];
  /** The hours dusk and dawn take, for a picture whose hours pass quicker than the hall's (a tale's film); 1 without it. */
  twilightHours?(): number;
}

/**
 * How far into dusk the frame is, 0 (the day's light) to 1 (the night's): the share of the last
 * hour before sunset gone, or of the first hour after sunrise still to go (hours, where the reader says so). 0 at night, by full day,
 * without 06 and with Reduced motion.
 */
export function twilight(readers: ReaderSet, daylight: boolean, reducedMotion: boolean): number {
  if (!daylight || reducedMotion || !readers.has('06')) return 0;
  const weather = readers.of<DaylightReader>('06');
  const [rise, set] = weather.daylightHours();
  const span = weather.twilightHours?.() ?? 1;
  const cal = readers.calendar;
  const into = (cal.tick % TICKS_PER_HOUR) / TICKS_PER_HOUR;
  if (cal.hour >= set - span && cal.hour < set) return (cal.hour - (set - span) + into) / span;
  // 06 sets the daylight at its weather tick: an hour past sunset still flagged day is dusk itself.
  if (cal.hour === set) return 1;
  if (cal.hour >= rise && cal.hour < rise + span) return 1 - (cal.hour - rise + into) / span;
  return 0;
}

/**
 * The outdoors' lighting steps this frame, night and gloom (fog's step is apart): a whole number of
 * `1 / ISO_LIGHT_PARTS` steps.
 */
export function outdoorSteps(readers: ReaderSet, daylight: boolean, weather: string | null, reducedMotion: boolean): number {
  const night = weather === 'storm' ? 2 : 1;
  if (!daylight) return night;
  const day = (weather === null ? undefined : ISO_GLOOM_STEPS[weather]) ?? 0;
  const t = twilight(readers, daylight, reducedMotion);
  return Math.round((day + (night - day) * t) * ISO_LIGHT_PARTS) / ISO_LIGHT_PARTS;
}
