/**
 * `acceptance-tests.md` st_four_benches (`12` § Studies): a Balanced embark that studies can place the
 * four starting workshops and is refused the other 18; its party brings none of them.
 */
import { expect } from 'vitest';
import type { Scenario } from './runner';
import type { StudyRow, WorkshopsReader } from '@systems/workshops';

const scenario: Scenario = {
  id: 'st_four_benches', milestone: 8, seed: 'st-four-benches', world: 'flat-test', embark: 'default', studies: true,
  run: (w) => {
    w.step(1);
    const reader = w.readers.of<WorkshopsReader>('12');
    const studies = w.game.registry.table<StudyRow>('studies');
    const locked = studies.ids().map((id) => studies.byId(id) as StudyRow).filter((row) => row.workshop !== undefined);
    expect(locked).toHaveLength(18);
    expect(w.events('WorkshopBrought')).toHaveLength(0);
    const place = (type: string, x: number): { ok: boolean; reason?: string } => w.game.world.applyCommand({
      type: 'PlaceBuilding', buildingType: type, origin: w.index(x, 8, 32), orientation: 0, materialChoice: 0 }) as { ok: boolean; reason?: string };
    ['carpenter', 'mason', 'kitchen', 'still'].forEach((type, k) => {
      expect(reader.knowsWorkshop(type), type).toBe(true);
      expect(place(type, 8 + 6 * k).ok, type).toBe(true);
    });
    for (const row of locked) {
      expect(reader.knowsWorkshop(row.workshop as string), row.id).toBe(false);
      expect(place(row.workshop as string, 40), row.id).toEqual({ ok: false, reason: 'precondition_failed' });
      expect(reader.studiesAt(row.at), row.id).toContain(row.id);
    }
  },
};

export default scenario;
