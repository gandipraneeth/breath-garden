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
    status: document.getElementById('status'),
    statSessions: document.getElementById('stat-sessions'),
    statStreak: document.getElementById('stat-streak'),
    statLongest: document.getElementById('stat-longest'),
    patternBtns: Array.prototype.slice.call(document.querySelectorAll('.pattern-btn')),
    lengthBtns: Array.prototype.slice.call(document.querySelectorAll('.length-btn'))
  };

  var reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  var state = {
    pattern: core.getPattern('box'),
    totalSeconds: 60,
    elapsed: 0,          // seconds banked before the current run segment
    startedAt: null,     // performance.now() when the current segment began
    running: false,
    finished: false,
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

  function playTone(label) {
    if (!els.toneToggle.checked) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      var now = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = TONE_FREQUENCIES[label] || 330;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 1);
    } catch (e) { /* audio is optional decoration */ }
  }

  // ---------- Session engine ----------

  function currentElapsed() {
    if (!state.running || state.startedAt === null) return state.elapsed;
    return state.elapsed + (performance.now() - state.startedAt) / 1000;
  }

  function render(elapsed) {
    var info = core.phaseAt(state.pattern, elapsed, { reducedMotion: reducedMotionQuery.matches });
    var progress = core.sessionProgress(elapsed, state.totalSeconds);

    els.circle.style.transform = 'scale(' + info.scale.toFixed(3) + ')';
    els.phase.textContent = state.finished ? 'Complete 🌿' : (state.running || elapsed > 0 ? info.label : 'Ready');
    els.countdown.textContent = state.running || elapsed > 0 ? String(Math.ceil(info.phaseRemaining)) : '—';
    els.timeLeft.textContent = core.formatTime(state.totalSeconds - elapsed);
    els.cycles.textContent = String(core.cyclesCompleted(state.pattern, elapsed));
    els.patternName.textContent = state.pattern.name;
    els.ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - progress));
    els.progressFill.style.width = (progress * 100).toFixed(1) + '%';
    els.progressBar.setAttribute('aria-valuenow', String(Math.round(progress * 100)));

    var phaseKey = info.cycleIndex + ':' + info.phaseIndex;
    if (state.running && phaseKey !== state.lastPhaseKey) {
      state.lastPhaseKey = phaseKey;
      playTone(info.label);
    }
  }

  function tick() {
    if (!state.running) return;
    var elapsed = currentElapsed();
    if (core.isSessionComplete(elapsed, state.totalSeconds)) {
      finishSession();
      return;
    }
    render(elapsed);
    state.rafId = requestAnimationFrame(tick);
  }

  function start() {
    if (state.finished) resetSession();
    state.running = true;
    state.startedAt = performance.now();
    state.lastPhaseKey = null;
    els.startPause.textContent = 'Pause';
    els.status.textContent = 'Follow the circle. Let your shoulders drop.';
    state.rafId = requestAnimationFrame(tick);
  }

  function pause() {
    state.elapsed = currentElapsed();
    state.running = false;
    state.startedAt = null;
    if (state.rafId) cancelAnimationFrame(state.rafId);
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
    state.elapsed = 0;
    state.startedAt = null;
    state.lastPhaseKey = null;
    if (state.rafId) cancelAnimationFrame(state.rafId);
    els.startPause.textContent = 'Start';
    els.status.textContent = "Press Start or hit the spacebar when you're ready.";
    render(0);
  }

  function finishSession() {
    state.elapsed = state.totalSeconds;
    state.running = false;
    state.finished = true;
    state.startedAt = null;
    if (state.rafId) cancelAnimationFrame(state.rafId);

    var stats = core.recordSession(loadStats(), new Date());
    saveStats(stats);
    renderStats();

    els.startPause.textContent = 'Start again';
    els.status.textContent = 'Session complete. Notice how you feel now. 🌿';
    render(state.elapsed);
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

  els.toneToggle.addEventListener('change', function () {
    try { window.localStorage.setItem(TONE_KEY, els.toneToggle.checked ? 'on' : 'off'); } catch (e) { /* ignore */ }
    if (els.toneToggle.checked) playTone('Inhale');
  });

  document.addEventListener('keydown', function (event) {
    if (event.code !== 'Space' && event.key !== ' ') return;
    var target = event.target;
    var tag = target && target.tagName ? target.tagName.toLowerCase() : '';
    if (tag === 'input' && target.type !== 'checkbox') return;
    if (tag === 'textarea' || tag === 'select') return;
    event.preventDefault();
    toggle();
  });

  // ---------- Init ----------

  try {
    if (window.localStorage.getItem(TONE_KEY) === 'off') els.toneToggle.checked = false;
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

  var deferredPrompt = null;
  var installed = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  function refreshInstallButton() {
    installBtn.hidden = installed || !deferredPrompt;
  }

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferredPrompt = event;
    refreshInstallButton();
  });

  installBtn.addEventListener('click', function () {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function () {
      deferredPrompt = null;
      refreshInstallButton();
    });
  });

  window.addEventListener('appinstalled', function () {
    installed = true;
    deferredPrompt = null;
    refreshInstallButton();
  });

  refreshInstallButton();
})();
