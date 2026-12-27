# T-1788 — Sounds for what is new

**Closed:** 2026-12-26.

**Source:** [how the new things sound](../../../reports/audits/2026-12-27-how-the-new-things-sound.md) · **Kind:** feature · **Severity:** low · **Size:** M · **Needs:** nothing · **Status:** open

Dwarf raids and their tales, the lingering and the restless dead, the bone-caller, the mist, artifacts, the beasts, raiders shut in, the pyre, falls in the hall, the feast, the traveller and the duel came in without a sound. The report lists each event, what it had and what it gets.

## Done when

- The few that carry feeling are heard: a party's horn, the knock, the growl from below, bones, the pen of a tale, a fall, a fire, the feast, a ghost; the mist is a hush. At most a dozen new sounds.
- Each has a rest; none is one per creature; nothing in the simulation, no hash and no golden moves.
- Each is rendered and measured beside an old one, and the owner has a page to listen to.

## Decision

- **Twelve sounds**, nine recipes and three loops. Everything else has an existing sound or silence, on purpose (the report's table).
- **A recipe gained two cells**, `Attack` (a slow rise: horns, a breath) and `Steps` (a pitch for each strike: a call of two or three notes). Empty cells leave a sound as it was.
- **A trigger may have several conditions, and `!=`.** Needed for what must not sound: no horn for a thief, no bell for a merchant.
- **How a party came home** is read from the event (`home` against `sent`) as a field `came` that only the sounds know; the event is as it was.
- **Those who died abroad have the thin horn and not the bell as well**: two signals at once say less than one.
- **Things with a place are ambience, not world sounds.** 26 had the waterfall down as a world sound with a loop. As a layer of the bed it is read twice a second, follows the Ambience volume and fades by itself. The price: with Ambience off a fall, a fire and the feast are silent.
- **One loudest source of each kind**, so a hall of falls is no louder than one, and the reading does not grow with the hall: at most 128 tiles, 8 guests and the 4 dead that may linger.
- **The mist has no sound.** The hush is the sound.
- **The feast is heard through four levels of stone** from the seats of its first eight guests. An evening is 20 seconds at normal speed, so its last three hours die away in 7.
- **The fade at the end of long sounds** (the bell, the horns, the alarm) mends a click that measuring found.
- `dwarves.feasting()` is a new reader; the simulation does not use it.
- **Guests at the door** (28) knock as the traveller does, a Thane's rider too, and the evening held for a Thane is heard as midwinter's is.
