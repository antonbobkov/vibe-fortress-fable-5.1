/** The `settings` object store entry of persistence.md (T-M7-07). */
import type { DisplayMode } from '@render/map-view';
import type { StorageAdapter } from '@platform/storage';
import type { KeyOverride } from '@ui/keymap';
import { readSettings, type UserSettings } from '@ui/settings';

export interface StoredSettings {
  readonly preferences: UserSettings;
  /**
   * The rebindings: `{ binding, spec }` entries. An entry written by an earlier version is
   * `{ index, spec }`; it is kept as it was read, and `Keymap.loadOverrides` reads both.
   */
  readonly keymapOverrides: readonly unknown[];
}

export class SettingsStore {
  constructor(private readonly storage: StorageAdapter) {}

  async load(): Promise<StoredSettings | null> {
    const raw = await this.storage.get<Partial<StoredSettings>>('settings', 'settings');
    if (!raw) return null;
    return {
      preferences: readSettings(raw.preferences),
      keymapOverrides: Array.isArray(raw.keymapOverrides) ? raw.keymapOverrides : [],
    };
  }

  save(preferences: UserSettings, keymapOverrides: readonly KeyOverride[]): Promise<void> {
    return this.storage.put('settings', 'settings', {
      preferences: { ...preferences },
      keymapOverrides: keymapOverrides.map((entry) => ({ binding: entry.binding, spec: { ...entry.spec } })),
    } satisfies StoredSettings);
  }
}

/**
 * The display a launch starts in whatever the store says; undefined for the store's. `query`: a test build's, which
 * starts in glyph mode, with `?display=graphics` in graphics mode, and with `?display=settings` as a release build does;
 * null in a release build.
 */
export function launchDisplay(query: URLSearchParams | null): DisplayMode | undefined {
  const asked = query?.get('display');
  return query === null || asked === 'settings' ? undefined : asked === 'graphics' ? 'graphics' : 'glyphs';
}
