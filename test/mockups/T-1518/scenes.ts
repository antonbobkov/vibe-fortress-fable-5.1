/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1518's scenes, mock-up code, NOT FOR MASTER. */
import { Stage, type Picture } from './mock';

type Out = (name: string, p: Picture) => void;
const SAVES = (globalThis as any).__SAVES as string;
const CARAVAN = `${SAVES}/t-playtest-29-shots/saves/savanna-sp21-y2-gloam.deepholm`;
const RAID = `${SAVES}/t-playtest-32-shots/saves/ashvale-au13-breach2.deepholm`;

export const SCENES: Record<string, (out: Out) => Promise<void>> = {};

SCENES['base'] = async (out) => {
  for (const mode of ['graphics', 'glyphs'] as const) {
    const s = await Stage.open(CARAVAN, mode);
    s.centre(55, 59, 24);
    s.key('s');
    out(`${mode}-stock`, s.shot());
    s.key('Esc', 'u');
    s.centre(45, 39, 28);
    out(`${mode}-units`, s.shot());
  }
};

import { C, TileKind, MOCK, reset, registry, type MockArt, type Mode } from './mock';

const t = (name: string, points: number, line: string): { name: string; points: number; line: string } => ({ name, points, line });
/** The artifacts of the pictures: names, lines and numbers of the design. */
export const ARTS: Record<string, MockArt & { type: string; mat: string; quality: number }> = {
  stormfell: { name: 'Stormfell', item: 'bronze great axe', type: 'great_axe', mat: 'bronze', quality: 4,
    traits: [t('Bloodletter', 3, 'Wounds it makes bleed at twice the rate.'), t('Bat-killer', 1, '+50% damage to bats.')], from: 'Made Year 4 by Brynja Coldhammer', kills: 14, bearer: 'Asa Forgehall', bearers: [] },
  coldward: { name: 'Coldward', item: 'iron helm', type: 'helm', mat: 'iron', quality: 3, traits: [t('Stalwart', 3, '+5 armour.')], from: 'From a vault, Year 3' },
  deephand: { name: 'Deephand', item: 'steel pick', type: 'pick', mat: 'steel', quality: 3, traits: [t('Rock-eager', 3, 'Digs at twice the pace.')], from: 'Bought from the Mountainhome, Year 3' },
  mirebrow: { name: 'Mirebrow', item: 'iron mace', type: 'mace', mat: 'iron', quality: 2,
    traits: [t('Old edge', 3, 'Its blows do 30% more damage.'), t('Dread-song', 2, 'A kill with it counts twice for morale.')], quirk: t('Gloam-forged', -1, 'Its bearer does not like carrying it: -2.'), from: 'Taken Year 5 from a gloam captain' },
  grimsong: { name: 'Grimsong', item: 'deepsilver maul', type: 'maul', mat: 'deepsilver', quality: 5,
    traits: [t('Light in the hand', 3, 'Strikes as a weapon three sizes smaller.'), t('Thirsting', 2, "+40% damage. Its bearer's thirst rises twice as fast."), t('Giant-killer', 3, '+50% damage to anything of size 100 or more.')],
    quirk: t('Storm-called', -2, 'Outdoors in a storm, lightning looks for its bearer first.'), from: "From the king's tomb, Year 6" },
};

function make(s: Stage, key: string, x: number, y: number, z: number): number {
  const a = ARTS[key]!;
  return s.art(s.item(a.type, a.mat, x, y, z, 1, a.quality), a);
}

/** A dwarf (or a captain) holds it: the weapon's slot of its kit. */
function hold(s: Stage, who: number, item: number): void {
  const eq = s.e.get(who, C.Equipment);
  const old = eq.weapon;
  if (old !== 0) s.e.destroy(old);
  eq.weapon = item;
  const it = s.e.get(item, C.Item);
  it.carriedBy = who;
  s.e.remove(item, C.Position);
}

function calm(s: Stage): void {
  for (const id of s.e.with(C.Hostile)) s.e.destroy(id);
  s.ui.log.lines.length = 0;
}

const MODES: readonly Mode[] = ['graphics', 'glyphs'];

