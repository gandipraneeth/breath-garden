'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const core = require('../core.js');

describe('patterns', () => {
  it('offers Box, Calm, and Sleep', () => {
    assert.deepEqual(core.PATTERNS.map(p => p.id), ['box', 'calm', 'sleep']);
  });

  it('has the right durations and labels', () => {
    const box = core.getPattern('box');
    assert.deepEqual(box.phases.map(p => p.duration), [4, 4, 4, 4]);
    assert.deepEqual(box.phases.map(p => p.label), ['Inhale', 'Hold', 'Exhale', 'Hold']);
    assert.deepEqual(core.getPattern('calm').phases.map(p => p.duration), [4, 2, 6, 0]);
    assert.deepEqual(core.getPattern('sleep').phases.map(p => p.duration), [4, 7, 8, 0]);
  });

  it('falls back to Box for an unknown id', () => {
    assert.equal(core.getPattern('nope').id, 'box');
  });

  it('computes cycle durations, skipping zero phases', () => {
    assert.equal(core.cycleDuration(core.getPattern('box')), 16);
    assert.equal(core.cycleDuration(core.getPattern('calm')), 12);
    assert.equal(core.cycleDuration(core.getPattern('sleep')), 19);
  });

  it('lists 1, 3, and 5 minute session lengths', () => {
    assert.deepEqual(core.SESSION_LENGTHS, [60, 180, 300]);
  });
});

describe('phaseAt', () => {
  const box = core.getPattern('box');

  it('starts with Inhale', () => {
    const s = core.phaseAt(box, 0);
    assert.equal(s.label, 'Inhale');
    assert.equal(s.phaseRemaining, 4);
    assert.equal(s.cyclesCompleted, 0);
  });

  it('moves through Hold, Exhale, Hold in order', () => {
    assert.equal(core.phaseAt(box, 5).label, 'Hold');
    assert.equal(core.phaseAt(box, 9).label, 'Exhale');
    assert.equal(core.phaseAt(box, 13).label, 'Hold');
  });

  it('wraps into the next cycle at the boundary', () => {
    const s = core.phaseAt(box, 16);
    assert.equal(s.label, 'Inhale');
    assert.equal(s.cycleIndex, 1);
    assert.equal(s.cyclesCompleted, 1);
  });

  it('skips zero-duration phases (Calm has no second hold)', () => {
    const calm = core.getPattern('calm');
    assert.equal(core.phaseAt(calm, 5).label, 'Hold');
    assert.equal(core.phaseAt(calm, 7).label, 'Exhale');
    assert.equal(core.phaseAt(calm, 12).label, 'Inhale');
    assert.equal(core.phaseAt(calm, 12).cycleIndex, 1);
  });

  it('reports remaining time within a phase', () => {
    const s = core.phaseAt(box, 2.5);
    assert.equal(s.label, 'Inhale');
    assert.equal(s.phaseElapsed, 2.5);
    assert.equal(s.phaseRemaining, 1.5);
  });

  it('grows the circle on inhale and shrinks it on exhale', () => {
    const early = core.phaseAt(box, 0.5).scale;
    const lateInhale = core.phaseAt(box, 3.5).scale;
    const hold = core.phaseAt(box, 6).scale;
    const lateExhale = core.phaseAt(box, 11.5).scale;
    assert.ok(lateInhale > early, 'inhale should expand');
    // Hold after an inhale keeps the fully expanded scale (end of inhale).
    assert.equal(hold, core.phaseAt(box, 4).scale);
    assert.ok(hold > lateInhale, 'hold is at least as expanded as late inhale');
    assert.ok(lateExhale < hold, 'exhale should contract');
  });

  it('uses a gentler scale with reduced motion', () => {
    const normal = core.phaseAt(box, 3.9).scale;
    const gentle = core.phaseAt(box, 3.9, { reducedMotion: true }).scale;
    assert.ok(gentle < normal);
    assert.ok(gentle <= 1.12 + 1e-9);
  });
});

