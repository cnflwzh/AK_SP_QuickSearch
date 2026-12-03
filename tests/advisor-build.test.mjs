import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUILD_NAMES,
  COVENANTS,
  OPERATOR,
  PLAN_OPERATOR,
  buildByName,
} from '../data/index.ts';
import {isBuildUnderReview} from '../data/rosterUpdates.ts';
import {covenantStats, newSlot} from '../src/lib/plans/index.ts';
import {
  newAdvisorRun,
  recommendDeploymentBeforePurchase,
  recommendDeployments,
  recommendRecruits,
  sanitizeAdvisorRun,
} from '../src/lib/recommendation/live/runAdvisor.ts';
import {recurringValue} from '../src/lib/recommendation/live/advisorValue.ts';

const yan = () =>
  sanitizeAdvisorRun({
    ...newAdvisorRun(),
    mode: 'full',
    format: 'standard',
    round: 13,
    level: 6,
    mainCovenant: '炎',
    strategy: '杜遥夜',
    funds: 18,
    shop: ['魔王', '铃兰'],
    operators: ['截云', '风絮', '仇白', '余', '黍', '烛煌', '华法琳'].map(
      (name) => ({name, deployed: true}),
    ),
  });
const suzuranPair = /仇白.*铃兰|铃兰.*仇白/;

test('六炎成型后可补铃兰配仇白，整备区的搭档不算同场', () => {
  const run = yan();
  const [pick] = recommendRecruits(run);
  assert.equal(pick.operator.name, '铃兰');
  assert.match(pick.reasons.join('\n'), suzuranPair);
  run.operators.find((slot) => slot.name === '仇白').deployed = false;
  const withBench = recommendRecruits(run).find(
    (item) => item.operator.name === '铃兰',
  );
  assert.doesNotMatch(withBench.reasons.join('\n'), suzuranPair);
});

test('已持有的铃兰可免费补位，再买一张只算对子', () => {
  const run = yan();
  run.operators.push({name: '铃兰', copies: 1, deployed: false, elite: false});
  const [move] = recommendDeployments(run);
  assert.equal(move.name, '铃兰');
  assert.equal(move.replace, '');
  assert.match(move.reasons.join('\n'), suzuranPair);
  const duplicate = recommendRecruits(run).find(
    (item) => item.operator.name === '铃兰',
  );
  assert.equal(duplicate.kind, 'pair');
  assert.equal(duplicate.breakdown.lineup, 0);
  assert.doesNotMatch(duplicate.reasons.join('\n'), suzuranPair);
});

test('精简池用温蒂搭旅骨，全池用海沫，混搭和自定三人不套六伊卡表', () => {
  const run = sanitizeAdvisorRun({
    mainCovenant: '伊比利亚',
    level: 4,
    shop: ['温蒂', '海沫'],
    operators: [{name: '旅骨', deployed: true}],
  });
  const advice = (patch) => recommendRecruits({...run, ...patch});
  const restricted = advice({mode: 'restricted'});
  assert.deepEqual(
    restricted.map((item) => item.operator.name),
    ['温蒂'],
  );
  assert.match(restricted[0].reasons.join('\n'), /旅骨.*温蒂/);
  const [full] = advice({mode: 'full'});
  assert.equal(full.operator.name, '海沫');
  assert.match(full.reasons.join('\n'), /旅骨.*海沫/);
  const emptyFront = advice({mode: 'full', frontTargets: {旅骨: ''}}).find(
    (item) => item.operator.name === '海沫',
  );
  assert.ok(full.score > emptyFront.score);
  assert.doesNotMatch(emptyFront.reasons.join('\n'), /旅骨.*海沫/);
  for (const patch of [{mainCovenant: 'mixed'}, {mainTarget: 3}]) {
    for (const pick of advice({mode: 'full', ...patch})) {
      assert.doesNotMatch(
        pick.reasons.join('\n'),
        /旅骨.*(?:海沫|温蒂)|补入.*推荐阵容/,
      );
    }
  }
});

test('旅骨按已录身前与双方精锐状态计各自售价，共有盟约只取下界', () => {
  const gains = (target, sourceElite, targetElite) => {
    const field = ['旅骨', '温蒂', '蓝毒', '空弦', '角峰'].map(newSlot);
    field[0].elite = sourceElite;
    field[1].elite = targetElite;
    const context = {
      round: 14,
      totalRounds: 14,
      level: 4,
      strategy: '',
      layers: {},
      frontTargets: target ? {旅骨: target} : {},
    };
    const result = recurringValue(
      field[0],
      true,
      covenantStats(field),
      context,
      {field, reserve: []},
    );
    return result.endOfRestGains;
  };
  const self = (amount) => [
    {covenant: '伊比利亚', amount},
    {covenant: '精准', amount},
  ];
  assert.deepEqual(gains('', false, false), self(1));
  assert.deepEqual(gains('温蒂', false, false), [
    ...self(1),
    {covenant: '坚守', amount: 3},
  ]);
  assert.deepEqual(gains('温蒂', true, true), [
    ...self(2),
    {covenant: '坚守', amount: 12},
  ]);
});

