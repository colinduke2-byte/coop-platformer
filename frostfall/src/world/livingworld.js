// Round 4: the world goes on without you. Extra wandering events (a wounded traveller, wolves hunting a deer,
// raiders at a hamlet). Cleared camps are retaken every few days (WQ15/WQ20: world/reoccupy.js). Mixed into GameScene; hooked from worldEvents().
import { T } from '../config.js';
import { S, onStateReset } from '../systems/state.js';
import { bus } from '../systems/bus.js';
import { sfx, music } from '../audio/sfx.js';
import { tierIn } from './worldgen.js';
import { chills } from './weather.js';
import { setEventMark, clearEventMark } from './questmarks.js';
import { regionOfMap, REGIONS } from '../data/regions.js';
import { NPC_DEFS, SCRIPTS } from '../data/dialogue.js';
import { say, choose } from '../systems/dialogue.js';
import { addItem, addGold } from '../systems/inventory.js';
import { dialogue } from '../systems/dialogue.js';
import { makeGenItem } from '../systems/genloot.js';
import Npc from '../entities/Npc.js';
import { isBlood } from '../systems/moon.js';
import { completeContract } from '../data/contracts.js';
import { applyStatus } from '../systems/status.js';
import { ITEMS } from '../data/items.js';
import { RestSpot } from '../entities/Props.js';
import Pickup from '../entities/Pickup.js';
import { TUNE } from '../data/tuning.js';

NPC_DEFS.wounded = { name: 'WOUNDED TRAVELLER', tex: 'spr_trapper' };
SCRIPTS.wounded = async function wounded() {
  const N = 'Traveller', sc = dialogue.hud.scene.get('Game');
  const w = sc.woundedEvt;
  if (!w || w.done) { await say(N, 'Go on without me. I will rest a while.'); return; }
  await say(N, 'Wolves... on the road. I crawled this far. If you have a potion to spare, I can pay.');
  const c = await choose([S.inv.hp_potion > 0 ? 'Give a health potion' : 'You have no potion', 'Leave him']);
  if (c !== 0 || !(S.inv.hp_potion > 0)) { await say(N, 'Then... go carefully.'); return; }
  S.inv.hp_potion--; w.done = true;
  const gold = addGold(TUNE.economy.rewards.wounded[0] + TUNE.economy.rewards.wounded[1] * w.tier, { quiet: true });
  addItem(makeGenItem(w.tier, Math.random, w.tier > 1 ? 1 : null));
  S.flags.helped = (S.flags.helped || 0) + 1;
  await say(N, `Bless you. Take this, ${gold} gold and a thing I took from a dead man. Tell them the ${regionOfMap(sc.mapId) === 'reach' ? 'Hollow Road is' : 'roads of ' + REGIONS[regionOfMap(sc.mapId)].name + ' are'} not safe.`);
  bus.emit('toast', `HELPED A TRAVELLER  +${gold} GOLD`, 13); sfx.play('quest');
};

NPC_DEFS.ghost_merchant = { name: 'PALE MERCHANT', tex: 'spr_trapper' };
SCRIPTS.ghost_merchant = async function ghostMerchant() {
  const N = 'Pale Merchant', sc = dialogue.hud.scene.get('Game');
  const g = sc.ghostEvt;
  if (!g || g.done) { await say(N, 'Dawn comes. I was never here.'); return; }
  await say(N, 'Cold hands, warm purse. I trade what the living forget. Bring me three moonpetals and I will give you something the dead kept.');
  const have = S.inv.moonpetal || 0;
  const c = await choose([have >= 3 ? 'Trade 3 moonpetals' : `Moonpetals: ${have}/3`, S.gold >= 80 ? 'Buy a moonlit draught (80g)' : 'Draught: 80g (too poor)', 'Leave']);
  if (c === 0 && have >= 3) {
    S.inv.moonpetal -= 3; g.done = true; g.life = Math.min(g.life, 20);
    addItem(makeGenItem(g.tier + 1, Math.random, 1)); S.flags.paleTrades = (S.flags.paleTrades || 0) + 1;
    await say(N, 'Pleasant. Wear it well. It remembers its last owner.');
    bus.emit('toast', 'THE PALE MERCHANT TRADED YOU A RELIC', 13); sfx.play('quest');
  } else if (c === 1 && S.gold >= 80) {
    S.gold -= 80; S.inv.moonlit_draught = (S.inv.moonlit_draught || 0) + 1; sfx.play('pickup');
    await say(N, 'Drink it and the dark will see you less.');
  } else await say(N, 'Another night, then.');
};

