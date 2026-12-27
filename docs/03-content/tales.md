# Tales

**Owner:** content (`strings`) · **Depends on:** [`../02-systems/27-sorties.md`](../02-systems/27-sorties.md) § The tale

The wordings of the tale of a raid. A tale is six to ten short lines, told in the past, as one tells it in the hall. [27](../02-systems/27-sorties.md) § The tale says which lines a tale has and which of these wordings each takes. Every wording of a beat must be true whenever the beat is: it may say it dryly, and may not add what did not happen.

The export writes each to `strings.json` as `tale.<beat>.<number>`, numbered from 1 in the order they stand here. A new wording goes at the end of its beat; the tales already told keep their words, for a tale is saved as text.

A name in braces is filled in. `{who}`, `{by}` and `{friend}` are dwarves, by the full name the first time and by the first name after that. `{n}` is a number in words. `{foe}` and `{foes}` are the beasts by the last word of their kind once they have been named, `{a_foe}` one of them ("a crawler", and "the bear" where there was one). `{list}` is dwarves. A capital letter writes the same with a capital.

## Beats

| beat | when |
|---|---|
| `road` | Who went, and how far. |
| `brought` | Before a lost raid's tale: how the hall can know it. |
| `along.one` | One animal went. |
| `along.many` | More animals went. |
| `hand.medic` | A medic among the hands. |
| `hand.miner` | A miner among the hands. |
| `hand.handler` | A handler among the hands. |
| `first` | What the order names first. |
| `in.asleep.many` | They go in, and all who hold the place sleep. |
| `in.asleep.one` | the same, of one |
| `in.awake.many` | They go in, and not all sleep. |
| `in.awake.one` | the same, of one |
| `in.steal.many` | A sneak goes in to where they sleep. On those who are up at that hour (the restless dead) it is `in.awake`, and nothing is said of being found out. |
| `in.steal.one` | the same, of one |
| `in.nobody` | They go in, and nobody holds the place: it was emptied before, or its beast is out. |
| `in.wary.many` | A sneak goes into a camp that knows us, where nobody sleeps. |
| `in.wary.one` | the same, of one |
| `among.one` | One of another kind is with them. |
| `among.many` | the same, of more |
| `woke.metal` | The first to wake heard metal. {piece} is what the dwarf wore: "mail shirt", "shield", "helm". |
| `woke.step` | The first to wake heard a dwarf without metal. |
| `woke.noise` | The first to wake heard the fight. |
| `woke.near` | The first to wake, nobody knows by what. |
| `woke.struck` | The first to wake was struck asleep. |
| `found.many` | A sneak is found out by more than one. |
| `found.one` | A sneak is found out. |
| `all_up` | All of them are up. |
| `quiet.many` | A sneak nobody heard. |
| `quiet.one` | the same, of one |
| `unseen.many` | A sneak in a camp where nobody slept, and nobody saw it. |
| `unseen.one` | the same, of one |
| `blood.ours` | The first blood, drawn by one of the party. |
| `blood.theirs` | The first blood, one of the party's. |
| `down.by` | One of the party falls and lives. |
| `down.other` | The same, by nobody that is known. |
| `down.astray` | One of the party falls to a comrade's stray shot. |
| `down.after` | One of the party falls when the fight is over. |
| `down.more` | The others who fell and lived. |
| `died.by` | One of the party dies by a blow. |
| `died.astray` | One of the party is killed by a comrade's stray shot. |
| `died.bled` | One of the party bleeds to death. |
| `died.brought` | The same, and it is known what brought the dwarf down. |
| `died.other` | One of the party dies some other way. |
| `died.friend` | The dead dwarf's friend came home. |
| `died.wed` | The dead dwarf's husband or wife was along and came home. |
| `died.more` | The others who died. |
| `deeds.many` | Who killed most. |
| `deeds.both` | One of them killed both. |
| `deeds.all` | One of them killed all. |
| `deeds.fell` | Who killed most, and died there. It stands after the death. |
| `last.many` | The last blow. |
| `last.one` | the same, of one |
| `held` | Nobody stands against them, and no one blow ended it. |
| `bound.one` | A medic binds a comrade on the spot. |
| `bound.many` | the same, of more |
| `carried` | One who could not walk came home on a comrade's back. |
| `carried.friend` | The same, and they are friends. |
| `carried.wed` | The same, and they are married. |
| `turned.many` | They turn back, as the order said. |
| `turned.one` | the same, of one |
| `owed.paid` | The place had dead of ours to answer for, and all who held it fell. |
| `owed.one` | the same, where there was only one to fall |
| `owed.still` | It had, and they did not all fall. |
| `owed.empty` | It had, and nobody was there. |
| `turned.time` | They turn back because it is late. |
| `left.no_arms` | Somebody living was left: nobody could carry him. |
| `left.beset` | Somebody living was left with the foe over him. |
| `left.time` | Somebody living was left when the day was over. |
| `taken.one` | A people keeps one of the party in its cage. |
| `taken.many` | the same, of more |
| `out.ours` | One or more of the hall's, held there since an earlier raid, are let out and come home. |
| `out.both` | the same, and others who are not of the hall with them |
| `out.house` | One or more of the hall's are fetched out of a settlement's sleeping house. |
| `out.stranger` | Somebody who is not of the hall is let out. |
| `out.strangers` | the same, of more |
| `loose.one` | A people bound one of the party and dragged him off, and lost him again with the fight. |
| `loose.many` | the same, of more |
| `bodies` | The dead who came home. |
| `unburied` | The dead who did not. |
| `unhurt` | Nobody of the party has a wound. |
| `took.some` | What they took. |
| `took.ours` | What they brought away of the hall's own things that lay there. |
| `took.none` | They took nothing. |
| `rest` | What a party that won had to leave, its arms full: the hall's own things, and goods worth 60 ☼ or more. |
| `home.all` | Everybody came home. |
| `home.some` | Some did. |
| `home.one` | One did. |
| `home.none` | Nobody did. |
| `home.called` | After who came home: they were called in from the hills, with a foe about. |
| `empty` | Nobody held the place. |
| `hall.lived` | Of an old hall, after the road: who dug it. |
| `hall.ours` | The same of a hall that was the player's own, in an earlier game. |
| `hall.fell_dead` | How it fell, where its own dead hold it. |
| `hall.fell_deep` | How it fell, where the deep came into it. |
| `hall.page` | Its vault is open, and the last page of its book is read. |
| `in.still` | They go in, and nobody is up: all who hold the place are yet to rise. |
| `trap` | One of the party springs an old trap. |
| `trap_seen` | One of them sees an old trap in time. |
| `dug.vault` | They are through the fall of stone before the vault. |
| `dug.mound.one` | They opened one mound. |
| `dug.mound.many` | the same, of more |
| `rose.dusk` | The dead of an old hall get up, at dusk. |
| `rose.mound` | The first of the mounds' dead rises, when its mound is opened. |
| `laid` | The sun lays the dead down again. |
| `ran` | Found out at a mound or a lair, they run with what they hold. |
| `at_home.<beast>` | A great beast does what it does only on its own ground, the first time it does (27 § The fight, *At home*). |
| `at_home.roof`, `at_home.barrow_wight` | The first stones that a fight brings down from a cave's roof; the first cold of a mound's dead (27 § The fight, *What the place has for them*). |
| `in.yard.many`, `in.yard.one` | They come to a settlement by day, by how many guard it. |
| `in.yard_steal.many`, `in.yard_steal.one` | They come to one by night, to steal. |
| `in.yard_wary.many`, `in.yard_wary.one` | The same, where they have been before and nobody sleeps. |
| `folk.hillfolk` | The alarm at a Hillfolk steading: what those do who do not fight. |
| `folk.wildwood` | The same at a Wildwood grove. |
| `folk.quiet` | A sneak that no settlement heard. |
| `led` | Animals of a settlement come along. |
| `shame` | They have goods of a settlement, and go home. |
| `kept.one` | A trading people keeps one of the party, and has no cage. |
| `kept.many` | the same, of more |
| `in.wall.day` | They come to the wall of a hold. {n} is all of its people. |
| `in.wall.night` | The same, of a sneak. |
| `in.wall.wary` | The same, of a sneak on a hold that knows us, where nobody sleeps. |
| `keg_up` | Of a hold: {by} fell with the keg, and {who} took it on. |
| `gate.powder_keg` | {who} set the keg that opened the gate. |
| `gate.burst_rune` | The same, of a burst rune. |
| `gate.axes` | They cut through the gate, {who} first among them. |
| `gate.under.one` | One goblin stood under it as it went up, or fell with the walk. |
| `gate.under.many` | the same, of more |
| `gate.stood` | They were never through the gate. |
| `over` | They are over the wall by their ropes, {who} the first. |
| `pen` | The trollkin are let out. |
| `walk` | No archer is left on the walk of the wall. |
| `captain.one` | {who} killed one of its captains. |
| `captain.one.bled` | One of them bled to death. |
| `captain.last` | {who} killed the only one, or both are dead and this was the last. |
| `captain.last.bled` | The same, and he bled to death. |
| `captain.ran` | No captain died, and one was the first to run. |
| `captain.had` | What a captain had with a name comes home. |
| `captain.has` | It does not. |