SCENES['mark'] = async (out) => {
  for (const mode of MODES) {
    reset();
    const s = await Stage.open(CARAVAN, mode);
    calm(s);
    s.hour(13);
    const Z = 24;
    // A full stockpile: 25 tiles of goods, gold and brass among them, three artifacts.
    const pile: number[] = [];
    const b14 = s.world.readers.of('14');
    for (let y = 52; y <= 66; y += 1) for (let x = 48; x <= 62; x += 1) { const zn = b14.zoneAt(s.at(x, y, Z)); if (zn !== 0 && zn === b14.zoneAt(s.at(55, 59, Z))) pile.push(s.at(x, y, Z)); }
    for (const id of s.e.with(C.Item, C.Position)) { const p = s.e.get(id, C.Position); if (pile.includes(s.at(p.x, p.y, p.z))) s.e.destroy(id); }
    const goods: [string, string][] = [['bar', 'gold'], ['axe', 'iron'], ['shield', 'oak'], ['mace', 'bronze'], ['bar', 'brass'], ['helm', 'bronze'], ['mail_shirt', 'iron'], ['ring', 'gold'], ['short_sword', 'steel'], ['bar', 'iron'],
      ['great_axe', 'iron'], ['spear', 'bronze'], ['crossbow', 'oak'], ['pick', 'copper'], ['cut_gem', 'amethyst'], ['statue', 'gold'], ['breastplate', 'steel'], ['warhammer', 'iron'], ['bar', 'gold'], ['greaves', 'iron'], ['maul', 'bronze'], ['amulet', 'gold']];
    const has = (id: string): boolean => registry.table('items').has(id);
    const spots: Record<number, string> = { 7: 'stormfell', 13: 'coldward', 16: 'deephand' };
    pile.forEach((i, k) => {
      const p = s.map.unpack(i);
      if (spots[k] !== undefined) make(s, spots[k]!, p.x, p.y, p.z);
      else { const g = goods[k % goods.length]!; s.item(has(g[0]) ? g[0] : 'mug', registry.table('materials').has(g[1]) ? g[1] : 'iron', p.x, p.y, p.z, 1); }
    });
    // On stone, among the stones; a dwarf with one in hand beside two armed ones.
    make(s, 'mirebrow', 49, 55, Z);
    const dw = s.dwarves();
    const d = [...dw.slice(1), dw[0]!];
    dw.forEach((id, k) => s.move(id, 46 + k, 50, Z));
    d.slice(0, 5).forEach((id, k) => s.move(id, [50, 52, 48, 56, 51][k]!, [57, 58, 58, 55, 54][k]!, Z));
    const grim = make(s, 'grimsong', 50, 57, Z);
    hold(s, d[0]!, grim);
    hold(s, d[1]!, s.item('axe', 'iron', 52, 58, Z));
    hold(s, d[2]!, s.item('mace', 'bronze', 48, 58, Z));
    for (const opt of ['now', 'A', 'B', 'C']) {
      MOCK.opt = opt === 'now' ? {} : { mark: opt, bear: opt };
      s.centre(53, 58, Z);
      out(`${mode}-hall-${opt}`, s.shot());
    }
    // On grass: by day and by night, three of them among flowers and logs.
    const G = 28;
    make(s, 'stormfell', 40, 43, G); make(s, 'deephand', 44, 45, G); make(s, 'coldward', 38, 46, G);
    s.item('log', 'oak', 41, 45, G); s.item('great_axe', 'bronze', 43, 43, G); s.item('bar', 'gold', 39, 44, G);
    const grim2 = make(s, 'grimsong', 42, 47, G);
    s.move(d[0]!, 42, 47, G); hold(s, d[0]!, grim2);
    s.move(d[1]!, 40, 47, G);
    for (const h of [13, 1]) {
      s.hour(h);
      for (const opt of ['now', 'A', 'B', 'C']) {
        MOCK.opt = opt === 'now' ? {} : { mark: opt, bear: opt };
        s.centre(41, 45, G);
        out(`${mode}-grass${h}-${opt}`, s.shot());
      }
    }
  }
};

const GOLD = 0xffd24a;
const AMBER = 0xffb700;
const WHITE = 0xffffff;

