# Content Pipeline

**Owner:** architecture (`content/`, `core/registry.ts`) · **Depends on:** [architecture-overview.md](architecture-overview.md), [data-model.md](data-model.md)

## Principle

Content is data. The Markdown tables in `03-content/` are the source of truth; the JSON files in `src/content/` mirror them one to one with identical field names. A system reads content only through the registry and only by id or by property. No system names a specific content row.

## Tables

| Table | Row type | Referenced by |
|---|---|---|
| `materials` | `MaterialDef` | tiles, items, buildings, recipes |
| `minerals` | `MineralDef` (extends material with geology and yields) | terrain generation, smelting |
| `metals` | `MetalDef` (extends material with tier and alloy inputs) | smelting, weapons, armor |
| `items` | `ItemTypeDef` | items, recipes, stockpile filters, embark catalog |
| `weapons` | `WeaponDef` (extends item type) | combat |
| `armor` | `ArmorDef` (extends item type) | combat |
| `creatures` | `SpeciesDef` | animals, threats, embark, caravans |
| `bodyPlans` | `BodyPlanDef` | health, combat |
| `plants` | `PlantDef` | plants, terrain generation, foraging |
| `skills` | `SkillDef` | dwarves, jobs, recipes |
| `labors` | `LaborDef` | jobs |
| `jobTypes` | `JobTypeDef` | jobs |
| `buildings` | `BuildingDef` | buildings, defense, workshops |
| `zoneTypes` | `ZoneTypeDef` | buildings |
| `workshops` | `WorkshopDef` (extends building) | workshops |
| `recipes` | `RecipeDef` | workshops |
| `studies` | `StudyDef` | workshops (what a fortress knows, 12 § Studies) |
| `biomes` | `BiomeDef` | worldgen, terrain, weather, plants, animals |
| `regionTraits` | `RegionTraitDef` | worldgen, terrain, threats |
| `signatures` | `SignatureDef` (what a biome, geology or trait has and lacks) | embark (site summary), trade (scarcity price) |
| `civilizations` | `CivDef` | worldgen, trade, threats, immigration |
| `personality` | `TraitDef` | dwarves, morale |
| `thoughts` | `ThoughtDef` | morale |
| `names` | syllable tables | dwarves, immigration, embark |
| `glyphs` | `GlyphDef` (extra glyphs beyond CP437) | render |
| `palette` | `ColorDef` | render |
| `embarkCatalog` | `EmbarkEntryDef` | embark |
| `threatSchedules` | `ThreatScheduleDef` | threats |
| `caravanGoods` | `CaravanGoodsDef` | trade |
| `weatherTables` | `WeatherTransitionDef` | weather |
| `strings` | `Record<StringKey, string>` | ui, announcements |
| `firstStrings` | the rows of `strings` that the main menu and the intros draw | the page's first load (`content/first.ts`); the loader reads `strings` alone |
| `placeKinds` | `PlaceKindDef` ([places.md](../03-content/places.md)) | sorties |
| `placeGrounds` | `PlaceGroundDef` | sorties |
| `placeHolds` | `PlaceHoldDef` | sorties |
| `placeNames` | word lists | sorties |
| `grudgeKinds` | what a line of the grudge book is of, who did it, where it goes | sorties |
| `hints` | `HintDef` | ui |
| `tutorial` | `TutorialStepDef` | ui (the tutorial) |
| `milestones` | `MilestoneDef` | legend |
| `instruments` | `InstrumentDef` | ui (music) |
| `tunes` | `TuneDef` | ui (music) |
| `sounds` | `SoundDef` | ui (sound effects) |
| `intro` | `IntroDef` | ui (the intro screen) |
| `deepIntro` | `DeepIntroDef` | ui (the intro screen) |
| `rowOrder` | `{ table, id }` | the loader's numbering of every other table |

## Row conventions

Every row has:

- `id: string` — `snake_case`, unique within its table, never reused after removal.
- `name: string` — display name, singular.
- `plural?: string` — when the plural is not `name + "s"`.
- `glyph?: string` and `fg?: ColorId`, `bg?: ColorId` — for drawable things.
- `tags?: string[]` — free-form classification used by filters (`stockpile` filters, `recipe` inputs by tag).

Field types are: `string`, `number` (integer), `Fixed` (integer, scale 1000; written in tables as decimals and converted by the loader), `boolean`, `Id<Table>` (a string id validated against another table), `Id<Table>[]`, enumerations (a string from a fixed set), and nested objects for structured fields (body plans, recipe inputs).

Numbers in Markdown tables are written in the unit named in the column header. The loader converts durations given in hours or days to ticks and decimals to `Fixed`.

## Loading

`content/loader.ts` runs at startup, before `World` is constructed (the main menu is up before it, from the few tables of `content/first.ts`, which the loader checks when it comes):

1. Parse every JSON table.
2. Validate each row against its schema (`schema.ts`, hand-written validators matching the type definitions). A failure reports table, row id, field and expected type, and stops the game with a visible error.
3. Resolve references: every `Id<Table>` must exist. A dangling reference is a validation failure.
4. Assign indices, numbered from 1 (0 is reserved for "none" everywhere). Rows not named in `rowOrder` ([row-order.md](../03-content/row-order.md)) come first, sorted by id; rows named there follow, in the order listed. `ids()`, `where()` and `rows` run in this order. A listed id must exist in its table after the generated rows are added, and be listed once.
5. Build derived structures: per-class material lists, recipes by workshop, thoughts by trigger event, species by biome and season, item types by category path, and the appended rows of step 4 by table (`appendedRows`: a generator that gives a row added after version 1 a stream of its own reads it, as 03 stage 7 does for minerals).
6. Compute the content hash (a stable hash over the sorted JSON) and store it in the registry for save compatibility checks.
7. Freeze everything.

