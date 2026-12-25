import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { COMMAND_TYPES } from '@core/command-types';
import { EVENT_TYPES } from '@core/event-types';
import { recordWorlds } from './recorder';
import { runScenario, type Scenario } from './runner';
import { TestWorld } from './test-world';

const modules = import.meta.glob('./*.scenario.ts', { eager: true }) as Record<string, { default: Scenario }>;
// T-157: these multi-season/year instruments run in their own suites, not twice in the inventory.
const longScenarios = new Set([
  'core_calendar', 'td_schedule', 'th_schedule', 'th_warning', 'year_one',
  'homestead_year', 'three_years', 'descent', 't195_train_needs', 'defence_year',
]);
// T-330: the player paths play weeks of a fortress each; they run once, in their own suite.
const isLong = (id: string): boolean => longScenarios.has(id) || id.startsWith('pp_');

// Explicit entries, not a blanket exemption of the command catalog: adding an entry must fail
// until a scenario reaches it or a concrete stepped test is checked and named here.
const commandExceptions = [
  'SetDesignationPriority', 'DesignateHarvest', 'MarkSlaughter', 'UnmarkSlaughter',
  'TrainAnimal', 'AssignAnimal', 'SetBreedingCap', 'ReleaseCaged', 'SetHuntable',
  'CancelJob', 'SetJobPriority', 'SetStandingOrder', 'RenameDwarf', 'SetSchedule',
  'EditWorkOrder', 'RemoveWorkOrder', 'ReorderWorkOrder', 'SetWorkshopWorker',
  'SuspendWorkshop', 'DumpItem', 'MeltItem', 'SetStockpilePriority', 'LinkStockpile',
  'CancelBuilding', 'DeconstructBuilding', 'SetBuildingPriority', 'ResizeZone',
  'RemoveZone', 'LinkMechanism', 'UnlinkMechanism', 'SetPlateTrigger', 'DisbandSquad',
  'SetSquadLeader', 'SetSquadPatrol', 'SquadOrder', 'SetTrapMode', 'NameAnimal',
  'RenameSquad', 'RenameFortress', 'SetSquadStance', 'SetBearer',
] as const;
const commandTest = 'test/property/t184-paused-command-catalog.test.ts';

