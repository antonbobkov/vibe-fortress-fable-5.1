# T-1427 — Facts cut with `»` at the sidebar's width (reasons, values, counts)

**Closed:** 2026-12-22, in bfe023100.

**Source:** [UI sweep 2](../../../reports/audits/2026-12-22-ui-sweep-2.md), finding B · **Severity:** minor (each one loses a word or a number; together they make the panels look unfinished) · **Size:** M · **Needs:** — · **Status:** open

## Why

24 § Input model says a line that gives a fact ("a count and its unit, a value, a reason, a thought, the person a reason names, a help line") is never cut. It wraps under itself, puts the fact before the label, or drops a redundant word. Only names, or lists of whole entries, may end in `»`. At 1920 × 1080, on the two fixtures, these facts are cut. Shots are under `out/t-ui-sweep-2-shots/<fixture>-<mode>/<step>.png`, with the text in `.txt` beside each.

| Panel | Shown | Lost | Mode, fixture, step |
|---|---|---|---|
| Threats › Caverns | `12 monsters, none can reach t»` | the end of the sentence | both, halls, `threats-pgdn` |
| Orders, detail of the selected order | `Stocked: 3090 empty of 3168 in stock, kept at 20 empty or more;»` | "one that holds something is not counted." | glyphs, mature, `orders-sel` |
| Orders list (graphics) | `≥30 Cut gem · waiting for roug»`, `≥40 Smelt hematite · in progre»`, `≥40 Smelt magnetite · waiting »`, `≥20 Easy meal · waiting for in»` | the reason and its count; on the mature fixture `≥100 Brew drink · stocked (464»` reads as 464 of 4648. Glyph mode wraps the same rows ("waiting for rough / gem (0)") | graphics, halls and mature, `orders`, `orders-sel` |
| Farm plot › crop picker | `strawberry not in autu»`, `nettle (no seeds) hot »` | why the crop can't be sown | both, halls `farm-crops`, mature `farm-crops` |
| Civilizations › Last brought | `Last brought: seed x18, tunic, e»` | the rest of the goods | both, halls, `civ-next` |
| Look and Mood, a creature's skill line | `Cooking 5 (Adequate) ▓▓▓▓░ · f»`, `Clothesmaking 2 (Novice) ░░░░░»` | what the level makes (`fine 1 in 4`, T-804) | glyphs, halls, `mood-dwarf`, `look-hostile` |
| Workshop › worker picker | title `Worker: ↑↓ choose · Enter set · »`; rows `Ulfhild Grimhammer · Carpent»` (glyphs), `Carpentry 5 · Gate Guard, T»` (graphics) | the skill level, which is what the picker is for | both, halls, `workshop-worker` |
| Animals › Wild | `glow beetl»`, `cave crab »`; mature `wild horse»` (its neighbours read `deer x15`, `fox x14`) | the species' count, which `panels.md` § Animals puts in the row | both, halls and mature, `animals-wild` |
| Depot (graphics) | `♀ 3 slate figurines (poor)  18»` | the value's `☼`; the icon column pushes it off | graphics, halls, `depot-building` |
| Stocks, pick for the depot (`[t]`) | `► cavewheat»[ ]`, `► dimcap ale[ ]` | the name runs into the box with no gap | both, halls, `depot-move` |
| Look on a tile › Here | `2 ■ granite block (comm» x1 · 3 ☼` | the quality word | glyphs, mature, `look` |
| Wagon › goods | `1 granite mechanism (commo»` | the quality word | glyphs, mature, `wagon-goods` |
| Units › Dwarves (graphics) | `☺ R. Graniteshield  ☺ ∙ Retreat»` | the activity; the extra icon cells push it off | graphics, halls, `units-sleep` |

Related, in both modes (graphics draws the same glyph set's text): captions that end in `…` (`owner…`, `link to…`, `apprentices…`, `keep for…`, `Saved loadouts…`) draw as `»` because `GLYPH_ALIASES` maps `…` to `»`. So `[w] owner»` on a bed and `[o] owner»` on a bedroom look cut, though nothing is (halls, `bed`, `bedroom`; mature, `lever` `[i] link to»`; embark `Saved loadouts» 0 saved`).

## What to do

- Each row above wraps as the rule says, or puts its fact first: the crop picker's reason in two rows, the worker picker as `Ulfhild G. · Carpentry 1`, Wild's row as `glow beetle ×9` with a shorter Where, the Depot value and graphics Orders rows wrapping as glyph mode does, the Stocks depot pick keeping one blank cell before its box.
- The Orders detail and Threats' caverns line wrap over the rows they need.
- `…` in a caption draws as three dots (or as `...`), never as the cut mark `»`. If the glyph set has no `…`, change the captions to `owner ►` or `owner:`, worded in 24 § Input model.
- One test at the sidebar's width per row above. The general check that 24 asks for ("at the sidebar's width with 3-digit tile counts, 5-digit values and the longest names and thoughts") should run over these panels too.

## Spec

- `docs/02-systems/24-ui-and-input.md` § Input model (text that does not fit).
- `docs/04-implementation/ui-screens/panels.md` § Animals (Wild row count), § Workshop (worker picker), § Orders.

## Tests

- UI tests in both modes at 1920 × 1080 on the played fixtures: none of the rows above ends in `»`, and each line's fact (count, value, reason, level) is on screen.
- Both modes: `[w] owner…` draws without `»`.

## Decision

- Captions that open a picker drop their `…` (`[w] owner`, `[i] link`, `[o] apprentices`, `[w] keep for`, "Saved loadouts"): the glyph set has no `…` and draws it as `»`. Worded in 24 § Input model.
- A row whose name and fact share a line cuts the name before the fact: Animals' rows keep their count (`glow be» ×6`, a table column's `keepLast`), Look's tile list keeps the quality word (`1 granite mechan» (common)`), the depot keeps the value (in graphics mode the picture's cells come out of the name). A name before a box keeps a blank cell before it (Stocks' depot pick, and every tree with boxes).
- Facts wrap under themselves: Threats' cavern line, Civilizations' Last brought (up to three rows), a dwarf's skill line in Look and Mood (glyph mode), a dropdown option's reason (on a row of its own under the name: the crop picker), the worker picker's rows (short name, skill and level, busy; in graphics mode the line under the name wraps too).
- Orders in graphics mode: a row too long wraps under itself, so that card is two rows tall (T-1255 kept every card one row and cut the rest; the status and its count are facts, so the cut goes). The Orders detail for a container's keep order is shorter so it fits its two lines: "Stocked: 3,090 of 3,168 in stock empty, kept at 20 or more empty."
- The worker picker's caption is "Worker: ↑↓ · Enter set · Esc back".
- Units in graphics mode: the activity keeps its ten cells after its icon; the names give up the icon's two.
- Spec: 24 § Input model; `ui-screens/panels.md` § Orders, § Workshop, § Animals. Test: `test/unit/ui/t1427-facts-not-cut.test.ts`.
