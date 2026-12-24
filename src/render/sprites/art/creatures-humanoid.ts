/**
 * T-951: the art of the dwarf body and the humanoids (23 § Graphical mode › Creatures, The sprite
 * atlas; `01-architecture/graphical-mode.md` § The sprite atlas).
 *
 * One humanoid rig, re-skinned and resized for every species of the `humanoid` body plan: two legs,
 * a torso, two arms, a head, posed per animation frame (idle 2, walk 4, attack 3, hurt 1, lying 1,
 * asleep 1, and an adult dwarf's work 3) in two drawn facings, front (0, toward the lower right)
 * and back (3, toward the upper right); the atlas mirrors them to the other two. A species adds its look (a hood, a cloak, tusks,
 * glowing eyes) and its kit (the gloams' weapons, the warden's glaive) to the rig.
 *
 * The rig paints roles, not colours: every pixel is a role (skin, shirt, boot, hair, metal …) and a
 * light level, and a species' palette turns the roles into colours. A dwarf is drawn as layers the
 * creatures layer stacks at one anchor: the body (skin and face), the clothes, a beard and a hair
 * style, each in neutral greys tinted at draw time by the dwarf's skin, clothing and hair colours
 * from `appearanceOf` ({@link dwarfLayers}); the worn gear of T-953 goes over them,
 * placed by {@link humanoidPose}. A child is the small body, with hair and no beard.
 *
 * Classic style, all of it drawn here by code for Deepholm: whole pixels, no smoothing, a lit left
 * side and shaded right side (1, 0.8 and 0.6 at the far edge), a one-pixel dark outline round
 * everything that stands, and a flattened shadow on the ground in the steep basis's proportions.
 */

import { APPEARANCE_CHOICES, type Appearance, DWARF_BEARD_STYLES, DWARF_CLOTHES, DWARF_HAIR, DWARF_HAIR_STYLES, DWARF_SKINS, dwarfColors } from '../appearance';
import { grey, hash01, OUTLINE_COLOR, type Point, Raster, type Rgb, shade, type SpriteBasis } from '../raster';
import { defineSprite, setPaint, type SpriteDef, type SpriteDrawContext } from '../registry';

// ---------- roles ----------

/** What a pixel of the rig is; a palette colours each. */
const ROLES = ['skin', 'eye', 'mouth', 'hair', 'beard', 'shirt', 'sleeve', 'pants', 'boot', 'belt', 'hood', 'cloak', 'metal', 'trim', 'wood', 'leather', 'cloth', 'bone', 'claw', 'glow', 'glow2', 'stone', 'pack', 'mask', 'dark', 'rag'] as const;
type Role = (typeof ROLES)[number];

const ROLE_INDEX: ReadonlyMap<Role, number> = new Map(ROLES.map((r, i) => [r, i]));

/** Roles drawn at their own colour whatever the light: they glow. */
const GLOWS: readonly Role[] = ['glow', 'glow2'];

/** A palette's missing role: magenta, which the unit test looks for. */
const MISSING: Rgb = 0xff00ff;

type Palette = Readonly<Record<Role, Rgb>>;

/** A species' colours, with the common roles derived when it leaves them out. */
function palette(c: Partial<Record<Role, Rgb>>): Palette {
  const out = {} as Record<Role, Rgb>;
  for (const r of ROLES) out[r] = c[r] ?? MISSING;
  const skin = c.skin ?? MISSING;
  out.sleeve = c.sleeve ?? c.shirt ?? MISSING;
  out.mouth = c.mouth ?? shade(skin, 0.68);
  out.eye = c.eye ?? 0x141010;
  out.belt = c.belt ?? 0x3a2a1e;
  out.boot = c.boot ?? 0x2e241c;
  out.dark = c.dark ?? 0x141018;
  out.metal = c.metal ?? 0xb8c0c8;
  out.trim = c.trim ?? 0xc8a040;
  out.wood = c.wood ?? 0x7a5a3a;
  out.leather = c.leather ?? 0x6a4a2e;
  out.bone = c.bone ?? 0xe0d8c0;
  out.claw = c.claw ?? 0xe8e0cc;
  out.glow = c.glow ?? 0xf0e040;
  return out;
}

// ---------- the figure: roles and light per pixel ----------

/** A sprite frame being drawn: a role and a light level per pixel (-1: empty). */
class Figure {
  readonly role: Int16Array;
  readonly light: Float32Array;

  constructor(readonly w: number, readonly h: number) {
    this.role = new Int16Array(w * h).fill(-1);
    this.light = new Float32Array(w * h);
  }

  put(x: number, y: number, role: Role, light = 1): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    this.role[i] = ROLE_INDEX.get(role) as number;
    this.light[i] = light;
  }

  /** A rectangle, its columns lit by {@link sideLight} times `light`. */
  rect(x: number, y: number, w: number, h: number, role: Role, light = 1): void {
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) this.put(x + i, y + j, role, sideLight(i, w) * light);
  }

  /** A one-pixel line (Bresenham). */
  line(x0: number, y0: number, x1: number, y1: number, role: Role, light = 1): void {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.put(x0, y0, role, light);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  has(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return (this.role[y * this.w + x] as number) >= 0;
  }

  roleAt(x: number, y: number): Role | null {
    if (!this.has(x, y)) return null;
    return ROLES[this.role[y * this.w + x] as number] ?? null;
  }
}

/** The light across a piece `w` px wide: the left half lit, the right half at 0.8, its far edge at 0.6. */
function sideLight(i: number, w: number): number {
  if (w <= 1) return 1;
  if (w >= 4 && i === w - 1) return 0.62;
  return i < Math.ceil(w / 2) ? 1 : 0.8;
}

/** Paint a figure's pixels into a raster, each role coloured by `colorOf` (null: skipped) and lit. */
function paint(r: Raster, f: Figure, colorOf: (role: Role) => Rgb | null): void {
  for (let y = 0; y < f.h; y += 1) {
    for (let x = 0; x < f.w; x += 1) {
      const role = f.roleAt(x, y);
      if (role === null) continue;
      const c = colorOf(role);
      if (c === null) continue;
      r.set(x, y, GLOWS.includes(role) ? c : shade(c, f.light[y * f.w + x] as number));
    }
  }
}

/** The outline of `mine` where it borders nothing of `solid` (four-neighbour), drawn into `r`. */
function outlineOf(r: Raster, mine: (x: number, y: number) => boolean, solid: (x: number, y: number) => boolean): void {
  for (let y = 0; y < r.height; y += 1) {
    for (let x = 0; x < r.width; x += 1) {
      if (solid(x, y)) continue;
      if (mine(x - 1, y) || mine(x + 1, y) || mine(x, y - 1) || mine(x, y + 1)) r.set(x, y, OUTLINE_COLOR);
    }
  }
}

// ---------- the rig ----------

/** A rig's proportions, in pixels. */
interface Build {
  readonly headW: number;
  readonly headH: number;
  readonly torsoW: number;
  readonly torsoH: number;
  readonly legH: number;
  readonly legW: number;
  readonly legGap: number;
  readonly armW: number;
  /** From the shoulder to the hand. */
  readonly armH: number;
  /** The hand's size: a fist of `hand` x `hand` px. */
  readonly hand: number;
  /** How far below the torso's top the arms hang from. */
  readonly shoulder: number;
  /** The head pushed forward (toward the screen's right) by this, and sunk into the torso by `headDrop`. */
  readonly hunch: number;
  readonly headDrop: number;
  readonly bootH: number;
  readonly belt: boolean;
}

function build(b: Partial<Build> & Pick<Build, 'headW' | 'headH' | 'torsoW' | 'torsoH' | 'legH' | 'legW' | 'armH'>): Build {
  return { legGap: 1, armW: 1, hand: b.armW ?? 1, shoulder: 0, hunch: 0, headDrop: 0, bootH: 1, belt: false, ...b };
}

/** The standing height of a build, feet to the head's top. */
function standHeight(b: Build): number {
  return b.headH + b.torsoH + b.legH - b.headDrop;
}

/** The animations of every humanoid and their frame counts (`ASSETS.md` § Assumptions: 12 a facing). */
export const HUMANOID_FRAMES: Readonly<Record<string, number>> = Object.freeze({ idle: 2, walk: 4, attack: 3, hurt: 1, lying: 1, asleep: 1 });

/**
 * An adult dwarf's animations (23 › Creatures): a humanoid's, its work, its seat, and its needs and
 * leisure. Its layers and every piece of gear worn over them have these frames.
 *
 * - `work` 3: the two-handed swing of a pick or an axe at the face or the tree it works: wound up
 *   over the head, struck down in front of it, eased back.
 * - `tap` 2: a one-handed blow, the off hand held to the work: a hammer raised and struck (building),
 *   a mallet on a chisel (smoothing, engraving).
 * - `craft` 2: bent over a bench, both hands at work before it, one up while the other is down.
 * - `tend` 2: stooped low, the hands at the ground before it, one then the other (planting,
 *   harvesting, gathering, fishing, tending a patient).
 * - `sit` 2: seated, the knees forward and the feet off the floor, the hands in the lap; the second
 *   frame lifts the weapon hand to the mouth (a meal, a drink).
 * - `drink` 2: the drink held out at the belly, then tipped up at the side of the face, the head back.
 * - `eat` 2: a bite held out before it, then up at the side of the mouth, bobbing as it chews.
 * - `warm` 2: both arms held out at the chest to the fire, swaying toward it and back.
 * - `huddle` 2: crouched on its heels, the arms round the knees and the head down; a shiver.
 * - `chat` 2: the weapon hand up and open at the head, leaning in; then out at the chest.
 *
 * Every hand of the need poses is held outside the body's outline, where the beard does not cover it.
 */
export const DWARF_FRAMES: Readonly<Record<string, number>> = Object.freeze({ ...HUMANOID_FRAMES, work: 3, tap: 2, craft: 2, tend: 2, sit: 2, drink: 2, eat: 2, warm: 2, huddle: 2, chat: 2 });

/**
 * The animations in which both a dwarf's hands are at its work, its meal or its needs: a shield is
 * slung on its back and a cloak hangs close (23 › Creatures). A talker talks with its weapon hand
 * alone: its shield stays on its off arm.
 */
export const HANDS_BUSY: ReadonlySet<string> = new Set(['work', 'tap', 'craft', 'tend', 'sit', 'drink', 'eat', 'warm', 'huddle']);

/** A pose: offsets from the rest stance. */
interface Pose {
  /** The body (torso, head, arms) moved down by this; the legs bend to meet it. */
  readonly bob: number;
  /** The upper body moved right by this. */
  readonly lean: number;
  readonly liftL: number;
  readonly liftR: number;
  readonly handL: readonly [number, number];
  readonly handR: readonly [number, number];
  /** The held weapon's direction in screen degrees: 0 points right, -90 up. */
  readonly weapon: number;
  /** Seen from behind, the weapon's direction when it differs: a blow at what stands beyond it goes up into the picture. */
  readonly weaponBack?: number;
  /** The legs moved toward the side the figure faces by this (a seated figure's knees). */
  readonly legDx?: number;
  /** Seated: a lap at the hips reaching to the knees, and the shins hanging under them. */
  readonly seat?: boolean;
  readonly eyes: boolean;
  readonly lying: boolean;
  /** The head sunk into the shoulders by this (a stoop seen from behind: the back over the head). */
  readonly headSink?: number;
  /** Seen from behind, what differs: a stoop away from the camera drawn lower, the arms down at the floor. */
  readonly back?: Partial<Omit<Pose, 'back'>>;
}

const REST: Pose = { bob: 0, lean: 0, liftL: 0, liftR: 0, handL: [0, 0], handR: [0, 0], weapon: -80, eyes: true, lying: false };

