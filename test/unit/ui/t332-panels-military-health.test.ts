/**
 * T-332: what the Military, Threats, hospital Zones, Look and combat Log panels say for a fixed
 * state. They were stored cell buffers (T-M6-16); each assertion now names what a row means. The
 * fortress: seed `m6-panels`, a squad of one in training, a two-tile hospital zone, one admitted
 * patient with an infected, bandaged cut, and the first attack of an engagement in the log.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { C } from '@core/components';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import { drawMilitaryPanel } from '@ui/panels/military';
import { drawThreatsPanel } from '@ui/panels/threats';
import { drawZonesPanel } from '@ui/panels/zones';
import { drawCreatureView } from '@ui/panels/look';
import { drawLogPanel } from '@ui/panels/log';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import type { Surface } from '@ui/surface';
import { fgOfText, hexOf, surface, theme } from './ui-fixture';

type PanelName = 'military' | 'threats' | 'hospital' | 'look' | 'combat_log';
let game: Game;
let patientName = '';
let lookId = 0;

function draw(which: PanelName): Surface {
  // The military panel's squad has one more row, its status line (T-771), and its Stance row under
  // the barracks, with two under it on what the stance is good for: 36 rows hold all its lines,
  // which scroll on a shorter panel (T-1254). A dwarf's view has two more for what the hall tells of it (T-1826).
  const height = which === 'military' ? 36 : which === 'look' ? 34 : 32;
  const s = surface(36, height);
  const rect = { col: 0, row: 0, cols: 36, rows: height };
  const f = game.fortress;
  if (which === 'military') drawMilitaryPanel(s, rect, f.military, f.ctx);
  else if (which === 'threats') drawThreatsPanel(s, rect, f.threats, f.ctx);
  else if (which === 'hospital') drawZonesPanel(s, rect, f.zones, f.ctx);
  else if (which === 'look') drawCreatureView(s, rect, f.ctx.readers, f.ctx.registry, f.ctx.strings, lookId, 32);
  else drawLogPanel(s, rect, f.log.lines, 2, f.ctx.strings, f.ctx.readers.calendar.tick, () => {});
  return s;
}

function render(which: PanelName): string[] {
  return draw(which).lines().map((line) => line.trimEnd().replace(/^ /, ''));
}

describe('T-332 panels: military, threats, hospital, creature health, and combat log', () => {
  beforeAll(async () => {
    game = new Game({ canvas: new MockCanvas(), seed: 'm6-panels', registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
    await game.start({ embark: 'default' });
    const map = game.host.readers.map;
    const z = game.ui.z;

    // 1. Create a squad with member and training mode. The wagon's iron spear is forbidden, so the
    // member has no weapon to claim and the stock line shows.
    const spear = game.fortress.ctx.registry.table('items').index('spear');
    for (const itemId of game.host.readers.entities.with(C.Item)) {
      if (game.host.readers.entities.get(itemId, C.Item)?.type === spear) game.host.submit({ type: 'ForbidItem', itemId, on: true });
    }
    // Everybody digs and fells, as before the founders' trades (T-1848): with the miners in the squad others want the tools.
    for (const dwarfId of game.host.readers.of<{ list(): number[] }>('10').list()) for (const labor of ['mining', 'woodcutting']) game.host.submit({ type: 'SetLabor', dwarfId, labor, on: true });
    game.host.submit({ type: 'CreateSquad', name: 'The Hearthguard' });
    game.host.step(1);
    const squadId = game.host.readers.of<CombatReader>('16').squads()[0]?.id ?? 0;
    const dwarves = game.host.readers.of<{ list(): number[] }>('10').list();
    const dwarfId = dwarves[0] ?? 0;
    if (dwarfId !== 0 && squadId !== 0) {
      game.host.submit({ type: 'SetSquadMembers', squadId, members: [dwarfId] });
      game.host.submit({ type: 'SetSquadMode', squadId, mode: 'train' });
    }

    // 2. Create hospital zone
    const hospTiles = [map.index(40, 31, z), map.index(41, 31, z)];
    game.host.submit({ type: 'CreateZone', zoneType: 'hospital', tiles: hospTiles });
    game.host.step(1);
    const hospZoneId = game.host.readers.of<BuildingsReader>('14').zoneAt(hospTiles[0] as number);
    game.fortress.zones.selected = hospZoneId;

    // 3. Add wound and make patient for look panel
    if (dwarfId !== 0) {
      const body = game.host.world.entities.get(dwarfId, C.Body);
      if (body) {
        body.parts[2]!.wounds.push({
          type: 'cut',
          severity: 'serious',
          bleed: 0,
          pain: 10,
          healRemaining: 2000,
          damage: 10,
          bandaged: true,
          sutured: false,
          splinted: false,
          cleaned: false,
          dressed: false,
          // A bandaged, low-pain cut stays admitted because it still needs infection care.
          infected: true,
          infectedSince: 0,
          createdTick: 0,
        });
        body.diagnosed = true;
      }
      game.host.world.entities.add(dwarfId, C.Patient, { hospitalZoneId: hospZoneId, bedId: 0, needs: ['rest'], admittedTick: 0 });
      lookId = dwarfId;
    }

    // 4. Add a blow to the combat tab.
    game.host.world.emit({
      type: 'AttackResolved',
      attackerId: dwarfId,
      defenderId: dwarves[1] ?? dwarfId,
      part: 'head',
      damageType: 'edge',
      amount: 5,
      outcome: 'hit',
    });
    game.host.step(1);
    patientName = game.host.readers.entities.get(lookId, C.Creature)?.name ?? '';
  });

  it('Military shows the alert and what it means, the squad table, and the selected squad with its mode, members, gear and orders', () => {
    const rows = render('military');
    expect(rows[0]).toBe('Alert: Calm');
    expect(rows[1]).toBe('[1] Calm  [2] Watch  [3] Hearth');
    // The squad on Train works no job, so the Calm line names it (T-718).
    expect(rows.slice(2, 4)).toEqual(['Calm: everyone works but 1 in The', 'Hearthguard (Train).']);
    expect(rows[5]).toMatch(/^Squad +Size +Mode$/);
    expect(rows[6]).toMatch(/^The Hearthguard +1\/6 +train$/);
    expect(rows[7]).toBe('[+] new squad  [x] disband');
    expect(rows[8]).toMatch(/^─+ The Hearthguard ─+$/);
    expect(rows[9]).toBe('Leader  none');
    expect(rows[10]?.trim()).toBe('[l] pick  [n] rename');
    expect(rows[11]).toBe('Mode: train');
    expect(rows[12]).toBe('[o] Off [t] Train [v] Active');
    // What Train costs, with no barracks to drill at (T-718); a key stays with its word (T-729).
    expect(rows.slice(13, 17)).toEqual(['1 dwarf off work, and with no', '  barracks they cannot drill:', '  [z] Barracks, then [b], or', '  [o] Off.']);
    expect(rows[17]).toMatch(/^Members \S+ \S+\.$/);
    expect(rows[18]?.trim()).toBe('[a] add  [r] remove');
    // What the member is doing now: it is an admitted patient, with no bed, on the open ground (T-771, T-1603).
    expect(rows[19]).toBe('Now: 1 wounded, outdoors');
    // The member holds nothing, and the stock has no weapon but the tools the workers need.
    expect(rows[20]).toMatch(/^Armed 0 of 1 · unarmed: \S+ \S+\.$/);
    expect(rows[21]).toBe('Only 3 work tools: order a weapon');
    expect(rows[22]).toBe('  ([Esc] then [o]) or buy one.');
    expect(rows[23]).toBe('Gear [w] weapon [any ▼]');
    expect(rows[24]?.trim()).toBe('[g] armor [any ▼]');
    expect(rows[25]?.trim()).toBe('[j] ranged');
    expect(rows[26]?.trim()).toBe('[S-d] draughts: none');
    expect(rows[27]).toBe('Station none');
    expect(rows[28]?.trim()).toBe('[s] set  [c] clear');
    expect(rows[29]).toBe('Patrol none [p] add [y] clear');
    expect(rows[30]).toBe('Orders [S-k] kill [f] follow');
    expect(rows[31]?.trim()).toBe('[q] cancel orders');
    // On Train with no barracks the row is the plain one, in the alert colour; the warning is the mode line's (T-729).
    expect(rows[32]?.trim()).toBe('No barracks  [b] assign');
    expect(rows[33]).toBe('Stance [i] pursue: chase foes');
    expect(rows.slice(34, 36)).toEqual(['  For open ground: they go out to', '  any foe they see, archers too.']);
  });

  it('Threats gives peril and renown, the active threats, the next arrivals and the state of each cavern', () => {
    const rows = render('threats');
    expect(rows[0]).toMatch(/^Peril \d+$/);
    // Renown and its parts (18 § Renown), wrapped under itself.
    expect(rows.slice(1, 3).join(' ')).toMatch(/^Renown \d+: goods \d+, trade \d+, people \d+$/);
    // The quiet hall (T-1565), wrapped under itself (T-703), and under it the two rows of what does come there (T-1570).
    const text = rows.slice(3, rows.indexOf('Active: none')).join(' ');
    expect(text).toMatch(/^A quiet region: no armed party comes here, whatever the hall is worth\.$/);
    const at = rows.indexOf('Active: none') + 1;
    expect(rows.slice(at, at + 6).map((l) => l.trim())).toEqual(['Thieves: one, now and then.', 'A dwarf sees a thief 6 tiles', 'off, a trained dog 10. A locked', 'door stops it.', 'Great beasts: none come to a quiet', 'region.']);
    expect(rows[at + 6]).toMatch(/^─+ Caverns ─+$/);
    expect(rows.slice(at + 7, at + 11)).toEqual(['1: sealed, its floor some 15', 'levels under the grass', '2: sealed', '3: sealed']);
  });

  it('a selected hospital zone says what its room lacks and who is admitted', () => {
    const rows = render('hospital');
    expect(rows[0]).toBe('[y] zones menu');
    expect(rows[1]).toMatch(/^─+ Hospital #\d+ · 2 tiles ─+$/);
    expect(rows[2]).toMatch(/^Room: Bare \(score \d+\)$/);
    expect(rows[3]).toBe('tiles 0 walls 0 furn. 0 size 2');
    expect(rows[4]).toMatch(/^Not enclosed: \d+ open border tiles$/);
    expect(rows[5]).toBe('[g] go to the open border');
    expect(rows[6]).toBe('Needs a bed');
    expect(rows[7]).toBe('Needs a chest');
    // What is missing is drawn in the warning colour, not the plain text colour.
    const s = draw('hospital');
    expect(fgOfText(s, 6, 'Needs a bed')).toBe(hexOf(theme.bad));
    expect(fgOfText(s, 7, 'Needs a chest')).toBe(hexOf(theme.bad));
    expect(fgOfText(s, 2, 'Room:')).not.toBe(hexOf(theme.bad));
    // T-788: the beds against the living dwarves, wrapped under itself, then the other furniture.
    expect(rows.slice(8, 10)).toEqual(['Beds: 0 for 7 dwarves (aim for 1', '  in 10)']);
    expect(fgOfText(s, 8, 'Beds:')).toBe(hexOf(theme.alert));
    expect(rows[10]).toBe('Traction: 0  Chests: 0');
    expect(rows[11]).toBe('Supplies (current / wanted):');
    expect(rows.slice(12, 22).map((row) => row.replace(/ +\[-\]\[\+\]$/, ''))).toEqual([
      'Cloth: 0/6', 'Bandages: 0/4', 'Thread: 0/5', 'Splints: 0/4', 'Crutches: 0/2', 'Brightleaf: 0/6', 'Buckets: 0/2', 'Honey: 0/0',
      'Soap: 0/0', 'Brimstone salve: 0/0',
    ]);
    for (const row of rows.slice(12, 22)) expect(row).toMatch(/\[-\]\[\+\]$/);
    // T-1837: with bandages wanted and only cloth to be had, that cloth serves, wrapped under itself.
    expect(rows.slice(22, 25).join(' ').replace(/ +/g, ' ')).toBe("No bandages: cloth serves, a whole one to a wound. A clothier's shop cuts four from one.");
    expect(rows[25]).toBe('Patients:');
    expect(rows[26]).toContain(`${patientName}: suturing`);
    expect(rows[31]).toBe('[x] remove zone  [e] resize');
  });

  it('Look names the creature, its activity, needs, skills, mood, blood and pain, the missing care, and every body part', () => {
    const rows = render('look');
    expect(patientName).toMatch(/^\S+ \S+$/);
    // The identity line: the profession of the best skill, the age and the squad.
    expect(rows[0]).toBe('Miner · adult · The Hearthguard');
    expect(rows[1]).toBe('Activity: Resting where it lies');
    // Where it is now, read each frame, then the sections under a rule.
    expect(rows[2]).toMatch(/^At \(\d+, \d+, z32\)$/);
    expect(rows[3]).toMatch(/^─+$/);
    expect(rows[4]).toBe('Needs');
    expect(rows.slice(5, 9)).toEqual([
      'hunger  ░░░░  20 thirst  ░░░░  20', 'rest    ░░░░  20 social  ░░░░  20', 'comfort ░░░░  20 purpose ░░░░  20', 'joy     ░░░░  20',
    ]);
    expect(rows[9]).toBe('Skills');
    // Each skill has its progress to the next level as a bar.
    expect(rows.slice(10, 13)).toEqual(['  Axe 2 (Novice) ░░░░░', '  Building 3 (Novice) ░░░░░', '  Mining 5 (Adequate) ░░░░░']);
    // The attributes, the traits and the productivity follow the skills.
    expect(rows[13]).toMatch(/^Str \d+ Agi \d+ Tou \d+ End \d+ Wil \d+$/);
    expect(rows[14]).toMatch(/^Wit \d+ Cha \d+$/);
    // Three traits wrap under the first word.
    expect(`${rows[15]} ${rows[16]?.trim()}`).toMatch(/^Personality \w+, \w+, \w+$/);
    expect(rows[16]).toMatch(/^ {12}\w/);
    // T-848: a dwarf's likes follow its personality.
    expect(rows[17]).toMatch(/^Likes \S/);
    expect(rows[18]).toMatch(/^Productivity \d+%$/);
    // T-1826: what the hall tells of it.
    expect(rows.splice(19, 2)).toEqual([expect.stringMatching(/^What the hall tells of h(im|er)$/), '  Came with the first wagon.']);
    expect(rows[19]).toMatch(/^Mood: Fine \(\d+\)$/);
    // A thought that rounds to 0 ("0 The Thane sleeps in a hovel.") is not listed: the health follows the mood.
    expect(rows[20]).toMatch(/^Health: Blood 100%, Pain \d+$/);
    expect(rows[21]).toBe('Care: no free hospital bed.');
    expect(rows[22]).toBe('  Conscious');
    expect(rows[23]).toMatch(/^ {2}head ▓+ 30\/30 hp$/);
    expect(rows[24]).toMatch(/^ {2}torso ▓+ 60\/60 hp$/);
    expect(rows[25]).toMatch(/^ {2}left arm ▓+ 36\/36 hp$/);
    // The wound is listed under the part it is on, with its dressing and its infection, wrapped and never cut.
    expect(rows[26]).toBe('    serious cut (bandaged,');
    expect(rows[27]).toBe('      infected)');
  });

  it('the combat log names the tabs and shows a blow with its sender, damage and kind', () => {
    const rows = render('combat_log');
    expect(rows[0]).toBe('[1] All  [2] Alerts  [3] Combat');
    expect(rows[2]).toMatch(/^Sp 1 \S+ hits \S+: 5 edge\.$/);
    // A blow is a note, in the note colour; a blow between two dwarves is no engagement of the fortress.
    expect(fgOfText(draw('combat_log'), 2, ' hits ')).toBe(hexOf(theme.note));
  });
});