SCENES['captain'] = async (out) => {
  for (const mode of MODES) {
    reset();
    const s = await Stage.open(RAID, mode);
    s.hour(11);
    s.ui.log.lines.length = 0;
    const cap = s.e.with(C.Hostile, C.Position).find((id: number) => registry.table<{ id: string }>('creatures').byIndex(s.e.get(id, C.Creature).species)?.id === 'gloam_captain') as number;
    const threats = s.world.readers.of('18');
    const partyId = s.e.get(cap, C.Hostile).partyId;
    const p = threats.party(partyId);
    // The band out on open ground round its captain, as it comes to the hall.
    const cx = 54, cy = 32;
    let z = 0;
    for (let k = 47; k > 0; k -= 1) if (s.map.kindAt(s.at(cx, cy, k)) !== TileKind.Open) { z = k; break; }
    let n = 0;
    const cells: [number, number][] = [];
    for (let r = 1; r < 12; r += 1) for (let y = cy - r; y <= cy + r; y += 1) for (let x = cx - r; x <= cx + r; x += 1) if (r > 2 && Math.max(Math.abs(x - cx), Math.abs(y - cy)) === r && (x + 3 * y) % 7 === 0 && s.map.kindAt(s.at(x, y, z)) === TileKind.Floor) cells.push([x, y]);
    s.move(cap, cx, cy, z);
    for (const m of p.members) if (m !== cap && s.e.alive(m) && s.e.has(m, C.Position) && n < cells.length) { s.move(m, cells[n]![0], cells[n]![1], z); n += 1; }
    const it = make(s, 'mirebrow', cx, cy, z);
    hold(s, cap, it);
    console.log(mode, 'z', z, 'cap', cap, 'placed', n, 'arrives', partyId);
    s.centre(cx, cy, z);
    for (const opt of ['now', 'A', 'B', 'C']) {
      MOCK.opt = opt === 'now' ? {} : { mark: opt, bear: opt, captain: opt };
      out(`${mode}-raid-${opt}`, s.shot());
    }
    // The words when they stand on the map: the banner, the tag, the Threats panel and the view of the captain.
    const line = s.ui.log.append('danger', 'A horde of Gloam raiders with a catapult has come to the northern edge!', s.world.calendar.tick, s.at(cx, cy, z));
    s.ui.banner.open(partyId, line);
    const NAME = 'The captain carries Mirebrow, an iron mace.';
    const LINES = ['Its blows do 30% more damage.', 'A kill with it counts twice for morale.'];
    const all = { captain: 'A', mark: 'A', bear: 'A' };
    const looks: Record<string, () => void> = {
      now: () => { MOCK.opt = {}; MOCK.data = {}; },
      A: () => { MOCK.opt = mode === 'graphics' ? all : { captain: 'C', mark: 'B', bear: 'B' }; MOCK.data = { activeLines: [{ text: NAME, fg: GOLD }, ...LINES.map((text) => ({ text, fg: WHITE, indent: 4 }))], bannerLines: [{ text: NAME, fg: GOLD }], tag: { [cap]: 'gloam captain, Mirebrow' }, hostileLines: { [cap]: [{ label: 'Carries', text: 'Mirebrow, an iron mace.', fg: GOLD, more: ` ${LINES.join(' ')}` }] } }; },
      B: () => { MOCK.opt = mode === 'graphics' ? all : { captain: 'B', mark: 'B', bear: 'B' }; MOCK.data = { activeLines: [{ text: NAME, fg: 0xff6060 }], hostileLines: { [cap]: [{ label: 'Carries', text: 'Mirebrow, an iron mace', fg: WHITE }] } }; },
    };
    for (const [opt, set] of Object.entries(looks)) {
      set();
      s.ui.openPanel('threats');
      out(`${mode}-threats-${opt}`, s.shot());
    }
    for (const [opt, set] of Object.entries(looks)) {
      set();
      s.ui.inspectCreature(cap);
      s.centre(cx, cy, z);
      out(`${mode}-look-${opt}`, s.shot());
    }
  }
};

