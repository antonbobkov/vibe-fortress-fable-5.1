# T-1428 — The stock bar, Stocks, Orders and Military give one stock two different numbers

**Closed:** 2026-12-22, in bfe023100.

**Source:** [UI sweep 2](../../../reports/audits/2026-12-22-ui-sweep-2.md), finding C · **Severity:** minor (each panel follows its spec; read together they disagree with nothing saying why) · **Size:** S · **Needs:** a wording pick (below) · **Status:** open

## Why

On the played-halls fixture the stock bar reads `Stone 112  Bars 30  Cloth 5  Ammo 0`, and the Stocks panel opened from it reads `stone 144`, `bar 70`, `textile 27`, `ammo 58`. On the mature fixture the bar reads `Stone 9465  Bars 5`, and Stocks reads `stone 12,613`, `bar 10`. Both are right by 24 § Fortress screen layout: the bar counts raw stone, metal bars, cloth, and bolts, arrows and sling stones. Stocks counts the whole category. But the bar's word is the Stocks row's word ("Bars", "bar"), and a click on the bar opens Stocks. A player with 58 ammo in Stocks sees "Ammo 0" on the bar and thinks the arrows are gone.

The same panels write numbers in two ways:

- Stocks uses a thousands separator (`8,648  44,708 ☼`), as do the embark budget and wealth.
- The stock bar (`Food 8648  Drink 4648  Stone 9465`) and Orders (`≥100 Brew drink · stocked (4648)`, `stocked (3090 empty of 3168)`) do not.

Military does the same with weapons: halls' Military reads "No weapon in stock: order one" and every weapon class `(0)`, while Stocks reads `weapon 11`. Both are right again (Military counts only free weapons, `panels.md` § Military), but "in stock" is the Stocks panel's word for all 11.

Animals › Wild's tab reads `Wild (14)` and Units › All reads `11 wild` on the same tick (halls, `animals-wild`, `units-all`). One counts species seen and the other creatures on the map, or one counts creatures that left. The two labels do not say which.

## What to do

Pick one per row. My suggestion is first in each.

- **Bar words:** the bar names what it counts, as its tooltip does: `Raw stone 112`, `Metal bars 30`, `Arrows 0` (or `Ammo 0` with Stocks' ammo row split into `bolts, arrows, stones` and `parts`). Or keep the words and let the Stocks row show the bar's count first (`bar 70 (30 metal)`).
- **Separators:** one rule for every count of 1,000 or more, everywhere, the bar and Orders included. 24 has no rule for this yet, so write one into § Input model. The bar's row has room at 1920 × 1080 (`Food 8,648` is one cell longer).
- **Military:** "No free weapon: order one, or free one in Stocks" when Stocks has weapons that are held, owned or forbidden.
- **Wild count:** both tabs count the same thing (creatures on the map now), or the Animals tab says `Wild (14 seen)`.

## Spec

- `docs/02-systems/24-ui-and-input.md` § Fortress screen layout (the stock bar), § Input model (text that does not fit: add the number rule there).
- `docs/04-implementation/ui-screens/panels.md` § Stocks, § Orders, § Military, § Animals, § Units.

## Tests

- UI test on the played fixture: the stock bar's entries and Stocks' rows use one separator rule; each bar entry's word matches what it counts.
- Units › All's wild count equals Animals › Wild's tab count on the same tick, or the labels say what each counts.

## Decision

The owner was away, so I picked:

- **Bar words.** The bar's Stone now counts what Stocks' stone row counts (raw stone, blocks, gems; soil loads are their own row), so `Stone 144` on the bar is `stone 144` in Stocks. The metal entry is called `Metal` (metal bars only); Stocks' `bar` row also counts charcoal and coal, so the word differs on purpose. Its tooltip says "(not charcoal or coal)". `Raw stone` and `Metal bars` did not fit: with commas the mature fortress's bar would run past the glyph map view and drop Cloth and Ammo. Ammo keeps its word: the bar, like 13's counts, leaves out foreign loot not yet recovered, which Stocks lists with its usable line ("Usable 0 of 58: 58 not recovered"). The ammo tooltip says so.
- **Separators.** A count of 1,000 or more has commas wherever a panel or bar shows it: the stock bar, Orders' statuses and lacks (`stocked (4,648)`), the depot's values. The rule is in 24 § Input model, with "one stock is one number: a word that counts a part says which part".
- **Military.** "No free spear: order one …" (was "No spear in stock"): the weapons held, owned or forbidden, and loot, are in Stocks' weapon row but not free.
- **Wild count.** Animals › Wild lists and counts only the wild animals the map draws (on a discovered tile), as Units › All does, so halls reads `Wild (11)` and `11 wild`.
- Spec: 24 § Fortress screen layout, § Input model, `HUD_STOCKS`; `ui-screens/panels.md` § Orders, § Military, § Animals; `ui-screens/fortress-screen.md` wireframe. Test: `test/unit/ui/t1428-stock-figures.test.ts`.
