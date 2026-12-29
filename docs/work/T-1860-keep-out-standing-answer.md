# T-1860 — A standing answer to "nobody goes there until it is gone"

**Source:** [play-test 63](../../reports/audits/2026-12-29-playtest-63.md), finding 3 · **Kind:** chore · **Severity:** medium · **Size:** S · **Needs:** the owner's word: 18 says on purpose that only the player gives this order, each time anew · **Status:** open

A crawler or a troll comes into a cavern where we work, and the game asks: "[h] Nobody goes there until it is gone." It is a good order. In a hall with three open caverns it came about 18 times in a year, and my answer was the same each time. Where I missed it, two dwarves died alone below (Kolfinna Bronzehall on Autumn 13, Oddny Hawkhall on Winter 20). It does not pause when nobody is below at that moment, so it is easily missed.

- A switch on the cavern's row in Threats: "[h] each time" or "always". With "always" the order is given by itself, and one quiet line says so.
- The default stays as it is, so a new hall learns the danger first.

**Check:** a unit test: with the switch on, a cave monster's coming keeps the cavern empty without a key, and the order ends with the monster.
