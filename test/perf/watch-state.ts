/**
 * T-871: with `THREE_YEARS_WATCH`, the watched creatures' state (and that of the creature each holds
 * as its threat or combat target), logged whenever it changes, from tick `THREE_YEARS_WATCH_FROM`.
 * Position, brain, needs, combat target, the threat it remembers, soldier, hostile and wild state.
 */
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { ItemsReader } from '@systems/items';
import type { BuildingsReader } from '@systems/buildings';
import { findAmmoForShooter, lineOfSightRanged, bresenham2D } from '@systems/combat/ranged';
import { weaponOf } from '@systems/combat/melee';
import type { TestWorld } from '../scenarios/test-world';

/** A watched dwarf's squad: its mode and standing orders (16 § Squads), for the frozen-soldier traces. */
function squadText(sq: ReturnType<CombatReader['squadOf']>): string {
  if (sq === undefined) return '';
  return `squad ${sq.mode} station ${sq.station === null ? '-' : 'set'} patrol ${sq.patrol?.length ?? 0} orders ${sq.orders.length}`;
}

export class WatchState {
  private readonly last = new Map<EntityId, string>();
  private readonly from = Number(process.env['THREE_YEARS_WATCH_FROM'] ?? 0);

  constructor(private readonly w: TestWorld, private readonly ids: ReadonlySet<EntityId>) {}

  sample(): void {
    if (this.ids.size === 0 || this.w.tick < this.from) return;
    const seen = new Set<EntityId>();
    for (const id of [...this.ids].sort((a, b) => a - b)) {
      const others = this.log(id, seen);
      for (const other of others) this.log(other, seen);
    }
  }

