// Emberhold: its people, factions' quests and services (Emberforge, gem sockets). Registers itself into the
// shared NPC_DEFS / SCRIPTS / QUESTS tables, so it is imported once by GameScene.
import { S } from '../systems/state.js';
import { say, choose } from '../systems/dialogue.js';
import { bus } from '../systems/bus.js';
import { sfx } from '../audio/sfx.js';
import { NPC_DEFS, SCRIPTS } from './dialogue.js';
import { QUESTS, TARGETS } from './quests.js';
import { startQuest, finishQuest } from '../systems/quests.js';
import { ITEMS } from './items.js';
import { addItem, removeItem, count, addGold } from '../systems/inventory.js';
import { buyMenu, sellMenu, repairMenu, reforgeMenu, gearUpgradeMenu, buyUpgrade, enchantMenu, pick, statLines, ascendMenu } from './services.js';
import { listScreen } from '../scenes/ShopScene.js';
import { addRep, rep, repTier, bestHelp, FACTIONS, FACTION_IDS } from './factions.js';
import { socketCount, socketed, insertGem, removeGem, gemList, runeSlot, runeOf, runeList, setRune, unsetRune, nextGrade, fuseCost, fuseGems } from '../systems/sockets.js';
import { recalc } from '../systems/stats.js';
import { maxLevel } from '../systems/upgrades.js';
import { own } from '../systems/instances.js';
import { companionStory } from './companionquests.js';
import { setSummary } from '../systems/sets.js';
import { EMBERHOLD } from './emberhold_map.js';
import { heartsHeld } from './hearts.js';
import { setCompanion } from '../systems/companion.js';
import { SEAL_QUESTS, sealCount } from './chapter3.js';
import { TUNE } from './tuning.js';
import { getRegion } from './maps.js';
import { fromOn, nearestOf } from '../world/questmarks.js';

const def = (id, name, tex = id) => { NPC_DEFS[id] = { name, tex: 'spr_' + tex }; };
const cyc = (key, lines) => { const n = S.flags[key] || 0; S.flags[key] = n + 1; return lines[n % lines.length]; };
const frostheart = () => S.flags.ending || null;   // Chapter 1: 'give' | 'keep' | 'sell' (what became of the Frostheart)
const winter = () => S.flags.finale || null;        // Chapter 2: 'thaw' | 'warden' | 'crown' (what became of the Winter)

// ---------------------------------------------------------------------------------------------------- quests
QUESTS.silence = {
  title: 'The Silent Mines', giver: "Orrin Flintbeard", desc: "The lanterns along the Deep Mines went out one by one, and the Delvers who followed them never came back. Orrin wants to know what sleeps below.",
  short: (q) => (S.flags.kragnarDead ? "Tell Orrin what you found" : S.flags.minesEntered ? 'Reach the lair of Kragnar' : 'Descend into the Deep Mines'),
  objectives: (q) => [
    { t: 'Descend into the Deep Mines (the gate by the Delvers\' Quarter)', done: !!S.flags.minesEntered || q.status === 'done' },
    { t: 'Defeat Kragnar the Hollowed', done: !!S.flags.kragnarDead || q.status === 'done' },
    { t: 'Report to Orrin Flintbeard', done: q.status === 'done' },
  ],
};
QUESTS.anvilcore = {
  title: 'A Core for the Anvil', giver: 'Brannoch Redhammer', desc: "Brannoch swears the first Emberforged gear needs a heart of the lode itself: the glowing core that Kragnar carries. Bring it to the Great Anvil and he will teach you the craft.",
  short: () => (count('kragnar_core') > 0 ? 'Bring the core to Brannoch' : 'Take the core from Kragnar'),
  objectives: (q) => [
    { t: "Take Kragnar's Core from the lair under the mines", done: count('kragnar_core') > 0 || q.status === 'done' },
    { t: 'Bring it to Brannoch Redhammer', done: q.status === 'done' },
  ],
};
QUESTS.roadwatch = {
  title: 'The Ashen Road', giver: 'Captain Hesper Thorne', desc: 'Bandits and worse have overrun the road between the Hollow Reach and Emberhold. Captain Thorne will not rest until three strongholds on the Ashen Peaks are cleared.',
  short: () => `Clear strongholds on the Ashen Peaks ${Math.min(3, ashenCleared())}/3`,
  objectives: () => [{ t: `Clear camps, towers or champions in the Ashen Peaks (${Math.min(3, ashenCleared())}/3)`, done: ashenCleared() >= 3 }, { t: 'Report to Captain Thorne', done: S.quests.roadwatch.status === 'done' }],
};
export const ashenCleared = () => Object.keys(S.bounty || {}).filter((k) => k.startsWith('ashen_') && S.bounty[k]).length;
TARGETS.silence = () => (S.flags.kragnarDead ? { map: 'emberhold', x: 59, y: 43 } : { map: 'emberhold', x: EMBERHOLD.mines.x, y: EMBERHOLD.mines.y });
TARGETS.anvilcore = () => (count('kragnar_core') > 0 ? { map: 'emberhold', x: EMBERHOLD.forge.x, y: EMBERHOLD.forge.y } : { map: 'emberhold', x: EMBERHOLD.mines.x, y: EMBERHOLD.mines.y });
TARGETS.roadwatch = () => {      // the nearest stronghold still standing, then Captain Thorne
  const p = ashenCleared() < 3 && nearestOf(getRegion('ashen').pois.filter((q) => ['camp', 'tower', 'champion'].includes(q.kind) && !S.bounty?.[q.id]), fromOn('ashen'));
  return p ? { map: 'ashen', x: p.x, y: p.y + 2 } : { map: 'emberhold', x: 9, y: 31 };
};

