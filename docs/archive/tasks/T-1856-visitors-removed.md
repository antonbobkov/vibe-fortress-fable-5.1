# T-1856 — Visitors removed: the guests at the door and the traveller snowed in

**Closed:** 2026-12-28.

**Source:** the owner, 2026-12-28: "I don't like this direction. Summarize current guest mechanics into a design (save alongside other designs) in case we want to revisit in the future. Otherwise remove all implemented visitor features." · **Kind:** removal · **Severity:** the owner's call · **Size:** L · **Needs:** nothing · **Status:** closed by the commit that adds this file

## What was removed

Everything a player could see or the simulation could do of two features. The record of both as they were built is [guests as built](../../../reports/designs/2026-12-28-guests-as-built.html); the last commit that has them is `761b9b182`. The decision is `decisions.md` D-258.

- **The guests at the door** (system 28: a maker who comes to see a piece, kin of one of the dead, a goblin captain's mother, the Thane next door; T-1787, T-1799, T-1800, and the guests' parts of T-1822 and T-1826). `02-systems/28-guests.md` is deleted and its number is not used again. Gone with it: `AnswerGuest` and `no_guest`; the six `Guest*` events; the page and the line in Units, Look's words, the All tab's fact; the pause and the held line at their coming and at the reminder; `[v]` to the one who waits; the Help heading *Guests*; the good meals kept for a Thane's supper and the hall's evening with a Thane; what they said at home (`GUEST_REP`, `REP_GUEST_DIED`, the three reputation reasons); the lull a mother bought and the word of the traps she took home; the lesson a maker left; the body kin took home and the lingerer they sat up with; the card's lines of one who stayed; the three quiet-week notes that needed a visitor.
- **The traveller snowed in** (21; T-1693). Gone: § The traveller snowed in and its constants; `AnswerTraveller` and `no_traveller`; the seven `Traveller*` events; the page, the line, the pause at the knock; the guest in every count of days of food and drink (`{guest}` in the lines of drink that runs low, the stock bar's tip, the newcomers' food and the population panel); the tale, the mark on the map and `terrain.hiddenVault()` and `showPlace()` that only they used (03 § Discovery, *Hearsay*); the names of travellers in `names.md`; the word in spring of one who was turned away.
- The alternate wordings of both (`voices-lines.ts`, 348 lines) and what a wording remembered of the last of a kind; the sound `knock` no longer plays for either.

## What was kept, and why

- The midwinter feast, the harvest evening and the Thane's wishes; caravans, merchants, immigrants, raiders and beasts; the hall's own raids (27), with `GUEST_NEEDS`, "sent home with a loaf", `ui.sorties.held_guest` and `kin_guest`: there the hall's dwarf is the guest of somebody else.
- 16's rules for a caravan's people on a line of fire (T-1607: `isGuest`, `GUEST_HOLD_TICKS`, the saved `guestHeld`, `sparesGuests`) and the hunter who holds a shot for a caravan's mule. They were written for caravans and say "guest" of them.
- The "guests" of a feast in 10, 24 and 26, `AMBIENCE_FEAST_GUESTS` and the feast's drawing: they are the hall's own dwarves at table.
- The sound row `knock`: raiders shut in who make an offer still knock.
- `ui.guest.date`, which the harvest page also read, under the name `ui.harvest.date`.
- `buildings.hallDead()`, which the quiet weeks read; `TerrainCore.discover()`, which the test of the ore signs uses.
- The eleven thought rows of visitors (`traveller_tale`, `traveller_same_tale`, `traveller_died`, `guest_at_the_grave`, `guest_took_the_dead`, `guest_robbed_us`, `guest_feast_great`, `guest_feast_poor`, `guest_fought`, `guest_died`, `goblin_said_thanks`) and their lines in `row-order.md`. A thought is saved by its row's number and a row is never removed (`01-architecture/content-pipeline.md` § Saves and content), so they stay as rows that nobody is given: their trigger says so, and a thought of one in an old save fades as any other.

## Old saves

21 § State, *Saves with a visitor*, is the rule. In short: the fields `traveller` and `guests` are read and never written; whoever of them is on the map leaves on the first tick, with no body, no `CreatureDied` and no thought, and a thing of the hall's in their hands lies where they stood; one on the road never arrives; nothing promised is paid. What a visitor had already changed is left as it is: one who stayed is a dwarf, a marked place is known, a body taken home is at rest, a lesson is learned, reputation that moved has moved, and the raid a mother put off stays put off in the raids' schedule (it cannot be told from any other date there).

Tests: `test/unit/immigration/visitors-removed-old-save.test.ts` builds such a save from the old shapes (a traveller by the hearth, a thieving maker on the way out with a piece, a Thane on the road, an evening with a Thane, a lingerer whose kin sat up, the UI's memory of all of them) and plays a season on. Play-test saves that hold a visitor were loaded, played thirty days, saved and loaded again by hand; play-test 60's `s05`, `s13` and `s22`, 61's `s03` and 62's `s23`; nothing of them was left behind.

## Done

- The spec, the catalogs, the content tables, the code, the strings and the tests have no visitor; `docs:check`, `interface:check`, `strings:check` and `content:check` pass.
- A hall that never had a visitor comes out as before: no golden and no world hash changed.