// WQ27: each region's own events. LOCAL_EVENTS: region -> event kinds; HUNTER: who hunts the deer there.
const LOCAL = {
  caravan: { kinds: ['duneraider', 'duneraider', 'warchanter'], n: 3, alert: false, toast: 'A CARAVAN IS UNDER ATTACK!', done: 'THE CARAVAN IS SAFE' },
  cutpurses: { kinds: ['cutpurse'], n: 3, alert: true, toast: 'CUTPURSES IN THE SAND! HOLD ON TO YOUR PURSE', done: 'THE CUTPURSES ARE DOWN' },
  wisplure: { kinds: ['bogwraith', 'wisp'], n: 2, alert: false, toward: 'hagshut', toast: 'A LITTLE LIGHT BOBS AWAY OVER THE BOG...', done: 'THE LIGHTS GO OUT' },
  stampede: { kinds: ['glassstag'], n: 4, alert: true, toast: 'A GLASS-STAG STAMPEDE!', done: 'THE HERD SCATTERS' },
  cavein: { kinds: ['caveweaver'], n: 2, alert: true, zones: 4, toast: 'A CAVE-IN! THE ROCK COMES DOWN', done: 'THE DUST SETTLES' },
  ashhunt: { kinds: ['ashhound'], n: 3, alert: true, toast: 'ASH HOUNDS ON THE RIDGE!', done: 'THE HOUNDS ARE DOWN' },
  hivewar: { kinds: ['hornet', 'thornling'], n: 3, alert: false, toast: 'HORNETS ARE SWARMING A GROVE', done: 'THE SWARM BREAKS' },
  phantoms: { kinds: ['phantom', 'knight'], n: 2, alert: false, toast: 'A PHANTOM PATROL WALKS THE OLD ROAD', done: 'THE PATROL IS LAID TO REST' },
  stormbirds: { kinds: ['thunderbird'], n: 3, alert: true, toast: 'THUNDERBIRDS DIVE FROM THE CLOUDS!', done: 'THE BIRDS ARE DOWN' },
  wreckers: { kinds: ['harpooner', 'wreckcrab'], n: 3, alert: false, toast: 'WRECKERS ARE PICKING OVER A BEACHED BOAT', done: 'THE WRECKERS ARE DOWN' },
};
const LOCAL_EVENTS = { sunscorch: ['caravan', 'cutpurses'], fens: ['wisplure'], glasswood: ['stampede'], underdeep: ['cavein'], ashen: ['ashhunt'], vale: ['hivewar'], kingdom: ['phantoms'], highlands: ['stormbirds'], coast: ['wreckers'] };
const HUNTER = { sunscorch: 'jackal', ashen: 'ashhound', vale: 'thornboar', glasswood: 'lynx', fens: 'mudlurker' };

// Remembered across maps (not on the scene, which forgets its fields on every map load): the day a Blood Moon Alpha
// already hunted, so leaving and re-entering the region does not raise a second one that night.
const memory = { bloodDay: null };
onStateReset(() => { memory.bloodDay = null; });             // another save, another moon

