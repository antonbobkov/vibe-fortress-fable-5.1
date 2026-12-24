# T-1501 — A named skull is listed like any other, so the revenant's can be sold without a word

**Closed:** 2026-12-23.

**Source:** hand-back of T-1497, 2026-12-23 (read in the code, not played) · **Severity:** to be judged · **Size:** S · **Needs:** — · **Status:** open

## Why

Selling the revenant's skull ends his risings, and that is meant to be a choice (18 § The revenant). The trade and depot screens are said to list the skull with no name, so a player may sell it unknowingly. (Skulls and bog bodies have a stack of 1, so a named one cannot be lost in a stack.)

## What to do

- Confirm it in a test. Where a named item (a skull, a bog body) is listed (Stocks, depot, trade, containers), show its name, or for the revenant's what selling it does.

## Done

Confirmed in a test: the trade session and the depot counted a named skull with the plain ones ("3 bone skulls"); Stocks named it already. An item with a name of its own (`ownName`, `ui/messages.ts`) is now a row by itself, named as Look names it, in the trade session (both sides), the depot, a stockpile's and a container's `Holds:`; Stocks names relics and the revenant's axe too. On our side of the trade the skull of a revenant not at rest says "sold, he will not rise here again" beside its quantity, marked or not. A bog body is shown under `bone` in Stocks and as `Bone` in Look; its stockpile path stays `refuse/bog_body`.
