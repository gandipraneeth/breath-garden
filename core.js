/*
 * Breath Garden — core logic
 *
 * Pure, dependency-free helpers for breathing patterns, phase timing,
 * circle scaling, and session streaks. Written from scratch.
 * Works in the browser (window.BreathGardenCore) and in Node (require).
 */
(function (global) {
  'use strict';

  var PHASE_LABELS = ['Inhale', 'Hold', 'Exhale', 'Hold'];

  function makePattern(id, name, description, durations) {
    return {
      id: id,
      name: name,
      description: description,
      phases: durations.map(function (duration, i) {
        return { label: PHASE_LABELS[i], duration: duration };
      })
    };
  }

  var PATTERNS = [
    makePattern('box', 'Box', 'Even 4-4-4-4 breathing for steady focus.', [4, 4, 4, 4]),
    makePattern('calm', 'Calm', 'A longer exhale (4-2-6) to help you unwind.', [4, 2, 6, 0]),
    makePattern('sleep', 'Sleep', 'Slow 4-7-8 breathing to ease toward rest.', [4, 7, 8, 0])
  ];

  var SESSION_LENGTHS = [60, 180, 300]; // seconds: 1, 3, 5 minutes

  function getPattern(id) {
    for (var i = 0; i < PATTERNS.length; i++) {
      if (PATTERNS[i].id === id) return PATTERNS[i];
    }
    return PATTERNS[0];
  }

  function activePhases(pattern) {
    return pattern.phases.filter(function (p) { return p.duration > 0; });
  }

  function cycleDuration(pattern) {
    return activePhases(pattern).reduce(function (sum, p) { return sum + p.duration; }, 0);
  }

  function cyclesCompleted(pattern, elapsedSeconds) {
    var cycle = cycleDuration(pattern);
    if (cycle <= 0 || elapsedSeconds <= 0) return 0;
    return Math.floor(elapsedSeconds / cycle);
  }

  function easeInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  /*
   * Where are we in the breathing cycle at `elapsedSeconds`?
   * Returns the active phase, timing within it, cycle number,
   * and a suggested circle scale (1 = resting size).
   */
  function phaseAt(pattern, elapsedSeconds, options) {
    var reducedMotion = !!(options && options.reducedMotion);
    var phases = activePhases(pattern);
    var cycle = cycleDuration(pattern);
    var elapsed = Math.max(0, elapsedSeconds || 0);
    var inCycle = cycle > 0 ? elapsed % cycle : 0;
    var cycleIndex = cycle > 0 ? Math.floor(elapsed / cycle) : 0;

    var minScale = 1;
    var maxScale = reducedMotion ? 1.12 : 1.38;

    var cursor = 0;
    var previousLabel = 'Exhale'; // a cycle conceptually starts from rest
    for (var i = 0; i < phases.length; i++) {
      var phase = phases[i];
      var end = cursor + phase.duration;
      if (inCycle < end || i === phases.length - 1) {
        var phaseElapsed = Math.min(inCycle - cursor, phase.duration);
        var progress = phase.duration > 0 ? phaseElapsed / phase.duration : 1;
        var eased = easeInOut(Math.max(0, Math.min(1, progress)));
        var scale;
        if (phase.label === 'Inhale') {
          scale = minScale + (maxScale - minScale) * eased;
        } else if (phase.label === 'Exhale') {
          scale = maxScale - (maxScale - minScale) * eased;
        } else {
          // Hold: stay expanded after an inhale, stay soft after an exhale.
          scale = previousLabel === 'Inhale' ? maxScale : minScale;
        }
        return {
          phaseIndex: i,
          label: phase.label,
          phaseElapsed: phaseElapsed,
          phaseRemaining: Math.max(0, phase.duration - phaseElapsed),
          phaseDuration: phase.duration,
          progressInPhase: progress,
          cycleIndex: cycleIndex,
          cyclesCompleted: cycleIndex,
          scale: scale
        };
      }
      previousLabel = phase.label;
      cursor = end;
    }
    // Unreachable for valid patterns, but keep a safe fallback.
    return {
      phaseIndex: 0, label: 'Inhale', phaseElapsed: 0,
      phaseRemaining: phases[0] ? phases[0].duration : 0,
      phaseDuration: phases[0] ? phases[0].duration : 0,
      progressInPhase: 0, cycleIndex: cycleIndex, cyclesCompleted: cycleIndex, scale: minScale
    };
  }

  function sessionProgress(elapsedSeconds, totalSeconds) {
    if (!totalSeconds || totalSeconds <= 0) return 0;
    var p = elapsedSeconds / totalSeconds;
    return Math.max(0, Math.min(1, p));
  }

  function isSessionComplete(elapsedSeconds, totalSeconds) {
    return totalSeconds > 0 && elapsedSeconds >= totalSeconds;
  }

  function formatTime(totalSeconds) {
    var s = Math.max(0, Math.ceil(totalSeconds || 0));
    var m = Math.floor(s / 60);
    var rest = s % 60;
    return m + ':' + (rest < 10 ? '0' : '') + rest;
  }

  // ---- Session stats & streaks ----

  function dateKey(date) {
    var d = date instanceof Date ? date : new Date(date);
    // Manual zero-padding instead of String.padStart for older engines.
    var month = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + '-' + (month < 10 ? '0' : '') + month +
      '-' + (day < 10 ? '0' : '') + day;
  }

  function dayDiff(fromKey, toKey) {
    var a = Date.parse(fromKey + 'T00:00:00Z');
    var b = Date.parse(toKey + 'T00:00:00Z');
    if (isNaN(a) || isNaN(b)) return Infinity;
    return Math.round((b - a) / 86400000);
  }

  function emptyStats() {
    return { completedSessions: 0, lastDate: null, currentStreak: 0, longestStreak: 0 };
  }

  // Coerce to a non-negative whole number. Math.trunc (not `| 0`) so
  // values beyond 32-bit range survive instead of wrapping.
  function safeCount(value) {
    var n = Math.trunc(Number(value));
    return isFinite(n) && n > 0 ? n : 0;
  }

  function normalizeStats(stats) {
    var s = stats && typeof stats === 'object' ? stats : {};
    return {
      completedSessions: safeCount(s.completedSessions),
      lastDate: typeof s.lastDate === 'string' ? s.lastDate : null,
      currentStreak: safeCount(s.currentStreak),
      longestStreak: safeCount(s.longestStreak)
    };
  }

  /* Record one completed session on `date`. Returns a NEW stats object. */
  function recordSession(stats, date) {
    var s = normalizeStats(stats);
    var today = dateKey(date || new Date());
    s.completedSessions += 1;
    if (s.lastDate === today) {
      if (s.currentStreak < 1) s.currentStreak = 1;
    } else if (s.lastDate && dayDiff(s.lastDate, today) === 1) {
      s.currentStreak += 1;
    } else {
      s.currentStreak = 1;
    }
    s.lastDate = today;
    if (s.currentStreak > s.longestStreak) s.longestStreak = s.currentStreak;
    return s;
  }

  /* Streak as it should be displayed today (0 if the chain has lapsed). */
  function currentStreakFor(stats, date) {
    var s = normalizeStats(stats);
    if (!s.lastDate) return 0;
    var diff = dayDiff(s.lastDate, dateKey(date || new Date()));
    return diff === 0 || diff === 1 ? s.currentStreak : 0;
  }

  var api = {
    PATTERNS: PATTERNS,
    SESSION_LENGTHS: SESSION_LENGTHS,
    getPattern: getPattern,
    activePhases: activePhases,
    cycleDuration: cycleDuration,
    cyclesCompleted: cyclesCompleted,
    phaseAt: phaseAt,
    sessionProgress: sessionProgress,
    isSessionComplete: isSessionComplete,
    formatTime: formatTime,
    dateKey: dateKey,
    dayDiff: dayDiff,
    emptyStats: emptyStats,
    normalizeStats: normalizeStats,
    recordSession: recordSession,
    currentStreakFor: currentStreakFor
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (global) {
    global.BreathGardenCore = api;
  }
})(typeof window !== 'undefined' ? window : null);
