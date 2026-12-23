/** Presentation preferences stored outside fortress saves (24 § State, T-M7-07). */
import type { DisplayMode } from '@render/map-view';
import { DEFAULT_USER_SETTINGS, SETTINGS_COMBAT_LOG_OPTIONS, SETTINGS_DISPLAY_OPTIONS, SETTINGS_GRAPHICS_ZOOM_OPTIONS, SETTINGS_INTRO_OPTIONS, SETTINGS_INTRO_STYLE_OPTIONS, SETTINGS_SNAPSHOT_OPTIONS, SETTINGS_VOLUME_STEP, SETTINGS_WHEEL_UP_OPTIONS, SETTINGS_ZOOM_OPTIONS } from './constants';

export { DEFAULT_USER_SETTINGS } from './constants';
export interface UserSettings {
  autoPauseDanger: boolean;
  autoPauseAlert: boolean;
  hints: boolean;
  colorblind: boolean;
  /** The requested zoom: `auto` or a level of `ZOOM_LEVELS` (23 § Canvas and cells). */
  zoom: number | 'auto';
  /** How the game draws: the glyph grid or the graphical mode (23 § Graphical mode; the display key toggles it). */
  display: DisplayMode;
  edgeScrolling: boolean;
  autosave: boolean;
  snapshotsKept: 2 | 4 | 8;
  combatLog: 'all' | 'hits only' | 'off';
  /** Music on or off (24 § Music; the mute key toggles it). */
  music: boolean;
  /** Music volume, 0 to 100 in steps of {@link SETTINGS_VOLUME_STEP}. */
  musicVolume: number;
  /** Sound effects on or off (24 § Sound effects). */
  sounds: boolean;
  /** Sound effects volume, 0 to 100 in steps of {@link SETTINGS_VOLUME_STEP}. */
  soundVolume: number;
  /** The loudness of every sound, over music, sounds and ambience (26 § The mix), 0 to 100 in steps of {@link SETTINGS_VOLUME_STEP}. */
  masterVolume: number;
  /** Every sound silenced at once (26 § The mix; the mute key toggles it). */
  mute: boolean;
  /** The ambience on or off (26 § Ambience). */
  ambience: boolean;
  /** Ambience volume, 0 to 100 in steps of {@link SETTINGS_VOLUME_STEP}. */
  ambienceVolume: number;
  /** When the intro plays at launch (`menus-and-world.md` § Intro). */
  intro: 'first time' | 'always' | 'off';
  /** Whether the intro has played at a launch; saved, not shown, and kept by Reset to defaults. */
  introSeen: boolean;
  /** Whether the first `New world` has offered the tutorial; saved, not shown, and kept by Reset to defaults. */
  tutorialOffered: boolean;
  /** Which intro plays, at launch and from the main menu (`menus-and-world.md` § Intro). */
  introStyle: 'deep' | 'hall';
  /** The map's designations do not blink (23 § Animation). */
  reducedMotion: boolean;
  /** Where a notch of the wheel up over the map takes the view; the wheel down goes the other way (T-673). */
  wheelUp: 'down a level' | 'up a level';
  /** The graphics mode's zoom: `auto` or a level of `ISO_ZOOM_LEVELS` (23 § Graphical mode › Camera); `Ctrl` + wheel sets it. */
  graphicsZoom: number | 'auto';
  /** The minimap and the level gauge over the map in graphics mode (24 § Graphical interface). */
  minimap: boolean;
  /**
   * The preset of the last embark, which the next embark screen opens with (`embark.md` § Presets
   * menu); '' before the first embark. Saved, not shown, and kept by Reset to defaults.
   */
  embarkPreset: string;
  /**
   * The one-time reset of a stored Interface size of 1.5 to `Auto` (2026-12-19) is done: settings
   * stored before it have no such field, and a 1.5 read from them comes back as `Auto` once. Saved,
   * not shown, and kept by Reset to defaults (`ui-keymap-and-screens.md` § Settings).
   */
  interfaceSizeReset: boolean;
}

/** A stored volume: a step of 0 to 100, or the default. */
function volume(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100 && value % SETTINGS_VOLUME_STEP === 0 ? value : fallback;
}

