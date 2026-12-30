const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f));

test('offline copy lists every app file and has an up-to-date version', () => {
  const sw = read('sw.js').toString();
  const files = [...sw.match(/FILES = \[(.*?)\]/s)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './');
  const used = [...read('index.html').toString().matchAll(/(?:src|href)="([^":]+)"/g)].map((m) => m[1]);
  used.forEach((f) => assert.ok(files.includes(f), f + ' is missing from FILES in sw.js'));
  const hash = crypto.createHash('sha256');
  files.forEach((f) => hash.update(read(f)));
  const want = hash.digest('hex').slice(0, 10);
  assert.equal(sw.match(/VERSION = '([^']*)'/)[1], want, `App files changed. Set VERSION in sw.js to '${want}'`);
});