interface Exception { readonly reason: string; readonly test?: string; readonly task?: string }
const exceptions: Readonly<Record<'commands' | 'events' | 'jobs' | 'buildings', Readonly<Record<string, Exception>>>> = {
  commands: {
    ...Object.fromEntries(commandExceptions.map((id) => [id, {
      test: commandTest, reason: `Accepts ${id} while paused, saves, and compares all next 50 stepped hashes with its load.`,
    }])),
    SendSortie: { test: 'test/unit/sorties/t1648-road.test.ts', reason: 'A raid sent from a stepped hall of every system musters, goes, fights and comes home; t1648-order.test.ts has each refusal.' },
    CancelSortie: { test: 'test/unit/sorties/t1648-order.test.ts', reason: 'A mustering raid is called off, one that is over and one that never was are refused.' },
    KeepTale: { test: 'test/unit/sorties/t1651-tale.test.ts', reason: 'A told raid is kept past the twelve whose fights can be watched, and let go again.' },
    AnswerMidwinter: { test: 'test/unit/dwarves/t1584-midwinter-feast.test.ts', reason: 'Yes, no and an answer that is neither to the offer of a stepped winter, and one before any offer.' },
    AnswerInspiration: { test: 'test/unit/dwarves/t1525-inspiration.test.ts', reason: 'Yes, not now once and no to an idea of a stepped season, each refusal by its reason, and the work a yes leads to.' },
    ConfirmIgnite: { test: 'test/unit/t559-making-do-ice-and-fire.test.ts', reason: 'The first ignite is refused until ConfirmIgnite, which sets igniteConfirmed; the designation then runs through the stepped job loop.' },
    ConfirmBarrow: { test: 'test/unit/ui/t1490-barrow-dialog.test.ts', reason: 'Yes to the first order that would open a barrow sends ConfirmBarrow, which sets barrowConfirmed; the next such order is given with no dialog.' },
    SetStockpileCellar: { test: 'test/unit/items/t554-cellar.test.ts', reason: 'Turns a dark, cool stockpile into a working cellar and judges it at once; stepped days then age oak, pine and cheese, pause in a warm, cold or lit week, and the setting turns off.' },
    SetStockpileArtifacts: { test: 'test/unit/items/t1528-artifact-keeping.test.ts', reason: 'A strongroom takes an artifact a stepped hauler brings and none of the plain axes; a pile that takes none has its artifact carried out.' },
    NameSlab: { test: 'test/unit/ui/t1596-slab-names.test.ts', reason: 'From a blank slab\'s own page and from Look, a stepped crafter cuts the name and the ghost goes.' },
    ReturnGraveGood: { test: 'test/unit/ui/t1505-put-back-and-words.test.ts', reason: 'A robbed good ordered back at dusk lies till sunrise, then a stepped hauler lays it in its chamber under the keeper\'s truce.' },
    ReleaseHeld: { test: 'test/unit/t551-making-do-beds.test.ts', reason: 'Haulers make a built bed up with a bedding and a pillow through the stepped wants pass; ReleaseHeld then drops both on its tile, unflagged, and is refused on a bed that holds nothing.' },
    SetRackDrying: { test: 'test/unit/t552-making-do-drying.test.ts', reason: 'A built rack takes only the drying rows the command names; a held item no row takes drops on its tile; a bad row or a building that is no rack is refused.' },
    SetSanctumApprentices: { test: 'test/unit/runecraft/t469-sanctum-attunement.test.ts', reason: 'Names apprentices of a built sanctum, refuses a child, a stranger and a fifth, and turns attunement on; the named dwarf then attunes through the job.' },
  },
  events: {
    SlabNamed: { test: 'test/unit/ui/t1596-slab-names.test.ts', reason: 'The name ordered into a blank slab is cut by a stepped crafter, standing and in stock.' },
    MistGathering: { test: 'test/unit/threats/t1492-mist-nights.test.ts', reason: 'A stepped map with the black mere announces its mist night at the dusk a day before, with the count and the bog bodies that lie out.' },
    MistPassed: { test: 'test/unit/threats/t1492-mist-nights.test.ts', reason: 'A stepped mist night whose shore has no free tile, and one whose mere has frozen since the warning, pass with nothing walking.' },
    BogBodySurfaced: { test: 'test/unit/threats/t1492-mist-nights.test.ts', reason: 'At the sunrise after a stepped mist night the mere gives up a bog body on its bank tile with its find beside it.' },
    MereQuiet: { test: 'test/unit/threats/t1492-mist-nights.test.ts', reason: 'The last of the mere\'s dead sold in a stepped world ends the mist nights and calls off the one announced.' },
    ArtifactGained: { test: 'test/unit/items/t1519-artifact-items.test.ts', reason: 'In a stepped world a dwarf takes up an artifact that is nobody\'s (found), a captain\'s (taken) and one that was the hall\'s (regained), each told once.' },
    ArtifactLost: { test: 'test/unit/items/t1519-artifact-items.test.ts', reason: 'In a stepped world an artifact the hall holds is stolen and told once; one that was never its own leaves with its caravan untold.' },
    ArtifactBit: { test: 'test/unit/items/t1520-artifact-seams.test.ts', reason: 'In a stepped world a blade that bites cuts the dwarf that wields it within the hour, once.' },
    BearerSet: { test: 'test/unit/combat/t1522-artifact-bearer.test.ts', reason: 'A dwarf given an artifact, another given it and the order that takes it back emit one each in a stepped world; a bearer\'s death and a lost arm emit one with `fell` and the tile.' },
    ArtifactTakenUp: { test: 'test/unit/combat/t1522-artifact-bearer.test.ts', reason: 'A squad looking at its kit in a stepped world takes a plain artifact by itself, and says so once.' },
    SquadGaveGround: { test: 'test/unit/combat/t1593-hold-gives-ground.test.ts', reason: 'A squad on hold in a stepped world steps out of the line of a giant that throws, and says so once.' },
    WhimWaiting: { test: 'test/unit/dwarves/t1584-winter-wish.test.ts', reason: 'The stepped winter reaches its last week with the wish not met, and the Thane says it again.' },
    MidwinterOffered: { test: 'test/unit/dwarves/t1584-midwinter-feast.test.ts', reason: 'The stepped winter reaches its fourth day in a calm hall with its hearth lit.' },
    MidwinterPutOff: { test: 'test/unit/dwarves/t1584-midwinter-feast.test.ts', reason: 'A hearth alert stands at the sunset of the day, and at that of the last day it may be put off to.' },
    SortieMustering: { test: 'test/unit/sorties/t1648-road.test.ts', reason: 'The order of a stepped hall calls the squad to the depot.' },
    SortieCancelled: { test: 'test/unit/sorties/t1648-road.test.ts', reason: 'A siege warned of during the muster calls the raid off.' },
    SortieLeft: { test: 'test/unit/sorties/t1648-road.test.ts', reason: 'The party steps off the edge of the map together, and the log names the day due.' },
    SortieRunner: { test: 'test/unit/sorties/t1648-road.test.ts', reason: 'One comes in two days before the rest from a place taken.' },
    SortieWaiting: { test: 'test/unit/sorties/t1648-road.test.ts', reason: 'The party due while a siege is near waits off the map until it has gone.' },
    SortieReturned: { test: 'test/unit/sorties/t1648-road.test.ts', reason: 'The count at the gate of a raid that won, one that turned back and one of scouts.' },
    SortieOverdue: { test: 'test/unit/sorties/t1648-road.test.ts', reason: 'Three days after the day due nobody has come.' },
    SortieLost: { test: 'test/unit/sorties/t1648-road.test.ts', reason: 'Ten days after it the hall is told that all have fallen.' },
    StrayCameHome: { test: 'test/unit/sorties/t1648-road.test.ts', reason: 'One mule of a lost raid walks in alone.' },
    TaleKept: { test: 'test/unit/sorties/t1651-tale.test.ts', reason: 'A told raid is kept past the twelve whose fights can be watched.' },
    GrudgeWritten: { test: 'test/unit/sorties/t1656-grudge-book.test.ts', reason: 'Thieves get away with a mug, and a line is written once they are gone.' },
    GrudgeStruck: { test: 'test/unit/sorties/t1656-grudge-book.test.ts', reason: 'A raid on the camp brings the mug home, and its line is struck.' },
    MidwinterFeast: { test: 'test/unit/dwarves/t1584-midwinter-feast.test.ts', reason: 'Called and held at sunset: great, fair for seats, poor for ale, and great a second winter running.' },
    InspirationOffered: { test: 'test/unit/dwarves/t1525-inspiration.test.ts', reason: 'The stepped season turns with a master smith in the hall until the roll lands, and the idea is told once.' },
    InspirationAnswered: { test: 'test/unit/dwarves/t1525-inspiration.test.ts', reason: 'A yes, a not now and a no go through AnswerInspiration in a stepped world; the no gives told_no.' },
    InspirationWaiting: { test: 'test/unit/dwarves/t1525-inspiration.test.ts', reason: 'Seven days before an unanswered idea lapses, and 28 before a held one fades, the stepped DayPassed tells it with what is short.' },
    InspirationReady: { test: 'test/unit/dwarves/t1525-inspiration.test.ts', reason: 'The day the hall has every line and a forge, the job is made at the forge and told once.' },
    InspirationLapsed: { test: 'test/unit/dwarves/t1525-inspiration.test.ts', reason: 'An idea no one answers, one the hall never fed and one whose maker died each lapse in step, with why.' },
    ArtifactMade: { test: 'test/unit/dwarves/t1525-inspiration.test.ts', reason: 'The master fetches the goods through the stepped job loop, works 10,000 ticks at the forge and the artifact lies there.' },
    ArtifactHums: { test: 'test/unit/items/t1528-artifact-later-rows.test.ts', reason: 'In a stepped world an axe that sings hums on the hour while a snatcher hides, once a day.' },
    ArtifactStood: { test: 'test/unit/items/t1528-artifact-later-rows.test.ts', reason: 'In a stepped world mail that will not fall keeps its wearer up under wounds that fell another.' },
    FightGivenUp: { test: 'test/unit/combat/t871-hopeless-fight.test.ts', reason: 'A stepped civilian whose training sword cannot hurt the cave crawler that caught her leaves the fight after HARMLESS_FIGHT_TICKS, though its bites cut her arms, and gives up on it.' },
    SmokyFuelBurned: { test: 'test/unit/t552-making-do-drying.test.ts', reason: 'A stepped kiln with no bar fires a brick from two peat bricks; the completion emits it, 05 makes the kiln smoky and 15 gives smoky_hall within its reach.' },
    WorldGenerated: { reason: 'World-map generation emits outside the simulation tick loop.' },
    PastureBrokenOut: { test: 'test/unit/animals/t1346-pasture-breakout.test.ts', reason: 'Two hungry sheep on a bare pasture in a stepped world with a hearth hall break out to graze about the wagon by day, keep their pasture, and emit it once for the season.' },
    CaravanLeaving: { test: 'test/unit/trade/t1310-trade-asked.test.ts', reason: 'A caravan at the depot that nothing was traded with, stepped to a day before its stay ends, says it leaves tomorrow once; a stay with a trade says nothing.' },
    TradeMissed: { test: 'test/unit/trade/t636-broker-on-duty.test.ts', reason: 'A Broker on an active squad and no other trading dwarf leave a requested trade waiting; the stepped stay ends and emits it with the depot and no trader, and a stay with no request emits none.' },
    DepotGoodsReturned: { test: 'test/unit/trade/t715-trade-first.test.ts', reason: 'Goods hauled to the depot and left there when the stepped caravan departs go back to stock, one event for the depot with their count.' },
    Frostbitten: { test: 'test/unit/health/t765-frostbite.test.ts', reason: 'Dwarves on tiles held at -40 °C take frostbite through the stepped hourly health check; the first of the season emits it once, and after a save and load the same season emits none.' },
    PerilRose: { test: 'test/unit/threats/t802-renown-peril.test.ts', reason: 'A stepped peril-2 fortress whose gold lifts renown past 60 reads peril 3 on the next DayPassed and emits it once.' },
    WallBroken: { test: 'test/unit/threats/t822-siege-ram.test.ts', reason: 'A stepped siege whose hearth stands behind built granite walls and no door sends its ram to a wall, and 14 breaks it after WALL_BREAK_TICKS_STONE of the crew work.' },
    RamDropped: { test: 'test/unit/threats/t822-siege-ram.test.ts', reason: 'One of the ram crew of a stepped siege is destroyed at the gate; the other drops the ram on its next think and a log lies there.' },
    RamAtFace: { test: 'test/unit/threats/t1576-siege-tells.test.ts', reason: 'A stepped siege\'s ram at a walled hall with no door says which wall it strikes, once, and once more at the wall it turns to next.' },
    LockPicked: { test: 'test/unit/threats/t823-picklock.test.ts', reason: 'A stepped raid\'s picklock walks to the locked oak gate of a hearth ringed in rock and picks it in LOCK_PICK_TICKS of work; 14 sets the door open and the party goes in.' },
    TunnelHeard: { test: 'test/unit/threats/t824-sapper.test.ts', reason: "A dwarf at the hearth of a stepped fortress ringed in granite hears a raid's sapper digging under the ring, and a miner 20 tiles off hears it too." },
    TunnelClose: { test: 'test/unit/threats/t824-sapper.test.ts', reason: "A stepped sapper's tunnel four tiles or fewer from the fortress is heard close by the dwarf at the hearth." },
    RockgnawLoose: { test: 'test/unit/threats/t825-rockgnaw.test.ts', reason: "A stepped raid's rockgnaw whose driver is destroyed slips its chain at once and turns on the captain beside it." },
    RockgnawGone: { test: 'test/unit/threats/t825-rockgnaw.test.ts', reason: 'The loose rockgnaw of a stepped raid burrows away ROCKGNAW_LOOSE_TICKS after it slipped its chain, and is gone.' },
    EngravingDefaced: { test: 'test/unit/threats/t825-rockgnaw.test.ts', reason: "A stepped rockgnaw's driver defaces the engraved granite wall beside the gate before the beast gnaws through it." },
    PowderPacking: { test: 'test/unit/threats/t826-powder-crew.test.ts', reason: "A stepped raid's blaster stands beside the locked iron gate of a hearth ringed in granite, its porter with the keg beside it, and starts packing." },
    PowderFuseLit: { test: 'test/unit/threats/t826-powder-crew.test.ts', reason: 'A stepped crew packs POWDER_PACK_TICKS at the iron gate and 03 lays the charge with its fuse lit.' },
    PowderBlown: { test: 'test/unit/threats/t826-powder-crew.test.ts', reason: "FUSE_TICKS after the stepped crew's fuse is lit, 03's blast opens the iron gate and spends the charge." },
    PowderMisfired: { test: 'test/unit/threats/t826-powder-crew.test.ts', reason: "A stepped crew whose roll comes up goes off at its rolled point, centred on the blaster." },
    PowderDrowned: { test: 'test/unit/threats/t826-powder-crew.test.ts', reason: 'Water stands inside the stepped iron gate as the crew starts packing, and the charge drowns.' },
    BeastArrived: { test: 'test/unit/threats/t1569-great-beasts.test.ts', reason: 'A stepped visit of the hill giant comes on to the map at its edge.' },
    BeastSeen: { test: 'test/unit/threats/t1569-great-beasts.test.ts', reason: 'A dwarf of the stepped hall sees the giant.' },
    BeastEngaged: { test: 'test/unit/threats/t1569-great-beasts.test.ts', reason: 'The stepped giant is struck, and fights.' },
    BeastFed: { test: 'test/unit/threats/t1569-great-beasts.test.ts', reason: 'The stepped giant eats what lies under the sky.' },
    ColdMoved: { test: 'test/unit/threats/t1572-rime-wyrm.test.ts', reason: 'The stepped rime wyrm walks to the pool and its cold with it; 05 chills the tiles round it and lets them be once it has gone.' },
    BeastMark: { test: 'test/unit/threats/t1572-black-hound.test.ts', reason: 'The stepped black hound: the player is told whom it wants before each dusk, and when that dwarf is out of doors.' },
    BeastSpotted: { test: 'test/unit/threats/t1572-black-hound.test.ts', reason: 'A dwarf by the door sees the stepped hound.' },
    BeastCalledOff: { test: 'test/unit/threats/t1572-black-hound.test.ts', reason: 'The dwarf it wanted is dead before it comes.' },
    BeastBuilt: { test: 'test/unit/threats/t1572-dawn-troll.test.ts', reason: 'The stepped dawn troll digs itself in before sunrise, and is a statue where the sun finds it; 14 builds both.' },
    BeastWentUnder: { test: 'test/unit/threats/t1572-dawn-troll.test.ts', reason: 'The stepped dawn troll sleeps the day under its stones.' },
    BeastRose: { test: 'test/unit/threats/t1572-dawn-troll.test.ts', reason: 'The same troll is out again at dusk.' },
    SaplingSown: { test: 'test/unit/threats/t1572-old-root.test.ts', reason: 'The stepped old root walks in from the edge and sows a sapling every ten tiles; 07 plants them.' },
    BeastLeft: { test: 'test/unit/threats/t1569-great-beasts.test.ts', reason: 'The stepped giant has had its fill, or its days, and goes.' },
    CropEaten: { test: 'test/unit/threats/t1571-iron-boar.test.ts', reason: 'The stepped iron boar roots up a field, twelve crops a day, and 07 pulls each.' },
    FireHit: { test: 'test/unit/threats/t826-powder-crew.test.ts', reason: "An ignite effect on a siege porter on stone sets off its two kegs where it stands (T-840)." },
    TunnelBroke: { test: 'test/unit/threats/t824-sapper.test.ts', reason: "A stepped raid's sapper digs round a gate cut into soil, and under one of granite by stairs, and the party goes back to approach through the tunnel." },
    LockPickHeard: { test: 'test/unit/threats/t823-picklock.test.ts', reason: 'A dwarf inside the stepped gate hears the picklock once and it picks on; a war dog there barks and it loses its nerve; seen in a lantern\'s light it runs.' },
    TreeFelled: { test: 'test/unit/terrain/producer.test.ts', reason: 'A commanded chop completes through the real job loop and delivers TreeFelled.' },
    CraterEntered: { test: 'test/unit/t560-making-do-starfall.test.ts', reason: 'A squad dwarf walks to a station inside a crater through the stepped world; the entry emits it with first, 15 gives saw_the_star, and after a save and load a second entry is not the first.' },
    WhimSet: { test: 'test/unit/t565-making-do-hall-life.test.ts', reason: 'A Thane with a built kiln sees the stepped calendar turn the season; 10 draws a whim a kiln can make on its own stream, and none is drawn without a Thane.' },
    WhimJudged: { test: 'test/unit/t565-making-do-hall-life.test.ts', reason: 'The stepped season turns with a lantern in the dining hall (after a save and load) and with too little mead; the judgement is met or missed, and 15 gives everyone thane_pleased or the Thane alone thane_grumbled.' },
    RibsEntered: { test: 'test/unit/t557-making-do-boneyards.test.ts', reason: 'A squad dwarf walks into the ribs of a generated desert boneyard through the stepped world; the entry emits it once for that skeleton, 03 marks and saves the record, 15 gives stood_in_the_ribs, and after a save and load a second dwarf there emits none.' },
    FossilFound: { test: 'test/unit/t547-making-do-materials.test.ts', reason: 'A miner digs a room of giant bone through the real job loop; the first fossil delivers FossilFound once and the thought of the digger.' },
    ShrubRegrown: { test: 'test/unit/plants/wild.test.ts', reason: 'A delivered gather completion starts the shrub timer; stepped days deliver regrowth.' },
    ShrubGrazed: { test: 'test/unit/t548-making-do-plants.test.ts', reason: 'A tame yak in a pasture of lichen with no grass walks onto a lichen shrub and grazes it through the stepped tame brain; 07 then sets it regrowing.' },
    SpatOn: { test: 'test/unit/t561-making-do-reindeer-camels.test.ts', reason: 'A dwarf milks a tame camel at the farmers workshop through the stepped job loop until it is spat on twice; the first of the day is the note, 15 gives spat_on, and the day of the note survives a save and load.' },
    RoostFound: { test: 'test/unit/t556-making-do-cages-and-roosts.test.ts', reason: 'A dwarf comes within ROOST_NOTICE_RADIUS of a discovered bat roost in the stepped world; the hourly check emits it once with the dwarf, and the roost and the note survive a save and load.' },
    Stung: { test: 'test/unit/t548-making-do-plants.test.ts', reason: 'Two hundred gather completions on a wild nettle draw the sting on its own stream in step; 15 gives the nettles thought.' },
    ItemAged: { test: 'test/unit/items/t554-cellar.test.ts', reason: 'Bellwine in an oak barrel in a working cellar ages to aged after a year of stepped days and to vintage after two; pine ages in two; cheese in one.' },
    DrankFromPlant: { test: 'test/unit/t548-making-do-plants.test.ts', reason: 'A thirsty dwarf with only cactus pulp walks to it and eats it for its water through the stepped need loop.' },
    AnimalTrained: { test: 'test/unit/animals/taming.test.ts', reason: 'TrainAnimal runs at a kennel until its actual completion event.' },
    WakeHeld: { test: 'test/unit/dwarves/t1484-mourning.test.ts', reason: 'Friends and the gregarious of a dwarf buried through the stepped burial job are called to a wake by its coffin at the next sunset of the stepped day.' },
    SatWithTheDead: { test: 'test/unit/dwarves/t1484-mourning.test.ts', reason: 'A friend with no work walks to the coffin through the stepped brain and sits its hour by the grave.' },
    NamesRead: { test: 'test/unit/dwarves/t1484-mourning.test.ts', reason: "The stepped calendar reaches autumn's last sunset with dead remembered in the hall, and the names are read; with none they are not." },
    Lingered: { test: 'test/unit/dwarves/t1487-lingering.test.ts', reason: 'A dwarf left unburied past UNBURIED_DAYS lingers at a stepped sunset; one whose body is lost at the first.' },
    LingererSeen: { test: 'test/unit/dwarves/t1487-lingering.test.ts', reason: 'Two dwarves awake beside the haunt see the lingerer in the stepped night, once each.' },
    LaidToRest: { test: 'test/unit/dwarves/t1487-lingering.test.ts', reason: 'Its body is buried by a stepped job and it goes at the next sunrise.' },
    HabitDone: { test: 'test/unit/dwarves/t1488-habits-and-wishes.test.ts', reason: 'A lingerer of each trait keeps its habit at the stepped midnight, for a season of nights.' },
    LingererWeek: { test: 'test/unit/dwarves/t1616-dead-manners.test.ts', reason: 'A stepped week without a line about four lingerers.' },
    WishChanged: { test: 'test/unit/dwarves/t1488-habits-and-wishes.test.ts', reason: 'The friend a lingerer waits for dies of a stepped blow.' },
    PetAdopted: { test: 'test/unit/t165-death-ownership.test.ts', reason: 'The remaining cat adopts another living dwarf during stepped days after its owner dies.' },
    Talked: { test: 'test/unit/dwarves/activities.test.ts', reason: 'Dwarves actually talk through their stepped social plans and become friends.' },
    ToolDropped: { test: 'test/unit/jobs/tool-drop.test.ts', reason: 'Labor commands release a carried pick when its dwarf reaches a stockpile during step.' },
    FortressShutOut: { test: 'test/unit/buildings/t382-fortress-shut-out.test.ts', reason: 'A hearth alert locks the gate of a fortress whose dwarves all stand outdoors, through the stepped door rules.' },
    AlertLocksHeld: { test: 'test/unit/ui/t769-watch-keeps-the-gate.test.ts', reason: 'A hearth alert locks the gate and is lowered to watch, through the stepped door rules.' },
    LeverIdle: { test: 'test/unit/defense/t1608-lever-turns-over.test.ts', reason: 'A dwarf pulls a lever linked to nothing, and one linked to an empty cage, in stepped play.' },
    AlertLocksCleared: { test: 'test/unit/ui/t769-watch-keeps-the-gate.test.ts', reason: 'The alert lowered to calm opens the gate the hearth alert locked, through the stepped door rules.' },
    AttuneSession: { test: 'test/unit/runecraft/t469-sanctum-attunement.test.ts', reason: 'An apprentice sits two sessions a day at a built circle through the stepped job loop.' },
    Mishap: { test: 'test/unit/runecraft/t469-sanctum-attunement.test.ts', reason: 'A thousand session completions at a built circle roll mishaps that 05, 14 and 17 then play out in step.' },
    CreatureStunned: { test: 'test/unit/runecraft/t469-sanctum-attunement.test.ts', reason: 'A blackout knocks the apprentice down until the stun ends, through the stepped health tick.' },
    FirstRunecaster: { test: 'test/unit/runecraft/t469-sanctum-attunement.test.ts', reason: 'An apprentice attunes through the job to level 10 over 73 stepped days.' },
    StoneSet: { test: 'test/unit/runecraft/t471-setting-stones.test.ts', reason: 'A runesmith sets a garnet in an iron axe, and 25 bolts of 30, through a work order at a built runeforge in the stepped loop.' },
    SpellCast: { test: 'test/unit/runecraft/t470-runeforge-channels.test.ts', reason: 'A runecaster soldier on duty casts its wand\'s bolts at a goblin through the stepped combat loop until its rune runs out.' },
    RuneSpent: { test: 'test/unit/runecraft/t473-remaining-spells.test.ts', reason: 'A wand caster on duty casts its last bolt through the stepped combat loop and falls below cost; regen at the hour lifts it and the note comes again.' },
    VialDrunk: { test: 'test/unit/runecraft/t473-remaining-spells.test.ts', reason: 'A squad caster claims three vials at its re-equip and drinks them below cost with a goblin held, three a day, through the stepped combat loop.' },
    Warded: { test: 'test/unit/runecraft/t473-remaining-spells.test.ts', reason: 'A ward caster on duty wards itself and the soldiers within 3 when a goblin is held, through the stepped combat loop.' },
    Mended: { test: 'test/unit/runecraft/t473-remaining-spells.test.ts', reason: 'A mend caster on duty closes the wounds of a bleeding soldier through the stepped combat loop, and 17 plays the mend out.' },
    DeepsilverWorked: { test: 'test/unit/runecraft/t476-rare-materials-deepsilver.test.ts', reason: 'An alchemist quenches a deepsilver bar and a runesmith shods a staff and sets a deep stone, through the stepped workshop loop, and 18 raises the pressure and the Hollow comes up.' },
    DraughtDrunk: { test: 'test/unit/runecraft/t474-draughts.test.ts', reason: 'A soldier on duty drinks its listed draught when a raid arrives or a hit leaves it below half blood, and a medic brings one to a patient, through the stepped loop.' },
    SummonCalled: { test: 'test/unit/runecraft/t475-summons.test.ts', reason: 'A Call caster on duty calls its summons when a goblin is held, through the stepped combat loop.' },
    SummonTurned: { test: 'test/unit/runecraft/t475-summons.test.ts', reason: 'A deepsilver Call on a seed whose first draw turns brings a deep shade that 18 makes Hollow-born and a squad kills, in step.' },
    BonecallerWarned: { test: 'test/unit/threats/t1494-bonecaller.test.ts', reason: 'A raid of year 3 at schedule peril 4 is warned by the stepped schedule, and its bone-caller with it.' },
    CaptainArtifactWarned: { test: 'test/unit/threats/t1523-captain-art.test.ts', reason: 'A raid of Year 3 whose captain carries an artifact is warned by the stepped schedule, and what it carries with it.' },
    CaptainArtifactLeft: { test: 'test/unit/threats/t1523-captain-art.test.ts', reason: 'A captain that leaves the map alive with its artifact is told of in step.' },
    Raised: { test: 'test/unit/runecraft/t1493-raise.test.ts', reason: 'A bone-caller of an engaged raid gets a body in its sight up through the stepped combat loop.' },
    RisenFell: { test: 'test/unit/runecraft/t1493-raise.test.ts', reason: 'A risen struck down, or loosed by its caller\'s death, falls in step and leaves its remains.' },
    RisenReleased: { test: 'test/unit/runecraft/t1493-raise.test.ts', reason: 'A caller killed, caged or gone from the map looses its risen, which fade at the next hour in step.' },
    SummonFaded: { test: 'test/unit/runecraft/t475-summons.test.ts', reason: 'A summon fades at the hour after its day ends, and after its caster dies, through 25 and 17 in step.' },
    WispAppeared: { test: 'test/unit/runecraft/t491-flavour-pass.test.ts', reason: 'A wand caster on duty calls a wisp through the stepped combat loop, and a sanctum lets one loose; dwarves who see it get saw_wisp.' },
    CavernOpened: { test: 'test/unit/terrain/t1459-cavern-seen-at-a-corner.test.ts', reason: 'A miner digs into a cavern at a corner no walker can cross, then opens it, through the stepped dig loop; 03 names the breach open.' },
    LadderRaised: { test: 'test/unit/threats/siege-breach.test.ts', reason: 'A siege ladder crew carries its ladder to a built wall and raises it, through the stepped siege brain.' },
    LadderClimbed: { test: 'test/unit/threats/siege-breach.test.ts', reason: 'The ladder\'s party climbs it over the wall onto the hearth\'s ground, in step.' },
    LadderPushed: { test: 'test/unit/threats/siege-breach.test.ts', reason: 'A soldier stationed at the ladder\'s head pushes it down through the stepped squad loop.' },
    LadderDropped: { test: 'test/unit/threats/siege-breach.test.ts', reason: 'A carrier felled on the way drops its ladder, in step.' },
    EngineSet: { test: 'test/unit/threats/siege-breach.test.ts', reason: 'A catapult rolls to its firing tile and is set, in step.' },
    EngineShot: { test: 'test/unit/threats/siege-breach.test.ts', reason: 'The set catapult throws its stones at a built wall until it breaks, in step.' },
    EngineSmashed: { test: 'test/unit/threats/siege-breach.test.ts', reason: 'A catapult broken in combat leaves its wreck and no corpse.' },
    EngineTaken: { test: 'test/unit/threats/siege-breach.test.ts', reason: 'A catapult whose crew is felled (its party going home without it) is taken by the fortress, its logs left where it stood.' },
    SentryCalled: { test: 'test/unit/animals/t1566-habits.test.ts', reason: 'Tame geese honk at a hidden snatcher, which is spotted, and at a caravan; a wild marmot whistles at a wolf.' },
    HeraldGathered: { test: 'test/unit/animals/t1566-habits.test.ts', reason: 'With an ambush due within a day, wild ravens move their home to its edge and the fortress is told once.' },
    HabitActed: { test: 'test/unit/animals/t1566-habits.test.ts', reason: 'A magpie, a wolverine, a hyena, a vulture, a rust grub and a rat each do their act once; a dwarf taken is an alert.' },
    HerdMoved: { test: 'test/unit/animals/t1568-more-animals.test.ts', reason: 'One aurochs struck, the herd runs; musk oxen close up.' },
    HerdPassage: { test: 'test/unit/animals/t1568-more-animals.test.ts', reason: 'Saiga due tomorrow are told of, come in at one edge and leave at the other.' },
    VerminSeen: { test: 'test/unit/animals/t1566-habits.test.ts', reason: 'Loose food in a roofed larder draws a first rat, and the season has one note.' },
    VerminKilled: { test: 'test/unit/animals/t1566-habits.test.ts', reason: 'A tame cat goes for a rat in the larder and kills it.' },
    RaidShutOut: { test: 'test/unit/threats/t1563-wrecking.test.ts', reason: 'A raid at a locked gate gives up its look for a way in and says why its ram is of no use.' },
    OutdoorWrecked: { test: 'test/unit/threats/t1563-wrecking.test.ts', reason: 'Bands of a raid and a siege burn, break and trample a share of a yard.' },
    YardLost: { test: 'test/unit/threats/t1563-wrecking.test.ts', reason: 'The party gone, one line says what it wrecked outside.' },
    FlierSwooped: { test: 'test/unit/animals/fliers.test.ts', reason: 'A hungry crag eagle over a dwarf in the open dives at it, and the first dive at a fortress creature is announced.' },
    AnimalLostNerve: { test: 'test/unit/animals/t1623-loses-its-nerve.test.ts', reason: 'In a region of peril 0 a wolf wounds a dwarf, and it and its pack run and let the hall be.' },
    PlaceLearned: { test: 'test/unit/sorties/t1646-places.test.ts', reason: 'A caravan at the depot tells of a far place, and later more of it.' },
    PartyFreezing: { test: 'test/unit/threats/t1632-freezing.test.ts', reason: 'A raid shut out in deep cold is told of once as it freezes, and goes home.' },
    StairsBlown: { test: 'test/unit/ui/t1633-small-lines-43.test.ts', reason: 'A stepped blast breaks the only stair between two halls.' },
    PutToFlight: { test: 'test/unit/runecraft/t493-hexer-dread.test.ts', reason: 'A dread hexer casts through the stepped combat loop, and the dwarves it puts to flight run, get put_to_flight and come back.' },
    SpellBloomed: { test: 'test/unit/runecraft/t491-flavour-pass.test.ts', reason: 'A firebloom queued with 25 blooms at its tick in step, and the compositor flashes its 3×3.' },
    TileIgnited: { test: 'test/unit/t559-making-do-ice-and-fire.test.ts', reason: 'A woodcutter fetches a firebrand and lights a grass tile through the stepped job loop once the first fire is confirmed; 05 lights it and 15 gives set_a_fire.' },
    ChargePacked: { test: 'test/unit/terrain/t829-blast.test.ts', reason: 'A miner fetches and packs a powder keg through the stepped job loop; the charge is laid and its fuse zone closes.' },
    FuseLit: { test: 'test/unit/terrain/t829-blast.test.ts', reason: 'The fuse is lit once the miner and an idle dwarf have walked out of the zone through the stepped brain.' },
    BarrowOpened: { test: 'test/unit/terrain/t1489-t1491-dead-land.test.ts', reason: "A miner of a generated barrow_downs map digs one wall of a mound's side through the stepped job loop; the chamber beside it is seen, the goods are laid, and it is emitted once." },
    BarrowsKnown: { test: 'test/unit/terrain/t1489-t1491-dead-land.test.ts', reason: 'The arrival on a generated barrow_downs map emits it once, with the count of its barrows.' },
    BarrowQuieted: { test: 'test/unit/threats/t1490-barrow-keeper.test.ts', reason: 'Every good of an opened barrow lies in its chamber again at a stepped sunrise: its keeper lies down and it is emitted, with amends the first time.' },
    BarrowDisturbed: { test: 'test/unit/threats/t1490-barrow-keeper.test.ts', reason: 'A good of a quiet barrow lies elsewhere at a stepped sunset: its keeper is up and the amends are taken back.' },
    BarrowUnkept: { test: 'test/unit/threats/t1490-barrow-keeper.test.ts', reason: 'The keeper of a stepped barrow is killed; it is emitted with its tile, a bone pile and no corpse left there.' },
    MereKnown: { test: 'test/unit/terrain/t1489-t1491-dead-land.test.ts', reason: 'The arrival on a generated black_mere map emits it once, with the shore tile nearest the wagon.' },
    VaultFound: { test: 'test/unit/terrain/t831-vaults.test.ts', reason: 'A miner standing by a vault\'s wardstone in the stepped world sees it.' },
    VaultCarvingRead: { test: 'test/unit/terrain/t831-vaults.test.ts', reason: 'An engraver of skill 3 in a pocket by the wardstone reads the carving within the hour.' },
    VaultOpened: { test: 'test/unit/terrain/t831-vaults.test.ts', reason: 'A deepsilver pick digs through the shell, a blast and a packed keg open it; the treasure is laid and renown rises.' },
    Blasted: { test: 'test/unit/terrain/t829-blast.test.ts', reason: 'The stepped charge blows an hour after its fuse is lit; 15 gives lit_the_fuse and blast_beside_me.' },
    ChargeDrowned: { test: 'test/unit/terrain/t830-powder-hazards.test.ts', reason: 'A packed charge whose fuse is lit drowns when water is let in beside its face, through the stepped terrain tick, and never blows.' },
    RecipeSpoiled: { test: 'test/unit/terrain/t833-burst-rune-oil.test.ts', reason: 'A runesmith of skill 0 at a stepped runeforge spoils some of six burst runes and makes the rest.' },
    TraderArtifactShown: { test: 'test/unit/trade/t1524-old-work.test.ts', reason: 'In a stepped world of Year 3 a caravan arrives with an artifact to sell and is told once; its people\'s next caravan brings it the last time.' },
    StandingFaded: { test: 'test/unit/ui/t1613-small-lines-40.test.ts', reason: 'The stepped year turns with two peoples in favour, and on spring day 4 one note names both.' },
    CaravanHitAstray: { test: 'test/unit/trade/t1607-stray-bolt.test.ts', reason: 'A marksdwarf of the stepped world shoots at a bear with a merchant in the line, and the bolt hits the caravan.' },
    ImmigrantsWaiting: { test: 'test/unit/immigration/t1609-wait-for-a-warned-raid.test.ts', reason: 'A wave falls due in the stepped world with a raid warned of, waits on the road and says so.' },
    CaravanOilLost: { test: 'test/unit/terrain/t833-burst-rune-oil.test.ts', reason: 'A Year-3 caravan whose oil stream rolls a lost wagon arrives in the stepped world without its cask and says so.' },
    PowderSpoiled: { test: 'test/unit/terrain/t830-powder-hazards.test.ts', reason: 'A keg in water and a bag of powder on rain-wet ground spoil to wet powder at the stepped items tick; a keg on wet ground does not.' },
    ChargeMisfired: { test: 'test/perf/t829_blast_arena.test.ts', reason: 'The blast arena packs 120 charges through the real tick loop and records each misfire (a misfire is 1 in 8 at best, so no fixed stepped seed holds one).' },
    IceMelted: { test: 'test/unit/t559-making-do-ice-and-fire.test.ts', reason: 'Underground ice walls whose days are up melt on the stepped DayPassed, and an outdoor ice gate melts at the thaw, said once a day.' },
    SquadOrderIssued: { test: commandTest, reason: 'An accepted SquadOrder is dispatched through the following 50 ticks on both saved worlds.' },
  },
  jobs: {
    inspired_work: { test: 'test/unit/dwarves/t1525-inspiration.test.ts', reason: 'The master fetches what the idea needs and works it at the forge to the end through the stepped job loop, a need interrupting it once.' },
    harvest_ice: { test: 'test/unit/t559-making-do-ice-and-fire.test.ts', reason: 'A miner with a pick cuts an ice block from a frozen pond, standing on the bank above, through the stepped job loop.' },
    ignite: { test: 'test/unit/t559-making-do-ice-and-fire.test.ts', reason: 'A woodcutter fetches and spends a firebrand on a grass tile through the stepped job loop.' },
    pack_charge: { test: 'test/unit/terrain/t829-blast.test.ts', reason: 'A miner fetches the kegs and packs a one-keg and a two-keg charge through the stepped job loop.' },
    attune: { test: 'test/unit/runecraft/t469-sanctum-attunement.test.ts', reason: 'An apprentice fetches glowcap and attunes at a built circle through the job loop.' },
    give_draught: { test: 'test/unit/runecraft/t474-draughts.test.ts', reason: 'A medic fetches a draught of mending to a badly hurt patient, and a calming draught to a Miserable dwarf, through the job loop.' },
    bandage_animal: { test: 'test/unit/health/t190-bandage-animal.test.ts', reason: 'An animal-care worker fetches cloth and completes the catalog job for a bleeding cow.' },
    collect_egg: { test: 'test/unit/animals/products.test.ts', reason: 'Standing orders start actual collection of a nest egg during step.' },
    collect_honey: { test: 'test/unit/t555-making-do-hives.test.ts', reason: 'A built hive by a meadow fills with a comb over stepped days; a keeper with only animal care lifts it out through the job loop and releases it.' },
    wash_patient: { test: 'test/unit/t564-making-do-compost-fertilizer-soap.test.ts', reason: 'A dwarf admitted with an unbandaged cut is washed by a medic with only medicine on through the stepped job loop, once an admission, consuming one soap.' },
    deconstruct: { test: 'test/unit/buildings/furniture.test.ts', reason: 'A DeconstructBuilding command runs to removal and returns its installed bed.' },
    engrave: { test: 'test/unit/terrain/producer.test.ts', reason: 'A dwarf completes commanded smoothing and engraving through the job loop.' },
    gather: { test: 'test/unit/foraging/foraging.test.ts', reason: 'The stepped gathering zone designates a shrub and creates its gather job.' },
    return_grave_good: { test: 'test/unit/ui/t1505-put-back-and-words.test.ts', reason: 'ReturnGraveGood makes it by daylight, and a stepped hauler lays the good in its barrow.' },
    fetch_artifact: { test: 'test/unit/combat/t1540-fetched-first.test.ts', reason: 'SetBearer on an artifact that is nobody\'s yet makes it, and a stepped hauler takes the sword up for its bearer.' },
    haul_to_dump: { test: 'test/unit/items/hauling.test.ts', reason: 'DumpItem creates a real dump job during step.' },
    cut_name: { test: 'test/unit/ui/t1596-slab-names.test.ts', reason: 'NameSlab makes it at a blank slab, and a stepped engraver cuts the name and lays the dead to rest.' },
    link_mechanism: { test: 'test/unit/buildings/mechanisms.test.ts', reason: 'A mechanic fetches a mechanism and works at both buildings to finish LinkMechanism.' },
    milk_animal: { test: 'test/unit/animals/products.test.ts', reason: 'The stepped four-day cow interval produces and completes milking at the farmer workshop.' },
    remove_construction: { test: 'test/unit/buildings/build.test.ts', reason: 'A commanded construction deconstruction runs the remove job and returns its material.' },
    shear_animal: { test: 'test/unit/animals/products.test.ts', reason: 'A seasonal sheep product is actually sheared through the worker loop.' },
    slaughter: { test: 'test/unit/foraging/foraging.test.ts', reason: 'MarkSlaughter runs to CreatureDied, a corpse, and butchery outputs.' },
    train_animal: { test: 'test/unit/animals/taming.test.ts', reason: 'A trainer completes the commanded dog training job at a kennel.' },
  },
  buildings: {
    troll_boulders: { test: 'test/unit/threats/t1572-dawn-troll.test.ts', reason: 'The stepped dawn troll pulls them over itself; they are taken apart once it is out.' },
    troll_statue: { test: 'test/unit/threats/t1572-dawn-troll.test.ts', reason: 'What the sunrise leaves of the stepped dawn troll.' },
    blast_trap: { test: 'test/unit/defense/t834-blast-trap.test.ts', reason: 'A mechanic builds a blast trap from a mechanism and a powder keg through the stepped build job; a stepped lever pull sets it off after the link delay as a blast, and water and heat reach it through the stepped defense tick.' },
    nitre_bed: { test: 'test/unit/t829-powder-chain.test.ts', reason: 'A nitre bed is refused on rock and outdoors, built on soil under a roof, and filled by haulers through the stepped wants pass; its days and nitre follow DayPassed.' },
    straw_pallet: { test: 'test/unit/t551-making-do-beds.test.ts', reason: 'A child lays a straw pallet of three straw through the stepped build job, with no skill and no experience.' },
    stone_bed: { test: 'test/unit/t551-making-do-beds.test.ts', reason: 'A built stone bed rests at 95 and wants nothing; both mason recipes run in recipe-smoke.' },
    rune_circle: { test: 'test/unit/runecraft/t469-sanctum-attunement.test.ts', reason: 'A sanctum counts as a room with a built circle, and apprentices attune at it.' },
    alchemist: { test: 'test/unit/runecraft/t468-glowcap-laboratory.test.ts', reason: 'A built laboratory turns two glowcap into a rune vial through a work order and a dwarf; recipe-smoke runs both recipes.' },
    runeforge: { test: 'test/unit/runecraft/t470-runeforge-channels.test.ts', reason: 'A built runeforge makes a silver staff of embers through a work order and a runesmith; recipe-smoke runs every generated wand and staff recipe.' },
    archery_target: { test: 'test/unit/combat/squads.test.ts', reason: 'A built target is used by a ranged soldier during stepped barracks training.' },
    bowyer: { test: 'test/unit/workshops/recipe-smoke.test.ts', reason: 'The built bowyer completes each authored recipe through work orders and jobs.' },
    chain_post: { test: 'test/unit/defense/defense.test.ts', reason: 'A chained animal guards and detects through the actual defense tick.' },
    clothier: { test: 'test/unit/workshops/recipe-smoke.test.ts', reason: 'The built clothier completes each authored recipe through work orders and jobs.' },
    craftdwarf: { test: 'test/unit/workshops/recipe-smoke.test.ts', reason: 'The built craftdwarf completes each authored recipe through work orders and jobs.' },
    farmers_workshop: { test: 'test/unit/animals/products.test.ts', reason: 'Built farmer workshops receive milking and shearing and complete cheese orders.' },
    jeweler: { test: 'test/unit/workshops/recipe-smoke.test.ts', reason: 'The built jeweler completes each authored recipe through work orders and jobs.' },
    leatherworks: { test: 'test/unit/workshops/recipe-smoke.test.ts', reason: 'Built leatherworks completes each authored recipe through work orders and jobs.' },
    loom: { test: 'test/unit/workshops/recipe-smoke.test.ts', reason: 'The built loom completes each authored recipe through work orders and jobs.' },
    magma_forge: { test: 'test/unit/workshops/magma.test.ts', reason: 'A built forge completes a magma-powered order, consumes no fuel, and blocks after losing magma.' },
    drying_rack: { test: 'test/unit/t552-making-do-drying.test.ts', reason: 'Haulers fill a built rack with a peat load and raw meat through the stepped wants pass; its days and dried forms follow DayPassed.' },
    smokehouse: { test: 'test/unit/t552-making-do-drying.test.ts', reason: 'A built smokehouse smokes five boar meat through a stepped work order, and a dwarf nearby smells it; recipe-smoke runs both recipes.' },
    kiln: { test: 'test/unit/t553-making-do-kiln.test.ts', reason: 'A kiln placed by command is built of blocks by a mason and fires a brick through a work order; recipe-smoke runs every kiln recipe.' },
    magma_kiln: { test: 'test/unit/t553-making-do-kiln.test.ts', reason: 'A built magma kiln fires glass, potash, bone ash and clay through work orders with no fuel.' },
    mechanic: { test: 'test/unit/workshops/recipe-smoke.test.ts', reason: 'The built mechanic completes each authored recipe through work orders and jobs.' },
    beehive: { test: 'test/unit/t555-making-do-hives.test.ts', reason: 'A hive placed by command on the outdoor soil is accepted and refused underground; a built hive by a meadow makes a comb over stepped days and keeps it through a save.' },
    candle_stand: { test: 'test/unit/t563-making-do-candles.test.ts', reason: 'Haulers feed a built stand tallow candles through the stepped wants pass; it lights its 3×3 and burns a candle over seven stepped days; a maintain order at the craftsdwarf keeps it fed.' },
    lantern: { test: 'test/unit/t563-making-do-candles.test.ts', reason: 'A built lantern lights its 3×3 and stays lit over thirty stepped days; a hidden creature beside it is spotted two tiles farther.' },
    nest_box: { test: 'test/unit/animals/products.test.ts', reason: 'A built nest holds an egg until the standing collection order is enabled during step.' },
    spike_trap: { test: 'test/unit/defense/defense.test.ts', reason: 'An installed spike trap damages a crossing creature when toggled through stepped defense.' },
    tannery: { test: 'test/unit/workshops/recipe-smoke.test.ts', reason: 'The built tannery completes each authored recipe through work orders and jobs.' },
  },
};

