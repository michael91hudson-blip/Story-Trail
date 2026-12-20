(function () {
  'use strict';

  var TRAILS = window.STORY_TRAILS || [];

  var LEVELS = {
    seeker: {
      id: 'seeker', name: 'Seeker', verse: 'Matthew 7:7',
      hints: Infinity, time: 0, tries: Infinity, showRef: true,
      blurb: 'Unlimited hints, no timer, unlimited tries. The verse is shown with each question.'
    },
    disciple: {
      id: 'disciple', name: 'Disciple', verse: 'a learner',
      hints: 3, time: 30, tries: 3, showRef: false,
      blurb: '3 hints per question, a 30-second timer, 3 tries. The verse is shown after you answer.'
    },
    scribe: {
      id: 'scribe', name: 'Scribe', verse: 'one who knew the Scriptures',
      hints: 0, time: 15, tries: 1, showRef: false,
      blurb: 'No hints, a 15-second timer, 1 try. The verse is shown after you answer.'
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
  var cur = null; // { trail, level, idx, tries, hints, timeLeft, last, timerId, done }

  function stopTimer() {
    if (cur && cur.timerId) { clearInterval(cur.timerId); cur.timerId = null; }
  }

  /* ---------- screens ---------- */
  function showMenu() {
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
    html += '<div class="credit">Scripture: Berean Standard Bible, public domain.</div>';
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
    var html = '<div class="topbar"><button class="link" id="back">\u2039 Trails</button></div>' +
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
    $('#back').addEventListener('click', showMenu);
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

  function stripHtml(t, marks, nowIdx) {
    var h = '<ol class="strip" aria-label="Story so far">';
    t.stops.forEach(function (stop, i) {
      var m = marks[i];
      if (m) {
        h += '<li class="slot done"><span class="mark-' + m.r + '">' + (m.r === 'c' ? '\u2713' : '\u25CB') + '</span>' + esc(stop.a) + '</li>';
      } else {
        h += '<li class="slot' + (i === nowIdx ? ' now' : '') + '">' + (i + 1) + '</li>';
      }
    });
    return h + '</ol>';
  }

  function startStop(id) {
    stopTimer();
    var t = trailById(id), s = loadState()[id], L = LEVELS[s.level];
    var idx = s.marks.length;
    if (idx >= t.stops.length) { showFinish(id); return; }
    var stop = t.stops[idx];

    cur = {
      trail: t, level: L, idx: idx, stop: stop,
      tries: L.tries, hints: 0, timeLeft: L.time * 1000, last: 0, timerId: null, done: false
    };

    var html = '<div class="topbar"><button class="link" id="back">\u2039 Trails</button>' +
      '<span class="levelname">' + L.name + '</span></div>' +
      stripHtml(t, s.marks, idx) +
      '<p class="stopno">Stop ' + (idx + 1) + ' of ' + t.stops.length + '</p>' +
      '<h2 class="question" id="question">' + esc(stop.q) + '</h2>' +
      (L.showRef ? '<p class="ref">' + esc(stop.ref) + '</p>' : '') +
      (L.time ? '<div class="timer" id="timer"><div class="timer-track"><div class="timer-bar" id="bar"></div></div><span class="timer-secs" id="secs">' + L.time + '</span></div>' : '') +
      '<div class="meta" id="meta"></div>' +
      '<div class="hintline" id="hintline" aria-live="polite"></div>' +
      '<form class="answer-form" id="form" autocomplete="off">' +
      '<input class="answer-input" id="answer" type="text" inputmode="text" enterkeyhint="go" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Your answer" aria-describedby="question" placeholder="Type your answer">' +
      '<button class="primary" type="submit" id="submit">Submit</button></form>' +
      '<div class="actions" id="actions">' +
      (L.hints > 0 ? '<button type="button" id="hintbtn"></button>' : '') +
      '<button type="button" id="reveal">Reveal answer</button></div>' +
      '<div class="feedback" id="feedback" role="status" aria-live="polite"></div>';
    app.innerHTML = html;

    $('#back').addEventListener('click', showMenu);
    $('#form').addEventListener('submit', function (e) { e.preventDefault(); submitAnswer(); });
    $('#reveal').addEventListener('click', function () { finalize('o', 'Revealed.'); });
    if (L.hints > 0) $('#hintbtn').addEventListener('click', giveHint);
    updateMeta();
    updateHintButton();
    if (L.time) startTimer();
    window.scrollTo(0, 0);
    try { $('#answer').focus(); } catch (e) { /* ignore */ }
  }

  /* ---------- hints ---------- */
  function hintCap() {
    var len = cur.stop.a.length;
    return Math.min(cur.level.hints, len); // never reveals every letter
  }
  function updateHintButton() {
    var b = $('#hintbtn'); if (!b) return;
    var cap = hintCap();
    if (cur.level.hints === Infinity) {
      b.textContent = 'Hint';
    } else {
      b.textContent = 'Hint (' + Math.max(0, cap - cur.hints) + ' left)';
    }
    b.disabled = cur.done || cur.hints >= cap;
  }
  function giveHint() {
    if (!cur || cur.done || cur.hints >= hintCap()) return;
    cur.hints++;
    var ans = cur.stop.a.toUpperCase();
    var shown = Math.min(cur.hints - 1, ans.length - 1);
    var cells = [];
    for (var i = 0; i < ans.length; i++) cells.push(i < shown ? ans[i] : '_');
    $('#hintline').innerHTML = esc(cells.join(' ')) + ' <small>' + ans.length + ' letters</small>';
    updateHintButton();
    try { $('#answer').focus(); } catch (e) { /* ignore */ }
  }

  /* ---------- timer ---------- */
  function startTimer() {
    stopTimer();
    var L = cur.level;
    cur.timeLeft = L.time * 1000;
    cur.last = performance.now();
    paintTimer();
    cur.timerId = setInterval(tick, 100);
  }
  function tick() {
    if (!cur || cur.done) return;
    var now = performance.now();
    var delta = now - cur.last;
    cur.last = now;
    if (document.hidden) return;           // paused while the app is away
    if (delta > 500) delta = 500;          // never count a long gap
    cur.timeLeft -= delta;
    if (cur.timeLeft <= 0) { cur.timeLeft = 0; paintTimer(); onTimeout(); return; }
    paintTimer();
  }
  function paintTimer() {
    var bar = $('#bar'), secs = $('#secs'), box = $('#timer');
    if (!bar || !cur) return;
    var total = cur.level.time * 1000;
    bar.style.width = Math.max(0, (cur.timeLeft / total) * 100) + '%';
    var s = Math.ceil(cur.timeLeft / 1000);
    secs.textContent = s;
    if (box) box.classList.toggle('low', s <= 5);
  }
  document.addEventListener('visibilitychange', function () {
    if (cur && !document.hidden) cur.last = performance.now();
  });

  function onTimeout() {
    if (!cur || cur.done) return;
    cur.tries--;
    if (cur.tries <= 0) { finalize('o', 'Time\u2019s up.'); return; }
    note('Time\u2019s up. ' + triesText());
    startTimer();
  }

  /* ---------- answering ---------- */
  function triesText() {
    if (cur.tries === Infinity) return '';
    return cur.tries + (cur.tries === 1 ? ' try left.' : ' tries left.');
  }
  function updateMeta() {
    var m = $('#meta'); if (!m || !cur) return;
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
    if (!cur || cur.done) return;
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
    if (cur.level.time) startTimer();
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
    var body = kind === 'c'
      ? ''
      : '<div class="fb-line">The answer: <strong>' + esc(stop.a) + '</strong></div>';
    fb.innerHTML = '<div class="fb-head">' + esc(head) + '</div>' + body +
      '<div class="fb-ref">' + esc(stop.ref) + '</div>' +
      '<button class="primary fb-next" id="next">' + (last ? 'Finish trail' : 'Next stop') + '</button>';
    $('#next').addEventListener('click', function () { if (last) showFinish(t.id); else startStop(t.id); });
    $('#next').focus();

    var input = $('#answer'); if (input) input.disabled = true;
    var sb = $('#submit'); if (sb) sb.disabled = true;
    var rv = $('#reveal'); if (rv) rv.disabled = true;
    var hb = $('#hintbtn'); if (hb) hb.disabled = true;
    var meta = $('#meta'); if (meta) meta.textContent = '';
    var strip = $('.strip');
    if (strip) strip.outerHTML = stripHtml(t, st[t.id].marks, -1);
  }

  /* ---------- finish ---------- */
  function showFinish(id) {
    stopTimer(); cur = null;
    var t = trailById(id), s = loadState()[id];
    var n = counts(s.marks);
    var L = LEVELS[s.level];
    var html = '<div class="topbar"><button class="link" id="back">\u2039 Trails</button><span class="levelname">' + L.name + '</span></div>' +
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
    $('#back').addEventListener('click', showMenu);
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
  window.__ST = { canon: canon, matches: matches, LEVELS: LEVELS };
  showMenu();

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline support is optional */ });
    });
  }
})();