// ---------------------------------------------------------------------------------------------------- people
def('hesper', 'CAPT. THORNE', 'hesper'); def('corvin', 'WARDEN CORVIN', 'corvin'); def('pell', 'PELL', 'pell'); def('rook', 'ROOK', 'rook');
def('dunmar', 'DUNMAR', 'dunmar'); def('hildsoot', 'BRENNA SOOT', 'hildsoot'); def('nessa', 'NESSA', 'nessa'); def('varro', 'VARRO', 'varro');
def('ketil', 'KETIL', 'ketil'); def('aurel', 'SISTER AUREL', 'aurel'); def('brisa', 'MOTHER BRISA', 'brisa'); def('goran', 'OLD GORAN', 'goran');
def('garrow', 'GARROW PITT', 'garrow'); def('ysolde', 'MATRIARCH YSOLDE', 'ysolde'); def('thessaly', 'THESSALY', 'thessaly');
def('brannoch', 'BRANNOCH', 'brannoch'); def('isolt', 'KERRA', 'isolt'); def('tamsin', 'TAMSIN', 'tamsin'); def('orrin', 'ORRIN', 'orrin'); def('maelis', 'MAELIS', 'maelis');

const standing = () => FACTION_IDS.map((f) => `${FACTIONS[f].short}: ${repTier(f)}`).join('   ');

