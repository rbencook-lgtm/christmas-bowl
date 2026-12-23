/* Themes change colors, artwork and wording, never the rules. Colors live in css/style.css. */
(function () {
  // Pixel art for the knitted band. Each letter is a stitch color; '.' is background.
  const tree = ['......a......', '.....aaa.....', '....aabaa....', '...aaaaaaa...', '....aaaaa....', '...abaaaba...', '..aaaaaaaaa..', '......c......', '......c......'];
  const flake = ['......d......', '..d...d...d..', '...d.ddd.d...', '....d.d.d....', '.ddddd.ddddd.', '....d.d.d....', '...d.ddd.d...', '..d...d...d..', '......d......'];
  const ball = ['.............', '....eeeee....', '...eefefee...', '..eeeeeeeee..', '..efeefeefe..', '..eeeeeeeee..', '...eefefee...', '....eeeee....', '.............'];
  const burst = ['......a......', '..b...a...b..', '...b..a..b...', '....b...b....', '.aaa..d..aaa.', '....b...b....', '...b..a..b...', '..b...a...b..', '......a......'];
  const glass = ['...ddddddd...', '...dbbbbbd...', '...dbbbbbd...', '....dbbbd....', '.....ddd.....', '......d......', '......d......', '......d......', '....ddddd....'];
  const paddle = ['.....aaa.....', '....aaaaa....', '...aaaaaaa...', '...aaaaaaa...', '...aaaaaaa...', '....aaaaa....', '.....aaa.....', '......c......', '......c......'];

  window.THEMES = {
    christmas: {
      label: 'Christmas', title: 'Christmas Bowl', kicker: 'Dink the halls',
      band: [tree, ball, flake, ball], colors: { a: '#2f8f5b', b: '#e8c15a', c: '#8a5a34', d: '#fbf3e0', e: '#d8f030', f: '#6f7f12', bg: '#a81f2d', edge: '#fbf3e0' },
      rounds: ['Jingle Bowl', 'Mistletoe Bowl', 'Eggnog Bowl', 'Candy Cane Bowl', 'Gingerbread Bowl', 'Reindeer Bowl', 'Nutcracker Bowl', 'Snowflake Bowl', 'Fruitcake Bowl', 'Sugar Plum Bowl', 'Tinsel Bowl', 'Stocking Bowl'],
      finale: 'North Pole Finale', sitting: 'By the fire', sittingNote: 'Sitting out. Cocoa break.',
      gift: 'Gift', gifts: 'Body-bag gifts', gave: 'gave', giftHelp: 'Hit someone with the ball? You give them one of your points.', footer: 'Peace on earth. Mercy at the kitchen line.',
    },
    newyear: {
      label: 'New Year’s', title: 'New Year’s Bowl', kicker: 'Drop shots before the ball drop',
      band: [burst, ball, glass, ball], colors: { a: '#e9bd57', b: '#fff1c9', c: '#e9bd57', d: '#cfd6ff', e: '#d8f030', f: '#6f7f12', bg: '#252a5c', edge: '#e9bd57' },
      rounds: ['Countdown Bowl', 'Confetti Bowl', 'Champagne Bowl', 'Resolution Bowl', 'Party Hat Bowl', 'Noisemaker Bowl', 'Black Tie Bowl', 'Sparkler Bowl', 'Toast Bowl', 'Encore Bowl', 'Glitter Bowl', 'Fresh Start Bowl'],
      finale: 'Midnight Finale', sitting: 'At the bar', sittingNote: 'Sitting out. Top up your glass.',
      gift: 'Party foul', gifts: 'Body-bag gifts', gave: 'gave', giftHelp: 'Hit someone with the ball? Party foul: you give them one of your points.', footer: 'Should old opponents be forgot.',
    },
    neutral: {
      label: 'Neutral', title: 'Pickleball Tournament', kicker: 'Mix, match and play',
      band: [paddle, ball], colors: { a: '#f4f7fa', b: '#f4f7fa', c: '#c9d6e2', d: '#f4f7fa', e: '#d8f030', f: '#6f7f12', bg: '#1c5f8f', edge: '#f4f7fa' },
      rounds: [], finale: 'Final round', sitting: 'Sitting out', sittingNote: 'Back in soon.',
      gift: 'Gift', gifts: 'Body-bag gifts', gave: 'gave', giftHelp: 'Hit someone with the ball? You give them one of your points.', footer: 'Good games, everyone.',
    },
  };

  window.themeBand = function (t) {
    const w = 13 * t.band.length, h = 17;
    let px = '';
    t.band.forEach((art, k) => art.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch !== '.') px += `<rect x="${k * 13 + x + 0.04}" y="${y + 4.04}" width=".92" height=".92" fill="${t.colors[ch]}"/>`;
    })));
    for (let x = 0; x < w; x++) {
      if (x % 2 === 0) px += `<rect x="${x}" y="1" width="1" height="1" fill="${t.colors.edge}"/><rect x="${x}" y="15" width="1" height="1" fill="${t.colors.edge}"/>`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 5}" height="${h * 5}" shape-rendering="crispEdges"><rect width="${w}" height="${h}" fill="${t.colors.bg}"/>${px}</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  };
})();
