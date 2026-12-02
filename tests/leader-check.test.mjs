import assert from 'node:assert/strict';
import test from 'node:test';
import {LEADERS, OPERATORS, operatorRolesAtElite} from '../data/index.ts';
import {diagnoseLineup, newSlot} from '../src/lib/plans/core.ts';
import {checkLeaderCounters} from '../src/lib/plans/leaderCheck.ts';

test('checks the annotated roles of every current-season Boss', () => {
  const empty = diagnoseLineup([]);
  const full = {
    entries: empty.entries.map((entry) => ({...entry, providers: ['source']})),
  };
  assert.ok(LEADERS.length > 0);
  for (const leader of LEADERS) {
    const expected = [
      ...new Set(
        leader.counters
          .filter((counter) => !counter.hidden)
          .flatMap((counter) => counter.roles ?? []),
      ),
    ];
    assert.deepEqual(
      checkLeaderCounters(leader, empty),
      {covered: 0, total: expected.length, missing: expected},
      leader.name,
    );
    assert.deepEqual(
      checkLeaderCounters(leader, full),
      {covered: expected.length, total: expected.length, missing: []},
      leader.name,
    );
  }
});

test('counts a role once, ignores hidden counters and follows roles over display tags', () => {
  const leader = {
    ...LEADERS[0],
    counters: [
      {tag: '控制', text: '备反隐', by: '', roles: ['反隐']},
      {tag: '对空', text: '击落飞行敌人', by: '', roles: ['对空']},
      {tag: '集火', text: '先打飞行敌人', by: '', roles: ['对空']},
      {tag: '控制', text: '控制收益低', by: ''},
      {tag: '续航', text: '带治疗', by: '', roles: ['治疗'], hidden: true},
    ],
  };
  const antiAir = OPERATORS.find(
    (op) => op.stars > 0 && operatorRolesAtElite(op, false).includes('对空'),
  );
  assert.ok(antiAir);
  const diagnostics = diagnoseLineup([newSlot(antiAir.name)]);
  const checkingOnlyAntiAir = {
    entries: diagnostics.entries.filter((entry) => entry.role === '对空'),
  };
  assert.deepEqual(checkLeaderCounters(leader, checkingOnlyAntiAir), {
    covered: 1,
    total: 2,
    missing: ['反隐'],
  });
});