SCRIPTS.hesper = async function hesper() {
  const N = 'Captain Thorne', q = S.quests.roadwatch;
  if (q.status === 'active' && ashenCleared() >= 3) {
    await say(N, 'Three strongholds down. The road breathes again. You have the Wardens\' thanks, and something better than thanks.');
    await say(N, 'Take the Wardens\' seal. We have not given it to an outsider in my lifetime. Ysolde will know it.');
    addItem('seal_wardens');
    addGold(250); addRep('wardens', 25); addItem('warden_pennant'); finishQuest('roadwatch'); return;
  }
  if (q.status === 'inactive') {
    await say(N, winter() ? 'You wear the mark of the Winter\'s ending. Tell me, which did you choose? ...No. Do not tell me. I want to look at your face when I decide what to think.' : 'Halt. State your business in Emberhold, and your business on the road.');
    await say(N, 'The Ashen road is overrun. Camps, towers, things that do not sleep. Clear three strongholds and I will see the Wardens remember your name.');
    const c = await choose(['I will clear the road.', 'Not today.']);
    if (c === 0) { startQuest('roadwatch'); await say(N, 'Good. Look for smoke, and for fires that do not warm anyone.'); }
    return;
  }
  await say(N, cyc('hesperN', ['The wall holds. It always holds, until the morning it does not.', `Your standing with us: ${repTier('wardens')}.`, 'Corvin lost his company on the wall when the cold came. Be kind to him; he will not ask.']));
};
SCRIPTS.corvin = async function corvin() {
  await say('Corvin', cyc('corvinN', ['I was on the Ashen wall when the Frost came down. We were sixty. I walked home with nine.', winter() === 'thaw' ? 'They say the Winter broke. It did not break. It was let go. Remember the difference.' : winter() === 'crown' ? 'The cold does not forget. Now it has a face, and the face is yours.' : 'The cold does not forget.', 'Do not thank me for the watch. Thank the ones who are not here to keep it.']));
};
SCRIPTS.pell = async function pell() {
  const N = 'Pell';
  if (S.follower && S.companion === 'pell') {
    const c = await choose(['Wait here in Emberhold', 'Keep following', 'Chat', 'Orders']);
    if (c === 3) { const { giveOrders } = await import('./dialogue.js'); await giveOrders(N); return; }
    if (c === 0) { setCompanion(null); await say(N, 'I will be at the Last Lantern. Whistle, and I will come running. Probably.'); }
    else if (c === 2) { if (!(await companionStory(N))) await say(N, cyc('pellFN', ['I count steps. Forty-one since the last torch. Forty-two. This is how I stay calm.', 'Do I get a cut of the gold? I get a cut of the gold. Excellent. You are a saint.', 'Do not tell Orrin I left the shaft. Tell him I was scouting. Boldly.'])); }
    return;
  }
  if (S.quests.silence.status === 'done' || rep('delvers') >= 20) {
    await say(N, 'You cleared the mines! I was going to say I knew you would, but I was actually hiding behind a barrel. A very good barrel.');
    await say(N, 'Take me with you. I stab things from behind, I find extra coin, and I have never once gotten us lost. Statistically.');
    const c = await choose(['Come along, Pell.', 'Not today.']);
    if (c === 0) { setCompanion('pell'); await say(N, 'Wonderful! I will keep to your heels. And your pockets. For safekeeping. Of the gold I find. For you.'); }
    return;
  }
  await say(N, cyc('pellN', ['Pell Quickpick! Fastest hands in the Delvers! Ask anyone. Well. Ask anyone alive.', 'Shortcut to the mines? Through the market, past the fish stall that does not sell fish. Do not ask.', 'If I had a coin for every cave-in I walked out of, I would have... one coin. A very heavy one.', 'Once the mines are safe, come find me. I will make myself useful. I have a plan. The plan is: be useful.']));
};
SCRIPTS.rook = async function rook() {
  const N = 'Rook', wares = [{ id: 'lockpick', price: 22, n: 2, name: 'Lockpick x2' }, { id: 'hp_potion_g', price: 90 }, { id: 'gem_topaz', price: 160, once: true }, ...(rep('delvers') >= 20 ? [{ id: 'gem_bloodstone', price: 240, once: true }] : [])];
  await say(N, cyc('rookN', ['Quiet. Everyone here is loud, which is how I know who is listening.', 'Honest prices for dishonest goods. Care to look?']));
  const c = await choose(['Buy', 'Sell', 'Leave']);
  if (c === 0) await buyMenu(N, wares); else if (c === 1) await sellMenu(N);
};
SCRIPTS.dunmar = async function dunmar() {
  const N = 'Dunmar', wares = ['gem_ruby', 'gem_sapphire', 'gem_emerald', 'gem_amber', 'gem_onyx'].map((id) => ({ id, price: ITEMS[id].value + 20, once: false }));
  await say(N, 'Every stone has a voice. Rubies shout. Sapphires hum. Onyx just... waits. Tamsin sets them; I cut them. Buy, sell, or just listen.');
  const c = await choose(['Buy gems', 'Sell', 'Leave']);
  if (c === 0) await buyMenu(N, wares); else if (c === 1) await sellMenu(N);
};
SCRIPTS.hildsoot = async function hildsoot() {
  const N = 'Brenna Soot', wares = [{ id: 'hp_potion', price: 30 }, { id: 'mp_potion', price: 30 }, { id: 'sp_potion', price: 26 }, { id: 'hp_potion_g', price: 85 }];
  await say(N, 'Soot-black and proud of it. Everything in Emberhold ends up in my cauldron eventually.');
  const c = await choose(['Buy potions', 'Sell', 'Leave']);
  if (c === 0) await buyMenu(N, wares); else if (c === 1) await sellMenu(N);
};
SCRIPTS.nessa = async function nessa() {
  await say('Nessa', cyc('nessaN', ['Stew! Hot stew! The mountain keeps the pot warm for free.', 'Eat something. You look like a candle in a draught.', 'The Delvers swear by my pies. The Wardens swear at them. Everyone comes back.']));
  if (!S.flags.nessaFed) { S.flags.nessaFed = true; S.hp = S.maxHp; bus.emit('toast', 'A WARM BOWL OF STEW', 8); }
};
SCRIPTS.varro = async function varro() {
  await say('Varro', cyc('varroN', ['The pit is closed on holy days. Today is not a holy day. Today is a payday.', 'I fought forty bouts. Won thirty-nine. Do not ask about the fortieth.', 'The Hollow Arena in the village belongs to my cousin. Distant cousin. Loud family.']));
};
SCRIPTS.ketil = async function ketil() {
  const lines = [
    'Sing, O smiths of Emberhold, for the first fire sleeps, and the first fire dreams of you!',
    'Five Hearts the Kings did bind, one chain the Anvil wrought; the Winter wore them, the Winter fought, the Winter lost the fight...',
    winter() === 'crown' ? 'And a crown of rime now walks the Reach, and the frost bows its head; I will not sing that song. Not today.' : winter() === 'thaw' ? 'And the Winter walked north on its own two feet, and the Reach learned the word for summer!' : winter() === 'warden' ? 'And the Winter sleeps on a leash of light, and its warden walks among us; hush, now, hush, or it will hear!' : 'Ask me what the Winter cost, and I will tell you in gold. Ask me what it was worth, and I will not answer.',
  ];
  await say('Ketil', cyc('ketilN', lines));
};
SCRIPTS.aurel = async function aurel() {
  const N = 'Sister Aurel';
  await say(N, cyc('aurelN', ['The First Flame does not ask for prayer. Only that someone keeps it company.', 'Every Heart the Kings bound was a flame, once. We are the ones who remember which.', heartsHeld() >= 4 ? 'You carry four Hearts. I can feel them from here. Be gentle with them. They remember being whole.' : 'Go well. Come back with ashes on your boots and a story.']));
};
SCRIPTS.brisa = async function brisa() {
  await say('Mother Brisa', 'A house on Ashfall Street, with a hearth that never dies and a bed that never creaks. Five hundred gold. The door by the stalls.');
};
SCRIPTS.goran = async function goran() {
  const N = 'Old Goran', q = S.quests.missingpage;
  if (q.status === 'inactive' && S.flags.metYsolde) {
    await say(N, 'You have been asking what the chain was made of. Sit. I will tell you, because Brannoch will not, and Ysolde cannot.');
    await say(N, 'My master\'s master\'s master cut a page from the Book of Chains, the night he finished the chain. He carried it to his forge on the Ashen Peaks and never came down.');
    await say(N, 'That forge is a cold ruin now, an old foundry among the crags. If the page is anywhere, it is under his anvil. Read it, then tell Brannoch. It is the Court\'s shame to carry.');
    const c = await choose(['I will find the page.', 'Not now.']);
    if (c === 0) { startQuest('missingpage'); await say(N, 'Go gently. He was a better smith than any of us, and a worse liar.'); }
    return;
  }
  if (q.status === 'active') { await say(N, S.lore?.foundry ? 'You have read it. I can see it on you. Go to Brannoch.' : 'The old foundry, on the Peaks, among the cold anvils. Under the anvil. Do not make me say it twice.'); return; }
  await say(N, cyc('goranN', [
    'My master\'s master\'s master was the Court\'s smith when the Kings came. We still keep his tongs. Do you know what he made the chain from? Not iron.',
    'The Hollow Kings brought him a sack of something grey and warm. They said: bind the Winter. He never asked what it was. Brannoch still does not know.',
    frostheart() === 'sell' ? 'You sold the Frostheart to a potion-seller, I hear. Gold for a god\'s heart. That is an old way of ending, and it never ends.' : S.quests.missingpage?.status === 'done' ? 'You found the page. So now you know: it was never iron. The Kings chained a fire to hold a frost, and the fire has been patient ever since.' : 'The chain held for a thousand years. Ask yourself what holds a chain that long.',
  ]));
};
SCRIPTS.garrow = async function garrow() {
  const N = 'Garrow Pitt';
  if (S.flags.kragnarDead) { await say(N, 'The lanterns are lit. All of them. I walked the whole shaft and not one went out. I owe you a drink, and my mother owes you a prayer.'); return; }
  await say(N, cyc('garrowN', ['The lift is down. The shaft is dark. We do not send anyone below until the lanterns relight.', 'Something is digging down there. Not us. Not anyone I know.', 'Take a torch. Take two. Do not take Pell.']));
};
SCRIPTS.thessaly = async function thessaly() {
  const N = 'Thessaly';
  await say(N, cyc('thessalyN', ['The archive holds every treaty, every ledger and every lie. Mostly the lies. They are better written.', S.quests.missingpage?.status === 'done' ? 'Goran told me where the page went. It says: when the Winter is loosed, the First Fire must be asked a question. It says only that someone must be brave enough to answer.' : 'There is a page missing from the Book of Chains. It was cut out, cleanly, by someone who could read it.', winter() ? 'Your choice at the Throne is recorded. In pencil. Everything is pencil until a century passes.' : 'If you decide the Winter\'s fate, I would like to be the one to write it down.']));
};
SCRIPTS.ysolde = async function ysolde() {
  const N = 'Matriarch Ysolde';
  if (!S.flags.metYsolde) {
    S.flags.metYsolde = true;
    await say(N, 'So. The Reach sends a dreamer. I have waited a long while to see what the Hollow Kings left behind.');
    await say(N, S.flags.finale === 'thaw' ? 'You set the Winter free. Our furnaces burned three days brighter for it. Gratitude is a cheap word; you will have it anyway.' : S.flags.finale === 'warden' ? 'You bound the Winter again, and stand its warden. I am relieved, and I am afraid, and I would like it noted that both are true.' : 'You carry the Winter\'s crown. Say nothing. I am deciding whether to be afraid, and I would like to finish.');
    await say(N, 'You will want to know what the chain was made of. Ask the Court. Watch their faces when you do.');
    await say(N, 'The Forge of the First Fire lies on the Ashen Peaks, sealed by the three houses of this city. Win a seal from each: the Delvers, the Court, the Wardens. Then come back, and I will open it.');
    return;
  }
  const c = await choose(['What does the Court want?', 'The Forge and the seals', `Standing (${FACTION_IDS.map((f) => repTier(f)[0]).join('/')})`, 'Leave']);
  if (c === 0) await say(N, 'The Anvil Court wants what it has always wanted: that what is forged here holds. The Delvers want ore. The Wardens want rest. I would like all three.');
  else if (c === 1) {
    if (S.flags.finalChoice) { await say(N, 'The Forge is quiet. Whatever you decided, you decided for all of us. I will keep the record. In ink.'); return; }
    if (S.flags.forgeOpen) { await say(N, 'The door stands open on the Ashen Peaks. Go well. Bring something back, even if it is only a lesson.'); if (!bestHelp()) await say(N, 'And if you mean to bind it, you will need a house that trusts you to the end of the chain. None does yet.'); return; }
    const n = sealCount();
    if (n < 3) {
      const miss = [['delvers', 'the Delvers (The Silent Mines)'], ['anvil', 'the Court (The Missing Page)'], ['wardens', 'the Wardens (The Ashen Road)']].filter(([f]) => S.quests[SEAL_QUESTS[f]]?.status !== 'done').map((x) => x[1]).join(', ');
      await say(N, `Seals ${n} of 3. I still wait on ${miss}.`);
    } else {
      await say(N, 'Three seals. Three houses behind you. That has not happened in my lifetime.');
      S.flags.forgeOpen = true; sfx.play('quest'); bus.emit('toast', 'THE FORGE OF THE FIRST FIRE IS OPEN', 12);
      await say(N, 'The door is on the Ashen Peaks, far to the east, past the roads the Wardens cleared. Take the best you have forged. It will not be enough, and that is the point.');
      await say(N, 'If you mean to bind it, you will need a house that trusts you to the end of the chain.');
    }
  } else if (c === 2) await say(N, standing());
};
SCRIPTS.isolt = async function isolt() {
  await say('Kerra', cyc('isoltN', ['Master Brannoch says I hit the metal like I am angry at it. I tell him that is the technique.', 'One day I will forge something that sings. For now I make nails. Excellent nails.']));
};
SCRIPTS.maelis = async function maelis() {
  const N = 'Maelis';
  const rumours = [
    'They say the dragon\'s ash falls on the Peaks every autumn. Good for the soil. Terrible for the laundry.',
    'A Warden swears he saw the Winter itself walking the old road with a lantern. It was Pell. Pell does that.',
    'The Anvil Court has not left the Hall for two nights. Something in the archive has them rattled.',
    'If you want to learn who in this city owes whom, buy a round for the Delvers and sit very still.',
  ];
  await say(N, 'The Last Lantern. We have ale, stew, and secrets, in that order of price.');
  const c = await choose(['Hear a rumour', 'Rest (30G)', 'Leave']);
  if (c === 0) await say(N, cyc('maelisN', rumours));
  else if (c === 1) {
    if (S.gold < 30) { sfx.play('deny'); await say(N, 'Thirty. I do not run a charity. I run a tavern.'); return; }
    S.gold -= 30; S.hp = S.maxHp; S.mp = S.maxMp; S.sp = S.maxSp; sfx.play('levelup'); bus.emit('toast', 'YOU REST AT THE LAST LANTERN', 8);
  }
};
SCRIPTS.orrin = async function orrin() {
  const N = 'Orrin', q = S.quests.silence;
  if (q.status === 'active' && S.flags.kragnarDead) {
    await say(N, 'Kragnar. Our King under the Lode. So that is who dug. ...He was not a monster. He was a miner who would not stop.');
    await say(N, 'The Guild owes you a debt that does not fit in a purse. Take this anyway.');
    await say(N, 'And this. The Delvers\' seal, cut from the first lantern\'s iron. Ysolde will know it.');
    addItem('seal_delvers');
    addGold(300); addItem('gem_ruby', 2); addRep('delvers', 25); finishQuest('silence'); return;
  }
  if (q.status === 'inactive') {
    await say(N, 'You walk like a Delver and look like a ghost. Good. The mines have gone silent, and I have buried enough of my own to know what silence means.');
    await say(N, 'Go down. Find out what took the lanterns. I will make it worth the dark.');
    const c = await choose(['I will go down.', 'Not yet.']);
    if (c === 0) { startQuest('silence'); await say(N, 'The gate is by the quarter\'s east road. Light your lamp. Count your steps back.'); }
    return;
  }
  const c = await choose(['Guild goods', 'Standing', 'Leave']);
  if (c === 0) {
    const wares = [{ id: 'ash_iron', price: 36, n: 3, name: 'Ash Iron x3' }, ...(rep('delvers') >= 20 ? [{ id: 'ember_ore', price: 130, n: 2, name: 'Ember Ore x2' }] : []), { id: 'hp_potion_g', price: 85 }, ...(rep('delvers') >= 45 ? [{ id: 'gem_ruby', price: 150 }, { id: 'gem_onyx', price: 160 }] : [])];
    await buyMenu(N, wares);
  } else if (c === 1) await say(N, `${FACTIONS.delvers.name}: ${repTier('delvers')} (${rep('delvers')}). Trust runs deeper than gold, but only by a little.`);
};

