/**
 * 14 § Burial, The remembered (play-test 63): a dwarf of a caravan who dies at the depot is laid in a coffin of the
 * hall's. It has no name but its kind's: the log said "Dwarf has been laid to rest", and the tomb named it "dwarf".
 */
import { describe, expect, it } from 'vitest';
import { buildFlatTestMap } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import { AnnouncementLog } from '@ui/announcements';
import type { PanelContext } from '@ui/panels/context';
import { tombDeadLines } from '@ui/panels/zones';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;
const registry = contentRegistry();
const strings = new Strings(registry);

describe("play-test 63: the dead of a caravan", () => {
  it('are laid to rest, called after where they came from, and not remembered as one of ours', () => {
    const w = new TestWorld({ seed: 't-caravan-dead', map: buildFlatTestMap(registry, 48, 48) });
    w.spawnDwarf({ at: w.index(22, 20, Z), name: 'Orm Ashbrow' });
    const merchant = w.spawnCreature('dwarf', w.index(20, 20, Z), 'trader:mountainhome');
    const coffin = w.build('coffin', w.index(26, 20, Z), 'granite');
    const tomb = w.zone('tomb', [w.index(26, 20, Z), w.index(27, 20, Z)]);
    w.step(2);
    const hp = w.game.world.entities.get(merchant, C.Body)!.parts[1]!.maxHp;
    w.game.world.emit({ type: 'DamageDealt', defenderId: merchant, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
    w.until(() => w.events('Buried').length > 0, 2500);
    const buried = w.events('Buried')[0]!;
    expect(buried['coffinId']).toBe(coffin);

    const log = new AnnouncementLog(strings, registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(buried, w.readers, w.tick)?.line.text).toBe('A dwarf of the Mountainhome has been laid to rest in Tomb #1.');

    const buildings = w.readers.of<BuildingsReader>('14');
    w.step(2);
    expect(buildings.deadIn(tomb)).toBe(1);
    expect(buildings.remembered()).toHaveLength(0);

    // A save from before this has it among the remembered: the tomb names it as the log does.
    (w.game.world.scheduler.byId('14') as BuildingsSystem).remembered.entries.push({ dwarfId: merchant, name: 'dwarf', coffinId: coffin, buildingId: coffin, tick: w.tick });
    const ctx: PanelContext = { readers: w.readers, registry, strings, submit: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
    expect(tombDeadLines(ctx, buildings.zone(tomb)!).who).toEqual(['a dwarf of the Mountainhome Y1']);
  });
});
