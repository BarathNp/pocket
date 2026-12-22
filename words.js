// Words: guess the five-letter word in six tries.
Pocket.apps.words = (function () {
  var P = Pocket, el = P.el, TRIES = 6;
  var LIST = ('about above actor adapt admit adopt after again agent agree ahead alarm album alert alien alike alive allow alone along ' +
    'amber angel anger angle ankle apple apron arena argue arise arrow aside asset attic audio avoid awake award aware bacon badge baker ' +
    'basic basin beach beard beast begin being below bench berry birth black blade blame blank blast blaze blend bless blind block blood ' +
    'bloom board boost booth bound brain brake brand brave bread break brick bride brief bring broad broom brown brush build bunch cabin ' +
    'cable camel candy canoe cargo carry carve catch cause chain chair chalk charm chart chase cheap check cheek cheer chess chest chief ' +
    'child chill choir chord civil claim clean clear clerk click cliff climb clock close cloth cloud clown coach coast cocoa color comet ' +
    'comic coral couch cough count court cover crack craft crane crash cream crisp cross crowd crown crust curve cycle daily dairy dance ' +
    'delay depth diary diner dirty ditch diver doubt dough dozen draft drain drama dream dress drift drill drink drive eager eagle early ' +
    'earth eight elbow elder empty enemy enjoy enter equal error event every exact exist extra faint fairy faith false fancy feast fence ' +
    'ferry fever fiber field fifty fight final first flame flash fleet flesh float flood floor flour fluid flute focus force forge forth ' +
    'found frame fresh front frost fruit funny ghost giant glass globe glory glove grace grade grain grand grape graph grass great green ' +
    'greet grill group guard guess guest guide habit happy harsh haste heart heavy hedge hello hobby honey horse hotel house human humor ' +
    'hurry ideal image index inner input ivory jelly jewel joint judge juice karma kayak knife knock label labor large laser later laugh ' +
    'layer learn lemon level lever light limit linen liver local logic loose lucky lunar lunch magic major maple march match maybe mayor ' +
    'medal melon mercy merry metal meter might minor model money month moral motor mount mouse mouth movie music naval nerve never night ' +
    'noble noise north novel nurse ocean offer olive onion opera orbit order organ other outer owner paint panel panic paper party pasta ' +
    'patch pause peace peach pearl pedal phase phone photo piano piece pilot pitch pizza place plain plane plant plate plaza point polar ' +
    'porch pound power press price pride prime print prize proof proud pulse punch pupil puppy queen quest quick quiet quite quote radar ' +
    'radio raise ranch range rapid raven reach ready realm rebel relax reply rider ridge rifle right rigid rival river roast robot rocky ' +
    'rough round route royal rural salad sauce scale scarf scene scent scout screw seven shade shake shape share shark sharp sheep sheet ' +
    'shelf shell shift shine shirt shock shore short shout skate skill skirt slate sleep slice slide slope small smart smell smile smoke ' +
    'snack snake solar solid solve sound south space spare spark speak speed spell spice spine spoon sport squad stack staff stage stair ' +
    'stamp stand start state steak steam steel stick still stone storm story stove straw style sugar sunny super swamp sweet swift swing ' +
    'sword table teach thank theme thick thief thing think third thorn three throw thumb tiger tight timer title toast today token tooth ' +
    'topic torch total touch tough tower track trade trail train treat trend trial tribe trick truck trunk trust truth tulip twice twist ' +
    'uncle under union unity upper urban usual vague valid value vapor vault video visit vital vivid vocal voice wagon waist watch water ' +
    'weird whale wheat wheel white whole widow world worry wrist write wrong yacht young youth zebra').split(' ');

  // Greens first, then yellows, so repeated letters are marked fairly.
  function mark(guess, answer) {
    var out = [], left = {}, i;
    for (i = 0; i < 5; i++) { if (guess[i] === answer[i]) out[i] = 'hit'; else left[answer[i]] = (left[answer[i]] || 0) + 1; }
    for (i = 0; i < 5; i++) if (!out[i]) { if (left[guess[i]]) { out[i] = 'near'; left[guess[i]]--; } else out[i] = 'miss'; }
    return out;
  }
  function fresh() {
    // Work through a shuffled list, so words do not repeat until all are used.
    var bag = P.load('words.bag', []);
    if (!Array.isArray(bag) || !bag.length) {
      bag = LIST.map(function (w, i) { return i; });
      for (var i = bag.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = bag[i]; bag[i] = bag[j]; bag[j] = t; }
    }
    var g = { word: LIST[bag.pop()] || LIST[0], guesses: [] };
    P.save('words.bag', bag); P.save('words.game', g);
    return g;
  }
  function ended(g) { return g.guesses.length === TRIES || g.guesses[g.guesses.length - 1] === g.word; }
  function note() {
    var g = P.load('words.game', null), s = P.load('words.stats', null);
    if (g && g.guesses.length && !ended(g)) return g.guesses.length + ' of ' + TRIES;
    return s && s.streak ? 'Streak ' + s.streak : '';
  }

  function open() {
    var g = P.load('words.game', null) || fresh(), typed = '';
    var grid = el('div.grid'), foot = el('div');

    function press(k) {
      if (ended(g)) return;
      if (k === 'del') typed = typed.slice(0, -1);
      else if (k === 'enter') {
        if (typed.length < 5) { P.toast('Five letters needed'); return; }
        g.guesses.push(typed); typed = '';
        P.save('words.game', g);
        if (ended(g)) finish(); else P.beep(520, 70, 'sine');
      } else if (typed.length < 5) typed += k;
      draw();
    }
    function finish() {
      var won = g.guesses[g.guesses.length - 1] === g.word, s = P.load('words.stats', { played: 0, won: 0, streak: 0, best: 0 });
      s.played++;
      if (won) { s.won++; s.streak++; s.best = Math.max(s.best, s.streak); } else s.streak = 0;
      P.save('words.stats', s);
      P.beep(won ? 660 : 300, 350, 'sine', won ? 1320 : 150);
    }
    function draw() {
      var known = {}, rank = { miss: 1, near: 2, hit: 3 }, r, i;
      grid.textContent = ''; foot.textContent = '';
      for (r = 0; r < TRIES; r++) {
        var word = g.guesses[r] || (r === g.guesses.length ? typed : ''), marks = g.guesses[r] ? mark(word, g.word) : null, line = el('div.line');
        for (i = 0; i < 5; i++) {
          line.appendChild(el('div.cell' + (marks ? '.' + marks[i] : word[i] ? '.typed' : ''), null, (word[i] || '').toUpperCase()));
          if (marks && !(rank[known[word[i]]] >= rank[marks[i]])) known[word[i]] = marks[i];
        }
        if (marks) {
          line.setAttribute('role', 'img');
          line.setAttribute('aria-label', word.split('').map(function (ch, n) { return ch + ' ' + { hit: 'correct', near: 'wrong place', miss: 'not in word' }[marks[n]]; }).join(', '));
        }
        grid.appendChild(line);
      }
      if (ended(g)) {
        var won = g.guesses[g.guesses.length - 1] === g.word, s = P.load('words.stats', { played: 0, won: 0, streak: 0, best: 0 });
        foot.className = 'result';
        foot.appendChild(el('b', null, won ? 'Got it in ' + g.guesses.length : 'It was ' + g.word.toUpperCase()));
        foot.appendChild(el('span.sub', null, 'Won ' + s.won + ' of ' + s.played + ', streak ' + s.streak + ', best streak ' + s.best));
        foot.appendChild(el('button.big', { onclick: function () { g = fresh(); typed = ''; draw(); } }, 'Next word'));
        return;
      }
      foot.className = 'keys';
      ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].forEach(function (letters, n) {
        var row = letters.split('').map(function (k) {
          return el('button.key' + (known[k] ? '.' + known[k] : ''), { onclick: function () { press(k); } }, k.toUpperCase());
        });
        if (n === 2) {
          row.unshift(el('button.key.wide', { onclick: function () { press('enter'); } }, 'Enter'));
          row.push(el('button.key.wide', { 'aria-label': 'Delete', onclick: function () { press('del'); } }, P.icon('del', 22)));
        }
        foot.appendChild(el('div', null, row));
      });
    }
    function key(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[a-z]$/i.test(e.key)) press(e.key.toLowerCase());
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') press('enter');
    }
    window.addEventListener('keydown', key);
    draw();
    P.show(el('div.screen.s-words', null, P.bar('Words', P.exit), grid, foot), function () { window.removeEventListener('keydown', key); });
  }
  return { open: open, note: note, mark: mark, list: LIST };
})();