// ---------------------------------------------------------------------------------------------------- the Emberforge
export const EMBERFORGE = [
  { id: 'ember_blade', mats: { ash_iron: 6, ember_ore: 2 }, gold: 300, need: null },
  { id: 'ember_axe', mats: { ash_iron: 6, ember_ore: 2 }, gold: 320, need: ['delvers', 20] },
  { id: 'ember_spear', mats: { ash_iron: 5, ember_ore: 2 }, gold: 300, need: ['wardens', 20] },
  { id: 'ember_dagger', mats: { ash_iron: 4, ember_ore: 2 }, gold: 280, need: ['smugglers', 20] },
  { id: 'ember_staff', mats: { ash_iron: 4, ember_ore: 3 }, gold: 340, need: null },
  { id: 'ember_halberd', mats: { ash_iron: 8, ember_ore: 3 }, gold: 400, need: ['anvil', 20] },
  { id: 'ember_helm', mats: { ash_iron: 6, ember_ore: 2 }, gold: 320, need: ['anvil', 20] },
  { id: 'ember_mail', mats: { ash_iron: 10, ember_ore: 3 }, gold: 480, need: ['anvil', 20] },
  { id: 'ember_bulwark', mats: { ash_iron: 8, ember_ore: 2 }, gold: 340, need: ['anvil', 20] },
];
export const canForge = (r) => !!S.flags.emberforged && (!r.need || rep(r.need[0]) >= r.need[1]);
// Forge one Emberforged item. Returns 'ok', 'locked' (needs the core or the faction's trust) or 'short' (materials / gold).
export function forgeEmber(id) {
  const r = EMBERFORGE.find((x) => x.id === id);
  if (!r || !canForge(r)) return 'locked';
  if (S.gold < r.gold || !Object.entries(r.mats).every(([m, n]) => count(m) >= n)) return 'short';
  S.gold -= r.gold; for (const [m, n] of Object.entries(r.mats)) removeItem(m, n);
  addItem(r.id, 1, true);
  // the Great Anvil sometimes sings: a masterwork comes out already tempered twice over
  // (PR-08: the new copy itself, not one you already had)
  if (Math.random() < 0.15 + (S.rep?.anvil >= 45 ? 0.1 : 0)) { S.upgrades[own(r.id, false)] = 2; S.flags.lastMasterwork = r.id; bus.emit('toast', 'MASTERWORK! TEMPERED +2', 13); }
  return 'ok';
}
export async function emberforgeMenu(who) {
  await listScreen({
    title: 'THE EMBERFORGE', hint: 'E FORGE   ESC DONE',
    rows: () => EMBERFORGE.map((r) => {
      const it = ITEMS[r.id], have = Object.entries(r.mats).every(([m, n]) => count(m) >= n), ok = canForge(r) && have && S.gold >= r.gold;
      const lock = !S.flags.emberforged ? 'NEEDS THE CORE' : r.need && rep(r.need[0]) < r.need[1] ? `NEEDS ${FACTIONS[r.need[0]].short} ${r.need[1]}` : null;
      return {
        id: r.id, name: it.name, tag: r.gold + 'G', ok, tagCol: ok ? 13 : 11, sub: lock || (ok ? 'READY' : 'NEED MATERIALS'),
        lines: [...statLines(r.id), ...Object.entries(r.mats).map(([m, n]) => [`${ITEMS[m].name.toUpperCase()} ${count(m)}/${n}`, count(m) >= n ? 8 : 11]), [`GOLD ${S.gold}/${r.gold}`, S.gold >= r.gold ? 8 : 11]],
        desc: it.desc,
      };
    }),
    onSelect: (i, ui) => {
      const res = forgeEmber(EMBERFORGE[i].id);
      if (res === 'locked') { sfx.play('deny'); ui.say('THE FORGE WILL NOT WAKE FOR YOU YET', 11); }
      else if (res === 'short') { sfx.play('deny'); ui.say('NEED MORE MATERIALS OR GOLD', 11); }
      else { sfx.play('forge'); bus.emit('toast', 'EMBERFORGED: ' + ITEMS[EMBERFORGE[i].id].name.toUpperCase(), 12); ui.say('FORGED', 8); }
    },
  });
}