describe('session helpers', () => {
  const box = core.getPattern('box');

  it('counts completed cycles', () => {
    assert.equal(core.cyclesCompleted(box, 0), 0);
    assert.equal(core.cyclesCompleted(box, 15.9), 0);
    assert.equal(core.cyclesCompleted(box, 32), 2);
  });

  it('clamps session progress between 0 and 1', () => {
    assert.equal(core.sessionProgress(30, 60), 0.5);
    assert.equal(core.sessionProgress(-5, 60), 0);
    assert.equal(core.sessionProgress(999, 60), 1);
    assert.equal(core.sessionProgress(10, 0), 0);
  });

  it('knows when a session is complete', () => {
    assert.equal(core.isSessionComplete(59, 60), false);
    assert.equal(core.isSessionComplete(60, 60), true);
  });

  it('formats time as m:ss', () => {
    assert.equal(core.formatTime(0), '0:00');
    assert.equal(core.formatTime(61), '1:01');
    assert.equal(core.formatTime(300), '5:00');
    assert.equal(core.formatTime(59.2), '1:00');
  });
});

describe('streaks', () => {
  const day = (y, m, d) => new Date(y, m - 1, d, 12, 0, 0);

  it('starts a streak on the first session', () => {
    const s = core.recordSession(core.emptyStats(), day(2026, 12, 18));
    assert.equal(s.completedSessions, 1);
    assert.equal(s.currentStreak, 1);
    assert.equal(s.longestStreak, 1);
    assert.equal(s.lastDate, '2026-12-18');
  });

  it('does not double-count the streak on the same day', () => {
    let s = core.recordSession(core.emptyStats(), day(2026, 12, 18));
    s = core.recordSession(s, day(2026, 12, 18));
    assert.equal(s.completedSessions, 2);
    assert.equal(s.currentStreak, 1);
  });

  it('extends the streak on consecutive days', () => {
    let s = core.recordSession(core.emptyStats(), day(2026, 12, 18));
    s = core.recordSession(s, day(2026, 12, 19));
    s = core.recordSession(s, day(2026, 12, 20));
    assert.equal(s.currentStreak, 3);
    assert.equal(s.longestStreak, 3);
  });

  it('resets the streak after a gap but keeps the longest', () => {
    let s = core.recordSession(core.emptyStats(), day(2026, 12, 18));
    s = core.recordSession(s, day(2026, 12, 19));
    s = core.recordSession(s, day(2026, 12, 25));
    assert.equal(s.currentStreak, 1);
    assert.equal(s.longestStreak, 2);
  });

  it('shows 0 when the streak has lapsed', () => {
    const s = core.recordSession(core.emptyStats(), day(2026, 12, 18));
    assert.equal(core.currentStreakFor(s, day(2026, 12, 18)), 1);
    assert.equal(core.currentStreakFor(s, day(2026, 12, 19)), 1);
    assert.equal(core.currentStreakFor(s, day(2026, 12, 21)), 0);
  });

  it('normalizeStats keeps large counts and rejects junk', () => {
    const s = core.normalizeStats({
      completedSessions: 3000000000,
      currentStreak: '7',
      longestStreak: -4,
      lastDate: 42
    });
    assert.equal(s.completedSessions, 3000000000);
    assert.equal(s.currentStreak, 7);
    assert.equal(s.longestStreak, 0);
    assert.equal(s.lastDate, null);
    assert.deepEqual(core.normalizeStats(null), core.emptyStats());
    assert.deepEqual(core.normalizeStats('nope'), core.emptyStats());
  });

  it('does not mutate the input stats', () => {
    const before = core.emptyStats();
    core.recordSession(before, day(2026, 12, 18));
    assert.equal(before.completedSessions, 0);
    assert.equal(before.lastDate, null);
  });
});
