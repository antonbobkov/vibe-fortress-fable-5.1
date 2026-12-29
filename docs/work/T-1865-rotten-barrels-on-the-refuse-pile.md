# T-1865 — A refuse stockpile fills up with barrels that hold one rotten mushroom each

**Source:** [faults in the week's code](../../reports/audits/2026-12-29-faults-halls.md) · **Kind:** rule that surprises · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

When all that a barrel holds has rotted, the barrel is carried to the Refuse stockpile, rot and all (13 § Stockpiles, *A stockpile clears what does not belong on it*). In play-test 63's hall all nine tiles of the Refuse stockpile are taken by barrels: in Spring of Year 11 eight held one to five rotten mushrooms and one was empty. 111 days later six still held theirs, since rot goes at a quarter of its speed in a container on a stockpile. The empty ones stay too: no other stockpile has room. So no bone or rotten thing can be put there, and the hall is nine barrels short.

- Rot carried to a Refuse stockpile is tipped out on the tile, and the barrel is free again; or the rot alone is taken out of the barrel, and the barrel stays in the larder.
- Loose rot stinks indoors (miasma) where rot in a barrel does not, so a Refuse stockpile inside would begin to smell: to be said in 13, and perhaps kept to stockpiles under the sky.

**Check:** a unit test: a barrel with one rotten turnip and a one-tile Refuse stockpile; the rot ends on the tile, the barrel is empty and can be fetched.