## Wordings

| beat | wording |
|---|---|
| `road` | {N} went to {place}, {days} to the {way}. |
| `road` | {Place} lies {days} to the {way}. {N} went there. |
| `road` | {N} set out {way} in {season}, {days} on the road to {place}. |
| `road` | It was {days} {way} to {place}, and {n} walked it. |
| `road` | In {season} {n} took the road {way} to {place}. It is {days} long. |
| `road` | The road to {place} goes {way}. It took {n} of them {days}. |
| `brought` | Nobody came home to tell this. A trader's boy had it from the road. |
| `brought` | A trader's boy brought this tale. None of ours could. |
| `brought` | This is pieced together. Nobody came home to tell it. |
| `along.one` | {Beasts} went too. Nobody had asked it. |
| `along.one` | With them went {beasts}, who knew no better. |
| `along.one` | {Beasts} came along and kept its own counsel. |
| `along.many` | {Beasts} went too. Nobody had asked them. |
| `along.many` | With them went {beasts}, who knew no better. |
| `along.many` | {Beasts} came along and kept their own counsel. |
| `hand.medic` | {who} went with them to bind what would need binding. |
| `hand.medic` | {who} went too, who knows wounds. |
| `hand.medic` | {who} went along, in case. There is always a case. |
| `hand.miner` | {who} went with them to get at what the rock held. |
| `hand.miner` | {who} went too, who knows rock. |
| `hand.miner` | {who} went along for the sake of the rock. |
| `hand.handler` | {who} went with them to bring back what could walk. |
| `hand.handler` | {who} went too, who knows beasts. |
| `first` | They were to look for {goods} first. |
| `first` | {Goods} first, was the word. |
| `first` | What was wanted most was {goods}. |
| `in.asleep.many` | They went in {hour}. {N} {foes} lay asleep. |
| `in.asleep.many` | {Hour} they went down. {N} {foes} were asleep in there. |
| `in.asleep.many` | {N} {foes} were sleeping when they went in {hour}. |
| `in.asleep.many` | They were in {hour}, and {n} {foes} slept on. |
| `in.asleep.one` | They went in {hour}. {A_foe} lay asleep. |
| `in.asleep.one` | {Hour} they went down. {A_foe} was asleep in there. |
| `in.asleep.one` | {A_foe} was sleeping when they went in {hour}. |
| `in.awake.many` | They went in {hour}. {N} {foes} held the place. |
| `in.awake.many` | {Hour} they went down. {N} {foes} were in there, and not asleep. |
| `in.awake.many` | {N} {foes} held the place, and they were up. |
| `in.awake.many` | They went in {hour}, and {n} {foes} were up already. |
| `in.awake.one` | They went in {hour}. {A_foe} was up already. |
| `in.awake.one` | {Hour} they went down. {A_foe} was in there, wide awake. |
| `in.awake.one` | {A_foe} held the place, and it was not asleep. |
| `awake.dead` | Nobody had woken them: the dead do not sleep at night. |
| `awake.dead` | They had hoped for sleepers, but the dead lie down by day. |
| `awake.other` | They had hoped for sleepers. What lives there does not sleep. |
| `awake.other` | Nobody had woken them: they do not sleep. |
| `in.steal.many` | {N} {foes} slept. They went in {hour} to steal, not to strike. |
| `in.steal.many` | {Hour} they crept in. {N} {foes} lay asleep. |
| `in.steal.many` | Quiet was the word. {N} {foes} slept, and they crept in {hour}. |
| `in.steal.many` | They crept in {hour}, to where {n} {foes} slept. |
| `in.steal.one` | {A_foe} slept. They went in {hour} to steal, not to strike. |
| `in.steal.one` | {Hour} they crept in. {A_foe} lay asleep. |
| `in.steal.one` | Quiet was the word. {A_foe} slept, and they crept in {hour}. |
| `in.wary.many` | {Hour} they crept in. {N} {foes} were up, and on their guard. |
| `in.wary.many` | They crept in {hour}. They are known there, and none of the {n} {foes} slept. |
| `in.wary.many` | {N} {foes} sat up in there. They crept in {hour} all the same. |
| `in.wary.one` | {Hour} they crept in. {A_foe} was up, and on its guard. |
| `in.wary.one` | They crept in {hour}. {A_foe} sat up in there, and knew of them. |
| `among.one` | With them was {others}. |
| `among.one` | And there was {others} among them. |
| `among.one` | {Others} kept them company. |
| `among.many` | With them were {others}. |
| `among.many` | And there were {others} among them. |
| `among.many` | {Others} kept them company. |
| `woke.metal` | {who}'s {piece} rang, and {a_foe} woke. |
| `woke.metal` | {A_foe} woke. It had heard {who}'s {piece}. |
| `woke.metal` | {who}'s {piece} is not a quiet one. {A_foe} woke. |
| `woke.metal` | {A_foe} lifted its head at {who}'s {piece}. |
| `woke.step` | {A_foe} woke at {who}'s step. |
| `woke.step` | {A_foe} woke. It had heard {who}. |
| `woke.step` | {who} wore no mail, and {a_foe} woke all the same. |
| `woke.noise` | The noise woke {a_foe}. |
| `woke.noise` | {A_foe} woke with the din all round it. |
| `woke.near` | {A_foe} woke, and {who} was the nearest to it. |
| `woke.near` | {A_foe} woke. {who} stood nearest. |
| `woke.struck` | {who} struck {a_foe} before it was awake. |
| `woke.struck` | {A_foe} woke to {who}'s first blow. |
| `found.many` | That woke the others, and there was an end of the quiet. |
| `found.many` | Then they were all awake, and the quiet was over. |
| `found.many` | It told the rest. Quiet was no use after that. |
| `found.one` | That was the end of the quiet. |
| `found.one` | So much for quiet. |
| `found.one` | Quiet was no use after that. |
| `all_up` | Soon {n} {foes} were up. |
| `all_up` | Then they were all up, {n} of them. |
| `all_up` | {N} {foes} were on their feet before long. |
| `quiet.many` | No {foe} woke. |
| `quiet.many` | {N} {foes} slept through all of it. |
| `quiet.many` | Nothing woke, and no blow was struck. |
| `quiet.one` | The {foe} never woke. |
| `quiet.one` | The {foe} slept through all of it. |
| `quiet.one` | No blow was struck. The {foe} slept. |
| `unseen.many` | {N} {foes} were awake, and not one of them saw a thing. |
| `unseen.many` | No {foe} saw them, for all their watching. |
| `unseen.one` | The {foe} was awake, and saw nothing. |
| `unseen.one` | The {foe} never saw them, for all its watching. |
| `blood.ours` | {who} drew the first blood. |
| `blood.ours` | The first blow that told was {who}'s. |
| `blood.ours` | {who} got in the first blow. |
| `blood.theirs` | The first blood was {who}'s own. |
| `blood.theirs` | {who} was the first to bleed. |
| `blood.theirs` | {A_foe} drew the first blood. It was {who}'s. |
| `down.by` | {A_foe} had {who} down. |
| `down.by` | {who} went down under {a_foe}. |
| `down.by` | Then {who} was down. {A_foe} had seen to it. |
| `down.by` | {A_foe} brought {who} down. |
| `down.other` | {who} went down. |
| `down.other` | Then {who} was down. |
| `down.other` | {who} could stand no longer. |
| `down.astray` | {by} shot wide, and {who} went down. |
| `down.astray` | {who} went down to a stray shot. It was {by}'s. |
| `down.after` | {who} stood until it was over, and then went down. |
| `down.after` | It was over before {who} fell. |
| `down.more` | {list} went down too. |
| `down.more` | Then it was {list} who went down. |
| `down.more` | After that {list} went down. |
| `died.by` | {A_foe} killed {who}. |
| `died.by` | {who} died there. It was {a_foe}. |
| `died.by` | {A_foe} was the death of {who}. |
| `died.by` | Then {a_foe} killed {who}. |
| `died.astray` | A stray shot killed {who}. It was {by}'s. |
| `died.astray` | {by} shot wide, and it killed {who}. |
| `died.brought` | {A_foe} brought {who} down, and {he} bled to death. |
| `died.brought` | {who} went down under {a_foe}, and nobody could stop the blood. |
| `died.brought` | {who} went down. It was {a_foe}, and the blood would not stop. |
| `died.bled` | {who} bled to death there. |
| `died.bled` | {who} went down and bled to death. |
| `died.bled` | {who} bled, and nobody could stop it in time. |
| `died.other` | {who} died there. |
| `died.other` | There {who} died. |
| `died.friend` | {who} died there. {friend} had been {his} friend. |
| `died.friend` | {who} died, and {friend} had lost a friend. |
| `died.wed` | {who} died there, and {friend} was married to {him}. |
| `died.wed` | {who} died. {friend} had married {him}, and was there. |
| `died.more` | {list} died there too. |
| `died.more` | And {list} died there as well. |
| `died.more` | {list} died after that. |
| `deeds.many` | {who} killed {n} of them. |
| `deeds.many` | {N} of the {foes} were {who}'s work. |
| `deeds.many` | {who} killed {n} before it was over. |
| `deeds.many` | {N} fell to {who} alone. |
| `deeds.both` | {who} killed both of them. |
| `deeds.both` | Both were {who}'s work. |
| `deeds.all` | {who} killed every one of them. |
| `deeds.all` | All {n} were {who}'s work. |
| `deeds.fell` | {who} had killed {n} of them first. |
| `deeds.fell` | {N} of the {foes} fell to {who} first. |
| `deeds.fell` | {N} of them were {who}'s work by then. |
| `last.many` | The last {foe} fell to {who}. |
| `last.many` | {who} killed the last of them. |
| `last.many` | It was {who} who struck down the last {foe}. |
| `last.many` | {who} made an end of the last {foe}, and it was quiet. |
| `last.one` | {who} killed the {foe}. |
| `last.one` | The {foe} fell to {who}. |
| `last.one` | {who} made an end of the {foe}, and it was quiet. |
| `held` | Then no {foe} was left standing. |
| `held` | After that nothing stood against them. |
| `bound.one` | {by} bound {who}'s wounds. |
| `bound.one` | {by} saw to {who}'s wounds there and then. |
| `bound.one` | {who} bled, and {by} stopped it. |
| `bound.many` | {by} bound the wounds of {list}. |
| `bound.many` | {by} had {n} to bandage, and bandaged them. |
| `bound.many` | {by} went from one to the next: {list}. |
| `carried` | {by} took {who} up and carried {him}. |
| `carried` | {by} carried {who} out. |
| `carried` | {who} came out on {by}'s back. |
| `carried.friend` | {by} carried {who} out. They are friends. |
| `carried.friend` | It was {by} who carried {who}. They are friends. |
| `carried.wed` | {by} carried {who} out. They are married. |
| `carried.wed` | {who} came out on {by}'s back. They are married. |
| `turned.many` | With {n} down, they turned for home. |
| `turned.many` | {N} were down. They turned back. |
| `turned.many` | That was {n} down, and they gave it up. |
| `owed.paid` | Whoever killed {list} was one of the {n}. They did not ask which. |
| `owed.paid` | This was for {list}. Nobody made a speech. |
| `owed.one` | That one had killed {list}. There will be no others. |
| `owed.one` | This was for {list}. |
| `owed.still` | They had gone for {list}. That is still not paid for. |
| `owed.still` | Whoever killed {list} may be there yet. |
| `owed.empty` | Whoever killed {list} was not at home. |
| `owed.empty` | They had gone for {list}. There was nobody to say it to. |
| `turned.one` | With one down, they turned for home. |
| `turned.one` | One was down, and they turned back, as they had been told. |
| `turned.time` | It had gone on too long. They turned for home. |
| `turned.time` | The day was going, and they turned back. |
| `left.no_arms` | There was nobody left to carry {list}. |
| `left.no_arms` | They had to leave {list}. Every arm was full. |
| `left.beset` | Nobody could get to {list}. |
| `left.beset` | They tried for {list}, and could not get there. |
| `left.time` | The day ran out, and they had to leave {list}. |
| `taken.one` | {list} is alive, and in their cage. |
| `taken.one` | The {foes} have {list}, alive. |
| `taken.one` | They bound {list} and kept {him}. |
| `taken.many` | {list} are alive, and in their cage. |
| `taken.many` | The {foes} have {list}, alive. |
| `out.ours` | The cage was opened, and {list} came out. |
| `out.ours` | They found {list} in the cage, thin and alive. |
| `out.stranger` | There was {stranger} in the cage. They opened it. |
| `out.stranger` | Out of the cage came {stranger}. |
| `out.both` | The cage was opened, and {list} came out, and {strangers} with them. |
| `out.both` | They found {list} in the cage, thin and alive, and {strangers} besides. |
| `out.house` | They fetched {list} out of the sleeping house. |
| `out.house` | {list} came out of the sleeping house, and home with them. |
| `out.strangers` | They opened the cage. Out of it came {strangers}. |
| `out.strangers` | Shut in the cage were {strangers}. They opened it. |
| `loose.one` | The {foes} bound {list} and dragged {him} off. They did not get to keep {him}. |
| `loose.one` | {list} was bound and dragged off. Then nobody was left to hold the rope. |
| `loose.many` | The {foes} bound {list} and dragged them off. They did not get to keep them. |
| `loose.many` | {list} were bound and dragged off. Then nobody was left to hold the ropes. |
| `bodies` | They carried {list} home to be buried. |
| `bodies` | They brought {list} home, to lie among us. |
| `unburied` | Nobody could bring {list} home. |
| `unburied` | They had to leave {list} where the fight was. |
| `unhurt` | There was not a scratch on any of them. |
| `unhurt` | Nobody was hurt. |
| `unhurt` | And nobody had so much as a scratch. |
| `took.some` | They took {goods}. |
| `took.some` | They came away with {goods}. |
| `took.some` | {Goods} came home with them. |
| `took.some` | For their trouble they had {goods}. |
| `took.ours` | They came away with {goods}. |
| `took.ours` | {Goods} came home. |
| `took.ours` | They have {goods} back. |
| `took.none` | They brought nothing back. |
| `took.none` | They came away with nothing. |
| `took.none` | There was nothing to show for it. |
| `rest` | Their arms were full. {Goods} stayed there. |
| `rest` | They left {goods}: nobody had a hand free. |
| `rest` | They could not carry all of it. {Goods} stayed behind. |
| `home.all` | All {n} came home. |
| `home.all` | {N} went, and {n} came home. |
| `home.all` | Nobody was missing at the gate. |
| `home.all` | All {n} of them came home again. |
| `home.some` | {Of} went. {N} came home. |
| `home.some` | Of the {of}, {n} came home. |
| `home.some` | {N} of the {of} came home. |
| `home.one` | Of the {of}, only {who} came home. |
| `home.one` | {who} came home alone. |
| `home.none` | Nobody came home. |
| `home.none` | Not one of the {of} came home. |
| `home.called` | There was a foe about at home. They did not wait in the hills for it to go. |
| `home.called` | They were in the hills, with a foe between them and the door. We called, and they came. |
| `home.called` | They were not done yet: there was a foe at home, and we called them in. |
| `in.nobody` | Nobody was there to stop them. |
| `in.nobody` | They went in with their weapons ready, and nobody was at home. |
| `in.nobody` | The place stood open, and nobody was in it. |
| `empty` | The place stood empty. |
| `empty` | They found it cold and empty. |
| `empty` | There was nobody there, and nothing to take. |
| `hall.lived` | {founder} dug it, with {n} others. It stood {years} years. |
| `hall.lived` | It was {founder}'s hall. {n} lived in it, and it stood {years} years. |
| `hall.lived` | {founder} came there with {n} dwarves and one mule. The hall stood {years} years. The mule did not. |
| `hall.lived` | {n} dwarves lived there once, and {founder} was their Thane. That was so for {years} years. |
| `hall.lived` | {founder} meant to stay one winter. The hall stood {years} years. |
| `hall.ours` | It was ours once. It fell in its year {year}. |
| `hall.ours` | We dug it ourselves, and lost it in year {year}. The stairs are where we left them. |
| `hall.ours` | That was our own hall, until year {year}. Nobody had been back. |
| `hall.fell_dead` | One winter they barred the doors from within. Nobody unbarred them. |
| `hall.fell_dead` | A siege sat before it until spring, and went home. The hall had starved by midwinter. |
| `hall.fell_dead` | A sickness came with the salt. The last one alive shut the doors. |
| `hall.fell_dead` | The well went bad. They were too proud to say so. |
| `hall.fell_dead` | They ran out of ale in autumn, and of tempers by winter. |
| `hall.fell_deep` | They dug one level too far. It is still open. |
| `hall.fell_deep` | They dug into the dark below, and the dark came up. |
| `hall.fell_deep` | One night the hearth went out, and something was in the hall with them. |
| `hall.fell_deep` | They heard knocking under the floor, and knocked back. |
| `hall.fell_deep` | The miners broke into a cavern on a feast day. Nobody was on watch. |
| `hall.page` | There was a book in the vault. The last page says: "The ale is gone. We shall manage." |
| `hall.page` | There was a book in the vault. The last page says: "Counted the stores. Counted them again." |
| `hall.page` | There was a book in the vault. The last page says: "{founder} says that it is only the wind." |
| `hall.page` | There was a book in the vault. The last page says: "Somebody is knocking. We are all in here." |
| `hall.page` | There was a book in the vault. The last page says: "Finished the good socks today. Nobody has noticed." |
| `hall.page` | There was a book in the vault. The last page says: "To whoever reads this: the third stair is loose." |
| `hall.page` | There was a book in the vault. The last page says: "Mended the lamp. We can see it better now. I wish we could not." |
| `hall.page` | There was a book in the vault. The last page is a list of who owes whom a mug. |
| `in.still` | They went in {hour}. Nothing stirred. |
| `in.still` | {Hour} they went in. It was as still as it looked. |
| `in.still` | {Hour} they were in. Nobody was up. |
| `trap` | {who} stepped where nobody had stepped for years, and an old {what} went off. |
| `trap` | There was an old {what} still set. {who} found it with a foot. |
| `trap` | An old {what} still worked. {who} can say so. |
| `trap_seen` | {who} saw an old {what} in time, and took it apart. |
| `trap_seen` | There was an old {what} still set. {who} saw it first. |
| `trap_seen` | {who} held up a hand before an old {what}, and took it to pieces. |
| `dug.vault` | They dug through the fall, and the vault lay open. |
| `dug.vault` | Behind the fallen stone was the vault. |
| `dug.vault` | They cleared the stone away. Nobody had seen that vault since. |
| `dug.mound.one` | They opened one mound. |
| `dug.mound.one` | They dug into one of the mounds. |
| `dug.mound.many` | They opened {n} of the mounds. |
| `dug.mound.many` | They dug into {n} mounds, one after the other. |
| `rose.dusk` | At dusk the dead got up, {n} of them. |
| `rose.dusk` | The light went, and {n} dead stood up where they had lain. |
| `rose.dusk` | They stayed until dusk. So did the dead, and then {n} of them got up. |
| `rose.mound` | {A_foe} sat up in its mound, and wanted to know. |
| `rose.mound` | The mound was not empty. {A_foe} got up in it. |
| `rose.mound` | {A_foe} rose, with its hand out for what was its own. |
| `laid` | The sun came up, and what was still standing lay down again. |
| `laid` | At sunrise the dead lay down where they stood. |
| `ran` | They ran for it, with what they had in their arms. |
| `ran` | Then they ran. Nobody dropped anything. |
| `ran` | They did not stay to argue. They ran. |
| `at_home.hill_giant` | It swung its club all the way round. It did not need to aim. |
| `at_home.hill_giant` | The giant swept its club about it like a scythe. |
| `at_home.hoard_drake` | It breathed down the passage. There is not much room in a passage. |
| `at_home.hoard_drake` | It filled the passage with fire. Those with shields were glad of them. |
| `at_home.iron_boar` | It put its head down and went through the first rank. |
| `at_home.iron_boar` | It came at them at a run, and the first rank went over like skittles. |
| `at_home.roc` | It beat its wings, and they could hardly keep their feet. |
| `at_home.roc` | It opened its wings, and the wind of them knocked the party about. |
| `at_home.old_root` | Its roots came up out of the ground all round them and held them by the boots. |
| `at_home.old_root` | The ground there is all roots, and all of them are its own. |
| `at_home.rime_wyrm` | It breathed frost along the passage. Beards cracked. |
| `at_home.rime_wyrm` | It breathed on them, and their boots froze to the floor. |
| `at_home.dawn_troll` | It roared, and stones came down from the roof. |
| `at_home.dawn_troll` | It roared until the roof began to fall in. |
| `at_home.black_hound` | They howled. It is worse from close by. |
| `at_home.black_hound` | The hounds howled, and every hair stood up. |
| `at_home.roof` | The noise brought part of the roof down. It took no side. |
| `at_home.roof` | Stones came down on them from the roof. A cave does not like shouting. |
| `at_home.barrow_wight` | The dead have cold hands. It goes through mail as if it were lace. |
| `at_home.barrow_wight` | Whoever stood next to it could not feel his fingers for an hour. |
| `in.yard.many` | They came to the gate {hour}. {N} {foes} stood in the yard. |
| `in.yard.many` | They came in by the gate {hour}. {N} {foes} had been expecting a wagon. |
| `in.yard.many` | {Hour} they were at the gate. {N} {foes} asked what we were selling. |
| `in.yard.one` | They came to the gate {hour}. {A_foe} stood in the yard, and no others. |
| `in.yard_steal.many` | They went in by the wicket {hour}. {N} {foes} lay asleep. Nobody there locks it. |
| `in.yard_steal.many` | {Hour} they came over the grass on their toes. {N} {foes} slept. |
| `in.yard_steal.many` | {N} {foes} slept. {Hour} the wicket was opened from outside. |
| `in.yard_steal.one` | They went in by the wicket {hour}. {A_foe} lay asleep. |
| `in.yard_wary.many` | They went in by the wicket {hour}. {N} {foes} were up, and knew whom to look for. |
| `in.yard_wary.many` | {Hour} they came over the grass on their toes. They are known there, and none of the {n} {foes} slept. |
| `in.yard_wary.one` | They went in by the wicket {hour}. {A_foe} sat up in there, and knew of them. |
| `folk.hillfolk` | The rest of the Hillfolk had barred the longhouse, and watched through the shutters. |
| `folk.hillfolk` | Behind the longhouse door somebody was counting the children. They were all there. |
| `folk.hillfolk` | The longhouse was barred. Through the door a voice said that we ought to be ashamed. |
| `folk.wildwood` | The rest of the Wildwood shut their doors and sang until it was over. The song was about us. |
| `folk.wildwood` | The folk of the trees shut themselves in, and looked down through the leaves. Nobody threw anything. |
| `folk.quiet` | Those in the longhouse slept on, and thought well of everybody. |
| `folk.quiet` | They wiped their boots at the door. Nobody woke. |
| `led` | {Beasts} came along without any fuss. Nobody had told them. |
| `led` | {Beasts} walked out at the gate behind them, as if it were market day. |
| `led` | {Beasts} followed, and looked back only once. |
| `shame` | They shut the gate behind them. It seemed the least they could do. |
| `shame` | Nobody sang on the road home. |
| `shame` | On the road home nobody could say who had first thought of it. |
| `kept.one` | The {foes} have {list}. They have given {him} soup, and they are very disappointed. |
| `kept.one` | {list} is in their barn, with a blanket and a good deal to think about. |
| `kept.many` | The {foes} have {list}. They have given them soup, and they are very disappointed. |
| `kept.many` | {list} are in their barn, with blankets and a good deal to think about. |
| `in.wall.day` | They stood before the wall {hour}. {N} {foes} were behind it. |
| `in.wall.day` | The hold has a wall, and {n} {foes} were behind it. They came to it {hour}. |
| `in.wall.day` | {Hour} they came out of the trees before the wall. It had {n} {foes} behind it, and all of them were shouting. |
| `in.wall.night` | {Hour} they lay in the grass below the wall. {N} {foes} were behind it, and most of them slept. |
| `in.wall.night` | The hold has a wall. They came to the back of it {hour}, where nobody was looking. |
| `in.wall.wary` | {Hour} they lay in the grass below the wall. {N} {foes} were behind it, and none of them slept. |
| `keg_up` | {by} fell with the keg. {who} picked it up and went on. |
| `keg_up` | {by} did not get as far as the gate. {who} took the keg the rest of the way. |
| `gate.powder_keg` | {who} ran to the gate with the keg, and ran back a good deal faster. The gate went up. |
| `gate.powder_keg` | {who} set the keg against the gate and lit it. Then there was no gate. |
| `gate.powder_keg` | {who} had the keg. It was a good gate. It is all over the yard now. |
| `gate.burst_rune` | {who} put the rune against the gate and ran. The gate went up in blue fire. |
| `gate.burst_rune` | {who} set the burst rune. The gate was there, and then it was not. |
| `gate.axes` | They cut through the gate, with arrows coming down on them all the while. {who} was the first through. |
| `gate.axes` | It is ironwood, that gate. {who} and the others hewed at it until it fell. |
| `gate.axes` | They had no powder, so they used axes. {who} said that the gate had it coming. |
| `gate.under.one` | One of them had been leaning on it. |
| `gate.under.one` | One of them had stood too near to it. |
| `gate.under.many` | {N} of them had been standing too near to it. |
| `gate.under.many` | {N} of them went up with it. |
| `gate.stood` | The gate held. They never saw the inside of it. |
| `gate.stood` | They did not get through the gate. |
| `over` | {who} went up the rope first. Then they were all over the wall. |
| `over` | They threw their ropes, and {who} was first over the wall. |
| `pen` | Somebody in there let the {beasts} out of their pen. |
| `pen` | Then the goblins opened the pen, and out came the {beasts}. |
| `walk` | They cleared the walk on top of the wall. No more arrows came. |
| `walk` | They went up on the wall after the archers, and that was the end of the arrows. |
| `captain.one` | {who} killed one of their captains. |
| `captain.one` | One of their captains came at {who}. It was his last idea. |
| `captain.one.bled` | One of their captains was dead by then. |
| `captain.one.bled` | One of their captains bled to death where he stood shouting. |
| `captain.last` | {who} killed their captain, and there was no other. |
| `captain.last` | Their captain fell to {who}. Nobody told the rest what to do after that. |
| `captain.last.bled` | Their captain was dead by then. |
| `captain.last.bled` | Their captain gave orders for as long as he had blood for it. |
| `captain.ran` | Their captain was the first out of the little door at the back. |
| `captain.ran` | Their captain left by a small door in the north. He had told nobody about it. |
| `captain.had` | Their captain had had {thing}. It is in the hall now. |
| `captain.had` | They brought home {thing}, which their captain needs no more. |
| `captain.has` | Their captain still has {thing}. |
| `captain.has` | {Thing} is still with their captain. |

