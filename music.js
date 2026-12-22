// Music: plays songs saved inside Pocket. Files live in IndexedDB, so they work offline.
Pocket.apps.music = (function () {
  var P = Pocket, el = P.el;
  var audio = new Audio(), songs = null, queue = [], now = null, url = '', unlocked = false, watching = null, wanted = 0;
  var opts = P.load('music.opts', { shuffle: false, repeat: 'off' });
  audio.preload = 'auto';

  /* Storage: "songs" holds titles and artwork, "files" the audio itself. */
  var opening = null;
  function db() {
    if (!opening) opening = new Promise(function (ok, no) {
      var r = indexedDB.open('pocket-music', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('songs', { keyPath: 'id' }); r.result.createObjectStore('files'); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { opening = null; no(r.error); };
    });
    return opening;
  }
  function run(mode, work) {
    return db().then(function (d) {
      return new Promise(function (ok, no) {
        var t = d.transaction(['songs', 'files'], mode), req = work(t.objectStore('songs'), t.objectStore('files'));
        t.oncomplete = function () { ok(req && req.result); };
        t.onerror = t.onabort = function () { no(t.error || (req && req.error)); };
      });
    });
  }
  function byTitle(a, b) { return a.title.toLowerCase() < b.title.toLowerCase() ? -1 : 1; }
  function library() {
    if (songs) return Promise.resolve(songs);
    return run('readonly', function (s) { return s.getAll(); }).then(function (list) { songs = list.sort(byTitle); return songs; });
  }

  /* Titles, artists and covers from ID3 tags (MP3). Anything else uses the file name. */
  function tags(buffer) {
    var b = new Uint8Array(buffer), out = {}, ver = b[3];
    if (b[0] !== 73 || b[1] !== 68 || b[2] !== 51 || ver < 3 || ver > 4) return out;
    function safe(i) { return (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3]; }
    function plain(i) { return ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0; }
    var end = Math.min(b.length, 10 + safe(6)), at = 10;
    if (b[5] & 64) at += ver === 4 ? safe(10) : plain(10) + 4;
    while (at + 10 < end && b[at]) {
      var id = String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]), size = ver === 4 ? safe(at + 4) : plain(at + 4), from = at + 10, to = from + size;
      if (!size || to > end) break;
      if (id === 'TIT2' || id === 'TPE1') {
        var text = new TextDecoder(['windows-1252', b[from + 1] === 254 ? 'utf-16be' : 'utf-16le', 'utf-16be', 'utf-8'][b[from]] || 'utf-8').decode(b.subarray(from + 1, to));
        out[id === 'TIT2' ? 'title' : 'artist'] = text.replace(/\ufeff/g, '').split('\u0000')[0].trim();
      } else if (id === 'APIC' && !out.art) {
        var enc = b[from], i = from + 1, mime = '';
        while (i < to && b[i]) mime += String.fromCharCode(b[i++]);
        i += 2; // end of type, then picture kind
        if (enc === 1 || enc === 2) { while (i < to && (b[i] || b[i + 1])) i += 2; i += 2; } else { while (i < to && b[i]) i++; i++; }
        if (i < to) out.art = new Blob([b.subarray(i, to)], { type: mime.indexOf('/') > 0 ? mime : 'image/jpeg' });
      }
      at = to;
    }
    return out;
  }
  // Covers can be megabytes, so keep a small square copy.
  function shrink(blob) {
    return new Promise(function (ok) {
      if (!blob) return ok('');
      var img = new Image(), u = URL.createObjectURL(blob);
      img.onload = function () {
        var c = document.createElement('canvas'), n = Math.min(img.width, img.height);
        c.width = c.height = 440;
        c.getContext('2d').drawImage(img, (img.width - n) / 2, (img.height - n) / 2, n, n, 0, 0, 440, 440);
        URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = function () { URL.revokeObjectURL(u); ok(''); };
      img.src = u;
    });
  }
  function read(file) {
    return new Promise(function (ok, no) {
      var r = new FileReader();
      r.onload = function () { ok(r.result); }; r.onerror = function () { no(r.error); };
      r.readAsArrayBuffer(file);
    });
  }
  function addOne(file) {
    var type = file.type || { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav' }[file.name.split('.').pop().toLowerCase()] || '';
    if (type.indexOf('audio/') !== 0) return Promise.reject(new Error('type'));
    return read(file).then(function (data) {
      var t = tags(data), name = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' '), dash = name.indexOf(' - ');
      return shrink(t.art).then(function (art) {
        var song = {
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
          title: t.title || (dash > 0 ? name.slice(dash + 3) : name), artist: t.artist || (dash > 0 ? name.slice(0, dash) : ''),
          art: art, type: type, size: file.size
        };
        return run('readwrite', function (s, f) { f.put(data, song.id); return s.put(song); }).then(function () { songs.push(song); songs.sort(byTitle); });
      });
    });
  }
  function add(files, done) {
    var list = Array.prototype.slice.call(files), added = 0, bad = 0, full = false;
    // One at a time, so memory never holds more than one song.
    list.reduce(function (chain, f, i) {
      return chain.then(function () {
        if (full) return;
        if (list.length > 1) P.toast('Adding ' + (i + 1) + ' of ' + list.length);
        return addOne(f).then(function () { added++; }, function (e) { if (e && e.name === 'QuotaExceededError') full = true; else bad++; });
      });
    }, library()).then(function () {
      if (now) line(now.id);
      P.toast(full ? 'Storage is full. Added ' + added + ' of ' + list.length : bad ? 'Added ' + added + ', could not add ' + bad : added === 1 ? 'Song added' : added + ' songs added');
      done();
    }, function () { P.toast('This browser will not let Pocket store songs'); });
  }

  /* Playback */
  function find(id) { return songs.filter(function (s) { return s.id === id; })[0]; }
  function line(first) {
    queue = songs.map(function (s) { return s.id; });
    if (!opts.shuffle) return;
    for (var i = queue.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = queue[i]; queue[i] = queue[j]; queue[j] = t; }
    if (first) { queue.splice(queue.indexOf(first), 1); queue.unshift(first); }
  }
  // Loading a song takes a moment, and iOS only allows sound that starts inside a tap.
  // Playing a blip of silence straight away unlocks the player for everything after it.
  function unlock() {
    if (unlocked) return;
    unlocked = true;
    var b = new Uint8Array(844), v = new DataView(b.buffer);
    [[0, 'RIFF'], [8, 'WAVEfmt '], [36, 'data']].forEach(function (p) { p[1].split('').forEach(function (c, i) { b[p[0] + i] = c.charCodeAt(0); }); });
    v.setUint32(4, 836, true); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); v.setUint32(40, 800, true);
    b.fill(128, 44);
    url = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
    audio.src = url;
    start();
  }
  function start() { var p = audio.play(); if (p) p.catch(function () { changed(); }); }
  function play(id, keepOrder) {
    var song = find(id), ask = ++wanted;
    if (!song) return;
    unlock();
    if (!keepOrder || queue.indexOf(id) < 0) line(id);
    now = song; changed();
    run('readonly', function (s, f) { return f.get(id); }).then(function (data) {
      if (ask !== wanted) return; // another song was picked meanwhile
      if (!data) throw new Error('missing');
      var old = url;
      url = URL.createObjectURL(new Blob([data], { type: song.type }));
      audio.src = url; start();
      if (old) URL.revokeObjectURL(old);
      if ('mediaSession' in navigator && window.MediaMetadata) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: song.title, artist: song.artist, artwork: song.art ? [{ src: song.art, sizes: '440x440', type: 'image/jpeg' }] : [] });
      }
    }).catch(function () { P.toast('Could not open that song'); });
  }
  function toggle() { if (!now) return; if (audio.paused) start(); else audio.pause(); }
  function skip(by, auto) {
    if (!now || !queue.length) return;
    if (by < 0 && audio.currentTime > 3) { audio.currentTime = 0; return; }
    var i = queue.indexOf(now.id) + by;
    if (auto && i >= queue.length && opts.repeat !== 'all') { audio.currentTime = 0; changed(); return; }
    play(queue[(i + queue.length) % queue.length], true);
  }
  function stop() { wanted++; audio.pause(); audio.removeAttribute('src'); audio.load(); if (url) URL.revokeObjectURL(url); url = ''; unlocked = false; now = null; queue = []; changed(); }
  audio.addEventListener('ended', function () {
    if (!now || audio.duration < 0.2) return; // the unlocking blip
    if (opts.repeat === 'one') { audio.currentTime = 0; start(); } else skip(1, true);
  });
  audio.addEventListener('error', function () { if (now && audio.getAttribute('src')) P.toast('This phone cannot play ' + now.title); });
  ['play', 'pause', 'timeupdate', 'loadedmetadata'].forEach(function (n) { audio.addEventListener(n, function () { changed(); }); });
  if ('mediaSession' in navigator) [['previoustrack', -1], ['nexttrack', 1]].forEach(function (a) { try { navigator.mediaSession.setActionHandler(a[0], function () { skip(a[1]); }); } catch (e) { /* not supported */ } });
  function changed() { if (watching) watching(); }

  /* Screens */
  function cover(song, cls) {
    var c = el('span.cover.' + cls);
    if (song && song.art) c.style.backgroundImage = 'url(' + song.art + ')'; else c.appendChild(P.icon('music', cls === 'large' ? 88 : 24));
    return c;
  }
  function time(s) { s = isFinite(s) ? Math.floor(s) : 0; return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + s % 60; }
  function playing() { return !audio.paused && !audio.ended; }

  // Bar at the bottom of home and the song list. Returns null when nothing is loaded.
  function mini(from) {
    if (!now) return null;
    var btn = el('button.mini-btn', { onclick: toggle });
    var box = el('div.mini', null, el('button.mini-main', { 'aria-label': 'Now playing', onclick: function () { player(from); } }), btn,
      el('button.mini-btn', { 'aria-label': 'Next song', onclick: function () { skip(1); } }, P.icon('next', 26)));
    var shown = null, was = null;
    box.update = function () {
      var main = box.firstChild, on = playing();
      if (!now) { if (box.parentNode) box.parentNode.removeChild(box); return; }
      if (shown !== now) { shown = now; main.textContent = ''; main.appendChild(cover(now, 'small')); main.appendChild(el('span.grow', null, el('b.one', null, now.title), el('span.sub.one', null, now.artist))); }
      if (was !== on) { was = on; btn.textContent = ''; btn.appendChild(P.icon(on ? 'pause' : 'play', 28)); btn.setAttribute('aria-label', on ? 'Pause' : 'Play'); }
    };
    box.update();
    return box;
  }
  function watch(fn) { watching = fn; }
  function unwatch() { watching = null; }

  function open(from, editing) {
    var back = from || P.home, body = el('div.body'), foot = el('div'), bar = null, marked = null;
    var pick = el('input.offscreen', { type: 'file', multiple: true, 'aria-label': 'Choose songs', tabIndex: -1 });
    pick.accept = 'audio/*,.mp3,.m4a,.aac,.wav';
    pick.onchange = function () { if (pick.files.length) add(pick.files, function () { if (screen.parentNode) open(from); }); };
    var screen = el('div.screen.s-music', null,
      P.bar('Music', back, el('button.round', { 'aria-label': 'Add songs', onclick: function () { pick.click(); } }, P.icon('plus'))), body, foot, pick);
    function update() {
      if (!bar && now) { bar = mini(function () { open(from); }); foot.appendChild(bar); }
      if (bar) bar.update();
      if (now && marked !== now.id) {
        marked = now.id;
        Array.prototype.forEach.call(body.querySelectorAll('.song'), function (r) { r.classList.toggle('current', r.songId === marked); });
      }
    }
    P.show(screen, unwatch);
    watch(update);
    library().then(function (list) {
      if (!screen.parentNode) return;
      if (!list.length) {
        body.appendChild(el('div.empty', null, P.icon('music', 64), el('b', null, 'No songs yet'),
          el('p', null, 'Add MP3 or M4A files from the Files app. They are saved inside Pocket and play with no Wi-Fi.'),
          el('button.pill.accent', { onclick: function () { pick.click(); } }, 'Add songs')));
      } else {
        body.appendChild(el('div.split.tools', null,
          el('button.pill.accent', { onclick: function () { opts.shuffle = true; P.save('music.opts', opts); play(list[Math.floor(Math.random() * list.length)].id); player(function () { open(from); }); } }, P.icon('shuffle', 20), 'Shuffle all'),
          el('button.text-btn', { onclick: function () { open(from, !editing); } }, editing ? 'Done' : 'Edit')));
        body.appendChild(el('div.card', null, list.map(function (s) {
          var main = el('button.song', { onclick: function () { play(s.id); player(function () { open(from); }); } }, cover(s, 'small'),
            el('span.grow', null, el('b.one', null, s.title), el('span.sub.one', null, s.artist || 'Unknown artist')));
          main.songId = s.id; main.disabled = !!editing;
          return el('div.song-row', null, main, editing && P.confirmButton('.remove', 'Remove', 'Sure?', function () {
            run('readwrite', function (a, f) { f.delete(s.id); return a.delete(s.id); }).then(function () {
              songs = songs.filter(function (x) { return x.id !== s.id; });
              queue = queue.filter(function (x) { return x !== s.id; });
              if (now && now.id === s.id) stop();
              open(from, songs.length > 0);
            });
          }));
        })));
        var mb = list.reduce(function (n, s) { return n + s.size; }, 0) / 1048576;
        body.appendChild(el('p.hint', null, list.length + (list.length === 1 ? ' song, ' : ' songs, ') + (mb < 10 ? mb.toFixed(1) : Math.round(mb)) + ' MB. Songs pause when you lock the phone or leave Pocket.'));
      }
      if (/iPhone|iPad|iPod/.test(navigator.userAgent)) body.appendChild(el('div.card', null, el('a.row.accent-ink', { href: 'music://' }, 'Open the iPhone Music app')));
      update();
    }, function () { body.appendChild(el('p.hint', null, 'This browser will not let Pocket store songs.')); });
  }

  function player(from, direct) {
    var back = from || function () { open(); }, dragging = false, shown = null, was = null;
    var art = el('div.art-box'), title = el('b.one'), artist = el('span.one');
    var seek = el('input.seek', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Position in song' });
    var a = el('span'), b = el('span'), big = el('button.play-btn', { onclick: toggle });
    function fill() { seek.style.backgroundSize = seek.value / 10 + '% 100%'; }
    seek.oninput = function () { dragging = true; a.textContent = time(audio.duration * seek.value / 1000); fill(); };
    seek.onchange = function () { dragging = false; if (isFinite(audio.duration)) audio.currentTime = audio.duration * seek.value / 1000; };
    function mode(name, label, get, next) {
      var m = el('button.mode');
      function paint() { var v = get(); m.className = 'mode' + (v ? ' on' : ''); m.textContent = ''; m.appendChild(P.icon(name, 20)); m.appendChild(document.createTextNode(label())); m.setAttribute('aria-pressed', String(!!v)); }
      m.onclick = function () { next(); P.save('music.opts', opts); paint(); };
      paint(); return m;
    }
    function update() {
      if (!now) return;
      if (shown !== now) {
        shown = now; art.textContent = ''; art.appendChild(cover(now, 'large'));
        title.textContent = now.title; artist.textContent = now.artist || 'Unknown artist';
      }
      var on = playing(), d = isFinite(audio.duration) ? audio.duration : 0;
      if (was !== on) { was = on; big.textContent = ''; big.appendChild(P.icon(on ? 'pause' : 'play', 38)); big.setAttribute('aria-label', on ? 'Pause' : 'Play'); }
      if (!dragging) { seek.value = d ? audio.currentTime / d * 1000 : 0; a.textContent = time(audio.currentTime); b.textContent = '-' + time(d - audio.currentTime); fill(); }
    }
    P.show(el('div.screen.s-music', null, P.bar('Now Playing', back, direct && el('button.round', { 'aria-label': 'All songs', onclick: function () { open(from); } }, P.icon('list'))), el('div.player', null, art,
      el('div.track', null, title, artist),
      el('div', null, seek, el('div.times', null, a, b)),
      el('div.controls', null, el('button.skip', { 'aria-label': 'Previous song', onclick: function () { skip(-1); } }, P.icon('prev', 34)), big,
        el('button.skip', { 'aria-label': 'Next song', onclick: function () { skip(1); } }, P.icon('next', 34))),
      el('div.modes', null,
        mode('shuffle', function () { return 'Shuffle'; }, function () { return opts.shuffle; }, function () { opts.shuffle = !opts.shuffle; if (now) line(now.id); }),
        mode('repeat', function () { return opts.repeat === 'one' ? 'Repeat one' : 'Repeat'; }, function () { return opts.repeat !== 'off'; },
          function () { opts.repeat = { off: 'all', all: 'one', one: 'off' }[opts.repeat]; })))), unwatch);
    watch(update); update();
  }

  function clear() {
    stop(); songs = [];
    return run('readwrite', function (s, f) { f.clear(); return s.clear(); }).catch(function () {});
  }
  return { open: function (from, straightToSong) { if (straightToSong && now) player(from, true); else open(from); }, state: function () { return now && { id: now.id, title: now.title, artist: now.artist, playing: playing() }; }, toggle: toggle, watch: watch, unwatch: unwatch, clear: clear, tags: tags, audio: audio };
})();