// Faction armoury: gear sold only to those the faction trusts. Pieces form sets (see systems/sets.js).
export const ARMOURY = [
  { id: 'court_plate', need: ['anvil', 45], gold: 700 }, { id: 'court_hammer', need: ['anvil', 45], gold: 520 }, { id: 'court_signet', need: ['anvil', 75], gold: 480 }, { id: 'court_helm', need: ['anvil', 45], gold: 560 },
  { id: 'delver_hauberk', need: ['delvers', 45], gold: 620 }, { id: 'delver_pick', need: ['delvers', 45], gold: 500 }, { id: 'delver_charm', need: ['delvers', 75], gold: 460 },
  { id: 'tidecaller_staff', need: ['tide', 75], gold: 540 }, { id: 'tide_coat', need: ['tide', 45], gold: 480 }, { id: 'tide_blade', need: ['tide', 45], gold: 520 }, { id: 'tide_charm', need: ['tide', 75], gold: 440 }, { id: 'tide_cap', need: ['tide', 45], gold: 380 },
  { id: 'smuggler_cloak', need: ['smugglers', 45], gold: 460 }, { id: 'smuggler_knife', need: ['smugglers', 45], gold: 420 },
  { id: 'warden_cuirass', need: ['wardens', 45], gold: 660 }, { id: 'warden_shield', need: ['wardens', 45], gold: 480 }, { id: 'warden_badge', need: ['wardens', 75], gold: 440 }, { id: 'warden_helm', need: ['wardens', 45], gold: 520 },
];
export const canBuyArmoury = (r) => rep(r.need[0]) >= r.need[1];
export function buyArmoury(id) {
  const r = ARMOURY.find((x) => x.id === id);
  if (!r || !canBuyArmoury(r)) return 'locked';
  if (S.gold < r.gold) return 'short';
  S.gold -= r.gold; addItem(id, 1, true); return 'ok';
}
export async function armouryMenu(who, only = null) {
  const list = only ? ARMOURY.filter((r) => only.includes(r.need[0])) : ARMOURY.filter((r) => ['anvil', 'delvers', 'wardens'].includes(r.need[0]));
  await listScreen({
    title: 'FACTION ARMOURY', hint: 'E BUY   ESC DONE',
    rows: () => list.map((r) => {
      const open = canBuyArmoury(r), ok = open && S.gold >= r.gold;
      return { id: r.id, name: ITEMS[r.id].name, tag: open ? `${r.gold}G` : `${FACTIONS[r.need[0]].short} ${r.need[1]}`, ok, sub: open ? (ok ? 'READY' : 'NEED GOLD') : 'NOT TRUSTED YET', lines: [...statLines(r.id), [setSummary().join(', ') || 'SETS GIVE BONUSES', 8]], desc: ITEMS[r.id].desc };
    }),
    onSelect: (i, ui) => {
      const res = buyArmoury(list[i].id);
      if (res === 'locked') { sfx.play('deny'); ui.say('THEY DO NOT TRUST YOU ENOUGH', 11); }
      else if (res === 'short') { sfx.play('deny'); ui.say('NEED MORE GOLD', 11); }
      else { sfx.play('buy'); ui.say('BOUGHT', 8); }
    },
  });
}
// Master tempering at the Great Anvil: +7 to +10, with Ember Ore and Heart Shards (the Emberhold smith does +4 to +6). Needs the Anvil Court's trust.
export function masterTemper(slot) {
  const id = S.equip[slot]; if (!id) return 'none';
  const lv = S.upgrades[id] || 0;
  if (lv < 6) return 'early';
  if (lv >= maxLevel()) return 'max';
  if (rep('anvil') < 45) return 'locked';
  return buyUpgrade(slot, maxLevel());
}
async function masterTemperMenu(who) {
  if (!S.flags.emberforged) { await say(who, 'The Great Anvil is still asleep. Wake it first.'); return; }
  if (rep('anvil') < 45) { await say(who, 'The Anvil Court does not trust you with the Great Anvil yet. Earn their trust first.'); return; }
  await say(who, 'Past +6 the metal needs the Anvil\'s own fire: Ember Ore, and a Heart Shard for the last two. Bring me what is worth tempering.');
  await gearUpgradeMenu(who, maxLevel());
}

