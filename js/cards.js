/* TAU CETI — card, keyword, faction, and preset deck definitions.
 * Effects are plain functions (g, ctx) that call into TauCeti.Engine at run time.
 *   unit triggers:     ctx = { pid, self (the unit), target, overcharged }
 *   location triggers: ctx = { pid, self (the location), unit (stationed unit or null) }
 *   orders / powers:   ctx = { pid, target, overcharged }
 * Other triggers a card may define: turnStart, turnEnd, lastStand, onOrder, onEnemyOrder, onBuild ({site}),
 *   onAllyDeath ({dead}), onAllyPromote ({promoted}), onArmor ({n}), onMilestone, onAttack ({target, targetLane}), onKill ({victim}), onMove ({from}),
 *   onPromote, onPlay ({cardId, count, made}), onEnemyRaze ({site}), onEnemyJam ({ref}), onAllyBounce ({id}), onPod ({claimer, outcome}),
 *   onHurt ({n}: this unit survived damage), onBoon (its owner targeted this unit with an Order or the leader power);
 *   locations also onArrive, onMoveArrive, onRaze, onBuildSelf (this location was just built; ctx as a location trigger).
 * Targets are refs: {k:'u',uid} unit, {k:'s',uid} location, {k:'l',pid} colony, {k:'c',lane} lane.
 * An Order with `design: true` also gets ctx.choice, the parts the player picked (see js/design.js).
 * An Order with `modes: [{ id, name, icon, text, target, targetFilter, play }, ...]` is a "Choose one" Order. It has
 *   no `play` or `target` of its own: the player picks a mode, and that mode's target and play are used
 *   (ctx.choice is the mode's index).
 * `archive: true` lets a card be Archived from hand; every Secret Project can be without it (E.archiveCard).
 * Forecast is E().forecast(g, pid, n, { draw }). For the AI it finishes at once. When a person plays the card it
 *   finishes later, after their pick, and their draws wait for it: nothing after it in an effect may depend on
 *   the pick or look at the deck. Purge is E().purgeUnit (no Last Stand, not added to the fallen) and E().purgeGrave.
 */
