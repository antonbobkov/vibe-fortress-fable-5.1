/**
 * Keyboard and mouse (L0).
 *
 * Implements `01-architecture/architecture-overview.md` § Module map (`platform/input.ts`): the
 * platform normalises DOM events into the small records below and hands them up. Which key means
 * what is the keymap's business (`03-content/ui-keymap-and-screens.md`, read by `ui/keymap.ts` in
 * T-M1-14); this layer never interprets.
 *
 * Key names are the DOM `KeyboardEvent.key` values the keymap table already uses (`Escape` is
 * normalised to the table's `Esc`, arrows to `←` `→` `↑` `↓`).
 */

/** The DOM surface the input source attaches to. */
export interface EventTargetLike {
  addEventListener(type: string, listener: (event: never) => void, options?: unknown): void;
  removeEventListener(type: string, listener: (event: never) => void, options?: unknown): void;
}

export interface Modifiers {
  readonly shift: boolean;
  readonly ctrl: boolean;
  readonly alt: boolean;
  readonly meta: boolean;
}

export interface KeyPress extends Modifiers {
  /** The keymap's spelling: `Esc`, `←`, `>`, `a`, `F5`. */
  readonly key: string;
  readonly repeat: boolean;
  /**
   * The platform reports this key's release (`onKeyUp`). A press without it (a test's, a replayed
   * one) is never followed by a release, so nothing may wait for one.
   */
  readonly releases?: true;
}

export interface PointerAction extends Modifiers {
  /** Pixels from the top-left of the target element. */
  readonly x: number;
  readonly y: number;
  /** 0 left, 1 middle, 2 right. */
  readonly button: number;
  /**
   * The click count of the press (`MouseEvent.detail`): 2 is a double-click, which
   * `ui-keymap-and-screens.md` § Mouse gives its own row. Omitted means one click.
   */
  readonly clicks?: number;
  /** `Space` is held (pressed and not yet released): `Space` + left drag pans (24 § Input model). Omitted means not. */
  readonly space?: boolean;
}

export interface WheelAction extends Modifiers {
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
}

export interface InputHandlers {
  onKey?(key: KeyPress): void;
  /** A key's release, spelled as its press was. */
  onKeyUp?(key: KeyPress): void;
  onPointerDown?(action: PointerAction): void;
  onPointerUp?(action: PointerAction): void;
  onPointerMove?(action: PointerAction): void;
  onWheel?(action: WheelAction): void;
}

const KEY_ALIASES: Readonly<Record<string, string>> = {
  Escape: 'Esc',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
};

/** The DOM `KeyboardEvent.key` of the space bar. */
const SPACE = ' ';

/** The keymap's spelling of a DOM `KeyboardEvent.key`. */
export function normalizeKey(key: string): string {
  return KEY_ALIASES[key] ?? key;
}

interface KeyboardEventLike {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  repeat?: boolean;
  preventDefault?(): void;
}

interface MouseEventLike {
  clientX: number;
  clientY: number;
  button?: number;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  deltaX?: number;
  deltaY?: number;
  detail?: number;
  preventDefault?(): void;
}

function modifiers(event: KeyboardEventLike | MouseEventLike): Modifiers {
  return {
    shift: event.shiftKey === true,
    ctrl: event.ctrlKey === true,
    alt: event.altKey === true,
    meta: event.metaKey === true,
  };
}

export interface InputOptions {
  /** Maps client coordinates to coordinates inside the canvas; identity by default. */
  readonly toLocal?: (x: number, y: number) => { x: number; y: number };
  /** Keys the game consumes, so the browser does not scroll the page; default: arrows and space. */
  readonly swallow?: (key: KeyPress) => boolean;
}

/**
 * Keys the game owns that the browser would act on: scrolling, focus, and `F5` (reload), `F9`, `F12` (24 § Input model).
 * `/` and `'` open Firefox's search in the page, which then has the keyboard. `Backspace` leaves the page in Safari's engine on a Mac.
 */
const DEFAULT_SWALLOW = new Set(['←', '→', '↑', '↓', ' ', 'Tab', 'F5', 'F9', 'F12', '/', "'", 'Backspace']);

/**
 * Whether the browser's own use of a key is suppressed whatever the keymap says: the keys of
 * {@link DEFAULT_SWALLOW}, `Ctrl+S`, and `Ctrl+A` (a filter field's select-all, never the page's).
 */
export function swallowedByDefault(key: KeyPress): boolean {
  return DEFAULT_SWALLOW.has(key.key) || (key.ctrl && (key.key.toLowerCase() === 's' || key.key.toLowerCase() === 'a'));
}

/**
 * Attaches to a keyboard target and a pointer target and forwards normalised events. A press that
 * starts on the pointer target ends where its button is released, on it or off it: the keyboard
 * target (the window) hears a release outside, which is forwarded at the pointer's last position on
 * the target. `dispose()` removes every listener it added.
 */
