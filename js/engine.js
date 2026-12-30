/* Tournament rules: scheduling, scoring and standings. No screen code in here. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DEFAULTS = { mode: 'doubles', courts: 2, games: 4, minutes: 15, gifts: true, theme: 'christmas' };

  function newState(settings) {
    return { v: 1, phase: 'setup', nextId: 1, settings: Object.assign({}, DEFAULTS, settings), players: [], games: [] };
  }

  const perGame = (s) => (s.settings.mode === 'singles' ? 2 : 4);
  /* Body-bag gifts are a Christmas-only rule. Other themes ignore the setting and any recorded hits. */
  const giftsOn = (s) => s.settings.theme === 'christmas' && s.settings.gifts;
  const active = (s) => s.players.filter((p) => p.active);
  const byId = (s, id) => s.players.find((p) => p.id === id);
  const playersIn = (g) => g.teams[0].concat(g.teams[1]);
  const started = (g) => g.status !== 'upcoming';
  const live = (s) => s.games.filter((g) => g.status === 'live');
  const done = (s) => s.games.filter((g) => g.status === 'done');
  const upcoming = (s) => s.games.filter((g) => g.status === 'upcoming').sort((a, b) => a.seq - b.seq);
  const cleanName = (n) => String(n).replace(/\s+/g, ' ').trim().slice(0, 24);

  /* Splits "Ann, Bob" (commas or new lines) into names that can be added, plus reasons for any that can't. */
  function splitNames(s, raw) {
    const names = [], errors = [], seen = new Set(s.players.map((p) => p.name.toLowerCase()));
    String(raw).split(/[,\n\r]/).map(cleanName).filter(Boolean).forEach((n) => {
      const k = n.toLowerCase();
      const away = s.players.find((p) => !p.active && p.name.toLowerCase() === k);
      if (away) errors.push(`${away.name} left earlier. Use “Bring back” instead.`);
      else if (seen.has(k)) errors.push(n + ' is already on the list.');
      else names.push(n);
      seen.add(k);
    });
    return { names, errors };
  }

  function addPlayer(s, rawName, target) {
    const name = cleanName(rawName);
    if (!name) return { error: 'Enter a name.' };
    if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) return { error: name + ' is already on the list.' };
    const p = { id: s.nextId++, name, active: true, target: target || s.settings.games, late: s.phase !== 'setup' };
    s.players.push(p);
    return { player: p };
  }

  /* ---------- Planning ---------- */

  function plan(count, st) {
    const per = st.mode === 'singles' ? 2 : 4;
    if (count < per) return { ok: false, per, short: per - count };
    const slots = count * st.games;
    const extras = (per - (slots % per)) % per;
    const games = (slots + extras) / per;
    const usedCourts = Math.min(st.courts, Math.floor(count / per));
    const rounds = Math.max(Math.ceil(games / usedCourts), st.games);
    const even = [];
    for (let n = 1; n <= 12; n++) if ((count * n) % per === 0) even.push(n);
    even.sort((a, b) => Math.abs(a - st.games) - Math.abs(b - st.games) || a - b);
    return {
      ok: true, per, games, rounds, extras, usedCourts, minutes: rounds * st.minutes,
      evenOptions: even.slice(0, 2).sort((a, b) => a - b),
      sitting: count - usedCourts * per,
      backToBackSits: count > 2 * usedCourts * per,
      repeatPartners: per === 4 && st.games > count - 1,
      repeatOpponents: per === 2 && st.games > count - 1,
    };
  }

  /* Games already played or under way that count toward a player's own total. */
  function countedGames(s, id) {
    return s.games.filter((g) => started(g) && playersIn(g).includes(id) && !g.extraFor.includes(id)).length;
  }

  function shuffle(a, rnd) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* First valid layout: every player gets exactly the games they need, never twice in a round. */
  function layout(needs, G, courts, per, rnd) {
    const n = needs.length;
    const c = Math.max(1, Math.min(courts, Math.floor(n / per)));
    for (let R = Math.max(Math.ceil(G / c), Math.max(...needs)); R <= G; R++) {
      const sizes = new Array(R).fill(1);
      let left = G - R;
      for (let i = 0; i < R && left > 0; i++) { const add = Math.min(c - 1, left); sizes[i] += add; left -= add; }
      const need = needs.slice();
      const rounds = [];
      let ok = true;
      for (let r = 0; r < R && ok; r++) {
        const order = shuffle([...Array(n).keys()], rnd).sort((a, b) => need[b] - need[a]);
        const pick = order.slice(0, sizes[r] * per);
        if (pick.length < sizes[r] * per || pick.some((i) => need[i] <= 0)) { ok = false; break; }
        pick.forEach((i) => need[i]--);
        rounds.push(shuffle(pick, rnd));
      }
      if (ok && need.every((x) => x === 0)) return rounds;
    }
    return null;
  }

  /*
   * Improves a layout by swapping players around. Weights follow the priority order in SPEC.md:
   * repeat partners, then back-to-back sits, then quick starts, then repeat opponents.
   */
  function improve(rounds, n, per, hist, prevPlaying, rnd, iterations) {
    const half = per / 2, R = rounds.length;
    const pc = new Int16Array(n * n), oc = new Int16Array(n * n);
    const at = rounds.map(() => new Int16Array(n));
    const oppWeight = per === 2 ? 1000 : 4;

    function cost() {
      pc.set(hist.partners); oc.set(hist.opponents);
      let total = 0;
      for (let r = 0; r < R; r++) {
        const row = rounds[r], where = at[r];
        where.fill(0);
        for (let g = 0; g < row.length; g += per) {
          for (let i = 0; i < per; i++) {
            const a = row[g + i];
            where[a] = g / per + 1;
            for (let j = i + 1; j < per; j++) {
              const b = row[g + j], k = a < b ? a * n + b : b * n + a;
              if (i < half === j < half) total += 1000 * pc[k]++;
              else total += oppWeight * oc[k]++;
            }
          }
        }
        const before = r ? at[r - 1] : prevPlaying;
        if (before) {
          for (let p = 0; p < n; p++) if (!where[p] && !before[p]) total += 150;
          let best = 99;
          for (let g = 0; g < row.length; g += per) {
            let mask = 0, deps = 0;
            for (let i = 0; i < per; i++) { const w = before[row[g + i]]; if (w && !(mask & (1 << w))) { mask |= 1 << w; deps++; } }
            if (deps < best) best = deps;
          }
          total += 12 * best;
        }
      }
      return total;
    }

    let cur = cost(), best = cur, bestRounds = rounds.map((r) => r.slice());
    for (let k = 0; k < iterations && best > 0; k++) {
      const temp = 400 * Math.pow(0.001, k / iterations);
      const r1 = Math.floor(rnd() * R), r2 = rnd() < 0.5 ? r1 : Math.floor(rnd() * R);
      const A = rounds[r1], B = rounds[r2];
      const i = Math.floor(rnd() * A.length), j = Math.floor(rnd() * B.length);
      const a = A[i], b = B[j];
      if (a === b || (r1 !== r2 && (A.includes(b) || B.includes(a)))) continue;
      A[i] = b; B[j] = a;
      const next = cost();
      if (next <= cur || rnd() < Math.exp((cur - next) / temp)) {
        cur = next;
        if (cur < best) { best = cur; bestRounds = rounds.map((r) => r.slice()); }
      } else { A[i] = a; B[j] = b; }
    }
    return { rounds: bestRounds, cost: best };
  }

  /* Throws away upcoming games and draws new ones. Finished and live games are never touched. */
  function remix(s, opts) {
    const rnd = (opts && opts.random) || Math.random;
    const iterations = (opts && opts.iterations) || 40000;
    const per = perGame(s), half = per / 2;
    s.games = s.games.filter(started);
    const ps = active(s), n = ps.length;
    if (n < per) return { ok: false };
    const needs = ps.map((p) => Math.max(0, p.target - countedGames(s, p.id)));
    const base = needs.slice();
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    if (!sum(needs)) return { ok: true };

    const priorExtras = ps.map((p) => s.games.filter((g) => g.extraFor.includes(p.id)).length);
    const tiebreak = shuffle([...Array(n).keys()], rnd);
    while (sum(needs) % per || sum(needs) / per < Math.max(...needs)) {
      const G = Math.max(Math.ceil((sum(needs) + 1) / per), Math.max(...needs));
      const load = (i) => priorExtras[i] + needs[i] - base[i];
      const pick = tiebreak.filter((i) => needs[i] < G).sort((a, b) => load(a) - load(b))[0];
      needs[pick]++;
    }

    const index = new Map(ps.map((p, i) => [p.id, i]));
    const hist = { partners: new Int16Array(n * n), opponents: new Int16Array(n * n) };
    s.games.forEach((g) => {
      const all = playersIn(g), h = g.teams[0].length;
      all.forEach((x, i) => all.slice(i + 1).forEach((y, d) => {
        const a = index.get(x), b = index.get(y), j = i + 1 + d;
        if (a === undefined || b === undefined) return;
        hist[i < h === j < h ? 'partners' : 'opponents'][Math.min(a, b) * n + Math.max(a, b)]++;
      }));
    });

    let recent = live(s);
    if (!recent.length) recent = done(s).sort((a, b) => b.finishedAt - a.finishedAt).slice(0, s.settings.courts);
    let prev = null;
    if (recent.length) {
      prev = new Int16Array(n);
      recent.forEach((g, gi) => playersIn(g).forEach((id) => { if (index.has(id)) prev[index.get(id)] = gi + 1; }));
    }

    /* Try several draws and keep the best. */
    let draw = null;
    for (let t = 0; t < 8 && (!draw || draw.cost > 0); t++) {
      const d = improve(layout(needs, sum(needs) / per, s.settings.courts, per, rnd), n, per, hist, prev, rnd, iterations);
      if (!draw || d.cost < draw.cost) draw = d;
    }
    const rounds = draw.rounds;

    const firstRound = s.games.reduce((m, g) => Math.max(m, g.round), 0) + 1;
    let seq = s.games.reduce((m, g) => Math.max(m, g.seq), 0) + 1;
    const counted = ps.map((p) => countedGames(s, p.id));
    let before = prev;
    rounds.forEach((row, r) => {
      const groups = [];
      for (let g = 0; g < row.length; g += per) groups.push(row.slice(g, g + per));
      const deps = (grp) => new Set(grp.map((i) => (before ? before[i] : 0)).filter(Boolean)).size;
      groups.sort((a, b) => deps(a) - deps(b));
      before = new Int16Array(n);
      groups.forEach((grp, gi) => {
        const extraFor = [];
        grp.forEach((i) => { before[i] = gi + 1; if (++counted[i] > ps[i].target) extraFor.push(ps[i].id); });
        const ids = grp.map((i) => ps[i].id);
        s.games.push({ id: s.nextId++, seq: seq++, round: firstRound + r, status: 'upcoming', court: null, teams: [ids.slice(0, half), ids.slice(half)], score: null, hits: [], extraFor });
      });
    });
    return { ok: true };
  }

  /* ---------- Running the tournament ---------- */

  function start(s, opts) {
    s.players.forEach((p) => { p.target = s.settings.games; p.active = true; p.late = false; });
    s.games = [];
    s.phase = 'play';
    s.startedAt = Date.now();
    const res = remix(s, opts);
    for (let c = 1; c <= s.settings.courts; c++) { const g = nextReady(s); if (g && g.round === 1) startGame(s, g.id, c); }
    return res;
  }

  /* Games whose players are all free, without borrowing anyone an earlier waiting game needs. */
  function readyGames(s) {
    const busy = new Set(live(s).flatMap(playersIn));
    const queue = upcoming(s);
    if (!queue.length) return [];
    const ready = [];
    const limit = Math.min(...queue.map((g) => g.round)) + 1;
    for (const g of queue) {
      const ids = playersIn(g);
      if (g.round <= limit && ids.every((id) => !busy.has(id))) ready.push(g);
      ids.forEach((id) => busy.add(id));
    }
    return ready;
  }
  const nextReady = (s) => readyGames(s)[0] || null;

  function startGame(s, id, court) {
    const g = s.games.find((x) => x.id === id);
    if (!g || g.status !== 'upcoming' || live(s).some((x) => x.court === court)) return false;
    const busy = new Set(live(s).flatMap(playersIn));
    if (playersIn(g).some((p) => busy.has(p))) return false;
    g.status = 'live'; g.court = court;
    return true;
  }

  function cancelGame(s, id) {
    const g = s.games.find((x) => x.id === id);
    if (!g || g.status !== 'live') return false;
    g.status = 'upcoming'; g.court = null; g.hits = []; g.score = null;
    return true;
  }

  function checkScore(a, b) {
    const ok = (x) => Number.isInteger(x) && x >= 0 && x <= 99;
    if (!ok(a) || !ok(b)) return { error: 'Enter a score from 0 to 99 for both teams.' };
    if (a === b) return { error: 'Games can’t end in a tie. Check the scores.' };
    const hi = Math.max(a, b), lo = Math.min(a, b);
    if (hi < 11) return { warning: `${hi}–${lo} is lower than a usual game to 11.` };
    if (hi - lo < 2) return { warning: `${hi}–${lo} was won by only 1. Most games are win by 2.` };
    return {};
  }

  function saveScore(s, id, a, b, hits) {
    const g = s.games.find((x) => x.id === id);
    if (!g || !started(g) || checkScore(a, b).error) return false;
    g.score = [a, b];
    if (hits) g.hits = hits;
    if (g.status !== 'done') g.finishedAt = Date.now();
    g.status = 'done';
    return true;
  }

  const lateTarget = (s) => {
    const others = active(s);
    const total = others.reduce((t, p) => t + p.target, 0);
    const left = others.reduce((t, p) => t + Math.max(0, p.target - countedGames(s, p.id)), 0);
    return Math.max(1, Math.min(s.settings.games, Math.round(s.settings.games * (total ? left / total : 1))));
  };

  const isFinal = (s) => s.phase === 'ended' || (s.phase === 'play' && !live(s).length && !upcoming(s).length);

  /* ---------- Standings ---------- */

  function gamePoints(s, g, id) {
    const t = g.teams[0].includes(id) ? 0 : 1;
    let gave = 0, got = 0;
    if (giftsOn(s)) g.hits.forEach((h) => { if (h.from === id) gave++; if (h.to === id) got++; });
    return { team: t, won: g.score[t] > g.score[1 - t], points: g.score[t] - gave + got, allowed: g.score[1 - t], gave, got };
  }

  function standings(s) {
    const rows = s.players.map((p) => {
      const row = { id: p.id, name: p.name, active: p.active, played: 0, wins: 0, losses: 0, points: 0, allowed: 0, gave: 0, got: 0 };
      done(s).forEach((g) => {
        if (!playersIn(g).includes(p.id) || g.extraFor.includes(p.id)) return;
        const r = gamePoints(s, g, p.id);
        row.played++; row[r.won ? 'wins' : 'losses']++;
        row.points += r.points; row.allowed += r.allowed; row.gave += r.gave; row.got += r.got;
      });
      row.diff = row.points - row.allowed;
      return row;
    });
    const cmp = (a, b) => b.wins - a.wins || b.points - a.points || b.diff - a.diff;
    rows.sort((a, b) => cmp(a, b) || a.name.localeCompare(b.name));
    rows.forEach((r, i) => { r.rank = i && cmp(rows[i - 1], r) === 0 ? rows[i - 1].rank : i + 1; });
    rows.forEach((r) => { r.tied = rows.filter((x) => x.rank === r.rank).length > 1; });
    return rows;
  }

  const list = (names) => (names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]);
  const signed = (n) => (n > 0 ? '+' : '') + n;
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  /* Plain-language reason for a finishing place. */
  function explain(rows, r) {
    const out = [`Won ${plural(r.wins, 'game')}.`];
    const same = rows.filter((x) => x.rank === r.rank && x.id !== r.id);
    const level = rows.filter((x) => x.wins === r.wins && x.rank !== r.rank);
    const why = (o) => (o.points !== r.points
      ? `on total points, ${r.points} to ${o.points}`
      : `on point differential, ${signed(r.diff)} to ${signed(o.diff)}, after matching on ${r.points} points`);
    const above = level.filter((x) => x.rank < r.rank).pop();
    const below = level.find((x) => x.rank > r.rank);
    if (!level.length && !same.length) {
      const nobody = rows.every((x) => x.id === r.id || x.wins < r.wins);
      out.push(nobody ? 'Nobody else won as many.' : 'Nobody else finished on the same number of wins.');
    }
    if (above) out.push(`Behind ${above.name} ${why(above)}.`);
    if (below) out.push(`Ahead of ${below.name} ${why(below)}.`);
    if (same.length) out.push(`Still tied with ${list(same.map((x) => x.name))} on wins, points and differential. Settle this one off the app.`);
    return out.join(' ');
  }

  return { DEFAULTS, newState, perGame, active, byId, playersIn, live, done, upcoming, cleanName, giftsOn, splitNames, addPlayer, plan, countedGames, remix, start, readyGames, nextReady, startGame, cancelGame, checkScore, saveScore, lateTarget, isFinal, gamePoints, standings, explain, list, signed, plural };
});
