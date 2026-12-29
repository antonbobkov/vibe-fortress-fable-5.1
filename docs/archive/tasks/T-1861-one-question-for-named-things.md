# T-1861 — One question for all the named things that go along on a raid

**Closed:** 2026-12-29.

**Source:** [play-test 63](../../../reports/audits/2026-12-29-playtest-63.md), finding 5 · **Kind:** chore · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

Before a raid sets out, the game asks for each named thing one of the party bears whether it shall go along. In a hall of Year 10 the Hearthguard bears four: four questions, four times [y], before every raid (save `s05-sp21-after-trade`, Threats, [r], send the Hearthguard and the Stone Axes).

- One question that names them all: "Four named things go along: …. Lost there, they stay there. Send them?" The default stays [n].

**Check:** a unit test with two bearers: one question, both names in it, [y] sends, [n] does not.

## What was done

2026-12-29, branch `t-hearth-helps`. With two or more named things along, the send screen asks once (`c_sortie_artifacts`): "2 named things go along, worth 3,410 ☼: Dawnbiter with Palnir Deepbrook and Gnashpick with Leif Saltbeard. What falls there with its bearer stays there. Let them go along?" The default is No. One alone is asked for as before. The order still names each of them (`artifact:<item id>`), so nothing of 27 changed. Test: `test/unit/sorties/t1653-send.test.ts`.