describe('T-157 stepped-world catalog inventory', () => {
  it('reaches every entry or names the concrete stepped test or open task that owns it', () => {
    const recorder = recordWorlds();
    try {
      const ids = Object.values(modules).map(({ default: scenario }) => scenario.id);
      for (const id of longScenarios) expect(ids, `named long scenario ${id}`).toContain(id);
      for (const path of Object.keys(modules).sort()) {
        const scenario = modules[path]!.default;
        if (isLong(scenario.id)) continue;
        // A scenario that is todo for a recorded fault (T-331: a failed end invariant) does not run.
        if (scenario.todo !== undefined) continue;
        runScenario(scenario);
      }
      const registry = new TestWorld({ seed: 't157-catalog', world: 'flat-test', embark: 'none' }).game.registry;
      const rows = (name: string): string[] => [...registry.table(name).ids()];
      const missing = {
        commands: COMMAND_TYPES.filter((id) => !recorder.coverage.commands.has(id)),
        events: EVENT_TYPES.filter((id) => !recorder.coverage.events.has(id)),
        jobs: rows('jobTypes').filter((id) => !recorder.coverage.jobs.has(id)),
        buildings: rows('buildings').filter((id) => !recorder.coverage.buildings.has(id)),
      };
      const catalog = { commands: [...COMMAND_TYPES], events: [...EVENT_TYPES], jobs: rows('jobTypes'), buildings: rows('buildings') };
      const uncovered: Record<string, string[]> = {};
      for (const kind of ['commands', 'events', 'jobs', 'buildings'] as const) {
        for (const [id, exception] of Object.entries(exceptions[kind])) {
          expect(catalog[kind], `exception ${kind}/${id} is still a catalog entry`).toContain(id);
          expect(exception.reason.trim().length, `${kind}/${id} has a reason`).toBeGreaterThan(0);
          if (exception.test) expect(existsSync(exception.test), `${kind}/${id}: ${exception.test}`).toBe(true);
          if (exception.task) expect(readFileSync('docs/backlog.md', 'utf8')).toContain(`| ${exception.task} |`);
          expect(exception.test || exception.task || (kind === 'events' && id === 'WorldGenerated')).toBeTruthy();
        }
        uncovered[kind] = missing[kind].filter((id) => !exceptions[kind][id]);
      }
      console.log('T-157 scenario coverage:', JSON.stringify(Object.fromEntries(
        Object.entries(recorder.coverage).map(([kind, ids]) => [kind, [...ids].sort()]))));
      expect(uncovered).toEqual({ commands: [], events: [], jobs: [], buildings: [] });
    } finally {
      recorder.dispose();
    }
  }, 600_000);
});
