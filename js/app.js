/* Screens and buttons. All rules live in engine.js. */
(function () {
  'use strict';
  const E = window.Engine, KEY = 'pickleball-tournament', BACKUP = KEY + '-backup';
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const { plural, list } = E;
  const GIFT_HELP = 'Hit someone with the ball? You give them one of your points.';

  /* ---------- Saving ---------- */
  function load(key) { try { const s = JSON.parse(localStorage.getItem(key)); return s && s.v === 1 ? s : null; } catch (e) { return null; } }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); $('alert').textContent = ''; }
    catch (e) { $('alert').textContent = 'This browser isn’t saving progress. Keep this page open, and write scores down as a backup.'; }
  }
  let S = load(KEY) || E.newState();
  let view = 'play', nameError = '';
  window.addEventListener('storage', (e) => { if (e.key === KEY) { S = load(KEY) || E.newState(); $('dlg').close(); render(); } });

  const T = () => window.THEMES[S.settings.theme] || window.THEMES.christmas;
  const name = (id) => E.byId(S, id).name;
  const team = (g, t) => g.teams[t].map(name).join(' + ');
  const findGame = (id) => S.games.find((g) => g.id === id);
  const lastRound = () => S.games.reduce((m, g) => Math.max(m, g.round), 0);
  function roundName(r) {
    const t = T();
    if (r === lastRound() && r > 1) return t.finale;
    return t.rounds.length ? t.rounds[(r - 1) % t.rounds.length] : 'Round ' + r;
  }
  function duration(min) { const h = Math.floor(min / 60), m = min % 60; return (h ? h + ' hr' : '') + (h && m ? ' ' : '') + (m || !h ? m + ' min' : ''); }
  const clock = (min) => new Date(Date.now() + min * 60000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const roundsLeft = () => new Set(S.games.filter((g) => g.status !== 'done').map((g) => g.round)).size;

  let toastTimer;
  function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 3500); }
  function commit(msg) { save(); render(); if (msg) toast(msg); }

  /* ---------- Dialogs ---------- */
  function dialog(title, body, actions, onOpen) {
    const d = $('dlg');
    if (d.open) d.close();
    d.innerHTML = `<form method="dialog" novalidate><h2 id="dlg-title">${esc(title)}</h2>${body}<div class="acts">${actions.map((a, i) => `<button type="${a.submit ? 'submit' : 'button'}" class="btn ${a.main ? 'main' : ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}</div></form>`;
    const run = (i) => { const a = actions[i]; if (!a.fn || a.fn() !== false) { if (d.open && !a.stay) d.close(); } };
    d.querySelectorAll('.acts button').forEach((b) => { if (b.type === 'button') b.onclick = () => run(+b.dataset.i); });
    d.querySelector('form').onsubmit = (e) => { e.preventDefault(); const i = actions.findIndex((a) => a.submit); if (i >= 0) run(i); };
    d.showModal();
    if (onOpen) onOpen(d); else d.querySelector('.acts button').focus();
    return d;
  }
  const points = (items) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
  function confirmBox(title, items, label, fn) {
    // Runs fn after closing so it can open another dialog if it needs to.
    dialog(title, points(items), [{ label: 'Go back' }, { label, main: true, fn: () => { $('dlg').close(); fn(); return false; } }]);
  }
  const REMIX_NOTES = ['Upcoming games are thrown out and redrawn.', 'Finished games and games on court don’t change.'];

  /* ---------- Setup and settings ---------- */
  function stepper(key, label, help, min, max, by) {
    const v = S.settings[key];
    return `<div class="set"><div><b>${label}</b><span class="soft small">${help}</span></div><div class="step">
      <button id="${key}-dn" data-act="step" data-key="${key}" data-v="${Math.max(min, v - by)}" aria-label="Lower ${label}" ${v <= min ? 'disabled' : ''}>−</button><output>${v}</output>
      <button id="${key}-up" data-act="step" data-key="${key}" data-v="${Math.min(max, v + by)}" aria-label="Raise ${label}" ${v >= max ? 'disabled' : ''}>+</button></div></div>`;
  }
  function seg(key, options) {
    return `<div class="seg">${options.map(([v, l]) => `<button id="${key}-${v}" data-act="choose" data-key="${key}" data-v="${v}" aria-pressed="${String(S.settings[key]) === String(v)}">${l}</button>`).join('')}</div>`;
  }
  function settingsCard() {
    const setup = S.phase === 'setup';
    return `<section class="card"><h2>Settings</h2>
      ${setup ? `<div class="set"><div><b>Format</b></div>${seg('mode', [['doubles', 'Doubles'], ['singles', 'Singles']])}</div>` : ''}
      ${stepper('courts', 'Courts', 'Available at the same time', 1, 12, 1)}
      ${stepper('games', 'Games per player', 'Everyone gets the same', 1, 12, 1)}
      ${stepper('minutes', 'Minutes per game', 'Only for the time estimate', 5, 60, 1)}
      ${S.settings.theme === 'christmas' ? `<div class="set"><div><b>Body-bag gifts</b><span class="soft small">${GIFT_HELP}</span></div>${seg('gifts', [['true', 'On'], ['false', 'Off']])}</div>` : ''}
      <div class="set wrap"><div><b>Theme</b></div>${seg('theme', Object.entries(window.THEMES).map(([k, t]) => [k, t.label]))}</div>
    </section>`;
  }
  function estimateCard() {
    const n = S.players.length, p = E.plan(n, S.settings), st = S.settings;
    if (!p.ok) return `<section class="card"><h2>Time estimate</h2><p>Add ${plural(p.short, 'more player')} to see how long it will take.</p></section>`;
    const notes = [];
    if (p.extras) notes.push(`${n} players × ${st.games} games doesn’t divide evenly, so ${plural(p.extras, 'player')} will play one extra game that doesn’t count for them. ${p.evenOptions.length ? `Even choices: ${p.evenOptions.join(' or ')} games per player.` : ''}`);
    if (p.usedCourts < st.courts) notes.push(`There are only enough players to fill ${plural(p.usedCourts, 'court')} at once.`);
    if (p.backToBackSits) notes.push(`With ${n} players on ${plural(st.courts, 'court')}, some people will have to sit out twice in a row.`);
    if (p.repeatPartners) notes.push('There aren’t enough players to avoid repeat partners.');
    if (p.repeatOpponents) notes.push('There aren’t enough players to avoid repeat matchups.');
    return `<section class="card"><h2>Time estimate</h2><p class="time">${duration(p.minutes)}</p>
      <ul class="facts"><li>Done around <b>${clock(p.minutes)}</b> if you start now</li><li>${plural(p.games, 'game')} over ${plural(p.rounds, 'round')} of about ${st.minutes} minutes</li><li>${p.usedCourts * p.per} playing and ${p.sitting} sitting out each round</li></ul>
      ${notes.map((x) => `<p class="note">${esc(x)}</p>`).join('')}</section>`;
  }
  function setupView() {
    const n = S.players.length, ready = E.plan(n, S.settings).ok;
    return `<div class="cols"><div class="stack">
      <section class="card"><div class="row between"><h2>Who’s playing?</h2><b>${plural(n, 'player')}</b></div>
        <form class="add" id="addform" style="margin-top:14px"><input type="text" id="newname" placeholder="Name, or several separated by commas" aria-label="Player name" autocomplete="off"><button class="btn main">Add</button></form>
        ${nameError ? `<p class="err">${esc(nameError)}</p>` : ''}
        ${n ? `<ul class="names">${S.players.map((p) => `<li><span class="nm">${esc(p.name)}</span><span><button class="ico" data-act="rename" data-id="${p.id}" aria-label="Rename ${esc(p.name)}">Edit</button><button class="ico" data-act="drop" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">✕</button></span></li>`).join('')}</ul>` : '<p class="soft" style="margin-top:14px">Add everyone who’s here. Latecomers can join after you start.</p>'}
      </section>
      ${settingsCard()}
    </div><div class="stack">${estimateCard()}
      <button class="btn main big" data-act="start" ${ready ? '' : 'disabled'}>Draw teams and start</button>
      ${load(BACKUP) ? '<button class="btn" data-act="restore">Bring back the tournament you last reset</button>' : ''}
    </div></div>`;
  }

  /* ---------- Playing ---------- */
  function hitsLine(g) {
    if (!E.giftsOn(S) || !g.hits.length) return '';
    return `<p class="hits soft">${g.hits.map((h) => `${esc(name(h.from))} hit ${esc(name(h.to))}`).join(', ')}</p>`;
  }
  const extraLine = (g) => (g.extraFor.length ? `<p class="small soft">Extra game for ${esc(list(g.extraFor.map(name)))}. It doesn’t count toward their standings.</p>` : '');
  const sides = (g) => `<div class="teams"><div class="side">${esc(team(g, 0))}</div><div class="side">${esc(team(g, 1))}</div></div>`;
  function courtCard(c, next) {
    const g = E.live(S).find((x) => x.court === c);
    if (g) {
      return `<section class="card court"><div class="row between"><h2>Court ${c}</h2><span class="soft small">${esc(roundName(g.round))}</span></div>${sides(g)}${extraLine(g)}${hitsLine(g)}
        <div class="foot stack" style="gap:8px"><button class="btn main big" data-act="score" data-id="${g.id}">Enter score</button>
        <div class="row between">${E.giftsOn(S) ? `<button class="btn quiet" data-act="hit" data-id="${g.id}">Record a body bag</button>` : '<span></span>'}<button class="btn quiet" data-act="cancel" data-id="${g.id}">Cancel game</button></div></div></section>`;
    }
    if (next) {
      return `<section class="card court open"><div class="row between"><h2>Court ${c} is open</h2><span class="tag">Ready to go</span></div>${sides(next)}${extraLine(next)}
        <div class="foot"><button class="btn main big" data-act="begin" data-id="${next.id}" data-court="${c}">Start this game</button></div></section>`;
    }
    return `<section class="card court open"><h2>Court ${c} is open</h2><p class="soft">${E.upcoming(S).length ? 'The next game is waiting on players who are still on court.' : 'No more games to start.'}</p></section>`;
  }
  function table(rows, full) {
    const gifts = full && E.giftsOn(S);
    return `<div class="scroll"><table><thead><tr><th>#</th><th>Player</th><th>Won</th><th>Points</th>${full ? '<th>Lost</th><th>+/−</th>' : ''}${gifts ? '<th>Gifts given</th><th>Gifts received</th>' : ''}</tr></thead><tbody>
      ${rows.map((r) => `<tr class="${r.active ? '' : 'gone'}"><td>${r.tied && r.played ? 'T' : ''}${r.rank}</td><td>${esc(r.name)}${r.active ? '' : ' (left)'}</td><td>${r.wins}</td><td>${r.points}</td>${full ? `<td>${r.losses}</td><td>${E.signed(r.diff)}</td>` : ''}${gifts ? `<td>${r.gave}</td><td>${r.got}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
  }
  function playView() {
    if (E.isFinal(S)) return finalView();
    const ready = E.readyGames(S), courts = [], offered = [];
    for (let c = 1; c <= S.settings.courts; c++) {
      const busy = E.live(S).some((g) => g.court === c);
      const next = busy ? null : ready.shift();
      if (next) offered.push(next.id);
      courts.push(courtCard(c, next));
    }
    const playing = new Set(E.live(S).flatMap(E.playersIn));
    const sitting = E.active(S).filter((p) => !playing.has(p.id));
    const queue = E.upcoming(S).filter((g) => !offered.includes(g.id)).slice(0, 3);
    const mins = roundsLeft() * S.settings.minutes, dn = E.done(S).length;
    return `<div class="cols"><div class="stack"><div class="courts">${courts.join('')}</div>
      <section class="card strip"><div><h2>${T().sitting}</h2><p class="soft small">${T().sittingNote}</p><div class="people">${sitting.map((p) => `<span class="chip">${esc(p.name)}</span>`).join('') || 'Everyone is playing.'}</div></div>
        <div><b>${dn} of ${S.games.length} games done</b><p class="soft">About ${duration(mins)} left</p></div></section>
      ${queue.length ? `<section class="card"><h2>Up next</h2>${queue.map((g) => `<div class="game"><span class="t">${esc(team(g, 0))} <span class="soft">vs</span> ${esc(team(g, 1))}</span><span class="soft small">${esc(roundName(g.round))}</span></div>`).join('')}</section>` : ''}
    </div><section class="card"><h2>Standings</h2>${table(E.standings(S), false)}<p class="soft small" style="margin-top:12px">Games won decides first. Total points only breaks ties.</p></section></div>`;
  }

  function finalView() {
    const rows = E.standings(S).filter((r) => r.played), left = E.upcoming(S).length;
    const places = [1, 2, 3].map((k) => rows.filter((r) => r.rank === k));
    const word = ['1st', '2nd', '3rd'];
    return `<div class="stack">${rows.length ? `<div class="podium">${places.map((ps, i) => (ps.length ? `<section class="place p${i + 1}"><p class="pos">${ps.length > 1 ? 'Tied ' : ''}${word[i]}</p>${ps.map((r) => `<div class="who"><h3>${esc(r.name)}</h3><p>${esc(E.explain(rows, r))}</p></div>`).join('')}</section>` : '')).join('')}</div>` : '<section class="card"><h2>No games were finished</h2></section>'}
      <div class="row"><button class="btn main" data-act="copy">Copy results for the group chat</button>${S.phase === 'ended' ? `<button class="btn" data-act="resume">Keep playing (${plural(left, 'game')} left)</button>` : ''}<button class="btn" data-act="reset">Reset tournament</button></div>
      <section class="card"><h2>Full standings</h2>${table(E.standings(S), true)}</section></div>`;
  }
  function scheduleView() {
    let out = '';
    for (let r = 1; r <= lastRound(); r++) {
      const games = S.games.filter((g) => g.round === r).sort((a, b) => a.seq - b.seq);
      if (!games.length) continue;
      out += `<div class="round"><div><h3>${esc(roundName(r))}</h3><p class="soft small">Round ${r}</p></div><div>${games.map((g) => {
        const w = g.status === 'done' ? (g.score[0] > g.score[1] ? 0 : 1) : -1;
        const side = (t) => `<span class="${w === t ? 'w' : ''}">${esc(team(g, t))}</span>`;
        return `<div class="game"><div><span class="t">${side(0)} <span class="soft">vs</span> ${side(1)}</span>${hitsLine(g)}${extraLine(g)}</div><span class="${w >= 0 ? 'sc' : 'soft small'}">${w >= 0 ? g.score.join('–') : g.status === 'live' ? 'On court ' + g.court : 'Upcoming'}</span>${w >= 0 ? `<button class="btn quiet" data-act="score" data-id="${g.id}">Fix score</button>` : '<span></span>'}</div>`;
      }).join('')}</div></div>`;
    }
    return `<section class="card"><div class="row between" style="margin-bottom:18px"><h2>Schedule</h2>${E.upcoming(S).length && S.phase === 'play' ? '<button class="btn" data-act="shuffle">Reshuffle upcoming games</button>' : ''}</div>${out}</section>`;
  }
  function standingsView() {
    return `<section class="card"><h2>Standings</h2>${table(E.standings(S), true)}<p class="soft" style="margin-top:14px">Games won always decides first. If players are tied, total points decides, then point differential.</p></section>`;
  }
  function manageView() {
    const open = S.phase === 'play';
    return `<div class="cols"><div class="stack"><section class="card"><h2>Players</h2>
      ${open ? '<form class="add" id="lateform"><input type="text" id="newname" placeholder="Name, or several separated by commas" aria-label="Late arrivals’ names" autocomplete="off"><button class="btn main">Add</button></form><p class="soft small" style="margin-top:8px">Add everyone at once so games are only redrawn once.</p>' : '<p class="soft">The tournament has ended. Choose “Keep playing” to change players.</p>'}
      ${nameError ? `<p class="err">${esc(nameError)}</p>` : ''}
      <ul class="names">${S.players.map((p) => `<li><span class="nm">${esc(p.name)}${p.active ? '' : ' (left)'}</span><span><button class="ico" data-act="rename" data-id="${p.id}" aria-label="Rename ${esc(p.name)}">Edit</button>${open ? `<button class="ico" data-act="${p.active ? 'leave' : 'return'}" data-id="${p.id}">${p.active ? 'Leaving' : 'Bring back'}</button>` : ''}</span></li>`).join('')}</ul></section></div>
      <div class="stack">${settingsCard()}<section class="card"><h2>Finish or start over</h2><div class="row">${open && !E.isFinal(S) ? '<button class="btn" data-act="end">End early</button>' : ''}<button class="btn" data-act="reset">Reset tournament</button></div></section></div></div>`;
  }

  const VIEWS = { play: ['Courts', playView], schedule: ['Schedule', scheduleView], standings: ['Standings', standingsView], manage: ['Players<span class="wide"> and settings</span>', manageView] };
  function render() {
    const t = T(), focus = document.activeElement && document.activeElement.id;
    document.documentElement.dataset.theme = S.settings.theme;
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    document.title = t.title; $('title').textContent = t.title; $('kicker').textContent = t.kicker; $('footer').textContent = t.footer;
    $('band').style.backgroundImage = window.themeBand(t);
    const setup = S.phase === 'setup';
    if (setup) view = 'play';
    $('tabs').innerHTML = setup ? '' : Object.entries(VIEWS).map(([k, v]) => `<button id="tab-${k}" data-act="view" data-v="${k}" ${k === view ? 'aria-current="page"' : ''}>${k === 'play' && E.isFinal(S) ? 'Winners' : v[0]}</button>`).join('');
    $('app').innerHTML = setup ? setupView() : VIEWS[view][1]();
    if (focus && $(focus)) $(focus).focus();
  }

  /* ---------- Score and body-bag entry ---------- */
  function hitEditor(d, g, hits, onChange) {
    const box = d.querySelector('.giftbox');
    if (!box) return () => {};
    const all = E.playersIn(g), rivals = (id) => g.teams[g.teams[0].includes(id) ? 1 : 0];
    const opts = (ids, first) => `<option value="">${first}</option>` + ids.map((id) => `<option value="${id}">${esc(name(id))}</option>`).join('');
    const add = () => {
      const f = +box.querySelector('#hit-from').value, t = +box.querySelector('#hit-to').value;
      if (!f || !t) return;
      hits.push({ from: f, to: t }); draw();
    };
    function draw() {
      box.innerHTML = `<h3>Any body bags?</h3><p class="soft small">${GIFT_HELP} The game score doesn’t change.</p>
        <div class="pick"><select id="hit-from" aria-label="Who hit someone">${opts(all, 'Who did it?')}</select><span>hit</span><select id="hit-to" aria-label="Who was hit" disabled>${opts([], 'Who got hit?')}</select><button type="button" class="btn" id="hit-add">Add</button></div>
        <ul class="hitlist">${hits.map((h, i) => `<li><span>${esc(name(h.from))} hit ${esc(name(h.to))}: 1 point moves</span><button type="button" class="ico" data-rm="${i}">Remove</button></li>`).join('')}</ul>`;
      const from = box.querySelector('#hit-from'), to = box.querySelector('#hit-to');
      from.onchange = () => { const id = +from.value; to.disabled = !id; to.innerHTML = opts(id ? rivals(id) : [], 'Who got hit?'); if (id && rivals(id).length === 1) to.value = rivals(id)[0]; };
      box.querySelector('#hit-add').onclick = add;
      box.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => { hits.splice(+b.dataset.rm, 1); draw(); }; });
      if (onChange) onChange();
    }
    draw();
    return add; // called on save so a chosen pair isn't lost if nobody pressed Add
  }
  const giftBox = () => (E.giftsOn(S) ? '<div class="giftbox"></div>' : '');

  function scoreDialog(g) {
    const editing = g.status === 'done', hits = g.hits.map((h) => ({ ...h }));
    let warned = '', flush = () => {};
    dialog(editing ? 'Fix this score' : `Court ${g.court} score`, `<div class="score"><label for="sa">${esc(team(g, 0))}</label><input id="sa" type="number" inputmode="numeric" min="0" max="99" value="${editing ? g.score[0] : ''}"><label for="sb">${esc(team(g, 1))}</label><input id="sb" type="number" inputmode="numeric" min="0" max="99" value="${editing ? g.score[1] : ''}"></div><p id="winner" class="soft" style="margin-top:12px">The higher score wins.</p><p id="serr" class="err" role="alert"></p>${giftBox()}`,
      [{ label: 'Go back' }, {
        label: 'Save score', main: true, submit: true, fn: () => {
          flush();
          const a = $('sa').value === '' ? NaN : Number($('sa').value), b = $('sb').value === '' ? NaN : Number($('sb').value);
          const chk = E.checkScore(a, b), key = a + '-' + b;
          if (chk.error) { $('serr').textContent = chk.error; return false; }
          if (chk.warning && warned !== key) { warned = key; $('serr').textContent = chk.warning + ' If that’s right, save again.'; return false; }
          const write = () => { E.saveScore(S, g.id, a, b, hits); commit(E.isFinal(S) && !editing ? 'That’s the last game!' : `${team(g, a > b ? 0 : 1)} won ${Math.max(a, b)}–${Math.min(a, b)}`); };
          if (!editing) { if (!E.live(S).some((x) => x.id === g.id)) return true; $('dlg').close(); view = 'play'; write(); return true; }
          if (a === g.score[0] && b === g.score[1] && JSON.stringify(hits) === JSON.stringify(g.hits)) return true;
          const flips = a > b !== g.score[0] > g.score[1], items = [`The score changes from ${g.score.join('–')} to ${a}–${b}.`];
          if (flips) items.push(`The winner changes to ${team(g, a > b ? 0 : 1)}.`);
          if (JSON.stringify(hits) !== JSON.stringify(g.hits)) items.push('The recorded body bags change.');
          items.push('Standings are recalculated, which could change who wins the tournament.');
          confirmBox('Change a finished game?', items, 'Change it', write);
          return false;
        },
      }], (d) => {
        flush = hitEditor(d, g, hits);
        const show = () => { const a = $('sa').value, b = $('sb').value; $('winner').textContent = a !== '' && b !== '' && +a !== +b ? `Winner: ${team(g, +a > +b ? 0 : 1)}` : 'The higher score wins.'; $('serr').textContent = ''; };
        $('sa').oninput = $('sb').oninput = show;
        $('sa').focus(); $('sa').select();
      });
  }
  function hitDialog(g) {
    const hits = g.hits.map((h) => ({ ...h }));
    let flush = () => {};
    dialog('Record a body bag', giftBox(), [{ label: 'Go back' }, { label: 'Save', main: true, submit: true, fn: () => { flush(); g.hits = hits; commit(); } }], (d) => { flush = hitEditor(d, g, hits); d.querySelector('#hit-from').focus(); });
  }

  /* ---------- Actions ---------- */
  function changeSetting(key, value) {
    const st = S.settings, apply = () => { st[key] = value; };
    if (st[key] === value) return;
    if (key === 'theme' && st.gifts && S.games.some((g) => g.hits.length) && (value === 'christmas') !== (st.theme === 'christmas')) {
      const on = value === 'christmas';
      return confirmBox(`Switch to the ${window.THEMES[value].label} theme?`, [on ? 'Body-bag gifts come back on, so hits already recorded will move points again.' : 'Body-bag gifts are a Christmas-only rule. Hits already recorded will be ignored, and those points go back.', 'Total points change for those players, which could change tied places.', 'Games won don’t change, and switching back undoes this.'], 'Switch theme', () => { apply(); commit(); });
    }
    if (S.phase === 'setup' || key === 'theme' || key === 'minutes') { apply(); return commit(); }
    if (key === 'gifts') {
      return confirmBox(value ? 'Turn body-bag gifts on?' : 'Turn body-bag gifts off?', [value ? 'Any hits already recorded will move points again.' : 'Hits already recorded will be ignored, and those points go back.', 'Total points change for those players, which could change tied places.', 'Games won don’t change.'], value ? 'Turn on' : 'Turn off', () => { apply(); commit(); });
    }
    if (key === 'courts') {
      if (E.live(S).some((g) => g.court > value)) return dialog('That court is in use', `<p>Finish or cancel the game on Court ${st.courts} first.</p>`, [{ label: 'OK' }]);
      return confirmBox(`Change to ${plural(value, 'court')}?`, REMIX_NOTES, 'Change and redraw', () => { apply(); E.remix(S); commit('Upcoming games redrawn'); });
    }
    if (key === 'games') {
      const change = value - st.games;
      confirmBox(`Change to ${plural(value, 'game')} per player?`, [...REMIX_NOTES, change < 0 ? 'Anyone who has already played more than that keeps those results, so they may have played more games than others.' : 'The tournament will take longer.'], 'Change and redraw', () => {
        S.players.forEach((p) => { p.target = Math.max(1, E.countedGames(S, p.id), p.target + change); });
        apply(); E.remix(S); commit('Upcoming games redrawn');
      });
    }
  }
  function resetTo(keep) {
    try { localStorage.setItem(BACKUP, JSON.stringify(S)); } catch (e) { /* the main save already warns */ }
    const names = keep ? S.players.map((p) => p.name) : [];
    S = E.newState(S.settings);
    names.forEach((n) => E.addPlayer(S, n));
    view = 'play'; $('dlg').close(); commit(keep ? 'Reset. Your players are still here.' : 'Everything was erased.');
  }
  function resultsText() {
    const rows = E.standings(S).filter((r) => r.played), medal = { 1: '🥇', 2: '🥈', 3: '🥉' };
    return [T().title + ' results', '', ...rows.filter((r) => r.rank <= 3).map((r) => `${medal[r.rank]} ${r.name}: ${E.explain(rows, r)}`), '', ...rows.filter((r) => r.rank > 3).map((r) => `${r.rank}. ${r.name}: ${r.wins} won, ${r.points} points`)].join('\n').trim();
  }
  async function copy() {
    const text = resultsText();
    try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into your group chat.'); }
    catch (e) {
      dialog('Copy these results', '<textarea id="ct" rows="10" style="width:100%;font:inherit" readonly></textarea>', [{ label: 'Done' }], () => { $('ct').value = text; $('ct').select(); });
    }
  }
  const shareNote = (n, people) => `They’ll play about ${plural(n, 'game')}${people > 1 ? ' each' : ''}, based on how much is left. Standings go by total wins, so catching up is harder.`;

  const ACT = {
    view: (d) => { view = d.v; nameError = ''; render(); window.scrollTo(0, 0); },
    step: (d) => changeSetting(d.key, +d.v),
    choose: (d) => changeSetting(d.key, d.key === 'gifts' ? d.v === 'true' : d.v),
    drop: (d) => { S.players = S.players.filter((p) => p.id !== +d.id); nameError = ''; commit(); },
    rename: (d) => {
      const p = E.byId(S, +d.id);
      dialog('Edit name', `<input type="text" id="rn" aria-label="Name" value="${esc(p.name)}"><p class="err" id="rerr"></p>`, [{ label: 'Go back' }, {
        label: 'Save', main: true, submit: true, fn: () => {
          const n = E.cleanName($('rn').value);
          if (!n) { $('rerr').textContent = 'Enter a name.'; return false; }
          if (S.players.some((x) => x.id !== p.id && x.name.toLowerCase() === n.toLowerCase())) { $('rerr').textContent = n + ' is already on the list.'; return false; }
          p.name = n; commit();
        },
      }], () => $('rn').select());
    },
    start: () => { E.start(S); view = 'play'; nameError = ''; commit('Teams are drawn. Have fun!'); window.scrollTo(0, 0); },
    restore: () => confirmBox('Bring back the last tournament?', ['The players and settings on this screen are replaced.', 'All its games and scores return as they were before the reset.'], 'Bring it back', () => { S = load(BACKUP); localStorage.removeItem(BACKUP); commit('Tournament restored'); }),
    begin: (d) => { if (!E.startGame(S, +d.id, +d.court)) toast('That game can’t start yet.'); commit(); },
    score: (d) => scoreDialog(findGame(+d.id)),
    hit: (d) => hitDialog(findGame(+d.id)),
    cancel: (d) => { const g = findGame(+d.id); confirmBox(`Cancel the game on Court ${g.court}?`, ['It goes back to the upcoming list to be played later.', `Any score so far${E.giftsOn(S) ? ' and any body bags recorded in it are' : ' is'} lost.`], 'Cancel game', () => { E.cancelGame(S, g.id); commit('Game moved back to upcoming'); }); },
    shuffle: () => confirmBox('Reshuffle upcoming games?', REMIX_NOTES, 'Reshuffle', () => { E.remix(S); commit('Upcoming games redrawn'); }),
    leave: (d) => {
      const p = E.byId(S, +d.id), g = E.live(S).find((x) => E.playersIn(x).includes(p.id));
      if (g) return dialog(`${p.name} is on Court ${g.court}`, '<p>Enter that game’s score or cancel it first. Then you can mark them as leaving.</p>', [{ label: 'OK' }]);
      const items = [`${p.name} gets no more games, but keeps their results and stays in the standings.`, ...REMIX_NOTES];
      if (E.active(S).length - 1 < E.perGame(S)) items.push('There won’t be enough players left for another game, so play stops unless someone joins.');
      confirmBox(`Is ${p.name} leaving?`, items, 'Remove from games', () => { p.active = false; E.remix(S); commit(`${p.name} is out of upcoming games`); });
    },
    return: (d) => {
      const p = E.byId(S, +d.id), n = Math.min(E.lateTarget(S), Math.max(1, S.settings.games - E.countedGames(S, p.id)));
      confirmBox(`Bring ${p.name} back?`, [shareNote(n), 'Their earlier results still count.', ...REMIX_NOTES], 'Bring back', () => { p.active = true; p.target = E.countedGames(S, p.id) + n; E.remix(S); commit(`${p.name} is back in`); });
    },
    end: () => confirmBox('End the tournament now?', [`${plural(E.upcoming(S).length, 'upcoming game')} won’t be played.`, ...(E.live(S).length ? [`${plural(E.live(S).length, 'game')} on court won’t count unless you enter the score first.`] : []), 'Winners are decided from finished games only, even if some people played fewer.', 'You can choose “Keep playing” afterward to undo this.'], 'End tournament', () => { S.phase = 'ended'; view = 'play'; commit(); }),
    resume: () => { S.phase = 'play'; commit('Back to it'); },
    reset: () => dialog('Reset the tournament?', points(['Every game, score and standing is cleared.', '“Keep players” leaves the names and settings, ready for a new draw.', '“Erase everything” clears the names too.', 'Until your next reset, you can bring this tournament back from the setup screen.']), [{ label: 'Go back' }, { label: 'Keep players', main: true, fn: () => resetTo(true) }, { label: 'Erase everything', main: true, fn: () => resetTo(false) }]),
    copy,
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) ACT[b.dataset.act](b.dataset); });
  document.addEventListener('submit', (e) => {
    if (e.target.id === 'addform') {
      e.preventDefault();
      const { names, errors } = E.splitNames(S, $('newname').value);
      names.forEach((n) => E.addPlayer(S, n));
      nameError = errors.join(' '); commit(); $('newname').focus();
    }
    if (e.target.id === 'lateform') {
      e.preventDefault();
      const typed = $('newname').value, { names, errors } = E.splitNames(S, typed), target = E.lateTarget(S);
      nameError = errors.join(' '); render(); $('newname').value = typed;
      if (!names.length) return;
      confirmBox(names.length > 1 ? `Add ${names.length} players?` : `Add ${names[0]}?`, [...(names.length > 1 ? [`Joining: ${list(names)}.`] : []), ...errors, shareNote(target, names.length), ...REMIX_NOTES], 'Add and redraw', () => {
        names.forEach((n) => E.addPlayer(S, n, target));
        E.remix(S); commit(`${list(names)} ${names.length > 1 ? 'are' : 'is'} in`);
      });
    }
  });

  // A pasted list with one name per line would otherwise run together in a single-line box.
  document.addEventListener('paste', (e) => {
    if (e.target.id !== 'newname') return;
    const text = e.clipboardData.getData('text');
    if (!/[\r\n]/.test(text)) return;
    e.preventDefault();
    const el = e.target;
    el.setRangeText(text.trim().replace(/\s*[\r\n]+\s*/g, ', '), el.selectionStart, el.selectionEnd, 'end');
  });

  // Lets the hosted copy open without internet. Not needed, or allowed, when opened as a file.
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

  save(); render();
  setInterval(() => { if (S.phase === 'setup' && !$('dlg').open && !($('newname') && $('newname').value)) render(); }, 60000);
})();
