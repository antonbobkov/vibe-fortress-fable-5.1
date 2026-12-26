/** For tuning: `RAID_PERILS`, a JSON of what is other than in `GROUND_PERILS` (27 § The fight, *What the place has for them*), as `{"roof":{"every":60}}`. */
import { GROUND_PERILS } from '@systems/sorties/fight';

export function tunePerils(): void {
  const other = JSON.parse(process.env['RAID_PERILS'] ?? '{}') as Record<string, Record<string, unknown>>;
  for (const [name, some] of Object.entries(other)) {
    const row = GROUND_PERILS[name as keyof typeof GROUND_PERILS] as Record<string, unknown>;
    for (const [key, value] of Object.entries(some)) row[key] = typeof value === 'object' ? { ...(row[key] as object), ...value } : value;
  }
}
