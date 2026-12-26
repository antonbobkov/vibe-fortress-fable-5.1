# Schemas: Content Rows

**Owner:** implementation · **Depends on:** [`../../01-architecture/content-pipeline.md`](../../01-architecture/content-pipeline.md), every table in [`../../03-content/`](../../03-content/README.md)

Row types for every content table. Field names are the column names of the Markdown tables; the loader converts hours and days to ticks (`*Ticks` fields) and decimals to `Fixed`. `Id<X>` values are validated against table X.

```ts
interface RowBase { id: string; name: string; plural?: string; glyph?: string; fg?: Id<ColorDef>; bg?: Id<ColorDef>; tags?: string[] }

type MaterialClass = 'stone'|'soil'|'ore'|'gem'|'metal'|'wood'|'plant'|'leather'|'cloth'|'bone'|'shell'|'glass'|'ice'|'meat'|'liquid'|'obsidian';
interface MaterialDef extends RowBase {
  class: MaterialClass; value: number; density: number; hardness: number; color: Id<ColorDef>;
  meltsAtC: number; burnable: boolean; burnTicks: number; sharpness?: number;
  nextStage?: Id<MaterialDef>;
  firePercent?: number; // the share of a fire hit a worn piece of it lets through (16)
  // derived at load: magmaSafe = meltsAtC > MAGMA_C
}
interface MineralDef extends MaterialDef {
  hosts: Id<MaterialDef>[]; shape: 'vein'|'cluster'; count: number /* ×100, per standard map at wealth 2 */;
  length?: number; radius?: number; yields: { metal: Id<MetalDef>; count: number; permille?: Permille }[] /* empty: no smelt recipe */;
  deepsilver?: boolean;
  // class is 'ore' or 'bone' (a fossil); density, hardness and meltsAtC, when given, are its material's
}
interface MetalDef extends MaterialDef {
  tier: 0|1|2|3|4|5; weaponMult: Fixed; armorMult: Fixed; bluntBonus: Percent; runeMult: Fixed /* a staff's power (25) */;
  runePressure?: number /* Deep pressure per bar consumed at a rune_work building (25); deepsilver 10 */;
  alloy?: { inputs: { material: Id<MaterialDef>; count: number; kind: 'bar'|'stone'|'fuel' }[]; output: number };
  armorWeightMult?: Fixed;   // deepsilver 0.5
}
interface GemDef extends MaterialDef { hosts: Id<MaterialDef>[]; count: number; cavernOnly?: boolean; zMax?: number }
interface GeologyTemplateDef { id: 'sedimentary'|'igneous'|'metamorphic'|'mixed'; layers: { material: Id<MaterialDef>; min: number; max: number }[] }
interface WealthMultiplierDef { wealth: 0|1|2|3|4; ore: Fixed; gem: Fixed; deepsilverVeins: number }

interface ItemTypeDef extends RowBase {
  category: string /* 'food/meat/raw' */; mult: Fixed; stack: number; container: 'barrel'|'bag'|'bin'|'chest'|'none';
  rotDays: number; weight: 'light'|'medium'|'heavy'|'density'; materials: MaterialClass[] | 'any';
  edible?: boolean; drinkable?: boolean; quality: boolean; slot?: string; capacity?: number; containerClass?: string;
  bare?: string; barePlural?: string /* items.md § Names without a material */;
}
interface WeaponDef extends ItemTypeDef {
  weaponClass: string; skill: Id<SkillDef>; damageType: DamageType | null; damage: number; size: number; hands: 1|2;
  bars: number; logs?: number; training?: boolean;
  launcher?: { range: number; power: Fixed; ammo?: Id<ItemTypeDef> /* absent: a channel, 25 */; metalPower?: Fixed; yewPower?: Fixed };
}
interface AmmoDef extends ItemTypeDef { damageType: DamageType; damage: number; perBar: number; perLog: number; perBone: number }
interface ArmorDef extends ItemTypeDef {
  armorSlot: 'head'|'body'|'arms'|'legs'|'feet'|'shield'; covers: { part: BodySlot; coverage: Percent }[];
  layer: 'padding'|'leather'|'scale'|'mail'|'plate'|'none'; armor: number; weight: number; bars?: number; leather?: number; cloth?: number;
  rune?: { regenPercent?: Percent; maxBonus?: number } /* a runed robe, a circlet (25); never counts toward the metal penalty */;
}
interface DamageVsLayerDef { type: DamageType; padding: Fixed; leather: Fixed; scale: Fixed; mail: Fixed; plate: Fixed; ward: Fixed }
interface SpellDef { id: string; name: string; stone: Id<MaterialDef>; kind: 'bolt'|'burst'|'single'|'ward'|'mend'|'dread'|'call'|'raise';
                     cost: number /* whole rune */; range?: number /* absent: the channel's */; base?: number; type?: DamageType;
                     ticks?: number; suffix: string; summon?: Id<CreatureDef>;
                     wielder?: 'hostile' /* only a foe of the hall casts it, and no recipe makes it (25 § Channels) */ }
interface EnchantDef { id: string; slot: 'weapon'|'armor'|'ammo'; stone: Id<MaterialDef> | Id<ItemTypeDef> /* a gem, set as a cut_gem of it; a metal, as a bar of it; or an item */;
                       vials: number; suffix: string /* "of …" follows the name, any other goes before it */;
                       effects: { kind: string; value: number; type?: DamageType; chance?: Percent; ticks?: number; scales: 'value'|'ticks'|'none' }[] /* at least 1 */;
                       only?: 'head'|'body'|'arms'|'legs'|'feet';
                       workshop?: Id<BuildingDef> /* where its setting is made, with that workshop's skill; absent: the runeforge (25) */ }
interface ArtifactEffect { kind: string /* 13 § Artifacts, by kind */; value: number; part?: string; effect?: 'haste'|'flee_immune'; radius?: number; need?: string; cap?: number;
                           classes?: ('ore'|'gem')[]; item?: Id<ItemTypeDef>; thoughts?: Id<ThoughtDef>[] }
interface ItemTraitDef { id: string; name: string; points: 1|2|3|4; on: ItemClass[] /* artifacts.md § Item classes */; effects: ArtifactEffect[]; line: string; group?: string; price?: true;
                         roads: ('vault'|'trader'|'captain'|'inspired')[]; heart?: { item: Id<ItemTypeDef>; material?: Id<MaterialDef>; count: number }; apart?: Id<ItemQuirkDef>; wave: number /* 0: listed, not built */ }
interface KillerKindDef { id: string; stem: string; points: number; test: { species?: Id<CreatureDef>[]; faction?: string; minSize?: number } /* every one named holds */; phrase: string;
                          roads: string[]; heart?: { item: Id<ItemTypeDef>; material?: Id<MaterialDef>; count: number }; wave: number }
interface ItemQuirkDef { id: string; name: string; points: -1|-2; on: ItemClass[]; metal?: true; effects: ArtifactEffect[]; line: string; roads: string[]; wave: number }
interface ArtifactSourceDef { id: string; road: string; budget: number; roll?: number; quirkPermille?: Permille; quality: Quality[]; types: Id<ItemTypeDef>[]; materials: (Id<MaterialDef>|'lesser')[] /* n times is n times as likely */;
                              lesser?: Id<MaterialDef>[] } // a derived list (`registry.derived('artifactSources')`), not numbered
interface DraughtDef { id: Id<ItemTypeDef> /* the draught's item */; effects: { kind: 'mend'|'ease'|'heal_rate'|'pain_half'|'haste'|'fire_immune'|'spot_radius'; value: number }[];
                       trigger: 'wounded'|'raid'|'deep'|'fire'|'miserable'|'never' }   // items.md § Draughts; 25 § Draughts

interface BodyPlanDef extends RowBase {
  parts: Record<BodySlot, { name: string; hit: number; hpFactor: Fixed; functions: ('see'|'wield'|'walk')[] }>;
}
interface AttackDef { name: string; type: DamageType | 'burn'; damage: number; size: number; range?: number;
                    onHit?: { kind: 'pain'; value: number; ticks: number } /* creatures.md's "(venom: pain +V for T ticks)" */;
                    ignites?: true /* "(ignites)", 16 § Ranged resolution */;
                    charge?: { tiles: number; times: number; knocks?: true } /* "(charge: N tiles, ×M, knocks down)", 16 § Melee resolution */ }
interface CreatureHabitDef extends RowBase { // habits.md; the hooks and parameters of 08 § Habits
  hooks: ('forage'|'signal'|'infest'|'attack_trait')[]; params: Record<string, number | string | boolean | string[]>; line: string;
  own?: { species: Id<SpeciesDef>; params: Record<string, number | string | boolean | string[]>; line?: string }[];
}
interface SpeciesDef extends RowBase {
  habit?: Id<CreatureHabitDef>; // and the flags fauna, vermin, ratter, only
  plan: Id<BodyPlanDef>; size: number; speed: Fixed; diet: 'grazer'|'carnivore'|'omnivore'|'none';
  temper: 'timid'|'neutral'|'territorial'|'aggressive'; movementClass: MovementClass; nocturnal: boolean;
  products?: { kind: 'milk'|'wool'|'eggs'; intervalDays: number }[]; meatValue: number; hideValue: number; shell?: boolean;
  value: number; attacks: AttackDef[]; naturalArmor: number; fleeBloodPercent: number | null;
  group: [number, number]; biomes?: { biome: Id<BiomeDef>; weight: number }[]; cavern?: { tier: 1|2|3; weight: number; cap: number; initial: number; respawnPermille: Permille };
  season?: Season[]; flags: { stealth?: boolean; breaksDoors?: boolean; opensDoors?: boolean; magmaSafe?: boolean;
                            butcherable?: boolean; tameable?: boolean; trainable?: 'none'|'war'|'hunting'|'both'; summoned?: boolean; turns?: boolean; construct?: boolean;
                            dawnbound?: boolean; mindless?: boolean; bloodless?: boolean; bodiless?: boolean; noCorpse?: boolean; ownColor?: boolean };
  breeding?: { gestationDays: number; litter: [number, number]; growDays: number; hatch?: boolean };
  factionDefault: Faction; perception: number; gear?: string /* gear table key */;
  remains?: { item: Id<ItemTypeDef>; count: number }[] /* creatures.md § Remains; made of the material of the item's id */;
  butcherParts?: { item: Id<ItemTypeDef>; material: Id<MaterialDef>; count: number }[] /* creatures.md § Butcher parts */;
  bones?: { item: Id<ItemTypeDef>; count: number } /* what a `dawnbound` dawn or a `noCorpse` death leaves, made of `bone` */;
  ground?: Id<ColorDef> /* the background its glyph stands on (23), the second colour of its `fg` cell */;
  namedGlyph?: string; namedFg?: Id<PaletteColor> /* the glyph and colour of one that carries a name, in place of `glyph` and `fg` (23) */;
  coldC?: number /* creatures.md § Cold tolerance: frostbite only below this °C, in place of 17's COLD_INJURY_C */;
  takes?: Partial<Record<DamageType | 'burn', number>> /* creatures.md § Damage taken: percent of a blow or a burn by its type; absent: whole */;
}

interface PlantDef extends RowBase {
  kind: 'tree'|'fungus_tree'|'shrub'|'crop'|'cave_crop';
  stageDays?: number; seasons?: Season[]; light: 'sun'|'dark'|'any'|'glow'; rarePermille?: [number, number, number]; minC: number; maxC: number;
  yield?: [number, number]; yieldItem?: Id<ItemTypeDef>; yieldMaterial?: Id<MaterialDef>; value: number;
  edible: boolean; cookable: boolean; brew?: Id<MaterialDef>; secondary?: { item: Id<ItemTypeDef>; material?: Id<MaterialDef>; count: number };
  regrowDays?: number; wildSeedPermille?: Permille; seedOf?: Id<PlantDef>;
  logs?: [number, number]; saplingYears?: number;
  biomes?: { biome: Id<BiomeDef> | 'riverbank'; weight: number }[]; caverns?: { tier: 1|2|3; weight: number }[];
}

interface SkillDef extends RowBase { labor: Id<LaborDef> | null; profession: string | null; military: string | null; attributes: (keyof Attributes)[]; embark?: boolean }
interface LaborDef extends RowBase { defaultOn: boolean; children: boolean }
interface JobTypeDef extends RowBase {
  labor: Id<LaborDef> | 'recipe' | 'category'; skill: Id<SkillDef> | null; target: 'tile'|'entity'|'building'|'zone'|'pair';
  workTile: 'adjacent'|'at'|'workshop'|'entity'|'ranged'|'slot'|'inside'; workshop?: string; baseTicks: number | string; tool: 'pick'|'axe'|'ranged'|'bucket'|null;
  xp: number; producer: string; interruptible: boolean;
}

interface BuildingDef extends RowBase {
  category: 'construction'|'furniture'|'workshop'|'mechanism'|'trap'|'special';
  footprint: { w: number; h: number; rotatable: boolean; variable?: { max: number } };
  on: string; inputs: { match: Id<ItemTypeDef> | string; material?: MaterialClass[] | 'any'; count: number | 'tiles' }[];
  labor: Id<LaborDef> | 'by_material'; buildTicks: number; tags: string[]; roomValue: 'item' | 'item_x2' | number; passable: boolean | 'rules';
  blocksFluid: boolean | 'rules'; value: number; pattern?: Id<PatternDef>; impassableTiles?: number[]; workTile?: number; outputTile?: number;
  magmaVariantOf?: Id<BuildingDef>; rest?: number;
  wants?: { match: Id<ItemTypeDef> | string; count: number; per?: 'chair'; max?: number }[]; // 14 § Building wants; per chair beside it, up to max (14 § Mugs at the table)
}
interface ZoneTypeDef extends RowBase { room: boolean; requirements: string[]; settings: string[]; consumers: string[] }
interface RecipeDef extends RowBase {
  workshop: Id<BuildingDef>; skill: Id<SkillDef>;
  inputs: { match: Id<ItemTypeDef> | string /* tag, class, 'a|b', or 'any' */; material?: MaterialClass | Id<MaterialDef> | 'any' | 'fuel' | 'flux';
            materials?: Id<MaterialDef>[]; materialProperty?: 'magma_safe' | 'brewable'; sameMaterial?: true; flagged?: 'melt';
            count: number; distinct?: boolean }[];
  outputs: { item: Id<ItemTypeDef> | string /* item tag */; count: number; material: { from: 'input'; index: number; stage?: 'next' } | { fixed: Id<MaterialDef> } | { alloy: Id<MetalDef> } | { plantDrink: true };
             stone?: { from: 'input'; index: number } /* Item.stone from that input's material (25) */ }[];
  baseTicks: number; fuel: boolean; quality: boolean; container?: 'barrel'|'bag'; xp: number; generated?: boolean;
  transform?: true; enchant?: Id<EnchantDef> /* a setting (25): no outputs, input 0 kept and enchanted; every other recipe has at least one output */;
  spoilable?: true; // a low-skill batch can spoil into the `never` draught (25 § Draughts)
}
interface StudyDef extends RowBase { // 12 § Studies; workshops-and-recipes.md § Studies
  at: Id<BuildingDef> /* the host workshop */; skill: Id<SkillDef>[] /* the best level among them counts; one labor */; size: number;
  trial: RecipeDef['inputs'] /* the inputs one trial uses up */;
  workshop?: Id<BuildingDef> /* a workshop study: the workshop type it opens */; broughtBy?: Id<SkillDef>[] /* crafts that bring it at CRAFT_KNOWN_LEVEL */;
  after?: Id<StudyDef> /* a recipe study ordered only once this one is done */; recipes?: Id<RecipeDef>[] /* a recipe study: the recipes it opens */;
}

// Validation rules:
// - every materials entry and every nextStage is an existing material;
// - stage: 'next' only on outputs whose input has materials with nextStage;
// - at least one item type carries the tag fuel.

interface BiomeDef extends RowBase {
  referenceTempC: number; seasonTemp: [number, number, number, number]; soilDepth: number;
  soil: { material: Id<MaterialDef>; weight: number }[]; treeDensity: Fixed; shrubDensity: Fixed; wildlifeDensity: Fixed;
  embarkable: boolean; color: Id<ColorDef>;
}
interface BiomeLookupDef { temp: 'frozen'|'cold'|'temperate'|'warm'|'hot'; rain: 'arid'|'dry'|'moderate'|'wet'; biome: Id<BiomeDef> }
interface RegionTraitDef extends RowBase {
  order: number; // position in the authored table, retained through id sorting
  requirements: { biomes?: Id<BiomeDef>[]; notBiomes?: Id<BiomeDef>[];
                  tempBands?: ('frozen'|'cold'|'temperate'|'warm'|'hot')[]; peril?: [number, number]; wealth?: [number, number]; temper?: [number, number];
                  deepness?: [number, number]; river?: boolean; volcano?: boolean; geology?: string[] };
  fauna?: { species: Id<SpeciesDef>; cap?: number; times?: number }[]; // 08 § Fauna: cap 0 bans it
  freq: Permille; companion: boolean; hooks: Record<string, unknown>;   // keys are the hook names in 03, 06, 07, 08, 18
}
interface CivDef extends RowBase { species: Id<SpeciesDef>; homePreference: string; caravanSeason: Season | null; caravanFromYear: number;
  raids: boolean; bandits: boolean; color: Id<ColorDef>; guardGear: string; merchantSpecies: Id<SpeciesDef>; packAnimal: Id<SpeciesDef> }
interface WeatherStateDef { id: string; minHours: number; maxHours: number; tempDelta: number }
interface WeatherTransitionDef { season: Season; from: string; to: Record<string, number> }

interface TraitDef extends RowBase { pair: string; freq: number; base: number; scales: { group: string | Id<ThoughtDef>; mult: Fixed }[]; description: string }
interface ThoughtDef extends RowBase {
  text: string; value: number | { formula: string }; hours: number | null; decay: 'linear'|'halflife'|'standing'; cap: number;
  group: string; trigger: { event: string; where?: Record<string, unknown>; target: string } | { condition: string }; announce: boolean;
}
interface WhimDef extends RowBase { // personality-and-thoughts.md § Whims (10 § The Thane's whim)
  kind: 'stock' | 'room' | 'tier' | 'engraved' | 'smoothed'; item?: Id<ItemTypeDef> | 'any'; also?: Id<ItemTypeDef>; material?: Id<MaterialDef>; quality?: number; bedding?: 'feather';
  zone?: Id<ZoneTypeDef>; thane?: boolean; count: number; winter?: 'first' | 'only'; text: string;
}
interface NamesDef { givenA: string[]; givenB: string[]; shared: string[]; hallFirst: string[]; hallSecond: string[];
  fortressPrefix: string[]; fortressSuffix: string[]; needsSpace: string[]; regionFlavor: Record<string, string[]>;
  landform: Record<string, string[]>; animals: string[]; dishes: Record<'easy'|'fine'|'lavish', string[]>; squads: string[]; gloamPrefix: string[] }
interface GlyphDef { index: number; char: string; codePoint: number }
interface ColorDef { id: string; hex: string; alt?: string }
interface PatternDef { id: string; rows: [string, string, string] }
interface EmbarkEntryDef { id: string; entry: string; item?: Id<ItemTypeDef>; material?: Id<MaterialDef>; count?: number;
  container?: Id<ItemTypeDef>; species?: Id<SpeciesDef>; trained?: 'war'; sex?: 0|1; price: number; max: number; condition?: string; note?: string;
  category?: 'tools'|'food'|'drink'|'seeds'|'materials'|'furniture'|'animals' }
interface EmbarkPresetDef { id: string; name: string; skills: { dwarf: number; skill: Id<SkillDef>; level: number }[]; supplies: { entry: string; count: number }[] }
interface ThreatScheduleDef { kind: string; peril: 0|1|2|3|4; earliest: { year: number; season: Season; day?: number } | null;
  intervalDays: [number, number]; base: number; perRenown: Fixed; max: number; warningDays: number; extra?: Record<string, unknown> }
interface PartyCompositionDef { kind: string; roles: { role: string; species: Id<SpeciesDef>; fraction: Fixed }[]; captain: boolean }
interface RisingDef { id: string; trait: Id<RegionTraitDef>; species: Id<SpeciesDef>; when: { season?: Season; schedule?: string };
  where: 'band'; count: { min: number; max: number; base: number; divisor: number }; warningDays: number; party: boolean; line: string } /* threat-schedules.md § The dead who rise */
interface GreatBeastDef { id: string; species: Id<SpeciesDef>; biomes: Id<BiomeDef>[]; peril: number; weight: number; seasons: number[] /* 0 spring to 3 winter */; warningDays: number; stayDays: number;
  aim: 'larder'|'hoard'|'crops'|'herd'|'wood'|'water'|'works'|'marked'; perDay: number; sated: { what: 'food'|'drink'|'hoard' /* in marks */|'crops'|'animal'|'wood'; count: number }[]; livestock?: { perDay: number; maxSize: number; fromDay: number; wild?: true }; burnsPerDay?: number; breaks?: { perDay: number; wooden?: true }; manner?: ('dives'|'sows'|'catches'|'chills'|'nights'|'stone')[]; asleep?: 'night';
  sack?: { count: number; min: number; max: number } } /* creatures.md § Great beasts, Visits; 18 § Great beasts */
interface PlaceKindDef { id: string; name: string; rumoured: string; glyph: string; fg: ColorId; permille: Permille; wave: number;   /* places.md; 27 § Places of a region */
  fixed: { trait?: Id<RegionTraitDef>; ruins?: true; beasts?: true }; ground: string /* a PlaceGroundDef */; offends: Civ[];
  lies: { volcano?: true; river?: true; deepness?: number; peril?: number; biomes?: Id<BiomeDef>[]; people?: Civ; travel?: [number, number] }[]; // any one of them
  strength: { base: number; spread: number; perYear: Fixed; max: number; near?: number; morale?: number; emptyYears?: number; backPercent?: number; backMax?: number; wary?: true };
  holders: { species: Id<SpeciesDef>; number: { n?: number; oneIn?: number; each?: number; perPoint?: number; rest?: true } /* one of them */; onTop?: true; strength?: number; tier?: number; grain?: [number, number]; people?: Civ; role?: string /* 18's */; gear?: number /* its gear tier */; year?: number /* from this year on */ }[] }
interface PlaceGroundDef { id: string; spots: string[] }
interface PlaceHoldDef { kind: string; what: 'item'|'animal'|'products'|'arms'|'captive'|'stolen'|'wand'|'artifact'|'grave'|'trophy'|'took'|'caravan'; goods?: (Id<ItemTypeDef> | Id<SpeciesDef>)[]; materials?: Id<MaterialDef>[]; ofTheRock?: 'gem'|'flux';
  count: [number, number]; permille: Permille; withAbove?: true; on: string /* a spot of the kind's ground */; where?: { volcano?: true; tier?: number; biome?: Id<BiomeDef> } }
interface PlaceNamesDef { first: string[]; forms: { kinds: string[]; people?: Civ; form: string; first?: string[]; second: string[] }[] }
interface GearTierDef { tier: number; metal: Id<MetalDef> | null; kits: Record<string, { item: Id<ItemTypeDef>; chance: Permille; count?: number }[]> }
interface CavernSpawnDef { tier: 1|2|3; species: Id<SpeciesDef>; initial: string; cap: number; respawnPermille: Permille }
interface DeepThresholdDef { level: number; pressure: number; emergence: { species: Id<SpeciesDef>; count: number }[]; text: string }
interface CaravanGoodsDef { civ: Civ; entries: { item: Id<ItemTypeDef> | Id<ItemTypeDef>[] | Id<SpeciesDef>[]; materials: { material: Id<MaterialDef>; weight: number }[];
  count: [number, number]; weight: number; container?: Id<ItemTypeDef>; rare?: boolean; rareAdds?: Id<ItemTypeDef>[]; extra?: { permille: number; minReputation?: number } }[] }
interface PreferenceDef { civ: Civ; key: string; percent: number; reputationPenalty?: number }
interface HintDef { id: string; trigger: string; text: string }
interface TutorialStepDef { id: string; check: string; highlight: string; text: string }
interface MilestoneDef { id: string; trigger: string; text: string }
interface ConfirmationDef { id: string; text: string; default: 'yes'|'no' }
interface KeyBindingDef { context: string; key: string; action: string }
interface InstrumentDef { id: string; name: string; wave: 'sine'|'triangle'|'sawtooth'; attackMs: number; decayMs: number; sustainPercent: number;
  releaseMs: number; levelPercent: number; filterHz: number; detuneCents: number; reverbPercent: number }
interface TuneDef { id: string; name: string; role: 'intro'|'deep_intro'|'menu'|'fortress'|'tense'|'victory'|'lament'; tempo: number; mode: string; source: string;
  voices: { instrument: Id<InstrumentDef>; notes: string }[] }   // tempo in steps per minute; notes in the score notation of music.md
interface IntroDef {                                          // one object, intro.md; times in ms from a scene's start, cells on the stage
  scenes: { id: string; ms: number; backdrop: string }[];     // backdrop: an art id
  cues: { scene: string; sprite: string[]; color?: Id<ColorDef>; at: [number, number]; to?: [number, number];
    from: number; arrive?: number; until?: number; step?: number; effect?: 'rise' }[];   // sprite: frames, each an art id or glyphs
  captions: { id: string; scene: string; from: number; until: number }[];   // text: strings key intro.<id>
  colors: { glyph: string; color: Id<ColorDef> }[];
  art: { id: string; rows: string[] }[] }
interface DeepIntroDef {                                      // one object, deep-intro.md; times in ms from a scene's start, art pixels on the strip
  colors: { id: string; hex: string }[];                      // the sixteen colours, #rrggbb
  cycles: { id: string; colors: string[]; step: number; drift: [number, number] }[];
  inks: { ink: string; glyph: string; fg: string; bg: string; density?: number }[];   // fg, bg: a colour or a cycle
  parts: { part: 'side'|'edge'|'bar'|'static'|'flash'|'fade'; inks: string[] }[];
  scenes: { id: string; ms: number; fill: string }[];   // fill: an ink
  layers: { scene: string; sprite: string[]; at: [number, number]; to?: [number, number]; from: number;
    arrive?: number; until?: number; step?: number; depth: number; tile?: 'x'|'y'|'xy' }[];   // sprite: frames, each an art id
  camera: { scene: string; at: number; x: number; y: number; move: 'cut'|'linear'|'ease' }[];   // pans only: the art is never scaled
  effects: { scene: string; effect: 'shake'|'flash'|'fade_in'|'fade_out'|'static'; from: number; until: number; value?: number }[];
  captions: { id: string; scene: string; from: number; until: number }[];   // text: strings key deep_intro.<id>
  art: { id: string; rows: string[] }[] }                     // rows of ink letters, a space for nothing
```

