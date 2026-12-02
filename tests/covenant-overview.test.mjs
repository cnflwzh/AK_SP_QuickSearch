import assert from 'node:assert/strict';
import test from 'node:test';
import {ALL_COVENANTS, COMBAT_ROLE_IDS, COVENANTS} from '../data/index.ts';
import {
  COVENANT_TAGS,
  covenantOverviewSummary,
  deriveCovenantTags,
} from '../src/lib/season/covenantOverview.ts';
import {normalizeQuery} from '../src/router/location.ts';

test('每个当前盟约都有 1–3 个不同的有效定位', () => {
  const allowed = new Set(COVENANT_TAGS.map(({id}) => id));
  for (const name of ALL_COVENANTS) {
    const {tags} = covenantOverviewSummary(name);
    assert.ok(tags.length >= 1 && tags.length <= 3, name);
    assert.equal(new Set(tags).size, tags.length, name);
    assert.ok(
      tags.every((tag) => allowed.has(tag)),
      name,
    );
  }
});

test('定位取自效果、强化职能和机制；名称、触发和数值基准不会带来额外定位', () => {
  const blank = {
    id: 'fixture',
    kind: 'addon',
    need: 1,
    effect: '',
    bonus: '',
    scaling: [],
  };
  const cases = [
    [{effect: '【治疗】每次刷新时，按自身最大生命造成法术伤害'}, ['output']],
    [{effect: '按攻击力治疗友方'}, ['survival']],
    [
      {roles: [COMBAT_ROLE_IDS.heal], bonusRoles: [COMBAT_ROLE_IDS.control]},
      ['survival', 'control'],
    ],
    [{bonus: '召唤援军'}, ['summon']],
    [{effect: '战斗结束后返还2资金'}, ['economy']],
    [
      {mechanics: {priceDiscounts: {steps: [{layers: 12, discount: 1}]}}},
      ['economy'],
    ],
    [{cycleReward: {every: 13, reward: '物资 ×2'}}, ['economy']],
    [{mechanics: {endOfRestAllActiveLayers: {base: 1, bonus: 2}}}, ['scaling']],
    [{mechanics: {addsCoreCount: 1}}, ['support']],
  ];
  for (const [fields, expected] of cases) {
    assert.deepEqual(
      new Set(deriveCovenantTags({...blank, ...fields})),
      new Set(expected),
      JSON.stringify(fields),
    );
  }
});

test('里程碑仅来自当前赛季的层数门槛与周期奖励', () => {
  for (const [name, covenant] of Object.entries(COVENANTS)) {
    const {milestones} = covenantOverviewSummary(name);
    const breaks = covenant.layerBreakpoints ?? [];
    const cycle = covenant.cycleReward;
    const expected = [];
    if (breaks.length)
      expected.push(`${breaks.map(({layers}) => layers).join('/')}层质变`);
    if (cycle) {
      const rewardName = cycle.reward.replace(/\s*×\s*1$/, '');
      expected.push(`每${cycle.every}层 · ${rewardName}`);
    }
    assert.deepEqual(milestones, expected, name);
  }
});

test('未知盟约和对象原型键返回空摘要', () => {
  for (const name of ['', '__proto__', 'unknown-covenant']) {
    assert.deepEqual(covenantOverviewSummary(name), {
      tags: [],
      milestones: [],
    });
  }
});

test('速览链接保留有效分类和预览档，默认公式及失效筛选回到默认值', () => {
  for (const layers of ['30', '60', '100']) {
    const query = {group: 'addon', tag: 'control', layers, run: '1'};
    assert.deepEqual(normalizeQuery('fx', query), query);
  }
  assert.deepEqual(normalizeQuery('fx', {tag: '', layers: '0'}), {});
  assert.deepEqual(normalizeQuery('fx', {tag: 'expired', layers: '61'}), {});
});
