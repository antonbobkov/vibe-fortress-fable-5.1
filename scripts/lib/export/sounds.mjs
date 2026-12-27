// docs/03-content/sounds.md -> sounds.

import { join } from 'node:path';
import { CONTENT_DIR, asObjects, findTable, id, int, isBlank, plain, readTables, ticked } from '../md-tables.mjs';

/** A decimal cell (`0.9`, `2.5`). */
function decimal(cell) {
  const value = Number(plain(cell));
  if (!Number.isFinite(value)) throw new Error(`sounds.md: "${cell}" is not a number`);
  return value;
}

export function exportSounds() {
  const table = findTable(readTables(join(CONTENT_DIR, 'sounds.md')), 'Recipes', 'Plays on');
  return asObjects(table).map((row) => ({
    id: id(row.id),
    name: plain(row.name),
    plays: ticked(row['Plays on']),
    cadenceMs: int(row['Cadence (ms)']),
    gapMs: int(row['Gap (ms)']),
    levelPercent: int(row['Level (%)']),
    toneHz: int(row['Tone (Hz)']),
    partials: isBlank(row.Partials) ? [] : plain(row.Partials).split(' ').map(Number),
    tonePercent: int(row['Tone (%)']),
    toneDecayMs: int(row['Tone decay (ms)']),
    glidePercent: int(row['Glide (%)']),
    thudHz: int(row['Thud (Hz)']),
    thudPercent: int(row['Thud (%)']),
    thudDecayMs: int(row['Thud decay (ms)']),
    noiseHz: int(row['Noise (Hz)']),
    noiseQ: decimal(row['Noise Q']),
    noisePercent: int(row['Noise (%)']),
    noiseDecayMs: int(row['Noise decay (ms)']),
    hits: int(row.Hits),
    hitGapMs: int(row['Hit gap (ms)']),
    varyPercent: int(row['Vary (%)']),
    ...(isBlank(row['Attack (ms)']) ? {} : { attackMs: int(row['Attack (ms)']) }),
    ...(isBlank(row.Steps) ? {} : { steps: plain(row.Steps).split(' ').map(Number) }),
  }));
}