function poseOf(anim: string, frame: number, b: Build, reach: boolean): Pose {
  let p: Pose = REST;
  if (anim === 'idle') p = frame % 2 === 1 ? { ...REST, bob: 1 } : REST;
  else if (anim === 'walk') {
    const k = frame % 4;
    p = k === 0 ? { ...REST, liftL: 1, handL: [0, -1] } : k === 2 ? { ...REST, liftR: 1, handR: [0, -1] } : { ...REST, bob: -1 };
  } else if (anim === 'attack') {
    const k = frame % 3;
    p = k === 0 ? { ...REST, lean: -1, handR: [1, -b.armH], weapon: -140 } : k === 1 ? { ...REST, lean: 1, handR: [3, -(b.armH - 2)], weapon: -12 } : { ...REST, handR: [2, -1], weapon: 40 };
  } else if (anim === 'hurt') p = { ...REST, lean: -1, bob: 1, handL: [-1, -2], handR: [1, -2], weapon: -120, eyes: false };
  else if (anim === 'lying') {
    // Fallen on its back, its arms flung out beside its head: laid down, a body and not a bundle.
    const up = -(b.armH + 1);
    p = { ...REST, eyes: false, lying: true, handL: [-3, up], handR: [3, up] };
  } else if (anim === 'asleep') p = { ...REST, eyes: false, lying: true };
  else if (anim === 'work') {
    // Both hands on the haft: wound up over the head, the tool's head behind it; struck down in front,
    // the knees bent; eased back up. Facing the camera the blow lands about level, so the face it hits
    // (drawn in front of the worker) does not hide it.
    const k = frame % 3;
    p = k === 0
      ? { ...REST, lean: -1, handL: [3, -(b.armH + 2)], handR: [-1, -(b.armH + 2)], weapon: -150 }
      : k === 1
        ? { ...REST, lean: 1, bob: 1, handL: [5, -2], handR: [3, -1], weapon: 15, weaponBack: -15 }
        : { ...REST, lean: 1, handL: [4, -3], handR: [2, -3], weapon: -5, weaponBack: -35 };
  } else if (anim === 'tap') {
    // The off hand held to the work before it; the weapon hand raised over the shoulder, the hammer
    // or mallet back, then brought down on the work.
    p = frame % 2 === 0
      ? { ...REST, lean: 1, handL: [5, -3], handR: [0, -(b.armH + 1)], weapon: -115, weaponBack: -125 }
      : { ...REST, lean: 1, bob: 1, handL: [5, -3], handR: [3, -3], weapon: 25, weaponBack: -10 };
  } else if (anim === 'craft') {
    // Bent over the bench, both hands on the work: one up while the other is down.
    p = frame % 2 === 0
      ? { ...REST, lean: 1, bob: 1, handL: [5, -5], handR: [3, 0], weapon: -20 }
      : { ...REST, lean: 1, bob: 1, handL: [5, -1], handR: [4, -5], weapon: -40 };
  } else if (anim === 'tend') {
    // Stooped low over the ground, the hands at it before the feet, one reaching while the other lifts.
    // Seen from behind the stoop hides the face, so it shows in the height: crouched lower, the head
    // sunk into the shoulders, the arms reaching down past the hips to the floor either side.
    p = frame % 2 === 0
      ? { ...REST, lean: 2, bob: 1, handL: [4, 0], handR: [4, -3], weapon: -30, back: { lean: 1, bob: 1, headSink: 2, handL: [-2, 3], handR: [2, 1] } }
      : { ...REST, lean: 2, bob: 1, handL: [4, -3], handR: [4, 0], weapon: -22, back: { lean: 1, bob: 1, headSink: 2, handL: [-2, 1], handR: [2, 3] } };
  } else if (anim === 'sit') {
    // Seated: the knees forward and the feet off the floor; the hands in the lap, or the weapon hand
    // raised to the mouth.
    const seated = { ...REST, legDx: 2, seat: true };
    p = frame % 2 === 0
      ? { ...seated, handL: [4, -2], handR: [1, -2] }
      : { ...seated, handL: [4, -2], handR: [-2, -(b.armH + 1)] };
  } else if (anim === 'drink') {
    // The drink held out at the belly, then tipped up at the side of the face, the head back.
    p = frame % 2 === 0
      ? { ...REST, handL: [2, -1], handR: [2, -2] }
      : { ...REST, lean: -1, handL: [2, -1], handR: [0, -(b.armH + 2)] };
  } else if (anim === 'eat') {
    // A bite held out before it, then the hand up at the mouth's side, the body bobbing as it chews.
    p = frame % 2 === 0
      ? { ...REST, handL: [3, -2], handR: [3, -3] }
      : { ...REST, bob: 1, handL: [3, -2], handR: [0, -(b.armH + 1)] };
  } else if (anim === 'warm') {
    // Both arms stretched out to the fire at the chest, past the body; a slow sway toward it and back.
    p = frame % 2 === 0
      ? { ...REST, lean: 1, handL: [b.armH + 4, -3], handR: [4, -3] }
      : { ...REST, handL: [b.armH + 4, -2], handR: [4, -2] };
  } else if (anim === 'huddle') {
    // Crouched on its heels, the arms round the knees, the head down; a shiver a pixel to the side.
    const crouch: Pose = { ...REST, bob: 2, legDx: 1, seat: true, headSink: 1, handL: [3, -1], handR: [2, -1] };
    p = frame % 2 === 0 ? crouch : { ...crouch, lean: -1 };
  } else if (anim === 'feast') {
    // T-1567: sat down on the ground, the legs out before it, the weapon hand in the lap and then at the mouth.
    const sat: Pose = { ...REST, bob: b.legH - Math.max(3, Math.round(b.legH * 0.4)), handL: [3, -Math.round(b.armH * 0.35)] };
    p = frame % 2 === 0 ? { ...sat, handR: [1, -Math.round(b.armH * 0.4)] } : { ...sat, handR: [-Math.round(b.torsoW * 0.2), -Math.round(b.armH * 0.95)] };
  } else if (anim === 'chat') {
    // Turned to the one it talks to: the weapon hand up and open at the head's height, leaning in on
    // the word; then out at the chest.
    p = frame % 2 === 0
      ? { ...REST, lean: 1, handR: [2, -(b.armH + 1)] }
      : { ...REST, handL: [1, -1], handR: [4, -3] };
  }
  // Arms held out in front, the restless dead's walk.
  if (reach && !p.lying && anim !== 'attack' && anim !== 'hurt') {
    const lift = -(b.armH - 2);
    p = { ...p, handL: [p.handL[0] + 3, p.handL[1] + lift], handR: [p.handR[0] + 2, p.handR[1] + lift] };
  }
  return p;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Where a humanoid's parts are in one frame, in the frame's pixels: what the worn gear of the gear
 * batch is placed by. A lying frame is the standing frame turned by {@link lieDown}.
 */
export interface HumanoidGeom {
  readonly anchor: Point;
  readonly head: Rect;
  readonly torso: Rect;
  readonly legL: Rect;
  readonly legR: Rect;
  readonly shoulderL: Point;
  readonly shoulderR: Point;
  /** The off hand (screen left) and the weapon hand (screen right): the pixel the grip is on. */
  readonly handL: Point;
  readonly handR: Point;
  /** The held weapon's direction in screen degrees (0 right, -90 up). */
  readonly weapon: number;
  /** Drawn from behind (facing 3): no face. */
  readonly back: boolean;
  readonly eyes: boolean;
  readonly lying: boolean;
  /** Feet to the head's top at rest. */
  readonly standH: number;
  readonly bob: number;
  /** A seated figure's lap, from the hips to the knees (drawn as the legs are); null standing. */
  readonly lap: Rect | null;
}

function geomOf(b: Build, pose: Pose, facing: number, a: Point): HumanoidGeom {
  const p: Pose = facing !== 0 && pose.back !== undefined ? { ...pose, ...pose.back } : pose;
  const hipY = a.y - b.legH + 1 + p.bob;
  const torso: Rect = { x: a.x - Math.floor(b.torsoW / 2) + p.lean, y: hipY - b.torsoH, w: b.torsoW, h: b.torsoH };
  const head: Rect = { x: a.x - Math.floor(b.headW / 2) + p.lean + b.hunch, y: torso.y - b.headH + b.headDrop + (p.headSink ?? 0), w: b.headW, h: b.headH };
  const span = 2 * b.legW + b.legGap;
  const lx = a.x - Math.floor(span / 2) + (p.legDx ?? 0);
  // Seated, the legs are the shins under the knees, below a lap a row deep (the shins keep a row for greaves).
  const lapH = p.seat === true ? 1 : 0;
  const legL: Rect = { x: lx, y: hipY + lapH, w: b.legW, h: a.y - hipY - lapH + 1 - p.liftL };
  const legR: Rect = { x: lx + b.legW + b.legGap, y: hipY + lapH, w: b.legW, h: a.y - hipY - lapH + 1 - p.liftR };
  const shoulderL = { x: torso.x - b.armW, y: torso.y + b.shoulder };
  const shoulderR = { x: torso.x + torso.w, y: torso.y + b.shoulder };
  const rest = b.armH - 1;
  return {
    anchor: a,
    head,
    torso,
    legL,
    legR,
    shoulderL,
    shoulderR,
    handL: { x: shoulderL.x + p.handL[0], y: shoulderL.y + rest + p.handL[1] },
    handR: { x: shoulderR.x + p.handR[0], y: shoulderR.y + rest + p.handR[1] },
    weapon: facing !== 0 && p.weaponBack !== undefined ? p.weaponBack : p.weapon,
    // A fallen or sleeping creature lies on its back, its face up, whichever way it faced.
    back: facing !== 0 && !p.lying,
    eyes: p.eyes,
    lying: p.lying,
    standH: standHeight(b),
    bob: p.bob,
    lap: p.seat === true ? { x: torso.x, y: hipY, w: Math.max(torso.w, lx + span - torso.x), h: lapH } : null,
  };
}

/** What a species' extras are drawn with: the frame's geometry and the animation frame. */
interface FrameKey {
  readonly anim: string;
  readonly frame: number;
}

type Decor = (f: Figure, g: HumanoidGeom, k: FrameKey) => void;

/** A species on the rig. */
interface Species {
  readonly build: Build;
  readonly colors: Palette;
  /** The head's role from the front and from behind. */
  readonly headRole?: Role;
  readonly backHeadRole?: Role;
  /** The eyes' role; null for none (the blind stalker). Closed, they are `mouth`. */
  readonly eyeRole?: Role | null;
  readonly eyeRow?: number;
  /** Arms held out in front when standing. */
  readonly reach?: boolean;
  /** No legs: something below the torso drawn by `behind` (the deep shade's tatters). */
  readonly noLegs?: boolean;
  /** Drawn first (a cloak, a pack, a quiver seen past the body). */
  readonly behind?: Decor;
  /** Drawn over the body and the head, before the eyes and the weapon arm (hair, a hood, armour). */
  readonly front?: Decor;
  /** Held things, drawn last; not when lying (a fallen creature has dropped them). */
  readonly kit?: Decor;
  /** The ground shadow's half width, px. */
  readonly shadow?: number;
  /** T-1567: sits on the ground at a meal (`feast`: a great beast that nobody has struck). */
  readonly feasts?: boolean;
}

/** An arm from its shoulder to its hand, `w` px thick, with the fist at the end. */
function arm(f: Figure, s: Point, h: Point, b: Build, light: number): void {
  for (let k = 0; k < b.armW; k += 1) f.line(s.x + k, s.y, h.x + k, h.y, 'sleeve', light * (b.armW > 1 && k === b.armW - 1 ? 0.8 : 1));
  fist(f, h, b, light);
}

function fist(f: Figure, h: Point, b: Build, light: number): void {
  const n = Math.max(b.hand, b.armW);
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) f.put(h.x + i, h.y - j + (n > 1 ? 1 : 0), 'skin', light * (i === n - 1 && n > 1 ? 0.8 : 1));
}

/** A head: a rectangle with its top corners cut when it is big enough. */
function headShape(f: Figure, r: Rect, role: Role): void {
  for (let j = 0; j < r.h; j += 1) {
    for (let i = 0; i < r.w; i += 1) {
      if (j === 0 && r.w >= 5 && r.h >= 4 && (i === 0 || i === r.w - 1)) continue;
      f.put(r.x + i, r.y + j, role, sideLight(i, r.w));
    }
  }
}

/** The eye row of a head. */
function eyeRowOf(sp: Species, g: HumanoidGeom): number {
  return g.head.y + (sp.eyeRow ?? Math.floor(g.head.h / 2));
}

/** The two eye columns: the face turned a little to the right. */
function eyeCols(g: HumanoidGeom): readonly [number, number] {
  const cx = g.head.x + Math.floor(g.head.w / 2);
  return [cx, cx + 2];
}

/** Draw a species' standing figure in a pose. */
function drawRig(f: Figure, sp: Species, g: HumanoidGeom, k: FrameKey): void {
  const b = sp.build;
  sp.behind?.(f, g, k);
  if (sp.noLegs !== true) {
    for (const [leg, l] of [[g.legL, 1], [g.legR, 0.85]] as const) {
      for (let j = 0; j < leg.h; j += 1) for (let i = 0; i < leg.w; i += 1) f.put(leg.x + i, leg.y + j, j >= leg.h - b.bootH ? 'boot' : 'pants', sideLight(i, leg.w) * l);
    }
    // A seated figure's lap: the thighs from the hips to the knees, the knees' ends in light.
    const lap = g.lap;
    if (lap !== null) for (let j = 0; j < lap.h; j += 1) for (let i = 0; i < lap.w; i += 1) f.put(lap.x + i, lap.y + j, 'pants', (j === 0 ? 1 : 0.8) * (i >= lap.w - 2 ? 1.05 : 0.9));
  }
  const t = g.torso;
  for (let j = 0; j < t.h; j += 1) for (let i = 0; i < t.w; i += 1) f.put(t.x + i, t.y + j, b.belt && j === t.h - 1 ? 'belt' : 'shirt', sideLight(i, t.w));
  arm(f, g.shoulderL, g.handL, b, 1);
  headShape(f, g.head, g.back ? (sp.backHeadRole ?? sp.headRole ?? 'skin') : (sp.headRole ?? 'skin'));
  sp.front?.(f, g, k);
  const eye = sp.eyeRole === undefined ? 'eye' : sp.eyeRole;
  if (!g.back && eye !== null) {
    const y = eyeRowOf(sp, g);
    for (const x of eyeCols(g)) {
      if (g.eyes) f.put(x, y, eye);
      else if (eye === 'eye') f.put(x, y, 'mouth');
    }
  }
  arm(f, g.shoulderR, g.handR, b, 0.75);
  if (!g.lying && sp.kit !== undefined) {
    sp.kit(f, g, k);
    fist(f, g.handR, b, 0.75);
  }
}

// ---------- lying down, shadows, frames ----------

/** How steeply a lying body slopes along the floor's diagonal: a pixel down (or up) for every two across. */
const LYING_SLOPE = 0.5;

/**
 * Where pixel `(x, y)` of a standing frame lies when it is laid down: the body along the floor's
 * diagonal through the tile's middle, fallen the way it faced: from the front (facing 0) its head
 * toward the lower right and its feet toward the upper left, from behind (facing 3) its head toward
 * the upper right; the side it is lit on uppermost. Each column of the laid body moves at most a
 * pixel from its neighbour's, so its outline stays closed.
 */
function layPoint(x: number, y: number, anchor: Point, standH: number, facing: number): readonly [number, number] {
  const half = Math.floor(standH / 2);
  const nx = anchor.x - half + (anchor.y - y);
  const along = nx - anchor.x;
  const slope = facing === 0 ? LYING_SLOPE : -LYING_SLOPE;
  return [nx, anchor.y - 1 + (x - anchor.x) + Math.floor(along * slope + 0.5)];
}

/**
 * A standing frame laid on the ground ({@link layPoint}): drawn from the front (a lying pose is),
 * so the face, the beard and the hair round the head show at one end and the boots at the other.
 * The gear batch lays its worn layers down with the same call, so they stay on the body.
 */
export function lieDown(src: Raster, anchor: Point, standH: number, facing: number): Raster {
  const out = new Raster(src.width, src.height);
  for (let y = 0; y < src.height; y += 1) {
    for (let x = 0; x < src.width; x += 1) {
      const at = (y * src.width + x) * 4;
      if ((src.data[at + 3] as number) === 0) continue;
      const [nx, ny] = layPoint(x, y, anchor, standH, facing);
      if (nx < 0 || ny < 0 || nx >= out.width || ny >= out.height) continue;
      const to = (ny * out.width + nx) * 4;
      for (let c = 0; c < 4; c += 1) out.data[to + c] = src.data[at + c] as number;
    }
  }
  // Where the shear opened a corner of the outline, close it: an empty pixel beside the body and next to the outline.
  const solid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < out.width && y < out.height && (out.data[(y * out.width + x) * 4 + 3] as number) === 255;
  const lined = (x: number, y: number): boolean => solid(x, y) && out.get(x, y).c === OUTLINE_COLOR;
  const body = (x: number, y: number): boolean => solid(x, y) && !lined(x, y);
  const gaps: [number, number][] = [];
  for (let y = 0; y < out.height; y += 1) {
    for (let x = 0; x < out.width; x += 1) {
      if ((out.data[(y * out.width + x) * 4 + 3] as number) !== 0) continue;
      if (!(body(x - 1, y) || body(x + 1, y) || body(x, y - 1) || body(x, y + 1))) continue;
      let near = false;
      for (let j = -1; j <= 1 && !near; j += 1) for (let i = -1; i <= 1; i += 1) if (lined(x + i, y + j)) near = true;
      if (near) gaps.push([x, y]);
    }
  }
  for (const [x, y] of gaps) out.set(x, y, OUTLINE_COLOR);
  return out;
}

