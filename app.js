(function () {
  'use strict';

  var TRAILS = window.STORY_TRAILS || [];

  var VERSION = '1.2';
  var VERSION_DATE = 'December 20, 2026';

  // mode 'choice': four buttons. mode 'type': typed answer. look = seconds to look the answer up,
  // type = seconds to type it. hints = how many of the three hints are allowed.
  var LEVELS = {
    seeker: {
      id: 'seeker', name: 'Seeker', verse: 'Matthew 7:7', mode: 'choice',
      hints: 0, look: 0, type: 0, tries: Infinity, showRef: true,
      blurb: 'Pick from four choices. The verse is shown with each question. No timer, unlimited tries.'
    },
    disciple: {
      id: 'disciple', name: 'Disciple', verse: 'a learner', mode: 'type',
      hints: 3, look: 60, type: 25, tries: 3, showRef: false,
      blurb: 'Type your answer. 60 seconds to look it up, then 25 to type. 3 hints, 3 tries. The verse is shown after you answer.'
    },
    scribe: {
      id: 'scribe', name: 'Scribe', verse: 'one who knew the Scriptures', mode: 'type',
      hints: 0, look: 30, type: 15, tries: 1, showRef: false,
      blurb: 'Type your answer. 30 seconds to look it up, then 15 to type. No hints, 1 try. The verse is shown after you answer.'
    }
  };
  var LEVEL_ORDER = ['seeker', 'disciple', 'scribe'];

  /* ---------- saving ---------- */
  var KEY = 'storytrail_v1';
  var memState = null;

  function loadState() {
    try {
      var s = window.localStorage.getItem(KEY);
      if (s) { var o = JSON.parse(s); if (o && typeof o === 'object') return o; }
    } catch (e) { /* storage unavailable */ }
    return memState || {};
  }
  function saveState(st) {
    memState = st;
    try { window.localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* ignore */ }
  }

  // Small one-time flags (How to Play seen, last version seen), kept apart from game progress.
  var memFlags = {};
  function getFlag(name) {
    try { var v = window.localStorage.getItem('storytrail_' + name); if (v !== null) return v; } catch (e) { /* ignore */ }
    return memFlags[name] || '';
  }
  function setFlag(name, val) {
    memFlags[name] = val;
    try { window.localStorage.setItem('storytrail_' + name, val); } catch (e) { /* ignore */ }
  }

  /* ---------- text shown on the How to Play and What's New screens ---------- */
  var HOWTO = [
    ['What this is', 'Each trail walks through a Bible story one question at a time. Answers use the Berean Standard Bible (BSB). A \u2713 means you got a stop, and a \u25CB means it is still open.'],
    ['Seeker', 'Four choices, with the verse shown. Pick one. A wrong pick fades out and you can pick again. No timer, no hints, unlimited tries.'],
    ['Disciple', 'Type your answer. The verse stays hidden until you answer. You get 3 tries and 3 hints (letter count, first letter, then scrambled letters). First you get 60 seconds to look the answer up in your Bible or a Bible app, then 25 seconds to type it.'],
    ['Scribe', 'Type your answer with no hints and 1 try. You get 30 seconds to look it up, then 15 seconds to type it.'],
    ['The two clocks', 'The look-up clock keeps running if you leave the game to open a Bible app, so check how much time is left when you come back. The typing clock pauses while you are away.'],
    ['Ready button', 'Tap Ready when you have found the answer. It skips the rest of the look-up time and starts the typing clock.'],
    ['Reveal answer', 'On every level you can tap Reveal answer. That stop gets a \u25CB and the story moves on.'],
    ['Getting around', 'The Home button is on every screen. You can open How to Play again from the bottom of the main menu.']
  ];
  // Each note belongs to the version that introduced it. A player sees only the notes newer than the version they last saw.
  var WHATS_NEW = [
    { v: '1.1', t: 'Seeker now gives you four choices, with the verse shown. A wrong pick fades out.' },
    { v: '1.1', t: 'Disciple and Scribe now give you look-up time before the typing time, with a Ready button to skip ahead. Disciple: 60 seconds to look up and 25 to type. Scribe: 30 and 15.' },
    { v: '1.1', t: 'The look-up clock keeps running if you leave the game for a Bible app. The typing clock pauses.' },
    { v: '1.1', t: 'Disciple hints are now letter count, first letter, then scrambled letters. Scribe has no hints.' },
    { v: '1.1', t: 'New livelier colors: midnight blue, gold, teal and coral.' },
    { v: '1.1', t: 'A How to Play screen shows the first time you open the game, and you can open it again from the main menu.' },
    { v: '1.1', t: 'A Home button is on every screen. The version and date are at the bottom of the main menu.' },
    { v: '1.1', t: 'Noah\u2019s rain question now also accepts \u201Cforty days\u201D and \u201C40 days\u201D.' },
    { v: '1.1', t: 'Your saved \u2713 and \u25CB marks are kept. A stop you were in the middle of starts over.' },
    { v: '1.2', t: 'A winding trail map shows where you are on each trail. When you finish a stop, the marker walks to the next dot.' },
    { v: '1.2', t: 'Every stop now has a name, shown when you arrive.' }
  ];

  /* ---------- answer matching ---------- */
  var ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  var TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

  function numWord(n) {
    if (n < 20) return ONES[n];
    var t = Math.floor(n / 10), o = n % 10;
    return TENS[t] + (o ? ' ' + ONES[o] : '');
  }

  // Lowercase, drop punctuation, drop "a" "an" "the", turn digits into number words.
  function canon(s) {
    var t = String(s == null ? '' : s).toLowerCase()
      .replace(/['\u2019]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    if (!t) return '';
    var out = [];
    t.split(' ').forEach(function (w) {
      if (!w || w === 'a' || w === 'an' || w === 'the') return;
      if (/^\d+$/.test(w) && w.length <= 2) { out.push(numWord(parseInt(w, 10))); return; }
      out.push(w);
    });
    return out.join(' ');
  }

  // True when a and b differ by at most one letter (one wrong, missing or extra letter).
  function withinOne(a, b) {
    if (a === b) return true;
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    var i = 0, j = 0, edits = 0;
    while (i < la && j < lb) {
      if (a[i] === b[j]) { i++; j++; continue; }
      edits++;
      if (edits > 1) return false;
      if (la === lb) { i++; j++; }
      else if (la > lb) { i++; }
      else { j++; }
    }
    edits += (la - i) + (lb - j);
    return edits <= 1;
  }

  function matches(input, stop) {
    var c = canon(input);
    if (!c) return false;
    var variants = [stop.a].concat(stop.alt || []).map(canon).filter(Boolean);
    var k;
    for (k = 0; k < variants.length; k++) {
      if (c === variants[k]) return true;
    }
    for (k = 0; k < variants.length; k++) {
      // One wrong letter is allowed only for answers of 7 or more letters.
      if (variants[k].length >= 7 && withinOne(c, variants[k])) return true;
    }
    return false;
  }

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function trailById(id) { for (var i = 0; i < TRAILS.length; i++) if (TRAILS[i].id === id) return TRAILS[i]; return null; }
  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function counts(marks) {
    var c = 0, o = 0;
    (marks || []).forEach(function (m) { if (m.r === 'c') c++; else o++; });
    return { c: c, o: o };
  }

  var app = document.getElementById('app');
  var modal = document.getElementById('modal');

  /* ---------- game state for the current question ---------- */
  // cur = { trail, level, idx, stop, phase: 'choice' | 'look' | 'type', tries, hints, lookEnd, timeLeft, last, timerId, done }
  var cur = null;
  var pendingReload = false;   // a new version is ready; reload once the player is on the menu
  var pendingWhatsNew = false; // show What's New after How to Play / on the way to the menu
  var whatsNewSince = '';      // the version the player last saw

  var arrivalTimer = null, walkFrame = null; // the between-stops screen
  function stopTimer() {
    if (cur && cur.timerId) { clearInterval(cur.timerId); cur.timerId = null; }
    if (arrivalTimer) { clearTimeout(arrivalTimer); arrivalTimer = null; }
    if (walkFrame) { cancelAnimationFrame(walkFrame); walkFrame = null; }
  }
  function versionNewer(a, b) { // true when version a is newer than b ('' counts as oldest)
    var x = String(a).split('.'), y = String(b || '0').split('.'), i, d;
    for (i = 0; i < Math.max(x.length, y.length); i++) {
      d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0);
      if (d) return d > 0;
    }
    return false;
  }
  function shuffle(arr) {
    var a = arr.slice(), i, j, t;
    for (i = a.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function homeBtn() { return '<button class="link home" id="home-btn">\u2302 Home</button>'; }
  function wireHome() { var h = $('#home-btn'); if (h) h.addEventListener('click', showMenu); }

  /* ---------- screens ---------- */
  function showMenu() {
    if (pendingReload) { location.reload(); return; }
    stopTimer(); cur = null;
    var st = loadState();
    var html = '<div class="eyebrow">Altar2Jesus Presents</div><h1 class="title">Story Trail</h1>';
    TRAILS.forEach(function (t, i) {
      var s = st[t.id];
      var status, started = !!(s && s.level);
      if (!started) {
        status = '<div class="trail-status unplayed">Not started</div>';
      } else {
        var n = counts(s.marks);
        var done = s.marks.length >= t.stops.length;
        status = '<div class="trail-status">' + (done ? 'Finished' : 'Stop ' + (s.marks.length + 1) + ' of ' + t.stops.length) +
          ' &nbsp;\u2713 ' + n.c + ' &nbsp;\u25CB ' + n.o + '</div>';
      }
      html += '<div class="trail-card">' +
        '<button class="trail-open" data-trail="' + esc(t.id) + '">' +
        '<div class="trail-num">Trail ' + (i + 1) + ' \u00B7 ' + t.stops.length + ' stops</div>' +
        '<div class="trail-name">' + esc(t.name) + '</div>' +
        '<div class="trail-range">' + esc(t.range) + '</div>' + status +
        '</button>' +
        (started ? '<div class="restart-row"><button class="link" data-restart="' + esc(t.id) + '">Restart trail</button></div>' : '') +
        '</div>';
    });
    html += '<div class="menu-links"><button class="link" id="howto-link">How to Play</button></div>' +
      '<div class="credit">Scripture: Berean Standard Bible, public domain.</div>' +
      '<div class="version" id="version">Version ' + esc(VERSION) + ' \u00B7 ' + esc(VERSION_DATE) + '</div>';
    app.innerHTML = html;

    app.querySelectorAll('[data-trail]').forEach(function (b) {
      b.addEventListener('click', function () { openTrail(b.getAttribute('data-trail')); });
    });
    app.querySelectorAll('[data-restart]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-restart');
        confirmRestart(id, showMenu);
      });
    });
    $('#howto-link').addEventListener('click', function () { showHowTo(false); });
    window.scrollTo(0, 0);
  }

  /* ---------- How to Play and What's New ---------- */
  function showHowTo(first) {
    stopTimer(); cur = null;
    var html = '<div class="topbar">' + homeBtn() + '</div><h2 class="title" style="font-size:1.8rem;margin-bottom:14px">How to Play</h2><div class="info-card">';
    HOWTO.forEach(function (row) {
      html += '<h3 class="info-h">' + esc(row[0]) + '</h3><p class="info-p">' + esc(row[1]) + '</p>';
    });
    html += '</div><button class="primary wide" id="howto-done">' + (first ? 'I\u2019ve read this' : 'Back') + '</button>';
    app.innerHTML = html;
    function done() {
      if (first) {
        setFlag('howto_ok', '1');
        if (pendingWhatsNew) { showWhatsNew(); return; }
      }
      showMenu();
    }
    $('#howto-done').addEventListener('click', done);
    $('#home-btn').addEventListener('click', done);
    window.scrollTo(0, 0);
  }

  function showWhatsNew() {
    stopTimer(); cur = null;
    var html = '<div class="topbar">' + homeBtn() + '</div><h2 class="title" style="font-size:1.8rem;margin-bottom:4px">What\u2019s New</h2>' +
      '<p class="picker-intro" style="text-align:center">Version ' + esc(VERSION) + ' \u00B7 ' + esc(VERSION_DATE) + '</p><div class="info-card"><ul class="info-list">';
    WHATS_NEW.forEach(function (n) { if (versionNewer(n.v, whatsNewSince)) html += '<li>' + esc(n.t) + '</li>'; });
    html += '</ul></div><button class="primary wide" id="new-done">Got it</button>';
    app.innerHTML = html;
    function done() { setFlag('seen_version', VERSION); pendingWhatsNew = false; showMenu(); }
    $('#new-done').addEventListener('click', done);
    $('#home-btn').addEventListener('click', done);
    window.scrollTo(0, 0);
  }

  function openTrail(id) {
    var t = trailById(id); if (!t) return;
    var s = loadState()[id];
    if (!s || !s.level) { showPicker(id); return; }
    if (s.marks.length >= t.stops.length) { showFinish(id); return; }
    startStop(id);
  }

  function showPicker(id) {
    stopTimer(); cur = null;
    var t = trailById(id);
    var html = '<div class="topbar">' + homeBtn() + '</div>' +
      '<h2 class="title" style="font-size:1.7rem;margin-bottom:6px">' + esc(t.name) + '</h2>' +
      '<p class="picker-intro" style="text-align:center">' + esc(t.range) + ' \u00B7 ' + t.stops.length + ' stops. Choose your level.</p>';
    LEVEL_ORDER.forEach(function (lid) {
      var L = LEVELS[lid];
      html += '<button class="level-card" data-level="' + lid + '">' +
        '<span class="level-name">' + L.name + '</span>' +
        '<span class="level-verse">' + esc(L.verse) + '</span>' +
        '<span class="level-blurb">' + esc(L.blurb) + '</span></button>';
    });
    app.innerHTML = html;
    wireHome();
    app.querySelectorAll('[data-level]').forEach(function (b) {
      b.addEventListener('click', function () {
        var st = loadState();
        st[id] = { level: b.getAttribute('data-level'), marks: [] };
        saveState(st);
        startStop(id);
      });
    });
    window.scrollTo(0, 0);
  }

  /* ---------- trail map ---------- */
  // One dot per stop along a winding path. Done dots keep \u2713 or \u25CB; the marker sits at markerIdx.
  function mapPoints(n) {
    var pts = [], i;
    for (i = 0; i < n; i++) pts.push({ x: 24 + i * (272 / Math.max(1, n - 1)), y: Math.round(58 + 30 * Math.sin(i * 1.25 + 0.4)) });
    return pts;
  }
  function mapHtml(t, marks, markerIdx, reachedIdx, nowIdx) {
    var pts = mapPoints(t.stops.length), h, i;
    h = '<svg class="trailmap" id="trailmap" viewBox="0 0 320 120" role="img" aria-label="Trail map, stop ' + (Math.min(markerIdx, t.stops.length - 1) + 1) + ' of ' + t.stops.length + '">';
    for (i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i], mx = (a.x + b.x) / 2;
      h += '<path id="seg-' + i + '" class="seg' + (i <= reachedIdx ? ' reached' : '') + '" d="M' + a.x + ' ' + a.y + ' C' + mx + ' ' + a.y + ' ' + mx + ' ' + b.y + ' ' + b.x + ' ' + b.y + '"/>';
    }
    t.stops.forEach(function (stop, k) {
      var m = marks[k], cls = m ? (m.r === 'c' ? 'dot done-c' : 'dot done-o') : (k === nowIdx ? 'dot now' : 'dot');
      var label = m ? (m.r === 'c' ? '\u2713' : '\u25CB') : String(k + 1);
      h += '<g class="' + cls + '"><circle cx="' + pts[k].x + '" cy="' + pts[k].y + '" r="13"/>' +
        '<text x="' + pts[k].x + '" y="' + (pts[k].y + 4.5) + '" text-anchor="middle">' + label + '</text></g>';
    });
    var mp = pts[Math.max(0, Math.min(markerIdx, pts.length - 1))];
    h += '<g id="marker" class="marker" transform="translate(' + mp.x + ' ' + mp.y + ')"><circle cx="0" cy="-27" r="7"/><path d="M-4.5 -22 L0 -14 L4.5 -22 Z"/></g></svg>';
    return h;
  }
  function pointOnSeg(i, frac) {
    var seg = document.getElementById('seg-' + i), p = seg.getPointAtLength(seg.getTotalLength() * frac);
    return p;
  }

  /* ---------- between stops: the marker walks to the next dot, then the stop name ---------- */
  function showArrival(id) {
    stopTimer(); cur = null;
    var t = trailById(id), s = loadState()[id];
    var idx = s.marks.length;
    if (idx >= t.stops.length) { showFinish(id); return; }
    if (idx === 0) { startStop(id); return; }
    var stop = t.stops[idx];
    app.innerHTML = '<div class="topbar">' + homeBtn() + '<span class="levelname">' + LEVELS[s.level].name + '</span></div>' +
      '<div class="arrival">' + mapHtml(t, s.marks, idx - 1, idx - 1, idx) +
      '<p class="stopno">Stop ' + (idx + 1) + ' of ' + t.stops.length + '</p>' +
      '<h2 class="stopname-big" id="arrname">' + esc(stop.name || '') + '</h2>' +
      '<button class="primary wide" id="arrgo">Continue</button></div>';
    wireHome();
    $('#arrgo').addEventListener('click', function () { startStop(id); });
    window.scrollTo(0, 0);

    var marker = $('#marker'), name = $('#arrname'), pts = mapPoints(t.stops.length);
    function arrived() {
      var seg = document.getElementById('seg-' + idx); if (seg) seg.classList.add('reached');
      marker.setAttribute('transform', 'translate(' + pts[idx].x + ' ' + pts[idx].y + ')');
      name.classList.add('show');
      arrivalTimer = setTimeout(function () { startStop(id); }, reducedMotion() ? 1500 : 1800);
    }
    if (reducedMotion()) { arrived(); return; }
    var t0 = null, dur = 1100;
    function step(now) {
      if (t0 === null) t0 = now;
      var f = Math.min(1, (now - t0) / dur), p = pointOnSeg(idx, f);
      marker.setAttribute('transform', 'translate(' + p.x + ' ' + p.y + ')');
      if (f < 1) walkFrame = requestAnimationFrame(step); else { walkFrame = null; arrived(); }
    }
    walkFrame = requestAnimationFrame(step);
  }

  function startStop(id) {
    stopTimer();
    var t = trailById(id), s = loadState()[id], L = LEVELS[s.level] || LEVELS.seeker;
    var idx = s.marks.length;
    if (idx >= t.stops.length) { showFinish(id); return; }
    var stop = t.stops[idx];
    var choice = L.mode === 'choice';

    cur = {
      trail: t, level: L, idx: idx, stop: stop,
      phase: choice ? 'choice' : (L.look ? 'look' : 'type'),
      tries: L.tries, hints: 0, scr: '', lookEnd: 0, timeLeft: 0, last: 0, timerId: null, done: false,
      options: choice ? shuffle([stop.a].concat(stop.wrong || [])) : null
    };

    var html = '<div class="topbar">' + homeBtn() + '<span class="levelname">' + L.name + '</span></div>' +
      mapHtml(t, s.marks, idx, idx, idx) +
      '<p class="stopno">Stop ' + (idx + 1) + ' of ' + t.stops.length + '</p>' +
      (stop.name ? '<h3 class="stopname" id="stopname">' + esc(stop.name) + '</h3>' : '') +
      '<h2 class="question" id="question">' + esc(stop.q) + '</h2>' +
      (L.showRef ? '<p class="ref">' + esc(stop.ref) + '</p>' : '');
    if (choice) {
      html += '<div class="choices" id="choices">';
      cur.options.forEach(function (o, i) {
        html += '<button type="button" class="choice" data-opt="' + i + '">' + esc(o) + '</button>';
      });
      html += '</div><div class="actions" id="actions"><button type="button" id="reveal">Reveal answer</button></div>';
    } else {
      html += '<div class="timer" id="timer"><span class="timer-label" id="tlabel"></span>' +
        '<div class="timer-track"><div class="timer-bar" id="bar"></div></div><span class="timer-secs" id="secs"></span></div>' +
        '<div class="meta" id="meta"></div>' +
        '<div class="ready-row" id="readyrow"><button type="button" class="primary wide" id="ready">Ready</button></div>' +
        '<div class="hintline" id="hintline" aria-live="polite"></div>' +
        '<form class="answer-form" id="form" autocomplete="off">' +
        '<input class="answer-input" id="answer" type="text" inputmode="text" enterkeyhint="go" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Your answer" aria-describedby="question" placeholder="Type your answer">' +
        '<button class="primary" type="submit" id="submit">Submit</button></form>' +
        '<div class="actions" id="actions">' +
        (L.hints > 0 ? '<button type="button" id="hintbtn"></button>' : '') +
        '<button type="button" id="reveal">Reveal answer</button></div>';
    }
    html += '<div class="feedback" id="feedback" role="status" aria-live="polite"></div>';
    app.innerHTML = html;

    wireHome();
    $('#reveal').addEventListener('click', function () { finalize('o', 'Revealed.'); });
    if (choice) {
      app.querySelectorAll('[data-opt]').forEach(function (b) {
        b.addEventListener('click', function () { pickChoice(b); });
      });
    } else {
      $('#form').addEventListener('submit', function (e) { e.preventDefault(); submitAnswer(); });
      $('#ready').addEventListener('click', enterTyping);
      if (L.hints > 0) $('#hintbtn').addEventListener('click', giveHint);
      if (cur.phase === 'look') enterLookup(); else enterTyping();
    }
    window.scrollTo(0, 0);
  }

  /* ---------- Seeker: multiple choice ---------- */
  function pickChoice(btn) {
    if (!cur || cur.done || cur.phase !== 'choice') return;
    var opt = cur.options[parseInt(btn.getAttribute('data-opt'), 10)];
    if (opt === cur.stop.a) {
      btn.classList.add('right');
      finalize('c', 'Correct.', true);
      return;
    }
    btn.classList.add('faded');
    btn.disabled = true;
    btn.setAttribute('aria-label', opt + ' (wrong)');
    var fb = $('#feedback');
    fb.className = 'feedback note';
    fb.innerHTML = '<div class="fb-line">Not quite. Pick another.</div>';
  }

  /* ---------- Disciple and Scribe: look-up time, then typing time ---------- */
  function enterLookup() {
    cur.phase = 'look';
    cur.lookEnd = Date.now() + cur.level.look * 1000;   // real clock, so it keeps counting while the app is away
    $('#form').hidden = true;
    var hb = $('#hintbtn'); if (hb) hb.hidden = true;
    $('#readyrow').hidden = false;
    $('#tlabel').textContent = 'Look it up';
    $('#meta').textContent = 'Find the answer in your Bible or a Bible app, then tap Ready.';
    paintTimer();
    startTicking();
  }
  function enterTyping() {
    if (!cur || cur.done || cur.phase === 'type') return;
    cur.phase = 'type';
    $('#form').hidden = false;
    var hb = $('#hintbtn'); if (hb) hb.hidden = false;
    $('#readyrow').hidden = true;
    $('#tlabel').textContent = 'Type it';
    updateMeta();
    updateHintButton();
    resetTypingClock();
    startTicking();
    try { $('#answer').focus(); } catch (e) { /* ignore */ }
  }
  function resetTypingClock() {
    cur.timeLeft = cur.level.type * 1000;
    cur.last = performance.now();
    paintTimer();
  }
  function startTicking() {
    stopTimer();
    cur.last = performance.now();
    cur.timerId = setInterval(tick, 100);
  }
  function tick() {
    if (!cur || cur.done) return;
    if (cur.phase === 'look') {
      if (Date.now() >= cur.lookEnd) { enterTyping(); return; }
      paintTimer();
      return;
    }
    if (cur.phase !== 'type') return;
    var now = performance.now();
    var delta = now - cur.last;
    cur.last = now;
    if (document.hidden) return;           // typing clock pauses while the app is away
    if (delta > 500) delta = 500;          // never count a long gap
    cur.timeLeft -= delta;
    if (cur.timeLeft <= 0) { cur.timeLeft = 0; paintTimer(); onTimeout(); return; }
    paintTimer();
  }
  function paintTimer() {
    var bar = $('#bar'), secs = $('#secs'), box = $('#timer');
    if (!bar || !cur) return;
    var total, left;
    if (cur.phase === 'look') { total = cur.level.look * 1000; left = Math.max(0, cur.lookEnd - Date.now()); }
    else { total = cur.level.type * 1000; left = Math.max(0, cur.timeLeft); }
    bar.style.width = Math.max(0, (left / total) * 100) + '%';
    var s = Math.ceil(left / 1000);
    secs.textContent = s;
    if (box) { box.classList.toggle('low', s <= 5); box.classList.toggle('lookup', cur.phase === 'look'); }
  }
  document.addEventListener('visibilitychange', function () {
    if (!cur || document.hidden) return;
    cur.last = performance.now();          // typing clock resumes from here
    if (cur.phase === 'look') tick();      // look-up clock already kept running; check it now
  });

  function onTimeout() {
    if (!cur || cur.done) return;
    cur.tries--;
    if (cur.tries <= 0) { finalize('o', 'Time\u2019s up.'); return; }
    note('Time\u2019s up. ' + triesText());
    resetTypingClock();
  }

  /* ---------- hints: letter count, first letter, scrambled letters ---------- */
  function scramble(word) {
    var letters = word.split(''), out = word, n = 0;
    if (new Set(letters).size < 2) return word;
    while (out === word && n++ < 50) out = shuffle(letters).join('');
    return out;
  }
  function hintCap() { return cur.level.hints; }
  function updateHintButton() {
    var b = $('#hintbtn'); if (!b) return;
    var cap = hintCap();
    b.textContent = 'Hint (' + Math.max(0, cap - cur.hints) + ' left)';
    b.disabled = cur.done || cur.hints >= cap;
  }
  function giveHint() {
    if (!cur || cur.done || cur.phase !== 'type' || cur.hints >= hintCap()) return;
    cur.hints++;
    var ans = cur.stop.a.toUpperCase();
    var line;
    if (cur.hints === 1) {
      line = '<div class="hint">' + esc(ans.split('').map(function () { return '_'; }).join(' ')) + ' <small>' + ans.length + ' letters</small></div>';
    } else if (cur.hints === 2) {
      line = '<div class="hint">' + esc(ans[0] + ' ' + ans.slice(1).split('').map(function () { return '_'; }).join(' ')) + ' <small>first letter</small></div>';
    } else {
      if (!cur.scr) cur.scr = scramble(ans);
      line = '<div class="hint">' + esc(cur.scr.split('').join(' ')) + ' <small>scrambled</small></div>';
    }
    $('#hintline').insertAdjacentHTML('beforeend', line);
    updateHintButton();
    try { $('#answer').focus(); } catch (e) { /* ignore */ }
  }

  /* ---------- answering ---------- */
  function triesText() {
    if (cur.tries === Infinity) return '';
    return cur.tries + (cur.tries === 1 ? ' try left.' : ' tries left.');
  }
  function updateMeta() {
    var m = $('#meta'); if (!m || !cur) return;
    if (cur.phase === 'look') return;
    if (cur.level.tries === Infinity) { m.textContent = ''; return; }
    if (cur.level.tries === 1) { m.textContent = 'One try.'; return; }
    m.textContent = 'Tries left: ' + cur.tries;
  }
  function note(msg) {
    var fb = $('#feedback');
    fb.className = 'feedback note';
    fb.innerHTML = '<div class="fb-line">' + esc(msg) + '</div>';
    updateMeta();
  }

  function submitAnswer() {
    if (!cur || cur.done || cur.phase !== 'type') return;
    var input = $('#answer');
    var val = input.value;
    if (!canon(val)) { input.focus(); return; }
    if (matches(val, cur.stop)) {
      var plain = function (s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); };
      var differs = plain(val) !== plain(cur.stop.a);
      finalize('c', differs ? 'Correct. BSB answer: ' + cur.stop.a : 'Correct.', true);
      return;
    }
    cur.tries--;
    if (!reducedMotion()) {
      input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake');
    }
    if (cur.tries <= 0) { finalize('o', 'Not quite. Out of tries.'); return; }
    note('Not quite. ' + triesText());
    input.value = '';
    input.focus();
    resetTypingClock();
  }

  function finalize(kind, msg, correct) {
    if (!cur || cur.done) return;
    cur.done = true;
    stopTimer();
    var t = cur.trail, stop = cur.stop;
    var st = loadState();
    st[t.id].marks.push({ r: kind === 'c' ? 'c' : 'o', l: cur.level.id });
    saveState(st);

    var last = st[t.id].marks.length >= t.stops.length;
    var fb = $('#feedback');
    fb.className = 'feedback ' + (kind === 'c' ? 'good' : 'open');
    var head = kind === 'c' ? '\u2713 ' + msg : '\u25CB ' + msg;
    var showAnswer = kind !== 'c' || cur.level.mode === 'choice';
    var body = showAnswer
      ? '<div class="fb-line">The answer: <strong>' + esc(stop.a) + '</strong></div>'
      : '';
    fb.innerHTML = '<div class="fb-head">' + esc(head) + '</div>' + body +
      '<div class="fb-ref">' + esc(stop.ref) + '</div>' +
      '<button class="primary fb-next" id="next">' + (last ? 'Finish trail' : 'Next stop') + '</button>';
    $('#next').addEventListener('click', function () { if (last) showFinish(t.id); else showArrival(t.id); });
    $('#next').focus();

    var input = $('#answer'); if (input) input.disabled = true;
    var sb = $('#submit'); if (sb) sb.disabled = true;
    var rv = $('#reveal'); if (rv) rv.disabled = true;
    var hb = $('#hintbtn'); if (hb) hb.disabled = true;
    var rd = $('#ready'); if (rd) rd.disabled = true;
    app.querySelectorAll('.choice').forEach(function (b) { b.disabled = true; });
    var meta = $('#meta'); if (meta) meta.textContent = '';
    var map = $('#trailmap');
    if (map) map.outerHTML = mapHtml(t, st[t.id].marks, cur.idx, cur.idx, -1);
  }

  /* ---------- finish ---------- */
  function showFinish(id) {
    stopTimer(); cur = null;
    var t = trailById(id), s = loadState()[id];
    var n = counts(s.marks);
    var L = LEVELS[s.level];
    var html = '<div class="topbar">' + homeBtn() + '<span class="levelname">' + L.name + '</span></div>' +
      '<h2 class="finish-title">' + esc(t.name) + '</h2>' +
      '<p class="finish-sub">Trail complete \u00B7 \u2713 ' + n.c + ' \u00B7 \u25CB ' + n.o + '</p>' +
      '<ol class="finish-list" style="list-style:none">';
    t.stops.forEach(function (stop, i) {
      var m = s.marks[i] || { r: 'o' };
      html += '<li class="finish-row"><span class="fm ' + m.r + '">' + (m.r === 'c' ? '\u2713' : '\u25CB') + '</span>' +
        '<span><span class="fa">' + esc(stop.a) + '</span><br><span class="fr">' + esc(stop.ref) + '</span></span></li>';
    });
    html += '</ol><div class="finish-actions">' +
      '<button id="restart">Restart trail</button>' +
      '<button class="primary" id="home">Back to trails</button></div>';
    app.innerHTML = html;
    wireHome();
    $('#home').addEventListener('click', showMenu);
    $('#restart').addEventListener('click', function () { confirmRestart(id, function () { showPicker(id); }); });
    window.scrollTo(0, 0);
  }

  /* ---------- restart confirm ---------- */
  function confirmRestart(id, after) {
    var t = trailById(id);
    modal.hidden = false;
    modal.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="mt">' +
      '<h3 id="mt">Restart ' + esc(t.name) + '?</h3>' +
      '<p>Your progress on this trail will be cleared.</p>' +
      '<div class="modal-actions"><button id="mno">Cancel</button><button class="primary" id="myes">Restart</button></div></div>';
    $('#mno').focus();
    $('#mno').addEventListener('click', function () { modal.hidden = true; modal.innerHTML = ''; });
    $('#myes').addEventListener('click', function () {
      var st = loadState(); delete st[id]; saveState(st);
      modal.hidden = true; modal.innerHTML = '';
      after();
    });
  }

  /* ---------- start ---------- */
  window.__ST = { canon: canon, matches: matches, LEVELS: LEVELS, VERSION: VERSION };

  // Page and offline-support updates, like the Workout App: reload when a new version takes over,
  // but wait for the menu if the player is in the middle of a stop.
  function busy() { return !!(cur && !cur.done); }
  function onNewVersion() {
    if (busy()) { pendingReload = true; return; }
    location.reload();
  }

  function begin() {
    var hadProgress = Object.keys(loadState()).length > 0;
    var seen = getFlag('seen_version');
    if (seen !== VERSION) {
      if (hadProgress || seen) { pendingWhatsNew = true; whatsNewSince = seen; }   // someone who played before sees the note once
      else setFlag('seen_version', VERSION);             // brand-new player: nothing "new" to report
    }
    if (!getFlag('howto_ok')) showHowTo(true);
    else if (pendingWhatsNew) showWhatsNew();
    else showMenu();
  }
  begin();

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController) onNewVersion();
      hadController = true;
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        document.addEventListener('visibilitychange', function () {
          if (!document.hidden) { try { reg.update(); } catch (e) { /* ignore */ } }
        });
      }).catch(function () { /* offline support is optional */ });
    });
  }
})();