The registry is immutable for the life of the process. Reloading content means restarting.

`content:check` runs steps 2 to 4 before a commit, and one check the loader does not: every glyph a row gives the map is in the glyph set ([glyphs-and-colors.md](../03-content/glyphs-and-colors.md) § Glyph set). The set's CP437 half is the renderer's table, outside the content layer, so the loader does not check it; a glyph outside the set would load and draw `?`.

## Reading content from systems

```
registry.materials.byId('hematite')          // MaterialDef | undefined
registry.materials.byIndex(idx)              // MaterialDef
registry.materials.index('hematite')         // number (throws if unknown; used only in tests and content-driven code paths)
registry.materials.where(m => m.class === 'ore')     // precomputed on first use; returns a frozen array
registry.recipes.forWorkshop(workshopId)
registry.thoughts.forTrigger(eventType)
```

Systems that need fast per-tick lookups copy the property they need into a typed array at `init` (for example 04 copies `materials[i].meltsAtC` into an `Int16Array`).

## Referencing content from content

- Recipes reference item types and material classes or tags, never specific materials, except for reactions that are specific by nature (steel needs `flux`-tagged stone).
- Species reference body plans by id and biomes by id.
- Biomes reference plant and species lists by id with spawn weights.
- Thoughts reference event types and optional field predicates (`{ event: 'MealEaten', where: { quality: '>=fine' } }`).
- Embark catalog entries reference item types with a material, or species.

## Strings

Player-facing text uses `strings.json` and the `UI_STRINGS` defaults in `ui/strings.ts`, keyed by a `StringKey`; a content row overrides a default of the same key, with placeholders in braces (`"{dwarf} has found {material}."`). The other wordings of the log's story lines are a table of their own by the same keys, `VOICES` in `ui/voices-lines.ts` (24 § Announcements and the log, *More than one voice*). Announcements, thoughts, hints, panel labels and rejection reasons are keys. Content `name` fields are the exception: they are display text directly. The app builds the strings table once, over the registry, and the UI words every line through it: each helper that words a line takes it, and a system's event carries ids and numbers that the UI words (an edge as `n`, never "the northern edge"). A table built without the registry holds the defaults alone, which no content row reaches, so the game's code builds none (`strings:check` fails on one).

**Where a new word goes.** In `UI_STRINGS`, always: `ui/strings.ts` comes with the game, behind the main menu, so words there make no player wait for the menu. The one exception is a word drawn before the game has come, by `app/front.ts` and the screens it draws (the main menu, the line under it, the intro): it goes in `FIRST_STRINGS` in `ui/strings-first.ts`, which `UI_STRINGS` holds too, so the game words both alike. A row of `strings.json` that those screens draw is copied to `firstStrings.json` by the same export, by the head of its key. `strings:check` names a word that stands on the wrong side, and a file of the game's words (`ui/strings.ts`, `ui/voices-lines.ts`, `ui/quiet-lines.ts`, `strings.json`) that `app/main.ts` reaches by static imports, with the way it is reached. A screen the front draws takes its table as a value and imports `Strings` as a type only.

## Saves and content

A save records the content hash. On load with a different hash, the loader attempts a *soft match*: if every content id referenced by the save (gathered from the component id fields generated from `schemas/components.md` per `save-format.md`) exists in the current tables, the load proceeds with a warning; if any id is missing, the load fails with a list of missing ids, and the player reads that the save is from a newer version of the game (`checkContent(header, content, referencedIds)` returns `exact`, `soft` or `failed` with the sorted missing list). There is no content migration in version 1.

Saves hold row numbers raw where the id conversion does not reach: the `map.material` grid, `Skills.level` and `xp` (positional), `Labors.enabled` (bit position), `JobsState.laborPriorities`, job input filters, zone settings and other system states. So **a row keeps its number for good**. Rows added after version 1 number after every older row: each new row, of any table, generated or authored, gets a line at the end of `rowOrder`, the rows of a new table too. A row is never removed. `test/fixtures/content-row-baseline.json` holds every table's ids in index order as they stood when this rule began; it is never edited. `content:check` and `test/unit/content-row-baseline.test.ts` fail on a row that moved, a row that is gone, and a new row not in `rowOrder`, and the message gives the line to add. `rowOrder` itself is not in the content hash: its one effect is the index order, which is.

The content check exports every Markdown table into an isolated temporary directory and compares its bytes with committed JSON. Missing, unexpected or differing tables fail the check; validation and source parity must both pass. Checking never writes committed content.

## Authoring rules for content tables

- One table per Markdown file; columns in the schema order; id first, name second.
- A new row gets a line at the end of [row-order.md](../03-content/row-order.md) (§ Saves and content).
- Every row that a system document names must exist. The consistency checks compare every backticked `snake_case` token in `02-systems/` against the union of table ids and constants.
- Numbers are integers or decimals with at most three decimal places.
- Glyphs are written as the character itself with its code point in a comment column when it is not printable ASCII.