SCRIPTS.brannoch = async function brannoch() {
  const N = 'Brannoch', q = S.quests.anvilcore, mp = S.quests.missingpage;
  if (mp?.status === 'active' && S.lore?.foundry) {
    await say(N, 'Goran sent you. I can tell by your face. ...Say it, then. What did the page say?');
    await say(N, 'Not iron. We forged the chain from the First Fire, which the Kings buried under this mountain so the world would never burn. When you loosened the Winter, you loosened the fire that held it.');
    await say(N, 'A thousand years of smiths, and not one of us asked why the chain was warm. The Court\'s seal. Take it. It is warm too. Now we both know why.');
    addItem('seal_court'); addRep('anvil', TUNE.story.pageRep); finishQuest('missingpage');
    return;
  }
  if (q.status === 'active' && count('kragnar_core') > 0) {
    await say(N, 'That is it. That is the core. Warm as a heartbeat.');
    removeItem('kragnar_core', 1); S.flags.emberforged = true; addRep('anvil', 25); addItem('ember_blade'); finishQuest('anvilcore');
    await say(N, 'The Great Anvil will wake for you now. Bring me Ash Iron and Emberheart Ore, and I will teach it your name. Take this blade; I made it while I waited.');
    return;
  }
  if (q.status === 'inactive') {
    await say(N, 'Hands like that have never held a hammer. Good. Fewer bad habits.');
    await say(N, 'The Great Anvil sleeps. It wakes for one thing: the core of Kragnar, the king under the lode. Fetch it, and I will give you gear no smith in the Reach can touch.');
    const c = await choose(['I will bring the core.', 'Later.']);
    if (c === 0) { startQuest('anvilcore'); await say(N, 'Kragnar is below the mines. Do not hit him with anything that rusts.'); }
    return;
  }
  for (;;) {
    const c = await choose(['Emberforge', 'Temper gear', 'Repair / reforge', 'Enchant', 'Armoury and master temper', 'Leave']);
    if (c === 0) await emberforgeMenu(N);
    else if (c === 1) await gearUpgradeMenu(N, 6);
    else if (c === 2) { const s = await choose(['Repair', 'Reforge', 'Back']); if (s === 0) await repairMenu(N); else if (s === 1) await reforgeMenu(N); }
    else if (c === 3) await enchantMenu(N);
    else if (c === 4) { const a = await choose(['Faction armoury', 'Master temper', 'Ascend gear', 'Back']); if (a === 0) await armouryMenu(N); else if (a === 1) await masterTemperMenu(N); else if (a === 2) { if (!S.flags.emberforged) await say(N, 'The Great Anvil is still asleep. Wake it first.'); else await ascendMenu(N); } }
    else return;
  }
};

