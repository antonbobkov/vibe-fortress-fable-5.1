/**
 * T-921 interactive demo: a scripted battle laid over the recorded day. It is a mock, not the
 * game's combat: the raiders keep their recorded walk, and on top of it
 *
 * - three crossbowmen and a wizard stand on the tower's battlements and three soldiers before the
 *   gate's north door (creatures the mock adds, standing still);
 * - the crossbowmen loose bolts at the nearest raider in range, the wizard casts a fireball, chain
 *   lightning, a frost bolt and magic missiles in turn, the soldiers strike raiders that come near;
 * - raider archers loose arrows and raider casters hexes back at the defenders;
 * - every hit flashes, and a creature whose hits run out falls where it stands.
 *
 * Everything is decided here, once, from the recorded positions and a hash: the viewer only plays it.
 */

import { hash01 } from '../raster';
import type { CreatureInfo, Gear } from '../world-model';
import { drawCreature } from '../sprites';
import { project } from '../iso';
import type { SpriteBank } from './atlas';
import type { DemoRecording, DemoScene } from './export';

export type ShotKind = 'bolt' | 'arrow' | 'fireball' | 'lightning' | 'frost' | 'missile' | 'hex' | 'slash';

export interface DemoBattle {
  /** Each shot: [kind index into KINDS, t0, t1, x0, y0, z0, x1, y1, z1, target creature or -1, hit 0/1]. */
  readonly shots: number[][];
  readonly kinds: readonly ShotKind[];
  /** Each fall: [creature, frame]. */
  readonly deaths: number[][];
  readonly from: number;
  readonly to: number;
}

const KINDS: readonly ShotKind[] = ['bolt', 'arrow', 'fireball', 'lightning', 'frost', 'missile', 'hex', 'slash'];

