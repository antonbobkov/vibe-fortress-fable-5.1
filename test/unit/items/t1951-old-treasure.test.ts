/**
 * 13 § Value, *Old treasure* (T-1951): deepsilver and gear of an old hall lay by a sealed gallery, and nothing told of it
 * when a dwarf took the first piece up. Now `TreasureTaken` names what lies there together and its worth, once.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import type { EntityId } from '@core/types';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { strings } from '../ui/ui-fixture';
import { TestWorld } from '../../scenarios/test-world';

describe('T-1951 old treasure', () => {
  it('the first piece a dwarf takes up tells of all that lies there; the others are told with it, and our own deepsilver is none', () => {
    const w = new TestWorld({ seed: 'pt75-halls', world: 'local', spec: { ...FLAT_TEST_SPEC, seed: 'pt75-halls', biome: 'temperate_hills', traits: ['sunken_halls'], relief: 1 }, embark: 'default' });
    const ent = w.game.world.entities;
    const deepsilver = w.game.registry.table('materials').index('deepsilver');
    const treasure = ent.with(C.Item).filter((id) => ent.get(id, C.Item)!.material === deepsilver);
    expect(treasure).toHaveLength(3);
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const told = (): string[] => w.events('TreasureTaken').flatMap((e) => { const line = log.announce(e, w.readers, w.tick)?.line; return line === undefined ? [] : [lineText(line, strings)]; });
    const dwarf = ent.with(C.Worker)[0] as EntityId;
    const name = ent.get(dwarf, C.Creature)!.name!;
    w.items.attachToCarrier(treasure[1]!, dwarf);
    w.step(1);
    expect(w.events('TreasureTaken')).toHaveLength(1);
    expect([...(w.events('TreasureTaken')[0]!['items'] as EntityId[])].sort((a, b) => a - b)).toEqual([...treasure].sort((a, b) => a - b));
    const first = told();
    expect(first).toHaveLength(1);
    expect(first[0]).toContain(`${name} has found old treasure: `);
    expect(first[0]).toMatch(/deepsilver .*, worth [\d,]+ ☼\. What is taken up is ours\.$/);
    // Another piece of it: the event is there, the log keeps to the one line.
    w.items.attachToCarrier(treasure[0]!, dwarf);
    w.step(1);
    expect(w.events('TreasureTaken')).toHaveLength(2);
    expect(told()).toEqual([]);
    // Deepsilver of the hall's own, and what a raider dropped of other stuff, tell nothing.
    const before = w.events('TreasureTaken').length;
    const at = w.movement.tileOf(dwarf);
    const own = w.spawnItem('bar', 'deepsilver', at);
    const iron = w.spawnItem('helm', 'iron', at);
    w.items.setFlag(iron, ItemFlag.Foreign, true);
    for (const id of [own, iron]) w.items.attachToCarrier(id, dwarf);
    w.step(1);
    expect(w.events('TreasureTaken')).toHaveLength(before);
  });
});
