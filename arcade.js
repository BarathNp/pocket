// Shared frame for the canvas games: loop, touch input, title and result, best score.
Pocket.arcade = function (o) {
  var P = Pocket, el = P.el, STEP = 1 / 60;
  var canvas = el('canvas', { 'aria-label': o.name + '. Tap or press space to play.' });
  var box = el('div.arcade', null, canvas), info = null;
  var raf, last = 0, debt = 0, alive = true, c = canvas.getContext('2d');

  function down(e) { e.preventDefault(); if (!info) g.press(); }
  function up(e) { e.preventDefault(); g.release(); }
  function letGo() { g.release(); }
  function key(e) {
    if (e.code !== 'Space' || e.repeat) return;
    e.preventDefault();
    if (e.type === 'keyup') g.release(); else if (info) play(); else g.press();
  }
  function hidden() { last = 0; g.release(); }
  canvas.addEventListener('touchstart', down, { passive: false });
  canvas.addEventListener('touchend', up, { passive: false });
  canvas.addEventListener('touchcancel', up, { passive: false });
  canvas.addEventListener('mousedown', down);
  window.addEventListener('mouseup', letGo);
  window.addEventListener('keydown', key);
  window.addEventListener('keyup', key);
  document.addEventListener('visibilitychange', hidden);

  P.show(el('div.screen.' + o.cls, null, P.bar(o.name, P.exit), box), function () {
    alive = false; cancelAnimationFrame(raf);
    window.removeEventListener('mouseup', letGo);
    window.removeEventListener('keydown', key);
    window.removeEventListener('keyup', key);
    document.removeEventListener('visibilitychange', hidden);
  });

  var W = box.clientWidth, H = box.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * dpr; canvas.height = H * dpr; c.scale(dpr, dpr);
  var g = o.create(W, H);
  g.onJump = o.jump; g.onPoint = o.point;
  g.onOver = function () {
    var best = P.load(o.key + '.best', 0), score = g.score();
    P.beep(320, 450, 'sawtooth', 60);
    if (score > best) P.save(o.key + '.best', score);
    overlay(score, score > best);
  };
  function overlay(score, isBest) {
    var end = g.state === 'over', best = P.load(o.key + '.best', 0);
    info = el('div', null,
      el('div.arcade-info', null, end && el('h1', null, g.why),
        el('p', null, end ? 'You scored ' + score + o.unit + '.' + (isBest ? ' That is a new best!' : '') : o.help),
        best ? el('p.best', null, 'Best ' + best + o.unit) : null),
      el('button.pill.play', { onclick: play }, end ? 'Play again' : 'Play'));
    box.appendChild(info);
  }
  function play() {
    if (g.state === 'over' && g.time < 0.4) return; // ignore a late tap from the last run
    g.start();
    box.removeChild(info); info = null;
  }
  overlay();

  function frame(t) {
    if (!alive) return;
    if (last) debt += Math.min(0.1, (t - last) / 1000);
    last = t;
    while (debt >= STEP) { g.step(STEP); debt -= STEP; }
    o.draw(c, g);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
};
