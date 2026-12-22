// Pocket: shell, storage, home screen and settings.
// Written for Safari on iOS 12 (iPhone 5s): no optional chaining, flex gap or pointer events.
var Pocket = (function () {
  var root = document.getElementById('app');
  var apps = {};
  var leave = null;      // cleanup for the screen being shown
  var audio = null;

  function load(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem('pocket.' + key)); return v === null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem('pocket.' + key, JSON.stringify(value)); return true; }
    catch (e) { toast('Could not save. Storage is full.'); return false; }
  }

  // el('button.big', {onclick: fn}, 'text', child, ...)
  function el(spec, props) {
    var parts = spec.split('.'), node = document.createElement(parts[0]);
    if (parts.length > 1) node.className = parts.slice(1).join(' ');
    Object.keys(props || {}).forEach(function (k) {
      if (k.indexOf('aria-') === 0) node.setAttribute(k, props[k]); else node[k] = props[k];
    });
    // Children can be nodes, text, nested lists, or nothing.
    (function add(c) {
      if (c === null || c === undefined || c === false) return;
      if (Array.isArray(c)) c.forEach(add);
      else node.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
    })(Array.prototype.slice.call(arguments, 2));
    return node;
  }

  function show(node, onLeave) {
    if (leave) { var f = leave; leave = null; f(); }
    root.textContent = '';
    root.appendChild(node);
    leave = onLeave || null;
  }

  var ICONS = {
    today: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M4 9.5h16M8.5 14h3"/>',
    games: '<path d="M7.500 7h9a5 5 0 0 1 4.900 4l.6 3.500a2.600 2.600 0 0 1-4.600 2L15.500 14.500h-7l-1.900 2a2.600 2.600 0 0 1-4.600-2L2.600 11a5 5 0 0 1 4.900-4zM8 9.500v3M6.500 11h3M15.500 11h1.500"/>',
    words: '<rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor"/><rect x="14" y="4" width="6" height="6" rx="1.500"/><rect x="4" y="14" width="6" height="6" rx="1.500"/><rect x="13" y="13" width="8" height="8" rx="2" fill="currentColor"/>',
    sudoku: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9.330 4v16M14.670 4v16M4 9.330h16M4 14.670h16"/>',
    pencil: '<path d="M5 19l1-4L16 5l3 3L9 18z"/>',
    chess: '<path d="M7 20h10M8.500 17h7l-1.500-6h-4z" fill="currentColor"/><circle cx="12" cy="7" r="3" fill="currentColor"/>',
    flap: '<path d="M4 13c0-4 3-7 7-7 3 0 5.500 2 6 4.500l3.500 1.500-3.500 1.500C16 17 13.500 19 10.500 19 7 19 4 16.500 4 13z" fill="currentColor"/>',
    undo: '<path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/>',
    del: '<path d="M9 6h11v12H9l-6-6zM12.500 9.500l4 5M16.500 9.500l-4 5"/>',
    gym: '<path d="M3 10v4M6.5 7v10M17.5 7v10M21 10v4M6.5 12h11"/>',
    settings: '<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.5"/><circle cx="8" cy="16" r="2.5"/>',
    music: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    list: '<path d="M9 7h11M9 12h11M9 17h11M4.500 7h.01M4.500 12h.01M4.500 17h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>', pause: '<path d="M8 6v12M16 6v12" stroke-width="4"/>',
    next: '<path d="M5 6l9 6-9 6z" fill="currentColor"/><path d="M18 6v12"/>', prev: '<path d="M19 6l-9 6 9 6z" fill="currentColor"/><path d="M6 6v12"/>',
    shuffle: '<path d="M3 7h3c5 0 7 10 12 10h3M3 17h3c2 0 3.500-1.500 4.700-3.500M13.500 10C14.700 8.300 16 7 18 7h3M18.500 4.500L21 7l-2.500 2.500M18.500 14.500L21 17l-2.500 2.500"/>',
    repeat: '<path d="M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3"/>',
    chev: '<path d="M9 5l7 7-7 7"/>', back: '<path d="M15 5l-7 7 7 7"/>', down: '<path d="M5 9l7 7 7-7"/>',
    check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>'
  };
  function icon(id, size, width) {
    var s = el('span.icon');
    s.innerHTML = '<svg viewBox="0 0 24 24" width="' + (size || 24) + '" height="' + (size || 24) + '" fill="none" stroke="currentColor" stroke-width="' + (width || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[id] + '</svg>';
    return s;
  }

  // Header with a back button, used by every screen except home.
  function bar(title, back, extra) {
    return el('div.bar', null, el('button.round', { 'aria-label': 'Back', onclick: back }, icon('back', 24, 2.5)), el('h1', null, title), extra);
  }
  function page(cls, title, opts, content) {
    return el('div.screen.' + cls, null,
      bar(title, opts.back || home, opts.action && el('button.text-btn', { onclick: opts.action.go }, opts.action.label)),
      el('div.body', null, content));
  }
  // The four main screens: a large title that scrolls with the content, and the tab bar.
  function tabPage(tab, cls, title, opts, content) {
    return el('div.screen.' + cls, null,
      el('div.body.tabbed', null,
        el('div.title', null, el('div', null, opts.over && el('div.over', null, opts.over), el('h1', null, title)),
          opts.action && el('button.text-btn', { onclick: opts.action.go }, opts.action.label)),
        content),
      el('nav.tabs', { 'aria-label': 'Main' }, [['today', 'Today', home], ['gym', 'Gym', apps.gym.open], ['games', 'Games', games], ['settings', 'Settings', settings]].map(function (t) {
        var b = el('button.tab' + (t[0] === tab ? '.on' : ''), { onclick: t[2] }, icon(t[0]), t[1]);
        if (t[0] === tab) b.setAttribute('aria-current', 'page');
        return b;
      })));
  }

  // Games can be opened from Today or from Games, and go back to where they were opened.
  var origin = null;
  function launch(app, from) { origin = from; app.open(); }
  function exit() { (origin || home)(); }

  function toast(text) {
    var old = document.querySelector('.toast');
    if (old) old.parentNode.removeChild(old);
    var t = el('div.toast', null, text);
    t.setAttribute('role', 'status');
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2200);
  }

  // A button that needs a second tap, for anything that loses data.
  function confirmButton(cls, label, sure, go) {
    var armed = false, b = el('button' + cls, null, label);
    b.onclick = function () {
      if (armed) { armed = false; b.textContent = label; go(); return; }
      armed = true; b.textContent = sure;
      setTimeout(function () { armed = false; b.textContent = label; }, 3000);
    };
    return b;
  }

  // iOS only lets sound start from a touch, so unlock on the first one.
  function unlock() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audio) audio = new AC();
    if (audio.state !== 'running') audio.resume();
  }
  document.addEventListener('touchend', unlock);
  document.addEventListener('click', unlock);

  function beep(freq, ms, type, to) {
    if (!load('sound', true) || !audio || audio.state !== 'running') return;
    var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime, d = ms / 1000;
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g); g.connect(audio.destination);
    o.start(t); o.stop(t + d);
  }

  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function home() {
    var d = new Date(), g = apps.gym.summary(), words = apps.words.note();
    var music = el('div.card.tile.pink'), shown = '';
    function paint() {
      var m = apps.music.state(), key = m ? m.id + m.playing : 'none';
      if (key === shown) return;
      shown = key; music.textContent = '';
      music.appendChild(el('button.tile-main', { onclick: function () { apps.music.open(home, !!m); } }, icon('music', 30),
        el('span', null, el('b.one', null, m ? m.title : 'Music'), el('span.one', null, m ? m.artist || 'Unknown artist' : 'Open library'))));
      if (m) music.appendChild(el('button.tile-btn', { 'aria-label': m.playing ? 'Pause' : 'Play', onclick: apps.music.toggle }, icon(m.playing ? 'pause' : 'play', 24)));
    }
    paint();
    show(tabPage('today', 's-gym', 'Today', { over: DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] }, [
      el('div.card.next', null,
        el('div.label', null, icon('gym', 20), g.label),
        el('div.next-line', null, el('div.grow', null, el('b.one', null, g.title), el('span.sub', null, g.text)),
          el('button.pill.accent', { onclick: g.go }, g.button))),
      el('div.tiles', null, music,
        el('div.card.tile', null, el('button.tile-main', { onclick: function () { launch(apps.words, home); } }, el('span.yellow', null, icon('words', 30)),
          el('span', null, el('b', null, 'Words'), el('span.sub', null, words || 'New puzzle'))))),
      apps.gym.week()
    ]), apps.music.unwatch);
    apps.music.watch(paint);
  }

  function games() {
    var best = load('flap.best', 0);
    show(tabPage('games', 's-settings', 'Games', {}, [['words', 'Words', apps.words.note() || 'New puzzle'], ['chess', 'Chess', apps.chess.note() || 'New game'], ['sudoku', 'Sudoku', apps.sudoku.note() || 'New puzzle'], ['flap', 'Flap', best ? 'Best ' + best : 'No runs yet']].map(function (x) {
      return el('button.card.game', { onclick: function () { launch(apps[x[0]], games); } }, el('span.tile-icon.' + x[0], null, icon(x[0], 32)),
        el('span.grow', null, el('b', null, x[1]), el('span.sub', null, x[2])), icon('chev', 18, 2.5));
    })));
  }

  function backupText() {
    var out = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k.indexOf('pocket.') === 0) out[k] = JSON.parse(localStorage.getItem(k));
    }
    return JSON.stringify(out);
  }
  function restore(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { return false; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
    var keys = Object.keys(data);
    if (!keys.length || !keys.every(function (k) { return k.indexOf('pocket.') === 0; })) return false;
    if (data['pocket.gym.plan'] !== undefined && !apps.gym.validPlan(data['pocket.gym.plan'])) return false;
    if (data['pocket.gym.history'] !== undefined && !Array.isArray(data['pocket.gym.history'])) return false;
    clearAll();
    keys.forEach(function (k) { localStorage.setItem(k, JSON.stringify(data[k])); });
    return true;
  }
  function clearAll() {
    Object.keys(localStorage).forEach(function (k) { if (k.indexOf('pocket.') === 0) localStorage.removeItem(k); });
  }

  function copyBackup() {
    var box = el('textarea.offscreen', { value: backupText(), readOnly: true });
    document.body.appendChild(box);
    box.focus(); box.setSelectionRange(0, box.value.length);
    var ok = document.execCommand('copy');
    document.body.removeChild(box);
    toast(ok ? 'Backup copied' : 'Could not copy the backup');
  }

  function settings() {
    var on = load('sound', true);
    var sw = el('button.switch' + (on ? '.on' : ''), { 'aria-label': 'Sound', 'aria-pressed': String(on) }, el('span'));
    sw.onclick = function () {
      on = !on; save('sound', on);
      sw.className = 'switch' + (on ? ' on' : ''); sw.setAttribute('aria-pressed', String(on));
      beep(880, 80);
    };
    show(tabPage('settings', 's-settings', 'Settings', {}, [
      el('div.card', null, el('div.row', null, el('span.grow', null, 'Sound'), sw)),
      el('div.card', null, el('button.row.blue', { onclick: copyBackup }, 'Copy backup'), el('button.row.blue', { onclick: restoreScreen }, 'Restore a backup')),
      el('p.hint', null, 'Workouts and scores are stored only on this phone. Paste a backup into Notes now and then. Songs are not included.'),
      el('div.card', null, confirmButton('.row.red', 'Erase all Pocket data', 'Tap again to erase', function () { clearAll(); apps.music.clear(); toast('Everything erased'); settings(); }))
    ]));
  }

  function restoreScreen() {
    var box = el('textarea', { rows: 7, placeholder: 'Paste your backup here', 'aria-label': 'Backup text', autocapitalize: 'off', spellcheck: false });
    show(page('s-settings', 'Restore', { back: settings }, [
      el('div.card.pad', null, box),
      el('div.card', null, confirmButton('.row.blue', 'Restore', 'Tap again to replace everything', function () {
        if (restore(box.value)) { toast('Backup restored'); settings(); } else toast('That is not a Pocket backup');
      })),
      el('p.hint', null, 'This replaces the workouts, plan and scores on this phone.')]));
  }

  function start() {
    // Stop the page itself rubber-banding; only .body areas scroll.
    document.addEventListener('touchmove', function (e) {
      var n = e.target;
      if (n.type === 'range') return; // the song position slider
      while (n && n !== document) {
        if ((/\bbody\b/.test(n.className) || n.tagName === 'TEXTAREA') && n.scrollHeight > n.clientHeight) return;
        n = n.parentNode;
      }
      e.preventDefault();
    }, { passive: false });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
    home();
  }

  return { apps: apps, load: load, save: save, el: el, show: show, page: page, tabPage: tabPage, bar: bar, exit: exit, icon: icon, toast: toast, confirmButton: confirmButton, beep: beep, home: home, start: start };
})();
