// Sudoku: makes its own puzzles, each with exactly one answer. Easy and Medium can be solved
// without guessing or advanced tricks; Hard may need more than that.
Pocket.apps.sudoku = (function () {
  var P = Pocket, el = P.el, LEVELS = ['Easy', 'Medium', 'Hard'], GIVENS = [40, 32, 27], ALL = 511;
  var UNITS = [], PEERS = [], i, j;
  for (i = 0; i < 9; i++) {
    var r = [], c = [], b = [];
    for (j = 0; j < 9; j++) { r.push(i * 9 + j); c.push(j * 9 + i); b.push((Math.floor(i / 3) * 3 + Math.floor(j / 3)) * 9 + (i % 3) * 3 + j % 3); }
    UNITS.push(r, c, b);
  }
  for (i = 0; i < 81; i++) PEERS.push([]);
  UNITS.forEach(function (u) { u.forEach(function (a) { u.forEach(function (z) { if (a !== z && PEERS[a].indexOf(z) < 0) PEERS[a].push(z); }); }); });

  /* Puzzle maker. A grid is 81 numbers, 0 for empty. Candidates are bits 0 to 8. */
  function options(g, k) { var m = 0, p = PEERS[k]; for (var n = 0; n < 20; n++) if (g[p[n]]) m |= 1 << (g[p[n]] - 1); return ALL & ~m; }
  function count(m) { var n = 0; while (m) { m &= m - 1; n++; } return n; }
  function digit(m) { var n = 1; while (!(m & 1)) { m >>= 1; n++; } return n; }
  function shuffle(a) { for (var n = a.length - 1; n > 0; n--) { var q = Math.floor(Math.random() * (n + 1)), t = a[n]; a[n] = a[q]; a[q] = t; } return a; }
  // Counts answers, stopping at limit. The grid is left filled in when limit is 1.
  function answers(g, limit) {
    var at = -1, few = 10, opts = 0;
    for (var k = 0; k < 81; k++) if (!g[k]) {
      var m = options(g, k), n = count(m);
      if (!n) return 0;
      if (n < few) { few = n; at = k; opts = m; if (n === 1) break; }
    }
    if (at < 0) return 1;
    var total = 0, tries = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (var t = 0; t < 9; t++) if (opts & (1 << (tries[t] - 1))) {
      g[at] = tries[t]; total += answers(g, limit - total);
      if (total >= limit) { if (limit > 1) g[at] = 0; return total; }
    }
    g[at] = 0;
    return total;
  }
  // True when "only one number fits here" and "only one place for this number" are enough.
  function simple(start) {
    var g = start.slice(), moved = true, left = g.filter(function (v) { return !v; }).length;
    while (left && moved) {
      moved = false;
      for (var k = 0; k < 81; k++) if (!g[k]) { var m = options(g, k); if (!m) return false; if (!(m & (m - 1))) { g[k] = digit(m); left--; moved = true; } }
      for (var u = 0; u < 27; u++) for (var d = 1; d < 10; d++) {
        var spot = -1, n = 0;
        for (var q = 0; q < 9; q++) { var s = UNITS[u][q]; if (g[s] === d) { n = 9; break; } if (!g[s] && options(g, s) & (1 << (d - 1))) { n++; spot = s; } }
        if (n === 1) { g[spot] = d; left--; moved = true; }
      }
    }
    return !left;
  }
  function make(level) {
    var g = [], order = [], left = 81, n;
    for (n = 0; n < 81; n++) { g.push(0); order.push(n); }
    answers(g, 1);
    shuffle(order);
    for (n = 0; n < 81 && left > GIVENS[level]; n++) {
      var k = order[n], was = g[k];
      g[k] = 0;
      if (level < 2 ? simple(g) : answers(g.slice(), 2) === 1) left--; else g[k] = was;
    }
    return g;
  }

  /* Saved game: given and cells are grids, notes holds candidate bits for each cell. */
  function saved() {
    var g = P.load('sudoku.game', null);
    function ok(a, top) { return Array.isArray(a) && a.length === 81 && a.every(function (v) { return typeof v === 'number' && v >= 0 && v <= top; }); }
    return g && LEVELS[g.level] && ok(g.given, 9) && ok(g.cells, 9) && ok(g.notes, ALL) ? g : null;
  }
  function empty(g) { return g.cells.filter(function (v) { return !v; }).length; }
  function note() { var g = saved(); return g && !g.done ? LEVELS[g.level] + ', ' + empty(g) + ' left' : ''; }
  function clock(s) { s = Math.floor(s || 0); return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + s % 60; }

  function open() { var g = saved(); if (g && !g.done) board(g); else menu(); }

  function menu() {
    var g = saved(), best = P.load('sudoku.best', {}), busy = false;
    var list = el('div.card', null, LEVELS.map(function (name, level) {
      return el('button.row.pick9', { onclick: function (e) {
        if (busy) return;
        busy = true; e.currentTarget.lastChild.textContent = 'Making a puzzle…';
        // Let that text show before the work starts.
        setTimeout(function () {
          if (!list.parentNode || !document.body.contains(list)) return;
          var p = make(level), notes = p.map(function () { return 0; });
          g = { level: level, given: p, cells: p.slice(), notes: notes, time: 0, done: false };
          P.save('sudoku.game', g); board(g);
        }, 60);
      } }, el('b', null, name), el('span.sub', null, best[level] ? 'Best ' + clock(best[level]) : ''));
    }));
    P.show(P.page('s-sudoku', 'Sudoku', { back: P.exit }, [
      g && !g.done && el('div.card.next', null, el('div.next-line', null, el('div.grow', null, el('b', null, LEVELS[g.level]), el('span.sub', null, empty(g) + ' left, ' + clock(g.time))),
        el('button.pill.accent', { onclick: function () { board(g); } }, 'Continue'))),
      el('h2', null, 'New puzzle'), list,
      el('p.hint', null, 'Fill every row, column and box with 1 to 9.' + (g && !g.done ? ' A new puzzle replaces the one you started.' : ''))
    ]));
  }

  function board(g) {
    var sel = -1, noting = false, past = [], cells = [], keys = [];
    var time = el('span.sub'), grid = el('div.grid9'), foot = el('div.pad9'), pencil = el('button.notes9', { onclick: function () { noting = !noting; draw(); } });
    function store() { P.save('sudoku.game', g); }
    function clash(k) { return g.cells[k] && PEERS[k].some(function (p) { return g.cells[p] === g.cells[k]; }); }
    function remember() { past.push({ cells: g.cells.slice(), notes: g.notes.slice() }); if (past.length > 200) past.shift(); }
    function put(d) {
      if (g.done) return;
      if (sel < 0) return P.toast('Tap a square first');
      if (g.given[sel]) return;
      if (noting && d) {
        if (g.cells[sel]) return;
        remember(); g.notes[sel] ^= 1 << (d - 1);
      } else {
        if (!d && !g.cells[sel] && !g.notes[sel]) return;
        remember();
        g.cells[sel] = g.cells[sel] === d ? 0 : d; g.notes[sel] = 0;
        if (g.cells[sel]) PEERS[sel].forEach(function (p) { g.notes[p] &= ~(1 << (d - 1)); });
        P.beep(clash(sel) ? 200 : 460, 50, 'triangle');
      }
      if (!empty(g) && !g.cells.some(function (v, k) { return clash(k); })) finish();
      store(); draw();
    }
    function finish() {
      var best = P.load('sudoku.best', {}), t = Math.max(1, Math.floor(g.time));
      g.time = t; g.done = true; sel = -1;
      if (!best[g.level] || t < best[g.level]) { best[g.level] = t; P.save('sudoku.best', best); }
      P.beep(520, 260, 'triangle', 1040);
      ending();
    }
    function undo() {
      var p = past.pop();
      if (g.done || !p) return;
      g.cells = p.cells; g.notes = p.notes; store(); draw();
    }
    function ending() {
      foot.textContent = '';
      if (pencil.parentNode) pencil.parentNode.removeChild(pencil);
      foot.appendChild(el('div.solved9', null, el('b', null, 'Solved in ' + clock(g.time)), el('button.pill.accent', { onclick: menu }, 'New puzzle')));
    }
    function draw() {
      var picked = sel >= 0 ? g.cells[sel] : 0, used = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      cells.forEach(function (c, k) {
        var v = g.cells[k], n = g.notes[k], cls = 'cell9', text = '', said = '';
        used[v]++;
        if (k % 9 === 2 || k % 9 === 5) cls += ' edge-r';
        if (Math.floor(k / 9) === 2 || Math.floor(k / 9) === 5) cls += ' edge-b';
        if (g.given[k]) cls += ' given';
        if (sel >= 0 && PEERS[sel].indexOf(k) >= 0) cls += ' near9';
        if (picked && v === picked) cls += ' same';
        if (clash(k)) cls += ' clash';
        if (k === sel) cls += ' sel9';
        if (v) text = String(v);
        else if (n) {
          cls += ' small9';
          for (var d = 1; d < 10; d++) { if (n & (1 << (d - 1))) { text += d; said += ' ' + d; } else text += '\u2007'; if (d === 3 || d === 6) text += '\n'; else if (d < 9) text += ' '; }
        }
        if (c.className !== cls) c.className = cls;
        if (c.textContent !== text) c.textContent = text;
        c.setAttribute('aria-label', 'Row ' + (Math.floor(k / 9) + 1) + ', column ' + (k % 9 + 1) + ', ' + (v ? v + (g.given[k] ? ', given' : '') + (clash(k) ? ', repeated' : '') : said ? 'notes' + said : 'empty'));
      });
      keys.forEach(function (b, n) { b.className = 'digit' + (used[n + 1] >= 9 ? ' full' : '') + (noting ? ' faint' : ''); });
      pencil.className = 'notes9' + (noting ? ' on' : ''); pencil.setAttribute('aria-pressed', String(noting));
      time.textContent = clock(g.time);
    }
    for (var k = 0; k < 81; k++) (function (n) {
      cells.push(grid.appendChild(el('button', { onclick: function () { if (!g.done) { sel = sel === n ? -1 : n; draw(); } } })));
    })(k);
    pencil.appendChild(P.icon('pencil', 18)); pencil.appendChild(document.createTextNode('Notes'));
    for (k = 1; k < 10; k++) (function (d) { keys.push(foot.appendChild(el('button', { onclick: function () { put(d); } }, String(d)))); })(k);
    foot.appendChild(el('button.digit', { 'aria-label': 'Erase', onclick: function () { put(0); } }, P.icon('del', 24)));
    draw();
    var tick = setInterval(function () {
      if (g.done || document.hidden) return;
      g.time++; time.textContent = clock(g.time);
      if (g.time % 10 === 0) store();
    }, 1000);
    P.show(el('div.screen.s-sudoku', null,
      P.bar('Sudoku', P.exit, [el('button.round', { 'aria-label': 'Undo', onclick: undo }, P.icon('undo')), el('button.round.finish', { onclick: menu }, 'New')]),
      el('div.status.s9', null, el('span', null, LEVELS[g.level], time), pencil), grid, foot), function () { clearInterval(tick); store(); });
  }

  return { open: open, note: note, make: make, answers: answers, simple: simple };
})();