/** A flattened shadow on the ground under the anchor, in the basis's floor proportions, under what is drawn. */
function shadowHeight(halfW: number, basis: SpriteBasis): number {
  const ratio = (basis.ay + basis.by) / Math.max(1, basis.ax - basis.bx);
  return Math.max(1, Math.round(halfW * ratio * 0.5));
}

function groundShadow(r: Raster, a: Point, halfW: number, basis: SpriteBasis): void {
  const rw = halfW;
  const rh = shadowHeight(halfW, basis);
  for (let dy = -rh; dy <= rh; dy += 1) {
    for (let dx = -rw; dx <= rw; dx += 1) {
      if ((dx * dx) / (rw * rw) + (dy * dy) / (rh * rh) > 1) continue;
      if (r.alphaAt(a.x + dx, a.y + dy) === 0) r.set(a.x + dx, a.y + dy, 0x000000, 0.3);
    }
  }
}

/** The facings a humanoid is drawn in: the front (0) and the back (3). */
const DRAWN: readonly number[] = [0, 3];

/** What a frame covers, for measuring: its figures, and how it is laid and shadowed. */
interface FrameExtent {
  readonly figures: readonly Figure[];
  readonly anchor: Point;
  readonly lying: boolean;
  readonly standH: number;
  readonly shadow: number;
  readonly facing: number;
}

/**
 * A frame size and anchor holding every frame, with a clear pixel round the edge: the union of
 * every frame's figure pixels with their outline, laid down when lying, and its shadow. Measured on
 * the figures alone (nothing painted), on a scratch canvas sized for the standing height `standH`.
 */
function measure(standH: number, frames: Readonly<Record<string, number>>, extentOf: (w: number, h: number, anchor: Point, anim: string, frame: number, facing: number) => FrameExtent): { size: { w: number; h: number }; anchor: Point } {
  const w = 2 * standH + 48;
  const h = 2 * standH + 40;
  const anchor: Point = { x: standH + 24, y: standH + 30 };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const add = (x: number, y: number): void => {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  };
  for (const facing of DRAWN) {
    for (const anim of Object.keys(frames)) {
      for (let fr = 0; fr < (frames[anim] as number); fr += 1) {
        const e = extentOf(w, h, anchor, anim, fr, facing);
        for (const f of e.figures) {
          for (let i = 0; i < f.role.length; i += 1) {
            if ((f.role[i] as number) < 0) continue;
            const x = i % w;
            const y = (i - x) / w;
            {
              if (x === 0 || y === 0 || x === w - 1 || y === h - 1) throw new Error('humanoid art: a frame reaches the measuring canvas edge');
              // The pixel and its outline, laid down as lieDown lays it.
              for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
                const px = x + ox;
                const py = y + oy;
                if (e.lying) add(...layPoint(px, py, e.anchor, e.standH, e.facing));
                else add(px, py);
              }
            }
          }
        }
        const rh = shadowHeight(e.shadow, STEEP_FLOOR);
        add(e.anchor.x - e.shadow, e.anchor.y - rh);
        add(e.anchor.x + e.shadow, e.anchor.y + rh);
      }
    }
  }
  return { size: { w: x1 - x0 + 3, h: y1 - y0 + 3 }, anchor: { x: anchor.x - x0 + 1, y: anchor.y - y0 + 1 } };
}

/** The anchor of a frame, from the draw context's tile origin and basis: the tile's top centre. */
function anchorOf(ctx: SpriteDrawContext): Point {
  return { x: Math.round(ctx.origin.x + 0.5 * (ctx.basis.ax + ctx.basis.bx)), y: Math.round(ctx.origin.y + 0.5 * (ctx.basis.ay + ctx.basis.by)) };
}

const STEEP_FLOOR: SpriteBasis = { ax: 16, ay: 12, bx: -16, by: 12, cx: 0, cy: -10 };

// ---------- species frames ----------

/** Draw one frame of a species: the figure, its outline, laid down when lying, its shadow. */
/** A species' figure in a frame, and how it lies and is shadowed. */
function speciesFrame(sp: Species, w: number, h: number, anchor: Point, anim: string, frame: number, facing: number): FrameExtent {
  const pose = poseOf(anim, frame, sp.build, sp.reach === true);
  const g = geomOf(sp.build, pose, facing, anchor);
  const f = new Figure(w, h);
  drawRig(f, sp, g, { anim, frame });
  const half = sp.shadow ?? Math.ceil((2 * sp.build.legW + sp.build.legGap) / 2) + 2;
  return { figures: [f], anchor, lying: pose.lying, standH: g.standH, shadow: pose.lying ? Math.ceil(g.standH / 2) + 1 : half, facing };
}

function drawSpecies(r: Raster, sp: Species, anchor: Point, anim: string, frame: number, facing: number, basis: SpriteBasis): void {
  const e = speciesFrame(sp, r.width, r.height, anchor, anim, frame, facing);
  const f = e.figures[0] as Figure;
  const s = new Raster(r.width, r.height);
  paint(s, f, (role) => sp.colors[role]);
  outlineOf(s, (x, y) => f.has(x, y), (x, y) => f.has(x, y));
  r.draw(e.lying ? lieDown(s, anchor, e.standH, facing) : s, 0, 0);
  groundShadow(r, anchor, e.shadow, basis);
}

/** The animations of a species: a humanoid's, and a feaster's `feast` 2 (T-1567). */
const framesOf = (sp: Species): Readonly<Record<string, number>> => (sp.feasts === true ? { ...HUMANOID_FRAMES, feast: 2 } : HUMANOID_FRAMES);

function defineSpecies(id: string, sp: Species): SpriteDef {
  const m = measure(standHeight(sp.build), framesOf(sp), (w, h, a, anim, fr, facing) => speciesFrame(sp, w, h, a, anim, fr, facing));
  return {
    key: `creature:${id}`,
    size: m.size,
    anchor: m.anchor,
    facings: 2,
    frames: framesOf(sp),
    tint: 'none',
    draw(r, ctx) {
      drawSpecies(r, sp, anchorOf(ctx), ctx.anim, ctx.frame, ctx.facing, ctx.basis);
    },
  };
}

// ---------- kit ----------

type Weapon = 'sword' | 'axe' | 'club' | 'staff' | 'glaive' | 'shovel' | 'whip' | 'bomb' | 'pick' | 'knife' | 'rattle';

/** A weapon in the weapon hand, pointing along the pose's angle. */
function held(f: Figure, g: HumanoidGeom, w: Weapon, k: FrameKey): void {
  const h = g.handR;
  const a = (g.weapon * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const px = -dy;
  const py = dx;
  const at = (t: number, s = 0): Point => ({ x: Math.round(h.x + dx * t + px * s), y: Math.round(h.y + dy * t + py * s) });
  const shaft = (t0: number, t1: number, role: Role, light = 1): void => {
    const p0 = at(t0);
    const p1 = at(t1);
    f.line(p0.x, p0.y, p1.x, p1.y, role, light);
  };
  const dot = (p: Point, role: Role, light = 1): void => f.put(p.x, p.y, role, light);
  switch (w) {
    case 'sword':
      shaft(1, 6, 'metal');
      dot(at(1, 1), 'trim');
      dot(at(1, -1), 'trim');
      dot(at(-1), 'trim', 0.8);
      break;
    case 'knife':
      shaft(1, 3, 'metal');
      break;
    case 'axe':
      shaft(-2, 7, 'wood');
      for (let t = 5; t <= 7; t += 1) {
        dot(at(t, 1), 'metal');
        dot(at(t, 2), 'metal', 0.8);
      }
      dot(at(6, 3), 'metal', 0.62);
      break;
    case 'club':
      shaft(-1, 6, 'wood');
      for (let t = 4; t <= 7; t += 1) {
        dot(at(t, 1), 'wood', 0.8);
        dot(at(t, -1), 'wood', 0.9);
      }
      dot(at(7), 'wood', 0.8);
      break;
    case 'staff': {
      shaft(-4, 10, 'wood');
      const o = at(11);
      for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) f.put(o.x + ox, o.y + oy, ox === 0 && oy === 0 ? 'glow' : 'glow2');
      break;
    }
    case 'glaive': {
      shaft(-6, 13, 'wood');
      for (let t = 13; t <= 17; t += 1) dot(at(t), 'metal');
      for (let t = 12; t <= 15; t += 1) dot(at(t, 1), 'metal', 0.8);
      dot(at(16, 1), 'glow');
      dot(at(14, 2), 'glow');
      dot(at(12, -1), 'trim');
      break;
    }
    case 'shovel':
      shaft(-2, 7, 'wood');
      for (let t = 8; t <= 10; t += 1) for (let s = -1; s <= 1; s += 1) dot(at(t, s), 'metal', s < 0 ? 1 : 0.8);
      break;
    case 'pick':
      shaft(-2, 7, 'wood');
      for (let s = -3; s <= 3; s += 1) dot(at(Math.abs(s) === 3 ? 7 : 8, s), 'metal', s < 0 ? 1 : 0.8);
      break;
    case 'whip': {
      shaft(0, 2, 'wood');
      const e = at(2);
      if (g.weapon > -30 && g.weapon < 30) {
        for (let t = 3; t <= 10; t += 1) dot(at(t, t > 8 ? 1 : 0), 'leather');
      } else {
        for (let j = 1; j <= 5; j += 1) f.put(e.x + (j > 3 ? 1 : 0), e.y + j, 'leather');
        f.put(e.x + 2, e.y + 5, 'leather');
      }
      break;
    }
    case 'rattle': {
      // A staff with a skull on it, and bones hung under the skull, swinging.
      shaft(-4, 7, 'wood');
      const o = at(9);
      for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) f.put(o.x + i, o.y + j, 'bone', i > 0 ? 0.85 : 1);
      f.put(o.x - 1, o.y, 'dark');
      f.put(o.x + 1, o.y, 'dark');
      const swing = (k.frame + (k.anim === 'walk' ? 1 : 0)) % 2;
      for (let j = 2; j <= 4; j += 1) {
        f.put(o.x + 2, o.y + j - swing, 'bone', j === 3 ? 0.7 : 1);
        if (j < 4) f.put(o.x - 2, o.y + j - 1 + swing, 'bone', 0.85);
      }
      break;
    }
    case 'bomb': {
      const c = { x: h.x + 1, y: h.y - 2 };
      for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) f.put(c.x + i, c.y + j, 'dark', i < 0 || j < 0 ? 1 : 0.7);
      f.put(c.x - 1, c.y - 1, 'metal', 0.7);
      f.put(c.x, c.y - 2, 'leather');
      f.put(c.x + ((k.frame + (k.anim === 'walk' ? 1 : 0)) % 2), c.y - 3, 'glow2');
      break;
    }
  }
}

/** A round shield on the off arm: in front of the body from the front, behind it from the back. */
function shield(f: Figure, g: HumanoidGeom, face: Role, rim: Role, boss: Role): void {
  const c = { x: g.handL.x - 1, y: g.handL.y - 2 };
  for (let j = -3; j <= 2; j += 1) {
    for (let i = -2; i <= 2; i += 1) {
      if ((j === -3 || j === 2) && Math.abs(i) === 2) continue;
      const edge = Math.abs(i) === 2 || j === -3 || j === 2;
      f.put(c.x + i, c.y + j, edge ? rim : face, i < 0 ? 1 : 0.8);
    }
  }
  f.put(c.x, c.y, boss);
}

/** A bow in the off hand, its string toward the body. */
function bow(f: Figure, g: HumanoidGeom): void {
  const h = g.handL;
  for (let j = -5; j <= 4; j += 1) f.put(h.x - 1 - (Math.abs(j + 0.5) < 3 ? 1 : 0), h.y + j, 'wood', 0.9);
  for (let j = -5; j <= 4; j += 1) f.put(h.x, h.y + j, 'cloth', 0.9);
  f.put(h.x - 1, h.y, 'skin');
}

/** A hood over the head: the face in shadow in an opening, a tip leaning back. */
function hood(f: Figure, g: HumanoidGeom, role: Role, face: Role, eyeRow: number): void {
  const hd = g.head;
  headShape(f, hd, role);
  f.put(hd.x + 1, hd.y - 1, role, 0.9);
  if (hd.w >= 6) f.put(hd.x, hd.y - 1, role, 0.8);
  if (g.back) {
    f.put(hd.x, hd.y - 2, role, 0.8);
    return;
  }
  for (let j = 0; j < 2; j += 1) for (let i = 2; i < hd.w - 1; i += 1) f.put(hd.x + i, eyeRow + j, face, 1);
}

/** Hair over a head: a fringe on top, the side and back of the head, `long` rows down the back. */
function plainHair(f: Figure, g: HumanoidGeom, role: Role, long: number): void {
  const hd = g.head;
  for (let i = 1; i < hd.w - 1; i += 1) f.put(hd.x + i, hd.y, role, sideLight(i, hd.w));
  if (g.back) {
    for (let j = 0; j < hd.h; j += 1) for (let i = 0; i < hd.w; i += 1) if (j > 0 || (i > 0 && i < hd.w - 1)) f.put(hd.x + i, hd.y + j, role, sideLight(i, hd.w) * (j % 2 === 1 ? 0.9 : 1));
    for (let j = 0; j < long; j += 1) for (let i = 1; i < hd.w - 1; i += 1) f.put(hd.x + i, hd.y + hd.h + j, role, sideLight(i, hd.w) * 0.95);
    return;
  }
  for (let i = 0; i < hd.w; i += 1) f.put(hd.x + i, hd.y + 1, role, sideLight(i, hd.w));
  for (let j = 1; j < Math.min(hd.h, 3 + long); j += 1) f.put(hd.x, hd.y + j, role, 0.9);
  for (let j = 1; j < long; j += 1) f.put(hd.x - 1, hd.y + j, role, 0.85);
}