SCENES['warn'] = async (out) => {
  for (const mode of MODES) {
    reset();
    const s = await Stage.open(CARAVAN, mode);
    calm(s);
    s.hour(9);
    s.centre(45, 39, 28);
    const tick = s.world.calendar.tick;
    const D = 'A band of Gloam raiders has been seen at the northern edge. They will come tomorrow.';
    const M = 'Their captain carries Mirebrow, an iron mace.';
    const E = 'Its blows do 30% more damage. A kill with it counts twice for morale.';
    const COMING = { text: 'Coming: a band of Gloam from the north, tomorrow.', fg: AMBER, indent: 0 };
    const says: Record<string, { log: [string, string][]; coming: { text: string; fg: number; indent: number }[] }> = {
      now: { log: [['danger', D]], coming: [COMING] },
      A: { log: [['danger', D], ['alert', `${M} ${E}`]], coming: [COMING, { text: M, fg: GOLD, indent: 2 }, ...E.split(/(?<=\.) /).map((text) => ({ text, fg: WHITE, indent: 4 }))] },
      B: { log: [['danger', `${D} ${M} ${E}`]], coming: [{ ...COMING, text: `${COMING.text} ${M} ${E}` }] },
      C: { log: [['danger', D], ['alert', M]], coming: [COMING, { text: M, fg: GOLD, indent: 2 }] },
    };
    for (const [opt, say] of Object.entries(says)) {
      s.ui.log.lines.length = 0;
      for (const [sev, text] of say.log) s.ui.log.append(sev, text, tick, s.at(45, 5, 28));
      MOCK.data = { comingLines: say.coming };
      s.ui.openPanel('threats');
      out(`${mode}-${opt}`, s.shot());
    }
  }
};

import { ConfirmScreen } from '@ui/screens/confirm';
import { drawOfferBox, type MockStock, type MockListRow, type MockOffer } from '@ui/panels/mock-artifact';

const BEFORE = ['Dagna Ashbrow', 'Urist Flintfoot', 'Kadol Ironhand', 'Brynja Coldhammer', 'Thrain Emberfall', 'Sigrun Deepdelver', 'Orla Stonebrow', 'Balin Greywater'];
/** The longest honest case: three traits, a quirk, a stone, a bearer, eight former bearers. */
const LONG: MockArt = {
  name: 'Mirebrow', item: 'iron mace',
  traits: [t('Old edge', 3, 'Its blows do 30% more damage.'), t('Dread-song', 2, 'A kill with it counts twice for morale.'), t('Kin-warder', 3, 'While its bearer stands, no ally within 3 tiles is put to flight.')],
  quirk: t('Gloam-forged', -1, 'Its bearer does not like carrying it: -2.'),
  from: 'Taken Year 5 from a gloam captain', kills: 31, bearer: 'Asa Forgehall', bearers: BEFORE, stone: 'Ruby set in it: its blows burn.',
};

SCENES['item'] = async (out) => {
  for (const mode of MODES) {
    reset();
    const s = await Stage.open(CARAVAN, mode);
    calm(s);
    s.hour(13);
    const Z = 24;
    const dw = s.dwarves();
    s.e.get(dw[1]!, C.Creature).name = 'Asa Forgehall';
    s.move(dw[1]!, 50, 57, Z);
    const m = s.item('mace', 'iron', 50, 57, Z, 1, 2);
    s.e.get(m, C.Item).name = LONG.name;
    s.e.get(m, C.Item).ownerId = dw[1]!;
    hold(s, dw[1]!, m);
    s.ui.openPanel('look');
    for (const opt of ['now', 'A', 'B', 'C']) {
      MOCK.arts.clear();
      MOCK.opt = {};
      if (opt !== 'now') { MOCK.arts.set(m, LONG); MOCK.opt = { item: opt, mark: mode === 'graphics' ? 'A' : 'B', bear: mode === 'graphics' ? 'A' : 'B' }; }
      MOCK.data = { worth: 708 };
      s.ui.inspectItem?.(m);
      if (s.ui.inspectItem === undefined) s.ui.lookAt = { kind: 'item', id: m };
      s.centre(53, 57, Z);
      out(`${mode}-${opt}`, s.shot());
    }
  }
};

