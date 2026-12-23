/**
 * T-1410: `threat-schedules.md` § Thieves gives the peril-4 party "1–2": a thief's size follows the
 * schedule formula, and the peril-4 row's perRenown brings a pair from renown 50. At peril 3 a thief
 * always comes alone. (A `twilight_pass` pair is `calculatePartyComposition`'s, unchanged.)
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { calculatePartySize } from '@systems/threats/schedule';

interface Row { kind: string; peril: number; base: number; perRenown: number; max: number }

describe('T-1410 peril-4 thieves come in pairs from renown 50', () => {
  const rows = contentRegistry().derived<readonly Row[]>('threatSchedules');
  const thief = (peril: number): Row => rows.find((r) => r.kind === 'thief' && r.peril === peril)!;
  const size = (peril: number, renown: number): number => {
    const r = thief(peril);
    return calculatePartySize(r.base, r.perRenown, r.max, renown);
  };

  it('peril 4: alone below renown 50, a pair from 50, never more', () => {
    expect(size(4, 0)).toBe(1);
    expect(size(4, 49)).toBe(1);
    expect(size(4, 50)).toBe(2);
    expect(size(4, 500)).toBe(2);
  });

  it('peril 3: alone at any renown', () => {
    expect(size(3, 0)).toBe(1);
    expect(size(3, 500)).toBe(1);
  });
});
