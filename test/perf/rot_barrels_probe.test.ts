/**
 * T-1865: what a played hall's barrels and its Refuse stockpile come to when rot is let go. A saved hall runs on, and each
 * day is a row: the tiles of the Refuse stockpiles and what lies on them, the barrels by what is in them, the hauls, the
 * miasma, the larder and the hall. The same file plays a build with the rule and one without it.
 *
 *   ROT_BARRELS=<saves, comma-separated> ROT_BARRELS_DAYS=30 ROT_BARRELS_NUDGE=0 ROT_BARRELS_OUT=out/rot.jsonl npx vitest run -c vitest.perf.config.ts test/perf/rot_barrels_probe.test.ts
 *
 * `ROT_BARRELS_NUDGE`: that many stones are laid by first, so that the same hall takes another course.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { compressor } from '@platform/compress';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { MoraleReader } from '@systems/morale';
import { isIdle } from '@ui/panels/units';

const files = (process.env['ROT_BARRELS'] ?? '').split(',').filter((f) => f !== '');
const DAYS = Number(process.env['ROT_BARRELS_DAYS'] ?? 30);
const NUDGE = Number(process.env['ROT_BARRELS_NUDGE'] ?? 0);
const OUT = process.env['ROT_BARRELS_OUT'] ?? '';

describe('T-1865 rot in barrels, in a played hall', () => {
  it.skipIf(files.length > 0)('needs ROT_BARRELS', () => {});
  for (const file of files) {
    it(file, async () => {
      const { game } = await loadGame(new Uint8Array(readFileSync(file)), { compress: compressor });
      const { world } = game;
      const { readers } = world;
      const items = readers.of<ItemsReader>('13');
      const buildings = readers.of<BuildingsReader>('14');
      const dwarves = readers.of<DwarvesReader>('10');
      const tileOf = (id: number): number => { const p = world.entities.get(id, C.Position); return p === undefined ? -1 : world.map.index(p.x, p.y, p.z); };
      const rotten = (id: number): boolean => items.itemCategory(id) === 'refuse/rotten';
      const refuse = buildings.zonesOfType('stockpile').filter((sp) => {
        const kinds = items.stockpile(sp)?.filter.categories ?? [];
        return kinds.includes('refuse/rotten') && kinds.every((k) => k.startsWith('refuse'));
      });
      for (let k = 0; k < NUDGE; k += 1) world.services.spawn.item(game.registry.table('items').index('raw_stone'), game.registry.table('materials').index('granite'), buildings.hearthHallTiles()[k] ?? 0, 1, 1);
      let hauls = 0; let miasma = 0; let deaths = 0; let idle = 0; let looks = 0; let lying = 0; let carried = 0; let inStink = 0;
      const died: string[] = [];
      world.onEvents((events) => {
        for (const e of events) {
          if (e.type === 'JobCompleted' && e['jobType'] === 'haul_to_stockpile') hauls += 1;
          if (e.type === 'MiasmaSpread') miasma += (e['tiles'] as number[]).length;
          if (e.type === 'CreatureDied' && game.registry.table('creatures').idOf(Number(e['species'])) === 'dwarf') { deaths += 1; died.push(String(e['cause'])); }
        }
      });
      const mean = (n: number): number => looks === 0 ? 0 : Math.round((100 * n) / looks) / 100;
      const row = (day: number): Record<string, number> => {
        const tiles = refuse.flatMap((sp) => buildings.zone(sp)?.tiles ?? []);
        const on = tiles.map((t) => items.at(t).filter((id) => items.get(id)?.containerId === 0));
        const holds = (id: number): boolean => world.entities.has(id, C.Container);
        const barrels = world.entities.with(C.Item, C.Container).filter((id) => world.entities.get(id, C.Container)?.classId === 'barrel');
        const inside = barrels.map((id) => items.inContainer(id));
        return {
          day, tiles: tiles.length, underBarrels: on.filter((ids) => ids.some(holds)).length, underRefuse: on.filter((ids) => ids.length > 0 && !ids.some(holds)).length, bare: on.filter((ids) => ids.length === 0).length,
          barrels: barrels.length, empty: inside.filter((c) => c.length === 0).length, rotOnly: inside.filter((c) => c.length > 0 && c.every(rotten)).length, mixed: inside.filter((c) => c.some(rotten) && !c.every(rotten)).length,
          rotUnits: world.entities.with(C.Item).filter(rotten).reduce((n, id) => n + (items.get(id)?.count ?? 0), 0),
          hauls, miasma, idle: looks === 0 ? 0 : Math.round((10 * idle) / looks) / 10, food: items.countMatching({ edible: true }), drink: items.count('drink'),
          // Of a look: loose rot under a roof that smells, lying and in somebody's hands, and the dwarves who stand in it.
          lying: mean(lying), carried: mean(carried), inStink: mean(inStink),
          alive: dwarves.population(), deaths, spirit: Math.floor(readers.of<MoraleReader>('15').hallSpirit()),
        };
      };
      const say = (r: Record<string, number>): void => {
        const line = JSON.stringify({ file: file.split('/').pop(), nudge: NUDGE, ...r });
        console.log(line);
        if (OUT !== '') appendFileSync(OUT, `${line}\n`);
      };
      say(row(0));
      for (let day = 1; day <= DAYS; day += 1) {
        [hauls, miasma, idle, looks, lying, carried, inStink] = [0, 0, 0, 0, 0, 0, 0];
        for (let k = 0; k < TICKS_PER_DAY / 50; k += 1) {
          game.step(50);
          looks += 1;
          idle += dwarves.list().filter((id) => isIdle({ readers }, id)).length;
          inStink += dwarves.list().filter((id) => items.isMiasma(tileOf(id))).length;
          for (const id of world.entities.with(C.Item)) {
            const it = world.entities.get(id, C.Item);
            if (it?.rotStage !== 2 || it.containerId !== 0) continue;
            const t = items.tileOf(id);
            if (t < 0 || world.map.hasFlag(t, TileFlag.Outdoor)) continue;
            if (it.carriedBy === 0) lying += 1; else carried += 1;
          }
        }
        say(row(day));
      }
      if (died.length > 0) console.log(`${file} died: ${died.join(', ')}`);
      expect(world.calendar.tick).toBeGreaterThan(0);
    }, 5_400_000);
  }
});
