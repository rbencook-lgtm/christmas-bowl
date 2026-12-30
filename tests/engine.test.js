const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');

function rng(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function make(n, settings, seed = 1, iterations = 40000) {
  const s = E.newState(settings);
  for (let i = 1; i <= n; i++) E.addPlayer(s, 'P' + i);
  const opts = { random: rng(seed), iterations };
  E.start(s, opts);
  return { s, opts };
}
function step(s, rnd) {
  for (let c = 1; c <= s.settings.courts; c++) if (!E.live(s).some((g) => g.court === c)) { const g = E.nextReady(s); if (g) assert.ok(E.startGame(s, g.id, c)); }
  const l = E.live(s);
  const busy = l.flatMap(E.playersIn);
  assert.equal(new Set(busy).size, busy.length, 'nobody on two courts');
  if (!l.length) return false;
  const g = l[Math.floor(rnd() * l.length)], lose = Math.floor(rnd() * 10);
  E.saveScore(s, g.id, ...(rnd() < 0.5 ? [11, lose] : [lose, 11]));
  return true;
}
function finish(s, rnd) { let k = 0; while (step(s, rnd)) assert.ok(++k < 1000); assert.ok(E.isFinal(s)); }
function repeats(s) { const m = {}; s.games.forEach((g) => g.teams.forEach((t) => { const k = [...t].sort((a, b) => a - b).join(); m[k] = (m[k] || 0) + 1; })); return Object.values(m).reduce((t, v) => t + v - 1, 0); }
function doubleSits(s) {
  let c = 0; const R = Math.max(...s.games.map((g) => g.round));
  const inR = (id, r) => s.games.some((g) => g.round === r && E.playersIn(g).includes(id));
  E.active(s).forEach((p) => { for (let r = 2; r <= R; r++) if (!inR(p.id, r) && !inR(p.id, r - 1)) c++; });
  return c;
}

test('every size from 4 to 24 finishes with equal counted games', () => {
  for (const mode of ['doubles', 'singles']) for (let n = 4; n <= 24; n++) for (const games of [1, 3, 4, 5]) for (const courts of [1, 2, 4]) {
    const { s, opts } = make(n, { mode, games, courts }, n * 7 + games, 300);
    const p = E.plan(n, s.settings);
    assert.equal(s.games.length, p.games, `${mode} ${n}p ${games}g`);
    assert.equal(Math.max(...s.games.map((g) => g.round)), p.rounds, `rounds match estimate ${mode} ${n}p ${games}g ${courts}c`);
    assert.equal(s.games.reduce((t, g) => t + g.extraFor.length, 0), p.extras);
    finish(s, opts.random);
    const rows = E.standings(s);
    rows.forEach((r) => assert.equal(r.played, games));
    s.players.forEach((q) => { const mine = s.games.filter((g) => E.playersIn(g).includes(q.id)); const x = mine.findIndex((g) => g.extraFor.includes(q.id)); if (x >= 0) assert.equal(x, mine.length - 1, 'extra is last scheduled'); });
  }
});

test('12 players, 2 courts, 4 games: no repeat partners, no back-to-back sits', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const { s } = make(12, {}, seed);
    assert.equal(s.games.length, 12);
    assert.equal(repeats(s), 0, 'seed ' + seed);
    assert.equal(doubleSits(s), 0, 'seed ' + seed);
  }
});

test('8 to 16 players on 2 courts avoid repeat partners and back-to-back sits', () => {
  const report = [];
  for (let n = 8; n <= 16; n++) for (let seed = 1; seed <= 4; seed++) { const { s } = make(n, {}, seed); report.push([n, repeats(s), doubleSits(s)]); }
  // With 13 and 15 players the short last round makes 1 and 3 back-to-back sits unavoidable.
  const unavoidable = { 13: 1, 15: 3 };
  report.forEach(([n, rep, sits]) => { assert.equal(rep, 0, n + ' players'); assert.equal(sits, unavoidable[n] || 0, n + ' players'); });
});