(function (root) {
  'use strict';
  const V = (root.TauCeti = root.TauCeti || {});
  const E = () => V.Engine;

  const unitRef = (u) => ({ k: 'u', uid: u.uid });
  const siteRef = (s) => ({ k: 's', uid: s.uid });
  const leaderRef = (pid) => ({ k: 'l', pid });
  const near = (a, b, r) => Math.abs(a - b) <= (r == null ? 1 : r);

  const CARDS = {};
  function def(id, c) {
    c.id = id;
    c.faction = c.faction || 'neutral';
    CARDS[id] = c;
  }

  /* ============================================================ tokens */
  def('sprout', {
    name: 'Sprout', type: 'unit', cost: 1, atk: 1, hp: 1, art: '🌱', token: true, faction: 'rootbound', native: true,
    text: '',
    flavor: 'First the hair-root, then the canopy.',
  });
  def('scrapbot', {
    name: 'Scrap Bot', type: 'unit', cost: 1, atk: 2, hp: 1, art: '🤖', token: true, faction: 'ironwake',
    text: '',
    flavor: 'Welded from bulkhead ribs and spite.',
  });
  def('barricade', {
    name: 'Barricade', type: 'unit', cost: 1, atk: 0, hp: 2, art: '🚧', token: true, faction: 'ironwake',
    immobile: true, kw: { guard: true },
    text: '<b>Guard.</b> Cannot move or attack. <b>Cycle Start:</b> Loses 1 health.',
    turnStart(g, ctx) { E().damage(g, unitRef(ctx.self), 1, null, { psi: true }); },
    flavor: 'Put steel between the storm and the generator.',
  });
  def('pilgrim', {
    name: 'Pilgrim', type: 'unit', cost: 1, atk: 1, hp: 1, art: '🕯️', token: true, faction: 'cinder',
    text: '',
    flavor: 'They carry no shields—only torches.',
  });
  def('mind_worm', {
    name: 'Mind Worm', type: 'unit', cost: 2, atk: 2, hp: 2, art: '🪱', token: true, native: true,
    kw: { psi: true },
    text: '<b>Psi.</b>',
    flavor: 'Armor stops shrapnel. It does not stop a nightmare.',
  });
  def('clone_shell', {
    name: 'Clone Shell', type: 'unit', cost: 2, atk: 2, hp: 2, art: '🧬', token: true,
    text: '',
    flavor: 'Same hands, newer pulse.',
  });
  def('cell', {
    name: 'Energy Cell', type: 'order', cost: 0, art: '🔋', token: true, noResearch: true,
    text: 'Gain 1 Energy this turn.',
    flavor: 'Standard Perihelion capacitor, still humming after impact.',
    play(g, ctx) { E().gainEnergy(g, ctx.pid, 1); },
  });
  def('landing', {
    name: 'Landing Site', type: 'site', cost: 0, hp: 5, art: '🚀', token: true,
    needsStaff: true, aiValue: 2, aiStaffed: 2,
    brief: '+1 Research if staffed',
    text: '<b>Cycle Start:</b> If a unit is stationed here, gain 1 Research.',
    flavor: 'Where the first pod came down. Everything began here.',
    turnStart(g, ctx) { if (ctx.unit) E().gainResearch(g, ctx.pid, 1); },
  });

  /* ============================================================ neutral: Colonists & Planet */
  def('survey_drone', {
    name: 'Survey Drone', type: 'unit', cost: 1, atk: 1, hp: 2, art: '🛰️',
    text: '<b>Deploy:</b> Gain 1 Research.',
    flavor: 'Map the ridge before you march up it.',
    deploy(g, ctx) { E().gainResearch(g, ctx.pid, 1); },
  });
  def('perimeter_sentry', {
    name: 'Perimeter Sentry', type: 'unit', cost: 2, atk: 1, hp: 4, art: '🛡️', kw: { guard: true },
    text: '<b>Guard.</b>',
    flavor: 'Three shifts, cold coffee, long horizon.',
  });
  def('rover_scout', {
    name: 'Recon Rover', type: 'unit', cost: 2, atk: 2, hp: 2, art: '🚙', kw: { mobile: true },
    text: '<b>Mobile.</b>',
    flavor: 'First to the supply pod keeps what is inside.',
  });
  def('aaa_sentry', {
    name: 'AAA Garrison', type: 'unit', cost: 2, atk: 2, hp: 3, art: '📡', kw: { interceptor: true },
    text: '<b>Interceptor.</b>',
    flavor: 'Everything that flies eventually has to come down.',
  });
  def('colony_former', {
    name: 'Colony Former', type: 'unit', cost: 2, atk: 1, hp: 3, art: '🚜',
    text: '<b>Deploy:</b> If this lane has terrain, clear it and draw a card. Otherwise build a <b>Sensor Array</b> here.',
    flavor: 'We did not inherit a paradise. We brought bulldozers.',
    deploy(g, ctx) {
      const ln = g.lanes[ctx.self.lane];
      if (ln.terrain) { E().setTerrain(g, ctx.self.lane, null); E().draw(g, ctx.pid, 1); }
      else E().setTerrain(g, ctx.self.lane, 'sensor');
    },
  });
  def('clean_retrofit', {
    name: 'Clean Reactor', type: 'order', cost: 1, art: '♻️', target: 'allyUnit',
    text: 'Give a friendly unit +1/+2.',
    flavor: 'Zero waste, half the heat signature.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (f) E().buff(g, f.unit, 1, 2);
    },
  });
  def('supply_drop', {
    name: 'Supply Pod Drop', type: 'order', cost: 1, art: '📦', target: 'column',
    targetFilter: (g, lane) => !g.lanes[lane].pod,
    text: 'Drop a <b>Supply Pod</b> into a lane without one. Draw a card.',
    flavor: 'The wreck still sheds crates whenever the orbit decays.',
    play(g, ctx) {
      E().dropPod(g, ctx.target.lane);
      E().draw(g, ctx.pid, 1);
    },
  });
  def('bunker', {
    name: 'Perimeter Defense', type: 'site', cost: 1, hp: 4, art: '🧱', needsStaff: true, aiValue: 1.5, aiStaffed: 1.5,
    grant: { guard: true },
    brief: 'Unit here: Guard, +0/+1',
    text: 'The unit stationed here has <b>Guard</b>. <b>Cycle End:</b> It gains +0/+1.',
    flavor: 'Pour the ferrocrete thick and argue politics later.',
    turnEnd(g, ctx) { if (ctx.unit) E().buff(g, ctx.unit, 0, 1); },
  });
  def('field_medic', {
    name: 'Field Medic', type: 'unit', cost: 3, atk: 2, hp: 3, art: '⛑️', target: 'ally',
    text: '<b>Deploy:</b> Restore 4 health to a friendly unit, location or your colony.',
    flavor: 'Patch the bone, patch the dome—both keep out the cold.',
    deploy(g, ctx) { if (ctx.target) E().heal(g, ctx.target, 4); },
  });
  def('probe_team', {
    name: 'Probe Team', type: 'unit', cost: 3, atk: 2, hp: 3, art: '🕵️', target: 'enemyUnitOrSite',
    text: '<b>Deploy:</b> <b>Jam</b> an enemy unit or location for 1 cycle and gain 1 Research.',
    flavor: 'A single spliced line of code outweighs a battalion.',
    deploy(g, ctx) {
      if (ctx.target) E().jam(g, ctx.target, 1);
      E().gainResearch(g, ctx.pid, 1);
    },
  });
  def('native_mind_worm', {
    name: 'Mind Worm Boil', type: 'unit', cost: 3, atk: 2, hp: 3, art: '🐛', native: true, kw: { psi: true }, aiValue: 1.5,
    text: '<b>Psi.</b> <b>Cycle End:</b> If in Xenofungus, gain +1/+1.',
    flavor: 'The colony called them vermin until they started humming in unison.',
    turnEnd(g, ctx) { if (g.lanes[ctx.self.lane].terrain === 'fungus') E().buff(g, ctx.self, 1, 1); },
  });
  def('debris_rain', {
    name: 'Debris Rain', type: 'order', cost: 3, art: '☄️', target: 'column',
    text: 'Choose a lane. Deal 2 damage to every unit in it and in both neighbouring lanes.',
    flavor: 'Perihelion still remembers how to fall.',
    play(g, ctx) {
      E().allUnits(g).filter((u) => near(u.lane, ctx.target.lane)).forEach((u) => E().damage(g, unitRef(u), 2, null, { order: true, pid: ctx.pid }));
    },
  });
  def('hab_dome', {
    name: 'Hab Complex', type: 'site', cost: 2, hp: 4, art: '🏘️', needsStaff: true, aiValue: 2, aiStaffed: 1,
    brief: 'Heals colony and unit',
    text: '<b>Cycle End:</b> Restore 1 health to your colony, and 2 to the unit stationed here.',
    flavor: 'Warm air, hydroponic basil, and a thin sheet of glass.',
    turnEnd(g, ctx) {
      E().heal(g, leaderRef(ctx.pid), 1);
      if (ctx.unit) E().heal(g, unitRef(ctx.unit), 2);
    },
  });
  def('colony_pod', {
    name: 'Colony Pod', type: 'site', cost: 3, hp: 5, art: '🏕️', aiValue: 3.5,
    brief: '+1 Research & heal 2 each cycle',
    text: '<b>Cycle Start:</b> Gain 1 Research and restore 2 health to your colony.',
    flavor: 'When one landing site burns, we build another further inland.',
    turnStart(g, ctx) {
      E().gainResearch(g, ctx.pid, 1);
      E().heal(g, leaderRef(ctx.pid), 2);
    },
  });
  def('storm_skiff', {
    name: 'Patrol Chopper', type: 'unit', cost: 4, atk: 4, hp: 4, art: '🛩️', kw: { aerial: true },
    text: '<b>Aerial.</b>',
    flavor: 'Above the dust wall, every border looks imaginary.',
  });
  def('planet_buster', {
    name: 'Planet Buster', type: 'order', cost: 10, art: '☢️', target: 'column', archive: true,
    text: '<b>Archive 1.</b> Choose a lane. Destroy all units and locations in it and neighbouring lanes, clear their terrain, and deal 4 damage to both colonies.',
    flavor: '“I will not be lectured on restraint by people who have never stared at an empty radar.” — UN Charter Addendum',
    play(g, ctx) {
      const c = ctx.target.lane;
      E().allUnits(g).filter((u) => near(u.lane, c)).forEach((u) => E().destroy(g, unitRef(u)));
      [0, 1].forEach((pid) => {
        g.players[pid].sites.filter((s) => E().alive(s) && near(s.lane, c)).forEach((s) => E().destroy(g, siteRef(s)));
      });
      for (let i = Math.max(0, c - 1); i <= Math.min(E().LANES - 1, c + 1); i++) E().setTerrain(g, i, null);
      E().damage(g, leaderRef(0), 4, null, { order: true, pid: ctx.pid });
      E().damage(g, leaderRef(1), 4, null, { order: true, pid: ctx.pid });
    },
  });

  /* ------------------------------------------------------------ Neutral Secret Projects */
  def('planetary_datalinks', {
    name: 'The Planetary Datalinks', type: 'site', cost: 4, hp: 6, art: '🌐', project: true, unique: true, aiValue: 4.5,
    brief: '+1 Research/cycle & per enemy Order',
    text: '<b>Secret Project.</b> <b>Cycle Start:</b> Gain 1 Research. Whenever your opponent plays an Order, gain 1 Research.',
    flavor: '“Beware of those who lock the archive; they fear what the dead still have to teach.” — Academician Vane',
    turnStart(g, ctx) { E().gainResearch(g, ctx.pid, 1); },
    onEnemyOrder(g, ctx) { E().gainResearch(g, ctx.pid, 1); },
  });
  def('aegis_algorithm', {
    name: 'The Hunter-Seeker Algorithm', type: 'site', cost: 4, hp: 6, art: '🔐', project: true, unique: true, aiValue: 5.5,
    aegisShield: true,
    brief: 'Allies immune to enemy Orders',
    text: '<b>Secret Project.</b> Your units and other locations cannot be targeted by enemy Orders, Powers, or Deploy effects.',
    flavor: '“Every lock has a key, until the lock begins rewriting itself.” — Perihelion Security Log',
  });
  def('manifold_former', {
    name: 'The Weather Paradigm', type: 'site', cost: 5, hp: 7, art: '🌍', project: true, unique: true, aiValue: 5.5,
    siteBuildHp: 2,
    brief: 'Sites +2 HP; repairs all sites',
    text: '<b>Secret Project.</b> Locations you build enter with +2 Integrity. <b>Cycle Start:</b> Restore 1 Integrity to all friendly locations.',
    flavor: '“A world is only hostile until you change its mind.” — Lady Aldane',
    turnStart(g, ctx) {
      g.players[ctx.pid].sites.forEach((s) => { if (E().alive(s)) E().heal(g, siteRef(s), 1); });
    },
  });
  def('chrysalis_vats', {
    name: 'The Cloning Vats', type: 'site', cost: 5, hp: 7, art: '🧪', project: true, unique: true, aiValue: 6,
    brief: 'Clones first dead unit each turn',
    text: '<b>Secret Project.</b> The first time a friendly non-token unit dies each turn, summon a 2/2 Clone Shell in its lane.',
    flavor: '“Death was merely a budget constraint of the old earth.” — CEO Vance',
    onAllyDeath(g, ctx) {
      const dead = ctx.dead;
      if (!dead || CARDS[dead.id].token) return;
      if (ctx.self.lastCloneTurn === g.turn) return;
      ctx.self.lastCloneTurn = g.turn;
      E().summon(g, ctx.pid, 'clone_shell', dead.lane);
    },
  });
  def('orbital_tether', {
    name: 'The Space Elevator', type: 'site', cost: 3, hp: 7, art: '🛰️', project: true, unique: true,
    needsStaff: true, aiValue: 5, aiStaffed: 3.5, firstCardDiscount: 1, aerialBuff: 1,
    brief: 'Aerials +1/+1; 1st card -1E staffed',
    text: '<b>Secret Project.</b> Your newly summoned <b>Aerial</b> units gain +1/+1. While staffed, your first card each turn costs 1 less.',
    flavor: '“Look up. The wreckage is no longer a grave; it is scaffolding.” — Captain Quill',
  });
  def('voice_of_tau_ceti', {
    name: 'The Voice of Planet', type: 'site', cost: 7, hp: 8, art: '🌠', project: true, unique: true,
    needsStaff: true, aiValue: 6.5, aiStaffed: 4, ascentProject: true,
    brief: 'Staffed: +2 Research; win at 22',
    text: '<b>Secret Project.</b> <b>Cycle End:</b> If staffed, gain 2 Research. <b>Transcendence:</b> Reaching 22 Research while this stands wins the game.',
    flavor: '“At first we heard static. Then we realized Planet was asking our names.” — Final Perihelion Transcript',
    turnEnd(g, ctx) { if (ctx.unit) E().gainResearch(g, ctx.pid, 2); },
  });

  /* ============================================================ 1. Planet's Stepdaughters */
  def('seedcaster', {
    name: 'Seedcaster', type: 'unit', cost: 1, atk: 1, hp: 1, art: '🌾', faction: 'rootbound', native: true,
    text: '<b>Deploy:</b> Summon a 1/1 Sprout in the nearest empty lane.',
    flavor: 'Scatter ten seeds; three will survive the wind.',
    deploy(g, ctx) { E().summon(g, ctx.pid, 'sprout', ctx.self.lane); },
  });
  def('symbiotic_bond', {
    name: 'Symbiotic Bond', type: 'order', cost: 1, art: '💚', faction: 'rootbound', target: 'allyUnit',
    text: 'Give a friendly unit +1/+1 and restore 2 health to it.',
    flavor: 'Sap and blood share the same iron.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      E().buff(g, f.unit, 1, 1);
      E().heal(g, ctx.target, 2);
    },
  });
  def('creeping_vine', {
    name: 'Creeping Vine', type: 'unit', cost: 2, atk: 1, hp: 1, art: '🌿', faction: 'rootbound', native: true, aiValue: 2,
    text: '<b>Cycle End:</b> Gain +1/+1.',
    flavor: 'Leave a wall unguarded for one season and it belongs to the forest.',
    turnEnd(g, ctx) { E().buff(g, ctx.self, 1, 1); },
  });
  def('overgrowth', {
    name: 'Overgrowth', type: 'order', cost: 2, art: '🍃', faction: 'rootbound', target: 'allyUnit',
    text: 'Give a friendly unit +2/+2.',
    flavor: 'Planet grows faster when you stop trimming it.',
    play(g, ctx) { const f = E().find(g, ctx.target.uid); if (f) E().buff(g, f.unit, 2, 2); },
  });
  def('spawning_grove', {
    name: 'Spawning Grove', type: 'site', cost: 2, hp: 3, art: '🍄', faction: 'rootbound', needsEmpty: true, aiValue: 4,
    brief: 'Sprout if lane is empty',
    text: '<b>Cycle End:</b> If no unit is stationed here, grow a 1/1 Sprout in this lane.',
    flavor: 'Warm mist rises from the mulch before sunrise.',
    turnEnd(g, ctx) { if (!E().unitAt(g, ctx.pid, ctx.self.lane)) E().summon(g, ctx.pid, 'sprout', ctx.self.lane); },
  });
  def('mycelial_weaver', {
    name: 'Mycelial Weaver', type: 'unit', cost: 2, atk: 1, hp: 2, art: '🕸️', faction: 'rootbound', native: true,
    text: '<b>Deploy:</b> Turn this lane into <b>Xenofungus</b>.',
    flavor: 'She plants purple thread wherever iron boots have marched.',
    deploy(g, ctx) { E().setTerrain(g, ctx.self.lane, 'fungus'); },
  });
  def('podling_carrier', {
    name: 'Podling Carrier', type: 'unit', cost: 3, atk: 2, hp: 3, art: '🐛', faction: 'rootbound', native: true, aiValue: 1.5,
    text: '<b>Last Stand:</b> Summon two 1/1 Sprouts where it fell.',
    flavor: 'Break the husk and the harvest begins.',
    lastStand(g, ctx) { E().summon(g, ctx.pid, 'sprout', ctx.self.lane); E().summon(g, ctx.pid, 'sprout', ctx.self.lane); },
  });
  def('symbiote_swarm', {
    name: 'Symbiote Swarm', type: 'order', cost: 3, art: '🦠', faction: 'rootbound', target: 'column',
    text: 'Choose a lane. Summon three 1/1 Sprouts in the nearest empty lanes.',
    flavor: 'Alone, fragile. Together, the biosphere.',
    play(g, ctx) { for (let i = 0; i < 3; i++) E().summon(g, ctx.pid, 'sprout', ctx.target.lane); },
  });
  def('heartwood_bower', {
    name: 'Hybrid Forest', type: 'site', cost: 3, hp: 5, art: '🌴', faction: 'rootbound', needsStaff: true, aiValue: 2, aiStaffed: 3,
    brief: 'Unit here grows +1/+1',
    text: '<b>Cycle End:</b> The unit stationed here gains +1/+1.',
    flavor: 'Stand beneath the ribs of the canopy and forget exhaustion.',
    turnEnd(g, ctx) { if (ctx.unit) E().buff(g, ctx.unit, 1, 1); },
  });
  def('mind_root', {
    name: 'Mind-Root Tendril', type: 'unit', cost: 3, atk: 2, hp: 3, art: '🪻', faction: 'rootbound', native: true, kw: { psi: true }, aiValue: 1.5,
    text: '<b>Psi.</b> <b>Cycle End:</b> If in Xenofungus, gain +1/+1.',
    flavor: 'It hears your heartbeat through three inches of ceramic plate.',
    turnEnd(g, ctx) { if (g.lanes[ctx.self.lane].terrain === 'fungus') E().buff(g, ctx.self, 1, 1); },
  });
  def('bloomcaller', {
    name: 'Bloomcaller', type: 'unit', cost: 4, atk: 3, hp: 3, art: '🌺', faction: 'rootbound', native: true,
    text: '<b>Deploy:</b> Give friendly units in the neighbouring lanes +1/+1.',
    flavor: 'One horn note and the whole ridge answers.',
    deploy(g, ctx) {
      g.players[ctx.pid].board.forEach((u) => {
        if (u.uid !== ctx.self.uid && near(u.lane, ctx.self.lane)) E().buff(g, u, 1, 1);
      });
    },
  });
  def('spore_launcher', {
    name: 'Spore Launcher', type: 'unit', cost: 4, atk: 2, hp: 3, art: '🪷', faction: 'rootbound', native: true,
    kw: { artillery: true, psi: true },
    text: '<b>Artillery.</b> <b>Psi.</b> Attacks turn the target’s lane into <b>Xenofungus</b>.',
    flavor: 'Living mortars that sow the garden as they shell it.',
    onAttack(g, ctx) {
      if (ctx.targetLane != null) E().setTerrain(g, ctx.targetLane, 'fungus');
    },
  });
  def('fungal_bloom', {
    name: 'Fungal Bloom', type: 'order', cost: 4, art: '🌌', faction: 'rootbound', target: 'column',
    text: 'Choose a lane. Turn it and neighbouring lanes into <b>Xenofungus</b> and deal 2 damage to enemy units there.',
    flavor: 'In a single night, the purple tide swallowed the perimeter.',
    play(g, ctx) {
      const c = ctx.target.lane;
      for (let i = Math.max(0, c - 1); i <= Math.min(E().LANES - 1, c + 1); i++) E().setTerrain(g, i, 'fungus');
      g.players[1 - ctx.pid].board.filter((u) => E().alive(u) && near(u.lane, c))
        .forEach((u) => E().damage(g, unitRef(u), 2, null, { order: true, pid: ctx.pid }));
    },
  });
  def('brood_matron', {
    name: 'Brood Matron', type: 'unit', cost: 5, atk: 3, hp: 5, art: '🕷️', faction: 'rootbound', native: true, aiValue: 2.5,
    text: '<b>Cycle End:</b> Summon a 1/1 Sprout in the nearest empty lane.',
    flavor: 'She nests in reactor casings warmed by forgotten cores.',
    turnEnd(g, ctx) { E().summon(g, ctx.pid, 'sprout', ctx.self.lane); },
  });
  def('canopy_beast', {
    name: 'Elder Canopy Beast', type: 'unit', cost: 5, atk: 3, hp: 3, art: '🦣', faction: 'rootbound', native: true,
    text: '<b>Deploy:</b> Gain +1/+1 for each other friendly unit.',
    flavor: 'Its hide carries mosses older than the Perihelion.',
    deploy(g, ctx) {
      const n = g.players[ctx.pid].board.length - 1;
      if (n > 0) E().buff(g, ctx.self, n, n);
    },
  });
  def('locust_swarm', {
    name: 'Locusts of Planet', type: 'unit', cost: 6, atk: 4, hp: 3, art: '🦟', faction: 'rootbound', native: true,
    kw: { aerial: true, psi: true },
    text: '<b>Aerial.</b> <b>Psi.</b> <b>Deploy:</b> Summon a 1/1 Sprout in each neighbouring empty lane.',
    flavor: 'When the sky hums in purple, abandon the domes.',
    deploy(g, ctx) {
      [ctx.self.lane - 1, ctx.self.lane + 1].forEach((ln) => {
        if (ln >= 0 && ln < E().LANES && !E().unitAt(g, ctx.pid, ln)) E().summon(g, ctx.pid, 'sprout', ln);
      });
    },
  });
  def('living_canopy', {
    name: 'The Xenoempathy Dome', type: 'site', cost: 5, hp: 6, art: '🌳', faction: 'rootbound', project: true, unique: true, aiValue: 5.5,
    brief: 'Allies +0/+1; dead Sprouts +1 Research',
    text: '<b>Secret Project.</b> <b>Cycle End:</b> Give all friendly units +0/+1. Whenever a friendly Sprout dies, gain 1 Research.',
    flavor: '“We did not conquer this world. We became its lungs.” — Lady Suvi Aldane',
    turnEnd(g, ctx) { g.players[ctx.pid].board.forEach((u) => { if (E().alive(u)) E().buff(g, u, 0, 1); }); },
    onAllyDeath(g, ctx) {
      if (ctx.dead && ctx.dead.id === 'sprout') E().gainResearch(g, ctx.pid, 1);
    },
  });
  def('worldroot_titan', {
    name: 'Worldroot Titan', type: 'unit', cost: 7, atk: 7, hp: 7, art: '🌲', faction: 'rootbound', native: true, kw: { guard: true },
    text: '<b>Guard.</b> <b>Deploy:</b> Restore 4 health to your colony.',
    flavor: 'The forest does not forgive. It simply outlasts.',
    deploy(g, ctx) { E().heal(g, leaderRef(ctx.pid), 4); },
  });

  /* ============================================================ 2. The Iron Hive */
  def('scrap_welder', {
    name: 'Scrap Welder', type: 'unit', cost: 1, atk: 1, hp: 2, art: '🔧', faction: 'ironwake', target: 'allyUnit',
    text: '<b>Deploy:</b> Give another friendly unit +0/+2.',
    flavor: 'A double seam holds twice as long.',
    deploy(g, ctx) { if (ctx.target) { const f = E().find(g, ctx.target.uid); if (f) E().buff(g, f.unit, 0, 2); } },
  });
  def('hull_plating', {
    name: 'Hull Plating', type: 'order', cost: 1, art: '🔩', faction: 'ironwake', target: 'allySite',
    text: 'Give a friendly location +3 Max Integrity and restore 3 Integrity to it. Your colony gains 4 Armor.',
    flavor: 'Cut straight from the Perihelion keel.',
    play(g, ctx) {
      const f = E().findSite(g, ctx.target.uid);
      if (f) { f.site.maxHp += 3; E().heal(g, ctx.target, 3); }
      E().gainArmor(g, ctx.pid, 4);
    },
  });
  def('bulwark_drone', {
    name: 'Bulwark Drone', type: 'unit', cost: 2, atk: 2, hp: 3, art: '🔰', faction: 'ironwake', kw: { guard: true, shield: true },
    text: '<b>Guard.</b> <b>Shielded.</b>',
    flavor: 'Built to absorb the first volley and ask for a second.',
  });
  def('turret_nest', {
    name: 'Turret Nest', type: 'site', cost: 2, hp: 5, art: '🔫', faction: 'ironwake', aiValue: 3.5,
    brief: 'Shoots the lane opposite',
    text: '<b>Cycle End:</b> Deal 2 damage to the enemy unit in the opposite lane. If there is none, deal 1 damage to the enemy colony.',
    flavor: 'No sleep, no fear, steady traverse.',
    turnEnd(g, ctx) {
      const foe = E().unitAt(g, 1 - ctx.pid, ctx.self.lane);
      if (foe && foe.hp > 0) E().damage(g, unitRef(foe), 2, null);
      else E().damage(g, leaderRef(1 - ctx.pid), 1, null);
    },
  });
  def('riot_plating', {
    name: 'Riot Plating', type: 'order', cost: 2, art: '🦺', faction: 'ironwake', target: 'allyUnit',
    text: 'Give a friendly unit +2/+3 and <b>Guard</b>.',
    flavor: 'Heavy enough to slow you down, thick enough to bring you home.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (f) { E().buff(g, f.unit, 2, 3); f.unit.kw.guard = true; }
    },
  });
  def('field_engineer', {
    name: 'Field Engineer', type: 'unit', cost: 2, atk: 2, hp: 3, art: '👷', faction: 'ironwake', target: 'allySite',
    text: '<b>Deploy:</b> Restore 4 Integrity to a friendly location.',
    flavor: 'If the welds hold till morning, we keep the grid.',
    deploy(g, ctx) { if (ctx.target) E().heal(g, ctx.target, 4); },
  });
  def('flak_emplacement', {
    name: 'Flak Emplacement', type: 'site', cost: 1, hp: 4, art: '🎯', faction: 'ironwake', needsStaff: true, aiValue: 1, aiStaffed: 1.5,
    grant: { interceptor: true },
    brief: 'Unit here: Interceptor; hits Aerial',
    text: 'The unit stationed here has <b>Interceptor</b>. <b>Cycle End:</b> Deal 2 damage to a random enemy <b>Aerial</b> unit. If there is none, the unit stationed here gains +0/+1.',
    flavor: 'Keep the sky clear and the foundry runs uninterrupted.',
    turnEnd(g, ctx) {
      const fliers = g.players[1 - ctx.pid].board.filter((u) => E().alive(u) && E().hasKw(g, u, 'aerial'));
      const t = E().pick(g, fliers);
      if (t) E().damage(g, unitRef(t), 2, null);
      else if (ctx.unit) E().buff(g, ctx.unit, 0, 1);
    },
  });
  def('reactor_core', {
    name: 'Fusion Reactor', type: 'site', cost: 2, hp: 5, art: '⚛️', faction: 'ironwake', aiValue: 5,
    brief: '+1 Energy each turn',
    text: '<b>Cycle Start:</b> Gain 1 extra Energy this turn.',
    flavor: 'Still warm from thirty light-years of burn.',
    turnStart(g, ctx) { E().gainEnergy(g, ctx.pid, 1); },
  });
  def('salvage_hauler', {
    name: 'Salvage Hauler', type: 'unit', cost: 3, atk: 3, hp: 4, art: '🚜', faction: 'ironwake',
    text: '<b>Deploy:</b> Your colony gains 4 Armor.',
    flavor: 'Drag the bulkhead in, weld it over the vents.',
    deploy(g, ctx) { E().gainArmor(g, ctx.pid, 4); },
  });
  def('mortar_team', {
    name: 'Mortar Team', type: 'unit', cost: 3, atk: 2, hp: 4, art: '💣', faction: 'ironwake', kw: { artillery: true },
    text: '<b>Artillery.</b>',
    flavor: 'Lob iron over the ridge and let gravity finish the argument.',
  });
  def('demolition_charge', {
    name: 'Demolition Charge', type: 'order', cost: 3, art: '🧨', faction: 'ironwake', target: 'unitOrSite',
    text: 'Deal 5 damage to a unit or location.',
    flavor: 'Shape the blast, clear the lane.',
    play(g, ctx) { E().damage(g, ctx.target, 5, null, { order: true, pid: ctx.pid }); },
  });
  def('automated_crane', {
    name: 'Automated Crane', type: 'unit', cost: 3, atk: 3, hp: 4, art: '🏗️', faction: 'ironwake', aiValue: 2,
    text: 'Whenever you build a location, summon a 2/1 Scrap Bot in its lane.',
    flavor: 'One girder up, one drone out.',
    onBuild(g, ctx) { if (ctx.site) E().summon(g, ctx.pid, 'scrapbot', ctx.site.lane); },
  });
  def('foundry', {
    name: 'Foundry', type: 'site', cost: 3, hp: 5, art: '🏭', faction: 'ironwake', needsEmpty: true, aiValue: 5.5,
    brief: 'Scrap Bot if lane is empty',
    text: '<b>Cycle End:</b> If no unit is stationed here, build a 2/1 Scrap Bot in this lane.',
    flavor: 'Smelt the wreckage. Pour the future.',
    turnEnd(g, ctx) { if (!E().unitAt(g, ctx.pid, ctx.self.lane)) E().summon(g, ctx.pid, 'scrapbot', ctx.self.lane); },
  });
  def('railgun_battery', {
    name: 'Railgun Battery', type: 'unit', cost: 4, atk: 3, hp: 5, art: '⚡', faction: 'ironwake', kw: { artillery: true },
    siteBonusTech: 5,
    text: '<b>Artillery.</b> <b>Tech 5:</b> Deals +2 damage to locations.',
    flavor: 'Tungsten rods do not care about your philosophy.',
  });
  def('siege_walker', {
    name: 'Siege Walker', type: 'unit', cost: 5, atk: 4, hp: 6, art: '🦿', faction: 'ironwake', kw: { shield: true },
    text: '<b>Shielded.</b>',
    flavor: 'Sixty tons of riveted inevitability.',
  });
  def('orbital_bombardment', {
    name: 'Orbital Salvo', type: 'order', cost: 5, art: '☄️', faction: 'ironwake', target: 'column',
    text: 'Choose a lane. Deal 4 damage to enemy units and locations in it, and 2 to those in neighbouring lanes.',
    flavor: 'The stern gunnery deck still answers one last radio code.',
    play(g, ctx) {
      const c = ctx.target.lane;
      const foe = g.players[1 - ctx.pid];
      foe.board.filter((u) => E().alive(u) && near(u.lane, c))
        .forEach((u) => E().damage(g, unitRef(u), u.lane === c ? 4 : 2, null, { order: true, pid: ctx.pid }));
      foe.sites.filter((s) => E().alive(s) && near(s.lane, c))
        .forEach((s) => E().damage(g, siteRef(s), s.lane === c ? 4 : 2, null, { order: true, pid: ctx.pid }));
    },
  });
  def('bulwark_citadel', {
    name: "The Citizens' Defense Force", type: 'site', cost: 6, hp: 7, art: '🏰', faction: 'ironwake', project: true, unique: true, aiValue: 6.5,
    siteArmor: 1,
    brief: 'Sites -1 dmg; +2 Armor each turn',
    text: '<b>Secret Project.</b> All friendly locations take 1 less non-Psi damage (min 1). <b>Cycle End:</b> Your colony gains 2 Armor.',
    flavor: '“The ship is gone. The steel remains. Build until Planet breaks first.” — Chairman Dax Ortega',
    turnEnd(g, ctx) { E().gainArmor(g, ctx.pid, 2); },
  });
  def('dreadnought', {
    name: 'Dreadnought Chassis', type: 'unit', cost: 8, atk: 7, hp: 7, art: '🦾', faction: 'ironwake', kw: { guard: true, shield: true },
    text: '<b>Guard.</b> <b>Shielded.</b>',
    flavor: 'Nothing on this world was made to stop it. We checked.',
  });

  /* ============================================================ 3. University of Tau Ceti */
  def('acolyte', {
    name: 'Research Fellow', type: 'unit', cost: 1, atk: 1, hp: 3, art: '🕯️', faction: 'synod', aiValue: 1.5,
    text: 'Whenever you play an Order, gain +1 Attack.',
    flavor: 'Every query sharpens the mind that asks it.',
    onOrder(g, ctx) { E().buff(g, ctx.self, 1, 0); },
  });
  def('data_spike', {
    name: 'Data Spike', type: 'order', cost: 1, art: '⚡', faction: 'synod', target: 'any',
    text: 'Deal 2 damage. <b>Tech 5:</b> Deal 3 instead.',
    flavor: 'A clean burst of telemetry through an unshielded bus.',
    play(g, ctx) { E().damage(g, ctx.target, E().tech(g, ctx.pid, 5) ? 3 : 2, null, { order: true, pid: ctx.pid }); },
  });
  def('archive_scribe', {
    name: 'Datalinks Analyst', type: 'unit', cost: 2, atk: 2, hp: 2, art: '📜', faction: 'synod',
    text: '<b>Deploy:</b> Gain 2 Research.',
    flavor: 'Transcribe the fragments before the dust claims them.',
    deploy(g, ctx) { E().gainResearch(g, ctx.pid, 2); },
  });
  def('archive_vault', {
    name: 'Network Node', type: 'site', cost: 1, hp: 4, art: '🏛️', faction: 'synod', needsStaff: true, aiValue: 1.5, aiStaffed: 2,
    brief: '+1 Research if staffed',
    text: '<b>Cycle Start:</b> If a unit is stationed here, gain 1 Research.',
    flavor: 'Climate-controlled memory crystal, buried beneath volcanic ash.',
    turnStart(g, ctx) { if (ctx.unit) E().gainResearch(g, ctx.pid, 1); },
  });
  def('probe_tech', {
    name: 'Cyber Probe', type: 'unit', cost: 2, atk: 2, hp: 3, art: '💻', faction: 'synod', target: 'enemyUnitOrSite',
    text: '<b>Deploy:</b> <b>Jam</b> an enemy unit or location for 1 cycle.',
    flavor: 'Why destroy a turret when you can politely turn it off?',
    deploy(g, ctx) { if (ctx.target) E().jam(g, ctx.target, 1); },
  });
  def('neural_siphon', {
    name: 'Neural Siphon', type: 'order', cost: 2, art: '🧠', faction: 'synod', target: 'unit',
    text: 'Deal 2 <b>Psi</b> damage to a unit. <b>Tech 5:</b> If it dies, draw a card.',
    flavor: 'Even a dying circuit yields data.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      E().damage(g, ctx.target, 2, null, { psi: true, order: true, pid: ctx.pid });
      if (f.unit.hp <= 0 && E().tech(g, ctx.pid, 5)) E().draw(g, ctx.pid, 1);
    },
  });
  def('prism_adept', {
    name: 'Prism Adept', type: 'unit', cost: 3, atk: 2, hp: 4, art: '🔮', faction: 'synod', aiValue: 2, random: true,
    text: 'Whenever you play an Order, deal 1 damage to a random enemy unit or the enemy colony.',
    flavor: 'Refracted light cuts cleaner than steel.',
    onOrder(g, ctx) {
      const t = E().randomEnemy(g, ctx.pid);
      if (t) E().damage(g, t, 1, null);
    },
  });
  def('deep_query', {
    name: 'Deep Query', type: 'order', cost: 3, art: '💠', faction: 'synod',
    text: 'Draw 2 cards. <b>Tech 4:</b> Draw 3 instead.',
    flavor: 'Ask the right question and the ship still answers.',
    play(g, ctx) { E().draw(g, ctx.pid, E().tech(g, ctx.pid, 4) ? 3 : 2); },
  });
  def('relay_spire', {
    name: 'Relay Spire', type: 'site', cost: 2, hp: 3, art: '🗼', faction: 'synod', aiValue: 3.5,
    orderDiscount: 1,
    brief: 'Your Orders cost 1 less',
    text: 'Your Orders cost 1 less.',
    flavor: 'Line-of-sight microwave links spanning half a continent.',
  });
  def('resonance_weaver', {
    name: 'Resonance Weaver', type: 'unit', cost: 3, atk: 2, hp: 5, art: '✨', faction: 'synod', kw: { psi: true }, aiValue: 1.5,
    text: '<b>Psi.</b> Whenever you reach a Research Breakthrough, gain +1/+1 and draw a card.',
    flavor: 'Each paradigm shift leaves an echo in the lattice.',
    onMilestone(g, ctx) { E().buff(g, ctx.self, 1, 1); E().draw(g, ctx.pid, 1); },
  });
  def('stasis_field', {
    name: 'Stasis Field', type: 'order', cost: 2, art: '❄️', faction: 'synod', target: 'column',
    text: 'Choose a lane. <b>Jam</b> all enemy units and locations in it and neighbouring lanes for 1 cycle.',
    flavor: 'Time is only a local convention.',
    play(g, ctx) {
      const foe = g.players[1 - ctx.pid];
      const c = ctx.target.lane;
      foe.board.filter((u) => E().alive(u) && near(u.lane, c)).forEach((u) => E().jam(g, unitRef(u), 1));
      foe.sites.filter((s) => E().alive(s) && near(s.lane, c)).forEach((s) => E().jam(g, siteRef(s), 1));
    },
  });
  def('arc_lattice', {
    name: 'Arc Lattice', type: 'order', cost: 4, art: '🌩️', faction: 'synod', target: 'column',
    text: 'Choose a lane. Deal 2 damage to enemy units in it and in both neighbouring lanes. <b>Tech 8:</b> Deal 3 instead.',
    flavor: 'Capacitor discharge calibrated to atmospheric ion trails.',
    play(g, ctx) {
      const n = E().tech(g, ctx.pid, 8) ? 3 : 2;
      g.players[1 - ctx.pid].board.filter((u) => near(u.lane, ctx.target.lane))
        .forEach((u) => E().damage(g, unitRef(u), n, null, { order: true, pid: ctx.pid }));
    },
  });
  def('thinkers_node', {
    name: 'Quantum Lab', type: 'site', cost: 3, hp: 5, art: '🖥️', faction: 'synod', needsStaff: true, aiValue: 2, aiStaffed: 3.5,
    brief: 'Draw 1 card if staffed (-1 HP)',
    text: '<b>Cycle End:</b> If staffed, draw a card and this location takes 1 damage.',
    flavor: 'Run the cores hot enough and they answer tomorrow’s questions today.',
    turnEnd(g, ctx) {
      if (ctx.unit) {
        E().draw(g, ctx.pid, 1);
        E().damage(g, siteRef(ctx.self), 1, null, { psi: true });
      }
    },
  });
  def('oracle_engine', {
    name: 'Oracle Engine', type: 'unit', cost: 5, atk: 3, hp: 5, art: '👁️', faction: 'synod', aiValue: 2.5,
    text: '<b>Cycle End:</b> Gain 1 Research and restore 2 health to your colony.',
    flavor: 'It predicts storms, mutinies, and supply shortages with equal calm.',
    turnEnd(g, ctx) { E().gainResearch(g, ctx.pid, 1); E().heal(g, leaderRef(ctx.pid), 2); },
  });
  def('quantum_cascade', {
    name: 'Quantum Cascade', type: 'order', cost: 5, art: '🌀', faction: 'synod',
    text: 'Deal 2 damage to all enemy units. <b>Tech 8:</b> Gain 2 Research.',
    flavor: 'When the wave collapses, only our equations remain.',
    play(g, ctx) {
      g.players[1 - ctx.pid].board.filter(E().alive)
        .forEach((u) => E().damage(g, unitRef(u), 2, null, { order: true, pid: ctx.pid }));
      if (E().tech(g, ctx.pid, 8)) E().gainResearch(g, ctx.pid, 2);
    },
  });
  def('singularity_lance', {
    name: 'Singularity Lance', type: 'order', cost: 5, art: '🔱', faction: 'synod', target: 'any',
    text: 'Deal 6 damage. <b>Tech 5:</b> Deal 8 instead.',
    flavor: 'Focused gravity does not negotiate.',
    play(g, ctx) { E().damage(g, ctx.target, E().tech(g, ctx.pid, 5) ? 8 : 6, null, { order: true, pid: ctx.pid }); },
  });
  def('virtual_archive', {
    name: 'The Virtual World', type: 'site', cost: 4, hp: 6, art: '📚', faction: 'synod', project: true, unique: true,
    needsStaff: true, aiValue: 4.5, aiStaffed: 3, techReduction: 1,
    brief: 'Tech -1; staffed Orders draw (≤3)',
    text: '<b>Secret Project.</b> Your <b>Tech</b> thresholds are reduced by 1. While staffed, playing an Order with 3 or fewer cards in hand draws a card.',
    flavor: '“Knowledge is the only cargo that survived the fall.” — Academician Thessaly Vane',
    onOrder(g, ctx) { if (ctx.unit && g.players[ctx.pid].hand.length <= 3) E().draw(g, ctx.pid, 1); },
  });
  def('voice', {
    name: 'Perihelion Mainframe', type: 'unit', cost: 8, atk: 5, hp: 6, art: '🌌', faction: 'synod', random: true,
    text: '<b>Deploy:</b> Deal damage equal to your Research (up to 10), split randomly among enemy units and the enemy colony.',
    flavor: 'The ship is dead. Its mind is merely elsewhere.',
    deploy(g, ctx) {
      const n = Math.min(10, g.players[ctx.pid].research);
      for (let i = 0; i < n; i++) {
        const t = E().randomEnemy(g, ctx.pid);
        if (!t) break;
        E().damage(g, t, 1, null);
      }
    },
  });

  /* ============================================================ 4. The Tidewater Pirates */
  def('deckhand', {
    name: 'Tide Deckhand', type: 'unit', cost: 1, atk: 2, hp: 1, art: '⚓', faction: 'tide', aiValue: 0.5,
    text: '<b>Last Stand:</b> Add an Energy Cell to your hand.',
    flavor: 'Even overboard, he remembers to toss the battery dry.',
    lastStand(g, ctx) { E().addToHand(g, ctx.pid, 'cell'); },
  });
  def('shiv', {
    name: 'Shiv', type: 'order', cost: 1, art: '🗡️', faction: 'tide', target: 'unit',
    text: 'Deal 1 damage to a unit. Draw a card.',
    flavor: 'Cheap, quiet, and always handy.',
    play(g, ctx) { E().damage(g, ctx.target, 1, null, { order: true, pid: ctx.pid }); E().draw(g, ctx.pid, 1); },
  });
  def('fence_runner', {
    name: 'Fence Runner', type: 'unit', cost: 1, atk: 1, hp: 2, art: '🏃', faction: 'tide', kw: { mobile: true },
    text: '<b>Mobile.</b> <b>Deploy:</b> Reduce the cost of a random foreign card in your hand by 1.',
    flavor: 'Fell off a University transport. Still warm.',
    deploy(g, ctx) {
      const pool = g.players[ctx.pid].hand.filter((h) => E().isForeign(g, ctx.pid, h.id) && h.cost > 0);
      const pick = E().pick(g, pool);
      if (pick) pick.cost = Math.max(0, pick.cost - 1);
    },
  });
  def('leech_diver', {
    name: 'Leech Diver', type: 'unit', cost: 2, atk: 2, hp: 3, art: '🤿', faction: 'tide', kw: { siphon: true },
    text: '<b>Siphon.</b>',
    flavor: 'Tap their fuel lines from under the silt.',
  });
  def('sabotage', {
    name: 'Sabotage', type: 'order', cost: 2, art: '💣', faction: 'tide', target: 'enemyUnitOrSite',
    text: 'Deal 3 damage to an enemy unit, or 5 damage to an enemy location.',
    flavor: 'A bent paperclip in the coolant valve does wonders.',
    play(g, ctx) { E().damage(g, ctx.target, ctx.target.k === 's' ? 5 : 3, null, { order: true, pid: ctx.pid }); },
  });
  def('smugglers_dock', {
    name: "Smuggler's Dock", type: 'site', cost: 1, hp: 4, art: '🚢', faction: 'tide', aiValue: 2.5,
    brief: 'Arrivals gain Blitz, +1/+0',
    text: 'Units that arrive in this lane gain <b>Blitz</b> and +1/+0.',
    flavor: 'Unlisted pier, fast boats, no customs.',
    onArrive(g, ctx) { ctx.unit.kw.blitz = true; ctx.unit.ready = true; E().buff(g, ctx.unit, 1, 0); },
  });
  def('grapple_line', {
    name: 'Grapple Line', type: 'order', cost: 2, art: '🪝', faction: 'tide', target: 'enemyUnit',
    text: 'Deal 2 damage to an enemy unit and pull it 1 lane sideways into an empty lane.',
    flavor: 'Drag the sentry off his turret and walk right past.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      E().damage(g, ctx.target, 2, null, { order: true, pid: ctx.pid });
      if (E().alive(f.unit)) E().pushUnit(g, f.unit);
    },
  });
  def('smuggled_cache', {
    name: 'Smuggled Cache', type: 'site', cost: 2, hp: 5, art: '🧰', faction: 'tide', aiValue: 3,
    brief: '+1 Cell/turn; raze draws 1',
    text: '<b>Cycle Start:</b> Add an Energy Cell to your hand. If this location is razed, draw a card.',
    flavor: 'Buried in waterproof crates wherever the tide recedes.',
    turnStart(g, ctx) { E().addToHand(g, ctx.pid, 'cell'); },
    onRaze(g, ctx) { E().draw(g, ctx.pid, 1); },
  });
  def('skyjack', {
    name: 'Skyjack Raider', type: 'unit', cost: 3, atk: 3, hp: 4, art: '🪂', faction: 'tide', kw: { aerial: true },
    text: '<b>Aerial.</b>',
    flavor: 'Walls only stop people who walk.',
  });
  def('skiff_hangar', {
    name: 'Aerospace Hangar', type: 'site', cost: 2, hp: 4, art: '🛫', faction: 'tide', needsStaff: true, aiValue: 1.5, aiStaffed: 2.5,
    grant: { aerial: true },
    brief: 'Unit here has Aerial',
    text: 'The unit stationed here has <b>Aerial</b>.',
    flavor: 'Strap two thrusters to anything and call it a gunship.',
  });
  def('privateer_cutter', {
    name: 'Privateer Cutter', type: 'unit', cost: 3, atk: 3, hp: 3, art: '⛵', faction: 'tide', kw: { blitz: true },
    text: '<b>Blitz.</b> When it attacks a location or colony, add an Energy Cell to your hand.',
    flavor: 'Hit the depot, pocket the cells, vanish in the fog.',
    onAttack(g, ctx) { if (ctx.target && ctx.target.k !== 'u') E().addToHand(g, ctx.pid, 'cell'); },
  });
  def('corsair_captain', {
    name: 'Corsair Captain', type: 'unit', cost: 4, atk: 4, hp: 4, art: '🏴‍☠️', faction: 'tide', kw: { blitz: true },
    text: '<b>Blitz.</b>',
    flavor: 'First onto the deck, last to split the loot.',
  });
  def('corsair_interceptor', {
    name: 'Needlejet Corsair', type: 'unit', cost: 4, atk: 4, hp: 4, art: '🦅', faction: 'tide', kw: { aerial: true, interceptor: true },
    text: '<b>Aerial.</b> <b>Interceptor.</b>',
    flavor: 'Owns the clouds above the shoals.',
  });
  def('hostile_salvage', {
    name: 'Hostile Salvage', type: 'order', cost: 3, art: '🧲', faction: 'tide', target: 'enemySite',
    targetFilter: (g, s) => s.hp <= 4,
    text: 'Destroy an enemy location with 4 or less Integrity and draw a card.',
    flavor: 'If you cannot guard it, you do not own it.',
    play(g, ctx) { E().destroy(g, ctx.target); E().draw(g, ctx.pid, 1); },
  });
  def('hijack', {
    name: 'Hijack', type: 'order', cost: 6, art: '🎭', faction: 'tide', target: 'enemyUnit',
    targetFilter: (g, u) => u.atk <= 3,
    text: 'Take control of an enemy unit with 3 or less Attack. It crosses to your side of its lane.',
    flavor: 'Better pay, shorter hours, fresher rum.',
    play(g, ctx) { E().steal(g, ctx.target, ctx.pid); },
  });
  def('gunship', {
    name: 'Tidewater Gunship', type: 'unit', cost: 6, atk: 5, hp: 6, art: '🚁', faction: 'tide', kw: { aerial: true, siphon: true },
    text: '<b>Aerial.</b> <b>Siphon.</b>',
    flavor: 'Roars in low, drains the silos, climbs back into the squall.',
  });
  def('sovereign_reef', {
    name: 'The Maritime Control Center', type: 'site', cost: 5, hp: 6, art: '🏝️', faction: 'tide', project: true, unique: true,
    aiValue: 6, random: true, raiderBuff: 1,
    brief: 'Foreign card (-1E); Blitz/Air +1 Atk',
    text: '<b>Secret Project.</b> Your <b>Blitz</b> and <b>Aerial</b> units have +1 Attack. <b>Cycle Start:</b> Add a random foreign card to your hand; it costs 1 less.',
    flavor: '“No charter. No council. No refunds.” — Captain Maro Quill',
    turnStart(g, ctx) {
      const id = E().randomForeignCard(g, ctx.pid);
      if (id) E().addToHand(g, ctx.pid, id, -1);
    },
  });
  def('kingpin', {
    name: 'Kingpin of the Shoals', type: 'unit', cost: 7, atk: 5, hp: 6, art: '👑', faction: 'tide', random: true,
    text: '<b>Deploy:</b> Add 2 random cards from other factions to your hand.',
    flavor: 'Everything on Planet belongs to someone. Briefly.',
    deploy(g, ctx) {
      for (let i = 0; i < 2; i++) {
        const id = E().randomForeignCard(g, ctx.pid);
        if (id) E().addToHand(g, ctx.pid, id);
      }
    },
  });

  /* ============================================================ 5. The Cinder Believers */
  def('ash_initiate', {
    name: 'Ash Initiate', type: 'unit', cost: 1, atk: 1, hp: 2, art: '🔥', faction: 'cinder', kw: { zeal: 1 }, aiValue: 0.8,
    text: '<b>Zeal 1.</b> <b>Last Stand:</b> Deal 1 damage to the enemy colony.',
    flavor: 'Carry the ember until your hands give out.',
    lastStand(g, ctx) { E().damage(g, leaderRef(1 - ctx.pid), 1, null); },
  });
  def('zealot_scout', {
    name: 'Fervent Runner', type: 'unit', cost: 1, atk: 1, hp: 2, art: '🏃‍♂️', faction: 'cinder', kw: { zeal: 2 },
    text: '<b>Zeal 2.</b>',
    flavor: 'Faith outruns caution every morning.',
  });
  def('anathema', {
    name: 'Anathema', type: 'order', cost: 1, art: '📜', faction: 'cinder', target: 'unitOrSite',
    text: 'Deal 2 damage to a unit or location. If the opponent has 5+ Research, deal 3 instead.',
    flavor: 'Every proud equation ends in smoke.',
    play(g, ctx) {
      const n = g.players[1 - ctx.pid].research >= 5 ? 3 : 2;
      E().damage(g, ctx.target, n, null, { order: true, pid: ctx.pid });
    },
  });
  def('pyre_bearer', {
    name: 'Pyre Bearer', type: 'unit', cost: 2, atk: 2, hp: 3, art: '🔦', faction: 'cinder', kw: { zeal: 2 },
    text: '<b>Zeal 2.</b>',
    flavor: 'Fierce on the charge, unconcerned with tomorrow.',
  });
  def('penitent_shield', {
    name: 'Penitent Warden', type: 'unit', cost: 2, atk: 2, hp: 4, art: '🛡️', faction: 'cinder', kw: { guard: true }, aiValue: 1,
    text: '<b>Guard.</b> <b>Last Stand:</b> Give a random friendly unit +1/+1.',
    flavor: 'His fall steadies the line behind him.',
    lastStand(g, ctx) {
      const allies = g.players[ctx.pid].board.filter(E().alive);
      const t = E().pick(g, allies);
      if (t) E().buff(g, t, 1, 1);
    },
  });
  def('chapel_of_embers', {
    name: 'Chapel of Embers', type: 'site', cost: 2, hp: 5, art: '⛪', faction: 'cinder', needsStaff: true, aiValue: 2, aiStaffed: 2.5,
    brief: 'Unit here gains +1/+1 & Zeal',
    text: '<b>Cycle End:</b> Give the unit stationed here +1/+1 (and <b>Zeal 1</b> if it has none).',
    flavor: 'Built from scorched plating, lit by oil lamps.',
    turnEnd(g, ctx) {
      if (ctx.unit) {
        if (!ctx.unit.kw.zeal) ctx.unit.kw.zeal = 1;
        E().buff(g, ctx.unit, 1, 1);
      }
    },
  });
  def('vow_of_ruin', {
    name: 'Vow of Ruin', type: 'order', cost: 2, art: '🩸', faction: 'cinder', target: 'allyUnit',
    text: 'Give a friendly unit +2/+2 and <b>Zeal 1</b>.',
    flavor: 'Swear no retreat and fear dissolves.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (f) {
        E().buff(g, f.unit, 2, 2);
        f.unit.kw.zeal = (f.unit.kw.zeal || 0) + 1;
      }
    },
  });
  def('inquisitor_cell', {
    name: 'Inquisitor Cell', type: 'unit', cost: 3, atk: 2, hp: 5, art: '⚖️', faction: 'cinder', aiValue: 2,
    text: 'Whenever the enemy plays an Order, deal 1 damage to their colony.',
    flavor: 'We watch the broadcasts. We answer with fire.',
    onEnemyOrder(g, ctx) { E().damage(g, leaderRef(1 - ctx.pid), 1, null); },
  });
  def('witch_hunter', {
    name: 'Mind-Purge Zealot', type: 'unit', cost: 3, atk: 3, hp: 3, art: '🗡️', faction: 'cinder', kw: { psi: true, zeal: 1 },
    text: '<b>Psi.</b> <b>Zeal 1.</b>',
    flavor: 'Neither shield nor bunker hides a guilty mind.',
  });
  def('belfry_spire', {
    name: 'Belfry Spire', type: 'site', cost: 2, hp: 4, art: '🔔', faction: 'cinder', aiValue: 3.5,
    brief: 'Dead allies heal 1 & buff +1/+0',
    text: 'Whenever a friendly unit is destroyed, restore 1 health to your colony and give a random ally +1/+0.',
    flavor: 'Every toll names a martyr and stiffens the living.',
    onAllyDeath(g, ctx) {
      E().heal(g, leaderRef(ctx.pid), 1);
      const allies = g.players[ctx.pid].board.filter(E().alive);
      const t = E().pick(g, allies);
      if (t) E().buff(g, t, 1, 0);
    },
  });
  def('cinder_sermon', {
    name: 'Cinder Sermon', type: 'order', cost: 3, art: '📣', faction: 'cinder',
    text: 'Give all friendly units +1/+0 and <b>Zeal 1</b>. Draw a card.',
    flavor: '“Look at the sky we broke. Now march!”',
    play(g, ctx) {
      g.players[ctx.pid].board.filter(E().alive).forEach((u) => {
        E().buff(g, u, 1, 0);
        if (!u.kw.zeal) u.kw.zeal = 1;
      });
      E().draw(g, ctx.pid, 1);
    },
  });
  def('reliquary_vault', {
    name: 'Reliquary Vault', type: 'site', cost: 2, hp: 4, art: '⚱️', faction: 'cinder', aiValue: 3,
    brief: 'Heals colony; +1 Research if ally fell',
    text: '<b>Cycle End:</b> Restore 1 health to your colony. If a friendly unit died this turn, gain 1 Research and draw a card.',
    flavor: 'We keep the dog tags of the fallen, not the blueprints of machines.',
    turnEnd(g, ctx) {
      E().heal(g, leaderRef(ctx.pid), 1);
      if (g.players[ctx.pid].diedThisTurn > 0) {
        E().gainResearch(g, ctx.pid, 1);
        E().draw(g, ctx.pid, 1);
      }
    },
  });
  def('iconoclast', {
    name: 'Iconoclast', type: 'unit', cost: 4, atk: 4, hp: 4, art: '🪓', faction: 'cinder', kw: { blitz: true },
    siteBonus: 2,
    text: '<b>Blitz.</b> Deals +2 damage to locations.',
    flavor: 'Tear down every tower that reaches for the old orbit.',
  });
  def('purge_archive', {
    name: 'Purge the Archive', type: 'order', cost: 3, art: '🔥', faction: 'cinder', target: 'enemySite',
    text: 'Deal 4 damage to an enemy location and <b>Jam</b> it for 1 cycle. If it is razed, draw 2 cards.',
    flavor: 'Burn the servers. Free the minds.',
    play(g, ctx) {
      const f = E().findSite(g, ctx.target.uid);
      if (!f) return;
      E().damage(g, ctx.target, 4, null, { order: true, pid: ctx.pid });
      if (f.site.hp <= 0) E().draw(g, ctx.pid, 2);
      else E().jam(g, ctx.target, 1);
    },
  });
  def('martyr_engine', {
    name: 'Martyr Engine', type: 'unit', cost: 5, atk: 3, hp: 5, art: '🛎️', faction: 'cinder', kw: { guard: true }, aiValue: 2,
    text: '<b>Guard.</b> <b>Last Stand:</b> Deal 2 damage to all enemy units in this lane and neighbouring lanes.',
    flavor: 'Even its wreckage burns for three days.',
    lastStand(g, ctx) {
      g.players[1 - ctx.pid].board.filter((u) => E().alive(u) && near(u.lane, ctx.self.lane))
        .forEach((u) => E().damage(g, unitRef(u), 2, null));
    },
  });
  def('fanatic_charger', {
    name: 'Crusade Rider', type: 'unit', cost: 5, atk: 4, hp: 4, art: '🐎', faction: 'cinder', kw: { blitz: true, zeal: 2 },
    text: '<b>Blitz.</b> <b>Zeal 2.</b>',
    flavor: 'Six attack on the charge, no intention of turning back.',
  });
  def('eternal_pyre', {
    name: 'The Eternal Pyre', type: 'site', cost: 5, hp: 7, art: '🌋', faction: 'cinder', project: true, unique: true, aiValue: 6,
    zealAura: 1, razeBonus: 3,
    brief: 'Allies Zeal +1; razing deals +3 dmg',
    text: '<b>Secret Project.</b> All friendly units gain <b>+1 Zeal</b>. Whenever you raze an enemy location, deal 3 extra damage to the enemy colony.',
    flavor: '“We built a god of wire and glass, and it fell out of the sky. Never again.” — Sister Mara Solis',
  });
  def('seraph_wreck', {
    name: 'Seraph of the Wreck', type: 'unit', cost: 8, atk: 5, hp: 6, art: '👼', faction: 'cinder', kw: { aerial: true, zeal: 3 },
    text: '<b>Aerial.</b> <b>Zeal 3.</b> <b>Deploy:</b> Destroy a random enemy location with 4 or less Integrity.',
    flavor: 'Wings hammered from heat-shield tiles, descending in judgment.',
    deploy(g, ctx) {
      const sites = g.players[1 - ctx.pid].sites.filter((s) => E().alive(s) && s.hp <= 4);
      const t = E().pick(g, sites);
      if (t) E().destroy(g, siteRef(t));
    },
  });

  /* ============================================================ 6. Vance Industries */
  def('courier_broker', {
    name: 'Courier Broker', type: 'unit', cost: 1, atk: 2, hp: 2, art: '💼', faction: 'auric',
    text: '<b>Deploy:</b> Add an Energy Cell to your hand.',
    flavor: 'Never sign a contract without a deposit.',
    deploy(g, ctx) { E().addToHand(g, ctx.pid, 'cell'); },
  });
  def('ledger_bot', {
    name: 'Ledger Bot', type: 'unit', cost: 1, atk: 2, hp: 2, art: '🧮', faction: 'auric', overcharge: 1,
    text: '<b>Overcharge 1:</b> Gain +1/+2.',
    flavor: 'Counts kilowatt-hours down to the third decimal.',
    deploy(g, ctx) { if (ctx.overcharged) E().buff(g, ctx.self, 1, 2); },
  });
  def('bribe', {
    name: 'Bribe', type: 'order', cost: 1, art: '💰', faction: 'auric', target: 'enemyUnit', overcharge: 1,
    text: '<b>Jam</b> an enemy unit for 1 cycle. <b>Overcharge 1:</b> Draw a card.',
    flavor: 'Everyone has a price; most are surprisingly modest.',
    play(g, ctx) {
      E().jam(g, ctx.target, 1);
      if (ctx.overcharged) E().draw(g, ctx.pid, 1);
    },
  });
  def('solar_array', {
    name: 'Solar Collector', type: 'site', cost: 2, hp: 5, art: '☀️', faction: 'auric', aiValue: 4,
    brief: '+1 Energy Cell each cycle',
    text: '<b>Cycle Start:</b> Add an Energy Cell to your hand.',
    flavor: 'Sunlight is free. Selling it is an art.',
    turnStart(g, ctx) { E().addToHand(g, ctx.pid, 'cell'); },
  });
  def('contract_guard', {
    name: 'Contract Guard', type: 'unit', cost: 2, atk: 1, hp: 4, art: '💂', faction: 'auric', kw: { guard: true }, overcharge: 1,
    text: '<b>Guard.</b> <b>Overcharge 1:</b> Gain +1/+2.',
    flavor: 'Standard rate gets a shield; overtime gets loyalty.',
    deploy(g, ctx) { if (ctx.overcharged) E().buff(g, ctx.self, 1, 2); },
  });
  def('dividend', {
    name: 'Quarterly Dividend', type: 'order', cost: 2, art: '📈', faction: 'auric', overcharge: 1,
    text: 'Draw a card and add an Energy Cell to your hand. <b>Overcharge 1:</b> Draw an extra card.',
    flavor: 'Compound interest outlasts empires.',
    play(g, ctx) {
      E().draw(g, ctx.pid, ctx.overcharged ? 2 : 1);
      E().addToHand(g, ctx.pid, 'cell');
    },
  });
  def('mercenary_lancer', {
    name: 'Mercenary Lancer', type: 'unit', cost: 3, atk: 3, hp: 4, art: '🏇', faction: 'auric', overcharge: 1,
    text: '<b>Overcharge 1:</b> Gain <b>Blitz</b> and <b>Shielded</b>.',
    flavor: 'Pay the hazard bonus and he rides tonight.',
    deploy(g, ctx) {
      if (ctx.overcharged) { ctx.self.kw.blitz = true; ctx.self.kw.shield = true; ctx.self.ready = true; }
    },
  });
  def('collector_skiff', {
    name: 'Collector Skiff', type: 'unit', cost: 3, atk: 3, hp: 3, art: '🛸', faction: 'auric', kw: { aerial: true, siphon: true },
    text: '<b>Aerial.</b> <b>Siphon.</b>',
    flavor: 'Skims thermal drafts and unpaid debts alike.',
  });
  def('gold_barricade', {
    name: 'Aegis Vault-Guard', type: 'unit', cost: 3, atk: 3, hp: 4, art: '🏦', faction: 'auric', kw: { guard: true }, overcharge: 2,
    text: '<b>Guard.</b> <b>Overcharge 2:</b> Gain <b>Shielded</b> and your colony gains 3 Armor.',
    flavor: 'Protected by three-inch titanium and an ironclad NDA.',
    deploy(g, ctx) {
      if (ctx.overcharged) { ctx.self.kw.shield = true; E().gainArmor(g, ctx.pid, 3); }
    },
  });
  def('exchange_spire', {
    name: 'Energy Bank', type: 'site', cost: 3, hp: 5, art: '🏢', faction: 'auric', aiValue: 4,
    brief: '1+ Energy left: draw & heal 2',
    text: '<b>Cycle End:</b> If you have 1 or more unspent Energy, draw a card and restore 2 health to your colony.',
    flavor: 'Liquidity is survival.',
    turnEnd(g, ctx) {
      if (g.players[ctx.pid].energy >= 1) {
        E().draw(g, ctx.pid, 1);
        E().heal(g, leaderRef(ctx.pid), 2);
      }
    },
  });
  def('hostile_takeover', {
    name: 'Hostile Takeover', type: 'order', cost: 3, art: '📑', faction: 'auric', target: 'unit',
    text: 'Deal 4 damage to a unit. If it is destroyed, gain 2 Energy this turn.',
    flavor: 'Liquidate the competition and pocket the overhead.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      E().damage(g, ctx.target, 4, null, { order: true, pid: ctx.pid });
      if (f.unit.hp <= 0) E().gainEnergy(g, ctx.pid, 2);
    },
  });
  def('thermal_lease', {
    name: 'Borehole Lease', type: 'order', cost: 2, art: '🌋', faction: 'auric', target: 'column',
    text: 'Turn a lane into a <b>Thermal Borehole</b>, deal 2 damage to the enemy unit there, and add 2 Energy Cells to your hand.',
    flavor: 'Mineral rights filed before the lava cooled.',
    play(g, ctx) {
      E().setTerrain(g, ctx.target.lane, 'borehole');
      const foe = E().unitAt(g, 1 - ctx.pid, ctx.target.lane);
      if (foe && E().alive(foe)) E().damage(g, unitRef(foe), 2, null, { order: true, pid: ctx.pid });
      E().addToHand(g, ctx.pid, 'cell');
      E().addToHand(g, ctx.pid, 'cell');
    },
  });
  def('vault_drone', {
    name: 'Vault Drone', type: 'unit', cost: 4, atk: 3, hp: 5, art: '🤖', faction: 'auric', kw: { guard: true },
    text: '<b>Guard.</b> <b>Deploy:</b> Your colony gains 2 Armor plus Armor equal to your remaining Energy (up to 6).',
    flavor: 'Unspent capital hardens into hull plating.',
    deploy(g, ctx) {
      const a = Math.min(6, 2 + g.players[ctx.pid].energy);
      if (a > 0) E().gainArmor(g, ctx.pid, a);
    },
  });
  def('guild_enforcer', {
    name: 'Guild Enforcer', type: 'unit', cost: 5, atk: 4, hp: 5, art: '🕶️', faction: 'auric', target: 'enemyUnitOrSite', overcharge: 2,
    text: '<b>Overcharge 2:</b> Deal 5 damage to an enemy unit or location.',
    flavor: 'Handles delinquent accounts personally.',
    deploy(g, ctx) { if (ctx.overcharged && ctx.target) E().damage(g, ctx.target, 5, null); },
  });
  def('syndicate_titan', {
    name: 'Syndicate Exo-Rig', type: 'unit', cost: 6, atk: 5, hp: 5, art: '🦾', faction: 'auric', overcharge: 2,
    text: '<b>Overcharge 2:</b> Gain +2/+2, <b>Guard</b>, and <b>Shielded</b>.',
    flavor: 'Commercial chassis; military-grade financing.',
    deploy(g, ctx) { if (ctx.overcharged) { E().buff(g, ctx.self, 2, 2); ctx.self.kw.guard = true; ctx.self.kw.shield = true; } },
  });
  def('orbital_brokerage', {
    name: 'Orbital Brokerage', type: 'order', cost: 4, art: '🛰️', faction: 'auric', overcharge: 2,
    text: 'Draw 2 cards and reduce their cost by 1. <b>Overcharge 2:</b> Add 2 Energy Cells to your hand.',
    flavor: 'Trade routes open the moment the first beacon blinks.',
    play(g, ctx) {
      const p = g.players[ctx.pid];
      // by uid, not by position: a hand over its limit may have given up an older card to make room
      const had = new Set(p.hand.map((h) => h.uid));
      E().draw(g, ctx.pid, 2);
      p.hand.forEach((h) => { if (!had.has(h.uid)) h.cost = Math.max(0, h.cost - 1); });
      if (ctx.overcharged) { E().addToHand(g, ctx.pid, 'cell'); E().addToHand(g, ctx.pid, 'cell'); }
    },
  });
  def('meridian_exchange', {
    name: 'The Merchant Exchange', type: 'site', cost: 5, hp: 6, art: '🏛️', faction: 'auric', project: true, unique: true, aiValue: 6.5,
    energyCap: 12,
    brief: 'Max Energy 12; +1E & +Cell/turn',
    text: '<b>Secret Project.</b> Your maximum Energy cap is 12. <b>Cycle Start:</b> Gain 1 Energy and add an Energy Cell to your hand.',
    flavor: '“Ideology does not keep the oxygen scrubbers running. Credit does.” — CEO Kofi Vance',
    turnStart(g, ctx) { E().gainEnergy(g, ctx.pid, 1); E().addToHand(g, ctx.pid, 'cell'); },
  });
  def('gilded_leviathan', {
    name: 'Gilded Leviathan', type: 'unit', cost: 8, atk: 6, hp: 7, art: '🐳', faction: 'auric', random: true,
    text: '<b>Deploy:</b> Spend all remaining Energy; gain +1/+1 and deal 1 damage to a random enemy for each Energy spent.',
    flavor: 'A walking treasury armed with capacitor cannons.',
    deploy(g, ctx) {
      const p = g.players[ctx.pid];
      const spent = p.energy;
      if (spent <= 0) return;
      p.energy = 0;
      E().buff(g, ctx.self, spent, spent);
      for (let i = 0; i < spent; i++) {
        const t = E().randomEnemy(g, ctx.pid);
        if (!t) break;
        E().damage(g, t, 1, null);
      }
    },
  });

  /* ============================================================ 7. The Redline Federation */
  def('outrider_recon', {
    name: 'Outrider Recon', type: 'unit', cost: 1, atk: 2, hp: 1, art: '🏍️', faction: 'redline', kw: { mobile: true, flank: 1 },
    text: '<b>Mobile.</b> <b>Flank +1.</b>',
    flavor: 'Never hit a line where it expects you.',
  });
  def('field_spotter', {
    name: 'Field Spotter', type: 'unit', cost: 1, atk: 1, hp: 2, art: '🔭', faction: 'redline', target: 'allyUnit',
    text: '<b>Deploy:</b> Give another friendly unit +1/+1 and <b>Flank +1</b>.',
    flavor: 'Wind ten knots west, armor thin on the left.',
    deploy(g, ctx) {
      if (!ctx.target) return;
      const f = E().find(g, ctx.target.uid);
      if (f) { E().buff(g, f.unit, 1, 1); f.unit.kw.flank = (f.unit.kw.flank || 0) + 1; }
    },
  });
  def('flanking_maneuver', {
    name: 'Flanking Maneuver', type: 'order', cost: 1, art: '↪️', faction: 'redline', target: 'allyUnit',
    text: 'Give a friendly unit +1/+1 and <b>Mobile</b>. It may move again this turn.',
    flavor: 'Slide one ridge over and turn their cover into a trap.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      E().buff(g, f.unit, 1, 1);
      f.unit.kw.mobile = true;
      f.unit.moved = false;
    },
  });
  def('flak_battery', {
    name: 'AAA Rover', type: 'unit', cost: 2, atk: 2, hp: 3, art: '🔫', faction: 'redline', kw: { interceptor: true },
    text: '<b>Interceptor.</b>',
    flavor: 'Needlejets learn quickly which ridges belong to the Federation.',
  });
  def('forward_outpost', {
    name: 'Forward Outpost', type: 'site', cost: 1, hp: 4, art: '⛺', faction: 'redline', needsStaff: true, aiValue: 2, aiStaffed: 2.5,
    grant: { mobile: true, flank: 1 },
    brief: 'Unit: Mobile, Flank +1, +1/+1',
    text: 'The unit stationed here has <b>Mobile</b> and <b>Flank +1</b>. <b>Cycle End:</b> It gains +1/+1.',
    flavor: 'Pack light, strike sideways, relocate before dawn.',
    turnEnd(g, ctx) { if (ctx.unit) E().buff(g, ctx.unit, 1, 1); },
  });
  def('shock_trooper', {
    name: 'Shock Trooper', type: 'unit', cost: 2, atk: 2, hp: 3, art: '🪖', faction: 'redline', kw: { veteran: true }, aiValue: 1.2,
    text: '<b>Veteran:</b> First kill grants +1/+1 and <b>Shielded</b>.',
    flavor: 'Survive one firefight and the Federation issues composite plating.',
    onPromote(g, ctx) { E().buff(g, ctx.self, 1, 1); ctx.self.kw.shield = true; },
  });
  def('ridge_engineers', {
    name: 'Ridge Engineers', type: 'unit', cost: 2, atk: 2, hp: 3, art: '⛰️', faction: 'redline',
    text: '<b>Deploy:</b> Turn this lane into a <b>High Ridge</b> (+1 Reach).',
    flavor: 'If the ground is flat, pile rock until it isn’t.',
    deploy(g, ctx) { E().setTerrain(g, ctx.self.lane, 'ridge'); },
  });
  def('suppressive_salvo', {
    name: 'Suppressive Salvo', type: 'order', cost: 3, art: '💥', faction: 'redline', target: 'enemyUnit',
    text: 'Deal 2 damage to an enemy unit, push it 1 lane sideways, and draw a card.',
    flavor: 'Pin them, shift them, break the formation.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      E().damage(g, ctx.target, 2, null, { order: true, pid: ctx.pid });
      if (E().alive(f.unit)) E().pushUnit(g, f.unit);
      E().draw(g, ctx.pid, 1);
    },
  });
  def('command_post', {
    name: 'Command Center', type: 'site', cost: 1, hp: 4, art: '🎖️', faction: 'redline', aiValue: 3,
    brief: 'Arrivals & movers gain +1/+1',
    text: 'Whenever a friendly unit arrives in or moves into this lane, give it +1/+1.',
    flavor: 'Rotate squads through the bunker; send them back sharper.',
    onArrive(g, ctx) { if (ctx.unit) E().buff(g, ctx.unit, 1, 1); },
    onMoveArrive(g, ctx) { if (ctx.unit) E().buff(g, ctx.unit, 1, 1); },
  });
  def('ambush_squad', {
    name: 'Ambush Squad', type: 'unit', cost: 3, atk: 3, hp: 4, art: '🎯', faction: 'redline', kw: { mobile: true, flank: 2 },
    text: '<b>Mobile.</b> <b>Flank +2.</b>',
    flavor: 'Five attack from the blind side, gone before the smoke clears.',
  });
  def('valkyrie_drop', {
    name: 'Drop Pod Squad', type: 'unit', cost: 4, atk: 3, hp: 3, art: '🪂', faction: 'redline', kw: { blitz: true, flank: 2 },
    text: '<b>Blitz.</b> <b>Flank +2.</b>',
    flavor: 'Orbital insertion directly onto the enemy flank.',
  });
  def('sniper_nest', {
    name: 'Sniper Team', type: 'unit', cost: 4, atk: 3, hp: 3, art: '🎯', faction: 'redline', kw: { artillery: true, veteran: true }, aiValue: 1.5,
    text: '<b>Artillery.</b> <b>Veteran:</b> First kill grants +1/+1.',
    flavor: 'Two lanes away, one breath, one notch.',
    onPromote(g, ctx) { E().buff(g, ctx.self, 1, 1); },
  });
  def('aa_cruiser', {
    name: 'Aegis Flak-Walker', type: 'unit', cost: 4, atk: 3, hp: 5, art: '🛡️', faction: 'redline', kw: { interceptor: true, guard: true },
    text: '<b>Guard.</b> <b>Interceptor.</b>',
    flavor: 'Blocks ground and sky in a single chassis.',
  });
  def('artillery_barrage', {
    name: 'Fire Mission', type: 'order', cost: 4, art: '🚀', faction: 'redline', target: 'column',
    text: 'Choose a lane. Deal 3 damage to the enemy unit and location there, and 1 to enemy units in neighbouring lanes.',
    flavor: 'Coordinates confirmed. Fire for effect.',
    play(g, ctx) {
      const c = ctx.target.lane;
      const foe = g.players[1 - ctx.pid];
      foe.board.filter((u) => E().alive(u) && near(u.lane, c))
        .forEach((u) => E().damage(g, unitRef(u), u.lane === c ? 3 : 1, null, { order: true, pid: ctx.pid }));
      const s = E().siteAt(g, 1 - ctx.pid, c);
      if (s && E().alive(s)) E().damage(g, siteRef(s), 3, null, { order: true, pid: ctx.pid });
    },
  });
  def('tactical_airlift', {
    name: 'Tactical Airlift', type: 'order', cost: 4, art: '🚁', faction: 'redline', target: 'allyUnit',
    text: 'Give a friendly unit +2/+2 and <b>Mobile</b>. Ready it so it can attack and move again.',
    flavor: 'Pull the veteran off the left flank and drop him through the breach.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      E().buff(g, f.unit, 2, 2);
      f.unit.kw.mobile = true;
      f.unit.ready = true;
      f.unit.attacked = false;
      f.unit.moved = false;
      f.unit.summonedTurn = -1;
    },
  });
  def('elite_commando', {
    name: 'Elite Commando', type: 'unit', cost: 5, atk: 4, hp: 4, art: '🥷', faction: 'redline', kw: { mobile: true, veteran: true }, aiValue: 1.5,
    text: '<b>Mobile.</b> <b>Veteran:</b> First kill grants +2/+2 and <b>Shielded</b>.',
    flavor: 'Trained for zero-g, jungle rot, and bad odds.',
    onPromote(g, ctx) { E().buff(g, ctx.self, 2, 2); ctx.self.kw.shield = true; },
  });
  def('command_nexus', {
    name: 'The Command Nexus', type: 'site', cost: 3, hp: 7, art: '📡', faction: 'redline', project: true, unique: true,
    needsStaff: true, aiValue: 5.5, aiStaffed: 3.5, globalMobile: true, globalFlank: 1,
    brief: 'Staffed: all allies Mobile & Flank +1',
    text: '<b>Secret Project.</b> While staffed, all your units have <b>Mobile</b> and <b>Flank +1</b>.',
    flavor: '“Armor fails. Plans fail. Only the soldier who outmaneuvers the storm survives.” — Colonel Soren Kade',
  });
  def('marshals_vanguard', {
    name: "Colonel's Vanguard", type: 'unit', cost: 7, atk: 5, hp: 5, art: '⚔️', faction: 'redline',
    kw: { mobile: true, interceptor: true, veteran: true },
    text: '<b>Mobile.</b> <b>Interceptor.</b> <b>Veteran.</b> <b>Deploy:</b> Give friendly units in neighbouring lanes +1/+1.',
    flavor: 'Where the Colonel plants the standard, the ridge holds.',
    deploy(g, ctx) {
      g.players[ctx.pid].board.forEach((u) => {
        if (u.uid !== ctx.self.uid && near(u.lane, ctx.self.lane)) E().buff(g, u, 1, 1);
      });
    },
  });

  /* ============================================================ Expansion: Second Planetfall
   * Cards built around synergies any faction can use: lane terrain, units stationed at locations,
   * friendly units dying, Energy Cells, Research Breakthroughs, razing, moving and keywords.
   */

  /* ------------------------------------------------------------ colonist */
  def('colony_militia', {
    name: 'Colony Militia', type: 'unit', cost: 1, atk: 1, hp: 2, art: '👥',
    text: '<b>Deploy:</b> If stationed at a friendly location, gain +1/+1.',
    flavor: 'Hydroponics techs by day. Tonight they hold the airlock.',
    deploy(g, ctx) { if (E().siteBehind(g, ctx.self)) E().buff(g, ctx.self, 1, 1); },
  });
  def('geo_survey', {
    name: 'Geosurvey Team', type: 'unit', cost: 2, atk: 2, hp: 2, art: '🧭',
    text: '<b>Deploy:</b> If this lane has terrain, draw a card.',
    flavor: 'Every ridge is a question. Every vent is an answer.',
    deploy(g, ctx) { if (E().terrainAt(g, ctx.self.lane)) E().draw(g, ctx.pid, 1); },
  });
  def('freight_crawler', {
    name: 'Supply Crawler', type: 'unit', cost: 2, atk: 1, hp: 3, art: '🚛', aiValue: 1,
    text: '<b>Cycle Start:</b> If stationed at a friendly location, add an Energy Cell to your hand.',
    flavor: 'Slow, ugly, and the only reason the lights stay on.',
    turnStart(g, ctx) { if (E().siteBehind(g, ctx.self)) E().addToHand(g, ctx.pid, 'cell'); },
  });
  def('reclamation_vats', {
    name: 'Recycling Tanks', type: 'site', cost: 1, hp: 4, art: '🛢️', aiValue: 2.5,
    brief: '1st ally death each turn: +Cell',
    text: 'The first time a friendly unit is destroyed each turn, add an Energy Cell to your hand.',
    flavor: 'Nothing that lands on Planet is ever thrown away. Nothing, and no one.',
    onAllyDeath(g, ctx) {
      if (ctx.self.lastVatTurn === g.turn) return;
      ctx.self.lastVatTurn = g.turn;
      E().addToHand(g, ctx.pid, 'cell');
    },
  });
  def('blackbox_gunnery', {
    name: 'Black Box: Gunnery Log', type: 'order', cost: 2, art: '📼', target: 'any', blackBox: true,
    text: 'Deal 2 damage, plus 1 for each other <b>Black Box</b> you have played this game.',
    flavor: 'Firing solutions for a war the ship never reached.',
    play(g, ctx) { E().damage(g, ctx.target, 2 + (g.players[ctx.pid].blackBox || 0), null, { order: true, pid: ctx.pid }); },
  });
  def('blackbox_medical', {
    name: 'Black Box: Medical Log', type: 'order', cost: 2, art: '📼', blackBox: true,
    text: 'Restore 4 health to your colony, plus 2 for each other <b>Black Box</b> you have played this game.',
    flavor: 'Forty thousand sleepers, every heartbeat on file.',
    play(g, ctx) { E().heal(g, leaderRef(ctx.pid), 4 + 2 * (g.players[ctx.pid].blackBox || 0)); },
  });
  def('blackbox_flight', {
    name: 'Black Box: Flight Log', type: 'order', cost: 1, art: '📼', blackBox: true,
    text: 'Draw a card. If you have played 2 or more other <b>Black Boxes</b> this game, draw 2 more.',
    flavor: 'The last entry is a course correction nobody ordered.',
    play(g, ctx) { E().draw(g, ctx.pid, (g.players[ctx.pid].blackBox || 0) >= 2 ? 3 : 1); },
  });
  def('landshaper', {
    name: 'Superformer Crew', type: 'unit', cost: 3, atk: 2, hp: 4, art: '🏔️',
    text: '<b>Deploy:</b> If this lane has no terrain, copy a neighbouring lane’s terrain here.',
    flavor: 'Give us a season and a fusion torch and we will move the horizon.',
    deploy(g, ctx) {
      const ln = ctx.self.lane;
      if (E().terrainAt(g, ln)) return;
      // nearer the centre first, then the left-hand lane
      const src = [ln - 1, ln + 1].filter((x) => x >= 0 && x < E().LANES && E().terrainAt(g, x))
        .sort((a, b) => Math.abs(a - E().CENTER) - Math.abs(b - E().CENTER) || a - b)[0];
      if (src != null) E().setTerrain(g, ln, E().terrainAt(g, src));
    },
  });
  def('field_theorist', {
    name: 'Field Theorist', type: 'unit', cost: 3, atk: 2, hp: 3, art: '🎓',
    text: '<b>Deploy:</b> Gain +1/+1 for each Research Breakthrough you have reached.',
    flavor: 'She tests every hypothesis personally, usually at close range.',
    deploy(g, ctx) {
      const r = g.players[ctx.pid].research;
      const n = E().milestones(g, ctx.pid).filter((m) => r >= m).length;
      if (n > 0) E().buff(g, ctx.self, n, n);
    },
  });
  def('wayfarer', {
    name: 'Dust Wayfarer', type: 'unit', cost: 3, atk: 2, hp: 3, art: '🧳', kw: { mobile: true }, aiValue: 1,
    text: '<b>Mobile.</b> Whenever this unit moves, it gains +1/+1.',
    flavor: 'Home is wherever the storm is not.',
    onMove(g, ctx) { E().buff(g, ctx.self, 1, 1); },
  });
  def('dreamcaster_pylon', {
    name: 'Dream Twister', type: 'site', cost: 2, hp: 4, art: '🪬', needsStaff: true, aiValue: 1.5, aiStaffed: 2,
    grant: { psi: true, zeal: 1 },
    brief: 'Unit here: Psi, Zeal 1',
    text: 'The unit stationed here has <b>Psi</b> and <b>Zeal 1</b>.',
    flavor: 'Stand close enough and your anger learns to walk through walls.',
  });
  def('logistics_hub', {
    name: 'Logistics Hub', type: 'site', cost: 2, hp: 4, art: '🚉', aiValue: 2.5,
    brief: '3rd card each turn: draw 1',
    text: 'After you play your third card in a turn, draw a card.',
    flavor: 'Three manifests an hour, or the foreman wants to know why.',
    onPlay(g, ctx) { if (ctx.count === 3 && ctx.made !== ctx.self.uid) E().draw(g, ctx.pid, 1); },
  });
  def('excavation_team', {
    name: 'Excavation Team', type: 'unit', cost: 4, atk: 3, hp: 4, art: '⛏️',
    text: '<b>Deploy:</b> If this lane has no terrain, unearth an <b>Alien Monolith</b> here.',
    flavor: 'Nine metres down the drill stopped, and something began to hum.',
    deploy(g, ctx) { if (!E().terrainAt(g, ctx.self.lane)) E().setTerrain(g, ctx.self.lane, 'monolith'); },
  });
  // `design: true` — playing it needs a choice of parts (ctx.choice); see js/design.js for the parts and their prices
  def('design_workshop', {
    name: 'Design Workshop', type: 'order', cost: 1, art: '🛠️', design: true,
    text: 'Design a unit from the parts your Research has unlocked: chassis, weapon, armor and ability. Add it to your hand.',
    flavor: 'Bolt a rail lance to a survey rover and you have either a breakthrough or a crater. Both get written up.',
    play(g, ctx) { E().designUnit(g, ctx.pid, ctx.choice); },
  });

  /* ------------------------------------------------------------ Planet's Stepdaughters */
  def('spore_tender', {
    name: 'Spore Tender', type: 'unit', cost: 2, atk: 1, hp: 1, art: '🍂', faction: 'rootbound', native: true, aiValue: 1.5,
    text: '<b>Cycle End:</b> If this lane has terrain, grow a 1/1 Sprout in the nearest empty lane.',
    flavor: 'Ridge, vent or ruin — everything is a trellis.',
    turnEnd(g, ctx) { if (E().terrainAt(g, ctx.self.lane)) E().summon(g, ctx.pid, 'sprout', ctx.self.lane); },
  });
  def('mulch_bed', {
    name: 'Mulch Bed', type: 'site', cost: 1, hp: 4, art: '🪴', faction: 'rootbound', needsStaff: true, aiValue: 1.5, aiStaffed: 2,
    brief: 'Ally dies: unit here +1/+1',
    text: 'Whenever a friendly unit is destroyed, the unit stationed here gains +1/+1.',
    flavor: 'The forest keeps no graves. It keeps accounts.',
    onAllyDeath(g, ctx) { if (ctx.unit) E().buff(g, ctx.unit, 1, 1); },
  });
  def('brood_whisperer', {
    name: 'Empath Whisperer', type: 'unit', cost: 4, atk: 2, hp: 3, art: '🐍', faction: 'rootbound', native: true,
    text: '<b>Deploy:</b> Summon a 2/2 <b>Psi</b> Mind Worm in the nearest empty lane.',
    flavor: 'She does not command them. She asks, and they are curious.',
    deploy(g, ctx) { E().summon(g, ctx.pid, 'mind_worm', ctx.self.lane); },
  });
  def('rootquake', {
    name: 'Rootquake', type: 'order', cost: 3, art: '🪨', faction: 'rootbound',
    text: 'Deal 2 damage to every enemy location. Grow a 1/1 Sprout for each one razed.',
    flavor: 'Pour the foundations as deep as you like. The roots were here first.',
    play(g, ctx) {
      const sites = g.players[1 - ctx.pid].sites.filter(E().alive);
      sites.forEach((s) => E().damage(g, siteRef(s), 2, null, { order: true, pid: ctx.pid }));
      sites.filter((s) => s.hp <= 0).forEach((s) => E().summon(g, ctx.pid, 'sprout', s.lane));
    },
  });

  /* ------------------------------------------------------------ Ironwake */
  def('killing_ground', {
    name: 'Killing Ground', type: 'order', cost: 2, art: '📍', faction: 'ironwake', target: 'enemyUnit',
    text: 'Deal 2 damage to an enemy unit, or 4 if you have a location in its lane.',
    flavor: 'We measured every metre of this approach before you ever saw it.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      const s = E().siteAt(g, ctx.pid, f.unit.lane);
      E().damage(g, ctx.target, s && E().alive(s) ? 4 : 2, null, { order: true, pid: ctx.pid });
    },
  });
  def('bastion_gunner', {
    name: 'Bastion Gunner', type: 'unit', cost: 3, atk: 2, hp: 4, art: '🎇', faction: 'ironwake', target: 'enemyUnit',
    text: '<b>Deploy:</b> Your colony gains 2 Armor. Then deal damage to an enemy unit equal to your Armor (up to 4).',
    flavor: 'Every plate we bolt on is one more round in the hopper.',
    deploy(g, ctx) {
      E().gainArmor(g, ctx.pid, 2);
      const n = Math.min(4, g.players[ctx.pid].armor);
      if (ctx.target && n > 0) E().damage(g, ctx.target, n, null);
    },
  });
  def('line_captain', {
    name: 'Line Captain', type: 'unit', cost: 3, atk: 3, hp: 4, art: '🎗️', faction: 'ironwake',
    text: '<b>Deploy:</b> Give your other <b>Guard</b> units +1/+2.',
    flavor: 'Nobody steps back until she does, and she never has.',
    deploy(g, ctx) {
      g.players[ctx.pid].board.forEach((u) => {
        if (u.uid !== ctx.self.uid && E().alive(u) && E().hasKw(g, u, 'guard')) E().buff(g, u, 1, 2);
      });
    },
  });
  def('works_foreman', {
    name: 'Works Foreman', type: 'unit', cost: 4, atk: 3, hp: 4, art: '📐', faction: 'ironwake',
    text: '<b>Deploy:</b> Gain +1/+1 for each location you control (up to +3/+3).',
    flavor: 'Show him a skyline and he will show you a fortress.',
    deploy(g, ctx) {
      const n = Math.min(3, g.players[ctx.pid].sites.filter(E().alive).length);
      if (n > 0) E().buff(g, ctx.self, n, n);
    },
  });

  /* ------------------------------------------------------------ Lumen Synod */
  def('field_researcher', {
    name: 'Field Researcher', type: 'unit', cost: 2, atk: 2, hp: 3, art: '🔬', faction: 'synod', aiValue: 1.2,
    text: '<b>Cycle End:</b> If stationed at a friendly location, gain 1 Research.',
    flavor: 'Give her a roof and a power socket and she will give you a paper.',
    turnEnd(g, ctx) { if (E().siteBehind(g, ctx.self)) E().gainResearch(g, ctx.pid, 1); },
  });
  def('theorem_guard', {
    name: 'Theorem Guard', type: 'unit', cost: 3, atk: 2, hp: 5, art: '🧿', faction: 'synod', kw: { guard: true },
    text: '<b>Guard.</b> <b>Tech 3:</b> Arrives <b>Shielded</b>.',
    flavor: 'It has already calculated where you will strike.',
    deploy(g, ctx) { if (E().tech(g, ctx.pid, 3)) ctx.self.kw.shield = true; },
  });
  def('reverse_engineer', {
    name: 'Reverse Engineer', type: 'order', cost: 4, art: '🧩', faction: 'synod', target: 'enemyUnit',
    text: 'Deal 4 damage to an enemy unit. If it is destroyed, add a copy of it to your hand.',
    flavor: 'Thank you for the prototype. We have some notes.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      E().damage(g, ctx.target, 4, null, { order: true, pid: ctx.pid });
      if (f.unit.hp <= 0) E().addToHand(g, ctx.pid, f.unit.id);
    },
  });
  def('feedback_pylon', {
    name: 'Feedback Pylon', type: 'site', cost: 2, hp: 4, art: '📶', faction: 'synod', aiValue: 3,
    brief: 'Orders zap the lane opposite',
    text: 'Whenever you play an Order, deal 1 damage to the enemy unit opposite this location, or to the enemy colony if there is none.',
    flavor: 'Every transmission has a side lobe. Ours is aimed.',
    onOrder(g, ctx) {
      const foe = E().unitAt(g, 1 - ctx.pid, ctx.self.lane);
      if (foe && E().alive(foe)) E().damage(g, unitRef(foe), 1, null);
      else E().damage(g, leaderRef(1 - ctx.pid), 1, null);
    },
  });

  /* ------------------------------------------------------------ Tidewater Pirates */
  def('limpet_charge', {
    name: 'Limpet Charge', type: 'order', cost: 1, art: '🪤', faction: 'tide', target: 'enemySite',
    text: 'Deal 3 damage to an enemy location, or 5 if no unit is stationed there.',
    flavor: 'Stick it under the waterline and be three coves away by the bang.',
    play(g, ctx) {
      const f = E().findSite(g, ctx.target.uid);
      if (!f) return;
      E().damage(g, ctx.target, E().stationed(g, f.site) ? 3 : 5, null, { order: true, pid: ctx.pid });
    },
  });
  def('cell_runner', {
    name: 'Cell Runner', type: 'unit', cost: 2, atk: 2, hp: 3, art: '🔌', faction: 'tide', aiValue: 1,
    text: 'Whenever you play an Energy Cell, gain +1/+1.',
    flavor: 'One battery for the engine, one for the buyer, one for herself.',
    onPlay(g, ctx) { if (ctx.cardId === 'cell') E().buff(g, ctx.self, 1, 1); },
  });
  def('salvage_boss', {
    name: 'Salvage Boss', type: 'unit', cost: 3, atk: 3, hp: 3, art: '🦜', faction: 'tide', aiValue: 1,
    text: 'Whenever an enemy location is razed, draw a card and gain +1/+1.',
    flavor: 'Every fire is an estate sale if you get there early.',
    onEnemyRaze(g, ctx) { E().draw(g, ctx.pid, 1); E().buff(g, ctx.self, 1, 1); },
  });
  def('tide_quartermaster', {
    name: 'Tidewater Quartermaster', type: 'unit', cost: 3, atk: 3, hp: 4, art: '🧾', faction: 'tide', aiValue: 1.5,
    text: '<b>Cycle Start:</b> If you have 3 or fewer cards in hand, draw a card.',
    flavor: 'An empty hold is just an order nobody has filled yet.',
    turnStart(g, ctx) { if (g.players[ctx.pid].hand.length <= 3) E().draw(g, ctx.pid, 1); },
  });

  /* ------------------------------------------------------------ Cinder Believers */
  def('fervor', {
    name: 'Fervor', type: 'order', cost: 1, art: '❤️‍🔥', faction: 'cinder', target: 'allyUnit',
    text: 'Give a friendly unit +2 Attack this turn. If it has <b>Zeal</b>, draw a card.',
    flavor: 'Doubt is a luxury of the well rested.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      f.unit.tempAtk = (f.unit.tempAtk || 0) + 2;
      if (E().hasKw(g, f.unit, 'zeal')) E().draw(g, ctx.pid, 1);
    },
  });
  def('heresy_hunter', {
    name: 'Heresy Hunter', type: 'unit', cost: 2, atk: 2, hp: 3, art: '🔎', faction: 'cinder',
    text: '<b>Deploy:</b> If your opponent has more Research than you, gain +2/+1.',
    flavor: 'Show her a laboratory and she will show you a bonfire.',
    deploy(g, ctx) { if (g.players[1 - ctx.pid].research > g.players[ctx.pid].research) E().buff(g, ctx.self, 2, 1); },
  });
  def('ash_mourner', {
    name: 'Ash Mourner', type: 'unit', cost: 3, atk: 2, hp: 3, art: '🥀', faction: 'cinder', aiValue: 1.5,
    text: 'Whenever another friendly unit is destroyed, gain +1/+1.',
    flavor: 'She learns every name. It is why she hits so hard.',
    onAllyDeath(g, ctx) { E().buff(g, ctx.self, 1, 1); },
  });
  def('doomsayer', {
    name: 'Doomsayer', type: 'unit', cost: 4, atk: 3, hp: 5, art: '📯', faction: 'cinder', aiValue: 1.5,
    text: '<b>Cycle End:</b> Deal 1 damage to the enemy colony for each enemy location razed this game (up to 3).',
    flavor: 'Count your towers. He already has.',
    turnEnd(g, ctx) {
      const n = Math.min(3, g.players[ctx.pid].razed || 0);
      if (n > 0) E().damage(g, leaderRef(1 - ctx.pid), n, null);
    },
  });

  /* ------------------------------------------------------------ Vance Industries */
  def('venture_agent', {
    name: 'Venture Agent', type: 'unit', cost: 2, atk: 2, hp: 3, art: '🤝', faction: 'auric', aiValue: 1,
    text: 'Whenever you build a location, add an Energy Cell to your hand.',
    flavor: 'He finances the foundations and owns the view.',
    onBuild(g, ctx) { E().addToHand(g, ctx.pid, 'cell'); },
  });
  def('underwriter', {
    name: 'Underwriter', type: 'unit', cost: 2, atk: 2, hp: 3, art: '📝', faction: 'auric',
    text: '<b>Deploy:</b> Your colony gains 1 Armor for each location you control (up to 3).',
    flavor: 'Every dome is insured. Every premium is paid in plating.',
    deploy(g, ctx) {
      const n = Math.min(3, g.players[ctx.pid].sites.filter(E().alive).length);
      if (n > 0) E().gainArmor(g, ctx.pid, n);
    },
  });
  def('asset_seizure', {
    name: 'Asset Seizure', type: 'order', cost: 2, art: '🗃️', faction: 'auric', target: 'enemyUnit',
    text: 'Deal damage to an enemy unit equal to the number of other cards in your hand (up to 5).',
    flavor: 'The paperwork alone is enough to bury a man.',
    play(g, ctx) {
      const n = Math.min(5, g.players[ctx.pid].hand.length);
      if (n > 0) E().damage(g, ctx.target, n, null, { order: true, pid: ctx.pid });
    },
  });
  def('arbitrageur', {
    name: 'Arbitrageur', type: 'unit', cost: 3, atk: 3, hp: 3, art: '📊', faction: 'auric', overcharge: 2,
    text: '<b>Overcharge 2:</b> Gain 2 Research and draw a card.',
    flavor: 'Buys knowledge where it is cheap and sells it where it is needed.',
    deploy(g, ctx) { if (ctx.overcharged) { E().gainResearch(g, ctx.pid, 2); E().draw(g, ctx.pid, 1); } },
  });

  /* ------------------------------------------------------------ Redline Cadre */
  def('combined_arms', {
    name: 'Combined Arms', type: 'order', cost: 2, art: '⚜️', faction: 'redline', target: 'allyUnit',
    text: 'Give a friendly unit +1/+1 for each keyword it has (up to +3/+3).',
    flavor: 'A rifle is a tool. A rifle with air cover is a doctrine.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      const n = Math.min(3, Object.keys(V.KEYWORDS).filter((k) => E().hasKw(g, f.unit, k)).length);
      if (n > 0) E().buff(g, f.unit, n, n);
    },
  });
  def('drill_instructor', {
    name: 'Drill Instructor', type: 'unit', cost: 3, atk: 2, hp: 4, art: '📢', faction: 'redline', target: 'allyUnit',
    text: '<b>Deploy:</b> Give another friendly unit +1/+1 and <b>Veteran</b>.',
    flavor: 'Nobody is born a soldier. That is what mornings are for.',
    deploy(g, ctx) {
      if (!ctx.target) return;
      const f = E().find(g, ctx.target.uid);
      if (f) { E().buff(g, f.unit, 1, 1); f.unit.kw.veteran = true; }
    },
  });
  def('ridge_battery', {
    name: 'Ridge Battery', type: 'unit', cost: 3, atk: 1, hp: 2, art: '🗻', faction: 'redline', kw: { artillery: true },
    text: '<b>Artillery.</b> <b>Deploy:</b> If this lane has terrain, gain +1/+1.',
    flavor: 'Any ground will do, provided it is higher than theirs.',
    deploy(g, ctx) { if (E().terrainAt(g, ctx.self.lane)) E().buff(g, ctx.self, 1, 1); },
  });
  def('headhunter', {
    name: 'Headhunter', type: 'unit', cost: 4, atk: 4, hp: 4, art: '🏹', faction: 'redline', kw: { flank: 1 }, aiValue: 1,
    text: '<b>Flank +1.</b> Whenever this unit destroys an enemy unit, draw a card.',
    flavor: 'She files every kill as a lesson learned.',
    onKill(g, ctx) { E().draw(g, ctx.pid, 1); },
  });

  /* ============================================================ Expansion: Pacts
   * Cards for decks that pair two factions. Each one keys off something any faction can do (cards played this
   * turn, Armor, units dying, hand size, keywords, promotion, lane terrain), and three of them fetch one kind of
   * card from the deck so that a deck built around a key card can find it.
   */

  /* ------------------------------------------------------------ colonist */
  def('site_planner', {
    name: 'Site Planner', type: 'unit', cost: 2, atk: 1, hp: 3, art: '📋',
    text: '<b>Deploy:</b> Draw a location from your deck.',
    flavor: 'She has already decided where the reactor goes. The vote is a courtesy.',
    deploy(g, ctx) { E().tutor(g, ctx.pid, (c) => c.type === 'site'); },
  });
  def('heavy_requisition', {
    name: 'Heavy Requisition', type: 'order', cost: 1, art: '📑',
    text: 'Draw a unit that costs 5 or more from your deck.',
    flavor: 'Form 9-C, in triplicate, and the big chassis rolls out by morning.',
    play(g, ctx) { E().tutor(g, ctx.pid, (c) => c.type === 'unit' && c.cost >= 5); },
  });
  def('grav_harness', {
    name: 'Grav Harness', type: 'order', cost: 2, art: '🎈', target: 'allyUnit',
    text: 'Give a friendly unit <b>Aerial</b> and +1/+0.',
    flavor: 'Strap it on, think light thoughts, and do not look at the fuel gauge.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      f.unit.kw.aerial = true;
      E().buff(g, f.unit, 1, 0);
    },
  });

  /* ------------------------------------------------------------ Planet's Stepdaughters */
  def('sapwell_tender', {
    name: 'Sapwell Tender', type: 'unit', cost: 2, atk: 1, hp: 3, art: '🪵', faction: 'rootbound', native: true, aiValue: 1.5,
    text: '<b>Cycle Start:</b> If this lane has terrain, gain 1 Energy this turn.',
    flavor: 'Every ridge and vent has a pulse. She only has to find the vein.',
    turnStart(g, ctx) { if (E().terrainAt(g, ctx.self.lane)) E().gainEnergy(g, ctx.pid, 1); },
  });
  def('verdant_surge', {
    name: 'Verdant Surge', type: 'order', cost: 5, art: '🌾', faction: 'rootbound',
    text: 'Give all friendly units +1/+1.',
    flavor: 'One warm rain, and the whole valley stands up.',
    play(g, ctx) { g.players[ctx.pid].board.filter(E().alive).forEach((u) => E().buff(g, u, 1, 1)); },
  });

  /* ------------------------------------------------------------ The Iron Hive */
  def('bulkhead_slam', {
    name: 'Bulkhead Slam', type: 'order', cost: 2, art: '🚪', faction: 'ironwake', target: 'enemyUnitOrSite',
    text: 'Deal damage to an enemy unit or location equal to your colony’s Armor (up to 6).',
    flavor: 'The door weighs nine tonnes. Opening it quickly is a weapon.',
    play(g, ctx) {
      const n = Math.min(6, g.players[ctx.pid].armor);
      if (n > 0) E().damage(g, ctx.target, n, null, { order: true, pid: ctx.pid });
    },
  });
  def('ironclad_behemoth', {
    name: 'Ironclad Behemoth', type: 'unit', cost: 4, atk: 4, hp: 6, art: '🐘', faction: 'ironwake',
    text: '<b>Deploy:</b> Gain +1/+1 for every 3 Armor your colony has (up to +3/+3).',
    flavor: 'They kept welding plates to it until it stopped fitting through the gate.',
    deploy(g, ctx) {
      const n = Math.min(3, Math.floor(g.players[ctx.pid].armor / 3));
      if (n > 0) E().buff(g, ctx.self, n, n);
    },
  });

  /* ------------------------------------------------------------ University of Tau Ceti */
  def('critical_mass', {
    name: 'Critical Mass', type: 'order', cost: 3, art: '💥', faction: 'synod',
    text: 'Deal 2 <b>Psi</b> damage to the enemy colony, plus 2 for each other card you have played this turn.',
    flavor: 'Nothing happens, nothing happens, nothing happens, and then everything does.',
    play(g, ctx) {
      const n = 2 + 2 * Math.max(0, g.players[ctx.pid].cardsPlayedThisTurn - 1);
      E().damage(g, leaderRef(1 - ctx.pid), n, null, { psi: true, order: true, pid: ctx.pid });
    },
  });
  def('datalinks_search', {
    name: 'Datalinks Search', type: 'order', cost: 1, art: '🔍', faction: 'synod',
    text: 'Draw an Order that costs 3 or more from your deck.',
    flavor: 'Forty thousand hours of flight logs, and the answer was filed under "miscellaneous".',
    play(g, ctx) { E().tutor(g, ctx.pid, (c) => c.type === 'order' && c.cost >= 3); },
  });

  /* ------------------------------------------------------------ The Tidewater Pirates */
  def('squadron_leader', {
    name: 'Squadron Leader', type: 'unit', cost: 3, atk: 2, hp: 3, art: '🧑‍✈️', faction: 'tide', kw: { aerial: true },
    text: '<b>Aerial.</b> <b>Deploy:</b> Give your other <b>Aerial</b> units +1/+0.',
    flavor: 'Follow my contrail, and try to bring the airframe back this time.',
    deploy(g, ctx) {
      g.players[ctx.pid].board.forEach((u) => {
        if (u.uid !== ctx.self.uid && E().alive(u) && E().hasKw(g, u, 'aerial')) E().buff(g, u, 1, 0);
      });
    },
  });
  def('smugglers_run', {
    name: 'Smuggler’s Run', type: 'order', cost: 1, art: '🌫️', faction: 'tide',
    text: 'Add 2 Energy Cells to your hand.',
    flavor: 'Two crates over the side at low tide. Somebody will be along for them.',
    play(g, ctx) { E().addToHand(g, ctx.pid, 'cell'); E().addToHand(g, ctx.pid, 'cell'); },
  });

  /* ------------------------------------------------------------ The Cinder Believers */
  def('rite_of_ash', {
    name: 'Rite of Ash', type: 'order', cost: 1, art: '🕯️', faction: 'cinder', target: 'allyUnit',
    text: 'Destroy a friendly unit. Draw 2 cards.',
    flavor: 'Nobody is asked twice, and nobody has ever needed to be.',
    play(g, ctx) {
      E().destroy(g, ctx.target);
      E().draw(g, ctx.pid, 2);
    },
  });
  def('pyre_keeper', {
    name: 'Pyre Keeper', type: 'unit', cost: 2, atk: 2, hp: 2, art: '🧎', faction: 'cinder', aiValue: 1.5,
    text: 'Whenever another friendly unit is destroyed, deal 1 damage to the enemy colony.',
    flavor: 'He adds each name to the fire, and the fire carries it across the lines.',
    onAllyDeath(g, ctx) { E().damage(g, leaderRef(1 - ctx.pid), 1, null); },
  });

  /* ------------------------------------------------------------ Vance Industries */
  def('claims_adjuster', {
    name: 'Claims Adjuster', type: 'unit', cost: 3, atk: 3, hp: 4, art: '🧑‍💼', faction: 'auric', aiValue: 1.5,
    text: 'The first time your colony gains Armor each turn, gain +1/+1.',
    flavor: 'Every plate bolted to the dome is a premium he has already collected.',
    onArmor(g, ctx) {
      if (ctx.self.lastArmorTurn === g.turn) return;
      ctx.self.lastArmorTurn = g.turn;
      E().buff(g, ctx.self, 1, 1);
    },
  });
  def('holdings_magnate', {
    name: 'Holdings Magnate', type: 'unit', cost: 4, atk: 3, hp: 4, art: '🎩', faction: 'auric',
    text: '<b>Deploy:</b> Gain +1/+1 for every 2 other cards in your hand.',
    flavor: 'She never plays a card she can afford to keep.',
    deploy(g, ctx) {
      const n = Math.floor(g.players[ctx.pid].hand.length / 2);
      if (n > 0) E().buff(g, ctx.self, n, n);
    },
  });
  def('consortium_titan', {
    name: 'Consortium Titan', type: 'unit', cost: 10, atk: 7, hp: 7, art: '🏙️', faction: 'auric', handDiscount: 1,
    text: 'Costs 1 less for each other card in your hand.',
    flavor: 'Nobody owns all of it. That is how it got so large.',
  });

  /* ------------------------------------------------------------ The Redline Federation */
  def('war_college', {
    name: 'War College', type: 'site', cost: 2, hp: 4, art: '🏫', faction: 'redline', aiValue: 2.5,
    brief: 'Promotions: +1/+1 & draw 1',
    text: 'Whenever a friendly unit is promoted, it gains +1/+1 and you draw a card.',
    flavor: 'The first lecture is on logistics. So is the last.',
    onAllyPromote(g, ctx) {
      if (ctx.promoted && E().alive(ctx.promoted)) E().buff(g, ctx.promoted, 1, 1);
      E().draw(g, ctx.pid, 1);
    },
  });
  def('task_force_commander', {
    name: 'Task Force Commander', type: 'unit', cost: 4, atk: 3, hp: 3, art: '🧭', faction: 'redline',
    text: '<b>Deploy:</b> Gain +1/+1 for each different keyword among your other units (up to +3/+3).',
    flavor: 'Air, armor, guns and scouts. She only asks that they arrive on the same day.',
    deploy(g, ctx) {
      const others = g.players[ctx.pid].board.filter((u) => u.uid !== ctx.self.uid && E().alive(u));
      const n = Math.min(3, Object.keys(V.KEYWORDS).filter((k) => others.some((u) => E().hasKw(g, u, k))).length);
      if (n > 0) E().buff(g, ctx.self, n, n);
    },
  });

  /* ============================================================ Expansion: New Doctrines
   * Seven more ways to play, one per faction: grow one giant (Overrun), rebuild what was destroyed, design your
   * own army, strike and slip back to hand, wound your own units to make them stronger, tax and Jam the enemy,
   * and hunt Supply Pods. Each mechanic is open to every faction through the engine: E.bounce, E.salvage, the
   * Overrun keyword, and the triggers onBoon, onHurt, onEnemyJam, onAllyBounce and onPod.
   */

  /* ------------------------------------------------------------ colonist */
  def('evac_shuttle', {
    name: 'Evac Shuttle', type: 'order', cost: 1, art: '🚁', target: 'allyUnit',
    targetFilter: (g, u) => !CARDS[u.id].token,
    text: 'Return a friendly unit to your hand. It costs 1 less.',
    flavor: 'Nobody gets left behind. They get sent back in.',
    play(g, ctx) { E().bounce(g, ctx.target, -1); },
  });

  /* ------------------------------------------------------------ Planet's Stepdaughters: one giant */
  def('graft_champion', {
    name: 'Graftling Champion', type: 'unit', cost: 2, atk: 2, hp: 2, art: '🦌', faction: 'rootbound', native: true, aiValue: 1,
    text: 'The first time each turn you target this unit with an Order or your leader power, it gains +1/+1.',
    flavor: 'Every cutting takes. She has stopped counting the limbs that are not hers.',
    onBoon(g, ctx) {
      if (ctx.self.lastBoonTurn === g.turn) return;
      ctx.self.lastBoonTurn = g.turn;
      E().buff(g, ctx.self, 1, 1);
    },
  });
  def('ironbark_graft', {
    name: 'Ironbark Graft', type: 'order', cost: 1, art: '🌰', faction: 'rootbound', target: 'allyUnit',
    text: 'Give a friendly unit <b>Shielded</b>. Draw a card.',
    flavor: 'The bark grows back harder over every scar.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (f) f.unit.kw.shield = true;
      E().draw(g, ctx.pid, 1);
    },
  });
  def('thunderback', {
    name: 'Thunderback', type: 'unit', cost: 4, atk: 4, hp: 4, art: '🦏', faction: 'rootbound', native: true, kw: { overrun: true },
    text: '<b>Overrun.</b>',
    flavor: 'The fence was rated for vehicles. Nobody had rated it for this.',
  });
  def('stampede_pheromone', {
    name: 'Stampede Pheromone', type: 'order', cost: 3, art: '💨', faction: 'rootbound', target: 'allyUnit',
    text: 'Give a friendly unit +2/+2 and <b>Overrun</b>.',
    flavor: 'One breath of it and the herd forgets what a wall is.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      f.unit.kw.overrun = true;
      E().buff(g, f.unit, 2, 2);
    },
  });

  /* ------------------------------------------------------------ The Iron Hive: rebuild the fallen */
  def('recovery_crawler', {
    name: 'Recovery Crawler', type: 'unit', cost: 3, atk: 3, hp: 3, art: '🦀', faction: 'ironwake',
    text: '<b>Deploy:</b> Return the costliest friendly unit destroyed this game to your hand.',
    flavor: 'It drags home whatever still has a serial number.',
    deploy(g, ctx) {
      const id = E().salvage(g, ctx.pid);
      if (id) E().addToHand(g, ctx.pid, id);
    },
  });
  def('reassembly_bay', {
    name: 'Reassembly Bay', type: 'site', cost: 2, hp: 4, art: '🏗️', faction: 'ironwake', needsEmpty: true, aiValue: 4,
    brief: 'Rebuilds a fallen unit (cost ≤3)',
    text: '<b>Cycle End:</b> If no unit is stationed here, rebuild here a friendly unit destroyed this game that costs 3 or less.',
    flavor: 'Same chassis number, new everything else.',
    turnEnd(g, ctx) {
      if (E().unitAt(g, ctx.pid, ctx.self.lane)) return;
      const id = E().salvage(g, ctx.pid, (c) => c.cost <= 3, true);
      if (id) E().summon(g, ctx.pid, id, ctx.self.lane);
    },
  });
  def('wreck_marshal', {
    name: 'Wreck Marshal', type: 'unit', cost: 5, atk: 4, hp: 4, art: '🪦', faction: 'ironwake',
    text: '<b>Deploy:</b> Gain +1/+1 for each of your units destroyed this game, tokens aside (up to +4/+4).',
    flavor: 'He wears a plate from every hull the Hive has lost, and he is running out of room.',
    deploy(g, ctx) {
      const n = Math.min(4, g.players[ctx.pid].lost || 0);
      if (n > 0) E().buff(g, ctx.self, n, n);
    },
  });

  /* ------------------------------------------------------------ University of Tau Ceti: design your own army */
  def('systems_engineer', {
    name: 'Systems Engineer', type: 'unit', cost: 2, atk: 2, hp: 2, art: '👩‍🔧', faction: 'synod',
    text: '<b>Deploy:</b> Add a <b>Design Workshop</b> to your hand.',
    flavor: 'She arrived with a sketch. She always arrives with a sketch.',
    deploy(g, ctx) { E().addToHand(g, ctx.pid, 'design_workshop'); },
  });
  def('skunkworks', {
    name: 'Skunkworks', type: 'site', cost: 3, hp: 3, art: '📐', faction: 'synod', aiValue: 4, designDiscount: 1,
    brief: 'A Design Workshop each turn; designs cost 1 less',
    text: '<b>Cycle Start:</b> If you have no <b>Design Workshop</b> in hand, add one. Units you design cost 1 less.',
    flavor: 'No budget line, no oversight, and no two prototypes alike.',
    turnStart(g, ctx) {
      if (!g.players[ctx.pid].hand.some((h) => h.id === 'design_workshop')) E().addToHand(g, ctx.pid, 'design_workshop');
    },
  });
  def('proving_ground', {
    name: 'Proving Ground', type: 'site', cost: 2, hp: 4, art: '🏁', faction: 'synod', aiValue: 2.5,
    brief: 'Designed units enter +1/+1',
    text: 'Whenever you deploy a unit you designed, it gains +1/+1.',
    flavor: 'If it survives the test track, the enemy is a formality.',
    onPlay(g, ctx) {
      if (!ctx.made || !V.Design || !V.Design.isDesign(ctx.cardId)) return;
      const f = E().find(g, ctx.made);
      if (f) E().buff(g, f.unit, 1, 1);
    },
  });

  /* ------------------------------------------------------------ The Tidewater Pirates: hit and run */
  def('reef_skirmisher', {
    name: 'Reef Skirmisher', type: 'unit', cost: 2, atk: 2, hp: 2, art: '🤿', faction: 'tide', kw: { blitz: true }, ambush: true,
    text: '<b>Blitz.</b> Takes no damage back when it attacks. <b>Cycle End:</b> Return this unit to your hand.',
    flavor: 'Up through the surf, one knife-stroke, and back under before the alarm.',
    turnEnd(g, ctx) { E().bounce(g, unitRef(ctx.self)); },
  });
  def('undertow', {
    name: 'Undertow', type: 'order', cost: 4, art: '🌀', faction: 'tide', target: 'enemyUnit',
    text: 'Return an enemy unit to its owner’s hand. A token is removed from play instead.',
    flavor: 'The tide gives no notice, and it does not return deposits.',
    play(g, ctx) { E().bounce(g, ctx.target); },
  });
  def('hidden_cove', {
    name: 'Hidden Cove', type: 'site', cost: 1, hp: 4, art: '🏝️', faction: 'tide', aiValue: 2.5,
    brief: 'A returned unit gives a Cell',
    text: 'Whenever a friendly unit returns to your hand, add an Energy Cell to your hand.',
    flavor: 'Every crew that makes it back pays the harbour in fuel.',
    onAllyBounce(g, ctx) { E().addToHand(g, ctx.pid, 'cell'); },
  });

  /* ------------------------------------------------------------ The Cinder Believers: strength through pain */
  def('ember_flagellant', {
    name: 'Ember Flagellant', type: 'unit', cost: 2, atk: 1, hp: 4, art: '⛓️', faction: 'cinder', aiValue: 1,
    text: 'Whenever this unit survives damage, it gains +2 Attack.',
    flavor: 'Each stripe is a verse. He knows the whole book by now.',
    onHurt(g, ctx) { E().buff(g, ctx.self, 2, 0); },
  });
  def('trial_by_fire', {
    name: 'Trial by Fire', type: 'order', cost: 3, art: '♨️', faction: 'cinder',
    text: 'Deal 1 damage to every unit. Then give your units +1/+1.',
    flavor: 'The faithful walk through. Everyone else merely burns.',
    play(g, ctx) {
      E().allUnits(g).forEach((u) => E().damage(g, unitRef(u), 1, null, { order: true, pid: ctx.pid }));
      g.players[ctx.pid].board.filter(E().alive).forEach((u) => E().buff(g, u, 1, 1));
    },
  });
  def('cinder_scourge', {
    name: 'Cinder Scourge', type: 'unit', cost: 3, atk: 3, hp: 4, art: '🪢', faction: 'cinder', random: true, aiValue: 1,
    text: 'Whenever this unit survives damage, deal 2 damage to a random enemy.',
    flavor: 'What she is given, she passes on.',
    onHurt(g, ctx) {
      const t = E().randomEnemy(g, ctx.pid);
      if (t) E().damage(g, t, 2, null);
    },
  });
  def('scarred_penitent', {
    name: 'Scarred Penitent', type: 'unit', cost: 4, atk: 2, hp: 7, art: '🩸', faction: 'cinder', woundAtk: 1, aiValue: 0.5,
    text: 'Has +1 Attack for each damage it has taken.',
    flavor: 'Do not pity him. Count the wounds, and then count again after the battle.',
  });

  /* ------------------------------------------------------------ Vance Industries: the trade war */
  def('trade_embargo', {
    name: 'Trade Embargo', type: 'site', cost: 2, hp: 5, art: '🚫', faction: 'auric', firstCardTax: 1, aiValue: 4,
    brief: 'Enemy’s first card each turn +1 cost',
    text: 'The first card your opponent plays each turn costs 1 more.',
    flavor: 'Nothing personal. The paperwork simply takes a little longer for you.',
  });
  def('hostile_audit', {
    name: 'Hostile Audit', type: 'order', cost: 2, art: '🧾', faction: 'auric', target: 'enemyUnitOrSite',
    text: '<b>Jam</b> an enemy unit or location for 1 cycle and deal 2 damage to it.',
    flavor: 'Operations are suspended pending review. The review will find something.',
    play(g, ctx) {
      E().jam(g, ctx.target, 1);
      E().damage(g, ctx.target, 2, null, { order: true, pid: ctx.pid });
    },
  });
  def('repo_agent', {
    name: 'Repo Agent', type: 'unit', cost: 2, atk: 2, hp: 3, art: '🕴️', faction: 'auric', aiValue: 1,
    text: 'The first time each turn an enemy unit or location becomes <b>Jammed</b>, add an Energy Cell to your hand.',
    flavor: 'If it is not working, you will not miss it.',
    onEnemyJam(g, ctx) {
      if (ctx.self.lastJamTurn === g.turn) return;
      ctx.self.lastJamTurn = g.turn;
      E().addToHand(g, ctx.pid, 'cell');
    },
  });
  def('liquidator', {
    name: 'Liquidator', type: 'unit', cost: 4, atk: 4, hp: 5, art: '🔨', faction: 'auric', target: 'enemyUnit',
    targetFilter: (g, u) => u.jammed > 0,
    text: '<b>Deploy:</b> Destroy a <b>Jammed</b> enemy unit.',
    flavor: 'Idle assets are sold for parts. That is not a threat; it is clause nine.',
    deploy(g, ctx) { if (ctx.target) E().destroy(g, ctx.target); },
  });

  /* ------------------------------------------------------------ The Redline Federation: supply lines */
  def('airdrop_beacon', {
    name: 'Airdrop Beacon', type: 'site', cost: 3, hp: 3, art: '🪂', faction: 'redline', aiValue: 3, aiStaffed: 2.5,
    brief: 'A Supply Pod here each turn',
    text: 'When built and at each <b>Cycle Start:</b> Drop a <b>Supply Pod</b> here if there is none. The unit stationed here claims it.',
    flavor: 'Pop smoke, look up, and stand a little to the left.',
    onBuild(g, ctx) {
      if (ctx.site.uid !== ctx.self.uid) return;
      E().dropPod(g, ctx.self.lane);
      if (ctx.unit) E().claimPod(g, ctx.pid, ctx.unit);
    },
    turnStart(g, ctx) {
      E().dropPod(g, ctx.self.lane);
      if (ctx.unit) E().claimPod(g, ctx.pid, ctx.unit);
    },
  });
  def('logistics_officer', {
    name: 'Logistics Officer', type: 'unit', cost: 2, atk: 2, hp: 2, art: '📦', faction: 'redline', kw: { mobile: true }, aiValue: 0.5,
    text: '<b>Mobile.</b> Whenever you claim a <b>Supply Pod</b>, this unit gains +1/+1.',
    flavor: 'Amateurs talk tactics. He signs for the crates.',
    onPod(g, ctx) { E().buff(g, ctx.self, 1, 1); },
  });
  def('supply_convoy', {
    name: 'Supply Convoy', type: 'unit', cost: 3, atk: 2, hp: 3, art: '🚛', faction: 'redline',
    text: '<b>Deploy:</b> Drop a <b>Supply Pod</b> into each neighbouring lane that has none.',
    flavor: 'Three trucks left the depot. Count them again when they arrive.',
    deploy(g, ctx) {
      [ctx.self.lane - 1, ctx.self.lane + 1].forEach((ln) => E().dropPod(g, ln));
    },
  });

  /* ============================================================ Expansion: Planetary Telemetry & Counterplay
   * Forecast (look-ahead), Modal Orders, Purge/multi-hit soft answers, Terraforming & cross-faction Workshop cards.
   */

  /* ------------------------------------------------------------ Colonist (Neutral) */
  def('telemetry_drone', {
    name: 'Telemetry Drone', type: 'unit', cost: 1, atk: 1, hp: 2, art: '📡',
    text: '<b>Deploy:</b> <b>Forecast 3.</b>',
    flavor: 'Before the convoy moves, the dish listens three valleys ahead.',
    deploy(g, ctx) { E().forecast(g, ctx.pid, 3); },
  });
  def('seismic_ping', {
    name: 'Seismic Ping', type: 'order', cost: 1, art: '〰️', target: 'any',
    text: 'Deal 1 damage. <b>Forecast 3.</b>',
    flavor: 'Tap the crust once and read what answers back.',
    play(g, ctx) {
      E().damage(g, ctx.target, 1, null, { order: true, pid: ctx.pid });
      E().forecast(g, ctx.pid, 3);
    },
  });
  def('containment_purge', {
    name: 'Containment Purge', type: 'order', cost: 2, art: '☣️',
    text: '<b>Choose one:</b> <b>Jam</b> an enemy unit or location and <b>Purge</b> the costliest unit from the enemy’s fallen pile; OR deal 2 damage to a unit (draw a card if it dies).',
    flavor: 'Quarantine the wreckage first. Ask who built it later.',
    modes: [
      {
        id: 'lockdown', name: 'Lockdown & Purge', icon: '⊘', target: 'enemyUnitOrSite',
        text: 'Jam an enemy unit or location for 1 cycle and Purge the costliest unit from the enemy’s fallen pile.',
        play(g, ctx) {
          E().jam(g, ctx.target, 1);
          E().purgeGrave(g, 1 - ctx.pid);
        },
      },
      {
        id: 'pulse', name: 'Pulse Shot', icon: '⚡', target: 'unit',
        text: 'Deal 2 damage to a unit. If it is destroyed, draw a card.',
        play(g, ctx) {
          const f = E().find(g, ctx.target.uid);
          if (!f) return;
          E().damage(g, ctx.target, 2, null, { order: true, pid: ctx.pid });
          if (f.unit.hp <= 0) E().draw(g, ctx.pid, 1);
        },
      },
    ],
  });
  def('suppressive_scatter', {
    name: 'Suppressive Scatter', type: 'order', cost: 3, art: '💥', target: 'column',
    text: 'Choose a lane. Deal 1 damage to enemy units in it and neighbouring lanes, twice.',
    flavor: 'The first volley pops the shields. The second clears the ridge.',
    play(g, ctx) {
      const c = ctx.target.lane;
      for (let hit = 0; hit < 2; hit++) {
        g.players[1 - ctx.pid].board.filter((u) => E().alive(u) && near(u.lane, c))
          .forEach((u) => E().damage(g, unitRef(u), 1, null, { order: true, pid: ctx.pid }));
      }
    },
  });
  def('tectonic_shaper', {
    name: 'Tectonic Shaper', type: 'unit', cost: 3, atk: 3, hp: 3, art: '🌋', target: 'column',
    targetFilter: (g, ln) => !!E().terrainAt(g, ln),
    text: '<b>Deploy:</b> Swap this lane’s terrain with a chosen terrain lane, then draw a card.',
    flavor: 'If the monolith sits on their side of the valley, move the valley.',
    deploy(g, ctx) {
      if (ctx.target && ctx.target.lane !== ctx.self.lane) E().swapTerrain(g, ctx.self.lane, ctx.target.lane);
      E().draw(g, ctx.pid, 1);
    },
  });
  def('field_refit', {
    name: 'Field Refit', type: 'order', cost: 2, art: '🔩', design: true, designDiscount: 2,
    text: 'Design a unit from your unlocked parts and add it to your hand; it costs 2 less.',
    flavor: 'No hangar, no blueprint review—just a welding rig and ten minutes before contact.',
    play(g, ctx) { E().designUnit(g, ctx.pid, ctx.choice, -2); },
  });

  /* ------------------------------------------------------------ Planet's Stepdaughters */
  def('prescient_empath', {
    name: 'Prescient Empath', type: 'unit', cost: 2, atk: 1, hp: 2, art: '🌿', faction: 'rootbound', native: true, kw: { psi: true },
    text: '<b>Psi.</b> <b>Deploy:</b> <b>Forecast 3.</b> If you pick a Native unit, gain +1/+1.',
    flavor: 'She hears the roots growing two seasons before they break the crust.',
    deploy(g, ctx) { E().forecast(g, ctx.pid, 3, { nativeBuffUid: ctx.self.uid }); },
  });
  def('condenser_array', {
    name: 'Condenser Array', type: 'site', cost: 2, hp: 4, art: '💧', faction: 'rootbound', needsStaff: true, aiValue: 2, aiStaffed: 2.5,
    brief: 'Terrain: unit here +1/+1',
    text: 'When built and at <b>Cycle End:</b> If this lane has terrain, give the unit stationed here +1/+1.',
    flavor: 'Pull mist from the ridge and pour it straight into the canopy.',
    onBuildSelf(g, ctx) { if (E().terrainAt(g, ctx.self.lane) && ctx.unit) E().buff(g, ctx.unit, 1, 1); },
    turnEnd(g, ctx) { if (E().terrainAt(g, ctx.self.lane) && ctx.unit) E().buff(g, ctx.unit, 1, 1); },
  });

  /* ------------------------------------------------------------ The Iron Hive */
  def('bio_scrubber', {
    name: 'Bio-Scrubber Rig', type: 'unit', cost: 2, atk: 2, hp: 3, art: '🧹', faction: 'ironwake',
    text: '<b>Deploy:</b> If this lane has terrain, clear it, your colony gains 3 Armor, and draw a card.',
    flavor: 'Burn the spores, grade the shale, pour ferrocrete before sunset.',
    deploy(g, ctx) {
      if (E().terrainAt(g, ctx.self.lane)) {
        E().setTerrain(g, ctx.self.lane, null);
        E().gainArmor(g, ctx.pid, 3);
        E().draw(g, ctx.pid, 1);
      }
    },
  });
  def('grav_pull_winch', {
    name: 'Grav-Pull Winch', type: 'order', cost: 2, art: '⛓️', faction: 'ironwake', target: 'enemyUnit',
    text: 'Deal 2 damage to an enemy unit and pull it 1 lane toward the centre. If it lands on terrain, deal 1 more damage.',
    flavor: 'Drag them off the ridge and into the kill zone.',
    play(g, ctx) {
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      E().damage(g, ctx.target, 2, null, { order: true, pid: ctx.pid });
      if (E().alive(f.unit) && E().pullUnit(g, f.unit) && E().terrainAt(g, f.unit.lane)) {
        E().damage(g, ctx.target, 1, null, { order: true, pid: ctx.pid });
      }
    },
  });
  def('salvage_blueprint', {
    name: 'Salvage Blueprint', type: 'unit', cost: 2, atk: 2, hp: 3, art: '📐', faction: 'ironwake', aiValue: 0.6,
    text: '<b>Last Stand:</b> Add a <b>Design Workshop</b> to your hand; it costs 0.',
    flavor: 'Every wrecked walker teaches the next one what to bolt on.',
    lastStand(g, ctx) { E().addToHand(g, ctx.pid, 'design_workshop', -1); },
  });

  /* ------------------------------------------------------------ University of Tau Ceti */
  def('datalinks_index', {
    name: 'Datalinks Index', type: 'site', cost: 2, hp: 4, art: '🗂️', faction: 'synod', needsStaff: true, aiValue: 2, aiStaffed: 2.5,
    brief: 'Staffed: Forecast 2 & +1 Research',
    text: '<b>Cycle Start:</b> If staffed, <b>Forecast 2</b> and gain 1 Research.',
    flavor: 'Cross-referenced by orbit, isotope, and probability of catastrophe.',
    turnStart(g, ctx) { if (ctx.unit) { E().forecast(g, ctx.pid, 2); E().gainResearch(g, ctx.pid, 1); } },
  });

  /* ------------------------------------------------------------ The Tidewater Pirates */
  def('squall_chart', {
    name: 'Squall Chart', type: 'order', cost: 1, art: '🧭', faction: 'tide',
    text: '<b>Choose one:</b> <b>Forecast 3</b> and add an Energy Cell to your hand; OR deal 1 damage to an enemy unit and push it 1 lane sideways.',
    flavor: 'Read the barometer right and the storm fights for you.',
    modes: [
      {
        id: 'course', name: 'Plot Course', icon: '🧭', target: null,
        text: 'Forecast 3 and add an Energy Cell to your hand.',
        play(g, ctx) { E().forecast(g, ctx.pid, 3); E().addToHand(g, ctx.pid, 'cell'); },
      },
      {
        id: 'gust', name: 'Squall Gust', icon: '💨', target: 'enemyUnit',
        text: 'Deal 1 damage to an enemy unit and push it 1 lane sideways.',
        play(g, ctx) {
          const f = E().find(g, ctx.target.uid);
          if (!f) return;
          E().damage(g, ctx.target, 1, null, { order: true, pid: ctx.pid });
          if (E().alive(f.unit)) E().pushUnit(g, f.unit);
        },
      },
    ],
  });

  /* ------------------------------------------------------------ The Cinder Believers */
  def('omen_seer', {
    name: 'Omen Seer', type: 'unit', cost: 2, atk: 2, hp: 3, art: '🔮', faction: 'cinder',
    text: '<b>Deploy:</b> <b>Forecast 3.</b> <b>Last Stand:</b> Deal 1 damage to the enemy colony.',
    flavor: 'She reads the smoke trails before the first shell lands.',
    deploy(g, ctx) { E().forecast(g, ctx.pid, 3); },
    lastStand(g, ctx) { E().damage(g, leaderRef(1 - ctx.pid), 1, null); },
  });

  /* ------------------------------------------------------------ Vance Industries */
  def('market_forecast', {
    name: 'Market Forecast', type: 'order', cost: 1, art: '📉', faction: 'auric', overcharge: 1,
    text: '<b>Forecast 3.</b> <b>Overcharge 1:</b> Draw the chosen card.',
    flavor: 'Information bought a turn early is indistinguishable from prophecy.',
    play(g, ctx) { E().forecast(g, ctx.pid, 3, { draw: !!ctx.overcharged }); },
  });
  def('breach_protocol', {
    name: 'Breach Protocol', type: 'order', cost: 3, art: '⚡', faction: 'auric',
    text: '<b>Choose one:</b> Deal 1 damage to an enemy unit three times; OR add 2 Energy Cells to your hand.',
    flavor: 'A single heavy round bounces off a shield. Three precision pulses bill right through it.',
    modes: [
      {
        id: 'burst', name: 'Triple Pulse', icon: '⚡', target: 'enemyUnit',
        text: 'Deal 1 damage to an enemy unit three times (breaks Shields).',
        play(g, ctx) {
          const f = E().find(g, ctx.target.uid);
          if (!f) return;
          for (let i = 0; i < 3; i++) {
            if (E().alive(f.unit)) E().damage(g, ctx.target, 1, null, { order: true, pid: ctx.pid });
          }
        },
      },
      {
        id: 'liquidity', name: 'Reserve Liquidity', icon: '🔋', target: null,
        text: 'Add 2 Energy Cells to your hand.',
        play(g, ctx) { E().addToHand(g, ctx.pid, 'cell'); E().addToHand(g, ctx.pid, 'cell'); },
      },
    ],
  });
  def('salvage_impound', {
    name: 'Salvage Impound', type: 'unit', cost: 4, atk: 3, hp: 3, art: '🔐', faction: 'auric', target: 'enemyUnit',
    text: '<b>Deploy:</b> Deal 2 <b>Psi</b> damage to an enemy unit. If it dies, <b>Purge</b> it.',
    flavor: 'Impounded hardware does not return to its previous owner.',
    deploy(g, ctx) {
      if (!ctx.target) return;
      const f = E().find(g, ctx.target.uid);
      if (!f) return;
      E().damage(g, ctx.target, 2, null, { psi: true });
      if (f.unit.hp <= 0) E().purgeUnit(g, ctx.target);
    },
  });
  def('thermal_venting', {
    name: 'Thermal Venting', type: 'order', cost: 2, art: '♨️', faction: 'auric',
    text: '<b>Choose one:</b> Deal 2 damage to all enemy units in Thermal Boreholes and gain 1 Energy per Borehole (up to 3); OR turn a lane into a <b>Thermal Borehole</b> and gain 1 Energy.',
    flavor: 'Pressure is either an asset or a liability, depending on which side of the valve you own.',
    modes: [
      {
        id: 'surge', name: 'Vent Surge', icon: '♨️', target: null,
        text: 'Deal 2 damage to all enemy units in Thermal Boreholes and gain 1 Energy per Borehole (up to 3).',
        play(g, ctx) {
          let vents = 0;
          for (let ln = 0; ln < E().LANES; ln++) if (E().terrainAt(g, ln) === 'borehole') vents++;
          g.players[1 - ctx.pid].board.filter((u) => E().alive(u) && E().terrainAt(g, u.lane) === 'borehole')
            .forEach((u) => E().damage(g, unitRef(u), 2, null, { order: true, pid: ctx.pid }));
          if (vents > 0) E().gainEnergy(g, ctx.pid, Math.min(3, vents));
        },
      },
      {
        id: 'tap', name: 'Borehole Tap', icon: '🌋', target: 'column',
        text: 'Turn a lane into a Thermal Borehole and gain 1 Energy this turn.',
        play(g, ctx) {
          E().setTerrain(g, ctx.target.lane, 'borehole');
          E().gainEnergy(g, ctx.pid, 1);
        },
      },
    ],
  });
  def('mercenary_contractor', {
    name: 'Mercenary Contractor', type: 'unit', cost: 3, atk: 3, hp: 3, art: '💼', faction: 'auric', overcharge: 2,
    text: '<b>Deploy:</b> Add a <b>Design Workshop</b> to your hand. <b>Overcharge 2:</b> Draw a card and gain 2 Armor.',
    flavor: 'Custom armaments delivered on time, billed at twice the standard margin.',
    deploy(g, ctx) {
      E().addToHand(g, ctx.pid, 'design_workshop');
      if (ctx.overcharged) { E().draw(g, ctx.pid, 1); E().gainArmor(g, ctx.pid, 2); }
    },
  });

  /* ------------------------------------------------------------ The Redline Federation */
  def('frontier_surveyor', {
    name: 'Frontier Surveyor', type: 'unit', cost: 3, atk: 2, hp: 2, art: '🗺️', faction: 'redline', kw: { mobile: true },
    text: '<b>Mobile.</b> <b>Deploy:</b> Gain +1/+1 for each different terrain type on the board (up to +2/+2).',
    flavor: 'Ridge, fungus, monolith, crater—he has fought on every inch of Planet.',
    deploy(g, ctx) {
      const kinds = new Set();
      for (let ln = 0; ln < E().LANES; ln++) { const t = E().terrainAt(g, ln); if (t) kinds.add(t); }
      const n = Math.min(2, kinds.size);
      if (n > 0) E().buff(g, ctx.self, n, n);
    },
  });

  /* ============================================================ factions & presets */
  const FACTIONS = {
    rootbound: {
      id: 'rootbound', name: "Planet's Stepdaughters", short: 'Stepdaughters', leader: 'Lady Suvi Aldane', art: '🌿', color: '#5fbf6a',
      motto: 'We did not conquer this world. We married it.',
      style: 'Fill the lanes with Sprouts and Xenofungus, then outgrow everything in your path.',
      power: {
        name: 'Graft', cost: 2, target: 'allyUnit', art: '🧬',
        text: 'Give a friendly unit +1/+2.',
        run(g, ctx) { const f = E().find(g, ctx.target.uid); if (f) E().buff(g, f.unit, 1, 2); },
      },
      cards: [
        'seedcaster', 'symbiotic_bond', 'creeping_vine', 'overgrowth', 'spawning_grove', 'mycelial_weaver',
        'podling_carrier', 'symbiote_swarm', 'heartwood_bower', 'mind_root', 'bloomcaller', 'spore_launcher',
        'fungal_bloom', 'brood_matron', 'canopy_beast', 'locust_swarm', 'living_canopy', 'worldroot_titan',
        'spore_tender', 'mulch_bed', 'brood_whisperer', 'rootquake',
        'sapwell_tender', 'verdant_surge',
        'graft_champion', 'ironbark_graft', 'thunderback', 'stampede_pheromone',
        'prescient_empath', 'condenser_array',
      ],
      presets: {
        swarm: {
          name: 'Canopy Swarm', desc: 'Flood lanes with Sprouts, buff wide, and sustain with The Xenoempathy Dome.',
          doctrine: 'green',
          plan: { keystones: ['living_canopy'], weights: { unitRisk: 0.5 } },
          cards: [
            ['seedcaster', 2], ['symbiotic_bond', 1], ['design_workshop', 1], ['creeping_vine', 2], ['overgrowth', 2], ['spawning_grove', 2],
            ['podling_carrier', 2], ['symbiote_swarm', 2], ['mulch_bed', 2], ['bloomcaller', 2],
            ['brood_matron', 2], ['canopy_beast', 2], ['living_canopy', 1], ['worldroot_titan', 2],
            ['survey_drone', 1], ['aaa_sentry', 1], ['reclamation_vats', 1], ['brood_whisperer', 1], ['chrysalis_vats', 1],
          ],
        },
        fungal: {
          name: 'Fungal Psi-Bloom', desc: 'Terraform lanes into Xenofungus and pierce shields with Mind Worms and Locusts.',
          doctrine: 'green',
          plan: { keystones: ['fungal_bloom', 'mycelial_weaver'], weights: { unitRisk: 0.4 } },
          cards: [
            ['seedcaster', 2], ['prescient_empath', 2], ['mycelial_weaver', 2], ['spore_tender', 1], ['spawning_grove', 2],
            ['mind_root', 2], ['native_mind_worm', 2], ['spore_launcher', 2], ['fungal_bloom', 2],
            ['bloomcaller', 2], ['locust_swarm', 2], ['living_canopy', 1], ['worldroot_titan', 1],
            ['canopy_beast', 2], ['brood_whisperer', 1], ['creeping_vine', 2], ['brood_matron', 2],
          ],
        },
        deeproots: {
          name: 'Deep Roots', desc: 'A Pact with the Iron Hive: tap terrain and Fusion Reactors for extra Energy, then land Titans and Dreadnoughts early.',
          doctrine: 'standard', pact: 'ironwake',
          plan: { keystones: ['reactor_core', 'sapwell_tender'] },
          cards: [
            ['seedcaster', 2], ['sapwell_tender', 2], ['creeping_vine', 2], ['mycelial_weaver', 1], ['spawning_grove', 1],
            ['bloomcaller', 2], ['brood_matron', 2], ['canopy_beast', 1], ['locust_swarm', 2], ['worldroot_titan', 2],
            ['living_canopy', 1], ['brood_whisperer', 1], ['heavy_requisition', 2],
            ['reactor_core', 2], ['bulwark_drone', 2], ['siege_walker', 2], ['dreadnought', 2], ['orbital_bombardment', 1],
          ],
        },
        colossus: {
          name: 'Heartwood Colossus', desc: 'Pour every Graft and Order into one unit until nothing can stop it, then let Overrun carry the damage through.',
          doctrine: 'standard',
          plan: { keystones: ['graft_champion', 'thunderback'] },
          cards: [
            ['seedcaster', 2], ['graft_champion', 2], ['creeping_vine', 2], ['thunderback', 2], ['ironbark_graft', 2], ['symbiotic_bond', 2],
            ['overgrowth', 2], ['stampede_pheromone', 2], ['clean_retrofit', 2], ['heartwood_bower', 2], ['podling_carrier', 2],
            ['perimeter_sentry', 2], ['worldroot_titan', 2], ['bunker', 1], ['grav_harness', 1], ['canopy_beast', 1], ['field_medic', 1],
          ],
        },
      },
    },
    ironwake: {
      id: 'ironwake', name: 'The Iron Hive', short: 'Iron Hive', leader: 'Chairman Dax Ortega', art: '⚙️', color: '#e39a4a',
      motto: 'The ship is gone. The steel remains. Build.',
      style: 'Raise turrets, Fusion Reactors, and Foundries, then hold the steel line in front of them.',
      power: {
        name: 'Fortify', cost: 2, target: 'emptyLane', art: '🚧',
        text: 'Summon a 0/2 Barricade with <b>Guard</b> in an empty lane. It loses 1 health at the start of each of your turns.',
        run(g, ctx) { E().summon(g, ctx.pid, 'barricade', ctx.target.lane); },
      },
      cards: [
        'scrap_welder', 'hull_plating', 'bulwark_drone', 'turret_nest', 'riot_plating', 'field_engineer',
        'flak_emplacement', 'reactor_core', 'salvage_hauler', 'mortar_team', 'demolition_charge',
        'automated_crane', 'foundry', 'railgun_battery', 'siege_walker', 'orbital_bombardment',
        'bulwark_citadel', 'dreadnought',
        'killing_ground', 'bastion_gunner', 'line_captain', 'works_foreman',
        'bulkhead_slam', 'ironclad_behemoth',
        'recovery_crawler', 'reassembly_bay', 'wreck_marshal',
        'bio_scrubber', 'grav_pull_winch', 'salvage_blueprint',
      ],
      presets: {
        fortress: {
          name: 'Hive Fortress', desc: "Stack Fusion Reactors, Turrets, Foundries, and The Citizens' Defense Force behind armored Guards.",
          doctrine: 'police',
          plan: { keystones: ['bulwark_citadel'] },
          cards: [
            ['scrap_welder', 2], ['line_captain', 2], ['bulwark_drone', 2], ['turret_nest', 2], ['riot_plating', 1], ['bio_scrubber', 2],
            ['killing_ground', 2], ['design_workshop', 1], ['works_foreman', 2], ['mortar_team', 2], ['salvage_hauler', 2],
            ['automated_crane', 2], ['foundry', 2], ['siege_walker', 2], ['bulwark_citadel', 1], ['dreadnought', 1],
            ['railgun_battery', 1], ['reactor_core', 1],
          ],
        },
        artillery: {
          name: 'Siege Artillery', desc: 'Shell the enemy line from afar with Mortars, Railguns, and Orbital Salvos.',
          doctrine: 'standard',
          plan: { weights: { unitRisk: 0 } },
          cards: [
            ['scrap_welder', 2], ['bulwark_drone', 2], ['turret_nest', 2], ['bastion_gunner', 2], ['salvage_hauler', 2],
            ['mortar_team', 2], ['demolition_charge', 2], ['railgun_battery', 2], ['siege_walker', 1], ['field_engineer', 1],
            ['orbital_bombardment', 2], ['bulwark_citadel', 1], ['dreadnought', 1], ['reactor_core', 1],
            ['survey_drone', 1], ['perimeter_sentry', 1], ['aaa_sentry', 1], ['debris_rain', 1], ['killing_ground', 1], ['geo_survey', 1], ['planet_buster', 1],
          ],
        },
        bulwark: {
          name: 'Ironclad Trust', desc: 'A Pact with Vance Industries: pile up colony Armor, then spend it as a weapon with Bastion Gunners and Bulkhead Slams.',
          doctrine: 'standard', pact: 'auric',
          plan: { keystones: ['bastion_gunner', 'claims_adjuster'] },
          cards: [
            ['scrap_welder', 2], ['bulwark_drone', 2], ['hull_plating', 2], ['salvage_hauler', 2], ['bastion_gunner', 2],
            ['bulkhead_slam', 2], ['ironclad_behemoth', 2], ['bulwark_citadel', 1], ['line_captain', 2], ['killing_ground', 1],
            ['demolition_charge', 1], ['siege_walker', 1],
            ['underwriter', 2], ['vault_drone', 2], ['gold_barricade', 2], ['claims_adjuster', 2], ['contract_guard', 2],
          ],
        },
        reclaim: {
          name: 'Reclamation Yard', desc: 'Trade units without fear: the Reassembly Bay rebuilds the small ones, Recovery Crawlers bring back the large, and Wreck Marshals grow on every loss.',
          doctrine: 'standard',
          plan: { keystones: ['reassembly_bay', 'recovery_crawler'] },
          cards: [
            ['scrap_welder', 2], ['perimeter_sentry', 2], ['turret_nest', 2], ['killing_ground', 2], ['reclamation_vats', 2],
            ['recovery_crawler', 2], ['reassembly_bay', 2], ['salvage_hauler', 2], ['mortar_team', 2], ['line_captain', 2], ['bastion_gunner', 1],
            ['demolition_charge', 1], ['railgun_battery', 1], ['wreck_marshal', 2], ['siege_walker', 2], ['chrysalis_vats', 1], ['dreadnought', 2],
          ],
        },
      },
    },
    synod: {
      id: 'synod', name: 'University of Tau Ceti', short: 'University', leader: 'Academician Thessaly Vane', art: '🔆', color: '#6fb6ff',
      motto: 'Knowledge is the only cargo that survived the fall.',
      style: 'Staff your Network Nodes, chain Orders up the Research track, and unlock devastating Tech.',
      power: {
        name: 'Scan', cost: 2, target: 'any', art: '📡',
        text: 'Deal 1 damage.',
        run(g, ctx) { E().damage(g, ctx.target, 1, null); },
      },
      cards: [
        'acolyte', 'data_spike', 'archive_scribe', 'archive_vault', 'probe_tech', 'neural_siphon',
        'prism_adept', 'deep_query', 'relay_spire', 'resonance_weaver', 'stasis_field', 'arc_lattice',
        'thinkers_node', 'oracle_engine', 'quantum_cascade', 'singularity_lance', 'virtual_archive', 'voice',
        'field_researcher', 'theorem_guard', 'reverse_engineer', 'feedback_pylon',
        'critical_mass', 'datalinks_search',
        'systems_engineer', 'skunkworks', 'proving_ground',
        'datalinks_index',
      ],
      presets: {
        arcanum: {
          name: 'Datalinks Cascade', desc: 'Discount Orders with Relay Spires and burn down foes with Tech payoffs.',
          doctrine: 'knowledge',
          plan: { keystones: ['relay_spire'], weights: { unitRisk: 0 } },
          cards: [
            ['acolyte', 2], ['data_spike', 2], ['archive_scribe', 2], ['feedback_pylon', 2], ['neural_siphon', 2],
            ['prism_adept', 2], ['deep_query', 2], ['relay_spire', 2], ['arc_lattice', 2],
            ['oracle_engine', 2], ['quantum_cascade', 1], ['singularity_lance', 2], ['virtual_archive', 1], ['voice', 1], ['reverse_engineer', 1],
            ['theorem_guard', 2], ['survey_drone', 1], ['aaa_sentry', 1],
          ],
        },
        transcend: {
          name: 'Transcendence Protocol', desc: 'Jam threats with Stasis, accelerate Research, and win via The Voice of Planet.',
          doctrine: 'knowledge',
          plan: { keystones: ['voice_of_tau_ceti'] },
          cards: [
            ['data_spike', 2], ['archive_scribe', 2], ['datalinks_index', 2], ['probe_tech', 1], ['design_workshop', 1], ['neural_siphon', 2],
            ['deep_query', 2], ['resonance_weaver', 2], ['stasis_field', 1], ['theorem_guard', 2], ['thinkers_node', 1], ['reverse_engineer', 1],
            ['oracle_engine', 2], ['quantum_cascade', 1], ['colony_pod', 1], ['virtual_archive', 1], ['voice', 1],
            ['field_theorist', 1], ['field_researcher', 2], ['aegis_algorithm', 1], ['voice_of_tau_ceti', 1],
          ],
        },
        cascade: {
          name: 'Critical Mass', desc: 'A Pact with the Tidewater Pirates, and a combo deck: bank Energy Cells and cheap Orders, then play them all in one turn and finish with Critical Mass.',
          doctrine: 'knowledge', pact: 'tide',
          plan: { keystones: ['critical_mass', 'relay_spire'] },
          cards: [
            ['acolyte', 2], ['data_spike', 2], ['relay_spire', 2], ['feedback_pylon', 2], ['prism_adept', 2], ['neural_siphon', 2],
            ['deep_query', 2], ['critical_mass', 2], ['datalinks_search', 2], ['virtual_archive', 1], ['archive_scribe', 2],
            ['theorem_guard', 2], ['stasis_field', 1],
            ['shiv', 2], ['smuggled_cache', 2], ['smugglers_run', 2],
          ],
        },
        prototype: {
          name: 'Prototype Lab', desc: 'Turn Research into machines: Skunkworks and Systems Engineers keep Design Workshops coming, Relay Spires make them free, and every prototype is built to fit the fight.',
          doctrine: 'knowledge',
          plan: { keystones: ['skunkworks', 'systems_engineer'] },
          cards: [
            ['design_workshop', 2], ['systems_engineer', 2], ['skunkworks', 2], ['proving_ground', 2], ['field_refit', 2], ['acolyte', 2],
            ['survey_drone', 2], ['archive_scribe', 2], ['data_spike', 2], ['neural_siphon', 2], ['prism_adept', 2], ['theorem_guard', 2],
            ['deep_query', 2], ['field_theorist', 2], ['resonance_weaver', 1], ['oracle_engine', 1],
          ],
        },
      },
    },
    tide: {
      id: 'tide', name: 'The Tidewater Pirates', short: 'Tidewater Pirates', leader: 'Captain Maro Quill', art: '🌊', color: '#e06bb5',
      motto: 'No charter. No council. No refunds.',
      style: 'Fly over the front line, raid what the enemy built, and steal whatever works.',
      power: {
        name: 'Black Market', cost: 3, target: null, art: '🎲', random: true,
        text: 'Add a random card from another faction to your hand.',
        run(g, ctx) { const id = E().randomForeignCard(g, ctx.pid); if (id) E().addToHand(g, ctx.pid, id); },
      },
      cards: [
        'deckhand', 'shiv', 'fence_runner', 'leech_diver', 'sabotage', 'smugglers_dock', 'grapple_line',
        'smuggled_cache', 'skyjack', 'skiff_hangar', 'privateer_cutter', 'corsair_captain',
        'corsair_interceptor', 'hostile_salvage', 'hijack', 'gunship', 'sovereign_reef', 'kingpin',
        'limpet_charge', 'cell_runner', 'salvage_boss', 'tide_quartermaster',
        'squadron_leader', 'smugglers_run',
        'reef_skirmisher', 'undertow', 'hidden_cove',
        'squall_chart',
      ],
      presets: {
        raiders: {
          name: 'Skyjack Armada', desc: 'Dominate the air with Needlejets, Gunships, Blitz cutters, and The Space Elevator.',
          doctrine: 'market',
          plan: { keystones: ['orbital_tether'] },
          cards: [
            ['deckhand', 2], ['shiv', 2], ['squadron_leader', 2], ['sabotage', 2], ['leech_diver', 2],
            ['skyjack', 2], ['tide_quartermaster', 2], ['privateer_cutter', 2], ['corsair_captain', 2],
            ['corsair_interceptor', 2], ['gunship', 2], ['sovereign_reef', 1], ['kingpin', 1],
            ['cell_runner', 2], ['storm_skiff', 2], ['limpet_charge', 1], ['orbital_tether', 1],
          ],
        },
        heist: {
          name: 'Black Market Heist', desc: 'Disrupt formations with Grapple Line, raze sites, and steal enemy aces.',
          doctrine: 'standard',
          cards: [
            ['deckhand', 2], ['shiv', 2], ['fence_runner', 2], ['leech_diver', 2], ['sabotage', 2],
            ['grapple_line', 2], ['smuggled_cache', 2], ['skyjack', 2], ['corsair_captain', 2],
            ['hostile_salvage', 2], ['hijack', 2], ['gunship', 2], ['sovereign_reef', 1], ['kingpin', 1],
            ['salvage_boss', 2], ['limpet_charge', 1], ['design_workshop', 1],
          ],
        },
        aircav: {
          name: 'Air Cavalry', desc: 'A Pact with the Redline Federation: Aerial raiders stacked with keywords, drilled into veterans and made bigger by Combined Arms.',
          doctrine: 'market', pact: 'redline',
          plan: { keystones: ['squadron_leader'] },
          cards: [
            ['deckhand', 2], ['leech_diver', 2], ['skyjack', 2], ['squadron_leader', 2], ['corsair_interceptor', 2],
            ['privateer_cutter', 2], ['gunship', 2], ['tide_quartermaster', 1], ['shiv', 2], ['sabotage', 1],
            ['grav_harness', 2], ['storm_skiff', 1],
            ['field_spotter', 2], ['combined_arms', 2], ['tactical_airlift', 1], ['task_force_commander', 2], ['flak_battery', 2],
          ],
        },
        hitrun: {
          name: 'Hit and Run', desc: 'Strike with Blitz raiders, pull them back to hand before the enemy can answer, and send them in again.',
          doctrine: 'standard',
          plan: { keystones: ['reef_skirmisher', 'smugglers_dock'] },
          cards: [
            ['deckhand', 2], ['shiv', 2], ['smugglers_dock', 2], ['reef_skirmisher', 2], ['hidden_cove', 2], ['cell_runner', 2],
            ['leech_diver', 2], ['sabotage', 2], ['grapple_line', 2], ['privateer_cutter', 2], ['skyjack', 2], ['tide_quartermaster', 2],
            ['squall_chart', 1], ['undertow', 2], ['corsair_captain', 2], ['gunship', 1],
          ],
        },
      },
    },
    cinder: {
      id: 'cinder', name: 'The Cinder Believers', short: 'Cinder Believers', leader: 'Sister Mara Solis', art: '🔥', color: '#ef5350',
      motto: 'We built a god of wire and glass, and it fell out of the sky. Never again.',
      style: 'Strike furiously with Zeal, weaponize martyrdom, and raze enemy archives to ash.',
      power: {
        name: 'Call Faithful', cost: 2, target: 'emptyLane', art: '🕯️',
        text: 'Summon a 1/1 Pilgrim in an empty lane.',
        run(g, ctx) { E().summon(g, ctx.pid, 'pilgrim', ctx.target.lane); },
      },
      cards: [
        'ash_initiate', 'zealot_scout', 'anathema', 'pyre_bearer', 'penitent_shield', 'chapel_of_embers',
        'vow_of_ruin', 'inquisitor_cell', 'witch_hunter', 'belfry_spire', 'cinder_sermon', 'reliquary_vault',
        'iconoclast', 'purge_archive', 'martyr_engine', 'fanatic_charger', 'eternal_pyre', 'seraph_wreck',
        'fervor', 'heresy_hunter', 'ash_mourner', 'doomsayer',
        'rite_of_ash', 'pyre_keeper',
        'ember_flagellant', 'trial_by_fire', 'cinder_scourge', 'scarred_penitent',
        'omen_seer',
      ],
      presets: {
        crusade: {
          name: 'Believer Crusade', desc: 'Relentless Zeal attackers, Blitz site-breakers, and The Eternal Pyre.',
          doctrine: 'power',
          plan: { keystones: ['eternal_pyre'], weights: { unitRisk: 0.4 } },
          cards: [
            ['ash_initiate', 2], ['zealot_scout', 2], ['anathema', 2], ['pyre_bearer', 2], ['chapel_of_embers', 2],
            ['vow_of_ruin', 2], ['witch_hunter', 2], ['cinder_sermon', 2], ['iconoclast', 2],
            ['purge_archive', 2], ['fanatic_charger', 2], ['eternal_pyre', 1], ['seraph_wreck', 2],
            ['doomsayer', 2], ['fervor', 1], ['design_workshop', 1], ['aaa_sentry', 1],
          ],
        },
        inquisition: {
          name: 'Martyr Inquisition', desc: 'Punish Orders and Tech while turning every fallen unit into colony fuel.',
          doctrine: 'standard',
          cards: [
            ['ash_initiate', 2], ['anathema', 2], ['penitent_shield', 2], ['chapel_of_embers', 2],
            ['inquisitor_cell', 2], ['witch_hunter', 2], ['belfry_spire', 1], ['pyre_bearer', 2],
            ['iconoclast', 2], ['purge_archive', 2], ['martyr_engine', 2], ['eternal_pyre', 1], ['seraph_wreck', 2],
            ['omen_seer', 2], ['heresy_hunter', 2], ['cinder_sermon', 2],
          ],
        },
        garden: {
          name: 'Martyr’s Garden', desc: 'A Pact with Planet’s Stepdaughters: grow Sprouts to be sacrificed, and make every death pay with Pyre Keepers, Belfries and Rites of Ash.',
          doctrine: 'standard', pact: 'rootbound',
          plan: { keystones: ['pyre_keeper', 'belfry_spire'] },
          cards: [
            ['ash_initiate', 2], ['pyre_keeper', 2], ['penitent_shield', 2], ['rite_of_ash', 2], ['belfry_spire', 2],
            ['reliquary_vault', 2], ['ash_mourner', 2], ['cinder_sermon', 1], ['martyr_engine', 2], ['chapel_of_embers', 2], ['vow_of_ruin', 1],
            ['reclamation_vats', 1],
            ['seedcaster', 2], ['symbiote_swarm', 2], ['podling_carrier', 2], ['spawning_grove', 2], ['verdant_surge', 1],
          ],
        },
        trial: {
          name: 'Trial by Fire', desc: 'Wound your own penitents to make them stronger: every Trial, Debris Rain and enemy blow feeds the Flagellants and Scourges.',
          doctrine: 'standard',
          plan: { keystones: ['ember_flagellant', 'cinder_scourge'] },
          cards: [
            ['ash_initiate', 2], ['anathema', 2], ['ember_flagellant', 2], ['pyre_bearer', 2], ['penitent_shield', 2], ['chapel_of_embers', 2],
            ['hab_dome', 2], ['vow_of_ruin', 1], ['cinder_scourge', 2], ['witch_hunter', 2], ['trial_by_fire', 2], ['debris_rain', 2],
            ['cinder_sermon', 1], ['field_medic', 1], ['scarred_penitent', 2], ['martyr_engine', 2], ['seraph_wreck', 1],
          ],
        },
      },
    },
    auric: {
      id: 'auric', name: 'Vance Industries', short: 'Vance Industries', leader: 'CEO Kofi Vance', art: '🪙', color: '#ffd54f',
      motto: 'Ideology does not keep the oxygen scrubbers running. Credit does.',
      style: 'Bank Energy Cells, fund high-value Locations, and Overcharge elite mercenaries.',
      power: {
        name: 'Energy Mint', cost: 2, target: null, art: '🔋',
        text: 'Add an Energy Cell to your hand and gain 3 Armor.',
        run(g, ctx) { E().addToHand(g, ctx.pid, 'cell'); E().gainArmor(g, ctx.pid, 3); },
      },
      cards: [
        'courier_broker', 'ledger_bot', 'bribe', 'solar_array', 'contract_guard', 'dividend',
        'mercenary_lancer', 'collector_skiff', 'gold_barricade', 'exchange_spire', 'hostile_takeover',
        'thermal_lease', 'vault_drone', 'guild_enforcer', 'syndicate_titan', 'orbital_brokerage',
        'meridian_exchange', 'gilded_leviathan',
        'venture_agent', 'underwriter', 'asset_seizure', 'arbitrageur',
        'claims_adjuster', 'holdings_magnate', 'consortium_titan',
        'trade_embargo', 'hostile_audit', 'repo_agent', 'liquidator',
        'market_forecast', 'breach_protocol', 'salvage_impound', 'thermal_venting', 'mercenary_contractor',
      ],
      presets: {
        overcharge: {
          name: 'Overcharge Mercs', desc: 'Stockpile Energy Cells to unleash supercharged lancers, enforcers, and Leviathans.',
          doctrine: 'standard',
          plan: { keystones: ['solar_array'] },
          cards: [
            ['courier_broker', 2], ['ledger_bot', 2], ['asset_seizure', 2], ['solar_array', 2], ['contract_guard', 2],
            ['dividend', 2], ['mercenary_lancer', 2], ['hostile_takeover', 2], ['vault_drone', 2],
            ['guild_enforcer', 1], ['syndicate_titan', 1], ['bribe', 1], ['aaa_sentry', 1], ['design_workshop', 1], ['orbital_brokerage', 2], ['meridian_exchange', 1],
            ['gilded_leviathan', 2], ['arbitrageur', 2],
          ],
        },
        syndicate: {
          name: 'Thermal Syndicate', desc: 'Drill Boreholes, protect your Energy Banks, and out-value the opponent.',
          doctrine: 'standard',
          plan: { keystones: ['thermal_lease'] },
          cards: [
            ['courier_broker', 2], ['venture_agent', 2], ['mercenary_lancer', 2], ['contract_guard', 2], ['hostile_takeover', 2],
            ['collector_skiff', 2], ['gold_barricade', 2], ['exchange_spire', 2], ['thermal_lease', 2],
            ['vault_drone', 2], ['guild_enforcer', 2], ['orbital_brokerage', 1], ['meridian_exchange', 1],
            ['gilded_leviathan', 1], ['syndicate_titan', 2], ['thermal_venting', 2], ['arbitrageur', 1],
          ],
        },
        portfolio: {
          name: 'Full Portfolio', desc: 'A Pact with the University: keep a full hand, stall with Jams and removal, and cash it in for giant Magnates and a cut-price Consortium Titan.',
          doctrine: 'standard', pact: 'synod',
          plan: { keystones: ['holdings_magnate', 'consortium_titan'] },
          cards: [
            ['courier_broker', 2], ['dividend', 2], ['asset_seizure', 2], ['exchange_spire', 2], ['hostile_takeover', 2],
            ['holdings_magnate', 2], ['consortium_titan', 2], ['vault_drone', 2], ['contract_guard', 2], ['orbital_brokerage', 1],
            ['guild_enforcer', 1], ['bribe', 1],
            ['deep_query', 2], ['stasis_field', 1], ['neural_siphon', 2], ['theorem_guard', 2], ['oracle_engine', 1], ['probe_tech', 1],
          ],
        },
        tradewar: {
          name: 'Trade War', desc: 'Tax every enemy turn with Embargoes, Jam their best pieces, and send Liquidators to collect whatever is frozen.',
          doctrine: 'standard',
          plan: { keystones: ['trade_embargo', 'repo_agent'] },
          cards: [
            ['courier_broker', 2], ['salvage_impound', 1], ['solar_array', 1], ['repo_agent', 2], ['contract_guard', 2], ['hostile_audit', 2],
            ['dividend', 2], ['trade_embargo', 2], ['probe_team', 2], ['mercenary_lancer', 2], ['gold_barricade', 2], ['hostile_takeover', 2],
            ['exchange_spire', 1], ['vault_drone', 2], ['liquidator', 2], ['guild_enforcer', 2], ['syndicate_titan', 1],
          ],
        },
      },
    },
    redline: {
      id: 'redline', name: 'The Redline Federation', short: 'Redline Federation', leader: 'Colonel Soren Kade', art: '🎖️', color: '#4dd0e1',
      motto: 'Armor fails. Plans fail. Only the soldier who outmaneuvers the storm survives.',
      style: 'Outflank with Mobile veterans, seize High Ridges, and lock down the skies.',
      power: {
        name: 'Drill Orders', cost: 2, target: 'allyUnit', art: '⚡',
        text: 'Give a friendly unit +1/+1 and <b>Mobile</b>; it may move again.',
        run(g, ctx) {
          const f = E().find(g, ctx.target.uid);
          if (f) { E().buff(g, f.unit, 1, 1); f.unit.kw.mobile = true; f.unit.moved = false; }
        },
      },
      cards: [
        'outrider_recon', 'field_spotter', 'flanking_maneuver', 'flak_battery', 'forward_outpost',
        'shock_trooper', 'ridge_engineers', 'suppressive_salvo', 'command_post', 'ambush_squad',
        'valkyrie_drop', 'sniper_nest', 'aa_cruiser', 'artillery_barrage', 'tactical_airlift',
        'elite_commando', 'command_nexus', 'marshals_vanguard',
        'combined_arms', 'drill_instructor', 'ridge_battery', 'headhunter',
        'war_college', 'task_force_commander',
        'airdrop_beacon', 'logistics_officer', 'supply_convoy',
        'frontier_surveyor',
      ],
      presets: {
        maneuver: {
          name: 'Flanking Federation', desc: 'Slide Mobile flankers through Command Centers to strike weak angles.',
          doctrine: 'power',
          plan: { keystones: ['command_post'], weights: { unitRisk: 0.5 } },
          cards: [
            ['outrider_recon', 2], ['field_spotter', 2], ['headhunter', 2], ['flak_battery', 1],
            ['forward_outpost', 2], ['shock_trooper', 2], ['suppressive_salvo', 2], ['command_post', 2],
            ['ambush_squad', 2], ['valkyrie_drop', 2], ['tactical_airlift', 1], ['drill_instructor', 1], ['elite_commando', 1],
            ['command_nexus', 1], ['marshals_vanguard', 1], ['task_force_commander', 2], ['wayfarer', 2], ['combined_arms', 2],
          ],
        },
        vanguard: {
          name: 'Ridge Vanguard', desc: 'Fortify High Ridges with Sniper Teams, Interceptors, and promoted Veterans.',
          doctrine: 'standard',
          plan: { keystones: ['ridge_engineers'], weights: { unitRisk: 0.4 } },
          cards: [
            ['outrider_recon', 2], ['field_spotter', 1], ['shock_trooper', 2], ['ridge_engineers', 2],
            ['suppressive_salvo', 2], ['ridge_battery', 2], ['valkyrie_drop', 2], ['sniper_nest', 2],
            ['aa_cruiser', 2], ['artillery_barrage', 2], ['elite_commando', 2], ['frontier_surveyor', 2],
            ['marshals_vanguard', 2], ['drill_instructor', 2], ['combined_arms', 2], ['design_workshop', 1],
          ],
        },
        veterans: {
          name: 'Blooded Veterans', desc: 'A Pact with the Cinder Believers: Zeal wins the first fight, the War College rewards every promotion, and the survivors snowball.',
          doctrine: 'standard', pact: 'cinder',
          plan: { keystones: ['war_college', 'drill_instructor'] },
          cards: [
            ['outrider_recon', 2], ['shock_trooper', 2], ['drill_instructor', 2], ['war_college', 2], ['sniper_nest', 2],
            ['headhunter', 2], ['elite_commando', 2], ['marshals_vanguard', 1], ['field_spotter', 2], ['suppressive_salvo', 1],
            ['aa_cruiser', 1], ['flak_battery', 1],
            ['fervor', 2], ['vow_of_ruin', 2], ['pyre_bearer', 2], ['witch_hunter', 2], ['cinder_sermon', 2],
          ],
        },
        supply: {
          name: 'Supply Lines', desc: 'Call down Supply Pods with Beacons and Convoys, sweep them up with Mobile units, and let the Logistics Officers grow on every crate.',
          doctrine: 'standard',
          plan: { keystones: ['airdrop_beacon', 'logistics_officer'] },
          cards: [
            ['outrider_recon', 2], ['field_spotter', 1], ['supply_drop', 2], ['flanking_maneuver', 2], ['command_post', 2], ['forward_outpost', 1],
            ['logistics_officer', 2], ['shock_trooper', 2], ['airdrop_beacon', 2], ['supply_convoy', 2], ['ambush_squad', 2],
            ['rover_scout', 2], ['wayfarer', 2], ['suppressive_salvo', 2], ['drill_instructor', 1], ['valkyrie_drop', 1], ['headhunter', 1], ['elite_commando', 1],
          ],
        },
      },
    },
  };

  const NEUTRAL_CARDS = Object.keys(CARDS).filter((id) => !CARDS[id].token && CARDS[id].faction === 'neutral');
  const NEUTRAL_DECK = ['survey_drone', 'perimeter_sentry', 'rover_scout', 'bunker', 'field_medic', 'debris_rain', 'hab_dome', 'storm_skiff'];

  const KEYWORDS = {
    guard: { name: 'Guard', icon: '🛡', text: 'Enemy ground units in reach must attack this unit first.' },
    blitz: { name: 'Blitz', icon: '»', text: 'Can attack enemy units on the turn it arrives.' },
    shield: { name: 'Shielded', icon: '◈', text: 'Ignores the first non-Psi damage it would take.' },
    siphon: { name: 'Siphon', icon: '♥', text: 'Damage it deals also heals your colony.' },
    aerial: { name: 'Aerial', icon: '✈', text: 'Flies over ground units and Guard; only screened by Interceptors.' },
    mobile: { name: 'Mobile', icon: '⇄', text: 'Can move and attack in the same turn.' },
    artillery: { name: 'Artillery', icon: '◎', text: 'Reaches two lanes to each side, and takes no damage back when it attacks.' },
    interceptor: { name: 'Interceptor', icon: '⛨', text: 'Screens Aerial units in reach (they must attack it first) and deals +1 damage to Aerial units.' },
    psi: { name: 'Psi', icon: '✦', text: 'Damage ignores Shielded, Colony Armor, and location armor.' },
    flank: { name: 'Flank', icon: '⤢', text: 'Gains bonus Attack when attacking a target in a neighbouring lane.' },
    overrun: { name: 'Overrun', icon: '⤋', text: 'Damage beyond what destroys an enemy unit carries on into the enemy colony.' },
    veteran: { name: 'Veteran', icon: '★', text: 'The first time this unit destroys an enemy unit, it permanently promotes (+1/+1 or special bonus).' },
    zeal: { name: 'Zeal', icon: '🔥', text: 'Has bonus Attack during your own turn.' },
  };

  function expandPreset(entries) {
    const out = [];
    entries.forEach(([id, n]) => { for (let i = 0; i < n; i++) out.push(id); });
    return out;
  }

  /** Build a 30-card deck for a faction (using presetKey if provided, else its first preset). */
  function buildDeck(factionId, presetKey) {
    const f = FACTIONS[factionId];
    const keys = Object.keys(f.presets);
    const key = presetKey && f.presets[presetKey] ? presetKey : keys[0];
    return expandPreset(f.presets[key].cards);
  }

  V.CARDS = CARDS;
  V.FACTIONS = FACTIONS;
  V.NEUTRAL_CARDS = NEUTRAL_CARDS;
  V.NEUTRAL_DECK = NEUTRAL_DECK;
  V.KEYWORDS = KEYWORDS;
  V.expandPreset = expandPreset;
  V.buildDeck = buildDeck;
})(typeof globalThis !== 'undefined' ? globalThis : this);
