/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1823: flowers and gardens, mock-ups, NOT FOR MASTER: the scenes. */
import { sheet } from './sheet';
import './flowers';
import { COLORS } from './flowers';
import { grow, type Way } from './flora';
import { plan } from './plan';
import { C, cropPicture, MOCK, Stage, registry, TileFlag, TileKind, type Picture } from './mock';
export type Out = (name: string, p: Picture) => void;
export const SCENES: Record<string, (out: Out) => Promise<void>> = {};
const D = `${(globalThis as any).__SAVES as string}/t-playtest-60-saves`;
export const END = `${D}/s32-sp1-y4-end.deepholm`;
void cropPicture; void MOCK;
SCENES['look'] = async (out) => {
  const s = await Stage.open(END, 'graphics', 1); s.hour(12);
  const m = s.map; console.log('map', m.w, m.h, m.d, 'biome', JSON.stringify(s.world.site ?? {}).slice(0, 300), 'season', s.world.calendar.season);
  for (const z of [27, 28, 29]) { s.centre(66, 48, z); out(`z${z}`, s.shot()); }
  const b = s.e.with(C.Building).map((id: number) => { const q = s.e.get(id, C.Building); return `${registry.table('buildings').idOf(q.type ?? q.def)}@${JSON.stringify(q.origin ?? q.tile ?? 0)}`; });
  console.log(b.slice(0, 5), JSON.stringify(s.e.get(s.e.with(C.Building)[0], C.Building)).slice(0, 400));
  for (const id of s.dwarves()) { const p = s.e.get(id, C.Position); console.log(id, s.e.get(id, C.Creature).name, p.x, p.y, p.z); }
};

SCENES['plan'] = async () => {
  const s = await Stage.open(END, 'graphics', 1);
  console.log(plan(s, 28, 30, 25, 95, 75)); console.log(plan(s, 24, 45, 20, 95, 75));
  console.log(Object.keys(s.world.calendar), s.world.calendar.tick, JSON.stringify(s.game.host.headless.site ?? s.game.host.headless.embark ?? null)?.slice(0, 300));
  s.game.changeSettings({ graphicsZoom: 'auto' }); s.shot(); console.log('auto zoom', s.game.mapPainter.camera?.zoom, s.ui.view?.zoom, s.game.ui?.zoom);
  console.log(registry.table('buildings').ids().join(' '));
};
/** Year 4: the day of a season (0 spring) at an hour. */
export function day(s: Stage, season: number, d: number, h: number): void {
  s.world.calendar.current = (3 * 112 + season * 28 + d) * 1200 + h * 50;
  s.world.scheduler.byId('06')?.force('clear', s.world.calendar.current); s.world.scheduler.byId('06')?.refresh();
  redraw(s);
}
/** Every kept picture of the map drawn again. */
export function redraw(s: Stage): void { s.shot(); s.game.mapPainter.markPaused([], [{ type: 'SeasonChanged' }]); }
SCENES['first'] = async (out) => {
  for (const [n, season] of [['spring', 0], ['summer', 1], ['autumn', 2]] as const) {
    const s = await Stage.open(END, 'graphics', 2); day(s, season, 12, 12); s.centre(60, 58, 28); out(`${n}-meadow`, s.shot());
    if (season === 1) { s.centre(64, 40, 28); out('door', s.shot()); s.key('b'); out('build', s.shot()); s.key('Esc'); s.centre(70, 45, 24); out('z24', s.shot()); console.log(plan(s, 20, 45, 20, 95, 75)); s.centre(70, 45, 20); out('z20', s.shot()); }
  }
};

SCENES['flowersheet'] = async (out) => {
  const s = await Stage.open(END, 'graphics', 1);
  out('all', sheet(s, ['single', 'drift', 'clump'].flatMap((w) => ['full', 'late'].map((a) => COLORS.map((c, k) => ({ key: `mock:flower/${w}/${c}`, anim: a, frame: k % 3 })))), 48, 44, 5, 0x1c4e1c));
};

/** The log and the seven farm hands as they are: only the words of another season taken off. */
export function still(s: Stage): void { s.ui.log.lines.length = 0; }
SCENES['meadow'] = async (out) => {
  for (const [n, season] of [['spring', 0], ['autumn', 2]] as const) for (const way of ['now', 'single', 'drift', 'clump'] as const) {
    const s = await Stage.open(END, 'graphics', 2); still(s); MOCK.flora = null; MOCK.standing = null;
    if (way !== 'now') grow(s, way as Way, { season }); day(s, season, 12, 12); s.centre(62, 57, 28); out(`${way}-${n}`, s.shot());
  }
};

/** The Build panel open on the beehive, its ghost at a tile. */
export function placeHive(s: Stage, x: number, y: number, z: number): void {
  s.key('b', 'f'); const b = s.ui.build;
  for (let k = 0; k < 80; k++) { b.list.selected = k; if (b.current(s.ui.ctx)?.id === 'beehive') break; }
  s.key('Enter'); s.game.ui.cursor = { x, y }; s.game.ui.z = z; s.shot();
}
export const HIVE = { x: 66, y: 57, z: 28, r: 6 };
SCENES['hive'] = async (out) => {
  for (const way of ['single', 'drift', 'clump'] as const) {
    const s = await Stage.open(END, 'graphics', 2); still(s); const g = grow(s, way, { season: 0, hive: HIVE }); day(s, 0, 12, 12); s.item('beehive', 'oak', 58, 50, 28); s.centre(65, 56, 28);
    const n = g.inReach(); const need = way === 'drift' ? 12 : way === 'clump' ? 2 : 3; console.log(way, n);
    const what = way === 'drift' ? 'tiles in flower' : way === 'clump' ? 'clumps' : 'flowers';
    MOCK.data = { buildLines: [{ text: `In reach: ${n} ${what}.`, good: n >= need }, { text: `Bees need ${need}.`, good: n >= need }] };
    placeHive(s, HIVE.x, HIVE.y, HIVE.z); out(way, s.shot());
  }
};

/** How many of the grass tiles are in flower, and on how many a hive would find enough, on this map. */
SCENES['bees'] = async () => {
  const s = await Stage.open(END, 'graphics', 1); const m = s.map;
  for (const way of ['single', 'drift', 'clump'] as const) {
    const g = grow(s, way, { season: 0 }); let grass = 0; let bloom = 0; const reach: number[] = [];
    for (let z = 26; z <= 30; z++) for (let y = 6; y < 90; y++) for (let x = 6; x < 90; x++) {
      const i = m.index(x, y, z); if (m.kindAt(i) !== TileKind.Floor || !m.hasFlag(i, TileFlag.Grass) || !m.hasFlag(i, TileFlag.Outdoor)) continue;
      grass++; if (g.at(x, y, z) !== null) bloom++; if ((x + y) % 3 !== 0) continue; let n = 0; for (let b = y - 6; b <= y + 6; b++) for (let a = x - 6; a <= x + 6; a++) if (g.at(a, b, z) !== null) n++; reach.push(n);
    }
    console.log(way, 'grass', grass, 'in flower', (100 * bloom / grass).toFixed(1), '%', [1, 2, 3, 6, 8, 10, 12, 15, 20, 25].map((k) => `>=${k}: ${Math.round(100 * reach.filter((n) => n >= k).length / reach.length)}%`).join(' '));
  }
};
