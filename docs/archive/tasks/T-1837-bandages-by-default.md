# T-1837 — A hospital asks for no bandages, and the player learns it from a death

**Closed:** 2026-12-28.

**Source:** play-test 61 (`reports/audits/2026-12-27-playtest-61.md`), finding 5 · **Kind:** bug · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A hospital wanted no bandages until the player set the number, and nothing said that none were being made. It wanted splints and crutches, but nobody made those either without an order.

## Cause

`HOSPITAL_DEFAULT_SUPPLIES` had bandages 0. A supply setting only has goods hauled into the hospital's chests; no workshop answered it.

## Decision

- The default is cloth 6 and bandages 4. Their sum stays 10, so what the workshops and the depot hold back is as before, and four bandages cost a young hall one cloth.
- A hospital the player never set has no setting of its own, so those of old saves take the default too; one that was set keeps its numbers.
- The workshops keep an order for the bandages, splints and crutches that the hospitals want and the fortress has not, on the pattern of a tomb's coffins (12 § Work orders, For the hospital). It is made only where it could start now, so no workshop reports an order that waits, and never beside an order of the player's for the same thing.
- With no clothier's shop, the hospital's panel says that cloth serves.
- Thread stays at 5, hauled in from stock when there is any; nobody spins it unasked. Honey, soap and salve stay at 0: honey is food, soap washes the hall, and few halls can make salve.

## Checked

`test/unit/workshops/t1837-hospital-orders.test.ts`.
