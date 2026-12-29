/**
 * More wordings of the log's story lines (24 § Announcements and the log, More than one voice), by the string key
 * of the line. The key's own text in the strings table is the first wording; these are the others. A row
 * `<key>@<what>` holds wordings that are true only then (`Voices`): another of the dead lingers already, the wish was missed
 * twice running. Every wording names what the first one names (places, counts, dates) and the same keys to press.
 */
export const VOICES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  // 10 § The lingering.
  'announce.lingered': [
    '{name} is dead, has been told so, and has not left. The body lies unburied at ({x},{y},z{z}). A coffin gives rest; Look says what else would.',
    'Nobody has buried {name}, who lies at ({x},{y},z{z}), and who has noticed. A coffin gives rest; Look says what else would.',
    'There is a cold place at the table, and it is {name}, unburied at ({x},{y},z{z}). A coffin gives rest; Look says what else would.',
    '{name} has stayed on, unburied at ({x},{y},z{z}), and waits for somebody to see to it. A coffin gives rest; Look says what else would.',
  ],
  'announce.lingered@more': [
    '{name} has not left either, unburied at ({x},{y},z{z}). That makes {n}. A coffin gives rest; Look says what else would.',
    '{name} is one more who has not left, {n} by now, and lies unburied at ({x},{y},z{z}). A coffin gives rest; Look says what else would.',
  ],
  'announce.lingered.lost': [
    '{name} is dead and cannot be found, and is here all the same. A memorial slab [b > Furniture] or the wish in Look gives rest.',
    'There is no body to bury, and {name} has come to ask about it. A memorial slab [b > Furniture] or the wish in Look gives rest.',
  ],
  'announce.lingered.lost@more': [
    '{name} has not left either, body lost. That makes {n}. A memorial slab [b > Furniture] or the wish in Look gives rest.',
  ],
  'announce.lingerer_seen': [
    '{by} met {name} at ({x},{y},z{z}), and had said good evening before thinking.',
    '{by} saw {name} at ({x},{y},z{z}), and has asked for a lamp.',
    '{by} came home the long way round. {name} was standing at ({x},{y},z{z}).',
    '{name} stood at ({x},{y},z{z}), and for a while {by} stood there too.',
    '{by} has seen {name} at ({x},{y},z{z}), and did not stop to talk.',
  ],
  'announce.laid_to_rest.a_grave': [
    '{name} has a grave, and has gone. That was all it was.',
    '{name} is not here any more. Somebody has looked twice. The grave was enough.',
    '{name} has gone. It was only ever about the grave.',
    'Nobody saw {name} last night. The grave has done it.',
  ],
  'announce.laid_to_rest.a_grave@long': [
    '{name} has gone, after {n|day|days}. The grave was enough. It would have been enough on the first of them.',
    '{n|day|days} {name} walked here, and now has a grave, and has gone. The hall seems larger.',
  ],
  'announce.laid_to_rest.a_grave@last': [
    '{name} has gone. The grave was enough. Nobody walks here now who should not.',
    '{name} was the last of them, and has gone. The grave was enough. The nights are very quiet.',
  ],
  'announce.laid_to_rest.my_friend': [
    '{what} came, and stayed a while, and {name} has gone.',
    '{name} had only waited for {what}. {what} came, and {name} has gone.',
    '{name} has gone. {what} came, and will not say what was said.',
  ],
  'announce.laid_to_rest.my_killer': [
    '{victim} is dead, and {name} has heard of it, and has gone.',
    '{name} has gone. {victim} is dead, and that closes the matter.',
    '{name} has gone. {victim} is dead. Nobody had told {name}, and nobody had to.',
  ],
  'announce.laid_to_rest.my_work': [
    '{name} looked at the {what} for a long time, and has gone.',
    '{name} has gone. There was nothing to be said about the {what}, and nothing was said.',
  ],
  'announce.laid_to_rest.my_grudge': [
    '{what} has said sorry, with a full mug, and {name} has gone.',
    '{name} has gone. {what} poured one out, and it was the good ale.',
  ],
  'announce.wish_changed': [
    'What {name} wished for cannot be had now. A grave will do, and would have done all along.',
  ],
  'announce.habit.takes_its_share': [
    'One mug of {drink} was drunk in the night, and nobody drank it.',
    'One mug of {drink} is missing, and somebody has wiped the table.',
    'One mug of {drink} has gone. It was asked about at breakfast. It is still being asked about.',
  ],
  'announce.habit.puts_away': [
    'It has been tidied in the night near ({x},{y},z{z}). {name} always did.',
    'What lay near ({x},{y},z{z}) last night does not lie there now. {name} could never walk past a thing.',
  ],
  'announce.thief_spotted.by_the_dead': [
    'There is a thief at ({x},{y},z{z}), and it was {name} who noticed. {name} has been dead since {season}, and is wider awake than some.',
  ],
  'announce.lingerer_week.stands': [
    '{name} is still here, {n|night|nights} now, and is said good evening to.',
    '{n|night|nights} now, and {name} is still here. A hook has been put up for the hat.',
    '{name} is still here, {n|night|nights} now. Only the newcomers stare.',
  ],
  'announce.lingerer_week.by_tomb': [
    '{name} reads the names on the graves of the others these nights, gets to the end of them, and begins again.',
    '{name} is among the graves again these nights, and stands where there would be room for one more.',
    '{name} keeps to the graves of the others these nights. They do not seem to mind.',
    'These nights {name} stands by the graves of the others, like a guest who has come on the wrong day.',
  ],
  'announce.lingerer_week.by_body': [
    '{name} stands by the body these nights, like somebody waiting for a cart.',
    'The body is where it was, and {name} stands by it these nights, and is very patient.',
    'There are two of {name} these nights, and one of them is lying down.',
    '{name} stands by the body these nights, and looks up when somebody goes past.',
  ],
  'announce.lingerer_week.takes_its_share': [
    '{n|more mug has|more mugs have} gone from the barrels. {name} walks as straight as ever.',
    '{n|more mug is|more mugs are} missing. {name} was near the barrels, by chance.',
  ],
  'announce.lingerer_week.walks': [
    '{name} has been in every room this week, and stood in each as if there had been something to fetch.',
    '{name} goes from place to place these nights, and shuts no doors behind.',
  ],
  'announce.lingerer_week.keeps_watch': [
    '{name} has stood watch all week, and has not been relieved.',
    '{name} was on watch all week, and never once yawned.',
  ],
  'announce.lingerer_week.keeps_company': [
    '{by} has sat talking to {name} again, and stops for the answers.',
    '{by} sat up with {name} again. One of them had a mug.',
  ],
  'announce.lingerer_week.moves_a_mug': [
    'The mugs have been moved again, all of them one place to the left. {name} must have a reason.',
    'Somebody puts the mugs back every morning. {name} has moved them again.',
  ],
  'announce.lingerer_week.keeps_its_room': [
    '{name} was in the old bed again, and {by} had the edge of it.',
    '{by} and {name} have shared the bed again. One of them was cold.',
  ],
  'announce.lingerer_week.weeps': [
    'There was weeping again, {n|night|nights} this week. It is {name}. Nobody has gone to see.',
    '{name} wept again, {n|night|nights} of it this week. The hall has begun to sleep under its pillows.',
  ],
  'announce.lingerer_week.by_bed': [
    '{name} waits by the bed of {dwarf} these nights. {dwarf} sleeps facing the other way.',
    '{name} stands by the bed of {dwarf} these nights. One of the two is asleep.',
    '{name} has stood by the bed of {dwarf} all week, and is not there by morning.',
    '{dwarf} has thought of another bed. {name} would stand by that one too, these nights, and wait.',
  ],
  'announce.lingerer_week.by_dwarf': [
    'Wherever {dwarf} is these nights, {name} is a few steps behind, and waits.',
    '{dwarf} has company these nights. It is {name}, who says nothing, and waits.',
    '{name} waits near {dwarf} these nights. {dwarf} has stopped turning round.',
  ],
  'announce.lingerer_week.by_barracks': [
    '{name} stands where the squads train these nights. Somebody swears to a sigh.',
    'The squads are watched these nights. It is {name}, who stands straighter than any of them.',
  ],
  // 10 § Mourning.
  'announce.wake': [
    'The hall keeps a wake for {name}. {came} came, and the good things were said first.',
    'There is a wake for {name} this evening. {came} came, and nobody took the chair by the fire.',
    'The hall sits up for {name}. {came} came. The one about the bucket was told, and was allowed.',
    'The hall keeps a wake for {name}. {came} came, and one mug was poured that nobody drank.',
  ],
  'announce.wake@one': [
    'The hall keeps a wake for {name}. {came} came, and sat it out.',
    'There is a wake for {name} this evening. {came} came, and spoke for all of us.',
  ],
  'announce.wake@many': [
    'The hall keeps a wake for {name}. {came} came, and it took a while to pour for everybody.',
    'The hall keeps a wake for {name}. {came} came. It was louder than {name} would have liked, or just as loud.',
  ],
  'announce.wake.more': [
    'The hall keeps a wake for {name} and {n} more. {came} came, and it was late before everyone had been spoken of.',
    'There is one wake for {name} and {n} more. {came} came. The names were said slowly.',
    'The hall sits up for {name} and {n} more. {came} came, and there was room on the benches.',
  ],
  'announce.wake.more@one': [
    'The hall keeps a wake for {name} and {n} more. {came} came, and had a good deal to say.',
  ],
  'announce.names_read': [
    'The Night of Names. {reader} read {n|name|names} at the hearth, and did not hurry: {names}.',
    'The Night of Names. {reader} read {n|name|names} at the hearth, and the fire was let burn low: {names}.',
  ],
  'announce.names_read@longer': [
    'The Night of Names. {reader} read {n|name|names} at the hearth, more than the last time: {names}.',
  ],
  'announce.names_read@none_new': [
    'The Night of Names. {reader} read {n|name|names} at the hearth, and there was no new one: {names}.',
  ],
  'announce.names_read.long': [
    'The Night of Names. {reader} read {n|name|names} at the hearth: {names}. Nobody sat down before the end.',
    'The Night of Names. {reader} read {n|name|names} at the hearth: {names}. The voice gave out once, and was waited for.',
  ],
  'announce.names_read.long@longer': [
    'The Night of Names. {reader} read {n|name|names} at the hearth: {names}. It took longer than the last time.',
    'The Night of Names. {reader} read {n|name|names} at the hearth: {names}. The new ones were read slowly.',
  ],
  'announce.names_read.long@none_new': [
    'The Night of Names. {reader} read {n|name|names} at the hearth: {names}. There was no new one, and people breathed out.',
  ],
  'announce.names_read.unread': [
    '{names} was at the fire as well, and listened for a name that was not read.',
  ],
  'announce.names_read.unread_many': [
    '{names} were at the fire as well, and listened for names that were not read.',
  ],
  // 10 § The Thane's whim.
  'announce.thane_whim_missed': [
    'The Thane asked for {whim}, and was given reasons.',
    'The Thane has done without {whim} all season, and has let it be seen.',
    'The season is out, and the Thane still has no more than the wish: {whim}.',
    'The Thane wished for {whim}. It did not come, and has been mentioned.',
  ],
  'announce.thane_whim_missed@again': [
    'The Thane wished for {whim}, and did not get that either.',
    'Another wish has gone by. It was for {whim}, and the Thane keeps count.',
  ],
  'announce.thane_whim_met': [
    'The Thane\'s wish was met: {whim}. There was a nod.',
    'The Thane has what was wished for: {whim}. It is all that is talked of, by the Thane.',
    'The Thane\'s wish was met: {whim}. The Thane had been about to say something.',
  ],
  'announce.thane_whim_met@at_last': [
    'The Thane\'s wish was met, this time: {whim}.',
    'The Thane\'s wish was met: {whim}. The last one is not brought up.',
  ],
  // 10 § The midwinter feast.
  'announce.midwinter.called': [
    'The first barrel is open, and the hall is called to the feast.',
    'Somebody beats a pan with a ladle. The hall is called to the feast.',
  ],
  'announce.midwinter.waits': [
    'The enemy is near, and the feast waits for a calm evening. The cook has views on it.',
  ],
  'announce.midwinter.over': [
    'There was no feast this midwinter. It got dark, and then it got light again.',
  ],
  'announce.midwinter.great': [
    'The midwinter feast: {ale} drinks, {meals} good meals, and a seat for everyone. {who}Somebody sang, and was asked to go on.',
    'The midwinter feast: {ale} drinks, {meals} good meals, and a seat for everyone. {who}The last went to bed as the first got up.',
    'The midwinter feast: {ale} drinks, {meals} good meals, and a seat for everyone. {who}Nobody can say who put the helmet on the stewpot.',
  ],
  'announce.midwinter.great_again': [
    'The midwinter feast: {ale} drinks, {meals} good meals, and a seat for everyone. {who}It was last winter\'s over again, down to the song.',
    'The midwinter feast: {ale} drinks, {meals} good meals, and a seat for everyone. {who}Last winter\'s was just as good, and they had hoped to say more than that.',
  ],
  'announce.midwinter.great_more': [
    'The midwinter feast: {ale} drinks, {meals} good meals, and a seat for everyone. {who}Better than last winter\'s, and those who cooked last winter\'s say so too.',
    'The midwinter feast: {ale} drinks, {meals} good meals, and a seat for everyone. {who}Better than last winter\'s, which is still talked of.',
  ],
  'announce.midwinter.fair': [
    'The midwinter feast: {ale} drinks and {meals} good meals. {who}It was warm, and it was nearly enough. {short}',
    'The midwinter feast: {ale} drinks and {meals} good meals. {who}Nobody complained before the morning. {short}',
  ],
  'announce.midwinter.poor': [
    'The midwinter feast: {ale} drinks and {meals} good meals. {who}{short} They went to bed early, and said that it was for the work.',
  ],
  'announce.midwinter.mourned': [
    'The first mug was for {names}.',
    'Before anybody ate, they drank to {names}.',
  ],
  // 10 § The harvest evening.
  'announce.harvest.offered@again': [
    'It has come up at supper again. Shall the hall keep a harvest evening in {n|day|days}? It asks for {wants}: [u] [f].',
  ],
  'announce.harvest.brought.crop': [
    '{kind} for the harvest evening: a basket is in, and somebody sits by it. {left}',
  ],
  'announce.harvest.brought.brew': [
    'The cellar has a new kind of drink for the harvest evening. Three dwarves have made sure of it. {left}',
  ],
  'announce.harvest.brought.fish': [
    'There is fish for the harvest evening. The one that got away was larger. {left}',
  ],
  'announce.harvest.brought.wood': [
    'The wood for the harvest fire is in, and has been stacked twice. {left}',
  ],
  'announce.harvest.passed': [
    'The harvest is in, and there was no evening for it. Somebody had been practising a song.',
  ],
  'announce.harvest.called.fire': [
    'There is smoke over the field, and it is ours. The hall is called to the harvest fire.',
    'Somebody has lit the harvest fire, and somebody else is putting it right. The hall is called.',
  ],
  'announce.harvest.called.hearth': [
    'The benches are carried to the hearth. The hall is called to its harvest evening.',
    'The harvest evening is indoors this year. The hall is called, and wipes its boots.',
  ],
  'announce.harvest.evening.full': [
    'The harvest evening: {where}, with {table}. Nothing was wanting, though it was looked for. {who}{best}',
    'The harvest evening: {where}, with {table}, and nothing wanting but room to put it. {who}{best}',
  ],
  'announce.harvest.evening.some': [
    'The harvest evening: {where}, with {table}. {who}It went on past bedtime. {best}',
    'The harvest evening: {where}, with {table}. {who}There was a song, and most of another. {best}',
  ],
  'announce.harvest.evening.bare': [
    'The harvest evening: {where}, with very little to put beside it. {who}They sat close.',
  ],
  'ui.harvest.best': [
    '{name} brought in the most, and has not mentioned it more than twice.',
    '{name} brought in the most, and was given the good stool.',
    '{name} brought in the most. The others say that it was a good field.',
  ],
  'ui.harvest.tale.beast_slain': [
    '{by} told of the {what} that is dead, and what {by} would have done with one more minute.',
    '{by} told of the end of the {what}. It dies more slowly every year.',
  ],
  'ui.harvest.tale.siege': [
    '{by} told of the siege, with {foes} set out in turnips. The turnips lost.',
    '{by} told of the siege. {foes} stood outside, and it has never once rained in the tale.',
  ],
  'ui.harvest.tale.raid_wiped': [
    '{by} told of {foes} who did not go home. Somebody asked who had their boots. It went quiet.',
    '{by} told of {foes} who came through the gate and not back. The dog knows this one, and left.',
  ],
  'ui.harvest.tale.captain': [
    '{by} told of {who}, who would not lie still. Everybody looked at the door, which was shut.',
    '{by} told of {who}, who died here twice. The second time is the better tale.',
  ],
  'ui.harvest.tale.pet_stand': [
    '{by} told of {pet}, who held the gate and never mentions it.',
    '{by} told of the night when {pet} stood alone at the gate. {pet} slept through the telling.',
  ],
  'ui.harvest.tale.kill': [
    '{by} told how {who} slew {a_what}. {who} looked at the fire, and asked for more ale.',
    '{by} told how {who} slew {a_what}, and got the hand wrong. {who} showed them which.',
    '{by} told how {who} slew {a_what}. {who} said that anybody would have. Nobody agreed.',
  ],
  'ui.harvest.tale.pet_kill': [
    '{by} told how {pet} slew {a_what}, and did the teeth.',
    '{by} told how {pet} slew {a_what}. {pet} was scratched behind the ear for it, again.',
  ],
  'ui.harvest.tale.raid_shut': [
    '{by} told of {foes} who knocked, and a hall that was not in.',
    '{by} told of {foes} outside a shut wall. The wall was praised at length.',
  ],
  'ui.harvest.tale.raid_fled': [
    '{by} told of {foes} who left in a hurry, and what they dropped.',
    '{by} told of {foes} who thought better of it. It is the only thing they are praised for.',
  ],
  'ui.harvest.tale.cavern': [
    '{by} told of the first look into the cavern, and of the smell, which nobody had asked about.',
    '{by} told of the day we dug into the cavern, and who said it was only a crack.',
  ],
  'ui.harvest.tale.vault': [
    '{by} told of the vault, and how long everybody stood there being polite to each other.',
    '{by} told of the vault and its door. {by} does the door very well.',
  ],
  'ui.harvest.tale.barrow': [
    '{by} told of the mound, and how the lamp went out. Somebody put another log on.',
    '{by} told of the mound we opened, and lowered the voice for it. The children moved in.',
  ],
  'ui.harvest.tale.fall': [
    '{by} told how {who} fell {n} levels. {who} counted them again, aloud.',
    '{by} told how {who} fell {n} levels. {who} has kept the hat, and passed it round.',
  ],
  'ui.harvest.tale.blast': [
    '{by} told of the blast. Two people still say "What?" at the right moment.',
    '{by} told of the blast, and of the wall that used to be there.',
  ],
  'ui.harvest.tale.trap': [
    '{by} told of {a_what} and our trap. The trap is oiled more often since.',
    '{by} told of {a_what} that took one step more. A foot was put down, to show it. Everybody jumped.',
  ],
  'ui.harvest.tale.thief': [
    '{by} told of the thief who went off with {goods}. Everybody looked at their own things.',
    '{by} told of the thief and {goods}, and what will be said if the thief comes back.',
  ],
  'ui.harvest.tale.spit': [
    '{by} told of {who} and the camel. {who} still will not stand near one.',
    '{by} told of {who} and the camel, with a mouthful of ale, for the likeness. The front row moved.',
  ],
  'ui.harvest.tale.artifact': [
    '{by} told how {what} came to be made, and everybody turned to look where it is.',
    '{by} told of the making of {what}, and of the days when nobody dared to ask.',
  ],
  'ui.harvest.tale.hart': [
    '{by} told of the white hart that {who} saw. {who} was asked if it might have been a goat. It was not.',
    '{by} told of the white hart that {who} saw. {who} was asked to stand as it stood, and did.',
  ],
  'ui.harvest.tale.bones': [
    '{by} told of {who} in the ribs of the old thing, and how small the lamp looked.',
    '{by} told of {who} and the ribs. The question of who ate it was raised, and put off.',
  ],
  'ui.harvest.tale.star': [
    '{by} told of {who} and the pit where the star fell. It was still warm, in the tale.',
    '{by} told of {who}, down where the star fell, and the wish that was made. It has not come true yet.',
  ],
  'ui.harvest.tale.broke': [
    '{by} told of {who} and the bad day. It ends well. There is a new stool in it.',
    '{by} told of {who} and the bad day, and stopped when nobody laughed. Then somebody did.',
  ],
  'ui.harvest.tale.caravan': [
    '{by} told of the first wagons of the {civ}, and what we thought a fair price was.',
    '{by} told of the first wagons of the {civ}. The mules come out of it best.',
  ],
  'ui.harvest.tale.arrivals': [
    '{by} told how {newcomers} stood at the door, and nobody could find the key. There is no key.',
    '{by} told of {newcomers} at the door, and how the soup was made longer with water.',
  ],
  'ui.harvest.tale.hunt': [
    '{by} told of {who} and {a_what}. It was nearer than people think.',
    '{by} told of {who} and {a_what}, and how quiet everybody had to be. The fire was quiet too.',
  ],
  'ui.harvest.tale.fish': [
    '{by} told of {who} and {a_what}. A bench had to be moved for the size of it.',
    '{by} told of {who} and {a_what}. It was weighed again, by hand, in the air.',
  ],
  'ui.harvest.tale.hearth': [
    '{by} told of the first night at the hearth, and the soup, which was mostly the pot.',
    '{by} told of the first night at the hearth. The smoke went the wrong way then as well.',
  ],
  'ui.harvest.tale.kill.gone': [
    '{by} told how {who} slew {a_what}, and told it slowly, since {who} is not here to correct it.',
    '{by} told how {who} slew {a_what}. A cup was poured for {who}, and stood there.',
    '{by} told how {who} slew {a_what}. Nobody corrected the size of it.',
  ],
  'ui.harvest.tale.fall.gone': [
    '{by} told how {who} fell {n} levels, and what {who} used to say about it.',
    '{by} told how {who} fell {n} levels. The number was agreed on, for once.',
  ],
  'ui.harvest.tale.hart.gone': [
    '{by} told of the white hart that {who} saw. Nobody asked if it was a goat.',
    '{by} told of the white hart, and of {who}, who saw it. It looked back, in the tale.',
  ],
  'ui.harvest.tale.spit.gone': [
    '{by} told of {who} and the camel, and it was like having {who} there.',
    '{by} told of {who} and the camel. Everybody was on the side of {who}.',
  ],
  'ui.harvest.tale.broke.gone': [
    '{by} told of {who} and the bad day, kindly, and then of a better one.',
    '{by} told of {who} and the bad day. It was longer ago than it seemed.',
  ],
  'ui.harvest.tale_again': [
    'It did not go quite like that the last time.',
    'Those who knew it say that this is the better way to tell it.',
  ],
  // 08: pets, and what the cats and dogs took.
  'announce.pet_adopted': [
    '{pet} has adopted {dwarf}. {dwarf} was not consulted.',
    '{pet} has looked the whole hall over, and has adopted {dwarf}.',
    '{pet} has adopted {dwarf}, and has moved in.',
    '{pet} has adopted {dwarf}, who had other plans for the chair.',
  ],
  'announce.pet_adopted@more': [
    '{pet} has adopted {dwarf} as well. That makes {n}.',
    '{pet} has adopted {dwarf}, who has {n} of them by now, and less and less of the bed.',
  ],
  'announce.vermin_taken': [
    'The {who} took {what} this season, and want it known.',
    'The {who} took {what} this season. Nobody thanked them, and they had not expected it.',
  ],
  'announce.spat_on': [
    'The camel spat on {dwarf}, who had only said good morning.',
    'The camel thought about it, and spat on {dwarf}.',
  ],
  'announce.herald_gathered': [
    '{animals_cap} gather at {edge}, and make no noise about it.',
    '{animals_cap} gather at {edge}. There were fewer an hour ago.',
  ],
  // 10: growing up, and the master of a craft.
  'announce.came_of_age': [
    '{dwarf} has come of age, and will be wanted for work in the morning.',
    '{dwarf} has come of age. The small boots are put by for somebody.',
    '{dwarf} has come of age, and sat among the grown ones at supper, very straight.',
  ],
  'announce.legendary': [
    '{dwarf} is a legendary {who}: "It only took every day."',
    '{dwarf} is a legendary {who}: "I would do the first one over again, now."',
    '{dwarf} is a legendary {who}: "So that is what I was doing wrong."',
    '{dwarf} is a legendary {who}: "My old master would still find something."',
  ],
  // 10 § Behavior selection, Let it lie.
  'announce.beast_let_lie': [
    'There is {a_species} asleep outside, and {dwarf} has been very quiet about it for three hours. That will have to do.',
    '{dwarf} waited three hours for {a_species} to wake up and go away. It did neither, and {dwarf} goes round it.',
  ],
  // 13 § Artifacts.
  'announce.artifact.hums': [
    '{name} hums, and {dwarf} has stopped talking. Something is hiding.',
    'It is not {dwarf} who hums, {dwarf} says, it is {name}. Something is hiding.',
    'A low note, and it is {name}, in {dwarf}\'s keeping. Something is hiding.',
  ],
  'announce.artifact.stood': [
    'That should have been the end of {dwarf}. {name} says that it is not.',
  ],
  // 25 § Summons, The risen.
  'announce.raised.dwarf': [
    'Something stands up at ({x},{y},z{z}) in the boots of {name}. The bone-caller has raised it. It is not {name}.',
    'The bone-caller has raised {name} at ({x},{y},z{z}). It does not answer to the name. It is not {name}.',
  ],
  'announce.risen.fell.dwarf': [
    '{name} is only {name} again, and still. The bones lie at ({x},{y},z{z}) and can be buried.',
  ],
  // 18: a thief that got nothing, what the hall says when a raid is over, and the dawn troll.
  'announce.raid_ended.thief': [
    'The thief has gone empty-handed, and the hall tries not to feel insulted.',
    'The thief has gone empty-handed, and will have to explain it at home.',
    'The thief has gone, and has nothing of ours.',
  ],
  'thought.raid_repelled': [
    'That was that. Whose turn is it to cook?',
    'We are still here, and they are not.',
  ],
  'thought.raid_repelled@fled': [
    'They had had enough before we had.',
    'They will say at home that there were more of us.',
    'They went. They were in quite a hurry.',
  ],
  'thought.raid_repelled@wiped': [
    'They came this far, and no farther.',
    'None of them went home.',
    'That was all of them. Who sweeps up?',
  ],
  'thought.raid_repelled.fell': [
    'We drove them off. There are fewer of us to say so.',
    'It is over. We have counted, and come out short.',
    'We are still here. Not all of us are.',
  ],
  'announce.beast.dawn_troll.engaged': [
    '{by} has struck the dawn troll. It had meant to be home by sunrise, and now it does not care.',
  ],
  'announce.beast.dawn_troll.gone.dawn': [
    'The sun came up, and the dawn troll had stayed too long. There is a stone one in the way now.',
  ],
  'announce.beast.went_under': [
    'The {species} has lain down, and pulled the stones up to its chin. It sleeps until dusk.',
  ],
  'announce.beast.rose': [
    'The {species} has put its stones aside and is out again, until sunrise.',
    'It is dusk, and the {species} is up. It is out until sunrise.',
  ],
  // 20 § Meals.
  'announce.trade_completed.meals': [
    'The {civ} take {meals} meals, and look at the heap. \'And who is to eat it all before it spoils?\' they say, and pay half for the last of them.',
    'The {civ} carry off {meals} meals, and come back for the lids. They pay half for the last of them, which will not keep.',
  ],
  // 27: the runner, those who come home and those who come with them.
  'announce.sortie.runner.won': [
    '{name} is at the gate, running ahead of our raid, and has to be given water before it comes out. {place} is taken.{hurt}{dead}{taken}',
    '{name} is at the gate, well ahead of our raid, and will not sit down to say it. {place} is taken.{hurt}{dead}{taken}',
  ],
  'announce.sortie.captive_back.freed': [
    '{name} is with them, {days|day|days} in a cage and asking what there is for supper.{learned}',
    '{name} is with them. After {days|day|days} in a cage it was a pleasure to walk, and to say so.{learned}',
  ],
  'announce.sortie.captive_back.walked': [
    '{name} has walked in from {place}, {days|day|days} after we were told. How it was done is not for telling, and there had better be soup.{learned}',
  ],
  'announce.sortie.captive_back.bought': [
    '{name} is home from {place}. The bandits took the price and kept their word, and a few bets were lost by it.{learned}',
  ],
  'announce.sortie.stranger.stays': [
    'With them is {name}, a dwarf out of the cage at {place}, who asks to stay. Somebody has gone to look for a blanket.',
  ],
});
