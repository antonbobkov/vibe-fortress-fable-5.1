# T-NEW — The trade screen names a packed good by what it holds

**Source:** [T-926's work file](T-926-caravan-barrel-unpacked.md) · **Size:** S · **Needs:** T-926 · **Status:** open

## Why

Since T-926 a caravan's packed good (a barrel of 20 ale, a bag of 10 barley seed, a bag of salt) stays in its container at the depot, and `trade.merchantItems()` lists only the container, priced with its contents (20 § Party, Packed goods). The trade screen (`src/ui/screens/trade_session.ts`, `rawGoods` and `goods`) still names a row by the item's own type and material ("1 pine barrel") and merges rows by `goodsKey` (type, material, quality, state), so a barrel of ale and a barrel of honey are one row "2 pine barrels", and the player cannot see what a barrel holds. The same holds on the fortress side for a container moved to the depot with its contents.

## What to do

- Name a row whose item holds others by both, as 20 says and the wireframe shows: "pine barrel of 20 ale" (a new string key, for example `ui.trade.packed` = `{container} of {contents}`, the contents named as the stocks name them).
- Group rows by the container's key and its contents' keys and counts, so containers holding different goods are separate rows.
- Pin both with a `test/unit/ui/` assertion; the e2e `trade-session.spec.ts` counts displayed stacks by type, material and quality, and its count must follow the new grouping.