/** A cloak hanging from the shoulders: its edges past the body from the front, its whole back from behind. */
function cloak(f: Figure, g: HumanoidGeom, role: Role, below: number): void {
  const t = g.torso;
  const bottom = t.y + t.h + below;
  if (g.back) {
    for (let y = t.y; y < bottom; y += 1) {
      const grow = y - t.y >= 4 ? 1 : 0;
      for (let x = t.x - 1 - grow; x <= t.x + t.w + grow; x += 1) f.put(x, y, role, (y + x) % 5 === 0 ? 0.85 : x < t.x + t.w / 2 ? 1 : 0.82);
    }
    return;
  }
  for (let y = t.y + 1; y < bottom; y += 1) {
    f.put(t.x - 2, y, role, 0.8);
    f.put(t.x + t.w + 1, y, role, 0.6);
  }
  for (let x = t.x - 1; x <= t.x + t.w; x += 1) f.put(x, bottom - 1, role, 0.7);
}

/**
 * A cloak seen from behind on a slender build: from the shoulders down past the hips, as wide as the
 * back and a pixel wider each side below the hips, ending `below` rows under the torso: the arms
 * hang past it and the legs and boots show under its hem.
 */
function backCloak(f: Figure, g: HumanoidGeom, role: Role, below: number): void {
  const t = g.torso;
  const hips = t.y + t.h;
  for (let y = t.y; y < hips + below; y += 1) {
    const grow = y >= hips ? 1 : 0;
    for (let x = t.x - grow; x < t.x + t.w + grow; x += 1) f.put(x, y, role, (y + x) % 5 === 0 ? 0.85 : x < t.x + t.w / 2 ? 1 : 0.82);
  }
  for (let x = t.x - 1; x <= t.x + t.w; x += 1) f.put(x, hips + below - 1, role, 0.7);
}

// ---------- the species ----------

const HUMAN_BUILD = build({ headW: 5, headH: 5, torsoW: 7, torsoH: 7, legH: 7, legW: 3, armH: 6, belt: true });
const ELF_BUILD = build({ headW: 5, headH: 5, torsoW: 5, torsoH: 7, legH: 8, legW: 2, armH: 6, belt: true });
const GLOAM_BUILD = build({ headW: 7, headH: 5, torsoW: 7, torsoH: 5, legH: 3, legW: 2, armH: 4, belt: true });
const GLOAM_SMALL = build({ headW: 6, headH: 5, torsoW: 6, torsoH: 4, legH: 3, legW: 2, armH: 4, belt: true });

const GLOAM_COLORS = { hood: 0x241e2e, skin: 0x3a3040, mouth: 0x241e2e, glow: 0xf0e040, pants: 0x2a2430, boot: 0x16121c, belt: 0x3a2a1e } as const;

/** A gloam: a short hooded figure with yellow eyes in the dark of its hood, its kit drawn in. */
function gloam(tunic: Rgb, extra: Partial<Record<Role, Rgb>>, decor: { behind?: Decor; front?: Decor; kit?: Decor; small?: boolean }): Species {
  const b = decor.small === true ? GLOAM_SMALL : GLOAM_BUILD;
  const eyeRow = 2;
  return {
    build: b,
    colors: palette({ ...GLOAM_COLORS, shirt: tunic, sleeve: shade(tunic, 0.85), ...extra }),
    headRole: 'hood',
    eyeRole: 'glow',
    eyeRow,
    ...(decor.behind === undefined ? {} : { behind: decor.behind }),
    front(f, g, k) {
      hood(f, g, 'hood', 'skin', g.head.y + eyeRow);
      decor.front?.(f, g, k);
    },
    ...(decor.kit === undefined ? {} : { kit: decor.kit }),
  };
}

/** Mail over a torso: a checker of metal. */
function mail(f: Figure, t: Rect, role: Role): void {
  for (let j = 0; j < t.h - 1; j += 1) for (let i = 0; i < t.w; i += 1) if ((i + j) % 2 === 0) f.put(t.x + i, t.y + j, role, sideLight(i, t.w));
}

/** A diagonal strap across the torso. */
function strap(f: Figure, t: Rect, role: Role): void {
  f.line(t.x, t.y, t.x + t.w - 1, t.y + t.h - 2, role, 0.9);
}

/** Claws at a hand: two pale points below it. */
function claws(f: Figure, h: Point, n: number): void {
  for (let j = 1; j <= n; j += 1) {
    f.put(h.x, h.y + j, 'claw', 1);
    f.put(h.x + 1, h.y + j - 1 + (j === n ? 0 : 1), 'claw', 0.8);
  }
}

