// T-920: reads a saved fortress through the game's own code and returns what a mock screen needs:
// the screen as the game draws it today (cells, for the "before" picture), the text of its panels,
// and the tiles, buildings, items and creatures of the map around a point (for the "after").
//
// Nothing here changes the game: the save is loaded headless (src/app/screenshot.ts), keys and
// clicks are pressed as a player would, and the readers are only read.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The pieces of the game this module reads, loaded through Vite by the caller. */
export async function loadModules(server) {
  return {
    shot: await server.ssrLoadModule('/src/app/screenshot.ts'),
    loader: await server.ssrLoadModule('/src/content/loader.ts'),
    components: await server.ssrLoadModule('/src/core/components.ts'),
    map3d: await server.ssrLoadModule('/src/core/map3d.ts'),
    palette: await server.ssrLoadModule('/src/render/palette.ts'),
  };
}

const press = (game, k) => {
  const p = typeof k === 'string' ? { key: k, shift: false } : { key: k.key, shift: k.shift === true };
  game.handleKey({ key: p.key, repeat: false, shift: p.shift, ctrl: false, alt: false, meta: false });
};

/** A save opened as the scene says: centred, keys, clicks, then the keys after the clicks. */
export async function openScene(mods, registry, root, scene, size = {}) {
  const blob = new Uint8Array(readFileSync(join(root, scene.save)));
  const { game } = await mods.shot.screenOfSave(blob, {
    registry,
    centre: { x: scene.centre[0], y: scene.centre[1], z: scene.z ?? 27 },
    keys: scene.keys ?? [],
    clicks: (scene.clicks ?? []).map(([x, y]) => ({ x, y })),
    ...(scene.steps === undefined ? {} : { steps: scene.steps }),
    ...size,
  });
  game.render();
  if (scene.clickFree !== undefined) {
    // Click a tile of the zone or building at `clickFree` that no creature stands on: a click on a
    // creature opens the creature, not the tile's list.
    const { C } = mods.components;
    const readers = game.host.readers;
    const map = readers.map;
    const at = map.index(scene.clickFree[0], scene.clickFree[1], scene.z ?? 27);
    const b = readers.of('14');
    const zone = b.zoneAt(at);
    const building = b.at(at);
    const tiles = zone !== 0 ? b.zone(zone).tiles : building !== 0 ? b.get(building).footprint : [at];
    const free = tiles.find((i) => !readers.entities.at(i).some((e) => readers.entities.has(e, C.Creature))) ?? at;
    const p = map.unpack(free);
    const where = game.cellCenter(p.x - game.ui.camX, p.y - game.ui.camY);
    const action = { x: where.x, y: where.y, button: 0, shift: false, ctrl: false, alt: false, meta: false };
    game.pointerDown(action);
    game.pointerUp(action);
    game.render();
  }
  if (scene.pick !== undefined) {
    // A click lists the tile's things; open the one whose row matches (its number varies with what lies there).
    const side = game.compositor.layout.sidebar;
    const line = textOf(game, side).find((l) => /^\s*\d /.test(l) && scene.pick.test(l));
    if (line !== undefined) press(game, line.trim()[0]);
  }
  for (const k of scene.keysAfter ?? []) press(game, k);
  game.render();
  return game;
}

/** The text of a rectangle of the screen, one string a row, the panel's border dropped. */
export function textOf(game, rect, { border = true } = {}) {
  const rows = game.textRows();
  const out = [];
  for (let r = rect.row; r < rect.row + rect.rows; r += 1) {
    const line = Array.from(rows[r] ?? '').slice(rect.col + (border ? 1 : 0), rect.col + rect.cols).join('');
    out.push(line.replace(/\s+$/, ''));
  }
  while (out.length > 0 && out[out.length - 1] === '') out.pop();
  return out;
}

/** The sidebar, the log strip and the status rows of a game's screen. */
export function screenText(game) {
  const layout = game.compositor.layout;
  return {
    sidebar: layout.sidebar === undefined || layout.sidebar === null ? [] : textOf(game, layout.sidebar),
    log: textOf(game, layout.log, { border: false }),
    status: textOf(game, layout.status, { border: false }),
  };
}

