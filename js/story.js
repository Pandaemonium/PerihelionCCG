/* Echoes of the Perihelion. Scenario state lives in the match. Only a victory advances the route. */
(function (root) {
  'use strict';
  const V = root.TauCeti, E = V.Engine;
  const S = V.Story = {};
  S.logs = ['blackbox_medical', 'blackbox_flight', 'blackbox_gunnery'];
  S.start = () => ({ next: 0, choices: {}, records: [] });
  // Each decision is made in the briefing before its battle. Retry from the last checkpoint.
  S.chapters = [
    {
      line: 'Ortega • “You called it salvage. I have forty thousand names for it.”',
      aim: 'Send a unit into lane 3 to recover the Medical Log. Break the perimeter to reach the stern.',
    },
    {
      line: 'Quill • “Your ship turned before it broke up. Get my courier through alive and I’ll prove it.”',
      aim: 'Keep the Recon Rover alive through cycle 2. A damaged Patrol Chopper enters lane 7 in cycle 2 if the sky is clear.',
      choices: [
        ['sleepers', 'Wake the sleepers', 'Divert power to cryo. A Field Medic joins your hand.'],
        ['radar', 'Power the radar', 'Activate a second Sensor Array in lane 7. The sleepers stay in stasis.'],
      ],
    },
    {
      line: 'Solis • “I’ll take your refugees. But burn that recording before it sings again.”',
      aim: 'Keep the archive staffed when cycle 3 begins, or evacuate the witness before then.',
      choices: [
        ['archive', 'Preserve the recording', 'A Network Node replaces your Landing Site. Staff lane 4 to copy the recording.'],
        ['witness', 'Evacuate the staff', 'Use Evac Shuttle to return the Survey Drone carrying the witness to your hand.'],
      ],
    },
    {
      line: 'Vance • “Forty thousand names. I can put a price on every one.”',
      aim: 'Raid Vance’s damaged Solar Collector in lane 2. He earns an Energy Cell each turn it survives.',
      choices: [
        ['manifest', 'Keep the manifest', 'Protect the names. Start with Grav-Pull Winch to clear the approach.'],
        ['debt', 'Sell the manifest', 'Fund the evacuation with two Energy Cells. Vance collects a Cell at the Spire.'],
      ],
    },
    {
      line: 'Kade • “I have the ship’s last shot on tape. Bring me a receiver high enough to hear it.”',
      aim: 'Occupy a marked ridge in lane 2 or 6 when cycle 4 begins to decode the Gunnery Log.',
      choices: [
        ['shape', 'Shift the terrain', 'A Tectonic Shaper joins your hand. Keep at least one ridge in place.'],
        ['scout', 'Send a scout', 'A Recon Rover joins your hand. It can move and attack on the same turn.'],
      ],
    },
    {
      line: 'Vane • “No one touched the helm. I checked the bridge myself.”',
      aim: 'Stop Oracle Engine and The Voice of Planet. Vane wins at 22 Research with the Project active.',
      choices: [
        ['jam', 'Interrupt the signal', 'Start with Containment Purge. Jam the Project before Vane reaches 22.'],
        ['race', 'Complete the signal', 'Start with The Voice of Planet. Staff it and race to 22 Research.'],
      ],
    },
    {
      line: 'Planetmind • “You brought us forty thousand voices. Which one shall we use?”',
      aim: 'The bloom comes at the start of cycle 5. Keep your units in lanes 2 and 6 to protect those lanes.',
      choices: [
        ['broadcast', 'Rebroadcast the choir', 'Start with 2 more Research. Give every sleeper a voice.'],
        ['silence', 'Suppress the signal', 'Start with 4 Armor. Leave the sleepers’ minds their own.'],
      ],
    },
  ];

  S.setup = function (g, scenario) {
    const q = g.scenario = scenario, c = q.choices || {};
    const terrain = (i, name) => { g.lanes[i].terrain = name; };
    const gift = id => E.addToHand(g, 0, id);
    if (q.id === 'c1') {
      g.lanes[2].pod = true;
      if (q.tutorial) {
        g.lanes.forEach((l, i) => { l.pod = i === 2; });
        terrain(4, null);
        const p = g.players[0];
        const at = p.deck.indexOf('seedcaster');
        if (!p.hand.some(h => h.id === 'seedcaster') && at >= 0) {
          const h = p.hand.find(h => !V.CARDS[h.id].token);
          p.deck[at] = h.id;
          h.id = 'seedcaster';
          h.cost = V.CARDS.seedcaster.cost;
        }
      }
    } else if (q.id === 'c2') {
      terrain(0, 'sensor');
      terrain(6, c.c2 === 'radar' ? 'sensor' : null);
      g.lanes[6].pod = false;
      terrain(4, null);
      q.courier = E.summon(g, 0, 'rover_scout', 4).uid;
      if (c.c2 === 'sleepers') gift('field_medic');
    } else if (q.id === 'c3') {
      if (c.c3 === 'witness') {
        q.witness = E.summon(g, 0, 'survey_drone', 3).uid;
        gift('evac_shuttle');
      } else {
        g.players[0].sites = [];
        q.archive = E.build(g, 0, 'archive_vault', 3, true).uid;
      }
    } else if (q.id === 'c4') {
      terrain(1, 'borehole');
      E.build(g, 1, 'solar_array', 1, true).hp = 2;
      if (c.c4 === 'debt') { gift('cell'); gift('cell'); }
      else gift('grav_pull_winch');
    } else if (q.id === 'c5') {
      terrain(1, 'ridge');
      terrain(5, 'ridge');
      gift(c.c5 === 'scout' ? 'rover_scout' : 'tectonic_shaper');
    } else if (q.id === 'c6') {
      if (c.c4 === 'debt') E.addToHand(g, 1, 'cell');
      if (c.c6 === 'race') {
        const p = g.players[0], i = p.deck.indexOf('voice_of_tau_ceti');
        if (!p.hand.some(h => h.id === 'voice_of_tau_ceti')) {
          if (i >= 0) p.deck.splice(i, 1);
          gift('voice_of_tau_ceti');
        }
      } else gift('containment_purge');
    } else if (q.id === 'c7') {
      terrain(1, 'monolith');
      terrain(5, 'monolith');
      if (c.c7 === 'broadcast') E.gainResearch(g, 0, 2);
      if (c.c7 === 'silence') E.gainArmor(g, 0, 4);
    }
  };

  function radio(g, ev, text) {
    g.scenario.message = text;
    ev(g, { t: 'radio', text });
  }
  S.rescue = function (g, ev) {
    g.scenario.secured = true;
    radio(g, ev, 'Witness aboard. The technician remembers a choir in the empty cryo hall.');
  };
  S.claim = function (g, pid, lane, ev) {
    const q = g.scenario;
    if (q.id === 'c1' && lane === 2 && q.medical == null) {
      q.medical = pid === 0;
      radio(g, ev, q.medical ? 'Medical Log recovered. Forty thousand heartbeats spike at the same instant.' :
        'Ortega retrieved the recorder. A backup survives in the stern.');
    }
  };
  S.turn = function (g, ev) {
    const q = g.scenario;
    if (q.tutorial && g.turn === 2) {
      E.summon(g, 1, 'mind_worm', 3);
      radio(g, ev, 'A Mind Worm blocks the center. Inspect it before you attack.');
    }
    if (q.tutorial && g.turn === 5) {
      q.message = q.medical ? 'Medical Log secured. Reduce Ortega’s Integrity to 0.' : 'Claim the Medical Log in lane 3 if you can. Reduce Ortega’s Integrity to 0.';
    }
    if (q.id === 'c2' && g.turn === 3 && !E.unitAt(g, 1, 6)) {
      E.summon(g, 1, 'storm_skiff', 6).hp = 1;
      radio(g, ev, 'Quill’s Patrol Chopper has reached lane 7.');
    }
    if (q.id === 'c2' && g.turn === 5) {
      q.saved = g.players[0].board.some(u => u.uid === q.courier);
      radio(g, ev, q.saved ? 'Flight Log recovered. The ship changed course without a bridge order.' :
        'Courier lost. A damaged copy may still be at the Spire.');
    }
    if (q.id === 'c3' && g.turn === 5 && !q.secured) {
      const node = E.siteAt(g, 0, 3);
      q.secured = !!(q.archive && node?.uid === q.archive && E.siteActive(g, node) && E.stationed(g, node));
      radio(g, ev, q.secured ? 'Copy complete. A choir on a private channel, with every microphone off.' :
        'The channel goes silent. Win the duel to continue the search at the Spire.');
    }
    if (q.id === 'c5' && g.turn === 7) {
      q.decoded = [1, 5].some(i => E.unitAt(g, 0, i) && E.terrainAt(g, i) === 'ridge');
      radio(g, ev, q.decoded ? 'Gunnery Log decoded. The ship turned before the first shot.' :
        'No receiver on the ridges. Kade will have to decode the tape by hand.');
    }
    if (q.id === 'c7' && g.turn === 9) {
      q.held = [1, 5].filter(i => E.unitAt(g, 0, i));
      for (const i of [1, 5]) if (!q.held.includes(i)) E.setTerrain(g, i, 'fungus');
      radio(g, ev, 'The bloom has passed. You protected ' + q.held.length + ' of 2 lanes.');
    }
  };

  S.victory = function (g) {
    const q = g.scenario, c = q.choices || {};
    switch (q.id) {
      case 'c1': return (q.medical ? 'The pod’s Medical Log' : 'A backup Medical Log in the stern') +
        ' shows forty thousand sleepers waking for exactly one second. Ortega offers you the last reactor.';
      case 'c2': return q.saved ? 'Quill hands over the Flight Log. The last course correction came from outside the bridge.' :
        'The courier never delivered the Flight Log. Quill points you toward a backup at the Spire.';
      case 'c3': return !q.secured ? 'Solis cuts the link before the testimony gets through. One last packet names Vane’s private channel.' :
        c.c3 === 'witness' ? 'A technician remembers singing in the empty cryo hall.' :
        'The recording catches a choir on the ship’s private channel. Every microphone was off.';
      case 'c4': return c.c4 === 'debt' ? 'The last workers escape the Borehole. Vance sends his invoice to Vane.' :
        'The manifest stays sealed. Vance signs a truce and bills you for the ink.';
      case 'c5': return (q.decoded ? 'Your receivers decode the Gunnery Log.' : 'Kade decodes the Gunnery Log after the battle.') +
        ' The ship turned eleven seconds before anyone fired.';
      case 'c6': return (q.restoreFlight ? 'Vane restores the damaged Flight Log. ' : '') + (c.evidenceLost ? 'Vane opens her private channel and you finally hear the choir.' :
        c.c3 === 'witness' ? 'The technician identifies the choir.' : 'The recording matches the Medical Log.') +
        ' The Flight Log names the pilot. Forty thousand sleeping minds heard Planet calling and steered the ship together.';
      case 'c7': return (q.held ? ['The signal rises from beneath the bloom. ', 'A single Monolith carries the signal. ', 'The two Monoliths ring in harmony. '][q.held.length] : '') +
        (c.c2 === 'sleepers' ? 'Ortega’s voice returns. “I have forty thousand names for it.” The awakened crew answers one by one.' :
        'On Quill’s radar, forty thousand points of light pulse in time with the sleepers.') + ' ' +
        (g.winReason === 'ascent' ? 'You cross into Planet’s memory. ' : 'The fungal sea falls silent around the colony. ') +
        (c.c7 === 'broadcast' ? 'This time the choir votes in daylight. The first act of the new council is to stay.' :
          'You close the channel. The next course correction will need forty thousand signatures.');
    }
  };
  S.advance = function (route, g) {
    const q = g.scenario;
    if (g.winner !== 0 || !V.CAMPAIGN[route.next] || V.CAMPAIGN[route.next].id !== q.id) return route;
    const records = new Set(route.records);
    if (q.id === 'c1') records.add(S.logs[0]);
    if ((q.id === 'c2' && q.saved) || q.id === 'c6') records.add(S.logs[1]);
    if (q.id === 'c5') records.add(S.logs[2]);
    const choices = { ...q.choices };
    if (q.id === 'c3') choices.evidenceLost = !q.secured;
    return { next: route.next + 1, records: Array.from(records), choices, last: S.victory(g) };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
