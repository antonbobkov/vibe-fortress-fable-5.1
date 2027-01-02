/**
 * 24 § Input model, *A button held down*: a `[-]` or `[+]` that the left button rests on steps again by itself, after a
 * pause, and faster once it has gone on for a while. This is the clock of it; the app's frames ask it, and press the button.
 */
import { HOLD_DELAY_MS, HOLD_FAST_AFTER_MS, HOLD_FAST_MS, HOLD_STEP_MS } from './constants';

export class HeldButton {
  private next: number;
  private readonly fastFrom: number;

  /** `id`: the button's (`HitRegion.repeat`), which stays the same when the number beside it moves the button a cell. */
  constructor(readonly id: string, now: number) {
    this.next = now + HOLD_DELAY_MS;
    this.fastFrom = this.next + HOLD_FAST_AFTER_MS;
  }

  /** Whether it steps again now: at most once a frame, so a slow frame never makes up for lost steps. */
  due(now: number): boolean {
    if (now < this.next) return false;
    this.next = Math.max(now, this.next) + (now >= this.fastFrom ? HOLD_FAST_MS : HOLD_STEP_MS);
    return true;
  }
}