## Export conventions

A missing material density uses the water baseline and missing hardness uses one `DIG_BASE_TICKS`, as defined in [materials.md](../../03-content/materials.md). Missing melting points are 1300 °C for mineral classes and 300 °C for organic classes; missing burn durations are zero. An item with no weight column is `light`, weather states with no temperature delta have `tempDelta: 0`, and wild plants with no temperature band use −100..100 °C. Prose-only fuels, drinks, meal and flour materials are exported alongside table rows; a drink's colour is its brewing plant's colour.

Input `match` accepts an item id or item tag, with alternatives joined by `|`; `count: 'tiles'` scales a building input with its footprint. `roomValue: 'item_x2'` doubles the placed item's value. Recipe outputs may also name an item tag, resolved to its member item types.

## Validation rules beyond types

- `SpeciesDef.plan` parts must sum `hit` to 100 (parts with hit 0 allowed).
- `RecipeDef.outputs[].material.from.index` < `inputs.length`.
- `StudyDef` opens one workshop or at least one recipe, never both; its host is a workshop that is no magma variant, and a workshop study's host is one no study opens; its skills share one labor; each workshop and recipe is opened by at most one study, every recipe it names is made at its host, `after` names a recipe study at the same host with no cycle, and only a workshop study names `broughtBy`.
- `BuildingDef.pattern` required for footprints larger than 1×1 (except drawbridges).
- `ThoughtDef.trigger.event` must be an event type in the catalog.
- `ItemTypeDef.category` has exactly one, two or three segments; every stockpile preset references existing nodes.
- `MetalDef.alloy.inputs` reference existing bar materials or `flux`/`fuel` pseudo-materials.
- Every `Id<ColorDef>` used by any row exists.
- A `sawtooth` instrument has `filterHz` ≤ 2000; every voice of a tune has the same length in steps; every score parses; each of the roles `intro`, `deep_intro`, `menu`, `fortress`, `tense`, `victory` and `lament` has a tune.
- Every intro scene's backdrop and every `rise` sprite name intro art; every cue and caption names an intro scene; a cue's `until` and `arrive` come after its `from`, and an `arrive` has a `to`; every caption has its `intro.<id>` string.
- Every deep intro colour is `#rrggbb`; every cycle's colours, and every ink's `fg` and `bg`, name a colour or a cycle; an ink is one letter other than a space and draws one glyph; every part exists and names inks; every scene's fill, and every letter of the art other than a space, is an ink; every layer, camera key, effect and caption names a scene; every layer's frames are art; a layer's `until` and `arrive` come after its `from`, and an `arrive` has a `to`; a scene's camera keys go in time order; an effect ends after it starts, and a shake has a size; every caption has its `deep_intro.<id>` string.
- Every Deep threshold has a non-empty emergence list; only integer levels are threshold rows. The later wave formula is not a threshold row.
