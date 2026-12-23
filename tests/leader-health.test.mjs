import assert from 'node:assert/strict';
import test from 'node:test';
import {FROZEN_SEASON as before} from '../data/comparison/archive/s1-20261202/index.ts';
import {FROZEN_SEASON as after} from '../data/comparison/archive/s1-20261223/index.ts';
import {DECEMBER_PATCH_NOTES} from '../data/comparison/s1-20261202-formal.ts';
import {diffSeasons} from '../src/lib/season/diff.ts';
import {compareLeaderHealth} from '../src/lib/season/leaderHealth.ts';
import {
  extractLeaderHealth,
  validateLeaderHealth,
} from '../scripts/season-leader-health.mjs';

const gunner = (season) =>
  season.leaders.find((leader) => leader.name === '假想敌：铳');

test('联合终极涨幅按 16 种形态等权计算，倍率只对照同版本个人 20 级', () => {
  const rates = [];
  for (const leader of after.leaders) {
    const old = before.leaders.find(({id}) => id === leader.id);
    const rows = compareLeaderHealth(before, after, old, leader);
    for (const row of rows.filter((r) => r.modeId === 'mode_multi_abyss')) {
      const solo = rows.find(
        (r) => r.modeId === 'mode_single_20' && r.form === row.form,
      );
      assert.equal(row.before, solo.before);
      assert.ok(Math.abs(row.after - solo.after * 1.5) <= 1);
      rates.push((100 * (row.after - row.before)) / row.before);
    }
  }
  assert.equal(rates.length, 16);
  assert.equal(Math.min(...rates), 20);
  assert.equal(Math.max(...rates), 95);
  const mean = rates.reduce((sum, rate) => sum + rate, 0) / rates.length;
  const note = DECEMBER_PATCH_NOTES.find((n) =>
    n.id.endsWith('ultimate-boss-hp'),
  );
  assert.ok(note.text.includes(mean.toFixed(1) + '%'));
  assert.ok(note.text.includes('722 万 → 1407.9 万（+95%）'));
});

test('12 月实装的铳在联合标准降血、联合终极增血，个人 20 级仍降血', () => {
  const rows = compareLeaderHealth(
    before,
    after,
    gunner(before),
    gunner(after),
  );
  const pair = (id, form = 'normal') => {
    const row = rows.find((item) => item.modeId === id && item.form === form);
    return row && [row.before, row.after];
  };
  assert.deepEqual(pair('mode_multi_funny'), [162000, 145800]);
  assert.deepEqual(pair('mode_multi_abyss'), [2250000, 3037500]);
  assert.deepEqual(pair('mode_single_20'), [2250000, 2025000]);
  assert.deepEqual(pair('mode_multi_abyss', 'hidden'), [5980000, 8073000]);
  assert.equal(pair('mode_multi_funny', 'hidden'), undefined);
  assert.equal(pair('mode_single_4', 'hidden'), undefined);
  assert.ok(pair('mode_single_5', 'hidden'));
});

test('单人一档变化会进入差异列表，旧档没有单人记录时保留未知值', () => {
  const boss = gunner(after);
  const table = structuredClone(after.leaderHealth);
  const slot = [...table.modes.multi, ...table.modes.single].findIndex(
    (mode) => mode.id === 'mode_single_20',
  );
  table.leaders[boss.id].normal[slot] += 123;
  const changed = diffSeasons(after, {...after, leaderHealth: table});
  assert.deepEqual(
    changed.leaders.changed.map((row) => row.name),
    [boss.name],
  );
  assert.deepEqual(
    changed.leaders.changed[0].changes.map((row) => row.field),
    ['hpByMode'],
  );
  const legacy = {...before, leaderHealth: undefined};
  const rows = compareLeaderHealth(legacy, after, gunner(legacy), boss);
  assert.equal(
    rows.find(
      (row) => row.modeId === 'mode_multi_abyss' && row.form === 'normal',
    ).before,
    2250000,
  );
  assert.equal(
    rows.find((row) => row.modeId === 'mode_single_20' && row.form === 'normal')
      .before,
    null,
  );
});

test('只有可遭遇的隐秘核心显示生命，正式核验拒绝单人一档数值不符', () => {
  const modes = {
    easy: {modeId: 'easy', name: '标准', modeType: 'MULTI', sortId: 1},
    solo: {modeId: 'solo', name: '单人', modeType: 'SINGLE', sortId: 2},
  };
  const boss = (id, hidden) => ({
    name: '领袖甲',
    identity: {enemyId: id},
    config: {
      bossId: id,
      isHidingBoss: hidden,
      bloodDataDict: {easy: 100, solo: 160},
    },
  });
  const snapshot = {
    bosses: {a: boss('a', false), b: boss('b', true)},
    rules: {
      modeDataDict: modes,
      battleDataDict: {
        easy: {1: [{bossId: 'a'}]},
        solo: {1: [{bossId: 'a'}], 2: [{bossId: 'b'}]},
      },
    },
  };
  const table = extractLeaderHealth(snapshot);
  assert.deepEqual(table.leaders.a.hidden, [null, 160]);
  const to = {
    leaderHealth: table,
    leaders: [{id: 'a', name: '领袖甲', hp: [100]}],
    rules: {modes: ['标准']},
  };
  validateLeaderHealth({id: 'update'}, {snapshot}, {to});
  table.leaders.a.hidden[1] = 159;
  assert.throws(
    () => validateLeaderHealth({id: 'update'}, {snapshot}, {to}),
    /领袖生命与实装/,
  );
});
