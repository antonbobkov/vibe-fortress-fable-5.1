/** T-1651: a tale's fight watched again: the hall behind it does not move, in either mode, and a fight that has changed is not shown. */

import { describe, expect, it, vi } from 'vitest';
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { Game } from '@app/game';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { screenshotKey } from '@app/screenshot';
import { C } from '@core/components';
import type { Sortie } from '@systems/sorties';
import { momentOf, stopsOf, toldPace, type TalePicture, type TaleShow } from '@ui/sorties/tale-show';
import { Surface } from '@ui/surface';
import { TaleScreen } from '@ui/screens/tale';
import { glyphs, palette, registry, theme } from '../ui/ui-fixture';
import { LOST, taleHall, TURNED, WON } from './tale-hall';

const masks = fontMasksByChar(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), registry);
const blob = taleHall([WON, TURNED, LOST]).save();

interface Opened { readonly stack: TaleScreen[] }

async function stage(mode: 'glyphs' | 'graphics') {
  const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed: 't1651', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: false } as never);
  if (mode === 'graphics') game.startDisplay('graphics');
  game.changeSettings({ hints: false });
  game.enterLoaded(await game.host.load(await blob));
  const key = (k: string): void => { const p = screenshotKey(k); game.handleKey({ key: p.key, repeat: false, shift: p.shift, ctrl: p.ctrl, alt: false, meta: false }); };
  const top = (): TaleScreen => (game as unknown as Opened).stack.at(-1) as TaleScreen;
  const host = (): { show: TaleShow | null; picture: TalePicture | null } => (top() as unknown as { host: { show: TaleShow | null; picture: TalePicture | null } }).host;
  const text = (): string => { game.render(); return new Surface(game.cellBuffer()!, glyphs, theme, palette).lines().join('\n'); };
  return { game, key, top, host, text, known: () => vi.waitUntil(() => host().show?.state !== 'asking', { timeout: 60_000 }) };
}

describe('T-1651: the fight of a tale, watched', () => {
  it.each(['glyphs', 'graphics'] as const)('leaves the hall as it was, watched, gone back in and closed: %s', async (mode) => {
    const { game, key, top, host, text, known } = await stage(mode);
    const speed = (): number => game.host.speed();
    game.host.setSpeed(2);
    const before = { hash: game.host.headless.hash(), tick: game.host.headless.tick, log: game.fortress.log.lines.length, speed: speed() };
    key('r');
    key('t');
    expect(top()).toBeInstanceOf(TaleScreen);
    expect(speed()).toBe(0);
    await known();
    expect(host().show?.state).toBe('ready');
    key('[');
    key('[');
    expect(top().sortieId).toBe(1);
    await known();
    const { show } = host();
    let ms = 0;
    for (let k = 0; k < 400; k += 1) top().advance(ms += 50);
    expect(show?.tick).toBeGreaterThan(300);
    expect(show?.log.length).toBeGreaterThan(0);
    expect(text()).toContain('It has happened');
    // T-1965: the number in the foot is the line's that is lit, and not one behind it.
    for (let k = 0; k < 6; k += 1) {
      const { line, lines } = top() as unknown as { line: number; lines: readonly unknown[] };
      expect(text()).toContain(`line ${line + 1} of ${lines.length}`);
      for (let n = 0; n < 60; n += 1) top().advance(ms += 50);
    }
    key('m');
    key(',');
    key('k');
    expect(text()).toContain('stop looking');
    key('k');
    key('Tab');
    expect(text()).toContain('The log of the fight');
    // Its end is the end that was sealed.
    top().seek(show!.result!.ticks);
    expect(show?.people.filter((id) => !show.readers.entities.alive(id)).sort()).toEqual(show!.result!.dead.map((d) => d.id).sort());
    expect(text()).toContain('It is over');
    key('Esc');
    expect({ hash: game.host.headless.hash(), tick: game.host.headless.tick, log: game.fortress.log.lines.length, speed: speed() }).toEqual(before);
  }, 120_000);

  it('finds the first who falls and the last blow, and slows for both', async () => {
    const { top, host, game, known } = await stage('graphics');
    game.openTale(1);
    await known();
    const { show, picture } = host();
    const result = show!.result!;
    const down = result.moments.find((m) => m.kind === 'down')!;
    expect(toldPace(result, down.at)).toBeLessThan(1);
    expect(stopsOf(result)).toContain(down);
    for (const m of result.moments.filter((x) => ['down', 'died', 'lifted'].includes(x.kind))) {
      top().seek(m.at);
      game.render();
      const at = show!.readers.entities.get(momentOf(result, m.at)!, C.Position) ?? show!.lastSeen(momentOf(result, m.at)!)!;
      const c = picture!.view.centre();
      expect(c.z).toBe(at.z);
      expect(Math.max(Math.abs(c.x - at.x), Math.abs(c.y - at.y))).toBeLessThanOrEqual(6);
    }
  }, 60_000);

  it('does not show a fight that comes out otherwise than it was told, nor one forgotten; the tale stands to be read', async () => {
    const { game, key, host, text, known } = await stage('glyphs');
    const sorties = (game.host.headless.world.scheduler.byId('27') as unknown as { sorties: Sortie[] }).sorties;
    sorties[0]!.fight = { record: sorties[0]!.fight!.record, digest: 'another' };
    delete sorties[1]!.fight;
    game.openTale(1);
    await known();
    expect(host().show?.state).toBe('changed');
    const told = text();
    expect(told).toContain(sorties[0]!.tale!.at(-1)!.text);
    expect(told).toContain(game.strings.get('ui.tale.not.changed').slice(0, 30));
    key('Esc');
    game.openTale(2);
    expect(host().show).toBeNull();
    expect(text()).toContain(sorties[1]!.tale!.at(-1)!.text);
  }, 60_000);
});
