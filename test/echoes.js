// node test/echoes.js — scenario, drafting and preview regressions, then both paths with every preset.
const assert = require('node:assert/strict');
const saves = new Map();
global.localStorage = {
  getItem: key => saves.get(key) ?? null,
  setItem: (key, value) => saves.set(key, value),
};
for (const file of ['world', 'cards', 'design', 'engine', 'ai', 'decks', 'story']) require('../js/' + file);
const { Engine: E, Story: S, Decks: D, CAMPAIGN, CARDS, FACTIONS, buildDeck, AI } = global.TauCeti;
const { checkState } = require('./invariants');
function scenario(num, choices = {}, first = 0, extra = {}) {
  const m = CAMPAIGN[num - 1];
  return E.newGame('rootbound', m.opp, 192, first, {
    biome: m.biome, hp1: m.oppHp, deck1: buildDeck(m.opp, m.oppPreset),
    doctrine0: 'green', doctrine1: m.oppDoctrine,
    scenario: { id: m.id, choices, tutorial: choices.c1 === 'tutorial' }, ...extra,
  });
}
function until(g, turn) {
  while (g.turn < turn) assert(E.endTurn(g, g.active));
}
{
  const g = scenario(1, { c1: 'tutorial' }, 0, { human: 0 });
  assert.deepEqual(g.lanes.map(l => l.pod), [false,false,true,false,false,false,false]);
  const p = g.players[0], seed = p.hand.find(h => h.id === 'seedcaster');
  assert.deepEqual(p.deck.concat(p.hand.map(h => h.id)).sort(), buildDeck('rootbound','swarm').sort());
  assert.equal(E.nearestEmpty(g,0,3,true), 2);
  assert(E.playCard(g,0,seed.uid,null,3));
  assert.equal(E.unitAt(g,0,2).id, 'sprout');
  assert(g.scenario.medical);
  assert.equal(p.research,2);
  until(g,2);
  assert.equal(AI.choose(g,1), null);
  until(g,3);
  assert.equal(p.research,3);
  const worm = E.unitAt(g,1,3), unit = E.unitAt(g,0,3);
  assert(E.previewAttack(g,unit,E.unitRef(worm)).dies);
  assert(E.usePower(g,0,E.unitRef(unit)));
  const hit = E.previewAttack(g,unit,E.unitRef(worm));
  assert(!hit.dies && hit.lethal);
  assert(E.attack(g,0,unit.uid,E.unitRef(worm)));
  assert.equal(unit.hp,1);
}
for (const first of [0,1]) {
  for (const held of [[], [1], [5], [1,5]]) {
    const g = scenario(7, {}, first);
    assert.equal(g.players[1].hp,35);
    for (const i of held) E.summon(g,0,'sprout',i);
    until(g,8);
    for (const i of [1,5]) assert.equal(g.lanes[i].terrain,'monolith');
    const clone = E.clone(g);
    until(clone,9);
    assert.deepEqual(clone.scenario.held, held);
    assert.equal(g.scenario.held, undefined);
    until(g,9);
    assert.deepEqual(g.scenario.held,held);
    for (const i of [1,5]) assert.equal(g.lanes[i].terrain,held.includes(i) ? 'monolith' : 'fungus');
    E.setTerrain(g,1,'ridge');
    until(g,11);
    assert.equal(g.lanes[1].terrain,'ridge');
  }
}
{
  const g = scenario(2,{c2:'radar'});
  assert.equal(g.lanes[6].terrain,'sensor');
  until(g,5);
  assert(g.scenario.saved);
  assert.equal(E.unitAt(g,1,6).id,'storm_skiff');
  const lost = scenario(2,{c2:'sleepers'});
  assert(lost.players[0].hand.some(h => h.id === 'field_medic'));
  E.bounce(lost,E.unitRef(E.unitAt(lost,0,4)));
  until(lost,5);
  assert.equal(lost.scenario.saved,false);
  const ridge = scenario(5);
  E.summon(ridge,0,'sprout',5);
  until(ridge,7);
  assert(ridge.scenario.decoded);
}
for (const first of [0,1]) {
  const g = scenario(3,{c3:'witness'},first);
  until(g,first ? 2 : 1);
  const shuttle = g.players[0].hand.find(h => h.id === 'evac_shuttle');
  const witness = E.unitAt(g,0,3);
  assert(E.playCard(g,0,shuttle.uid,E.unitRef(witness)));
  until(g,5);
  assert(g.scenario.secured);
  assert(S.victory(g).includes('technician'));
  for (const staffed of [true,false]) {
    const archive = scenario(3,{c3:'archive'},first);
    if (staffed) E.summon(archive,0,'sprout',3);
    until(archive,5);
    assert.equal(archive.scenario.secured,staffed);
    archive.winner = 0;
    const { choices } = S.advance({...S.start(),next:2},archive);
    assert.equal(choices.evidenceLost,!staffed);
    assert.equal(S.victory(scenario(6,choices)).includes('private channel'),!staffed);
  }
}
for (const path of [0,1]) {
  let route = S.start();
  D.markMissionCleared('c7');
  for (const m of CAMPAIGN) {
    const choice = S.chapters[m.num-1].choices?.[path][0] || 'skip';
    const g = scenario(m.num,{...route.choices,[m.id]:choice});
    g.winner = 1;
    assert.deepEqual(S.advance(route,g),route);
    g.winner = 0;
    g.winReason = path ? 'ascent' : 'conquest';
    D.saveStory(S.advance(route,g));
    route = D.story();
    assert.equal(route.next,m.num);
    assert.equal(route.choices[m.id],choice);
    assert.deepEqual(S.advance(route,g),route);
  }
  assert.equal(route.records.length,3);
  assert(route.last.includes(path ? 'memory' : 'colony'));
  assert.deepEqual(D.getCampaignProgress().cleared,['c7']);
}
for (const id of ['reef_skirmisher','sprout','mind_worm','spore_launcher']) {
  const g = E.newGame('tide','ironwake',23,0,{biome:'classic'});
  const a = E.summon(g,0,id,3), d = E.summon(g,1,'bulwark_drone',3);
  a.ready = true;
  const before = JSON.stringify(g), hit = E.previewAttack(g,a,E.unitRef(d));
  assert.equal(JSON.stringify(g), before);
  assert.equal(hit.taken, ['reef_skirmisher','spore_launcher'].includes(id) ? 0 : 2);
  assert.equal(hit.shield, !CARDS[id].kw?.psi);
  assert(E.attack(g,0,a.uid,E.unitRef(d)));
  assert.equal(a.hp, CARDS[id].hp-hit.taken);
  assert.equal(d.hp, CARDS[d.id].hp-hit.dealt);
}
for (const psi of [false,true]) {
  const g = E.newGame('tide','ironwake',23,0,{biome:'classic'});
  const a = E.summon(g,0,psi ? 'mind_worm' : 'rover_scout',3), d = E.siteAt(g,1,3);
  a.ready = true;
  a.summonedTurn = 0;
  a.atk = d.hp = 3;
  E.setTerrain(g,3,'wreck');
  g.players[1].armor = 2;
  g.players[1].hp = 3;
  assert.equal(E.previewAttack(g,a,{k:'l',pid:1}).lethal,psi);
  assert.equal(E.previewAttack(g,a,{k:'l',pid:1}).dealt,psi ? 3 : 1);
  const hit = E.previewAttack(g,a,E.siteRef(d));
  assert.equal(hit.lethal,psi);
  assert(E.attack(g,0,a.uid,E.siteRef(d)));
  assert.equal(d.hp,psi ? 0 : 1);
}
for (const fid of Object.keys(FACTIONS)) {
  const expedition = D.startDraft(fid);
  for (let stage = 0; stage < 5; stage++) {
    assert.equal(expedition.pendingDraft.length,3);
    for (const pack of expedition.pendingDraft) {
      assert.equal(pack.cards.length,3);
      const counts = D.countsFromList(expedition.deck.concat(pack.cards));
      for (const id of pack.cards) assert(CARDS[id] && counts[id] <= D.copyLimit(id));
    }
    assert(D.pickBundle(expedition,2));
    assert(D.draftResult(expedition,true));
  }
  assert.equal(expedition.wins,5);
  D.startDraft(fid);
  const run = D.getDraft(), old = run.deck.slice();
  assert.deepEqual(run.pendingDraft[1].cards,S.logs);
  assert(D.pickBundle(run,1));
  assert(!D.pickBundle(run,0));
  assert(D.undoBundle(run));
  assert.deepEqual(run.deck,old);
  assert(D.pickBundle(run,0));
  assert(D.draftResult(run,true));
  assert(D.pickBundle(run,0));
  assert(D.refit(run,0,true));
  assert(!D.refit(run,1,false));
  assert(D.undoBundle(run));
  assert(D.pickBundle(run,1));
  assert(D.refit(run,0,false));
  assert.equal(run.deck.length,23);
  D.saveDraft(D.draftResult(run,false));
  const retry = D.getDraft();
  assert(!D.undoBundle(retry));
  assert.equal(retry.losses,1);
  assert.equal(D.draftResult(retry,false),null);
}
console.log('Story saves, tutorial, bloom, draft and combat previews passed.');
const results = {};
let n = 0;
for (const m of CAMPAIGN) for (const path of [0,1]) {
  const choices = Object.fromEntries(CAMPAIGN.slice(0,m.num).map(x =>
    [x.id,S.chapters[x.num-1].choices?.[path][0] || 'skip']));
  let enemyWins = 0;
  for (const [fid,f] of Object.entries(FACTIONS)) for (const [key,preset] of Object.entries(f.presets)) {
    const first = n++ % 2;
    const g = E.newGame(fid, m.opp, 401+n*7919,first,{
      scenario:{id:m.id,choices}, biome:m.biome, hp1:m.oppHp,
      doctrine0:preset.doctrine, deck0:buildDeck(fid,key), pact0:preset.pact,
      doctrine1:m.oppDoctrine, deck1:buildDeck(m.opp,m.oppPreset), mulligan:true,
    });
    AI.mulligan(g,null,['commander','commander']);
    while (!g.over && g.turn < 160) {
      const pid = g.active;
      for (let i=0; !g.over; i++) {
        const act = AI.choose(g,pid,null,'commander');
        if (!act) break;
        assert(i < 80 && AI.apply(g,pid,act));
      }
      if (!g.over) assert(E.endTurn(g,pid));
      checkState(g,m.id,msg => assert.fail(msg));
      g.events.length = 0;
    }
    assert(g.over);
    if (g.winner === 1) enemyWins++;
  }
  results[m.id + '-' + path] = enemyWins;
}
console.log(n,'campaign duels finished. Enemy wins per 28-game smoke test',results);