export class InputSource {
  private readonly disposers: (() => void)[] = [];
  private readonly toLocal: (x: number, y: number) => { x: number; y: number };
  private readonly swallow: (key: KeyPress) => boolean;
  /** The buttons pressed on the pointer target and not yet released. */
  private readonly held = new Set<number>();
  /** The pointer's last position on the pointer target. */
  private last: { x: number; y: number } | null = null;
  /** The last release the pointer target forwarded, so the window does not forward it again as it bubbles. */
  private lastUp: unknown = null;
  /** `Space` is down: pressed on the keyboard target and not released (the window losing focus releases it). */
  private spaceDown = false;

  constructor(
    private readonly keyTarget: EventTargetLike,
    private readonly pointerTarget: EventTargetLike,
    private readonly handlers: InputHandlers,
    options: InputOptions = {},
  ) {
    this.toLocal = options.toLocal ?? ((x, y) => ({ x, y }));
    this.swallow = options.swallow ?? swallowedByDefault;
  }

  attach(): void {
    this.on(this.keyTarget, 'keydown', (event: KeyboardEventLike) => {
      const press: KeyPress = {
        key: normalizeKey(event.key),
        repeat: event.repeat === true,
        ...modifiers(event),
        releases: true,
      };
      if (event.key === SPACE) this.spaceDown = true;
      if (this.swallow(press)) event.preventDefault?.();
      this.handlers.onKey?.(press);
    });
    this.on(this.keyTarget, 'keyup', (event: KeyboardEventLike) => {
      if (event.key === SPACE) this.spaceDown = false;
      this.handlers.onKeyUp?.({ key: normalizeKey(event.key), repeat: false, ...modifiers(event), releases: true });
    });
    // A key held while the window loses focus is never released there: `Space` is released then.
    this.on(this.keyTarget, 'blur', () => {
      if (!this.spaceDown) return;
      this.spaceDown = false;
      this.handlers.onKeyUp?.({ key: SPACE, repeat: false, shift: false, ctrl: false, alt: false, meta: false, releases: true });
    });
    this.on(this.pointerTarget, 'mousedown', (event: MouseEventLike) => {
      const action = this.pointer(event);
      this.held.add(action.button);
      this.handlers.onPointerDown?.(action);
    });
    this.on(this.pointerTarget, 'mouseup', (event: MouseEventLike) => {
      const action = this.pointer(event);
      this.lastUp = event;
      this.held.delete(action.button);
      this.handlers.onPointerUp?.(action);
    });
    // A release off the pointer target ends a press that started on it, at the last position seen there.
    this.on(this.keyTarget, 'mouseup', (event: MouseEventLike) => {
      if (event === this.lastUp) return;
      const button = event.button ?? 0;
      if (!this.held.delete(button)) return;
      const at = this.last ?? this.toLocal(event.clientX, event.clientY);
      this.handlers.onPointerUp?.({ x: at.x, y: at.y, button, clicks: Math.max(1, event.detail ?? 1), ...modifiers(event) });
    });
    this.on(this.pointerTarget, 'mousemove', (event: MouseEventLike) => {
      const action = this.pointer(event);
      this.handlers.onPointerMove?.(action);
    });
    this.on(this.pointerTarget, 'wheel', (event: MouseEventLike) => {
      // `Ctrl` + wheel is the game's zoom, not the browser's.
      if (event.ctrlKey === true) event.preventDefault?.();
      const [dx, down] = [event.deltaX ?? 0, event.deltaY ?? 0];
      // With `Shift` held a Mac, and WebKit, turn the wheel sideways. A swipe to the side on a touchpad is no turn of it.
      const dy = down === 0 && event.shiftKey === true ? dx : down;
      if (dy === 0) return;
      const at = this.toLocal(event.clientX, event.clientY);
      this.handlers.onWheel?.({
        x: at.x,
        y: at.y,
        dx,
        dy,
        ...modifiers(event),
      });
    });
  }

  dispose(): void {
    for (let i = this.disposers.length - 1; i >= 0; i -= 1) (this.disposers[i] as () => void)();
    this.disposers.length = 0;
  }

  private pointer(event: MouseEventLike): PointerAction {
    const at = this.toLocal(event.clientX, event.clientY);
    this.last = at;
    return { x: at.x, y: at.y, button: event.button ?? 0, clicks: Math.max(1, event.detail ?? 1), ...modifiers(event), ...(this.spaceDown ? { space: true } : {}) };
  }

  private on<T>(target: EventTargetLike, type: string, listener: (event: T) => void): void {
    const wrapped = listener as (event: never) => void;
    // A wheel listener must not be passive, or `preventDefault` is ignored.
    if (type === 'wheel') target.addEventListener(type, wrapped, { passive: false });
    else target.addEventListener(type, wrapped);
    this.disposers.push(() => target.removeEventListener(type, wrapped));
  }
}
