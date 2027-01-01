/**
 * T-1916: saves of played halls, left alone for some days: which beasts of the open came near whom, who went for them, who died, and how
 * often the game would have stopped. A measurement, not a gate: only with `T1916` set to the saves, comma-separated (paths).
 *
 *   T1916=a.deepholm,b.deepholm T1916_DAYS=3 T1916_OUT=out/scratch/x.txt npx vitest run -c vitest.perf.config.ts test/perf/t1916_beast_replay.test.ts
 *
 * `T1916_PURSUE=1` takes every squad off hold first; `T1916_AID=0` leaves out the rule that the nearest squad goes by itself.
 * `T1916_FORCE=bear` sets such a beast on the first dwarf who is outdoors within 28 tiles of a post, once a save.
 * `T1916_SAVE=x.deepholm` keeps the game as it is when the first squad goes.
 * `T1916_TRACE=1` writes where the beast, the one it goes for and the soldiers are, every ten ticks.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { describe, it, vi } from 'vitest';
import { gameHeader, gameSections, loadGame } from '@app/game-save';
import { writeSave } from '@app/save-manager';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type * as Aid from '@systems/combat/beast-aid';
import type { CombatReader } from '@systems/combat/reader';
import { AnnouncementLog } from '@ui/announcements';
import { compressor } from '@platform/compress';
import { Strings } from '@ui/strings';
import { registry } from '../unit/ui/ui-fixture';

vi.mock('@systems/combat/beast-aid', async (original) => {
  const real = await original<typeof Aid>();
  return process.env['T1916_AID'] === '0' ? { ...real, stepBeastAid: () => undefined } : real;
});

const SAVES = (process.env['T1916'] ?? '').split(',').filter((s) => s !== '');
const OUT = process.env['T1916_OUT'] ?? 'out/t1916-replay.txt';
const DAYS = Number(process.env['T1916_DAYS'] ?? 3);
const TRACE = process.env['T1916_TRACE'] === '1';
const say = (text: string): void => appendFileSync(OUT, `${text}\n`);

describe.skipIf(SAVES.length === 0)('T-1916 played halls left alone', () => {
  it('says what the beasts did', async () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const save of SAVES) {
      const { game: g } = await loadGame(new Uint8Array(readFileSync(save)), { registry, now: () => 0 });
      const { entities, readers } = g.world;
      const from = g.tick;
      const combat = readers.of<CombatReader>('16');
      const at = (id: EntityId): string => { const p = entities.get(id, C.Position); return p === undefined ? 'gone' : `(${p.x},${p.y},${p.z})`; };
      const name = (id: EntityId): string => entities.get(id, C.Creature)?.name || registry.table<{ id: string }>('creatures').byIndex(entities.get(id, C.Creature)?.species ?? 0)?.id || `#${id}`;
      say(`=== ${basename(save)} tick ${from} alert ${combat.alert()}`);
      if (process.env['T1916_PURSUE'] === '1') for (const s of combat.squads()) if (s.stance === 'hold') g.world.applyCommand({ type: 'SetSquadStance', squadId: s.id, stance: 'pursue' });
      for (const s of combat.squads()) say(`  ${s.name}: ${s.mode} ${s.stance ?? 'pursue'} ${s.members.length} station ${s.station === null ? '-' : JSON.stringify(g.world.map.unpack(s.station))} orders ${JSON.stringify(s.orders)}`);
      const log = new AnnouncementLog(new Strings(registry), registry);
      log.register(g.world.registrations.announcements);
      const count = { dead: 0, byBeast: 0, beastDead: 0, alert: 0, danger: 0, near: 0, stops: 0 };
      const last = new Map<EntityId, string>();
      const kindOf = (id: EntityId): string => `${entities.get(id, C.Creature)?.faction ?? 'gone'} ${name(id)}`;
      const clock = (): string => `d${((g.tick - from) / TICKS_PER_DAY).toFixed(2)}`;
      g.world.onEvents((events) => {
        for (const e of events) {
          if (e.type === 'AttackResolved' && e['outcome'] === 'hit') last.set(Number(e['defenderId']), kindOf(Number(e['attackerId'])));
          if (e.type === 'SquadGoesForBeast') say(`  ${clock()} GOES ${entities.get(Number(e['squadId']), C.Squad)?.name} for ${name(Number(e['dwarfId']))} against ${name(Number(e['targetId']))}`);
          if (e.type === 'CreatureDied') {
            const id = Number(e['id']);
            const by = last.get(id) ?? 'nobody';
            const kind = registry.table<{ id: string }>('creatures').byIndex(Number(e['species']))?.id ?? '';
            if (e['faction'] === 'fortress' && kind === 'dwarf') { count.dead += 1; if (by.startsWith('wild')) count.byBeast += 1; say(`  ${clock()} DEAD ${String(e['name'] ?? id)}, last struck by ${by}`); }
            else if (e['faction'] === 'wild' && by.startsWith('fortress')) { count.beastDead += 1; say(`  ${clock()} beast dead: ${kind}, by ${by}`); }
          }
          const line = log.announce(e, readers, g.tick);
          if (line === null) continue;
          if (e.type === 'HabitActed' && e['act'] === 'near') { count.near += 1; say(`  ${clock()} ${line.severity}: ${line.line.text}`); }
          if (line.severity === 'alert' && line.folded !== true) count.alert += 1;
          if (line.severity === 'danger' && line.folded !== true && line.held !== true) { count.danger += 1; if (e.type !== 'HabitActed') say(`  ${clock()} STOP ${line.line.text.slice(0, 160)}`); }
        }
      });
      const fighting = new Map<EntityId, EntityId>();
      let keep = process.env['T1916_SAVE'] ?? '';
      g.world.onEvents((events) => { if (keep !== '' && events.some((e) => e.type === 'SquadGoesForBeast')) goes = true; });
      let goes = false;
      let force = process.env['T1916_FORCE'] ?? '';
      /** A beast of the kind seven tiles from a dwarf outdoors near a post, going for him. */
      const setOn = (species: string): boolean => {
        const { map } = g.world;
        for (const s of combat.squads()) {
          const post = s.station === null || s.mode === 'off' ? undefined : map.unpack(s.station);
          if (post === undefined) continue;
          for (const id of entities.with(C.Brain)) {
            const p = entities.get(id, C.Position);
            if (p === undefined || entities.get(id, C.Creature)?.faction !== 'fortress' || combat.onDuty(id) || !map.hasFlag(map.index(p.x, p.y, p.z), 1 << 9)) continue;
            const far = Math.max(Math.abs(p.x - post.x), Math.abs(p.y - post.y)) + 2 * Math.abs(p.z - post.z);
            if (far < 10 || far > 28) continue;
            for (const [dx, dy] of [[7, 0], [0, 7], [-7, 0], [0, -7], [5, 5], [-5, -5]] as const) for (const dz of [0, 1, -1]) {
              if (!map.inBounds(p.x + dx, p.y + dy, p.z + dz)) continue;
              const tile = map.index(p.x + dx, p.y + dy, p.z + dz);
              if (!map.hasFlag(tile, 1 << 9) || !readers.pathing.reachable(tile, map.index(p.x, p.y, p.z), 'large')) continue;
              const beast = g.world.services.spawn.creature(registry.table('creatures').index(species), tile, 'wild');
              entities.add(beast, C.Wild, { ...entities.get(beast, C.Wild)!, state: 'attack', hungry: true, stateUntil: g.tick + TICKS_PER_DAY, arrivedTick: g.tick });
              g.world.services.combat?.setTarget(beast, id);
              say(`  ${clock()} SET ${species} on ${name(id)} ${at(id)}, ${far} from ${s.name}`);
              return true;
            }
          }
        }
        return false;
      };
      for (let t = 0; t < DAYS * TICKS_PER_DAY; t += 1) {
        g.step(1);
        if (goes && keep !== '') { writeFileSync(keep, await writeSave(gameHeader(g, 'manual'), gameSections(g), compressor)); keep = ''; }
        if (force !== '' && t % 10 === 0 && setOn(force)) force = '';
        for (const id of entities.with(C.Wild)) {
          const victim = combat.targetOf(id);
          const was = fighting.get(id) ?? 0;
          const ours = victim !== 0 && entities.get(victim, C.Creature)?.faction === 'fortress' ? victim : 0;
          if (ours === was) { if (TRACE && ours !== 0 && t % 10 === 0) trace(id, ours); continue; }
          if (ours === 0) { fighting.delete(id); say(`  ${clock()} ${name(id)} lets go of ${name(was)}, ${entities.get(id, C.Wild)?.state ?? 'gone'}`); continue; }
          fighting.set(id, ours);
          say(`  ${clock()} ${name(id)} ${at(id)} goes for ${name(ours)} ${at(ours)}`);
          trace(id, ours);
        }
      }
      function trace(id: EntityId, ours: EntityId): void {
        const p = entities.get(ours, C.Position);
        if (p === undefined) return;
        const near = entities.with(C.Soldier).flatMap((s) => {
          const q = entities.get(s, C.Position);
          const soldier = entities.get(s, C.Soldier);
          if (q === undefined || soldier === undefined) return [];
          const far = Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) + 2 * Math.abs(p.z - q.z);
          return far > 45 ? [] : [{ far, text: `${name(s)} ${far}${at(s)} ${soldier.onDuty ? 'duty' : 'off'} ${entities.get(s, C.Brain)?.behavior}${combat.targetOf(s) === 0 ? '' : ' T' + name(combat.targetOf(s))}${combat.aidOf(s) === null ? '' : combat.aidOf(s)!.few ? ' FEW' : ' AID'}` }];
        }).sort((a, b) => a.far - b.far);
        say(`    ${clock()} ${name(id)} ${at(id)} at ${name(ours)} ${at(ours)}; ${near.length} near: ${near.slice(0, 14).map((n) => n.text).join('; ')}`);
      }
      say(`  SUM ${basename(save)} ${JSON.stringify(count)}`);
    }
  }, 4 * 3600 * 1000);
});
