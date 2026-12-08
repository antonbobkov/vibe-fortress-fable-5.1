# T-926 — a caravan's barrel of drink is unloaded as an empty barrel and loose drink

**Source:** [T-917's work file](../archive/tasks/T-917-drink-at-the-depot.md) · **Size:** M · **Needs:** — · **Status:** open

## Why

`caravan-goods.md` lists the ale and the wine as `drink` ×20 in `barrel`, and `spawnCaravan` packs them so (`caravan.ts`: a barrel, and the drink put in it). But both the barrel and its drink are entries of the caravan's goods, and the unload at the depot (`TradeSystem.unload`) puts every good into the depot's container, so the drink is taken out of its barrel: the depot offers an empty barrel and a loose stack of 20 drink, priced and sold apart. The same happens to the sundries packed in a container (the honey in its barrel, the salt in its bags, the dung in its sacks).

What follows:

- The drink bought is loose, and loose drink keeps on a stockpile only in a barrel there with room for its whole stack, or waits for a wanted barrel (13 § Stockpiles). It lay at the depot for weeks in the three-year fortresses until T-917 had the drink stores want a barrel on every tile.
- The three-year script's `makingDoWant` reads a container on offer "by its contents, as a sundry comes packed"; at the depot the honey's barrel is empty, so the rule it was written for never applies, and the honey is bought by its own line.
- 20 does not say whether a good packed in a container is traded with it. A player sees "barrel" and "ale" as two lines, which DF and the caravan table do not suggest.

## What to do

- Decide the rule: a good packed in a container stays in it through the unload and the pack, and is offered and priced with it (the trade screen showing "a barrel of ale"), or it is unpacked at the depot as now, which 20 then says.
- If packed goods stay packed, the session's valuation, the trade screen's lines, `merchantItems` and the three-year script's purchases (`trade` reads the goods lying in the depot's container) follow; measure it by a paired sweep (it is a rule change).