// ---------------------------------------------------------------------------------------------------- gem sockets
export async function socketMenu(who) {
  const slots = ['weapon', 'offhand', 'bow', 'armor'].filter((sl) => S.equip[sl] && (socketCount(S.equip[sl]) > 0 || runeSlot(S.equip[sl])));
  if (!slots.length) { await say(who, 'Nothing you carry has a socket worth the name. Wear something with some steel in it.'); return; }
  bus.emit('tip', 'socket');                                       // NP16: the first visit explains sockets (bus 'tip', features/hud_tips.js)
  for (;;) {
    const labels = slots.map((sl) => { const id = S.equip[sl]; return `${ITEMS[id].name} (${socketed(id).filter(Boolean).length}/${socketCount(id)}${runeSlot(id) ? (runeOf(id) ? ' R' : ' r') : ''})`; });
    const i = await pick(labels, 'Done');
    if (i < 0) return;
    for (;;) {
      // re-read every time: setting a gem can make the worn copy its own item (PR-08)
      const id = S.equip[slots[i]], a = socketed(id), opts = a.map((g, k) => (g ? `Remove ${ITEMS[g].name}` : `Set a gem (socket ${k + 1})`));
      if (runeSlot(id)) opts.push(runeOf(id) ? `Remove ${ITEMS[runeOf(id)].name}` : 'Set a rune');
      const k = await pick(opts, 'Back');
      if (k < 0) break;
      if (k === a.length) {                                       // the rune slot
        if (runeOf(id)) { unsetRune(id); recalc(); sfx.play('equip'); continue; }
        const rs = runeList(id);
        if (!rs.length) { await say(who, 'You have no rune that fits this. Weapons take weapon runes, armour takes armour runes.'); continue; }
        const r = await pick(rs.map((x) => `${ITEMS[x].name} x${count(x)}`), 'Back');
        if (r >= 0 && setRune(id, rs[r])) { recalc(); sfx.play('forge'); bus.emit('toast', `${ITEMS[rs[r]].name.toUpperCase()} SET`, 15); }
        continue;
      }
      if (a[k]) { removeGem(id, k); recalc(); sfx.play('equip'); continue; }
      const gems = gemList();
      if (!gems.length) { await say(who, 'You have no gems. Dunmar sells them. The mines give them.'); continue; }
      const g = await pick(gems.map((x) => `${ITEMS[x].name} x${count(x)}`), 'Back');
      if (g < 0) continue;
      if (insertGem(id, gems[g])) { recalc(); sfx.play('forge'); bus.emit('toast', `${ITEMS[gems[g]].name.toUpperCase()} SET`, 15); }
    }
  }
}
// PR-23: three gems of a grade become one of the next (Flawless, then Royal)
async function fuseMenu(who) {
  const list = () => gemList().filter((g) => nextGrade(g));
  if (!list().length) { await say(who, 'Three alike and I can make one better. Bring me three.'); return; }
  await listScreen({
    title: 'FUSE GEMS', hint: 'E FUSE THREE   ESC DONE', empty: 'NO GEMS TO FUSE',
    rows: () => list().map((g) => { const nx = nextGrade(g), ok = count(g) >= 3 && S.gold >= fuseCost(g); return { id: g, name: ITEMS[g].name, tag: fuseCost(g) + 'G', ok, tagCol: ok ? 13 : 11, sub: 'INTO ' + ITEMS[nx].name.toUpperCase(), lines: [[`HAVE ${count(g)} / 3`, count(g) >= 3 ? 8 : 11], [ITEMS[nx].desc.toUpperCase().slice(0, 38), 5]] }; }),
    onSelect: (i, ui) => { const g = list()[i]; if (!g) return; const nx = fuseGems(g); if (!nx) { sfx.play('deny'); ui.say('NEED THREE AND THE GOLD', 11); return; } sfx.play('forge'); ui.say('FUSED: ' + ITEMS[nx].name.toUpperCase(), 15); },
  });
}
SCRIPTS.tamsin = async function tamsin() {
  const N = 'Tamsin';
  await say(N, cyc('tamsinN', ['A stone is a promise the earth made in a hurry. I just remind it.', 'Rubies for the blade, onyx for the plate, sapphires for the mind. Amber if you are tired of being tired.', 'Do not ask me what the runes say. Ask me what they want.']));
  const c = await choose(['Set or remove gems', 'Fuse gems', 'Buy stones', 'Leave']);
  if (c === 0) await socketMenu(N);
  else if (c === 1) await fuseMenu(N);
  else if (c === 2) await buyMenu(N, [{ id: 'gem_topaz', price: 150 }, { id: 'gem_amber', price: 110 }, { id: 'gem_sapphire', price: 120 }, { id: 'rune_ignite', price: 220 }, { id: 'rune_rime', price: 220 }, { id: 'rune_storm', price: 240 }, { id: 'rune_drain', price: 260 }, { id: 'rune_thorns', price: 240 }, { id: 'rune_ward', price: 240 }]);
};