const OFFER: MockOffer = {
  dwarf: 'Brynja Coldhammer', skill: 'Expert weaponsmith',
  art: { name: 'Stormfell', item: 'bronze great axe', from: '', traits: [t('Bloodletter', 3, 'Wounds it makes bleed at twice the rate.'), t('Kin-warder', 3, 'While its bearer stands, no ally within 3 tiles is put to flight.'), t('Bat-killer', 1, '+50% damage to bats.')], quirk: t('Jealous', -1, 'Its bearer will carry no other artifact.') },
  needs: [{ name: 'bronze bars', need: 6, have: 9 }, { name: 'spider venom', need: 1, have: 0 }, { name: 'oak logs (her own)', need: 2, have: 31 }],
  quality: 'Exceptional or better', worth: '2,592 ☼ or more', answer: '28 days', held: '196 days',
};
const LIST: MockListRow[] = [
  { art: 'Stormfell', item: 'a bronze great axe', dwarf: 'Brynja Coldhammer', state: 'offered', needs: OFFER.needs, left: '28 days' },
  { art: 'Coldward', item: 'an iron helm', dwarf: 'Dagna Ashbrow', state: 'held', needs: [{ name: 'iron bars', need: 3, have: 1 }, { name: 'coal bars', need: 2, have: 12 }, { name: 'troll hide', need: 1, have: 0 }], left: '160 days' },
  { art: 'Deephand', item: 'a steel pick', dwarf: 'Kadol Ironhand', state: 'working', needs: [{ name: 'steel bars', need: 4, have: 4 }], left: 'day 2 of 6' },
];

SCENES['idea'] = async (out) => {
  for (const mode of MODES) {
    reset();
    const s = await Stage.open(CARAVAN, mode);
    calm(s);
    s.hour(13);
    const Z = 24;
    const dw = s.dwarves();
    const names = ['Asa Forgehall', 'Brynja Coldhammer', 'Dagna Ashbrow', 'Kadol Ironhand', 'Urist Flintfoot'];
    dw.forEach((id, k) => { if (names[k] !== undefined) s.e.get(id, C.Creature).name = names[k]; });
    [[52, 55], [50, 57], [48, 54], [54, 53], [55, 56], [51, 52], [49, 59], [56, 54]].forEach(([x, y], k) => { if (dw[k] !== undefined) s.move(dw[k]!, x!, y!, Z); });
    MOCK.inspired.set(dw[1]!, 'offered');
    MOCK.inspired.set(dw[2]!, 'held');
    MOCK.inspired.set(dw[3]!, 'working');
    s.ui.openPanel('units');
    s.centre(52, 55, Z);
    s.ui.log.append('alert', 'Brynja Coldhammer is inspired: Stormfell, a bronze great axe. She has a list.', s.world.calendar.tick, s.at(50, 57, Z));
    for (const opt of ['now', 'A', 'B', 'C']) {
      MOCK.opt = opt === 'now' ? {} : { inspired: opt, inspiredList: opt };
      MOCK.data = { beat: 1, list: LIST, resting: 'Resting: Urist Flintfoot, 40 days' };
      out(`${mode}-mark-${opt}`, s.shot());
    }
    const base = { inspired: 'A', inspiredList: 'A' };
    for (const list of ['page', 'section']) { MOCK.opt = { ...base, list }; out(`${mode}-list-${list}`, s.shot()); }
    MOCK.data['offer'] = OFFER;
    for (const offer of ['panel', 'plain', 'box']) {
      MOCK.opt = { ...base, offer };
      if (offer === 'box') s.game.pushScreen(Object.assign(new ConfirmScreen(registry, s.game.strings, 'c_deepsilver', {}, () => undefined), { draw: (q: any) => drawOfferBox(q, OFFER) }));
      out(`${mode}-offer-${offer}`, s.shot());
    }
  }
};

const HELD: MockStock[] = [
  { name: 'Stormfell', item: 'bronze great axe', line: 'borne by Asa Forgehall', short: 'Asa Forgehall', strength: 4, tone: 'borne' },
  { name: 'Mirebrow', item: 'iron mace', line: 'borne by Brynja Coldhammer', short: 'Brynja Coldhammer', strength: 7, tone: 'borne' },
  { name: 'Coldward', item: 'iron helm', line: 'in the stockpile (53,58,z24)', short: 'stockpile', strength: 3 },
  { name: 'Grubmaw', item: 'copper spear', line: 'on the ground (31,60,z28)', short: 'ground', strength: 2 },
  { name: 'Emberhelm', item: 'steel helm', line: 'in a chest, Hall of Ashes', short: 'chest', strength: 5 },
];
const AWAY: MockStock[] = [
  { name: 'Deephand', item: 'steel pick', line: 'with the Gloam since Year 6', short: 'with the Gloam', strength: 3, tone: 'gloam' },
  { name: 'Grimsong', item: 'deepsilver maul', line: 'sold to Mountainhome, Year 5', short: 'sold', strength: 6, tone: 'gone' },
];

