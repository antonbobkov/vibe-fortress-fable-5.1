# Content Tables

**Owner:** content

This folder holds every table of game content. Systems refer to content only by `snake_case` id and by the properties in these tables. Nothing in a system document may name a specific piece of content that is not a row here. The JSON files in `src/content/` mirror these tables one to one.

A `## Planned rows` section at the end of a document holds rows that are specified but not yet in the game (the Making Do content used them; every one has since moved into its table, and no document holds such a section now). The export does not read it: its tables come after the tables they belong to, under headings of their own. Each row names the task that moves it into its table, with its line in [row-order.md](row-order.md).

## Tables

| File | Contents |
|---|---|
| [materials.md](materials.md) | Every material: class, value, density, hardness, color, burnable, melting point; generated per-species materials |
| [minerals-and-metals.md](minerals-and-metals.md) | Geology layer templates, ores with hosts and yields, gems, metals and alloys, fuels, flux, generated smelting recipes |
| [items.md](items.md) | Every item type: category path, value multiplier, stack, container, rot, glyph |
| [weapons-and-armor.md](weapons-and-armor.md) | Weapons, launchers, ammunition, armor with coverage and layers, the damage-type table, worked examples |
| [artifacts.md](artifacts.md) | Item classes, item traits, killer kinds, quirks, and what each source of artifacts draws from |
| [habits.md](habits.md) | Creature habits: what one animal does that no other does, its hook, its numbers and its line |
| [creatures.md](creatures.md) | Body plans; every species with size, speed, temperament, products, attacks, spawn rules, gear |
| [plants.md](plants.md) | Crops, cave crops, wild shrubs, rare cave patches, trees, brewing, growth arithmetic |
| [skills-and-professions.md](skills-and-professions.md) | Skill ladder, labors, every skill with its profession and attributes |
| [jobs.md](jobs.md) | Every job type with labor, skill, target, work tile, time, tool, xp |
| [buildings-and-furniture.md](buildings-and-furniture.md) | Constructions, furniture, mechanisms, traps, special buildings, zone types, room tier examples |
| [workshops-and-recipes.md](workshops-and-recipes.md) | Every workshop and every recipe |
| [regions-biomes-and-traits.md](regions-biomes-and-traits.md) | Biome lookup and rows, rating thresholds, region traits with hooks, civilizations, weather tables |
| [personality-and-thoughts.md](personality-and-thoughts.md) | Personality traits; every thought with value, duration, decay, cap, trigger |
| [names.md](names.md) | Name lists for dwarves, fortresses, regions, animals, dishes, squads |
| [glyphs-and-colors.md](glyphs-and-colors.md) | Glyph set, palette with hex values, glyphs by thing, workshop patterns |
| [embark-catalog.md](embark-catalog.md) | Everything purchasable at embark with prices; the four presets |
| [places.md](places.md) | The far places a hall may raid: kinds, where they lie, holders, grounds, goods, names |
| [tales.md](tales.md) | The wordings of the tale of a raid |
| [threat-schedules.md](threat-schedules.md) | Renown, per-peril schedules, party compositions, hostile gear, cavern spawns, the Deep |
| [caravan-goods.md](caravan-goods.md) | What each civilization brings, valuation preferences, reputation events |
| [balance.md](balance.md) | The cross-system arithmetic: consumption, production, wealth, raids, combat pace, the mood floor |
| [ui-keymap-and-screens.md](ui-keymap-and-screens.md) | Screens, panels, keymap, mouse model, overlays, hints, the tutorial's steps, milestones, confirmations, settings |
| [music.md](music.md) | Instruments and tunes, with their scores, for the synthesized music |
| [intro.md](intro.md) | The hall intro's scenes, cues, captions, glyph colours and art |
| [deep-intro.md](deep-intro.md) | The deep intro's palette, inks, scenes, layers, camera, effects, captions and art |
| [row-order.md](row-order.md) | The rows added after version 1, which number after every older row of their table |