const SPECIES: Readonly<Record<string, Species>> = {
  human: {
    build: HUMAN_BUILD,
    colors: palette({ skin: 0xe0b088, hair: 0x5a3a22, shirt: 0x9a6a3a, sleeve: 0x8a5a30, pants: 0x50586a, boot: 0x3a2a1e, belt: 0x2a1e14, cloth: 0x7a3a2a, leather: 0x6a4a2e }),
    backHeadRole: 'hair',
    front(f, g) {
      plainHair(f, g, 'hair', 0);
      // A felt cap with a short brim.
      const hd = g.head;
      for (let i = 0; i < hd.w; i += 1) f.put(hd.x + i, hd.y - 1, 'cloth', sideLight(i, hd.w));
      for (let i = 1; i < hd.w - 1; i += 1) f.put(hd.x + i, hd.y - 2, 'cloth', sideLight(i, hd.w));
      if (!g.back) f.put(hd.x + hd.w, hd.y, 'cloth', 0.7);
      // A satchel's strap, and the satchel at the hip.
      strap(f, g.torso, 'leather');
      const t = g.torso;
      if (!g.back) f.rect(t.x + t.w - 2, t.y + t.h - 2, 2, 2, 'leather', 0.9);
    },
  },
  elf: {
    build: ELF_BUILD,
    colors: palette({ skin: 0xf0d8b8, hair: 0xe8d890, shirt: 0x3a8a4a, sleeve: 0x347a42, pants: 0x6a5a3a, boot: 0x4a3a28, belt: 0x8a6a2a, cloak: 0x2a5a3a, trim: 0xd8c060 }),
    backHeadRole: 'hair',
    behind(f, g) {
      if (!g.back) cloak(f, g, 'cloak', 6);
    },
    front(f, g) {
      const hd = g.head;
      const ey = hd.y + 2;
      if (g.back) {
        // From behind a person and not a bottle: the cloak no wider than the back and hemmed at the
        // knee, the arms past it and the boots under it; the hair to the shoulders, the long ears past it.
        backCloak(f, g, 'cloak', 4);
        plainHair(f, g, 'hair', 1);
        for (const [x, d, l] of [[hd.x - 1, -1, 0.9], [hd.x + hd.w, 1, 0.7]] as const) {
          f.put(x, ey - 1, 'skin', l);
          f.put(x + d, ey - 2, 'skin', l);
        }
      } else {
        // Long hair, a long pointed ear.
        plainHair(f, g, 'hair', 5);
        f.put(hd.x - 1, ey - 1, 'skin', 0.9);
        f.put(hd.x - 2, ey - 2, 'skin', 0.9);
      }
      // A gold circlet.
      for (let i = 1; i < hd.w - 1; i += 1) f.put(hd.x + i, hd.y + 1, 'trim', i < 3 ? 1 : 0.8);
    },
  },
  wildwood_bearer: {
    build: ELF_BUILD,
    colors: palette({ skin: 0xe8d0a8, hair: 0x8a4a2a, shirt: 0x6a7a3a, sleeve: 0x5a6a32, pants: 0x5a4a32, boot: 0x3a2e20, belt: 0x6a4a2a, pack: 0xa87c48, cloth: 0x9a3a2a, leather: 0x5a3a22 }),
    backHeadRole: 'hair',
    behind(f, g) {
      if (g.back) return;
      // A tall wicker pack, seen past the shoulders.
      const t = g.torso;
      for (let y = t.y - 5; y < t.y + 2; y += 1) for (let x = t.x - 1; x <= t.x + t.w; x += 1) f.put(x, y, 'pack', ((y + 40) % 2 === 0 ? 1 : 0.82) * (x <= t.x + 1 ? 1 : 0.8));
      for (let x = t.x; x < t.x + t.w; x += 1) f.put(x, t.y - 6, 'cloth', x < t.x + 2 ? 1 : 0.8);
    },
    front(f, g) {
      const t = g.torso;
      if (g.back) {
        // From behind: the head above the pack, its ears showing, and the wicker pack between the
        // shoulders from the nape to the belt, a bedroll on it, the arms past it.
        plainHair(f, g, 'hair', 0);
        const hd = g.head;
        f.put(hd.x - 1, hd.y + 1, 'skin', 0.9);
        f.put(hd.x + hd.w, hd.y + 1, 'skin', 0.7);
        for (let y = t.y - 1; y < t.y + t.h - 1; y += 1) for (let x = t.x; x < t.x + t.w; x += 1) f.put(x, y, 'pack', ((y + 40) % 2 === 0 ? 1 : 0.82) * ((x + y) % 4 === 0 ? 0.85 : 1) * (x <= t.x + 1 ? 1 : 0.8));
        for (let x = t.x; x < t.x + t.w; x += 1) f.put(x, t.y - 2, 'cloth', x < t.x + 2 ? 1 : 0.8);
        return;
      }
      plainHair(f, g, 'hair', 3);
      const hd = g.head;
      f.put(hd.x - 1, hd.y + 1, 'skin', 0.9);
      // The pack's straps over the shoulders.
      for (let y = t.y; y < t.y + 4; y += 1) {
        f.put(t.x + 1, y, 'leather', 1);
        f.put(t.x + t.w - 2, y, 'leather', 0.8);
      }
    },
  },
  hillfolk_bandit: {
    build: build({ headW: 5, headH: 5, torsoW: 7, torsoH: 6, legH: 6, legW: 3, armH: 6, belt: true }),
    colors: palette({ skin: 0xc89870, hood: 0x5a5040, mask: 0x8a2a24, shirt: 0x6a4a2e, sleeve: 0x7a6a50, pants: 0x4a4434, boot: 0x2e261c, belt: 0x2a2018, metal: 0xa8b0b8 }),
    backHeadRole: 'hood',
    front(f, g) {
      const hd = g.head;
      const t = g.torso;
      // A hood and a mantle over the shoulders, a red kerchief over the face.
      for (let i = 0; i < hd.w; i += 1) for (let j = 0; j < 2; j += 1) if (j > 0 || (i > 0 && i < hd.w - 1)) f.put(hd.x + i, hd.y + j, 'hood', sideLight(i, hd.w));
      f.put(hd.x + 1, hd.y - 1, 'hood', 0.9);
      for (let j = 1; j < hd.h; j += 1) f.put(hd.x - 1, hd.y + j, 'hood', 0.85);
      if (g.back) {
        for (let j = 0; j < hd.h; j += 1) for (let i = 0; i < hd.w; i += 1) if (j > 0) f.put(hd.x + i, hd.y + j, 'hood', sideLight(i, hd.w));
        f.put(hd.x + hd.w, hd.y + 2, 'hood', 0.7);
      } else {
        f.put(hd.x, hd.y + 2, 'hood', 0.9);
        for (let i = 1; i < hd.w; i += 1) for (let j = 3; j < hd.h; j += 1) f.put(hd.x + i, hd.y + j, 'mask', sideLight(i, hd.w));
      }
      for (let i = -1; i <= t.w; i += 1) f.put(t.x + i, t.y, 'hood', i < t.w / 2 ? 1 : 0.8);
      for (let i = 0; i < t.w; i += 1) f.put(t.x + i, t.y + 1, 'hood', i < t.w / 2 ? 0.9 : 0.72);
      if (!g.back) f.put(t.x + 1, t.y + t.h - 1, 'metal');
    },
    kit(f, g, k) {
      held(f, g, 'club', k);
    },
  },
  gloam_warrior: gloam(0x8a2a2a, { wood: 0x6a4a2a, metal: 0xc0c8d0 }, {
    behind(f, g) {
      if (g.back) shield(f, g, 'wood', 'metal', 'trim');
    },
    front(f, g) {
      if (!g.back) shield(f, g, 'wood', 'metal', 'trim');
    },
    kit(f, g, k) {
      held(f, g, 'sword', k);
    },
  }),
  gloam_archer: gloam(0x6a3a2a, { cloth: 0xe8e0d0, wood: 0x8a6a3a }, {
    behind(f, g) {
      if (g.back) return;
      // The quiver over the back, its fletchings past the right shoulder.
      const t = g.torso;
      for (let j = -3; j < 3; j += 1) f.put(t.x + t.w, t.y + j, 'leather', 0.7);
      f.put(t.x + t.w + 1, t.y - 4, 'cloth');
      f.put(t.x + t.w, t.y - 4, 'cloth', 0.8);
    },
    front(f, g) {
      if (!g.back) return;
      const t = g.torso;
      f.line(t.x + 1, t.y + t.h - 1, t.x + t.w - 2, t.y - 3, 'leather', 0.9);
      f.line(t.x + 2, t.y + t.h - 1, t.x + t.w - 1, t.y - 3, 'leather', 0.75);
      f.put(t.x + t.w - 1, t.y - 4, 'cloth');
      f.put(t.x + t.w, t.y - 4, 'cloth', 0.8);
    },
    kit(f, g) {
      bow(f, g);
    },
  }),
  gloam_captain: gloam(0xb03028, { cloak: 0x6a1a1a, metal: 0xa8b0b8, cloth: 0xa02020, bone: 0xe8e0c8, wood: 0x6a4a2a }, {
    behind(f, g) {
      if (!g.back) cloak(f, g, 'cloak', 3);
      else shield(f, g, 'cloth', 'metal', 'trim');
    },
    front(f, g) {
      const hd = g.head;
      if (g.back) cloak(f, g, 'cloak', 3);
      else mail(f, g.torso, 'metal');
      // A horned helm over the hood.
      for (let i = 0; i < hd.w; i += 1) for (let j = -1; j < 2; j += 1) if (j >= 0 || (i > 0 && i < hd.w - 1)) f.put(hd.x + i, hd.y + j, 'metal', sideLight(i, hd.w));
      f.put(hd.x - 1, hd.y, 'bone', 0.9);
      f.put(hd.x - 1, hd.y - 1, 'bone', 0.9);
      f.put(hd.x - 2, hd.y - 2, 'bone', 0.9);
      f.put(hd.x + hd.w, hd.y, 'bone', 0.75);
      f.put(hd.x + hd.w, hd.y - 1, 'bone', 0.75);
      f.put(hd.x + hd.w + 1, hd.y - 2, 'bone', 0.75);
      if (!g.back) shield(f, g, 'cloth', 'metal', 'trim');
    },
    kit(f, g, k) {
      held(f, g, 'axe', k);
    },
  }),
  gloam_hexer: gloam(0x5a2a6a, { glow2: 0xc080ff, wood: 0x5a4030 }, {
    front(f, g) {
      // A robe to the ankles, with a glowing sigil.
      const t = g.torso;
      const a = g.anchor;
      for (let y = t.y + t.h; y < a.y; y += 1) {
        const grow = y - (t.y + t.h) > 0 ? 1 : 0;
        for (let x = t.x - grow; x < t.x + t.w + grow; x += 1) f.put(x, y, 'shirt', sideLight(x - t.x + grow, t.w + 2 * grow) * 0.92);
      }
      if (!g.back) {
        f.put(t.x + 3, t.y + t.h + 1, 'glow2');
        f.put(t.x + 2, t.y + t.h + 2, 'glow2');
        f.put(t.x + 4, t.y + t.h + 2, 'glow2');
      }
    },
    kit(f, g, k) {
      held(f, g, 'staff', k);
    },
  }),
  gloam_blaster: gloam(0x7a5a2a, { dark: 0x1e1c20, glow2: 0xffa030, metal: 0x8a8a90, leather: 0x5a3a22 }, {
    front(f, g) {
      // A bandolier of powder charges.
      const t = g.torso;
      strap(f, t, 'leather');
      for (let i = 1; i < t.w - 1; i += 2) f.put(t.x + i, t.y + Math.round((i * (t.h - 2)) / (t.w - 1)), 'dark');
    },
    kit(f, g, k) {
      held(f, g, 'bomb', k);
    },
  }),
  gloam_driver: gloam(0x6a2a2a, { leather: 0x5a3a22, metal: 0x8a8a90 }, {
    front(f, g) {
      // A chain looped at the belt.
      const t = g.torso;
      if (!g.back) for (let i = 0; i < 3; i += 1) f.put(t.x + 1 + i, t.y + t.h - (i % 2), 'metal', 0.9);
    },
    kit(f, g, k) {
      held(f, g, 'whip', k);
    },
  }),
  gloam_picklock: gloam(0x3a3a4a, { metal: 0xb8c0c8, glow: 0xffd060, glow2: 0xffa030 }, {
    small: true,
    front(f, g) {
      // A ring of picks at the belt.
      const t = g.torso;
      if (!g.back) {
        f.put(t.x + t.w - 2, t.y + t.h, 'metal');
        f.put(t.x + t.w - 1, t.y + t.h + 1, 'metal', 0.8);
      }
    },
    kit(f, g, k) {
      held(f, g, 'knife', k);
      // A shuttered lantern in the off hand.
      const h = g.handL;
      for (let j = 1; j <= 3; j += 1) for (let i = -1; i <= 0; i += 1) f.put(h.x + i, h.y + j, j === 2 ? 'glow' : 'metal', i < 0 ? 1 : 0.8);
      f.put(h.x - 1, h.y + 2, 'glow2');
    },
  }),
  gloam_sapper: gloam(0x6a5a3a, { leather: 0x5a3a22, metal: 0x9aa0a8, wood: 0x7a5a3a }, {
    front(f, g) {
      const t = g.torso;
      const hd = g.head;
      // A leather cap over the hood, a satchel of tools at the hip.
      for (let i = 1; i < hd.w - 1; i += 1) f.put(hd.x + i, hd.y, 'leather', sideLight(i, hd.w));
      for (let i = 0; i < hd.w; i += 1) f.put(hd.x + i, hd.y + 1, 'leather', sideLight(i, hd.w) * 0.9);
      if (!g.back) f.rect(t.x - 1, t.y + t.h - 2, 3, 2, 'leather', 0.9);
    },
    kit(f, g, k) {
      held(f, g, 'shovel', k);
    },
  }),
  gloam_snatcher: gloam(0x2a2a3a, { cloth: 0x9a8a5a, leather: 0x5a3a22, metal: 0xb8c0c8 }, {
    small: true,
    behind(f, g) {
      if (!g.back) sack(f, g);
    },
    front(f, g) {
      if (g.back) sack(f, g);
    },
    kit(f, g, k) {
      held(f, g, 'knife', k);
    },
  }),
  troll: {
    build: build({ headW: 6, headH: 6, torsoW: 12, torsoH: 9, legH: 6, legW: 4, legGap: 2, armW: 2, armH: 10, hand: 3, shoulder: 1, hunch: 2, headDrop: 2 }),
    colors: palette({ skin: 0x5a7a4a, shirt: 0x5a7a4a, pants: 0x527044, boot: 0x3a5030, cloth: 0x6a5030, hair: 0x2a3a20, bone: 0xe8e0c8, glow: 0xf0e040, mouth: 0x2a1a14, wood: 0x6a4a2a }),
    eyeRole: 'glow',
    eyeRow: 2,
    shadow: 8,
    front(f, g) {
      const t = g.torso;
      const hd = g.head;
      // A hide loincloth, a tuft of hair, the tusks.
      for (let i = 0; i < t.w; i += 1) for (let j = -1; j < 2; j += 1) if (j < 1 || (i > 2 && i < t.w - 3)) f.put(t.x + i, t.y + t.h + j, 'cloth', sideLight(i, t.w));
      for (let i = 1; i < hd.w - 2; i += 2) f.put(hd.x + i, hd.y - 1, 'hair', 0.9);
      if (g.back) {
        for (let j = 0; j < 4; j += 2) f.put(t.x + Math.floor(t.w / 2), t.y + j, 'hair', 0.9);
        return;
      }
      const [ex] = eyeCols(g);
      f.put(ex - 1, hd.y + 1, 'hair', 0.8);
      f.put(ex + 3, hd.y + 1, 'hair', 0.8);
      f.put(ex, hd.y + 4, 'bone');
      f.put(ex + 1, hd.y + 4, 'mouth');
      f.put(ex + 2, hd.y + 4, 'bone', 0.85);
      f.put(ex, hd.y + 3, 'bone');
      f.put(ex + 2, hd.y + 3, 'bone', 0.85);
    },
    kit(f, g, k) {
      held(f, g, 'club', k);
    },
  },
  trollkin: {
    build: build({ headW: 7, headH: 6, torsoW: 14, torsoH: 11, legH: 7, legW: 5, legGap: 2, armW: 3, armH: 11, hand: 4, shoulder: 1, hunch: 2, headDrop: 1 }),
    colors: palette({ skin: 0x7a6a5a, shirt: 0x7a6a5a, pants: 0x5a4a3a, boot: 0x3a2e22, metal: 0x70707a, bone: 0xd8d0b8, glow: 0xff6030, hair: 0x2a2018, mouth: 0x3a2018, dark: 0x2a2a30, leather: 0x4a3626 }),
    eyeRole: 'glow',
    eyeRow: 2,
    shadow: 9,
    front(f, g) {
      const t = g.torso;
      const hd = g.head;
      // A crest of dark spikes, crude iron plates on the shoulders, a necklace of bones.
      for (let i = 0; i < hd.w; i += 2) f.put(hd.x + i, hd.y - 1 - (i % 4 === 0 ? 1 : 0), 'hair', 0.9);
      for (let i = 0; i < hd.w; i += 1) f.put(hd.x + i, hd.y, 'hair', 0.9);
      for (const [sx, l] of [[t.x - 3, 1], [t.x + t.w - 1, 0.75]] as const) {
        for (let j = -1; j < 2; j += 1) for (let i = 0; i < 4; i += 1) f.put(sx + i, t.y + j, 'metal', l * (j < 0 ? 1.1 : 1));
        f.put(sx + 1, t.y, 'dark');
      }
      if (g.back) {
        for (let j = 2; j < t.h - 2; j += 2) f.put(t.x + Math.floor(t.w / 2), t.y + j, 'hair', 0.8);
        return;
      }
      for (let i = 3; i < t.w - 3; i += 1) f.put(t.x + i, t.y + 3 + Math.floor(Math.abs(i - t.w / 2) < 2 ? 1 : 0), i % 3 === 0 ? 'bone' : 'leather', 0.95);
      const [ex] = eyeCols(g);
      f.put(ex - 1, hd.y + 4, 'bone');
      f.put(ex + 2, hd.y + 4, 'bone', 0.85);
      f.put(ex, hd.y + 4, 'mouth');
      f.put(ex + 1, hd.y + 4, 'mouth');
    },
  },
  barrow_wight: {
    // A Hillfolk lord in his grave goods: tall and upright, a horned bronze helm, a shroud, a bronze sword.
    build: build({ headW: 5, headH: 5, torsoW: 7, torsoH: 7, legH: 7, legW: 3, armH: 6, belt: true }),
    colors: palette({ skin: 0xc8d8b0, sleeve: 0xa8b890, shirt: 0x6e7a5c, pants: 0x5a6450, boot: 0x4a5040, belt: 0xd8a040, mouth: 0x3c4632, glow: 0xf4ffd8, metal: 0xd89a48, trim: 0xf0c050, cloak: 0xa6b48c, bone: 0xe8e4cc, dark: 0x2a3024 }),
    eyeRole: 'glow',
    eyeRow: 3,
    behind(f, g) {
      if (!g.back) cloak(f, g, 'cloak', 5);
    },
    front(f, g) {
      const t = g.torso;
      const hd = g.head;
      if (g.back) backCloak(f, g, 'cloak', 5);
      // The shroud's hem, torn.
      for (let i = 0; i < t.w; i += 1) if (i % 3 !== 1) f.put(t.x + i, t.y + t.h, 'shirt', sideLight(i, t.w) * 0.85);
      // The helm, its brow band gold, and its horns.
      for (let i = 0; i < hd.w; i += 1) for (let j = -1; j < 2; j += 1) if (j >= 0 || (i > 0 && i < hd.w - 1)) f.put(hd.x + i, hd.y + j, 'metal', sideLight(i, hd.w));
      for (let i = 0; i < hd.w; i += 1) f.put(hd.x + i, hd.y + 1, 'trim', sideLight(i, hd.w));
      for (const [x, d, l] of [[hd.x - 1, -1, 1], [hd.x + hd.w, 1, 0.8]] as const) {
        f.put(x, hd.y, 'bone', l);
        f.put(x + d, hd.y - 1, 'bone', l);
        f.put(x + d, hd.y - 2, 'bone', l);
      }
      if (g.back) return;
      f.put(hd.x + 1, hd.y + 3, 'dark');
      f.put(hd.x + 3, hd.y + 3, 'dark');
      f.put(hd.x + 2, hd.y + 4, 'mouth');
      f.put(hd.x + 3, hd.y + 4, 'bone');
      // A gold torc, and ribs.
      for (let i = 1; i < t.w - 1; i += 1) f.put(t.x + i, t.y, 'trim', sideLight(i, t.w));
      for (let i = 1; i < t.w - 1; i += 2) f.put(t.x + i, t.y + 3, 'bone', sideLight(i, t.w) * 0.8);
    },
    kit(f, g, k) {
      held(f, g, 'sword', k);
    },
  },
  drowned_dead: {
    // Stooped, its long arms hanging: the restless dead hold theirs out.
    build: build({ headW: 5, headH: 5, torsoW: 6, torsoH: 6, legH: 5, legW: 2, armH: 9, hunch: 2, headDrop: 2 }),
    colors: palette({ skin: 0x7ab4a8, sleeve: 0x6ca49a, shirt: 0x35564f, pants: 0x28403c, boot: 0x5a8a82, mouth: 0x16302e, glow: 0xe8fff4, glow2: 0x9ae0e8, cloth: 0x16241f, rag: 0x4c7a34 }),
    eyeRole: 'glow',
    eyeRow: 3,
    front(f, g, k) {
      const t = g.torso;
      const hd = g.head;
      // Wet black hair to the shoulders.
      plainHair(f, g, 'cloth', 4);
      // Water weed over a shoulder and across the chest.
      for (let j = 0; j < t.h; j += 1) f.put(t.x + Math.min(t.w - 1, Math.floor(j / 2) + (g.back ? 2 : 1)), t.y + j, 'rag', j % 2 === 0 ? 1 : 0.8);
      f.put(t.x - 1, t.y + 1, 'rag');
      f.put(t.x + t.w, t.y + 3, 'rag', 0.8);
      if (g.lying) return;
      // Water running off the hands and the hem.
      const drop = (k.frame + (k.anim === 'walk' ? 1 : 0)) % 2;
      f.put(g.handL.x, g.handL.y + 2 + drop, 'glow2');
      f.put(t.x + 2, t.y + t.h + 1 - drop, 'glow2');
      if (!g.back) f.put(hd.x + 1, hd.y + 4, 'mouth');
    },
    kit(f, g, k) {
      f.put(g.handR.x, g.handR.y + 3 - ((k.frame + (k.anim === 'walk' ? 1 : 0)) % 2), 'glow2');
    },
  },
  restless_dead: {
    build: build({ headW: 5, headH: 5, torsoW: 5, torsoH: 6, legH: 6, legW: 2, armH: 6, hunch: 1 }),
    colors: palette({ skin: 0xb8b8a0, glow: 0x9af070, mouth: 0x3a3a30, shirt: 0x5a5448, sleeve: 0xb0b098, pants: 0x4a4438, boot: 0xa8a890, bone: 0xd8d8c8, dark: 0x24221e, rag: 0x8a8a80 }),
    eyeRole: 'glow',
    eyeRow: 2,
    reach: true,
    front(f, g) {
      const t = g.torso;
      const hd = g.head;
      // Wisps of hair, ribs through the rags, a ragged hem, the teeth.
      f.put(hd.x + 1, hd.y, 'rag', 0.9);
      f.put(hd.x, hd.y + 1, 'rag', 0.8);
      for (let i = 0; i < t.w; i += 1) if ((i + 1) % 2 === 0) f.put(t.x + i, t.y + t.h, 'shirt', 0.85);
      if (g.back) {
        for (let j = 1; j < t.h - 1; j += 2) f.put(t.x + 2, t.y + j, 'bone', 0.9);
        return;
      }
      for (let j = 1; j < t.h - 1; j += 2) for (let i = 1; i < t.w - 1; i += 2) f.put(t.x + i, t.y + j, 'bone', sideLight(i, t.w));
      const [ex] = eyeCols(g);
      f.put(ex - 1, hd.y + 2, 'dark');
      f.put(ex + 1, hd.y + 2, 'dark');
      for (let i = 0; i < 3; i += 1) f.put(ex + i, hd.y + 4, i % 2 === 0 ? 'bone' : 'dark');
    },
  },
  revenant: {
    // The captain of the old field: a restless dead a size larger, in rusted mail and a notched helm, with an axe.
    build: build({ headW: 6, headH: 6, torsoW: 8, torsoH: 7, legH: 7, legW: 3, armW: 1, armH: 7, hand: 2, hunch: 1 }),
    colors: palette({ skin: 0xb8b8a0, glow: 0x9af070, mouth: 0x3a3a30, shirt: 0x5a5448, sleeve: 0x8a7460, pants: 0x4a4438, boot: 0x3a3228, bone: 0xd8d8c8, dark: 0x24221e, metal: 0xa8a89c, leather: 0x8a5a3a, cloak: 0x7a2a22, wood: 0x6a4a2e, belt: 0x3a2a1e, trim: 0xb0884a }),
    eyeRole: 'glow',
    eyeRow: 3,
    shadow: 6,
    behind(f, g) {
      if (!g.back) cloak(f, g, 'cloak', 4);
    },
    front(f, g) {
      const t = g.torso;
      const hd = g.head;
      if (g.back) cloak(f, g, 'cloak', 4);
      else {
        // Rusted mail, with a hole in it and the ribs behind.
        mail(f, t, 'leather');
        for (let j = 2; j < 5; j += 1) for (let i = 4; i < 7; i += 1) f.put(t.x + i, t.y + j, j === 3 ? 'dark' : 'bone', sideLight(i, t.w));
      }
      // The torn hem of the cloak and the mail.
      for (let i = 0; i < t.w; i += 1) if (i % 2 === 0) f.put(t.x + i, t.y + t.h, g.back ? 'cloak' : 'leather', 0.85);
      // An iron helm with a tall crest, a notch struck out of it.
      for (let i = 0; i < hd.w; i += 1) for (let j = -1; j < 3; j += 1) if (j >= 0 || (i > 0 && i < hd.w - 1)) f.put(hd.x + i, hd.y + j, 'metal', sideLight(i, hd.w));
      for (const i of [1, 2, 4]) f.put(hd.x + i, hd.y - 2, 'cloak');
      f.put(hd.x + 1, hd.y - 3, 'cloak');
      f.put(hd.x + 3, hd.y - 1, 'dark');
      f.put(hd.x + 3, hd.y, 'dark');
      if (g.back) return;
      f.put(hd.x + 4, hd.y + 3, 'metal');
      for (let i = 2; i < 6; i += 1) f.put(hd.x + i, hd.y + 5, i % 2 === 0 ? 'bone' : 'dark');
    },
    kit(f, g, k) {
      held(f, g, 'axe', k);
    },
  },
  gloam_bonecaller: gloam(0xc8bea2, { sleeve: 0xb0a68c, hood: 0xe0d8c0, skin: 0x1c1624, wood: 0x5a4030, bone: 0xf4eedc, dark: 0x1c1624, glow: 0xff5030, glow2: 0xff5030, trim: 0x8a2a2a, belt: 0x8a2a2a }, {
    front(f, g) {
      // A bone-pale robe to the ankles, a red sash; a horned skull over the hood.
      const t = g.torso;
      const a = g.anchor;
      const hd = g.head;
      for (let y = t.y + t.h; y < a.y; y += 1) {
        const grow = y - (t.y + t.h) > 0 ? 1 : 0;
        for (let x = t.x - grow; x < t.x + t.w + grow; x += 1) f.put(x, y, 'shirt', sideLight(x - t.x + grow, t.w + 2 * grow) * ((x + y) % 4 === 0 ? 0.8 : 0.92));
      }
      for (const [x, d, l] of [[hd.x, -1, 1], [hd.x + hd.w - 1, 1, 0.85]] as const) {
        f.put(x, hd.y - 1, 'bone', l);
        f.put(x + d, hd.y - 2, 'bone', l);
        f.put(x + d, hd.y - 3, 'bone', l);
      }
      if (g.back) return;
      // Finger bones on a cord.
      for (let i = 1; i < t.w - 1; i += 2) f.put(t.x + i, t.y + 1, 'dark');
    },
    kit(f, g, k) {
      held(f, g, 'rattle', k);
    },
  }),
  stone_warden: {
    build: build({ headW: 5, headH: 4, torsoW: 11, torsoH: 9, legH: 6, legW: 4, armW: 3, armH: 9, hand: 3, headDrop: 1 }),
    colors: palette({ skin: 0x9a9aa0, shirt: 0x8a8a92, sleeve: 0x84848c, pants: 0x7a7a82, boot: 0x6a6a72, glow: 0x80e0ff, stone: 0x5a5a62, mouth: 0x5a5a62 }),
    eyeRole: 'glow',
    eyeRow: 1,
    shadow: 7,
    front(f, g) {
      const t = g.torso;
      // Boulder shoulders, the seams of its blocks and cracks, a glowing rune on the chest.
      for (const sx of [t.x - 2, t.x + t.w - 2]) for (let i = 0; i < 4; i += 1) f.put(sx + i, t.y - 1, 'shirt', sx < t.x ? 1.05 : 0.8);
      for (let i = 0; i < t.w; i += 1) f.put(t.x + i, t.y + 5, 'stone', 1);
      for (let j = 0; j < t.h; j += 1) for (let i = 0; i < t.w; i += 1) if (hash01(i, j, 951) < 0.08) f.put(t.x + i, t.y + j, 'stone', 1);
      for (const leg of [g.legL, g.legR]) f.put(leg.x + 1, leg.y + 2, 'stone');
      if (g.back) return;
      const cx = t.x + Math.floor(t.w / 2);
      for (const [dx, dy] of [[0, 1], [-1, 2], [1, 2], [0, 3], [0, 2]] as const) f.put(cx + dx, t.y + dy, 'glow');
    },
  },
  vault_warden: {
    build: build({ headW: 6, headH: 6, torsoW: 13, torsoH: 11, legH: 10, legW: 4, legGap: 2, armW: 3, armH: 11, hand: 3, shoulder: 1, headDrop: 1, bootH: 2, belt: true }),
    colors: palette({ skin: 0x3e3e4c, shirt: 0x4a4a5a, sleeve: 0x44445a, pants: 0x40404e, boot: 0x2e2e3a, metal: 0x6a6a7e, trim: 0x9a6ad8, belt: 0x9a6ad8, glow: 0xd0b0ff, dark: 0x16141e, wood: 0x5a4a5e }),
    eyeRole: 'glow',
    eyeRow: 3,
    shadow: 9,
    front(f, g) {
      const t = g.torso;
      const hd = g.head;
      // A helm with a visor slit and a violet crest; pauldrons; ward runes on the breastplate; knee plates.
      f.put(hd.x + Math.floor(hd.w / 2), hd.y - 1, 'trim');
      f.put(hd.x + Math.floor(hd.w / 2), hd.y - 2, 'trim', 0.9);
      if (!g.back) for (let i = 1; i < hd.w; i += 1) f.put(hd.x + i, hd.y + 3, 'dark');
      for (const [sx, l] of [[t.x - 3, 1], [t.x + t.w - 2, 0.7]] as const) {
        for (let j = -1; j < 3; j += 1) for (let i = 0; i < 5; i += 1) if (!(j === -1 && (i === 0 || i === 4))) f.put(sx + i, t.y + j, 'metal', l * (j < 1 ? 1.15 : 1));
      }
      for (const leg of [g.legL, g.legR]) f.rect(leg.x, leg.y + 4, leg.w, 2, 'metal', leg === g.legL ? 1 : 0.8);
      const cx = t.x + Math.floor(t.w / 2);
      if (g.back) {
        for (let j = 3; j < t.h - 1; j += 1) f.put(cx, t.y + j, 'trim', 0.85);
        return;
      }
      for (let j = 3; j < t.h - 1; j += 1) f.put(cx, t.y + j, 'trim');
      for (let i = -3; i <= 3; i += 1) f.put(cx + i, t.y + 5, 'trim', i < 0 ? 1 : 0.85);
      f.put(cx, t.y + 5, 'glow');
    },
    kit(f, g, k) {
      held(f, g, 'glaive', k);
    },
  },
  blind_stalker: {
    build: build({ headW: 5, headH: 4, torsoW: 7, torsoH: 6, legH: 6, legW: 2, legGap: 2, armH: 9, hunch: 3, headDrop: 2 }),
    colors: palette({ skin: 0xc8b8a8, shirt: 0xc0b0a0, pants: 0xb0a090, boot: 0xa09080, claw: 0xf0ecd8, mouth: 0x5a2020, bone: 0xf0ecd8, dark: 0x8a7a70 }),
    eyeRole: null,
    front(f, g) {
      const t = g.torso;
      const hd = g.head;
      // Mottled pale hide, a spine of knobs, no eyes: a wide mouth of teeth. Claws.
      for (let j = 0; j < t.h; j += 1) for (let i = 0; i < t.w; i += 1) if (hash01(i, j, 61) < 0.12) f.put(t.x + i, t.y + j, 'dark', 0.9);
      claws(f, g.handL, 2);
      if (g.back) {
        for (let i = 0; i < 4; i += 1) f.put(t.x + 2 + i, t.y - 1 + (i % 2), 'bone', 0.9);
        return;
      }
      for (let i = 1; i < hd.w; i += 1) f.put(hd.x + i, hd.y + 2, 'mouth');
      for (let i = 1; i < hd.w; i += 2) f.put(hd.x + i, hd.y + 2, 'bone');
      f.put(hd.x + 2, hd.y + 1, 'dark', 0.8);
    },
    kit(f, g) {
      claws(f, g.handR, 2);
    },
  },
  hollow_stalker: {
    build: build({ headW: 5, headH: 5, torsoW: 7, torsoH: 7, legH: 8, legW: 2, legGap: 2, armH: 10, hunch: 2, headDrop: 2 }),
    colors: palette({ skin: 0x5a3a7a, shirt: 0x4e3270, pants: 0x46306a, boot: 0x2e1e4a, glow: 0xff80ff, glow2: 0xd060ff, claw: 0xe8d8f0, mouth: 0x2a1040, dark: 0x1e1030 }),
    eyeRole: 'glow',
    eyeRow: 2,
    front(f, g, k) {
      const t = g.torso;
      const hd = g.head;
      // Glowing veins that pulse, a third eye, long claws.
      const pulse = k.frame % 2;
      for (let j = 1; j < t.h - 1; j += 1) f.put(t.x + 2 + ((j + pulse) % 3), t.y + j, 'glow2');
      f.line(t.x + 1, t.y + t.h - 2, t.x + t.w - 2, t.y + 1, 'dark', 0.9);
      for (const leg of [g.legL, g.legR]) f.put(leg.x, leg.y + 3, 'glow2');
      claws(f, g.handL, 3);
      if (g.back) {
        for (let i = 0; i < 3; i += 1) f.put(t.x + 2 + i, t.y - 1, 'claw', 0.85);
        return;
      }
      const [ex] = eyeCols(g);
      f.put(ex + 1, hd.y + 1, 'glow');
      f.put(ex + 1, hd.y + 4, 'mouth');
    },
    kit(f, g) {
      claws(f, g.handR, 3);
    },
  },
  deep_shade: {
    build: build({ headW: 5, headH: 5, torsoW: 7, torsoH: 8, legH: 5, legW: 2, armH: 7, hunch: 1 }),
    colors: palette({ hood: 0x2a1a3a, skin: 0x140c1e, shirt: 0x2e1c40, sleeve: 0x26163a, rag: 0x3e2856, glow: 0xe8c8ff, claw: 0xc0b0d8 }),
    headRole: 'hood',
    eyeRole: 'glow',
    eyeRow: 2,
    noLegs: true,
    shadow: 4,
    behind(f, g, k) {
      // Tatters for legs, drifting: each strand's length moves with the frame.
      const t = g.torso;
      const top = t.y + t.h;
      const wave = k.frame + (k.anim === 'walk' ? 2 : 0);
      for (let i = 0; i < t.w; i += 1) {
        const len = 2 + Math.floor(hash01(i, wave, 7) * 4) - Math.abs(i - Math.floor(t.w / 2)) / 3;
        for (let j = 0; j < len; j += 1) f.put(t.x + i + (j > 2 ? (wave % 2) * (i < t.w / 2 ? -1 : 1) : 0), top + j, 'rag', sideLight(i, t.w) * (1 - j * 0.08));
      }
    },
    front(f, g) {
      hood(f, g, 'hood', 'skin', g.head.y + 2);
      claws(f, g.handL, 2);
    },
    kit(f, g) {
      claws(f, g.handR, 2);
    },
  },
};