SCENES['stocks'] = async (out) => {
  for (const mode of MODES) {
    reset();
    const s = await Stage.open(CARAVAN, mode);
    calm(s);
    s.hour(13);
    s.centre(53, 58, 24);
    s.ui.openPanel('stocks');
    MOCK.data = { held: HELD, away: AWAY };
    for (const opt of ['now', 'A', 'B', 'C']) {
      MOCK.opt = opt === 'now' ? {} : { stocks: opt };
      out(`${mode}-${opt}`, s.shot());
    }
  }
};

SCENES['trade'] = async (out) => {
  for (const mode of MODES) {
    reset();
    const s = await Stage.open(CARAVAN, mode);
    calm(s);
    s.hour(11);
    const depot = s.e.with(C.Building).find((id: number) => registry.table<{ id: string }>('buildings').idOf(s.e.get(id, C.Building).type) === 'trade_depot') as number;
    const dw = s.dwarves();
    dw.forEach((id, k) => s.move(id, 44 + (k % 4), 41, 28));
    const goods = [s.art(s.item('helm', 'iron', 45, 39, 28, 1, 3), { name: 'Rustmourn', item: 'iron helm', from: '', traits: [t('Stalwart', 3, '+5 armour.')], quirk: t('Ill-omened', -1, 'No trader will take it, as goods or as a gift.') }),
      s.art(s.item('mace', 'iron', 45, 39, 28, 1, 2), LONG)];
    for (const [type, mat, n] of [['mug', 'granite', 12], ['axe', 'iron', 1], ['log', 'oak', 3]] as const) if (registry.table('items').has(type)) goods.push(s.item(type, registry.table('materials').has(mat) ? mat : 'iron', 45, 39, 28, n));
    const cars = s.world.readers.of('20');
    void cars;
    const moved = s.world.applyCommand({ type: 'MoveToDepot', itemIds: goods, depotId: depot });
    for (let k = 0; k < 1500 && (k < 5 || s.world.readers.of('20').depotHauls(depot) > 0); k += 1) s.game.host.headless.step(1);
    console.log('hauls', s.world.readers.of('20').depotHauls(depot));
    const ok = s.world.applyCommand({ type: 'TradeOpen', depotId: depot });
    for (let k = 0; k < 3000 && !s.world.readers.of('20').sessionOpen(); k += 1) { s.game.host.headless.step(1); if (k % 50 === 49) s.world.applyCommand({ type: 'TradeOpen', depotId: depot }); }
    s.game.syncTrade?.();
    console.log('move', JSON.stringify(moved), 'open', JSON.stringify(ok), s.world.readers.of('20').sessionOpen());
    s.shot();
    const screen = s.game.top();
    console.log(screen?.id, screen?.goods?.('merchant').length, screen?.goods?.('fortress').map((r: any) => r.name).join('; '));
    // One of the caravan's own picks is the old work.
    const pick = (screen?.goods?.('merchant') ?? []).find((r: any) => registry.table<{ id: string }>('items').idOf(r.type) === 'pick' && registry.table<{ id: string }>('materials').idOf(r.material) === 'steel');
    console.log('old work', pick?.name);
    if (pick !== undefined) { s.art(pick.members[0].id, ARTS['deephand']!); s.e.get(pick.members[0].id, C.Item).quality = 3; }
    MOCK.data = { prices: { Deephand: 2016, Mirebrow: 708, Rustmourn: 420 } };
    for (const opt of ['now', 'A', 'B', 'C']) {
      MOCK.opt = opt === 'now' ? {} : { trade: opt };
      out(`${mode}-${opt}`, s.shot());
    }
  }
};
