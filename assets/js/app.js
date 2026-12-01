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

  /* ---------- Musique : morceau original « Protocole Nocturne », chargé seulement à la demande ---------- */
  var music = (function () {
    var el = null, fadeT = null;
    function fade(to, done) {
      clearInterval(fadeT);
      fadeT = setInterval(function () {
        var v = el.volume + (to > el.volume ? 0.04 : -0.04);
        if ((to > el.volume && v >= to) || (to <= el.volume && v <= to)) { el.volume = to; clearInterval(fadeT); if (done) done(); }
        else el.volume = Math.max(0, Math.min(1, v));
      }, 60);
    }
    return {
      start: function () {
        if (!el) {
          el = new Audio();
          el.src = el.canPlayType('audio/ogg; codecs="vorbis"') ? 'assets/audio/protocole_nocturne.ogg' : 'assets/audio/protocole_nocturne.mp3';
          el.loop = true; el.preload = 'auto';
        }
        el.volume = 0;
        var p = el.play(); if (p && p.catch) p.catch(function () { musicOn = false; syncButtons(); });
        fade(0.45);
      },
      stop: function () { if (el) fade(0, function () { el.pause(); }); }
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
  var vid = document.getElementById('avatar-video');
  if (vid) {
    // Safari ne gère pas la transparence des vidéos WebM : on bascule sur une image animée
    var isSafari = /^((?!chrome|chromium|android|crios|fxios).)*safari/i.test(navigator.userAgent);
    if (isSafari || !vid.canPlayType('video/webm; codecs="vp9"')) {
      var img = new Image();
      img.className = 'holo__avatar'; img.width = 540; img.height = 960;
      img.alt = vid.getAttribute('aria-label');
      img.src = reduceMotion ? 'assets/img/avatar3d-poster.webp' : 'assets/img/avatar3d-anim.webp';
      vid.replaceWith(img);
    } else if (reduceMotion) {
      vid.removeAttribute('autoplay'); vid.pause();
    }
  }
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
