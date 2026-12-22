// Chess: full rules, you play White against a small built-in engine.
Pocket.apps.chess = (function () {
  var P = Pocket, el = P.el;
  // Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king. White positive, Black negative.
  // Squares are 0x88: row * 16 + column, row 0 is the eighth rank.
  var KNIGHT = [-33, -31, -18, -14, 14, 18, 31, 33], DIAG = [-17, -15, 15, 17], LINE = [-16, -1, 1, 16], ALL = DIAG.concat(LINE);
  var VALUE = [0, 100, 320, 330, 500, 900, 0];

  function parse(fen) {
    var f = fen.split(' '), b = [], i, sq = 0;
    for (i = 0; i < 128; i++) b[i] = 0;
    f[0].split('').forEach(function (ch) {
      if (ch === '/') sq += 8;
      else if (ch > '0' && ch < '9') sq += +ch;
      else { var p = 'pnbrqk'.indexOf(ch.toLowerCase()) + 1; b[sq++] = ch === ch.toLowerCase() ? -p : p; }
    });
    var c = 0; ['K', 'Q', 'k', 'q'].forEach(function (x, n) { if (f[2].indexOf(x) >= 0) c |= 1 << n; });
    var s = { b: b, turn: f[1] === 'w' ? 1 : -1, castle: c, ep: f[3] === '-' ? -1 : (8 - +f[3][1]) * 16 + f[3].charCodeAt(0) - 97, half: 0, king: {} };
    for (i = 0; i < 128; i++) if (Math.abs(b[i]) === 6) s.king[b[i] > 0 ? 1 : -1] = i;
    return s;
  }
  function initial() { return parse('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'); }

  function attacked(s, sq, by) {
    var b = s.b, i, t, p;
    // A white pawn attacks up the board, so look one row down for it.
    if (b[sq + 16 * by - 1] === by && !((sq + 16 * by - 1) & 0x88)) return true;
    if (b[sq + 16 * by + 1] === by && !((sq + 16 * by + 1) & 0x88)) return true;
    for (i = 0; i < 8; i++) {
      t = sq + KNIGHT[i]; if (!(t & 0x88) && b[t] === 2 * by) return true;
      t = sq + ALL[i]; if (!(t & 0x88) && b[t] === 6 * by) return true;
      for (t = sq + ALL[i]; !(t & 0x88); t += ALL[i]) {
        p = b[t] * by;
        if (p) { if (p === 5 || p === (i < 4 ? 3 : 4)) return true; break; }
      }
    }
    return false;
  }
  function inCheck(s, side) { return attacked(s, s.king[side], -side); }

  // Move: { f: from, t: to, p: promotion piece, x: captured, k: 'ep' | 'castle' | undefined }
  function pseudo(s, capturesOnly) {
    var b = s.b, me = s.turn, out = [], f, t, i, p;
    function pawn(from, to, x, k) {
      var row = to >> 4;
      if (row === 0 || row === 7) [5, 2, 4, 3].forEach(function (q) { out.push({ f: from, t: to, p: q, x: x }); });
      else out.push({ f: from, t: to, p: 0, x: x, k: k });
    }
    for (f = 0; f < 128; f++) {
      if (f & 0x88) { f += 7; continue; }
      p = b[f] * me;
      if (p <= 0) continue;
      if (p === 1) {
        t = f - 16 * me;
        if (!(t & 0x88) && !b[t] && (!capturesOnly || (t >> 4) % 7 === 0)) {
          pawn(f, t, 0);
          if ((f >> 4) === (me > 0 ? 6 : 1) && !b[t - 16 * me] && !capturesOnly) out.push({ f: f, t: t - 16 * me, p: 0, x: 0 });
        }
        for (i = -1; i <= 1; i += 2) {
          if ((t + i) & 0x88) continue;
          if (b[t + i] * me < 0) pawn(f, t + i, b[t + i]);
          else if (t + i === s.ep) pawn(f, t + i, -me, 'ep');
        }
        continue;
      }
      var steps = p === 2 ? KNIGHT : p === 3 ? DIAG : p === 4 ? LINE : ALL;
      for (i = 0; i < steps.length; i++) {
        for (t = f + steps[i]; !(t & 0x88); t += steps[i]) {
          if (b[t] * me > 0) break;
          if (b[t] || !capturesOnly) out.push({ f: f, t: t, p: 0, x: b[t] });
          if (b[t] || p === 2 || p === 6) break;
        }
      }
      if (p === 6 && !capturesOnly) {
        var bit = me > 0 ? 1 : 4;
        if (s.castle & bit && !b[f + 1] && !b[f + 2] && !attacked(s, f, -me) && !attacked(s, f + 1, -me)) out.push({ f: f, t: f + 2, p: 0, x: 0, k: 'castle' });
        if (s.castle & (bit * 2) && !b[f - 1] && !b[f - 2] && !b[f - 3] && !attacked(s, f, -me) && !attacked(s, f - 1, -me)) out.push({ f: f, t: f - 2, p: 0, x: 0, k: 'castle' });
      }
    }
    return out;
  }
  var KEEP = {}; KEEP[116] = 12; KEEP[119] = 14; KEEP[112] = 13; KEEP[4] = 3; KEEP[7] = 11; KEEP[0] = 7;
  function make(s, m) {
    var b = s.b, me = s.turn, p = b[m.f], undo = { castle: s.castle, ep: s.ep, half: s.half };
    b[m.t] = m.p ? m.p * me : p; b[m.f] = 0;
    if (m.k === 'ep') b[m.t + 16 * me] = 0;
    if (m.k === 'castle') { if (m.t > m.f) { b[m.f + 1] = b[m.f + 3]; b[m.f + 3] = 0; } else { b[m.f - 1] = b[m.f - 4]; b[m.f - 4] = 0; } }
    if (p === 6 * me) s.king[me] = m.t;
    if (KEEP[m.f] !== undefined) s.castle &= KEEP[m.f];
    if (KEEP[m.t] !== undefined) s.castle &= KEEP[m.t];
    s.ep = p === me && Math.abs(m.t - m.f) === 32 ? (m.t + m.f) / 2 : -1;
    s.half = m.x || p === me ? 0 : s.half + 1;
    s.turn = -me;
    return undo;
  }
  function unmake(s, m, undo) {
    var b = s.b, me = -s.turn;
    s.turn = me; s.castle = undo.castle; s.ep = undo.ep; s.half = undo.half;
    b[m.f] = m.p ? me : b[m.t]; b[m.t] = m.k === 'ep' ? 0 : m.x;
    if (m.k === 'ep') b[m.t + 16 * me] = -me;
    if (m.k === 'castle') { if (m.t > m.f) { b[m.f + 3] = b[m.f + 1]; b[m.f + 1] = 0; } else { b[m.f - 4] = b[m.f - 1]; b[m.f - 1] = 0; } }
    if (b[m.f] === 6 * me) s.king[me] = m.f;
  }
  function legal(s) {
    return pseudo(s).filter(function (m) { var u = make(s, m), ok = !inCheck(s, -s.turn); unmake(s, m, u); return ok; });
  }
  function perft(s, d) {
    if (!d) return 1;
    return legal(s).reduce(function (n, m) { var u = make(s, m), r = perft(s, d - 1); unmake(s, m, u); return n + r; }, 0);
  }

  // Score from the side to move: material, central pieces, advanced pawns, a tucked-in king.
  function evaluate(s) {
    var b = s.b, sum = 0, heavy = 0, i, p, a, r, c, v;
    for (i = 0; i < 128; i++) { if (i & 0x88) { i += 7; continue; } a = Math.abs(b[i]); if (a > 1 && a < 6) heavy += VALUE[a]; }
    for (i = 0; i < 128; i++) {
      if (i & 0x88) { i += 7; continue; }
      p = b[i]; if (!p) continue;
      a = Math.abs(p); r = p > 0 ? 7 - (i >> 4) : i >> 4; c = i & 7;
      var mid = 7 - Math.abs(c * 2 - 7) + 7 - Math.abs(r * 2 - 7);
      v = VALUE[a];
      if (a === 1) v += heavy > 2600 ? (r * 3 + (c > 1 && c < 6 ? r * 4 : 0)) : r * r * 3;
      else if (a === 2) v += mid * 4 - 20;
      else if (a === 3) v += mid * 2 - (r === 0 ? 10 : 0);
      else if (a === 4) v += r === 6 ? 20 : 0;
      else if (a === 5) v += mid;
      else v += heavy > 2600 ? (r === 0 ? (c < 3 || c > 5 ? 30 : 0) : -30 * r) : mid * 4;
      sum += p > 0 ? v : -v;
    }
    return sum * s.turn;
  }
  function order(ms) {
    ms.forEach(function (m) { m.o = (m.x ? VALUE[Math.abs(m.x)] * 10 + 1000 : 0) + (m.p ? 8000 : 0); });
    return ms;
  }
  function sorted(s, ms) {
    order(ms).forEach(function (m) { if (m.x) m.o -= VALUE[Math.abs(s.b[m.f])]; });
    return ms.sort(function (x, y) { return y.o - x.o; });
  }
  function think(s, level) {
    var until = Date.now() + [150, 400, 1100][level], maxDepth = [1, 3, 6][level], nodes = 0, best = null;
    function tick() { if ((++nodes & 255) === 0 && Date.now() > until) throw 'time'; }
    function quiet(a, b) {
      tick();
      var v = evaluate(s);
      if (v >= b) return b;
      if (v > a) a = v;
      var ms = sorted(s, pseudo(s, true));
      for (var i = 0; i < ms.length; i++) {
        var u = make(s, ms[i]);
        if (inCheck(s, -s.turn)) { unmake(s, ms[i], u); continue; }
        v = -quiet(-b, -a); unmake(s, ms[i], u);
        if (v >= b) return b;
        if (v > a) a = v;
      }
      return a;
    }
    function search(d, a, b, ply) {
      tick();
      if (s.half >= 100) return 0;
      if (d <= 0) return level ? quiet(a, b) : evaluate(s);
      var ms = sorted(s, pseudo(s)), any = false;
      for (var i = 0; i < ms.length; i++) {
        var u = make(s, ms[i]);
        if (inCheck(s, -s.turn)) { unmake(s, ms[i], u); continue; }
        any = true;
        var v = -search(d - 1, -b, -a, ply + 1); unmake(s, ms[i], u);
        if (v >= b) return b;
        if (v > a) a = v;
      }
      return any ? a : inCheck(s, s.turn) ? ply - 100000 : 0;
    }
    var saved = { b: s.b.slice(), turn: s.turn, castle: s.castle, ep: s.ep, half: s.half, w: s.king[1], k: s.king[-1] };
    var root = sorted(s, legal(s)), noise = [120, 25, 8][level];
    root.forEach(function (m) { m.n = Math.random() * noise; });
    best = root[0];
    try {
      for (var d = 1; d <= maxDepth; d++) {
        var top = -1e9, pick = null;
        root.forEach(function (m) {
          var u = make(s, m), v = -search(d - 1, -1e9, -(top - noise), 1) ; unmake(s, m, u);
          m.v = v; v += m.n;
          if (v > top) { top = v; pick = m; }
        });
        best = pick;
        root.sort(function (x, y) { return (y === pick) - (x === pick) || y.v - x.v; });
        if (top > 90000) break;
      }
    } catch (e) {
      if (e !== 'time') throw e;
      s.b = saved.b; s.turn = saved.turn; s.castle = saved.castle; s.ep = saved.ep; s.half = saved.half; s.king[1] = saved.w; s.king[-1] = saved.k;
    }
    return best;
  }

  function posKey(s) { return s.b.join() + s.turn + ':' + s.castle + ':' + s.ep; }
  function bare(s) { // not enough pieces left to mate
    var left = [];
    for (var i = 0; i < 128; i++) if (!(i & 0x88) && s.b[i] && Math.abs(s.b[i]) !== 6) left.push(Math.abs(s.b[i]));
    return !left.length || (left.length === 1 && (left[0] === 2 || left[0] === 3));
  }
  // Rebuild a game from its saved moves.
  function replay(moves) {
    var s = initial(), seen = {}, k = posKey(s); seen[k] = 1;
    for (var i = 0; i < moves.length; i++) {
      var m = legal(s).filter(function (x) { return x.f === moves[i][0] && x.t === moves[i][1] && x.p === moves[i][2]; })[0];
      if (!m) return null;
      make(s, m); k = posKey(s); seen[k] = (seen[k] || 0) + 1;
    }
    s.repeat = seen[k];
    return s;
  }
  function outcome(s, ms) {
    if (!ms.length) return inCheck(s, s.turn) ? (s.turn > 0 ? 'Checkmate, you lost' : 'Checkmate, you win') : 'Draw by stalemate';
    if (s.half >= 100) return 'Draw by the 50-move rule';
    if (s.repeat >= 3) return 'Draw by repetition';
    if (bare(s)) return 'Draw, too few pieces';
    return '';
  }

  var SHAPE = ['',
    '<circle cx="19" cy="13" r="5"/><path d="M14.500 19h9l-1.500 3 3 7H13l3-7z"/><path d="M10.500 29h17v3.500h-17z"/>',
    '<path d="M12 29c0-7 6-8 5.500-12.500L12 20l-3-3.500 6-7.500 1-3.500 3.500 2.500C26 9 28 17 26.500 29z"/><path d="M10.500 29h17v3.500h-17z"/>',
    '<circle cx="19" cy="6.500" r="2.200"/><path d="M19 8.500c5 3.500 6.500 7 6.500 10 0 3-2 4.500-3 5l1.500 5.500H14l1.500-5.500c-1-.5-3-2-3-5 0-3 1.500-6.500 6.500-10z"/><path d="M10.500 29h17v3.500h-17z"/>',
    '<path d="M11 7h4v3h2.500V7h3v3H23V7h4v7l-3 2.500V26l2 3H12l2-3v-9.500L11 14z"/><path d="M10.500 29h17v3.500h-17z"/>',
    '<path d="M8 11l5 7 2-10 4 9 4-9 2 10 5-7-3.500 18h-15z"/><circle cx="8" cy="10" r="2"/><circle cx="15" cy="7.500" r="2"/><circle cx="23" cy="7.500" r="2"/><circle cx="30" cy="10" r="2"/><path d="M10.500 29h17v3.500h-17z"/>',
    '<path d="M17.500 4h3v2.500H23v3h-2.500V13h-3V9.500H15v-3h2.500z"/><path d="M19 14c2-3 10-2.500 10 3 0 4-3.500 6.500-4 12H13c-.5-5.500-4-8-4-12 0-5.500 8-6 10-3z"/><path d="M10.500 29h17v3.500h-17z"/>'];
  var NAMES = ['empty', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  function art(p) {
    return '<svg viewBox="0 0 38 38" aria-hidden="true"><g fill="' + (p > 0 ? '#fff' : '#17191b') + '" stroke="' + (p > 0 ? '#17191b' : '#dfe5ea') + '" stroke-width="1.300" stroke-linejoin="round">' + SHAPE[Math.abs(p)] + '</g></svg>';
  }

  function saved() { return P.load('chess.game', null) || { moves: [], level: 1 }; }
  function note() {
    var g = saved(); if (!g.moves.length) return '';
    return g.over ? '' : 'Move ' + (Math.floor(g.moves.length / 2) + 1);
  }

  function open() {
    var g = saved(), s = replay(g.moves), sel = -1, busy = false, alive = true, ms, end;
    if (!s) { g.moves = []; s = replay([]); }
    var status = el('div.status'), board = el('div.board'), seg = el('div.seg');

    function store() { g.over = !!end; P.save('chess.game', g); }
    function play(m) {
      g.moves.push([m.f, m.t, m.p]);
      s = replay(g.moves); sel = -1; ms = legal(s); end = outcome(s, ms);
      P.beep(m.x ? 240 : 420, 60, 'triangle');
      store(); draw();
      if (!end && s.turn < 0) reply();
    }
    function reply() {
      busy = true; draw();
      // Let the board paint before the engine takes the thread.
      setTimeout(function () { if (!alive) return; var m = think(s, g.level); busy = false; play(m); }, 80);
    }
    function tap(sq) {
      if (busy || end || s.turn < 0) return;
      var m = ms.filter(function (x) { return x.f === sel && x.t === sq; })[0]; // queen is listed first when promoting
      if (m) return play(m);
      sel = s.b[sq] > 0 && sel !== sq ? sq : -1; draw();
    }
    function takeBack() {
      if (busy || !g.moves.length) return;
      do g.moves.pop(); while (g.moves.length % 2);
      refresh();
    }
    function refresh() { s = replay(g.moves); sel = -1; ms = legal(s); end = outcome(s, ms); store(); draw(); }
    function draw() {
      var last = g.moves[g.moves.length - 1] || [], check = inCheck(s, s.turn) ? s.king[s.turn] : -1, up = 0;
      board.textContent = '';
      for (var sq = 0; sq < 128; sq++) {
        if (sq & 0x88) { sq += 7; continue; }
        (function (q) {
          var p = s.b[q], can = sel >= 0 && ms.some(function (x) { return x.f === sel && x.t === q; });
          var cls = ((q >> 4) + q) & 1 ? '.dark' : '';
          if (q === last[0] || q === last[1]) cls += '.last';
          if (q === check) cls += '.check';
          if (q === sel) cls += '.sel';
          if (can) cls += p ? '.move.take' : '.move';
          up += p > 0 ? VALUE[p] : -VALUE[-p];
          var b = el('button.sq' + cls, { onclick: function () { tap(q); }, 'aria-label': 'abcdefgh'[q & 7] + (8 - (q >> 4)) + ' ' + (p ? (p > 0 ? 'white ' : 'black ') : '') + NAMES[Math.abs(p)] + (can ? ', can move here' : '') });
          if (p) b.innerHTML = art(p);
          board.appendChild(b);
        })(sq);
      }
      up = Math.round(up / 100);
      status.textContent = '';
      status.appendChild(el('span', null, end || (busy ? 'Thinking…' : check >= 0 ? 'Check, your move' : 'Your move')));
      status.appendChild(el('span.sub', null, up ? (up > 0 ? 'You are up ' : 'You are down ') + Math.abs(up) : 'Even'));
      seg.textContent = '';
      ['Easy', 'Medium', 'Hard'].forEach(function (n, i) {
        seg.appendChild(el('button' + (g.level === i ? '.on' : ''), { 'aria-pressed': String(g.level === i), onclick: function () { g.level = i; store(); draw(); } }, n));
      });
    }
    ms = legal(s); end = outcome(s, ms); draw();
    P.show(el('div.screen.s-chess', null,
      P.bar('Chess', P.exit, el('button.round', { 'aria-label': 'Take back a move', onclick: takeBack }, P.icon('undo'))),
      status, board, seg,
      P.confirmButton('.new', 'New game', 'Tap again to start over', function () { if (!busy) { g.moves = []; refresh(); } })), function () { alive = false; });
    if (!end && s.turn < 0) reply();
  }

  return { open: open, note: note, parse: parse, perft: perft, legal: legal, make: make, think: think, inCheck: inCheck, outcome: outcome };
})();