/** A bad or old store entry falls back field by field, preserving valid preferences. */
export function readSettings(value: unknown): UserSettings {
  const row = value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
  const bool = (key: keyof UserSettings): boolean => typeof row[key] === 'boolean' ? row[key] as boolean : DEFAULT_USER_SETTINGS[key] as boolean;
  return {
    autoPauseDanger: bool('autoPauseDanger'),
    autoPauseAlert: bool('autoPauseAlert'),
    hints: bool('hints'),
    colorblind: bool('colorblind'),
    // Settings stored before the reset had no field for it: a fixed 1.5 there becomes Auto, once.
    zoom: !SETTINGS_ZOOM_OPTIONS.includes(row['zoom'] as typeof SETTINGS_ZOOM_OPTIONS[number]) || (row['zoom'] === 1.5 && row['interfaceSizeReset'] !== true)
      ? DEFAULT_USER_SETTINGS.zoom
      : row['zoom'] as number | 'auto',
    interfaceSizeReset: true,
    display: SETTINGS_DISPLAY_OPTIONS.includes(row['display'] as typeof SETTINGS_DISPLAY_OPTIONS[number]) ? row['display'] as UserSettings['display'] : DEFAULT_USER_SETTINGS.display,
    edgeScrolling: bool('edgeScrolling'),
    autosave: bool('autosave'),
    snapshotsKept: SETTINGS_SNAPSHOT_OPTIONS.includes(row['snapshotsKept'] as typeof SETTINGS_SNAPSHOT_OPTIONS[number]) ? row['snapshotsKept'] as 2 | 4 | 8 : DEFAULT_USER_SETTINGS.snapshotsKept,
    combatLog: SETTINGS_COMBAT_LOG_OPTIONS.includes(row['combatLog'] as typeof SETTINGS_COMBAT_LOG_OPTIONS[number]) ? row['combatLog'] as UserSettings['combatLog'] : DEFAULT_USER_SETTINGS.combatLog,
    music: bool('music'),
    musicVolume: volume(row['musicVolume'], DEFAULT_USER_SETTINGS.musicVolume),
    sounds: bool('sounds'),
    soundVolume: volume(row['soundVolume'], DEFAULT_USER_SETTINGS.soundVolume),
    masterVolume: volume(row['masterVolume'], DEFAULT_USER_SETTINGS.masterVolume),
    mute: bool('mute'),
    ambience: bool('ambience'),
    ambienceVolume: volume(row['ambienceVolume'], DEFAULT_USER_SETTINGS.ambienceVolume),
    intro: SETTINGS_INTRO_OPTIONS.includes(row['intro'] as typeof SETTINGS_INTRO_OPTIONS[number]) ? row['intro'] as UserSettings['intro'] : DEFAULT_USER_SETTINGS.intro,
    introSeen: bool('introSeen'),
    tutorialOffered: bool('tutorialOffered'),
    reducedMotion: bool('reducedMotion'),
    wheelUp: SETTINGS_WHEEL_UP_OPTIONS.includes(row['wheelUp'] as typeof SETTINGS_WHEEL_UP_OPTIONS[number]) ? row['wheelUp'] as UserSettings['wheelUp'] : DEFAULT_USER_SETTINGS.wheelUp,
    graphicsZoom: SETTINGS_GRAPHICS_ZOOM_OPTIONS.includes(row['graphicsZoom'] as number | 'auto') ? row['graphicsZoom'] as number | 'auto' : DEFAULT_USER_SETTINGS.graphicsZoom,
    minimap: bool('minimap'),
    embarkPreset: typeof row['embarkPreset'] === 'string' ? row['embarkPreset'] : DEFAULT_USER_SETTINGS.embarkPreset,
    introStyle: SETTINGS_INTRO_STYLE_OPTIONS.includes(row['introStyle'] as typeof SETTINGS_INTRO_STYLE_OPTIONS[number]) ? row['introStyle'] as UserSettings['introStyle'] : DEFAULT_USER_SETTINGS.introStyle,
  };
}