export const livingMethods = {
  get bloodDay() { return memory.bloodDay; },
  set bloodDay(v) { memory.bloodDay = v; },
  // WQ1: the danger tier at a tile of the map you are on, by its own region's bands (x, y in tiles)
  tierHere(x, y) { return tierIn(regionOfMap(this.mapId), x, y); },
  // Called when the random-event timer fires (replaces the old two-way choice).
  rollEvent() {
    const r = Math.random(), tier = this.tierHere(this.player.x / T, this.player.y / T), night = this.isNight();   // CH4: the same night that later sends the Pale Merchant away
    if (night && isBlood() && this.bloodDay !== Math.floor(S.days)) return this.spawnBloodAlpha(tier);
    if (night && !this.ghostEvt && r < 0.2) return this.spawnGhostMerchant();
    const rid = regionOfMap(this.mapId), local = LOCAL_EVENTS[rid];
    if (rid === 'sunscorch' && S.weather === 'sandstorm' && r < 0.4) return this.spawnLocal('cutpurses', tier);     // WQ19/27: the sand hides thieves
    if (r < 0.28) return this.spawnAmbush();
    if (r < 0.50 && !this.trader) return this.spawnTrader();
    if (r < 0.66 && !night) return this.spawnWounded(tier);
    if (r < 0.82 && !night && rid !== 'underdeep') return this.spawnHunt(tier);
    if (local && (Math.random() < 0.6 || !this.built?.pois?.some((q) => q.kind === 'hamlet'))) return this.spawnLocal(local[Math.floor(Math.random() * local.length)], tier);   // WQ27
    if (!this.spawnRaid(tier)) this.spawnAmbush();
  },
  // WQ27: events that belong to a region, with its own creatures. A crew around a spot, marked on the map; clearing it pays.
  spawnLocal(kind, tier) {
    if (this.raidEvt) return this.spawnAmbush();
    const E = LOCAL[kind], p = this.freeSpotNear(90, 140); if (!p) return;
    let at = p;
    if (E.toward) { const px = this.player.x / T, py = this.player.y / T, q = (this.built?.pois || []).filter((o) => o.kind === E.toward).sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py))[0]; if (q && Math.hypot(q.x - px, q.y - py) < 120) at = { x: (q.x + 0.5) * T, y: (q.y + 3.5) * T }; }
    const made = [];
    for (let i = 0; i < E.n + Math.min(2, tier); i++) {
      const a = Math.random() * 6.28, x = at.x + Math.cos(a) * (24 + Math.random() * 40), y = at.y + Math.sin(a) * (20 + Math.random() * 30);
      if (this.solidAt(x, y)) continue;
      const e = this.addEnemy(E.kinds[i % E.kinds.length], x, y, { tier, roam: true }); if (E.alert) e.alert?.(true); made.push(e);
    }
    if (!made.length) return;
    if (E.zones) for (let i = 0; i < E.zones; i++) { const q = this.freeSpotNear(20, 90); if (q) this.addZone(q.x, q.y, 16, 1.1 + i * 0.3, 8 + 4 * tier); }
    this.raidEvt = { foes: made, poi: { x: Math.floor(at.x / T), y: Math.floor(at.y / T) }, tier, life: 240, local: kind };
    setEventMark(this.mapId, Math.floor(at.x / T), Math.floor(at.y / T), 'raid');
    bus.emit('toast', E.toast, 11); sfx.play('alert'); if (E.alert) music.stinger();
  },
  // The blood moon: a great wolf hunts the roads once per blood night. Big bounty.
  spawnBloodAlpha(tier) {
    const p = this.freeSpotNear(110, 160); if (!p) return this.spawnAmbush();
    this.bloodDay = Math.floor(S.days);
    const e = this.addEnemy('werewolf', p.x, p.y, { tier: tier + 1, champion: true, blood: true, roam: true });
    e.displayName = 'The Blood Moon Alpha'; e.alert(true);
    for (let i = 0; i < 2; i++) { const q = this.freeSpotNear(40, 80); if (q) this.addEnemy('werewolf', q.x, q.y, { tier, roam: true }).alert(true); }
    bus.emit('toast', 'THE BLOOD MOON: A GREAT WOLF HUNTS YOU!', 8); sfx.play('alert'); music.stinger('blood');
  },
  spawnWounded(tier) {
    const p = this.freeSpotNear(80, 130); if (!p) return;
    const npc = new Npc(this, p.x, p.y, 'wounded'); npc.home = { x: p.x, y: p.y };
    this.npcs.push(npc); this.interactables.push(npc);
    if (!this.npcBodies) { this.npcBodies = this.physics.add.staticGroup(); this.physics.add.collider(this.player, this.npcBodies); }
    this.npcBodies.add(npc);
    this.woundedEvt = { npc, tier, life: 180, done: false };
    // the wolves that hurt him are still near
    for (let i = 0; i < 2; i++) { const q = this.freeSpotNear(30, 60); if (q) this.addEnemy('wolf', p.x + (q.x - this.player.x) * 0.2, p.y + (q.y - this.player.y) * 0.2, { tier, roam: true }); }
    setEventMark(this.mapId, Math.floor(p.x / T), Math.floor(p.y / T), 'wounded');
    bus.emit('toast', 'SOMEONE CALLS FOR HELP NEARBY', 13); sfx.play('quest');
  },
  removeWounded() {
    const w = this.woundedEvt; if (!w) return; this.woundedEvt = null;
    const npc = w.npc;
    this.npcs = this.npcs.filter((n) => n !== npc); this.interactables = this.interactables.filter((i) => i !== npc);
    npc.shadow.destroy(); npc.nameTxt.destroy(); npc.body.enable = false; npc.destroy();
    clearEventMark('wounded');
  },
  spawnGhostMerchant() {
    const p = this.freeSpotNear(70, 120); if (!p) return;
    const npc = new Npc(this, p.x, p.y, 'ghost_merchant'); npc.home = { x: p.x, y: p.y }; npc.setAlpha(0.6);
    this.npcs.push(npc); this.interactables.push(npc);
    if (!this.npcBodies) { this.npcBodies = this.physics.add.staticGroup(); this.physics.add.collider(this.player, this.npcBodies); }
    this.npcBodies.add(npc);
    this.ghostEvt = { npc, tier: this.tierHere(p.x / T, p.y / T), life: 200, done: false };
    bus.emit('toast', 'A PALE LIGHT FLICKERS NEARBY...', 13); sfx.play('quest');
  },
  removeGhostMerchant() {
    const w = this.ghostEvt; if (!w) return; this.ghostEvt = null;
    const npc = w.npc;
    this.npcs = this.npcs.filter((n) => n !== npc); this.interactables = this.interactables.filter((i) => i !== npc);
    npc.shadow.destroy(); npc.nameTxt.destroy(); npc.body.enable = false; npc.destroy();
  },
  spawnHunt(tier) {
    const p = this.freeSpotNear(100, 150); if (!p) return;
    const d = this.addEnemy('deer', p.x, p.y, { roam: true });
    const wolves = [], hunter = HUNTER[regionOfMap(this.mapId)] || 'wolf';      // WQ27: the region's own predator
    for (let i = 0; i < 2 + (tier > 1 ? 1 : 0); i++) wolves.push(this.addEnemy(hunter, p.x + 24 + i * 8, p.y + i * 6, { tier, roam: true }));
    this.huntEvt = { deer: d, wolves, life: 90 };
    bus.emit('toast', (HUNTER[regionOfMap(this.mapId)] || 'wolf') === 'wolf' ? 'WOLVES ARE HUNTING A DEER NEARBY' : 'SOMETHING IS HUNTING A DEER NEARBY', 13);
  },
  // Raiders hit the nearest hamlet if you are within reach; clear them for the villagers' thanks.
  spawnRaid(tier) {
    if (this.raidEvt) return false;
    const pois = this.built?.pois; if (!pois) return false;
    const px = this.player.x / T, py = this.player.y / T;
    let best = null, bd = 1e9;
    for (const q of pois) if (q.kind === 'hamlet') { const d = Math.hypot(q.x - px, q.y - py); if (d < bd) { bd = d; best = q; } }
    if (!best || bd > 90 || bd < 12) return false;
    const n = 3 + Math.min(2, tier), made = [];
    for (let i = 0, tries = 0; i < n && tries < 40; tries++) {
      const a = Math.random() * 6.28, x = (best.x + Math.cos(a) * (5 + Math.random() * 5)) * T, y = (best.y + Math.sin(a) * (5 + Math.random() * 5)) * T;
      if (this.solidAt(x, y)) continue;
      const e = this.addEnemy(i === 0 && tier > 0 ? 'reaver' : 'bandit', x, y, { tier, roam: true });
      e.alerted = false; made.push(e); i++;
    }
    if (!made.length) return false;
    this.raidEvt = { foes: made, poi: best, tier, life: 240 };
    setEventMark(this.mapId, best.x, best.y, 'raid');
    bus.emit('toast', 'RAIDERS ARE ATTACKING A HAMLET!', 11); sfx.play('alert'); music.stinger('raid');
    return true;
  },
  // Storms bite: in a blizzard or whiteout you slowly chill unless you wear warm armour or stand by a fire.
  stormCold(dt) {
    const w = S.weather;
    if (!chills(w, this.def.snow)) { this._cold = 0; return; }      // WQ3: only where it snows (no storm chill in the desert)
    this._cold = (this._cold || 0) + dt;
    if (this._cold < (w === 'whiteout' ? 5 : 9)) return;
    this._cold = 0;
    if (ITEMS[S.equip.armor]?.warm || ITEMS[S.equip.head]?.warm || S.flags.warmUntil > (S.playtime || 0) || this.nearFire(70)) return;   // WQ18: a landmark can warm you
    const c = this.player.statuses?.chill;
    if (!c || c.stacks < 2) { applyStatus(this.player, 'chill', { t: 8 }); bus.emit('toast', 'THE STORM CHILLS YOU: WEAR WARM ARMOUR OR FIND A FIRE', 15); }
  },
  // Escort jobs: a pilgrim trails you across the Reach; deliver them to the hamlet.
  escortTick(dt) {
    const c = S.contracts, id = c?.active?.find((x) => x.startsWith('escort_') && !c.done[x]);
    const e = this.escortSprite;
    if (!id || this.mapId !== 'forest') { if (e) { e.img.destroy(); e.shadow.destroy(); this.escortSprite = null; } return; }
    const o = c.offers.find((x) => x.id === id); if (!o) return;
    const p = this.player;
    if (!e) {
      const img = this.add.sprite(p.x - 16, p.y, 'spr_child', 'down0'), shadow = this.add.image(p.x - 16, p.y + 7, 'shadow');
      this.escortSprite = { img, shadow }; return;
    }
    const d = Math.hypot(e.img.x - p.x, e.img.y - p.y);
    if (d > 30) { const sp = Math.min(d * 2.2, 105) * dt, nx = e.img.x + (p.x - e.img.x) / d * sp, ny = e.img.y + (p.y - e.img.y) / d * sp; if (!this.solidAt(nx, ny)) { e.img.x = nx; e.img.y = ny; } else if (!this.solidAt(nx, e.img.y)) e.img.x = nx; else if (!this.solidAt(e.img.x, ny)) e.img.y = ny; }
    if (d > 260) { e.img.x = p.x - 20; e.img.y = p.y; }
    e.img.setDepth(e.img.y + 8); e.shadow.setPosition(e.img.x, e.img.y + 7).setDepth(e.img.y + 6);
    if (Math.hypot(o.x * T - e.img.x, o.y * T - e.img.y) < 56 && Math.hypot(o.x * T - p.x, o.y * T - p.y) < 90) completeContract(id, this);
  },
  nearFire(r) { return this.interactables.some((i) => i instanceof RestSpot && Math.hypot(i.ix - this.player.x, i.iy - this.player.y) < r); },
  livingTick(dt) {
    this.stormCold(dt);
    // radiant delivery jobs finish when you reach the hamlet
    const c = S.contracts;
    this.escortTick(dt);
    if (c?.active?.length) for (const id of c.active) { const o = c.offers.find((x) => x.id === id); if (o && (o.kind === 'hamlet' || o.kind === 'lost') && !c.done[id] && Math.hypot(o.x * T - this.player.x, o.y * T - this.player.y) < 56) completeContract(id, this); }
    const w = this.woundedEvt;
    if (w) { w.life -= dt; if (w.done ? w.life < 160 : (w.life <= 0 || Math.hypot(w.npc.x - this.player.x, w.npc.y - this.player.y) > 520)) this.removeWounded(); }
    const ge = this.ghostEvt;
    if (ge) { ge.life -= dt; if (ge.life <= 0 || !this.isNight() || Math.hypot(ge.npc.x - this.player.x, ge.npc.y - this.player.y) > 520) this.removeGhostMerchant(); }
    const h = this.huntEvt;
    if (h) {
      h.life -= dt;
      const alive = h.wolves.filter((x) => x.active && !x.dead);
      if (!alive.length && h.deer.active && !h.deer.dead) {
        this.huntEvt = null; const g = addGold(TUNE.economy.rewards.hunt, { quiet: true }); bus.emit('toast', `THE DEER LIVES  +${g} GOLD FROM A GRATEFUL TRAPPER`, 13);
        this.pickups.push(new Pickup(this, h.deer.x, h.deer.y - 6, { type: 'item', id: 'venison' }));
      } else if (h.life <= 0 || !h.deer.active) this.huntEvt = null;
    }
    const r = this.raidEvt;
    if (r) {
      r.life -= dt;
      const live = r.foes.filter((x) => x.active && !x.dead);
      if (!live.length && !r.foes.some((x) => x.dead)) { this.raidEvt = null; clearEventMark('raid'); }      // all of them got away
      else if (!live.length) {
        this.raidEvt = null; const gold = addGold(TUNE.economy.rewards.raid[0] + TUNE.economy.rewards.raid[1] * r.tier, { quiet: true }); S.flags.raidsStopped = (S.flags.raidsStopped || 0) + 1;
        this.pickups.push(new Pickup(this, this.player.x, this.player.y - 10, { type: 'item', id: makeGenItem(r.tier, Math.random, r.tier > 1 ? 1 : null) }));
        bus.emit('toast', `${r.local ? LOCAL[r.local].done : 'RAID STOPPED'}  +${gold} GOLD`, 13); sfx.play('levelup');
        clearEventMark('raid');
      } else if (r.life <= 0) { this.raidEvt = null; for (const e of live) e.despawn?.(); bus.emit('toast', 'THE RAIDERS HAVE MOVED ON', 8); clearEventMark('raid'); }
      else if (live.some((x) => !x.alerted) && Math.hypot(r.poi.x * T - this.player.x, r.poi.y * T - this.player.y) < 150) for (const e of live) e.alert?.(true);
    }
  },
};
