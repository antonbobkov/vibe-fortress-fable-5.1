/**
 * T-1703 (play-test 48): the body of a dwarf of the hall reads in Look as one of the hall's dead, not as refuse at 2 ☼:
 * who it was and how it died, what its burial waits for, and, when it has not left, what it wants.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { drawItemView, tileListRows } from '@ui/panels/look';
import { deadRows } from '@ui/panels/look-dead';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

describe('T-1703 a dead dwarf has a card of its own', () => {
  it('says who, how and by whom, the coffin it waits for, and what it wants once it has not left', () => {
    const w = new TestWorld({ seed: 't1703', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 10 * TICKS_PER_DAY });
    const { entities } = w.game.world;
    const runa = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Runa Marblecloak', skills: { masonry: 6 } });
    for (let k = 0; k < 3; k += 1) w.spawnDwarf({ at: w.index(24 + k, 20, Z) });
    expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: runa, title: 'warden' })).toMatchObject({ ok: true });
    entities.add(runa, C.Creature, { ...entities.get(runa, C.Creature)!, sex: 1 });
    w.game.world.emit({ type: 'DamageDealt', defenderId: runa, attackerId: 0, part: 'torso', damageType: 'edge', amount: 14 });
    w.game.world.emit({ type: 'DamageDealt', defenderId: runa, attackerId: 0, part: 'left_arm', damageType: 'edge', amount: 10 });
    w.until(() => entities.with(C.Corpse).length > 0, 2 * TICKS_PER_DAY);
    w.step(2);
    const body = entities.with(C.Corpse)[0] as EntityId;
    const rows = (): string[] => (deadRows({ readers: w.readers, registry: w.game.registry, strings }, body) ?? []).map((r) => r.text);
    expect(rows()[0]).toMatch(/^Was an? [a-z ]+, and the Warden\. Bled to death on Day 11 of Spring, Year 1\.$/);
    expect(rows().slice(1)).toEqual(['Waits for a coffin: [o] makes one, [b] sets it in a tomb [z].']);
    // The whole view: nothing a good would say.
    const s = surface(60, 24);
    drawItemView(s, { col: 0, row: 0, cols: 60, rows: 24 }, w.readers, w.game.registry, strings, body, Z);
    const text = s.lines().join('\n');
    expect(text).toContain('Bled to death');
    for (const word of ['Refuse', '☼', 'Material', 'Owner', 'Flags']) expect(text).not.toContain(word);
    // After some days unburied it has not left, and by day its body says so.
    w.until(() => entities.with(C.Lingering).length > 0, 8 * TICKS_PER_DAY);
    expect(rows()[0]).toContain('and the Warden');
    expect(rows()).toContain('Has not left. She walks from sunset to sunrise.');
    const row = tileListRows(w.readers, w.game.registry, strings, w.index(20, 20, Z)).find((r) => r.name === 'corpse of Runa Marblecloak');
    expect([row?.fact, row?.notes.map((n) => n.text)]).toEqual(['', rows().slice(1, 3)]);
    // No other item has such a card.
    expect(deadRows({ readers: w.readers, registry: w.game.registry, strings }, w.spawnItem('log', 'oak', w.index(30, 30, Z), 1))).toBeNull();
  });
});