/** Add the defenders to the recording (they stand still) and script the battle over the frames `from` to `to`. */
export function stageBattle(scene: DemoScene, rec: DemoRecording, bank: SpriteBank): DemoBattle {
  const [tx0, ty0, , tzTop] = scene.tower;
  const [gx, gy] = scene.gate;
  const N = rec.frames;
  const from = Math.round(N * 0.08), to = Math.round(N * 0.85);
  const base = rec.creatures.length;
  type Defender = { x: number; y: number; z: number; role: 'crossbow' | 'wizard' | 'soldier'; name: string };
  const surface = (x: number, y: number): number => scene.ground[y * scene.w + x] ?? scene.surfaceZ;
  const defenders: Defender[] = [
    { x: tx0 + 4, y: ty0 + 1, z: tzTop, role: 'crossbow', name: 'Urist the crossbowman' },
    { x: tx0 + 4, y: ty0 + 3, z: tzTop, role: 'crossbow', name: 'Doren the crossbowman' },
    { x: tx0 + 3, y: ty0, z: tzTop, role: 'crossbow', name: 'Kadol the crossbowman' },
    { x: tx0 + 2, y: ty0 + 2, z: tzTop, role: 'wizard', name: 'Iden the wizard' },
    ...[-1, 0, 1].map((dx, k) => ({ x: gx + dx, y: gy - 3, z: surface(gx + dx, gy - 3), role: 'soldier' as const, name: `${['Thob', 'Rigoth', 'Ast'][k] ?? 'Ast'} the soldier` })),
  ];
  defenders.forEach((d, k) => {
    const info: CreatureInfo = {
      id: 900000 + k, cls: 'dwarf', species: 'dwarf', size: 60, color: 0xd0a070, soldier: d.role !== 'wizard', asleep: false, down: false, child: false,
      // Worn and held gear: steel helms and mail, a shield and a spear or an axe; crossbows on the wall.
      ...(d.role === 'soldier' ? { gear: { helm: 0xa8b0b8, armor: 0x9aa2aa, shield: 0x8a5a30, weapon: k % 2 === 0 ? 'spear' : 'axe', weaponColor: 0xc8d0d8 } }
        : d.role === 'crossbow' ? { gear: { helm: 0xa8b0b8, weapon: 'crossbow', weaponColor: 0x9aa0a8 } } : {}),
      ...(d.role === 'soldier' ? {} : { role: d.role }),
    };
    rec.creatures.push({
      name: d.name, what: d.role === 'wizard' ? 'dwarf wizard (added by the mock)' : `dwarf ${d.role} (added by the mock)`, cls: 'dwarf',
      sprite: bank.draw(`defender|${k}|${d.role}`, (r, p) => { const m = project(p, 0.5, 0.5, 0); drawCreature(r, info, m.x, m.y); }),
    });
  });
  // A war band the mock adds: it comes in from the north edge, halts before the gate, and its
  // warriors close on the soldiers at the north door while its archers and its hexer shoot.
  const band: { species: string; name: string; path: (f: number) => [number, number] }[] = [];
  const kinds = ['gloam_warrior', 'gloam_captain', 'gloam_archer', 'gloam_warrior', 'troll', 'gloam_hexer', 'gloam_warrior', 'gloam_archer'];
  const GEAR: Readonly<Record<string, Gear>> = {
    gloam_warrior: { shield: 0x4a3020, weapon: 'short_sword', weaponColor: 0xb8c0c8 },
    gloam_captain: { helm: 0x6a6a74, armor: 0x5a5a64, shield: 0x8a2020, weapon: 'great_axe', weaponColor: 0xc8d0d8 },
    gloam_archer: { weapon: 'bow' },
    gloam_hexer: { weapon: 'staff' },
  };
  kinds.forEach((sp, k) => {
    const lane = gx - 6 + k * 1.6;
    const hold: [number, number] = sp === 'gloam_warrior' || sp === 'troll' || sp === 'gloam_captain' ? [gx - 2 + (k % 4), gy - 4 - (k % 2)] : [lane, gy - 8 - (k % 3)];
    const start: [number, number] = [lane, 1];
    const arrive = from + 10 + k * 3, march = 45;
    band.push({
      species: sp, name: `${sp.replace('gloam_', 'gloam ')} ${k + 1}`,
      path: (f) => {
        if (f < arrive) return start;
        const a = Math.min(1, (f - arrive) / march);
        const wob = a >= 1 ? Math.round(Math.sin(f * 0.21 + k) * 0.8) : 0;
        return [Math.round(start[0] + (hold[0] - start[0]) * a) + wob, Math.round(start[1] + (hold[1] - start[1]) * a)];
      },
    });
  });
  band.forEach((b, k) => {
    const g = GEAR[b.species];
    const info: CreatureInfo = { id: 910000 + k, cls: 'hostile', species: b.species, size: b.species === 'troll' ? 140 : 50, color: 0xc03030, soldier: false, asleep: false, down: false, child: false, ...(g === undefined ? {} : { gear: g }) };
    rec.creatures.push({
      name: b.name, what: `${b.species.replace('_', ' ')}, hostile (added by the mock)`, cls: 'hostile',
      sprite: bank.draw(`band|${k}|${b.species}`, (r, p) => { const m = project(p, 0.5, 0.5, 0); drawCreature(r, info, m.x, m.y); }),
    });
  });
  // Widen the position table with the defenders (standing still) and the war band.
  const CN = rec.creatures.length;
  const pos: number[] = [];
  for (let f = 0; f < N; f += 1) {
    for (let c = 0; c < base; c += 1) pos.push(rec.pos[(f * base + c) * 3] as number, rec.pos[(f * base + c) * 3 + 1] as number, rec.pos[(f * base + c) * 3 + 2] as number);
    for (const d of defenders) pos.push(d.x, d.y, d.z);
    for (const b of band) {
      const [x, y] = b.path(f);
      const cx = Math.max(0, Math.min(scene.w - 1, x)), cy = Math.max(0, Math.min(scene.h - 1, y));
      if (f < from) pos.push(-1, -1, -1);
      else pos.push(cx, cy, surface(cx, cy));
    }
  }
  rec.pos.length = 0;
  for (const v of pos) rec.pos.push(v);

  const at = (c: number, t: number): [number, number, number] | null => {
    const f = Math.max(0, Math.min(N - 1, Math.floor(t)));
    const x = rec.pos[(f * CN + c) * 3] as number;
    return x < 0 ? null : [x, rec.pos[(f * CN + c) * 3 + 1] as number, rec.pos[(f * CN + c) * 3 + 2] as number];
  };
  const raiders = rec.creatures.map((c, k) => (c.cls === 'hostile' ? k : -1)).filter((k) => k >= 0);
  const defIdx = defenders.map((_d, k) => base + k);
  const hp = new Map<number, number>();
  for (const r of raiders) hp.set(r, r >= base + defenders.length ? (rec.creatures[r]?.what.startsWith('troll') ? 12 : 6) : 3);
  for (const d of defIdx) hp.set(d, defenders[d - base]?.role === 'soldier' ? 5 : 4);
  const dead = new Map<number, number>();
  const alive = (c: number, t: number): boolean => !dead.has(c) || (dead.get(c) as number) > t;
  const shots: number[][] = [];
  const near = (from3: [number, number, number], pool: number[], t: number, range: number): number => {
    let best = -1, bd = Infinity;
    for (const c of pool) {
      if (!alive(c, t)) continue;
      const p = at(c, t);
      if (p === null || Math.abs(p[2] - scene.surfaceZ) > 2) continue;
      const d = Math.hypot(p[0] - from3[0], p[1] - from3[1]);
      if (d < bd && d <= range) { bd = d; best = c; }
    }
    return best;
  };
  const hurt = (c: number, t: number, dmg: number): void => {
    if (!alive(c, t)) return;
    const left = (hp.get(c) ?? 1) - dmg;
    hp.set(c, left);
    if (left <= 0) dead.set(c, t);
  };
  // Events are made in time order so a fall stops later shots at the fallen.
  type Plan = { t: number; who: number; kind: ShotKind };
  const plans: Plan[] = [];
  defenders.forEach((d, k) => {
    const who = base + k;
    const every = d.role === 'wizard' ? 18 : d.role === 'soldier' ? 4 : 10;
    for (let t = from + k * 2; t < to; t += every + Math.floor(hash01(k, t) * 4)) plans.push({ t, who, kind: d.role === 'wizard' ? 'fireball' : d.role === 'soldier' ? 'slash' : 'bolt' });
  });
  for (const r of raiders) {
    const sp = rec.creatures[r]?.what ?? '';
    const caster = sp.includes('hexer') || sp.includes('blaster');
    const archer = sp.includes('archer');
    if (!archer && !caster) continue;
    for (let t = from + 4 + (r % 5); t < to; t += (caster ? 16 : 10) + Math.floor(hash01(r, t) * 5)) plans.push({ t, who: r, kind: caster ? 'hex' : 'arrow' });
  }
  plans.sort((a, b) => a.t - b.t || a.who - b.who);
  const spells: ShotKind[] = ['fireball', 'lightning', 'frost', 'missile'];
  let spell = 0;
  for (const p of plans) {
    if (!alive(p.who, p.t)) continue;
    const src = at(p.who, p.t);
    if (src === null) continue;
    const raiderShot = p.kind === 'arrow' || p.kind === 'hex';
    const target = raiderShot ? near(src, defIdx, p.t, 24) : near(src, raiders, p.t, p.kind === 'slash' ? 1.6 : 26);
    if (target < 0) continue;
    let kind = p.kind;
    if (kind === 'fireball') { kind = spells[spell % spells.length] as ShotKind; spell += 1; }
    const dst = at(target, p.t) as [number, number, number];
    const dist = Math.hypot(dst[0] - src[0], dst[1] - src[1], dst[2] - src[2]);
    const speed: Record<ShotKind, number> = { bolt: 2.6, arrow: 2.2, fireball: 1.1, lightning: 1000, frost: 1.6, missile: 1.3, hex: 1.2, slash: 1000 };
    const t1 = p.t + (kind === 'lightning' ? 0.8 : kind === 'slash' ? 0.6 : Math.max(2, dist / speed[kind]));
    const roll = hash01(p.who, Math.floor(p.t * 10), 5);
    const chance: Record<ShotKind, number> = { bolt: 0.4, arrow: 0.3, fireball: 0.9, lightning: 1, frost: 0.85, missile: 1, hex: 0.35, slash: 0.45 };
    const hit = roll < chance[kind];
    const end = at(target, t1) ?? dst;
    const miss = hit ? [0, 0] : [(hash01(p.who, p.t, 1) - 0.5) * 3, (hash01(p.who, p.t, 2) - 0.5) * 3];
    shots.push([KINDS.indexOf(kind), p.t, t1, src[0] + 0.5, src[1] + 0.5, src[2] + 0.6, end[0] + 0.5 + (miss[0] as number), end[1] + 0.5 + (miss[1] as number), end[2] + (hit ? 0.4 : 0), hit ? target : -1, hit ? 1 : 0]);
    if (!hit) continue;
    const dmg: Record<ShotKind, number> = { bolt: 1, arrow: 1, fireball: 3, lightning: 3, frost: 2, missile: 2, hex: 1, slash: 1 };
    hurt(target, t1, dmg[kind]);
    if (kind === 'fireball') {
      // The burst catches every raider within a tile and a half.
      for (const r of raiders) {
        if (r === target || !alive(r, t1)) continue;
        const q = at(r, t1);
        if (q !== null && Math.hypot(q[0] - end[0], q[1] - end[1]) <= 1.6) hurt(r, t1 + 0.2, 2);
      }
    }
  }
  return { shots, kinds: KINDS, deaths: [...dead.entries()].map(([c, t]) => [c, t]), from, to };
}
