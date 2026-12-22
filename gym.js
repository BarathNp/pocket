// Gym: pick a day, log sets with big buttons, rest timer, history, editable plan.
Pocket.apps.gym = (function () {
  var P = Pocket, el = P.el;
  var REST = 90;
  var STARTER = [
    { id: 'a', name: 'Push', ex: [
      { name: 'Bench press', sets: 3, reps: 8, w: 20 }, { name: 'Shoulder press', sets: 3, reps: 10, w: 10 },
      { name: 'Triceps pushdown', sets: 3, reps: 12, w: 10 }] },
    { id: 'b', name: 'Pull', ex: [
      { name: 'Lat pulldown', sets: 3, reps: 10, w: 25 }, { name: 'Seated row', sets: 3, reps: 10, w: 25 },
      { name: 'Biceps curl', sets: 3, reps: 12, w: 7.5 }] },
    { id: 'c', name: 'Legs', ex: [
      { name: 'Squat', sets: 3, reps: 8, w: 20 }, { name: 'Leg press', sets: 3, reps: 10, w: 40 },
      { name: 'Calf raise', sets: 3, reps: 15, w: 20 }] }
  ];

  function plan() { return P.load('gym.plan', null) || JSON.parse(JSON.stringify(STARTER)); }
  function history() { return P.load('gym.history', []); }
  function validPlan(p) {
    return Array.isArray(p) && p.length > 0 && p.every(function (d) {
      return d && typeof d.name === 'string' && Array.isArray(d.ex) && d.ex.every(function (x) { return x && typeof x.name === 'string' && x.sets > 0 && x.reps > 0; });
    });
  }
  function kg(n) { return String(Math.round(n * 100) / 100); }
  function day(ms) {
    var d = new Date(ms);
    return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getFullYear();
  }
  function doneSets(ex) { return ex.sets.filter(function (s) { return s.done; }); }
  function describe(sets) { return sets.map(function (s) { return kg(s.w) + '×' + s.r; }).join(', '); }

  // Sets from the most recent workout that included this exercise.
  function last(name) {
    var h = history();
    for (var i = h.length - 1; i >= 0; i--)
      for (var j = 0; j < h[i].ex.length; j++)
        if (h[i].ex[j].name === name) return h[i].ex[j].sets;
    return null;
  }
  function nextDay() {
    var p = plan(), h = history();
    if (!h.length) return p[0];
    for (var i = 0; i < p.length; i++) if (p[i].id === h[h.length - 1].day) return p[(i + 1) % p.length];
    return p[0];
  }
  // The card at the top of Today, and of Gym while a workout is open.
  function summary(back) {
    var s = P.load('gym.session', null), n = nextDay(), sets = 0, logged = s ? s.ex.reduce(function (t, x) { return t + doneSets(x).length; }, 0) : 0;
    if (s) return { label: 'In progress', title: s.name, text: logged + (logged === 1 ? ' set logged' : ' sets logged'), button: 'Resume', go: function () { workout(back || P.home); } };
    n.ex.forEach(function (x) { sets += x.sets; });
    return { label: 'Next workout', title: n.name, text: n.ex.length + (n.ex.length === 1 ? ' exercise, ' : ' exercises, ') + sets + ' sets', button: 'Start', go: function () { begin(n, P.home); } };
  }
  function week() {
    var now = new Date(), today = (now.getDay() + 6) % 7, done = {};
    var monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - today).getTime();
    history().forEach(function (w) { if (w.at >= monday) done[(new Date(w.at).getDay() + 6) % 7] = true; });
    var n = Object.keys(done).length;
    var row = el('div.card.week', null, ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(function (d, i) {
      return el('div' + (i === today ? '.now' : ''), null, d, el('span.dot' + (done[i] ? '.done' : ''), null, done[i] && P.icon('check', 16, 3)));
    }));
    row.setAttribute('role', 'img');
    row.setAttribute('aria-label', 'Trained on ' + n + (n === 1 ? ' day' : ' days') + ' this week');
    return row;
  }

  function menu() {
    var next = nextDay().id, h = history(), live = P.load('gym.session', null) && summary(menu);
    P.show(P.tabPage('gym', 's-gym', 'Gym', { action: { label: 'Edit', go: function () { edit(); } } }, [
      live && el('div.card.next', null, el('div.next-line', null, el('div.grow', null, el('b.one', null, live.title), el('span.sub', null, live.text)),
        el('button.pill.accent', { onclick: live.go }, live.button))),
      el('div.card', null, plan().map(function (d) {
        return el('button.row.tall', { onclick: function () { begin(d, menu); } },
          el('span.grow', null, el('b', null, d.name), d.id === next && el('span.tag', null, 'Next'),
            el('span.sub.one', null, d.ex.map(function (x) { return x.name; }).join(', ') || 'No exercises yet')),
          P.icon('chev', 18, 2.5));
      })),
      el('h2', null, 'History'),
      h.length ? h.slice(-30).reverse().map(function (w) {
        return el('div.card.pad', null, el('div.split', null, el('b', null, w.name), el('span.sub', null, day(w.at))),
          w.ex.map(function (x) { return el('span.sub', null, x.name + ' ' + describe(x.sets)); }));
      }) : el('p.hint', null, 'Finished workouts will be listed here.')
    ]));
  }

  function begin(d, back) {
    var open = P.load('gym.session', null);
    if (open) { P.toast('Finish or discard ' + open.name + ' first'); return; }
    if (!d.ex.length) { P.toast('Add exercises under Edit first'); return; }
    P.save('gym.session', { day: d.id, name: d.name, rest: 0, ex: d.ex.map(function (x) {
      var prev = last(x.name), sets = [];
      for (var i = 0; i < x.sets; i++) {
        var from = prev && (prev[i] || prev[prev.length - 1]);
        sets.push({ w: from ? from.w : x.w, r: from ? from.r : x.reps, done: false });
      }
      return { name: x.name, sets: sets };
    }) });
    workout(back);
  }

  function workout(back) {
    var s = P.load('gym.session', null), cur, timer;
    var list = el('div.body.sets-body'), panel = el('div.panel'), rest = el('span.rest');

    function firstOpen(from) {
      var i, j, n = s.ex.length;
      for (var k = 0; k < n; k++) {
        i = (from + k) % n;
        for (j = 0; j < s.ex[i].sets.length; j++) if (!s.ex[i].sets[j].done) return [i, j];
      }
      return null;
    }
    function store() { P.save('gym.session', s); }
    function change(field, by, min) {
      var sets = s.ex[cur[0]].sets, v = Math.max(min, Math.round((sets[cur[1]][field] + by) * 100) / 100);
      sets[cur[1]][field] = v;
      // Later sets that are not logged yet follow the change.
      for (var j = cur[1] + 1; j < sets.length; j++) if (!sets[j].done) sets[j][field] = v;
      store(); draw();
    }
    function stepper(label, value, field, by, min) {
      return el('div.stepper', null,
        el('button', { 'aria-label': 'Less ' + label, onclick: function () { change(field, -by, min); } }, '−'),
        el('div', null, value, el('small', null, label)),
        el('button', { 'aria-label': 'More ' + label, onclick: function () { change(field, by, min); } }, '+'));
    }
    function log() {
      var set = s.ex[cur[0]].sets[cur[1]];
      set.done = !set.done;
      if (set.done) {
        P.beep(660, 90, 'sine', 990);
        s.rest = Date.now() + REST * 1000;
        cur = firstOpen(cur[0]);
        if (!cur) s.rest = 0;
      }
      store(); draw(true);
    }
    function finish() {
      var ex = s.ex.map(function (x) {
        return { name: x.name, sets: doneSets(x).map(function (q) { return { w: q.w, r: q.r }; }) };
      }).filter(function (x) { return x.sets.length; });
      if (ex.length) {
        var h = history();
        h.push({ day: s.day, name: s.name, at: Date.now(), ex: ex });
        if (!P.save('gym.history', h)) return;
        P.toast('Workout saved');
      }
      P.save('gym.session', null);
      menu();
    }
    function draw(scroll) {
      var now = null;
      list.textContent = '';
      s.ex.forEach(function (x, i) {
        var prev = last(x.name);
        list.appendChild(el('div.card', null,
          el('div.ex-head', null, el('b', null, x.name), el('span.sub', null, prev ? 'Last time ' + describe(prev) : 'First time')),
          el('div.sets', null, x.sets.map(function (q, j) {
            var on = cur && cur[0] === i && cur[1] === j;
            var b = el('button.set' + (q.done ? '.done' : '') + (on ? '.now' : ''), {
              'aria-label': x.name + ' set ' + (j + 1) + ', ' + kg(q.w) + ' kg, ' + q.r + ' reps' + (q.done ? ', logged' : ''),
              onclick: function () { cur = [i, j]; draw(); }
            }, (q.done ? '✓ ' : '') + kg(q.w) + '×' + q.r);
            if (on) now = b;
            return b;
          }))));
      });
      list.appendChild(el('div.card', null, P.confirmButton('.row.red', 'Discard workout', 'Tap again to discard', function () { P.save('gym.session', null); menu(); })));

      panel.textContent = '';
      if (cur) {
        var x = s.ex[cur[0]], q = x.sets[cur[1]];
        panel.appendChild(el('div.panel-top', null, el('span', null, x.name), rest));
        panel.appendChild(el('div.steppers', null, stepper('kg', kg(q.w), 'w', 2.5, 0), stepper('reps', q.r, 'r', 1, 1)));
        panel.appendChild(el('button.big', { onclick: log }, (q.done ? 'Undo set ' : 'Log set ') + (cur[1] + 1) + ' of ' + x.sets.length));
      } else {
        panel.appendChild(el('div.panel-top', null, el('span', null, 'All sets logged')));
        panel.appendChild(el('button.big', { onclick: finish }, 'Save workout'));
      }
      if (scroll && now) {
        var card = now.parentNode.parentNode;
        list.scrollTop = Math.max(0, card.offsetTop - list.offsetTop - 10);
      }
      tick();
    }
    // Based on the clock, so it is still right after the phone has been locked.
    function tick() {
      var left = s.rest ? Math.ceil((s.rest - Date.now()) / 1000) : 0;
      if (s.rest && left <= 0) {
        s.rest = 0; store();
        P.beep(880, 500, 'square');
      }
      rest.textContent = left > 0 ? 'Rest ' + Math.floor(left / 60) + ':' + (left % 60 < 10 ? '0' : '') + left % 60 : '';
    }

    cur = firstOpen(0);
    draw();
    timer = setInterval(tick, 250);
    P.show(el('div.screen.s-gym', null, P.bar(s.name, back, [
      el('button.round.pink-ink', { 'aria-label': 'Open Music', onclick: function () { P.apps.music.open(function () { workout(back); }); } }, P.icon('music')),
      el('button.round.finish', { onclick: finish }, 'Finish')]), list, panel),
      function () { clearInterval(timer); });
    draw(true);
  }

  function edit(top) {
    var p = plan(), body = el('div.body');
    function store() { P.save('gym.plan', p); }
    function redraw() { store(); edit(body.scrollTop); }
    function num(obj, key, min, max, label) {
      var i = el('input', { type: 'text', value: kg(obj[key]), 'aria-label': label });
      i.setAttribute('inputmode', 'decimal');
      i.onchange = function () {
        var v = parseFloat(i.value.replace(',', '.'));
        if (isNaN(v)) v = obj[key];
        if (key !== 'w') v = Math.round(v);
        obj[key] = Math.min(max, Math.max(min, v)); i.value = kg(obj[key]); store();
      };
      return i;
    }
    function text(obj, label) {
      var i = el('input', { type: 'text', value: obj.name, maxLength: 30, 'aria-label': label });
      i.onchange = function () { obj.name = i.value.trim() || obj.name; i.value = obj.name; store(); };
      return i;
    }
    p.forEach(function (d, di) {
      body.appendChild(el('h2', null, 'Day ' + (di + 1)));
      body.appendChild(el('div.card', null,
        el('div.row', null, text(d, 'Day name')),
        d.ex.map(function (x, xi) {
          return el('div.edit-ex', null, text(x, 'Exercise name'),
            el('div.edit-line', null, 'Sets', num(x, 'sets', 1, 10, 'Sets'), 'Reps', num(x, 'reps', 1, 100, 'Reps'), 'kg', num(x, 'w', 0, 500, 'Starting weight')),
            el('div.edit-line', null, P.confirmButton('.remove', 'Remove exercise', 'Tap again to remove', function () { d.ex.splice(xi, 1); redraw(); })));
        }),
        el('button.row.accent-ink', { onclick: function () { d.ex.push({ name: 'New exercise', sets: 3, reps: 10, w: 10 }); redraw(); } }, 'Add exercise'),
        p.length > 1 && P.confirmButton('.row.red', 'Remove this day', 'Tap again to remove', function () { p.splice(di, 1); redraw(); })));
    });
    body.appendChild(el('div.card', null, el('button.row.accent-ink', { onclick: function () { p.push({ id: 'd' + Date.now(), name: 'New day', ex: [] }); redraw(); } }, 'Add a day')));
    body.appendChild(el('p.hint', null, 'Changes save as you go. Once you have logged an exercise, its next workout starts from your last weights and reps.'));
    P.show(el('div.screen.s-gym', null, P.bar('Edit plan', menu), body));
    body.scrollTop = top || 0;
  }

  return { open: function () { menu(); }, summary: summary, week: week, validPlan: validPlan };
})();