/** The snatcher's sack over its left shoulder. */
function sack(f: Figure, g: HumanoidGeom): void {
  const t = g.torso;
  const x0 = g.back ? t.x + t.w - 3 : t.x - 3;
  for (let j = 0; j < 5; j += 1) {
    for (let i = 0; i < 5; i += 1) {
      if ((j === 0 || j === 4) && (i === 0 || i === 4)) continue;
      f.put(x0 + i, t.y - 3 + j, 'cloth', (i < 2 ? 1 : 0.8) * ((i + j) % 3 === 0 ? 0.9 : 1));
    }
  }
  f.put(x0 + 2, t.y - 4, 'leather');
}

// ---------- the dwarf ----------

/** The dwarf's two builds. */
export type DwarfBuild = 'adult' | 'child';

const DWARF_BUILDS: Readonly<Record<DwarfBuild, Build>> = {
  adult: build({ headW: 7, headH: 5, torsoW: 7, torsoH: 6, legH: 4, legW: 3, armH: 5, belt: true }),
  child: build({ headW: 5, headH: 4, torsoW: 5, torsoH: 3, legH: 3, legW: 2, armH: 3 }),
};

export { DWARF_BEARD_STYLES, DWARF_CLOTHES, DWARF_HAIR, DWARF_HAIR_STYLES, DWARF_SKINS, dwarfHairColor } from '../appearance';

/** The grey each role of a dwarf's layers is drawn in: the tint colours it (white takes the colour exactly). */
const DWARF_GREY: Partial<Record<Role, number>> = { skin: 1, eye: 0.12, mouth: 0.55, shirt: 1, sleeve: 0.9, pants: 0.55, boot: 0.3, belt: 0.24, hair: 1, beard: 1 };

const DWARF_BODY_ROLES: readonly Role[] = ['skin', 'eye', 'mouth'];
const DWARF_CLOTHES_ROLES: readonly Role[] = ['shirt', 'sleeve', 'pants', 'boot', 'belt'];

const DWARF_SPECIES: Readonly<Record<DwarfBuild, Species>> = {
  adult: { build: DWARF_BUILDS.adult, colors: palette({}), eyeRow: 2 },
  child: { build: DWARF_BUILDS.child, colors: palette({}), eyeRow: 2 },
};

