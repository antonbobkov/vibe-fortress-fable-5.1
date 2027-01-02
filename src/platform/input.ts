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
  /** Safari's gesture events: how far apart the two fingers are now, by what they were at first. */
  scale?: number;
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
  /** The page is on a Mac ({@link isMac}): `Cmd` is `Ctrl` too, and `Ctrl` + click a right click. */
  readonly mac?: boolean;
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
 * What `Cmd` does with these is the system's or the browser's (close, quit, a new tab, load again, the address, the
 * clipboard, find, print, the page's zoom, the tabs by number): a Mac's `Cmd` is never `Ctrl` with them.
 */
const CMD_KEYS_OF_OTHERS = /^(?:[cdfghjklmnopqrtvwxy0-9+\-=_,.`~[\]/?' ]|Tab|Enter|Esc|Backspace|Delete|F\d{1,2})$/i;

/** A pinch in Safari zooms a level each time the fingers are this much farther apart, or closer together. */
const PINCH_STEP = 1.4;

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
  private readonly mac: boolean;
  /** A Mac's `Ctrl` + click is down: its release is a right button's, `Ctrl` still held or not. */
  private ctrlClick = false;
  /** How far apart the fingers of a pinch were when it last zoomed. */
  private pinched = 1;

  constructor(
    private readonly keyTarget: EventTargetLike,
    private readonly pointerTarget: EventTargetLike,
    private readonly handlers: InputHandlers,
    options: InputOptions = {},
  ) {
    this.toLocal = options.toLocal ?? ((x, y) => ({ x, y }));
    this.swallow = options.swallow ?? swallowedByDefault;
    this.mac = options.mac ?? false;
  }

  attach(): void {
    this.on(this.keyTarget, 'keydown', (event: KeyboardEventLike) => {
      const press: KeyPress = {
        key: normalizeKey(event.key),
        repeat: event.repeat === true,
        ...modifiers(event),
        releases: true,
      };
      if (this.mac && press.meta && press.key !== 'Meta') {
        // A key that is not the game's with `Cmd` is not its key without it either.
        const own = this.withCmd(press);
        if (own === null) return;
        event.preventDefault?.();
        this.handlers.onKey?.(own);
        return;
      }
      if (event.key === SPACE) this.spaceDown = true;
      if (this.swallow(press)) event.preventDefault?.();
      this.handlers.onKey?.(press);
    });
    this.on(this.keyTarget, 'keyup', (event: KeyboardEventLike) => {
      if (event.key === SPACE) this.spaceDown = false;
      // A Mac tells of no key let go while `Cmd` is held.
      if (this.mac && event.key === 'Meta') this.releaseSpace();
      this.handlers.onKeyUp?.({ key: normalizeKey(event.key), repeat: false, ...modifiers(event), releases: true });
    });
    // A key held while the window loses focus is never released there: `Space` is released then.
    this.on(this.keyTarget, 'blur', () => this.releaseSpace());
    this.on(this.pointerTarget, 'mousedown', (event: MouseEventLike) => {
      if ((event.button ?? 0) === 0) this.ctrlClick = this.mac && event.ctrlKey === true;
      const action = this.pointer(event);
      this.held.add(action.button);
      this.handlers.onPointerDown?.(action);
    });
    this.on(this.pointerTarget, 'mouseup', (event: MouseEventLike) => {
      const action = this.pointer(event);
      this.lastUp = event;
      this.held.delete(action.button);
      if (action.button === 2) this.ctrlClick = false;
      this.handlers.onPointerUp?.(action);
    });
    // A release off the pointer target ends a press that started on it, at the last position seen there.
    this.on(this.keyTarget, 'mouseup', (event: MouseEventLike) => {
      if (event === this.lastUp) return;
      const { button, held } = this.buttonOf(event);
      if (button === 2) this.ctrlClick = false;
      if (!this.held.delete(button)) return;
      const at = this.last ?? this.toLocal(event.clientX, event.clientY);
      this.handlers.onPointerUp?.({ x: at.x, y: at.y, button, clicks: Math.max(1, event.detail ?? 1), ...held });
    });
    this.on(this.pointerTarget, 'mousemove', (event: MouseEventLike) => {
      const action = this.pointer(event);
      this.handlers.onPointerMove?.(action);
    });
    this.on(this.pointerTarget, 'wheel', (event: MouseEventLike) => {
      const held = modifiers(event);
      const zoom = held.ctrl || (this.mac && held.meta);
      // `Ctrl` + wheel is the game's zoom, not the browser's.
      if (zoom) event.preventDefault?.();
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
        ...held,
        ...(zoom ? { ctrl: true, meta: false } : {}),
      });
    });
    if (this.mac) this.attachPinch();
  }

  /** Safari tells of a pinch in events of its own, and enlarges the page unless they are kept from it; Chrome and Firefox tell of one as `Ctrl` + wheel. */
  private attachPinch(): void {
    this.on(this.keyTarget, 'gesturestart', (event: MouseEventLike) => {
      event.preventDefault?.();
      this.pinched = 1;
    });
    this.on(this.keyTarget, 'gesturechange', (event: MouseEventLike) => {
      event.preventDefault?.();
      const scale = event.scale ?? 1;
      if (!(scale > 0)) return;
      const at = this.toLocal(event.clientX, event.clientY);
      const zoom = (dy: number): void => this.handlers.onWheel?.({ x: at.x, y: at.y, dx: 0, dy, shift: false, ctrl: true, alt: false, meta: false });
      for (; scale >= this.pinched * PINCH_STEP; this.pinched *= PINCH_STEP) zoom(-1);
      for (; scale <= this.pinched / PINCH_STEP; this.pinched /= PINCH_STEP) zoom(1);
    });
    this.on(this.keyTarget, 'gestureend', (event: MouseEventLike) => event.preventDefault?.());
  }

  dispose(): void {
    for (let i = this.disposers.length - 1; i >= 0; i -= 1) (this.disposers[i] as () => void)();
    this.disposers.length = 0;
  }

  /** A press with a Mac's `Cmd` as the game has it with `Ctrl`; null: it is the browser's. It is let go in silence ({@link KeyPress.releases}). */
  private withCmd({ key, repeat, shift, ctrl, alt }: KeyPress): KeyPress | null {
    if (ctrl || alt || CMD_KEYS_OF_OTHERS.test(key)) return null;
    const press: KeyPress = { key, repeat, shift, ctrl: true, alt, meta: false };
    return this.swallow(press) ? press : null;
  }

  /** `Space` is taken as let go: its release will not be told. */
  private releaseSpace(): void {
    if (!this.spaceDown) return;
    this.spaceDown = false;
    this.handlers.onKeyUp?.({ key: SPACE, repeat: false, shift: false, ctrl: false, alt: false, meta: false, releases: true });
  }

  /** The button of an event and the keys held with it: a Mac's `Ctrl` + click is the right button's, without `Ctrl`. */
  private buttonOf(event: MouseEventLike): { button: number; held: Modifiers } {
    const button = event.button ?? 0;
    const held = modifiers(event);
    return button === 0 && this.ctrlClick ? { button: 2, held: { ...held, ctrl: false } } : { button, held };
  }

  private pointer(event: MouseEventLike): PointerAction {
    const at = this.toLocal(event.clientX, event.clientY);
    this.last = at;
    const { button, held } = this.buttonOf(event);
    return { x: at.x, y: at.y, button, clicks: Math.max(1, event.detail ?? 1), ...held, ...(this.spaceDown ? { space: true } : {}) };
  }

  private on<T>(target: EventTargetLike, type: string, listener: (event: T) => void): void {
    const wrapped = listener as (event: never) => void;
    // A wheel or gesture listener must not be passive, or `preventDefault` is ignored.
    if (type === 'wheel' || type.startsWith('gesture')) target.addEventListener(type, wrapped, { passive: false });
    else target.addEventListener(type, wrapped);
    this.disposers.push(() => target.removeEventListener(type, wrapped));
  }
}