  private log(id: EntityId, seen: Set<EntityId>): EntityId[] {
    if (id === 0 || seen.has(id)) return [];
    seen.add(id);
    const e = this.w.game.world.entities;
    const map = this.w.game.world.map;
    if (!e.alive(id)) {
      if (this.last.get(id) !== 'dead') { this.last.set(id, 'dead'); console.log(`[state] t${this.w.tick} ${id} dead`); }
      return [];
    }
    const combat = this.w.readers.has('16') ? this.w.readers.of<CombatReader>('16') : undefined;
    const dwarves = this.w.readers.has('10') ? this.w.readers.of<DwarvesReader>('10') : undefined;
    const p = e.get(id, C.Position);
    const cr = e.get(id, C.Creature);
    const brain = e.get(id, C.Brain);
    const needs = e.get(id, C.Needs);
    const sol = e.get(id, C.Soldier);
    const host = e.get(id, C.Hostile);
    const wild = e.get(id, C.Wild);
    const body = e.get(id, C.Body);
    const target = combat?.targetOf(id) ?? 0;
    const isDwarf = brain !== undefined;
    const threat = isDwarf ? dwarves?.avoidedThreat(id) ?? 0 : 0;
    const threatTile = isDwarf ? dwarves?.avoidedThreatTile(id) ?? -1 : -1;
    const tileXYZ = (t: number): string => (t < 0 ? `${t}` : `${map.xOf(t)},${map.yOf(t)},${map.zOf(t)}`);
    const parts = [
      `${cr?.name ?? '?'} ${cr?.faction ?? '?'}`,
      p ? `@${p.x},${p.y},${p.z}` : '@none',
      brain ? `brain ${brain.behavior}/${brain.activity} tgt ${tileXYZ(brain.targetTile)} until ${brain.behaviorUntil}` : '',
      `ctarget ${target}`,
      isDwarf ? `threat ${threat}@${tileXYZ(threatTile)} onDuty ${combat?.onDuty(id) ?? '-'}` : '',
      sol ? `soldier sq${sol.squadId} t${sol.targetId}` : '',
      host ? `hostile ${host.role}/${host.behaviorState} party ${host.partyId}${host.stealthed ? ' stealthed' : ''}` : '',
      wild ? `wild ${wild.state}` : '',
      body?.conscious === false ? 'unconscious' : '',
      `harmless ${this.w.game.world.services.combat?.harmlessFor(id) ?? '-'} engaged ${combat?.lastEngagementTick(id) ?? '-'}`,
      needs ? `needs ${Object.values(needs).map((v) => Math.round(Number(v))).join('/')}` : '',
      isDwarf ? `end ${e.get(id, C.Attributes)?.end ?? '-'} alert ${this.w.game.world.fortress.alert}` : '',
      isDwarf ? squadText(combat?.squadOf(id)) : '',
    ].filter((s) => s !== '');
    // T-1224 trace 2: a soldier holding a target: its ammunition, the shot's line and who stands on the ray, each 50 ticks.
    if (isDwarf && sol !== undefined && target !== 0 && this.w.tick % 50 === 0 && p) {
      const here = map.index(p.x, p.y, p.z);
      const q = e.get(target, C.Position);
      const there = q === undefined ? -1 : map.index(q.x, q.y, q.z);
      const reg = this.w.game.registry;
      const wd = weaponOf(e, reg, id);
      const launcher = wd?.weaponDef.launcher as { ammo?: string; range?: number } | undefined;
      const ammo = launcher?.ammo === undefined ? -1 : findAmmoForShooter(e, reg, id, launcher.ammo);
      const ammoCount = ammo > 0 ? e.get(ammo, C.Item)?.count ?? 0 : ammo;
      const bld = this.w.readers.of<BuildingsReader>('14');
      const losR = there < 0 ? false : lineOfSightRanged(map, here, there, launcher?.range ?? 12, bld);
      const lof = there < 0 ? false : this.w.readers.pathing.lineOfFire(here, there);
      const ray = q === undefined ? [] : bresenham2D(p.x, p.y, q.x, q.y).slice(1, -1).map((pt) => {
        const t = map.index(pt.x, pt.y, p.z);
        const on = this.w.readers.spatial.at(t).filter((o) => o !== id);
        return `${pt.x},${pt.y}k${map.kindAt(t)}${on.length > 0 ? `[${on.join('/')}]` : ''}`;
      });
      console.log(`[t1224s] t${this.w.tick} ${id} @${p.x},${p.y},${p.z} tgt ${target}@${there < 0 ? '-' : tileXYZ(there)} launcher ${launcher?.ammo ?? '-'} ammo ${ammoCount} losR ${losR} lof ${lof} ray ${ray.join(' ')} beh ${brain?.behavior}/${brain?.activity}`);
    }
    // T-1224 trace: what a thirsty soldier could reach, each 300 ticks.
    if (isDwarf && needs !== undefined && Number((needs as unknown as Record<string, number>)['thirst']) >= 60 && this.w.tick % 300 === 0 && p) {
      const here = map.index(p.x, p.y, p.z);
      const pathing = this.w.readers.pathing;
      const myLabel = pathing.labelOf(here, 'walker');
      const items = this.w.readers.of<ItemsReader>('13');
      const bld = this.w.readers.of<BuildingsReader>('14');
      const drink = items.findItem({ drinkable: true }, here, 'walker', { reservable: true });
      const drinkAny = items.findItem({ drinkable: true }, here, 'walker', { reservable: true, anywhere: true } as never);
      const tileOf = (it: number): string => { const t = it === 0 ? -1 : items.tileOf(it); return t < 0 ? '-' : `${tileXYZ(t)} L${pathing.labelOf(t, 'walker')}`; };
      const wells = bld.wells().map((wid) => { const o = bld.get(wid)?.origin ?? -1; return `${wid}:${bld.wellWorking(wid) ? 'w' : 'dry'}@${tileXYZ(o)}`; });
      const doors = bld.byTag('door').filter((d) => { const o = bld.get(d)?.origin ?? -1; return o >= 0 && Math.abs(map.zOf(o) - p.z) <= 6 && Math.max(Math.abs(map.xOf(o) - p.x), Math.abs(map.yOf(o) - p.y)) <= 14; })
        .map((d) => `${d}@${tileXYZ(bld.get(d)!.origin)}:${bld.mechanismState(d)}`);
      const sq = combat?.squadOf(id);
      const b2 = brain as unknown as Record<string, unknown>;
      const ns: Record<string, number> = {};
      for (const [k, v] of Object.entries(needs)) ns[k] = Math.round(Number(v));
      console.log(`[t1224] t${this.w.tick} ${id} @${p.x},${p.y},${p.z} L${myLabel} alert ${this.w.game.world.fortress.alert} beh ${brain?.behavior}/${brain?.activity} watchSince ${String(b2['watchSince'])} watchLeft ${String(b2['watchLeft'])}` +
        ` squad ${JSON.stringify(sq === undefined ? null : { id: sq.id, name: (sq as unknown as { name?: string }).name, mode: sq.mode, station: sq.station === null ? null : tileXYZ(sq.station), orders: sq.orders })}` +
        ` drink ${drink}:${tileOf(drink)} any ${drinkAny}:${tileOf(drinkAny)} avail ${items.countAvailable({ drinkable: true })} wells ${wells.join(',')} doors ${doors.join(',')} needs ${JSON.stringify(ns)} onDuty ${combat?.onDuty(id)}`);
    }
    const sig = parts.join(' | ');
    // Needs and the harmless count move all the time; a still state is logged again after 1200 ticks.
    const still = sig.replace(/harmless \S+ |needs \S+/g, '');
    const prev = this.last.get(id);
    const prevStill = prev?.split('#')[0];
    const prevTick = Number(prev?.split('#')[1] ?? -1e9);
    if (prevStill !== still || this.w.tick - prevTick >= 1200) {
      this.last.set(id, `${still}#${this.w.tick}`);
      console.log(`[state] t${this.w.tick} ${id} ${sig}`);
    }
    return [threat, target];
  }
}
