# T-1428 — The stock bar, Stocks, Orders and Military give one stock two different numbers

**Source:** [UI sweep 2](../../reports/audits/2026-12-22-ui-sweep-2.md), finding C · **Severity:** minor (each panel follows its spec; read together they disagree with nothing saying why) · **Size:** S · **Needs:** a wording pick (below) · **Status:** open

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
