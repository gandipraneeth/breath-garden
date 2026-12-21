/*
 * Breath Garden — browser UI
 * All timing/scale/streak math lives in core.js; this file only
 * wires it to the page, the animation loop, tones, and storage.
 */
(function () {
  'use strict';

  var core = window.BreathGardenCore;
  if (!core) return;

  var STATS_KEY = 'breath-garden-stats-v1';
  var TONE_KEY = 'breath-garden-tones-v1';
  var SKY_KEY = 'breath-garden-sky-v1';
  var RING_CIRCUMFERENCE = 2 * Math.PI * 108;

  var els = {
    circle: document.getElementById('breath-circle'),
    phase: document.getElementById('phase-label'),
    countdown: document.getElementById('countdown'),
    timeLeft: document.getElementById('time-left'),
    cycles: document.getElementById('cycles'),
    patternName: document.getElementById('pattern-name'),
    ring: document.getElementById('ring-progress'),
    progressBar: document.getElementById('progress-bar'),
    progressFill: document.getElementById('progress-fill'),
    startPause: document.getElementById('start-pause'),
    reset: document.getElementById('reset'),
    toneToggle: document.getElementById('tone-toggle'),
    skyToggle: document.getElementById('sky-toggle'),
    skyCanvas: document.getElementById('sky-canvas'),
    status: document.getElementById('status'),
    statSessions: document.getElementById('stat-sessions'),
    statStreak: document.getElementById('stat-streak'),
    statLongest: document.getElementById('stat-longest'),
    patternBtns: Array.prototype.slice.call(document.querySelectorAll('.pattern-btn')),
    lengthBtns: Array.prototype.slice.call(document.querySelectorAll('.length-btn'))
  };

  // matchMedia is missing in a few embedded/legacy webviews — never assume it.
  function mediaQuery(query) {
    try {
      if (typeof window.matchMedia === 'function') return window.matchMedia(query);
    } catch (e) { /* fall through */ }
    return { matches: false };
  }

  function nowMs() {
    return (window.performance && typeof window.performance.now === 'function')
      ? window.performance.now()
      : Date.now();
  }

  var requestFrame = (typeof window.requestAnimationFrame === 'function')
    ? function (cb) { return window.requestAnimationFrame(cb); }
    : function (cb) { return window.setTimeout(function () { cb(nowMs()); }, 16); };
  var cancelFrame = (typeof window.cancelAnimationFrame === 'function')
    ? function (id) { window.cancelAnimationFrame(id); }
    : function (id) { window.clearTimeout(id); };

  var reducedMotionQuery = mediaQuery('(prefers-reduced-motion: reduce)');

  var state = {
    pattern: core.getPattern('box'),
    totalSeconds: 60,
    elapsed: 0,          // seconds banked before the current run segment
    startedAt: null,     // performance.now() when the current segment began
    running: false,
    finished: false,
    settling: false,
    lastPhaseKey: null,
    rafId: null
  };

  // ---------- Storage ----------

  function loadStats() {
    try {
      var raw = window.localStorage.getItem(STATS_KEY);
      return core.normalizeStats(raw ? JSON.parse(raw) : null);
    } catch (e) {
      return core.emptyStats();
    }
  }

  function saveStats(stats) {
    try { window.localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch (e) { /* private mode etc. */ }
  }

  function renderStats() {
    var stats = loadStats();
    els.statSessions.textContent = String(stats.completedSessions);
    els.statStreak.textContent = String(core.currentStreakFor(stats, new Date()));
    els.statLongest.textContent = String(stats.longestStreak);
  }

  // ---------- Tones (generated with WebAudio, no audio files) ----------

  var audioCtx = null;
  var TONE_FREQUENCIES = { Inhale: 392, Hold: 330, Exhale: 262 };

  function ensureAudio() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        var resumed = audioCtx.resume();
        if (resumed && typeof resumed.catch === 'function') resumed.catch(function () { /* stay silent */ });
      }
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  function playTone(label) {
    if (!els.toneToggle.checked) return;
    try {
      var ctx = ensureAudio();
      if (!ctx) return;

      var now = ctx.currentTime;
      var freq = TONE_FREQUENCIES[label] || 330;
      var gain = ctx.createGain();
      // Louder, with a soft octave harmonic: a bare low sine is easy
      // to miss on phone speakers. Peak stays gentle, just audible.
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.34, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
      gain.connect(ctx.destination);

      var osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 1.2);

      var harmonicGain = ctx.createGain();
      harmonicGain.gain.setValueAtTime(0.0001, now);
      harmonicGain.gain.exponentialRampToValueAtTime(0.10, now + 0.06);
      harmonicGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
      harmonicGain.connect(ctx.destination);

      var harmonic = ctx.createOscillator();
      harmonic.type = 'sine';
      harmonic.frequency.value = freq * 2;
      harmonic.connect(harmonicGain);
      harmonic.start(now);
      harmonic.stop(now + 0.8);
    } catch (e) { /* audio is optional decoration */ }
  }

  // ---------- Session engine ----------

  function currentElapsed() {
    if (!state.running || state.startedAt === null) return state.elapsed;
    return state.elapsed + (nowMs() - state.startedAt) / 1000;
  }

  // render() runs every animation frame, so every DOM write is guarded:
  // unchanged values are never rewritten. Besides avoiding layout work,
  // this stops the aria-live phase label from being re-announced by
  // screen readers 60 times a second.
  var lastRender = {};
  function setText(key, el, value) {
    if (lastRender[key] !== value) {
      lastRender[key] = value;
      el.textContent = value;
    }
  }
  var currentScale = 1;
  function setCircleScale(scale) {
    currentScale = scale;
    var value = 'scale(' + scale.toFixed(3) + ')';
    if (lastRender.circleScale !== value) {
      lastRender.circleScale = value;
      els.circle.style.transform = value;
    }
  }

  // ---------- Night sky ----------
  // Stars brighten with the inhale and fade with the exhale: star
  // brightness follows the same scale that drives the circle.
  var sky = { on: false, stars: [], rafId: null, ctx: null, w: 0, h: 0 };

  function buildStars() {
    var canvas = els.skyCanvas;
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    sky.w = Math.max(1, Math.round(rect.width));
    sky.h = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(sky.w * dpr);
    canvas.height = Math.round(sky.h * dpr);
    sky.ctx = canvas.getContext('2d');
    if (sky.ctx) sky.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sky.stars = [];
    var count = Math.round((sky.w * sky.h) / 900);
    var cx = sky.w / 2, cy = sky.h / 2, maxR = Math.min(cx, cy);
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var r = Math.sqrt(Math.random()) * maxR;
      sky.stars.push({
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
        rad: 0.6 + Math.random() * 1.5,
        phase: Math.random() * Math.PI * 2,
        speed: 0.4 + Math.random() * 1.1,
        hue: Math.random()
      });
    }
  }

  function drawSky(now) {
    if (!sky.on || !sky.ctx) return;
    var ctx = sky.ctx;
    ctx.clearRect(0, 0, sky.w, sky.h);
    // scale 1 (rest) → dim, 1.38 (full inhale) → bright
    var breath = Math.max(0, Math.min(1, (currentScale - 1) / 0.38));
    var base = 0.18 + breath * 0.82;
    var t = now / 1000;
    for (var i = 0; i < sky.stars.length; i++) {
      var s = sky.stars[i];
      var twinkle = reducedMotionQuery.matches ? 1 : (0.75 + 0.25 * Math.sin(t * s.speed + s.phase));
      var alpha = Math.max(0.03, Math.min(1, base * twinkle));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.hue < 0.25 ? '#a5f3fc' : (s.hue < 0.6 ? '#e0e7ff' : '#c7d2fe');
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.rad * (0.8 + breath * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function skyLoop(now) {
    if (!sky.on) { sky.rafId = null; return; }
    drawSky(now || 0);
    sky.rafId = requestFrame(skyLoop);
  }

  function setSky(on) {
    sky.on = on;
    var stage = document.getElementById('stage');
    if (stage) stage.classList.toggle('sky-on', on);
    if (on) {
      buildStars();
      if (sky.rafId === null) sky.rafId = requestFrame(skyLoop);
    }
  }

  function render(elapsed) {
    var info = core.phaseAt(state.pattern, elapsed, { reducedMotion: reducedMotionQuery.matches });
    var progress = core.sessionProgress(elapsed, state.totalSeconds);

    if (!state.settling) setCircleScale(info.scale);
    setText('phase', els.phase, state.finished ? 'Complete 🌿' : (state.running || elapsed > 0 ? info.label : 'Tap to start'));
    setText('countdown', els.countdown, state.running || elapsed > 0 ? String(Math.ceil(info.phaseRemaining)) : '—');
    setText('timeLeft', els.timeLeft, core.formatTime(state.totalSeconds - elapsed));
    setText('cycles', els.cycles, String(core.cyclesCompleted(state.pattern, elapsed)));
    setText('patternName', els.patternName, state.pattern.name);

    var dashOffset = String(Math.round(RING_CIRCUMFERENCE * (1 - progress) * 10) / 10);
    if (lastRender.dashOffset !== dashOffset) {
      lastRender.dashOffset = dashOffset;
      els.ring.style.strokeDashoffset = dashOffset;
    }
    var fillTransform = 'scaleX(' + progress.toFixed(3) + ')';
    if (lastRender.fillTransform !== fillTransform) {
      lastRender.fillTransform = fillTransform;
      els.progressFill.style.transform = fillTransform;
    }
    var ariaNow = String(Math.round(progress * 100));
    if (lastRender.ariaNow !== ariaNow) {
      lastRender.ariaNow = ariaNow;
      els.progressBar.setAttribute('aria-valuenow', ariaNow);
    }

    var phaseKey = info.cycleIndex + ':' + info.phaseIndex;
    if (state.running && phaseKey !== state.lastPhaseKey) {
      state.lastPhaseKey = phaseKey;
      playTone(info.label);
    }
  }

  // Sessions can end mid-breath (e.g. Sleep at 60s ends inside an
  // inhale). Ease the circle back to its resting size instead of
  // freezing it expanded.
  function settleCircle(fromScale) {
    if (reducedMotionQuery.matches || Math.abs(fromScale - 1) < 0.005) {
      setCircleScale(1);
      return;
    }
    state.settling = true;
    var startedAt = nowMs();
    var duration = 1200;
    function step() {
      if (!state.settling) return; // a reset/new session took over
      var t = Math.min(1, (nowMs() - startedAt) / duration);
      var eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setCircleScale(fromScale + (1 - fromScale) * eased);
      if (t < 1) {
        requestFrame(step);
      } else {
        state.settling = false;
        setCircleScale(1);
      }
    }
    requestFrame(step);
  }

  function tick() {
    if (!state.running) return;
    var elapsed = currentElapsed();
    if (core.isSessionComplete(elapsed, state.totalSeconds)) {
      finishSession();
      return;
    }
    render(elapsed);
    state.rafId = requestFrame(tick);
  }

  function start() {
    if (state.finished) resetSession();
    // Create/resume the AudioContext inside the tap/click gesture so iOS
    // Safari unlocks audio instead of leaving it suspended.
    if (els.toneToggle.checked) ensureAudio();
    state.running = true;
    state.startedAt = nowMs();
    state.lastPhaseKey = null;
    els.startPause.textContent = 'Pause';
    els.status.textContent = 'Follow the circle. Let your shoulders drop.';
    state.rafId = requestFrame(tick);
  }

  function pause() {
    state.elapsed = currentElapsed();
    state.running = false;
    state.startedAt = null;
    if (state.rafId) cancelFrame(state.rafId);
    els.startPause.textContent = 'Resume';
    els.status.textContent = 'Paused. Your place is kept.';
    render(state.elapsed);
  }

  function toggle() {
    if (state.running) pause(); else start();
  }

  function resetSession() {
    state.running = false;
    state.finished = false;
    state.settling = false;
    state.elapsed = 0;
    state.startedAt = null;
    state.lastPhaseKey = null;
    if (state.rafId) cancelFrame(state.rafId);
    els.startPause.textContent = 'Start';
    els.status.textContent = "Tap the circle or press Start when you're ready.";
    render(0);
  }

  function finishSession() {
    state.elapsed = state.totalSeconds;
    state.running = false;
    state.finished = true;
    state.startedAt = null;
    if (state.rafId) cancelFrame(state.rafId);

    var stats = core.recordSession(loadStats(), new Date());
    saveStats(stats);
    renderStats();

    els.startPause.textContent = 'Start again';
    els.status.textContent = 'Session complete. Notice how you feel now. 🌿';
    render(state.elapsed);
    settleCircle(core.phaseAt(state.pattern, state.totalSeconds,
      { reducedMotion: reducedMotionQuery.matches }).scale);
    playTone('Exhale');
  }

  // ---------- Controls ----------

  function selectPressed(buttons, chosen) {
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', b === chosen ? 'true' : 'false'); });
  }

  els.patternBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.pattern = core.getPattern(btn.getAttribute('data-pattern'));
      selectPressed(els.patternBtns, btn);
      resetSession();
      els.status.textContent = state.pattern.name + ' pattern selected. ' + state.pattern.description;
    });
  });

  els.lengthBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.totalSeconds = parseInt(btn.getAttribute('data-length'), 10) || 60;
      selectPressed(els.lengthBtns, btn);
      resetSession();
    });
  });

  els.startPause.addEventListener('click', toggle);
  els.reset.addEventListener('click', resetSession);

  // The circle is the most obvious tap target, so tapping it starts
  // and pauses too — first-time users reach for it before Start.
  var stage = document.getElementById('stage');
  if (stage) {
    stage.addEventListener('click', toggle);
    stage.addEventListener('keydown', function (event) {
      var isSpace = event.code === 'Space' || event.key === ' ' || event.keyCode === 32;
      var isEnter = event.key === 'Enter' || event.keyCode === 13;
      if (!isSpace && !isEnter) return;
      event.preventDefault();
      event.stopPropagation();
      toggle();
    });
  }

  els.toneToggle.addEventListener('change', function () {
    try { window.localStorage.setItem(TONE_KEY, els.toneToggle.checked ? 'on' : 'off'); } catch (e) { /* ignore */ }
    if (els.toneToggle.checked) playTone('Inhale');
  });

  if (els.skyToggle) {
    els.skyToggle.addEventListener('change', function () {
      try { window.localStorage.setItem(SKY_KEY, els.skyToggle.checked ? 'on' : 'off'); } catch (e) { /* ignore */ }
      setSky(els.skyToggle.checked);
    });
  }
  window.addEventListener('resize', function () { if (sky.on) buildStars(); });

  document.addEventListener('keydown', function (event) {
    var isSpace = event.code === 'Space' || event.key === ' ' ||
      event.key === 'Spacebar' || event.keyCode === 32;
    if (!isSpace || event.repeat) return;
    var target = event.target;
    var tag = target && target.tagName ? target.tagName.toLowerCase() : '';
    // If focus is on a control, Space already activates it natively
    // (Start toggles, Reset resets, the checkbox flips). Handling it
    // here too would double-fire — e.g. Space on Reset would start
    // the session instead of just resetting.
    if (tag === 'button' || tag === 'input' || tag === 'textarea' ||
        tag === 'select' || tag === 'a') return;
    if (target && target.isContentEditable) return;
    event.preventDefault();
    toggle();
  });

  // If the tab is hidden or the phone locks mid-session, pause instead
  // of letting wall-clock time silently finish the session.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && state.running) pause();
  });

  // ---------- Init ----------

  try {
    if (window.localStorage.getItem(TONE_KEY) === 'off') els.toneToggle.checked = false;
    if (els.skyToggle && window.localStorage.getItem(SKY_KEY) === 'on') {
      els.skyToggle.checked = true;
      setSky(true);
    }
  } catch (e) { /* ignore */ }

  renderStats();
  resetSession();
})();