## Words

What fills the braces.

| word | text |
|---|---|
| `hour.day` | at sunrise |
| `hour.night` | after dark |
| `day` | a day |
| `days` | {n} days |
| `way.n` | north |
| `way.ne` | north-east |
| `way.e` | east |
| `way.se` | south-east |
| `way.s` | south |
| `way.sw` | south-west |
| `way.w` | west |
| `way.nw` | north-west |
| `season.spring` | spring |
| `season.summer` | summer |
| `season.autumn` | autumn |
| `season.winter` | winter |
| `he.0` | he |
| `he.1` | she |
| `him.0` | him |
| `him.1` | her |
| `his.0` | his |
| `his.1` | her |
| `and` | {rest} and {last} |
| `a` | a {noun} |
| `an` | an {noun} |
| `the` | the {noun} |
| `numbers` | one, two, three, four, five, six, seven, eight, nine, ten, eleven, twelve, thirteen, fourteen, fifteen, sixteen, seventeen, eighteen, nineteen, twenty |
| `called` | {noun} called {name} |
| `our` | our {noun} |
| `stolen` | stolen goods |
| `body_of` | the body of {whose} |
| `bolt.one` | bolt of {cloth} |
| `bolt.many` | bolts of {cloth} |
| `more_ours` | more that is ours |
| `more_dead` | {n} more |
| `foe.restless_dead` | dead one |
| `foes.restless_dead` | dead |
| `guard` | guard |
| `guards` | guards |
| `trap` | trap |
| `foes.hold` | goblins |
