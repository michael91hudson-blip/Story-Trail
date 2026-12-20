// Compares trails.js with "Story Trail Master List.md". Usage: node tools/check-master-list.js
// Exits 1 and lists every difference if they disagree.
var fs = require('fs'), path = require('path'), vm = require('vm');
var root = path.join(__dirname, '..');
var ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'trails.js'), 'utf8'), ctx);
var trails = ctx.window.STORY_TRAILS;
var md = fs.readFileSync(path.join(root, 'Story Trail Master List.md'), 'utf8').split(/\r?\n/);

var problems = [], listed = {}, cur = null;
md.forEach(function (line) {
  var m = /^Trail id: (\S+)/.exec(line);
  if (m) { cur = m[1]; listed[cur] = []; return; }
  m = /^\| (\d+) \|(.*)\|\s*$/.exec(line);
  if (m && cur) {
    // columns after the number: Stop name | Question | BSB answer | Also accepted | Wrong choices | Reference
    var parts = line.replace(/^\|\s*\d+\s*\|\s*/, '').replace(/\s*\|\s*$/, '').split(' | ');
    listed[cur].push({ n: +m[1], name: parts[0], q: parts[1], a: parts[2], alt: parts[3] ? parts[3].split('; ') : [], wrong: parts[4] ? parts[4].split('; ') : [], ref: parts[5] });
  }
});

function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
trails.forEach(function (t) {
  var rows = listed[t.id];
  if (!rows) { problems.push('Trail ' + t.id + ' missing from master list'); return; }
  if (rows.length !== t.stops.length) problems.push(t.id + ': ' + rows.length + ' rows in master list, ' + t.stops.length + ' stops in trails.js');
  t.stops.forEach(function (s, i) {
    var r = rows[i], where = t.id + ' stop ' + (i + 1);
    if (!r) return;
    ['name', 'q', 'a', 'ref'].forEach(function (k) { if (r[k] !== s[k]) problems.push(where + ' ' + k + ': master "' + r[k] + '" vs trails.js "' + s[k] + '"'); });
    if (!same(r.alt, s.alt)) problems.push(where + ' alt: master ' + JSON.stringify(r.alt) + ' vs trails.js ' + JSON.stringify(s.alt));
    if (!same(r.wrong, s.wrong)) problems.push(where + ' wrong: master ' + JSON.stringify(r.wrong) + ' vs trails.js ' + JSON.stringify(s.wrong));
    if (!s.name) problems.push(where + ' has no stop name');
    if (!s.wrong || s.wrong.length !== 3) problems.push(where + ' needs exactly 3 wrong choices');
    var seen = {}; seen[s.a.toLowerCase()] = 1;
    (s.wrong || []).forEach(function (w) {
      var k = w.toLowerCase();
      if (seen[k]) problems.push(where + ' duplicate choice ' + w);
      seen[k] = 1;
      if ([s.a].concat(s.alt).some(function (x) { return x.toLowerCase() === k; })) problems.push(where + ' wrong choice equals an accepted answer: ' + w);
    });
  });
});
Object.keys(listed).forEach(function (id) { if (!trails.some(function (t) { return t.id === id; })) problems.push('Master list has extra trail ' + id); });

var stops = trails.reduce(function (n, t) { return n + t.stops.length; }, 0);
if (problems.length) { console.log('DIFFERENCES (' + problems.length + '):\n' + problems.join('\n')); process.exit(1); }
console.log('OK: trails.js matches the master list (' + trails.length + ' trails, ' + stops + ' stops, ' + stops * 3 + ' wrong choices).');