test('joining and leaving never touches started games and keeps results', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const rnd = rng(seed), n = 5 + (seed % 14);
    const { s } = make(n, { gifts: false }, seed, 300);
    const opts = { random: rnd, iterations: 300 };
    for (let k = 0; k < 3; k++) step(s, rnd);
    const frozen = JSON.stringify(s.games.filter((g) => g.status !== 'upcoming'));
    const target = E.lateTarget(s);
    assert.ok(target >= 1 && target <= 4);
    const late = E.addPlayer(s, 'Late', target).player;
    E.remix(s, opts);
    const busy = E.live(s).flatMap(E.playersIn);
    const leaver = E.active(s).find((p) => !busy.includes(p.id) && p.id !== late.id);
    const before = leaver && E.standings(s).find((r) => r.id === leaver.id);
    if (leaver) { leaver.active = false; E.remix(s, opts); }
    assert.equal(JSON.stringify(s.games.filter((g) => g.status !== 'upcoming')), frozen);
    finish(s, rnd);
    const rows = E.standings(s);
    E.active(s).forEach((p) => assert.equal(rows.find((r) => r.id === p.id).played, p.target));
    if (leaver) assert.deepEqual([before.wins, before.points], [rows.find((r) => r.id === leaver.id).wins, rows.find((r) => r.id === leaver.id).points]);
  }
});

test('gift example: 11-5, winner hits loser', () => {
  const { s } = make(4, { courts: 1, games: 1 });
  const g = s.games[0], [[a, b], [c, d]] = g.teams;
  E.saveScore(s, g.id, 11, 5, [{ from: a, to: c }]);
  const pts = () => Object.fromEntries(E.standings(s).map((r) => [r.id, r.points]));
  assert.deepEqual([a, b, c, d].map((x) => pts()[x]), [10, 11, 6, 5]);
  assert.deepEqual(E.standings(s).filter((r) => r.wins).map((r) => r.id).sort(), [a, b].sort());
  s.settings.gifts = false;
  assert.deepEqual([a, b, c, d].map((x) => pts()[x]), [11, 11, 5, 5]);
});

test('wins outrank points; points then differential break ties; full ties share a place', () => {
  const s = E.newState({ mode: 'singles', gifts: false });
  s.phase = 'play';
  const ids = ['A', 'B', 'C', 'D', 'X'].map((n) => E.addPlayer(s, n).player.id);
  let k = 0;
  const g = (i, j, a, b) => s.games.push({ id: 100 + k, seq: k++, round: k, status: 'done', teams: [[ids[i]], [ids[j]]], score: [a, b], hits: [], extraFor: [ids[j]] });
  g(0, 4, 5, 3); g(0, 4, 5, 3); g(1, 4, 11, 9); g(1, 4, 9, 11); g(2, 4, 11, 2); g(2, 4, 9, 11); g(3, 4, 11, 2); g(3, 4, 9, 11);
  const rows = E.standings(s);
  assert.deepEqual(rows.slice(0, 4).map((r) => [r.name, r.rank]), [['A', 1], ['C', 2], ['D', 2], ['B', 4]]);
  assert.match(E.explain(rows, rows[0]), /Nobody else won as many/);
  assert.match(E.explain(rows, rows[1]), /Still tied with D/);
  assert.match(E.explain(rows, rows[3]), /differential/);
});

test('gifts only count in the Christmas theme', () => {
  const { s } = make(4, { courts: 1, games: 1 });
  const g = s.games[0], from = g.teams[0][0], to = g.teams[1][0];
  E.saveScore(s, g.id, 11, 5, [{ from, to }]);
  const pts = (id) => E.standings(s).find((r) => r.id === id).points;
  for (const theme of ['newyear', 'neutral']) { s.settings.theme = theme; assert.deepEqual([pts(from), pts(to)], [11, 5]); }
  s.settings.theme = 'christmas';
  assert.deepEqual([pts(from), pts(to)], [10, 6]);
});

test('several names at once: commas or lines, with duplicates and past players explained', () => {
  const { s } = make(5, {}, 1, 300);
  s.players[0].active = false;
  const r = E.splitNames(s, ' Ann, bob\nCy ,, ANN, p2, P1');
  assert.deepEqual(r.names, ['Ann', 'bob', 'Cy']);
  assert.equal(r.errors.length, 3);
  assert.match(r.errors[2], /Bring back/);
});

test('score checks', () => {
  assert.ok(E.checkScore(7, 7).error); assert.ok(E.checkScore(NaN, 7).error); assert.ok(E.checkScore(11, 10).warning);
  assert.deepEqual(E.checkScore(11, 9), {}); assert.deepEqual(E.checkScore(15, 13), {});
});
