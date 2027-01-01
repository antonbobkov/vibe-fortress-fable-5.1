/**
 * T-1262, T-1269: the unburied-dead alert names what really holds the burials back.
 *
 * T-1262 (play-test 19, finding 1): Tomb #1's every tile held a coffin or kept the way in, ten dead
 * waited a month with coffins in stock, and the alert said "build coffins" while the tomb's panel
 * said "Coffins ready: 0 of 2" with no reason. Now the alert says the tomb is full and to zone
 * another, and a full tomb's panel says why its coffins stay short.
 *
 * T-1269 (play-test 18, finding 3): the Thane's body lay in a lake no one could reach for 72 days,
 * and the alert said only "2 coffins are free". Now it names the body out of reach and where it
 * lies, and once only bones are left it points at the memorial slab.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { UNBURIED_DAYS } from '@systems/morale/constants';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { AnnouncementLog, lineText } from '@ui/announcements';
import type { PanelContext } from '@ui/panels/context';
import { tombLines } from '@ui/panels/zones';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
}

function ctxOf(w: TestWorld): PanelContext {
  return { readers: w.readers, registry: w.game.registry, strings,
    submit: (cmd) => { w.submit(cmd); }, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
}

/** A dwarf killed where it stands at (x, y, Z); its corpse, its name and the tick it fell. */
function dead(w: TestWorld, x: number, y: number): { corpse: EntityId; name: string; died: number } {
  const dwarf = w.spawnDwarf({ at: w.index(x, y, Z) });
  w.step(1);
  const hp = w.game.world.entities.get(dwarf, C.Body)!.parts[1]!.maxHp;
  w.game.world.emit({ type: 'DamageDealt', defenderId: dwarf, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
  w.until(() => w.events('CorpseCreated').some((e) => e['creatureId'] === dwarf), 30);
  const corpse = w.events('CorpseCreated').find((e) => e['creatureId'] === dwarf)!['id'] as EntityId;
  return { corpse, name: w.game.world.entities.get(corpse, C.Corpse)!.dwarfName!, died: w.tick };
}

/** Rock all round (x, y, Z) on its level: what lies there no one can walk to. */
function wallIn(w: TestWorld, x: number, y: number): void {
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
    if (dx !== 0 || dy !== 0) w.carve(w.index(x + dx, y + dy, Z), TileKind.Wall);
  }
}

describe('T-1269 a body no one can reach is named, with where it lies', () => {
  it('with a free coffin and the body walled in, the alert names the body out of reach and focuses it', () => {
    const w = world('t1269-far');
    const log = new AnnouncementLog(strings, w.game.registry);
    const { corpse, name, died } = dead(w, 60, 30);
    wallIn(w, 60, 30);
    w.step(5);
    const day = died + UNBURIED_DAYS * TICKS_PER_DAY + 10;
    const line = `! 1 dead dwarf waits for burial: ${name} lies where no one can reach (60,30,z${Z}).`;
    // No coffin at all: the body out of reach is the reason, not the coffin it could not use.
    expect(lineText(log.unburiedAlert(w.readers, day)!.line, strings)).toBe(line);
    w.build('coffin', w.index(40, 30, Z), 'granite');
    const far = log.unburiedAlert(w.readers, day + TICKS_PER_DAY);
    expect(lineText(far!.line, strings)).toBe(`${line} (2 days)`);
    expect(far?.focus).toBe(w.index(60, 30, Z));
    expect(far?.line.subject).toBe(corpse);
  });

  it('once only bones are left, the line points at the memorial slab', () => {
    const w = world('t1269-bones');
    const log = new AnnouncementLog(strings, w.game.registry);
    const { corpse, name, died } = dead(w, 60, 30);
    wallIn(w, 60, 30);
    w.step(5);
    const item = w.game.world.entities.get(corpse, C.Item)!;
    w.game.world.entities.add(corpse, C.Item, { ...item, rotStage: 3 });
    const line = log.unburiedAlert(w.readers, died + UNBURIED_DAYS * TICKS_PER_DAY + 10);
    expect(lineText(line!.line, strings)).toBe(`! 1 dead dwarf waits for burial: ${name} lies where no one can reach (60,30,z${Z}); a memorial slab [b > Furniture] can stand in for a grave.`);
  });

  it('a body that can be reached is told as before: the free coffins', () => {
    const w = world('t1269-near');
    const log = new AnnouncementLog(strings, w.game.registry);
    const { died } = dead(w, 60, 30);
    w.build('coffin', w.index(40, 30, Z), 'granite');
    w.step(5);
    const line = log.unburiedAlert(w.readers, died + UNBURIED_DAYS * TICKS_PER_DAY + 10);
    expect(lineText(line!.line, strings)).toBe('! 1 dead dwarf waits for burial: 1 coffin is free.');
  });
});

describe('T-1262 a full tomb says so, in the alert and on its panel', () => {
  it('one full tomb, coffins in stock: the alert says the tomb is full, not "build coffins"; the panel says why', () => {
    const w = world('t1262-full');
    const buildings = w.readers.of<BuildingsReader>('14');
    const log = new AnnouncementLog(strings, w.game.registry);
    const tiles = [w.index(40, 40, Z), w.index(41, 40, Z), w.index(42, 40, Z)];
    const tomb = w.zone('tomb', tiles);
    // Every tile holds a coffin, each with a body in it.
    for (const t of tiles) {
      const id = w.build('coffin', t, 'granite');
      const b = w.game.world.entities.get(id, C.Building)!;
      w.game.world.entities.add(id, C.Building, { ...b, settings: { ...b.settings, occupantId: 999 } });
    }
    const { died } = dead(w, 60, 30);
    w.spawnItem('coffin', 'granite', w.index(30, 40, Z));
    w.step(5);
    expect(buildings.freeCoffins()).toEqual([]);
    expect(w.readers.of<ItemsReader>('13').countAvailable({ types: buildings.inputTypes('coffin'), unoccupied: true })).toBeGreaterThan(0);
    expect(buildings.tombFull(tomb)).toBe(true);
    const line = log.unburiedAlert(w.readers, died + UNBURIED_DAYS * TICKS_PER_DAY + 10);
    expect(lineText(line!.line, strings)).toBe('! 1 dead dwarf waits for burial: Tomb #1 is full. Zone another tomb [z], or place a coffin yourself [b].');
    const view = tombLines(ctxOf(w), buildings.zone(tomb)!);
    expect(view).toMatchObject({ ready: 0, wanted: 2 });
    expect(view.full).toBe('Full: every tile holds a coffin or keeps the way in. Zone another tomb [z], or place a coffin on a free tile yourself [b].');

    // A second tomb with room: the line goes back to the coffins, and that tomb's panel says nothing of being full.
    const other = w.zone('tomb', [w.index(40, 44, Z), w.index(41, 44, Z), w.index(42, 44, Z)]);
    expect(buildings.tombFull(other)).toBe(false);
    expect(tombLines(ctxOf(w), buildings.zone(other)!).full).toBeNull();
    const after = log.unburiedAlert(w.readers, died + (UNBURIED_DAYS + 1) * TICKS_PER_DAY + 10);
    expect(lineText(after!.line, strings)).toBe('! 1 dead dwarf waits for burial and no coffin is free: build coffins [b > Furniture], best in a tomb [z].');
  });

  it('every one of several tombs full: "every tomb is full"', () => {
    const w = world('t1262-all-full');
    const log = new AnnouncementLog(strings, w.game.registry);
    for (const y of [40, 44]) {
      const tiles = [w.index(40, y, Z), w.index(41, y, Z)];
      w.zone('tomb', tiles);
      for (const t of tiles) {
        const id = w.build('coffin', t, 'granite');
        const b = w.game.world.entities.get(id, C.Building)!;
        w.game.world.entities.add(id, C.Building, { ...b, settings: { ...b.settings, occupantId: 999 } });
      }
    }
    const { died } = dead(w, 60, 30);
    w.step(5);
    const line = log.unburiedAlert(w.readers, died + UNBURIED_DAYS * TICKS_PER_DAY + 10);
    expect(lineText(line!.line, strings)).toBe('! 1 dead dwarf waits for burial: every tomb is full. Zone another tomb [z], or place a coffin yourself [b].');
  });
});