/* ---------- PWA: offline support + install prompt ---------- */
(function () {
  'use strict';

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline support is progressive enhancement */ });
    });
  }

  var installBtn = document.getElementById('install-btn');
  if (!installBtn) return;

  function standaloneMode() {
    try {
      if (typeof window.matchMedia === 'function' &&
          window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) { /* fall through */ }
    return window.navigator.standalone === true; // iOS home-screen apps
  }

  // iOS/iPadOS Safari never fires beforeinstallprompt, so it needs the
  // manual Share → Add to Home Screen hint instead of an install button.
  function isIOS() {
    var ua = window.navigator.userAgent || '';
    if (/iPhone|iPad|iPod/i.test(ua)) return true;
    // iPadOS 13+ reports a Mac user agent but has touch points.
    return /Macintosh/i.test(ua) && (window.navigator.maxTouchPoints || 0) > 1;
  }

  var deferredPrompt = null;
  var installed = standaloneMode();
  var iosHint = document.getElementById('ios-install-hint');

  function refreshInstallButton() {
    installBtn.hidden = installed || !deferredPrompt;
    if (iosHint) iosHint.hidden = installed || !!deferredPrompt || !isIOS();
  }

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferredPrompt = event;
    refreshInstallButton();
  });

  installBtn.addEventListener('click', function () {
    if (!deferredPrompt) return;
    var promptResult = deferredPrompt.prompt();
    if (promptResult && typeof promptResult.catch === 'function') {
      promptResult.catch(function () { /* prompt unavailable */ });
    }
    if (deferredPrompt.userChoice && typeof deferredPrompt.userChoice.then === 'function') {
      deferredPrompt.userChoice.then(function () {
        deferredPrompt = null;
        refreshInstallButton();
      }).catch(function () {
        deferredPrompt = null;
        refreshInstallButton();
      });
    } else {
      deferredPrompt = null;
      refreshInstallButton();
    }
  });

  window.addEventListener('appinstalled', function () {
    installed = true;
    deferredPrompt = null;
    refreshInstallButton();
  });

  refreshInstallButton();
})();