/** A dwarf's hair, over its head. */
function dwarfHair(f: Figure, g: HumanoidGeom, style: number): void {
  const hd = g.head;
  const put = (x: number, y: number, l = 1): void => f.put(hd.x + x, hd.y + y, 'hair', l * ((x + y) % 3 === 0 ? 0.85 : 1) * (x >= hd.w / 2 ? 0.85 : 1));
  const top = (): void => {
    for (let i = 1; i < hd.w - 1; i += 1) put(i, 0);
  };
  const backOf = (rows: number): void => {
    for (let j = 0; j < rows; j += 1) for (let i = 0; i < hd.w; i += 1) if (j > 0 || (i > 0 && i < hd.w - 1)) put(i, j);
  };
  switch (DWARF_HAIR_STYLES[style]) {
    case 'bald':
      // A fringe round the back of the head and over the ears.
      if (g.back) for (let i = 0; i < hd.w; i += 1) for (let j = 2; j < 4; j += 1) put(i, j);
      else {
        put(0, 1);
        put(0, 2);
        put(hd.w - 1, 1, 0.9);
      }
      break;
    case 'crop':
      top();
      if (g.back) backOf(hd.h - 1);
      else {
        put(0, 1);
        put(hd.w - 1, 1);
        put(0, 2);
      }
      break;
    case 'long':
      top();
      if (g.back) {
        backOf(hd.h);
        for (let j = 0; j < 3; j += 1) for (let i = 1; i < hd.w - 1; i += 1) put(i, hd.h + j);
      } else {
        for (let i = 0; i < hd.w; i += 1) if (i < 2 || i > hd.w - 2) put(i, 1);
        for (let j = 1; j < hd.h + 2; j += 1) put(-1, j, 0.9);
        for (let j = 1; j < hd.h; j += 1) put(0, j, 0.95);
        for (let j = 2; j < hd.h + 1; j += 1) put(hd.w, j, 0.8);
      }
      break;
    case 'bun':
      // Hair drawn back into a bun at the back of the head (the screen's left from the front).
      top();
      if (g.back) {
        backOf(3);
        for (let i = 2; i < hd.w - 2; i += 1) {
          put(i, 2, 0.8);
          put(i, 3, 0.8);
        }
      } else {
        put(0, 1);
        put(0, 2);
        put(-1, 0);
        put(-1, 1);
        put(-2, 0, 0.9);
        put(-2, 1, 0.8);
      }
      break;
    case 'braids':
      top();
      if (g.back) backOf(hd.h - 1);
      else {
        put(0, 1);
        put(hd.w - 1, 1);
      }
      for (let j = 2; j < hd.h + 3; j += 1) {
        put(-1, j, j % 2 === 0 ? 1 : 0.7);
        put(hd.w, j, j % 2 === 0 ? 0.85 : 0.6);
      }
      break;
    case 'flattop':
      // A tall flat-topped brush.
      for (let i = 0; i < hd.w; i += 1) put(i, 0);
      for (let i = 1; i < hd.w - 1; i += 1) put(i, -1, 0.9);
      if (g.back) backOf(2);
      else put(0, 1);
      break;
    case undefined:
      break;
  }
}

/** A dwarf's beard: under the face from the front, its edges past the head from behind. */
function dwarfBeard(f: Figure, g: HumanoidGeom, style: number): void {
  const hd = g.head;
  const t = g.torso;
  const put = (x: number, y: number, l = 1): void => f.put(x, y, 'beard', l * ((x + y) % 4 === 0 ? 0.85 : 1) * (x >= hd.x + hd.w / 2 ? 0.85 : 1));
  const ey = hd.y + 2;
  const cx = hd.x + Math.floor(hd.w / 2);
  if (g.back) {
    const rows = DWARF_BEARD_STYLES[style] === 'short' || DWARF_BEARD_STYLES[style] === 'chops' ? 1 : 2;
    for (let j = 0; j < rows; j += 1) {
      put(hd.x - 1, hd.y + hd.h - 2 + j, 0.9);
      put(hd.x + hd.w, hd.y + hd.h - 2 + j, 0.8);
    }
    return;
  }
  const jaw = (): void => {
    for (let i = 0; i < hd.w; i += 1) put(hd.x + i, ey + 2);
    put(hd.x, ey + 1);
    put(hd.x + hd.w - 1, ey + 1);
  };
  const moustache = (): void => {
    for (let i = 0; i < 3; i += 1) put(cx + i - 1 + 1, ey + 1, 0.95);
  };
  switch (DWARF_BEARD_STYLES[style]) {
    case 'short':
      jaw();
      f.put(cx + 1, ey + 1, 'mouth');
      break;
    case 'full':
      jaw();
      moustache();
      for (let j = 0; j < 2; j += 1) for (let i = 1; i < hd.w - 1; i += 1) put(hd.x + i, hd.y + hd.h + j);
      break;
    case 'long':
      jaw();
      moustache();
      for (let j = 0; j < t.h - 1; j += 1) {
        const inset = j < 2 ? 1 : 2;
        for (let i = inset; i < hd.w - inset; i += 1) put(hd.x + i, hd.y + hd.h + j);
      }
      break;
    case 'forked':
      jaw();
      moustache();
      for (let i = 1; i < hd.w - 1; i += 1) put(hd.x + i, hd.y + hd.h);
      for (let j = 1; j < 4; j += 1) {
        put(cx - 1, hd.y + hd.h + j);
        put(cx + 1 + (j > 2 ? 1 : 0), hd.y + hd.h + j);
      }
      break;
    case 'braided':
      jaw();
      moustache();
      for (let i = 1; i < hd.w - 1; i += 1) put(hd.x + i, hd.y + hd.h);
      for (let j = 1; j < 5; j += 1) {
        put(cx, hd.y + hd.h + j, j % 2 === 0 ? 1 : 0.75);
        put(cx + 1, hd.y + hd.h + j, j % 2 === 0 ? 0.75 : 1);
      }
      f.put(cx, hd.y + hd.h + 5, 'beard', 0.5);
      break;
    case 'chops':
      for (let j = 0; j < 3; j += 1) {
        put(hd.x, ey + j);
        put(hd.x + hd.w - 1, ey + j, 0.9);
      }
      moustache();
      f.put(cx + 1, ey + 2, 'mouth');
      break;
    case undefined:
      break;
  }
}

/** A dwarf layer: the body, the clothes, a hair style or a beard style, or all of them coloured (the default dwarf). */
type DwarfPart = { kind: 'body' } | { kind: 'clothes' } | { kind: 'hair'; style: number } | { kind: 'beard'; style: number } | { kind: 'all'; skin: Rgb; clothes: Rgb; hair: Rgb; hairStyle: number; beardStyle: number };

function dwarfFigures(b: DwarfBuild, anim: string, frame: number, facing: number, a: Point, w: number, h: number): { g: HumanoidGeom; body: Figure; pose: Pose } {
  const sp = DWARF_SPECIES[b];
  const pose = poseOf(anim, frame, sp.build, false);
  const g = geomOf(sp.build, pose, facing, a);
  const body = new Figure(w, h);
  drawRig(body, sp, g, { anim, frame });
  return { g, body, pose };
}

function drawDwarf(r: Raster, b: DwarfBuild, part: DwarfPart, anchor: Point, anim: string, frame: number, facing: number, basis: SpriteBasis, lay = true): void {
  const { g, body, pose } = dwarfFigures(b, anim, frame, facing, anchor, r.width, r.height);
  const greyOf = (role: Role): Rgb => grey(255 * (DWARF_GREY[role] ?? 1));
  const s = new Raster(r.width, r.height);
  const extra = (kind: 'hair' | 'beard', style: number): Figure => {
    const f = new Figure(r.width, r.height);
    if (kind === 'hair') dwarfHair(f, g, style);
    else if (b === 'adult') dwarfBeard(f, g, style);
    return f;
  };
  switch (part.kind) {
    case 'body':
      paint(s, body, (role) => (DWARF_BODY_ROLES.includes(role) ? greyOf(role) : null));
      outlineOf(s, (x, y) => body.has(x, y), (x, y) => body.has(x, y));
      break;
    case 'clothes':
      paint(s, body, (role) => (DWARF_CLOTHES_ROLES.includes(role) ? greyOf(role) : null));
      break;
    case 'hair':
    case 'beard': {
      const f = extra(part.kind, part.style);
      paint(s, f, greyOf);
      outlineOf(s, (x, y) => f.has(x, y), (x, y) => f.has(x, y) || body.has(x, y));
      break;
    }
    case 'all': {
      const beard = extra('beard', part.beardStyle);
      const hair = extra('hair', part.hairStyle);
      const colour = (role: Role): Rgb => shade(DWARF_BODY_ROLES.includes(role) ? part.skin : role === 'hair' || role === 'beard' ? part.hair : part.clothes, DWARF_GREY[role] ?? 1);
      paint(s, body, colour);
      paint(s, beard, colour);
      paint(s, hair, colour);
      const any = (x: number, y: number): boolean => body.has(x, y) || beard.has(x, y) || hair.has(x, y);
      outlineOf(s, any, any);
      break;
    }
  }
  r.draw(pose.lying && lay ? lieDown(s, anchor, g.standH, facing) : s, 0, 0);
  if (lay && (part.kind === 'body' || part.kind === 'all')) {
    const sb = DWARF_BUILDS[b];
    groundShadow(r, anchor, pose.lying ? Math.ceil(g.standH / 2) + 1 : Math.ceil((2 * sb.legW + sb.legGap) / 2) + 2, basis);
  }
}

/** The animations of each build: a child does no work. */
const DWARF_BUILD_FRAMES: Readonly<Record<DwarfBuild, Readonly<Record<string, number>>>> = { adult: DWARF_FRAMES, child: HUMANOID_FRAMES };

/** One frame size and anchor for every layer of a build, so the layers stack at one anchor. */
function dwarfFrame(b: DwarfBuild): { size: { w: number; h: number }; anchor: Point } {
  const sb = DWARF_BUILDS[b];
  return measure(standHeight(sb), DWARF_BUILD_FRAMES[b], (w, h, a, anim, fr, facing) => {
    const { g, body, pose } = dwarfFigures(b, anim, fr, facing, a, w, h);
    const styles = new Figure(w, h);
    for (let st = 0; st < DWARF_HAIR_STYLES.length; st += 1) dwarfHair(styles, g, st);
    if (b === 'adult') for (let st = 0; st < DWARF_BEARD_STYLES.length; st += 1) dwarfBeard(styles, g, st);
    return { figures: [body, styles], anchor: a, lying: pose.lying, standH: g.standH, shadow: pose.lying ? Math.ceil(g.standH / 2) + 1 : Math.ceil((2 * sb.legW + sb.legGap) / 2) + 2, facing };
  });
}

/** The frame every layer of a dwarf build is drawn in: the gear batch's layers stack at this anchor. */
export const DWARF_FRAME: Readonly<Record<DwarfBuild, { readonly size: { readonly w: number; readonly h: number }; readonly anchor: Point }>> = {
  adult: dwarfFrame('adult'),
  child: dwarfFrame('child'),
};

/**
 * An adult dwarf's body or clothes in a pose as it stands, not laid down when the pose lies and with
 * no shadow, anchored at the anchor of {@link DWARF_FRAME}: what the gear batch masks a lying frame's
 * layers by before it lays them down.
 */
export function dwarfStanding(r: Raster, part: 'body' | 'clothes', anim: string, frame: number, facing: number, basis: SpriteBasis): void {
  drawDwarf(r, 'adult', { kind: part }, DWARF_FRAME.adult.anchor, anim, frame, facing, basis, false);
}

/** The key of a dwarf layer. */
export function dwarfKey(b: DwarfBuild, part: 'body' | 'clothes' | 'hair' | 'beard', style = 0): string {
  if (part === 'body' || part === 'clothes') return `dwarf:${part}/${b}`;
  const styles: readonly string[] = part === 'hair' ? DWARF_HAIR_STYLES : DWARF_BEARD_STYLES;
  const name = styles[style];
  if (name === undefined) throw new RangeError(`dwarf: no ${part} style ${style}`);
  return `dwarf:${b === 'child' ? 'child-' : ''}${part}/${name}`;
}

function dwarfDef(key: string, b: DwarfBuild, part: DwarfPart, tint: SpriteDef['tint']): SpriteDef {
  const fr = DWARF_FRAME[b];
  return {
    key,
    size: fr.size,
    anchor: fr.anchor,
    facings: 2,
    frames: DWARF_BUILD_FRAMES[b],
    tint,
    draw(r, ctx) {
      drawDwarf(r, b, part, anchorOf(ctx), ctx.anim, ctx.frame, ctx.facing, ctx.basis);
    },
  };
}

/** A layer of a dwarf as the creatures layer draws it: its key and the colour that tints it. */
export interface DwarfLayer {
  readonly key: string;
  readonly color: Rgb;
}

/**
 * The layers of a dwarf with these looks, bottom first: the body in its skin, the clothes, the
 * beard (not a child's) and the hair in its hair colour. The worn armour goes over the clothes and
 * under the beard, the helm over the hair, and the held weapon last (T-953).
 */
export function dwarfLayers(a: Appearance, child: boolean): DwarfLayer[] {
  const b: DwarfBuild = child ? 'child' : 'adult';
  const { skin, clothes, hair } = dwarfColors(a);
  const out: DwarfLayer[] = [
    { key: dwarfKey(b, 'body'), color: skin },
    { key: dwarfKey(b, 'clothes'), color: clothes },
  ];
  if (!child) out.push({ key: dwarfKey(b, 'beard', a.beard % DWARF_BEARD_STYLES.length), color: hair });
  out.push({ key: dwarfKey(b, 'hair', a.hair % DWARF_HAIR_STYLES.length), color: hair });
  return out;
}

/**
 * Where a dwarf's parts are in a frame of its layers (the frame of {@link DWARF_FRAME}): the head,
 * the torso, the legs and the two hands, and the held weapon's angle, for the worn and held gear.
 * A lying frame gives the standing geometry: lay the gear's standing frame down with {@link lieDown}.
 */
export function humanoidPose(b: DwarfBuild, anim: string, frame: number, facing: 0 | 3): HumanoidGeom {
  const sp = DWARF_SPECIES[b];
  return geomOf(sp.build, poseOf(anim, frame, sp.build, false), facing, DWARF_FRAME[b].anchor);
}

/** How far along the tool from the hand its head bites: a pick's point, an axe's edge. */
const WORK_BITE = 8;