/** Each tile of a cols x rows window of the map, centred on (cx, cy, z), read from the readers. */
export function mapWindow(mods, registry, game, cx, cy, z, cols, rows) {
  const { C } = mods.components;
  const { TileKind, TileFlag } = mods.map3d; // the fluid byte: bits 0-2 level, bit 3 magma
  const { toHex } = mods.palette;
  const readers = game.host.readers;
  const map = readers.map;
  const compositor = game.compositor;
  const buildings = readers.has('14') ? readers.of('14') : null;
  const itemsReader = readers.has('13') ? readers.of('13') : null;
  const itemTable = registry.table('items');
  const buildingTable = registry.table('buildings');
  const materials = registry.table('materials');
  const species = registry.table('creatures');
  const dwarvesReader = readers.has('10') ? readers.of('10') : null;
  const kindName = Object.fromEntries(Object.entries(TileKind).filter(([, v]) => typeof v === 'number').map(([k, v]) => [v, k.toLowerCase()]));
  const camX = Math.max(0, Math.min(map.w - cols, cx - Math.floor(cols / 2)));
  const camY = Math.max(0, Math.min(map.h - rows, cy - Math.floor(rows / 2)));
  // Prime the compositor's frame for this readers set (composeMapCell does it on the first call).
  compositor.composeMapCell(readers, map.index(camX, camY, z), camX, camY, z, readers.calendar.isDaylight);
  const tiles = [];
  const creatures = [];
  const zones = {};
  const seenBuildings = {};
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = camX + col;
      const y = camY + row;
      if (!map.inBounds(x, y, z)) { tiles.push(null); continue; }
      const i = map.index(x, y, z);
      const flags = map.flagsAt(i);
      const cell = compositor.composeMapCell(readers, i, x, y, z, readers.calendar.isDaylight);
      const terrain = compositor.terrainCell(map, i);
      const t = {
        k: kindName[map.kindAt(i)],
        d: (flags & TileFlag.Discovered) !== 0 ? 1 : 0,
        m: toHex(terrain.fg),
        mat: materials.byIndex(map.materialAt(i))?.name ?? '',
        f: [
          (flags & TileFlag.Smoothed) !== 0 ? 's' : '',
          (flags & TileFlag.Constructed) !== 0 ? 'c' : '',
          (flags & TileFlag.Engraved) !== 0 ? 'e' : '',
          (flags & TileFlag.Grass) !== 0 ? 'g' : '',
          (flags & TileFlag.Outdoor) !== 0 ? 'o' : '',
          (flags & TileFlag.Mud) !== 0 ? 'm' : '',
          (flags & TileFlag.Snow) !== 0 ? 'w' : '',
        ].join(''),
        // The colour the game draws the tile in today, for the tiles the mock has no art for.
        fg: toHex(cell.fg),
        bg: toHex(cell.bg),
      };
      const level = map.fluidLevelAt(i);
      if (level > 0) t.fl = { level, magma: (map.fluidAt(i) & 8) !== 0 };
      if (map.kindAt(i) === TileKind.Open) {
        // What the game's look-down shows through an open tile: the first tile below that is not open.
        for (let k = 1; k <= 3 && z - k >= 0; k += 1) {
          const j = map.index(x, y, z - k);
          const lv = map.fluidLevelAt(j);
          if (map.kindAt(j) !== TileKind.Open || lv > 0) {
            t.below = { k: kindName[map.kindAt(j)], depth: k, m: toHex(compositor.terrainCell(map, j).fg), ...(lv > 0 ? { fl: { level: lv, magma: (map.fluidAt(j) & 8) !== 0 } } : {}) };
            break;
          }
        }
      }
      if (buildings !== null) {
        const zone = buildings.zoneAt(i);
        if (zone !== 0) {
          const zv = buildings.zone(zone);
          t.z = zone;
          zones[zone] ??= { id: zone, type: zv?.type ?? '', tiles: zv?.tiles.length ?? 0 };
        }
        const bid = buildings.at(i);
        if (bid !== 0) {
          const b = buildings.get(bid);
          if (b !== undefined) {
            const cells = b.footprint.map((ft) => map.unpack(ft));
            const minX = Math.min(...cells.map((c) => c.x));
            const minY = Math.min(...cells.map((c) => c.y));
            const row0 = buildingTable.byId(b.typeId);
            t.b = { id: bid, type: b.typeId, cat: row0?.category ?? '', dx: x - minX, dy: y - minY, w: Math.max(...cells.map((c) => c.x)) - minX + 1, h: Math.max(...cells.map((c) => c.y)) - minY + 1, state: b.state, mat: materials.byIndex(b.material)?.name ?? '', fg: toHex(cell.fg) };
            seenBuildings[bid] = { id: bid, type: b.typeId, name: row0?.name ?? b.typeId, x: minX, y: minY };
          }
        }
      }
      if (itemsReader !== null) {
        const here = [];
        for (const id of readers.entities.at(i)) {
          if (!readers.entities.has(id, C.Item)) continue;
          const it = itemsReader.get(id);
          if (it === undefined) continue;
          const row0 = itemTable.byIndex(it.type);
          here.push({ id: row0?.id ?? '', cat: row0?.category ?? '', name: row0?.name ?? '', mat: materials.byIndex(it.material)?.name ?? '', count: it.count ?? 1, value: itemsReader.value(id) });
        }
        if (here.length > 0) {
          here.sort((a, b) => b.value - a.value);
          t.it = here[0];
          t.itn = here.length;
        }
      }
      const top = compositor.topCreature(i);
      if (top !== null) {
        const c = readers.entities.get(top, C.Creature);
        const rank = ['dwarf', 'hostile', 'tame', 'wild', 'vermin'][compositor.rankOf(readers, top)] ?? 'wild';
        const brain = readers.entities.get(top, C.Brain);
        const sp = species.byIndex(c?.species ?? -1);
        const state = toHex(compositor.stateColor(readers, top));
        const entry = { id: top, col, row, rank, species: sp?.id ?? '', speciesName: sp?.name ?? '', name: c?.name ?? '', activity: brain?.activity ?? '', state, here: readers.entities.at(i).filter((e) => readers.entities.has(e, C.Creature)).length };
        if (rank === 'dwarf' && dwarvesReader !== null && typeof dwarvesReader.activityText === 'function') {
          try { entry.activityText = dwarvesReader.activityText(top); } catch { /* not every reader has it */ }
        }
        t.cr = creatures.length;
        creatures.push(entry);
      }
      tiles.push(t);
    }
  }
  return { camX, camY, z, cols, rows, tiles, creatures, zones, buildings: Object.values(seenBuildings) };
}