test('预设抓牌、搭档、依赖盟约和精简池变体引用可解析', () => {
  for (const name of BUILD_NAMES) {
    const build = buildByName(name);
    const roster = isBuildUnderReview(name) ? PLAN_OPERATOR : OPERATOR;
    for (const member of build.openingPicks ?? [])
      assert.ok(roster[member], name);
    for (const {members, tip, covenant} of build.pairings ?? []) {
      assert.equal(new Set(members).size, 2, name);
      assert.ok(tip.trim() && members.every((member) => roster[member]), name);
      if (covenant) assert.ok(COVENANTS[covenant], name);
    }
    if (build.restrictedVariant)
      assert.ok(buildByName(build.restrictedVariant), name);
  }
});

test('混搭阵容优先补场上缺失的对空，整备区干员不会提前覆盖', () => {
  const run = sanitizeAdvisorRun({
    mode: 'full', format: 'standard', level: 3, round: 4, funds: 3,
    mainCovenant: 'mixed', shop: ['蛇屠箱', '灰喉'],
    operators: [
      ...['蛇屠箱', '泡泡', '杰克'].map((name) => ({name, deployed: true})),
      {name: '陨星', deployed: false},
    ],
  });
  const [pick] = recommendRecruits(run);
  assert.equal(pick.operator.name, '灰喉');
  assert.match(pick.reasons.join(' '), /补足[^ ]*对空/);
  run.operators.find(({name}) => name === '陨星').deployed = true;
  const covered = recommendRecruits(run).find(({operator}) => operator.name === '灰喉');
  assert.doesNotMatch(covered.reasons.join(' '), /补足[^ ]*对空/);
});

test('末轮对子只保留能兑现的获得和晋升收益，未知赛制仍可留对', () => {
  const run = sanitizeAdvisorRun({
    mode: 'full', format: 'standard', level: 3, round: 14, funds: 3,
    mainCovenant: 'mixed', shop: ['幽灵鲨', '奥尔佳'],
    operators: ['幽灵鲨', '奥尔佳'].map((name) => ({name, deployed: true})),
  });
  const [gear, pair] = recommendRecruits(run);
  assert.equal(pair.operator.name, '幽灵鲨');
  assert.equal(pair.score, 0);
  assert.equal(gear.operator.name, '奥尔佳');
  assert.ok(gear.breakdown.acquisition > 0);
  assert.equal(gear.breakdown.collection, 0);
  assert.ok(recommendRecruits({...run, format: 'unknown', round: null})
    .every((item) => item.breakdown.collection > 0));
  run.operators.find(({name}) => name === '幽灵鲨').copies = 2;
  assert.equal(recommendRecruits(run)[0].kind, 'elite');
});

test('显示免费调阵解锁的新首选，预演不会改动资金、商店或持有记录', () => {
  const run = sanitizeAdvisorRun({
    mode: 'full', format: 'standard', level: 4, round: 10, funds: 4,
    mainCovenant: '莱塔尼亚', strategy: '车尔尼',
    shop: ['地灵', '卡涅利安'],
    operators: [
      ...['地灵', '慕斯', '承曦格雷伊', '复奏', '折光', '青枳', '车尔尼', '忍冬']
        .map((name) => ({name, deployed: true})),
      {name: '艾雅法拉', deployed: false},
    ],
  });
  const before = structuredClone(run);
  assert.equal(recommendRecruits(run)[0].operator.name, '地灵');
  const combo = recommendDeploymentBeforePurchase(run);
  assert.ok(combo?.purchase);
  assert.equal(combo.deployment.name, '艾雅法拉');
  assert.equal(combo.purchase.operator.name, '卡涅利安');
  assert.deepEqual(run, before);
  assert.equal(recommendDeploymentBeforePurchase({...run, funds: 0}), null);
});

test('免费换人已解决当前问题时，可以保留资金跳过同一间商店', () => {
  const run = sanitizeAdvisorRun({
    mode: 'full', format: 'standard', level: 4, round: 10, funds: 4,
    mainCovenant: 'mixed', strategy: '阿米娅', shop: ['赫拉格'],
    operators: [
      ...['卡达', '摆渡人', '安哲拉', '承曦格雷伊', '历阵锐枪芬', '折桠', '旅骨', '流明']
        .map((name) => ({name, deployed: true})),
      {name: '温蒂', deployed: false},
    ],
  });
  assert.ok(recommendRecruits(run)[0].score > 0);
  const combo = recommendDeploymentBeforePurchase(run);
  assert.equal(combo?.deployment.name, '温蒂');
  assert.equal(combo.purchase, null);
  assert.equal(recommendDeploymentBeforePurchase({...run, funds: null}), null);
});
