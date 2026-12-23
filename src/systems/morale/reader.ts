/** `15` § Interfaces › Reader. */
import type { MoodTier, EntityId } from '@core/types';
import type { ThoughtDef } from './thoughts';

export interface ThoughtView {
  id: string;
  text: string;
  value: number;
  remainingHours: number | null;
}

export interface MoraleReader {
  mood(id: EntityId): number;
  tier(id: EntityId): MoodTier;
  productivity(id: EntityId): number;
  thoughts(id: EntityId): ThoughtView[];
  hallSpirit(): number;
  hallSpiritTier(): MoodTier;
  /** `15` § Grief and burial: the dead whose `friend_died` the dwarf still holds, 0 for one that names nobody. */
  mourned(id: EntityId): EntityId[];
  def(thoughtId: string): ThoughtDef | undefined;
  dayOff(id: EntityId): boolean;
}
