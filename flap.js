// Flap: tap to flap a bird through the gaps.
Pocket.apps.flap = (function () {
  var P = Pocket, BX = 88, R = 12, PIPE = 54;

  function create(W, H) {
    var g = { W: W, H: H, state: 'ready' }, floor = H - 34;
    g.floor = floor;
    g.reset = function () { g.y = H * 0.42; g.vy = 0; g.points = 0; g.time = 0; g.dist = 0; g.why = ''; g.pipes = []; g.flapT = 0; };
    g.start = function () { g.reset(); g.state = 'run'; flap(); };
    g.score = function () { return g.points; };
    function flap() { g.vy = -330; g.flapT = 0.18; if (g.onJump) g.onJump(); }
    g.press = function () { if (g.state === 'run') flap(); };
    g.release = function () {};
    function add(x) {
      // The gap tightens slowly, and never jumps too far from the one before it.
      var gap = Math.max(118, 150 - g.points * 0.8), l = g.pipes[g.pipes.length - 1];
      var lo = 46, hi = floor - gap - 46, top = lo + Math.random() * (hi - lo);
      if (l) top = Math.max(l.top - 130, Math.min(l.top + 130, top));
      g.pipes.push({ x: x, top: top, gap: gap, passed: false });
    }
    function over(why) { g.why = why; g.state = 'over'; g.time = 0; if (g.onOver) g.onOver(); }
    g.step = function (dt) {
      g.time += dt;
      if (g.state === 'ready') { g.y = H * 0.42 + Math.sin(g.time * 3) * 6; return; }
      if (g.state !== 'run') { if (g.y < floor - R) { g.vy += 1100 * dt; g.y = Math.min(floor - R, g.y + g.vy * dt); } return; }
      var move = 128 * dt;
      g.dist += move; g.flapT -= dt;
      g.vy = Math.min(420, g.vy + 1100 * dt); g.y = Math.max(R, g.y + g.vy * dt);
      g.pipes.forEach(function (p) { p.x -= move; });
      if (g.pipes.length && g.pipes[0].x < -PIPE) g.pipes.shift();
      var l = g.pipes[g.pipes.length - 1];
      if (!l) add(W + 40); else if (l.x < W - 125) add(l.x + 185);
      for (var i = 0; i < g.pipes.length; i++) {
        var p = g.pipes[i];
        if (!p.passed && p.x + PIPE < BX - R) { p.passed = true; g.points++; if (g.onPoint) g.onPoint(); }
        if (BX + R - 3 > p.x && BX - R + 3 < p.x + PIPE && (g.y - R + 3 < p.top || g.y + R - 3 > p.top + p.gap)) return over('Bonk');
      }
      if (g.y > floor - R) { g.y = floor - R; over('Splat'); }
    };
    g.reset();
    return g;
  }

  function draw(c, g) {
    var W = g.W, H = g.H, i;
    c.fillStyle = '#10201c'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#17302a';
    for (i = -1; i < 5; i++) { c.beginPath(); c.arc(i * 110 - (g.dist * 0.2) % 110 + 40, g.floor + 30, 90, 0, 7); c.fill(); }
    g.pipes.forEach(function (p) {
      c.fillStyle = '#35d890';
      c.fillRect(p.x, 0, PIPE, p.top); c.fillRect(p.x, p.top + p.gap, PIPE, g.floor - p.top - p.gap);
      c.fillStyle = '#7cf0bd';
      c.fillRect(p.x - 4, p.top - 18, PIPE + 8, 18); c.fillRect(p.x - 4, p.top + p.gap, PIPE + 8, 18);
    });
    c.fillStyle = '#26443b'; c.fillRect(0, g.floor, W, H - g.floor);
    c.fillStyle = '#35d890'; c.fillRect(0, g.floor, W, 4);

    c.save(); c.translate(BX, g.y); c.rotate(g.state === 'ready' ? 0 : Math.max(-0.4, Math.min(1.1, g.vy / 420)));
    c.fillStyle = '#ffcf3d'; c.beginPath(); c.arc(0, 0, R + 1, 0, 7); c.fill();
    c.fillStyle = '#ff9d5c'; c.beginPath(); c.moveTo(R - 2, -4); c.lineTo(R + 10, 1); c.lineTo(R - 2, 6); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(5, -5, 4.5, 0, 7); c.fill();
    c.fillStyle = '#111'; c.beginPath(); c.arc(6.5, -5, 2, 0, 7); c.fill();
    c.fillStyle = '#fff1c2'; c.beginPath(); c.moveTo(-1, 1); c.lineTo(-17, g.flapT > 0 ? 10 : -6); c.lineTo(-6, 7); c.fill();
    c.restore();

    if (g.state !== 'run') return;
    c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = '700 44px -apple-system, BlinkMacSystemFont, Arial';
    c.fillText(g.points, W / 2, 52);
  }

  return {
    create: create,
    open: function () {
      P.arcade({ cls: 's-flap', name: 'Flap', key: 'flap', unit: '', create: create, draw: draw, help: 'Tap to flap. Fly through the gaps.',
        jump: function () { P.beep(420, 80, 'triangle', 680); }, point: function () { P.beep(980, 90, 'square'); } });
    }
  };
})();