/** The whole level at one colour a tile, as the game draws it (for the minimap): `rrggbb` joined. */
export function minimap(game, z) {
  const readers = game.host.readers;
  const map = readers.map;
  const compositor = game.compositor;
  const out = [];
  for (let y = 0; y < map.h; y += 1) {
    for (let x = 0; x < map.w; x += 1) {
      const cell = compositor.composeMapCell(readers, map.index(x, y, z), x, y, z, readers.calendar.isDaylight);
      const blank = cell.glyph === 0 || cell.glyph === 32;
      const fg = cell.fg;
      const bg = cell.bg;
      const mix = (sh) => Math.round(((fg >> sh) & 255) * 0.6 + ((bg >> sh) & 255) * 0.4);
      const rgb = blank ? bg : (mix(16) << 16) | (mix(8) << 8) | mix(0);
      out.push(rgb.toString(16).padStart(6, '0'));
    }
  }
  return { w: map.w, h: map.h, data: out.join('') };
}

/** What a stockpile holds, by item name, read from the items on its tiles. */
export function stockpileContents(mods, registry, game, zoneId) {
  const { C } = mods.components;
  const readers = game.host.readers;
  const zone = readers.of('14').zone(zoneId);
  const it = readers.of('13');
  const itemTable = registry.table('items');
  const materials = registry.table('materials');
  const counts = new Map();
  for (const tile of zone?.tiles ?? []) {
    for (const id of readers.entities.at(tile)) {
      if (!readers.entities.has(id, C.Item)) continue;
      const item = it.get(id);
      if (item === undefined) continue;
      const row = itemTable.byIndex(item.type);
      const name = `${materials.byIndex(item.material)?.name ?? ''} ${row?.name ?? ''}`.trim();
      const key = `${row?.id}|${name}`;
      const prev = counts.get(key) ?? { id: row?.id, cat: row?.category ?? '', name, count: 0 };
      prev.count += item.count ?? 1;
      counts.set(key, prev);
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count);
}

/** Every hostile creature on a level: where it is, what it is, what it does. */
export function hostiles(mods, registry, game) {
  const { C } = mods.components;
  const readers = game.host.readers;
  const species = registry.table('creatures');
  const out = [];
  for (const id of readers.entities.with(C.Creature, C.Position)) {
    const c = readers.entities.get(id, C.Creature);
    if (!(c.faction.startsWith('hostile') || c.faction === 'deep')) continue;
    const p = readers.entities.get(id, C.Position);
    out.push({ id, name: c.name, species: species.byIndex(c.species)?.name ?? '', x: p.x, y: p.y, z: p.z });
  }
  return out;
}