/**
 * Where the tool's head lands on a work stroke (`work` frame 1), in px from an adult dwarf's anchor,
 * drawn from the front (facing 0) or from behind (3): where the chips fly from.
 */
export function workBite(facing: 0 | 3): Point {
  const g = humanoidPose('adult', 'work', 1, facing);
  const a = (g.weapon * Math.PI) / 180;
  return { x: Math.round(g.handR.x + Math.cos(a) * WORK_BITE) - g.anchor.x, y: Math.round(g.handR.y + Math.sin(a) * WORK_BITE) - g.anchor.y };
}

/** The angle a chisel is held to the work at from the off hand, drawn from the front and from behind (screen degrees). */
export const CHISEL_ANGLE: Readonly<{ front: number; back: number }> = Object.freeze({ front: 20, back: -35 });

/** How far along the chisel from the hand its edge is. */
export const CHISEL_REACH = 4;

/**
 * Where a chisel's edge is on the blow of a `tap` (frame 1), in px from an adult dwarf's anchor,
 * drawn from the front (facing 0) or from behind (3): where the dust flies from.
 */
export function chiselBite(facing: 0 | 3): Point {
  const g = humanoidPose('adult', 'tap', 1, facing);
  const a = ((facing === 0 ? CHISEL_ANGLE.front : CHISEL_ANGLE.back) * Math.PI) / 180;
  return { x: Math.round(g.handL.x + Math.cos(a) * CHISEL_REACH) - g.anchor.x, y: Math.round(g.handL.y + Math.sin(a) * CHISEL_REACH) - g.anchor.y };
}

// ---------- registration ----------

/**
 * a dwarf's two eyes alone, in a colour of their own that the night does not dim: the red
 * eyes of a dwarf raised by a bone-caller, over its layers. Nothing from behind, nor lying.
 */
function dwarfEyesDef(): SpriteDef {
  const fr = DWARF_FRAME.adult;
  return {
    key: 'risen:eyes',
    size: fr.size,
    anchor: fr.anchor,
    facings: 2,
    frames: DWARF_FRAMES,
    tint: 'none',
    draw(r, ctx) {
      if (ctx.facing !== 0) return;
      const { g, pose } = dwarfFigures('adult', ctx.anim, ctx.frame, ctx.facing, anchorOf(ctx), r.width, r.height);
      if (pose.lying) return;
      const before = setPaint(ctx, 'glow');
      for (const x of eyeCols(g)) r.set(x, eyeRowOf(DWARF_SPECIES.adult, g), RISEN_EYES);
      setPaint(ctx, before);
    },
  };
}

/** The eyes of what a bone-caller has raised, and the one dead tone it is drawn toward. */
const RISEN_EYES: Rgb = 0xff3020;
const RISEN_TONE: Rgb = 0xa09c84;

/** A colour gone dead: its light kept, three quarters of its hue lost to {@link RISEN_TONE}. */
function deaden(c: Rgb): Rgb {
  const l = (0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255)) / 255;
  const out = [16, 8, 0].map((sh) => Math.round(((c >> sh) & 255) * 0.25 + Math.min(255, ((RISEN_TONE >> sh) & 255) * (0.35 + 1.1 * l)) * 0.75));
  return ((out[0] as number) << 16) | ((out[1] as number) << 8) | (out[2] as number);
}

/** a species as a bone-caller raises it: its own picture in dead tones, red eyes, empty hands. */
function risenDef(id: string, sp: Species): SpriteDef {
  const colors = Object.fromEntries(ROLES.map((r) => [r, GLOWS.includes(r) || (r === 'eye' && sp.eyeRole === undefined) ? RISEN_EYES : deaden(sp.colors[r])])) as Palette;
  const { kit: _kit, ...rest } = sp;
  void _kit;
  return { ...defineSpecies(id, { ...rest, colors, reach: true }), key: `risen:${id}` };
}

/** The humanoids a bone-caller finds dead before a gate. */
const RAISABLE: readonly string[] = ['gloam_archer', 'gloam_blaster', 'gloam_bonecaller', 'gloam_captain', 'gloam_driver', 'gloam_hexer', 'gloam_picklock', 'gloam_sapper', 'gloam_snatcher', 'gloam_warrior', 'hillfolk_bandit', 'troll', 'trollkin', 'human', 'elf'];

/** Every key this batch defines. */
export const HUMANOID_KEYS: string[] = [];

function register(def: SpriteDef): void {
  defineSprite(def);
  HUMANOID_KEYS.push(def.key);
}

for (const b of ['adult', 'child'] as const) {
  register(dwarfDef(dwarfKey(b, 'body'), b, { kind: 'body' }, 'material'));
  register(dwarfDef(dwarfKey(b, 'clothes'), b, { kind: 'clothes' }, 'material'));
  for (let s = 0; s < DWARF_HAIR_STYLES.length; s += 1) register(dwarfDef(dwarfKey(b, 'hair', s), b, { kind: 'hair', style: s }, 'material'));
  if (b === 'adult') for (let s = 0; s < DWARF_BEARD_STYLES.length; s += 1) register(dwarfDef(dwarfKey(b, 'beard', s), b, { kind: 'beard', style: s }, 'material'));
}

/** The default dwarf, all layers coloured: what a dwarf shows when its layers are not composed. */
register(dwarfDef('creature:dwarf', 'adult', { kind: 'all', skin: DWARF_SKINS[1] as Rgb, clothes: DWARF_CLOTHES[2] as Rgb, hair: DWARF_HAIR[1] as Rgb, hairStyle: 1, beardStyle: 1 }, 'none'));

/** the keys of what a bone-caller raises: `risen:<species>`, and `risen:eyes` for a dwarf's own layers. */
export const RISEN_KEYS: readonly string[] = ['risen:eyes', ...RAISABLE.map((id) => `risen:${id}`)];
defineSprite(dwarfEyesDef());
for (const id of RAISABLE) defineSprite(risenDef(id, SPECIES[id] as Species));
/** What a risen shows with no word of whose body it was. */
register({ ...risenDef('gloam_warrior', SPECIES['gloam_warrior'] as Species), key: 'creature:risen' });

for (const id of Object.keys(SPECIES).sort()) register(defineSpecies(id, SPECIES[id] as Species));

// ---------- the hill giant (T-1567) ----------

/**
 * The hill giant: a great slow oaf in sewn hides, a beard to his belt, a small head, a belly, a sack
 * and a tree for a club; `k` is his size (1: the rig's own height for his mass; 1.6: his picture).
 * `brute` is the dawn troll: broader, greyer, no beard, two tusks.
 * Nobody has struck him: he sits down before the gate and drinks from a barrel as from a mug (`feast`).
 */
function hillGiant(k: number, brute = false): Species {
  const n = (v: number): number => Math.max(1, Math.round(v * k));
  const b = brute
    ? build({ headW: n(6), headH: n(5), torsoW: n(16), torsoH: n(12), legH: n(6), legW: n(5), legGap: n(2), armW: n(3), armH: n(13), hand: n(4), shoulder: 1, hunch: n(2), headDrop: n(2), bootH: n(1) })
    : build({ headW: n(6), headH: n(6), torsoW: n(14), torsoH: n(12), legH: n(7), legW: n(4), legGap: n(3), armW: n(2), armH: n(12), hand: n(3), shoulder: 1, hunch: n(1), headDrop: n(1), bootH: n(2) });
  const box = (f: Figure, x: number, y: number, w: number, h: number, role: Role, l = 1): void => { for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) f.put(x + i, y + j, role, sideLight(i, w) * l); };
  return {
    build: b,
    colors: brute
      ? palette({ skin: 0x9a8a72, shirt: 0x8a7a64, sleeve: 0x9a8a72, pants: 0x5a4632, boot: 0x7a6a56, hair: 0x3a2e24, beard: 0x3a2e24, cloth: 0x5c4028, leather: 0x4a3626, wood: 0x6a4e30, bone: 0xe8e0c8, mouth: 0x3a1c14, stone: 0x8c8c90, pack: 0x7a6a48 })
      : palette({ skin: 0xd8a47c, shirt: 0x8a5a3a, sleeve: 0xd8a47c, pants: 0x6a5a40, boot: 0x4a3424, hair: 0xb0642c, beard: 0xb0642c, cloth: 0x6e4a2c, leather: 0x4a3020, wood: 0x7a5a36, bone: 0xece0c4, mouth: 0x5a2018, stone: 0x9a9a9e, pack: 0xb09a68 }),
    eyeRole: null,
    shadow: n(9),
    feasts: true,
    behind(f, g) {
      // The sack on his back, seen past his shoulder.
      if (g.back || g.lying) return;
      box(f, g.torso.x - n(3), g.torso.y - n(1), n(5), n(7), 'pack', 0.85);
    },
    front(f, g, key) {
      const t = g.torso;
      const hd = g.head;
      const by = t.y + t.h;
      // The belly over the belt; the hides' ragged hem and their stitches.
      if (!brute) box(f, t.x + n(1), by - n(6), t.w - n(1), n(4), 'shirt', 1.12);
      for (let i = 0; i < t.w; i += 1) for (let j = 0; j < n(3); j += 1) if (j < n(1.5) || Math.floor(i / n(2)) % 2 === 0) f.put(t.x + i, by - n(1) + j, 'cloth', sideLight(i, t.w));
      for (let i = 0; i < t.w; i += 1) f.put(t.x + i, by - n(1) - 1, 'leather', sideLight(i, t.w));
      for (let j = n(1); j < t.h - n(3); j += n(1.4)) f.put(t.x + Math.round(t.w * 0.3), t.y + j, 'leather', 0.9);
      if (key.anim === 'feast') {
        // The legs out before him, the soles up.
        const ly = g.anchor.y - n(3);
        for (const [dx, l] of [[-n(6), 1], [n(3), 0.88]] as const) {
          box(f, g.anchor.x + dx, ly, n(5), n(3), 'pants', l);
          box(f, g.anchor.x + dx - (dx < 0 ? n(2) : 0) + (dx > 0 ? n(4) : 0), ly - n(1), n(3), n(5), 'boot', l);
        }
      }
      if (g.back) {
        box(f, t.x + n(3), t.y + n(1), n(8), n(8), 'pack', 1);
        for (let i = 0; i < n(8); i += 1) f.put(t.x + n(3) + i, t.y + n(3), 'leather', 0.9);
        for (let j = 0; j < hd.h - n(1); j += 1) for (let i = 0; i < hd.w; i += 1) f.put(hd.x + i, hd.y + j, 'hair', sideLight(i, hd.w));
        return;
      }
      // Hair, brows, small eyes, a big nose, the beard to the belt.
      for (let i = 0; i < hd.w; i += 1) for (let j = -1; j < n(1.5); j += 1) if (j >= 0 || (i > 0 && i < hd.w - 1)) f.put(hd.x + i, hd.y + j, 'hair', sideLight(i, hd.w));
      const ey = hd.y + Math.round(hd.h * 0.42);
      const ex = hd.x + Math.floor(hd.w / 2);
      const eyes = Math.max(1, Math.floor(k * 0.7));
      for (const x of [ex - n(1), ex + n(1.5)]) for (let i = 0; i < eyes; i += 1) { f.put(x + i, ey, g.eyes ? 'eye' : 'mouth'); if (k > 1.3) f.put(x + i, ey - 1, 'hair', 0.8); }
      box(f, ex, ey, n(1.2), n(2), 'skin', 1.1);
      const beard = brute ? n(2) : n(7);
      for (let j = 0; j < beard; j += 1) {
        const w = hd.w + n(1) - Math.round((j / beard) * hd.w * 0.7);
        for (let i = 0; i < w; i += 1) f.put(hd.x + Math.floor((hd.w - w) / 2) + i, hd.y + Math.round(hd.h * 0.68) + j, 'beard', sideLight(i, w) * ((i + j) % 3 === 0 ? 0.85 : 1));
      }
      box(f, ex - n(0.6), hd.y + Math.round(hd.h * 0.72), n(2.4), Math.max(1, n(0.7)), 'mouth', 1);
      if (brute) for (const x of [ex - n(1), ex + n(1.6)]) box(f, x, hd.y + Math.round(hd.h * 0.62), Math.max(1, n(0.6)), n(1.4), 'bone', 1);
    },
    kit(f, g, key) {
      const h = g.handR;
      if (key.anim === 'feast') {
        // A barrel for a mug, and the club laid down beside him.
        const x = h.x - n(1.5);
        const y = h.y - n(4);
        box(f, x, y, n(5), n(5), 'wood', 1.15);
        for (const j of [n(1), n(4) - 1]) for (let i = 0; i < n(5); i += 1) f.put(x + i, y + j, 'stone', sideLight(i, n(5)));
        for (let i = 1; i < n(5) - 1; i += 1) f.put(x + i, y, 'mouth', 1);
        return;
      }
      // A young tree, its root end up.
      const a = (g.weapon * Math.PI) / 180;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const len = n(13);
      for (let q = -n(2) * 2; q <= len * 2; q += 1) {
        const u = q / 2;
        const w = 0.6 * k + (Math.max(0, u) / len) * 1.5 * k;
        for (let v = -w; v <= w; v += 0.5) f.put(h.x + n(1) + dx * u - dy * v, h.y - n(1) + dy * u + dx * v, 'wood', v < 0 ? 1.1 : 0.75);
      }
      for (const [u, v] of [[0.7, 2.4], [0.9, -2.6], [0.55, -2.2]] as const) for (let e = 0; e < Math.max(1, k); e += 1) f.put(h.x + n(1) + dx * len * u - dy * v * k + e, h.y - n(1) + dy * len * u + dx * v * k, 'wood', 0.6);
    },
  };
}

for (const [id, k, brute] of [['hill_giant', 1.6, false], ['dawn_troll', 1.6, true], ['hill_giant-mass', 1.05, false], ['hill_giant-tower', 2.4, false]] as const) register(defineSpecies(id, hillGiant(k, brute)));

/** The looks' choices this art draws: the appearance table's counts must match. */
export const DWARF_CHOICES = { hair: DWARF_HAIR_STYLES.length, beard: DWARF_BEARD_STYLES.length, skin: DWARF_SKINS.length, clothing: DWARF_CLOTHES.length } as const;
if (DWARF_CHOICES.hair !== APPEARANCE_CHOICES.hair || DWARF_CHOICES.beard !== APPEARANCE_CHOICES.beard || DWARF_CHOICES.skin !== APPEARANCE_CHOICES.skin || DWARF_CHOICES.clothing !== APPEARANCE_CHOICES.clothing) {
  throw new Error('humanoid art: the dwarf choices differ from APPEARANCE_CHOICES');
}
