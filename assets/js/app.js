/* pdsp.fr — onglets, effets et audio.
   Tous les sons et la musique sont synthétisés en direct (Web Audio), aucun fichier audio.
   Audio coupé par défaut ; le choix est mémorisé dans le navigateur. */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.getElementById('annee').textContent = new Date().getFullYear();

  /* ---------- Préférences (localStorage peut être indisponible) ---------- */
  function getPref(key) { try { return localStorage.getItem(key) === '1'; } catch (e) { return false; } }
  function setPref(key, on) { try { localStorage.setItem(key, on ? '1' : '0'); } catch (e) { /* rien */ } }

  /* ====================================================================
     AUDIO
     ==================================================================== */
  var ctx = null, master = null, sfxOn = getPref('pdsp-sfx'), musicOn = false;

  function ensureCtx() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function blip(freq, dur, type, vol, slideTo) {
    if (!sfxOn || !ensureCtx()) return;
    var t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.05, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  var sfx = {
    hover: function () { blip(2400, 0.035, 'square', 0.018); },
    click: function () { blip(880, 0.07, 'sawtooth', 0.05, 440); setTimeout(function () { blip(1320, 0.05, 'square', 0.03); }, 45); },
    tab:   function () { blip(300, 0.16, 'sawtooth', 0.05, 1600); },
    on:    function () { blip(660, 0.06, 'square', 0.04); setTimeout(function () { blip(990, 0.08, 'square', 0.04); }, 70); }
  };

  /* ---------- Musique : boucle synthwave sombre générée à la volée ---------- */
  var music = (function () {
    var bus, timer = null, step = 0, nextTime = 0;
    var BPM = 96, STEP = 60 / BPM / 4;               // doubles-croches
    // Progression La m – Fa – Do – Sol (fréquences des basses)
    var bass = [55.00, 43.65, 65.41, 49.00];
    var chords = [[220.00, 261.63, 329.63], [174.61, 220.00, 261.63], [196.00, 261.63, 329.63], [196.00, 246.94, 293.66]];
    var arp = [0, 1, 2, 1, 2, 0, 1, 2];

    function noiseBuffer() {
      var b = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return b;
    }
    var nb = null;

    function voice(freq, t, dur, type, vol, cutoff, dest) {
      var o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = type; o.frequency.value = freq;
      f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 6;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f); f.connect(g); g.connect(dest);
      o.start(t); o.stop(t + dur + 0.05);
    }
    function hat(t, vol) {
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = nb; f.type = 'highpass'; f.frequency.value = 7000;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      s.connect(f); f.connect(g); g.connect(bus); s.start(t); s.stop(t + 0.06);
    }
    function kick(t) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
      g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.32);
    }
    function schedule() {
      while (nextTime < ctx.currentTime + 0.15) {
        var bar = Math.floor(step / 16) % 4, s = step % 16, t = nextTime;
        var sweep = 500 + 400 * Math.sin(step / 40);
        if (s % 2 === 0) voice(bass[bar], t, STEP * 1.8, 'sawtooth', 0.16, sweep, bus);
        if (s % 4 === 0) kick(t);
        if (s % 4 === 2) hat(t, 0.05);
        if (s % 2 === 1) hat(t, 0.02);
        if (s % 2 === 0) voice(chords[bar][arp[(s / 2) % 8] % 3] * 2, t, STEP * 1.5, 'square', 0.035, 2400, bus);
        if (s === 0) chords[bar].forEach(function (fr) {
          voice(fr, t, STEP * 16, 'sawtooth', 0.03, 900, bus);
          voice(fr * 1.006, t, STEP * 16, 'sawtooth', 0.03, 900, bus);
        });
        nextTime += STEP; step++;
      }
    }
    return {
      start: function () {
        if (!ensureCtx() || timer) return;
        nb = nb || noiseBuffer();
        bus = ctx.createGain(); bus.gain.value = 0.0001; bus.connect(master);
        bus.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + 1.5);
        step = 0; nextTime = ctx.currentTime + 0.05;
        timer = setInterval(schedule, 40); schedule();
      },
      stop: function () {
        if (!timer) return;
        clearInterval(timer); timer = null;
        var b = bus; b.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
        setTimeout(function () { b.disconnect(); }, 1200);
      }
    };
  })();

  var sfxBtn = document.getElementById('sfx-toggle');
  var musicBtn = document.getElementById('music-toggle');
  function syncButtons() {
    sfxBtn.setAttribute('aria-pressed', String(sfxOn));
    musicBtn.setAttribute('aria-pressed', String(musicOn));
  }
  sfxBtn.addEventListener('click', function () {
    sfxOn = !sfxOn; setPref('pdsp-sfx', sfxOn); syncButtons();
    if (sfxOn) sfx.on();
  });
  musicBtn.addEventListener('click', function () {
    musicOn = !musicOn; setPref('pdsp-music', musicOn); syncButtons();
    if (musicOn) music.start(); else music.stop();
  });
  syncButtons();
  // La musique ne démarre jamais seule : les navigateurs l'interdisent et c'est plus poli.
  // Si elle était activée lors de la dernière visite, elle reprend au premier clic.
  if (getPref('pdsp-music')) {
    document.addEventListener('pointerdown', function once() {
      document.removeEventListener('pointerdown', once);
      if (!musicOn) { musicOn = true; syncButtons(); music.start(); }
    });
  }

  // Sons au survol / clic des éléments interactifs
  document.addEventListener('pointerover', function (e) {
    var el = e.target.closest('a, button');
    if (el && !el.contains(e.relatedTarget)) sfx.hover();
  });
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-sfx="click"], .card a');
    if (el) sfx.click();
  });

  /* ====================================================================
     TEXTE « DÉCODÉ »
     ==================================================================== */
  var GLYPHS = '01<>/\\[]{}#$%&*+=?ABCDEF';
  function decode(el) {
    if (reduceMotion) return;
    var final = el.getAttribute('data-final') || el.textContent;
    el.setAttribute('data-final', final);
    var frame = 0, total = 14;
    clearInterval(el._t);
    el._t = setInterval(function () {
      var out = '', reveal = Math.floor(final.length * frame / total);
      for (var i = 0; i < final.length; i++) {
        var ch = final[i];
        out += (i < reveal || ch === ' ') ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
      if (++frame > total) { clearInterval(el._t); el.textContent = final; }
    }, 28);
  }

  /* ====================================================================
     ONGLETS
     ==================================================================== */
  var panels = Array.prototype.slice.call(document.querySelectorAll('.panel'));
  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
  var ids = panels.map(function (p) { return p.id; });

  function show(id, opts) {
    opts = opts || {};
    if (ids.indexOf(id) === -1) id = 'profil';
    panels.forEach(function (p) {
      var on = p.id === id;
      p.hidden = !on;
      if (on) {
        p.classList.remove('is-entering'); void p.offsetWidth; p.classList.add('is-entering');
        p.querySelectorAll('[data-decode]').forEach(decode);
      }
    });
    tabs.forEach(function (t) {
      var on = t.getAttribute('aria-controls') === id;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    if (!opts.silent) sfx.tab();
    if (opts.focus) { var h = document.getElementById(id); h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    if (opts.push && location.hash !== '#' + id) history.pushState(null, '', '#' + id);
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  document.addEventListener('click', function (e) {
    var link = e.target.closest('[data-tab-link]');
    if (!link) return;
    e.preventDefault();
    show(link.getAttribute('data-tab-link'), { push: true });
  });

  // Flèches gauche/droite entre les onglets
  document.querySelector('[role="tablist"]').addEventListener('keydown', function (e) {
    var i = tabs.indexOf(document.activeElement);
    if (i === -1) return;
    var next = null;
    if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
    if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
    if (e.key === 'Home') next = tabs[0];
    if (e.key === 'End') next = tabs[tabs.length - 1];
    if (next) { e.preventDefault(); next.focus(); show(next.getAttribute('aria-controls'), { push: true }); }
  });

  window.addEventListener('popstate', function () { show(location.hash.slice(1), { silent: true }); });
  show(location.hash.slice(1), { silent: true });

  /* ====================================================================
     AVATAR : suit la souris, saute au clic
     ==================================================================== */
  var holo = document.getElementById('holo');
  if (holo && !reduceMotion) {
    window.addEventListener('pointermove', function (e) {
      var r = holo.getBoundingClientRect();
      var dx = (e.clientX - (r.left + r.width / 2)) / window.innerWidth;
      var dy = (e.clientY - (r.top + r.height / 2)) / window.innerHeight;
      holo.style.setProperty('--ry', (dx * 18).toFixed(2) + 'deg');
      holo.style.setProperty('--rx', (-dy * 8).toFixed(2) + 'deg');
    });
    holo.addEventListener('click', function () {
      holo.classList.remove('is-hop'); void holo.offsetWidth; holo.classList.add('is-hop');
      blip(520, 0.12, 'square', 0.05, 1040);
    });
  }

  /* ====================================================================
     DÉMARRAGE
     ==================================================================== */
  var boot = document.getElementById('boot');
  if (boot) {
    var done = function () { boot.classList.add('is-done'); setTimeout(function () { boot.remove(); }, 400); };
    if (reduceMotion) boot.remove(); else setTimeout(done, 1100);
    boot.addEventListener('click', done);
  }
})();
