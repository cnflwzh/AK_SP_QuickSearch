import assert from 'node:assert/strict';
import test from 'node:test';
import {computed, reactive} from 'vue';
import {
  ALL_COVENANTS,
  BOUNTIES,
  COMBAT_ROLE_IDS,
  EQUIPMENT,
  LEADERS,
  OPERATOR,
  OPERATORS,
  STRATEGIES,
  TIER_LABELS,
  TRAINING,
} from '../data/index.ts';
import {
  normalizeQuery,
  rosterLocation,
  rosterOperator,
} from '../src/router/location.ts';
import {nameScore, normalize} from '../src/lib/ui/match.ts';
import {
  bountyMatchScore,
  indexSearchBuilds,
  leaderSearchTerms,
  matchedOnlyAdvanced,
  matchedOnlyElite,
  prepareSearchQuery,
  searchResults,
  topSearchTarget,
  trainingMatchScore,
} from '../src/quickref/searchRanking.ts';

test('matchedOnlyElite triggers only when query matches elite trait exclusively', () => {
  const op = OPERATORS.find(
    (item) =>
      item.elite.includes('每回合至多') &&
      !item.trait.includes('每回合至多') &&
      !item.name.includes('至多'),
  );
  if (op) {
    assert.equal(matchedOnlyElite(op, '至多'), true);
    assert.equal(matchedOnlyElite(op, op.name), false);
  }
  const sample = OPERATORS[0];
  assert.equal(matchedOnlyElite(sample, sample.name), false);
  assert.equal(matchedOnlyElite(sample, sample.covenants[0]), false);
});

test('matchedOnlyAdvanced detects equipment matches unique to advanced tier', () => {
  const eq = EQUIPMENT.find(
    (item) => item.advanced && item.advanced !== item.effect,
  );
  assert.ok(eq);
  assert.equal(matchedOnlyAdvanced(eq, eq.name), false);
  assert.equal(matchedOnlyAdvanced(eq, eq.effect.slice(0, 4)), false);
});

test('搜索分类限制回车目标，术语、空分组与已隐藏项不会跳到其他分类', () => {
  const query = OPERATORS[0].covenants[0];
  const results = searchResults(prepareSearchQuery(query));
  assert.ok(results.operators.length);
  assert.ok(results.covenants.length);
  assert.deepEqual(topSearchTarget(query, [], undefined, 'operators'), {
    kind: 'op',
    id: results.operators[0].name,
  });
  assert.deepEqual(topSearchTarget(query, [], undefined, 'covenants'), {
    kind: 'cv',
    id: results.covenants[0],
  });
  assert.equal(topSearchTarget(query, [], undefined, 'glossary'), null);
  assert.equal(
    topSearchTarget(
      query,
      [],
      {isBanned: () => true, hideBanned: true},
      'operators',
    ),
    null,
  );
});

test('topSearchTarget selects direct navigation or detail target for Enter shortcut', () => {
  const opHit = topSearchTarget(OPERATORS[0].name);
  assert.deepEqual(opHit, {kind: 'op', id: OPERATORS[0].name});

  const covHit = topSearchTarget(ALL_COVENANTS[0]);
  assert.deepEqual(covHit, {kind: 'cv', id: ALL_COVENANTS[0]});

  const eqHit = topSearchTarget(EQUIPMENT[0].name);
  assert.deepEqual(eqHit, {kind: 'eq', id: EQUIPMENT[0].name});

  const uniqueStrategy = STRATEGIES.find(
    (item) => !Object.hasOwn(OPERATOR, item.name),
  );
  assert.ok(uniqueStrategy);
  const stHit = topSearchTarget(uniqueStrategy.name);
  assert.deepEqual(stHit, {kind: 'st', id: uniqueStrategy.name});

  const ldHit = topSearchTarget(LEADERS[0].name);
  assert.deepEqual(ldHit, {kind: 'ld', id: LEADERS[0].name});

  const customHit = topSearchTarget('专属自定义流派XYZ', [
    {key: 'custom-1', name: '专属自定义流派XYZ'},
  ]);
  assert.deepEqual(customHit, {kind: 'bd', id: 'custom-1'});

  assert.equal(topSearchTarget(''), null);
  assert.equal(topSearchTarget('___not_found___'), null);
});

test('additional operators open a validated roster target by name, pinyin, or initials', () => {
  for (const [query, name] of [
    ['重岳', '重岳'],
    ['chongyue', '重岳'],
    ['zhongyue', '重岳'],
    ['Sharp', 'Sharp'],
    ['ybgyjw', '预备干员-近卫'],
  ]) {
    const hit = topSearchTarget(query);
    assert.equal(hit?.kind, 'roster', query);
    const operator = rosterOperator(hit.id);
    assert.equal(operator?.name, name, query);
    const target = rosterLocation(hit.id);
    assert.equal(target.path, '/operators');
    assert.deepEqual(normalizeQuery('op', target.query), target.query);
  }
  assert.deepEqual(normalizeQuery('op', {roster: 'unknown'}), {});
});

test('enemy, bounty, training, and glossary pinyin search matches names, terms, and polyphones', () => {
  // Polyphone overrides
  assert.ok(nameScore('刺胄之弹', normalize('cizhouzhidan')) >= 3);
  assert.ok(nameScore('断攻重置', normalize('chongzhi')) >= 1.5);
  assert.ok(nameScore('澪', normalize('ling')) >= 3);
  assert.ok(nameScore('澪', normalize('miao')) >= 3);
  assert.ok(nameScore('晕眩', normalize('xuanyun')) >= 3);
  assert.ok(nameScore('赘生甲壳', normalize('jiake')) >= 1.5);

  // Glossary pinyin lookup
  for (const [query, term] of [
    ['qs', '侵蚀损伤'],
    ['diaowang', '凋亡损伤'],
    ['ymhx', '隐秘核心'],
  ]) {
    const {glossary} = searchResults(prepareSearchQuery(query));
    assert.ok(
      glossary.some((entry) => entry.term === term),
      query,
    );
  }

  // Boss related term pinyin matching
  const gun = LEADERS.find((l) => l.name === '假想敌：铳');
  assert.ok(gun);
  assert.ok(
    leaderSearchTerms(gun).some((t) => nameScore(t, 'suichongzhihuang') > 0),
  );
  assert.ok(leaderSearchTerms(gun).some((t) => nameScore(t, 'qinshi') > 0));

  // Bounty pinyin matching (name, tags, roles, glossary)
  const ratKing = BOUNTIES.find((b) => b.name === '“鼠王”');
  const jetman = BOUNTIES.find((b) => b.name === '喷气人');
  const boat = BOUNTIES.find((b) => b.name.includes('术师快艇'));
  assert.ok(ratKing && jetman && boat);
  assert.ok(bountyMatchScore(ratKing, 'shuwang') >= 3);
  assert.ok(bountyMatchScore(ratKing, 'sw') >= 3);
  assert.ok(bountyMatchScore(jetman, 'pqr') >= 3);
  assert.ok(bountyMatchScore(jetman, 'duikong') > 0);
  assert.ok(bountyMatchScore(boat, 'qs') > 0);
  assert.ok(bountyMatchScore(boat, 'sskt') >= 1.5);

  // Training pinyin matching
  const refract = TRAINING.find((t) => t.name === '折射');
  assert.ok(refract);
  assert.ok(trainingMatchScore(refract, 'zheshe') >= 3);
  assert.ok(trainingMatchScore(refract, 'zs') >= 3);
  assert.ok(trainingMatchScore(refract, 'chenmo') > 0);

  // Enter shortcut targets unique bounties & trainings while preserving operator priority
  assert.deepEqual(topSearchTarget('shuwang'), {kind: 'bounty', id: '“鼠王”'});
  assert.deepEqual(topSearchTarget('penqiren'), {kind: 'bounty', id: '喷气人'});
  assert.deepEqual(topSearchTarget('zheshe'), {kind: 'training', id: '折射'});
  assert.deepEqual(topSearchTarget('cizhouzhidan'), {
    kind: 'ld',
    id: '假想敌：胄',
  });
});

test('global search intersects words across fields and retains contiguous pinyin priority', () => {
  const search = (raw) => searchResults(prepareSearchQuery(raw));
  const names = (query) => search(query).operators.map((op) => op.name);
  assert.ok(names('乌萨斯 控制').includes('折桠'));
  assert.ok(names('kongzhi，wusasi').includes('折桠'));
  assert.deepEqual(names('控制 乌萨斯'), names('乌萨斯 控制'));
  assert.ok(!names('乌萨斯 控制').includes('角峰'));
  assert.ok(
    search('weiduoliya').equipment.some((item) => item.name === '维式重锤'),
  );
  assert.deepEqual(topSearchTarget('lǚ gǔ'), {kind: 'op', id: '旅骨'});
  assert.deepEqual(topSearchTarget('ｓｈａｒｐ'), topSearchTarget('Sharp'));
  assert.deepEqual(topSearchTarget('假想敌:铳'), {
    kind: 'ld',
    id: '假想敌：铳',
  });
});

test('the tier and role example works with display labels, Chinese numerals, and digits', () => {
  const healing = COMBAT_ROLE_IDS.heal;
  const search = (query) => searchResults(prepareSearchQuery(query));
  const expected = search(`4阶 ${healing}`).operators;
  assert.ok(
    expected.some((op) => op.tier === 4 && op.roles?.includes(healing)),
  );
  assert.deepEqual(
    search(`${TIER_LABELS[4]}阶 ${healing}`).operators,
    expected,
  );
  assert.deepEqual(search(`四阶 ${healing}`).operators, expected);
  const firstTier = `${TIER_LABELS[1]}阶`;
  const hits = search(firstTier).operators;
  assert.deepEqual(
    hits.filter((op) => op.tier === 1),
    OPERATORS.filter((op) => op.tier === 1),
  );
  assert.ok(
    hits.every(
      (op) =>
        op.tier === 1 ||
        normalize(`${op.trait}|${op.elite}`).includes(normalize(firstTier)),
    ),
  );
});

test('search counts banned matches and keeps eligible operators in ranked order', () => {
  const rawQuery = COMBAT_ROLE_IDS.control;
  const query = prepareSearchQuery(rawQuery);
  const all = searchResults(query);
  assert.ok(all.operators.length > 1);
  const isBanned = (name) => name === all.operators[0].name;
  const shown = searchResults(query, [], {isBanned, hideBanned: false});
  const hidden = searchResults(query, [], {isBanned, hideBanned: true});

  assert.deepEqual(shown.operators, all.operators);
  assert.equal(shown.bannedOperatorCount, 1);
  assert.deepEqual(hidden.operators, all.operators.slice(1));
  assert.equal(hidden.bannedOperatorCount, 1);
  assert.deepEqual(hidden.additional, all.additional);
  assert.deepEqual(hidden.equipment, all.equipment);
  assert.deepEqual(
    topSearchTarget(rawQuery, [], {isBanned, hideBanned: true}),
    {
      kind: 'op',
      id: hidden.operators[0].name,
    },
  );
});

test('an entirely banned operator group remains recoverable but is skipped by Enter', () => {
  const rawQuery = OPERATORS[0].name;
  const query = prepareSearchQuery(rawQuery);
  const operatorFilter = {isBanned: () => true, hideBanned: true};
  const all = searchResults(query);
  assert.ok(all.operators.length);

  const builds = [{key: 'test-build', name: rawQuery}];
  const hidden = searchResults(query, builds, operatorFilter);
  assert.equal(hidden.bannedOperatorCount, all.operators.length);
  assert.deepEqual(hidden.operators, []);
  assert.ok(hidden.order.includes('operators'));
  assert.deepEqual(topSearchTarget(rawQuery, builds, operatorFilter), {
    kind: 'bd',
    id: 'test-build',
  });
  assert.equal(topSearchTarget(rawQuery, [], operatorFilter), null);
});

test('the first displayed section and Enter share exact, related, and body ranking', () => {
  for (const query of ['乌萨斯', '折桠 控制', '极光 8秒寒冷', 'shuwang']) {
    const result = searchResults(prepareSearchQuery(query));
    const group = result.order[0];
    const first = result[group][0];
    const kinds = {operators: 'op', covenants: 'cv', bounties: 'bounty'};
    assert.deepEqual(
      topSearchTarget(query),
      {
        kind: kinds[group],
        id: typeof first === 'string' ? first : first.name,
      },
      query,
    );
  }
  assert.equal(matchedOnlyElite(OPERATOR['极光'], '极光 8秒寒冷'), true);
  assert.equal(matchedOnlyElite(OPERATOR['极光'], '极光 4秒寒冷'), false);
});

test('search picks up live edits to a build and compares its old key with other names', () => {
  const plan = {name: '改名后的流派', strategy: '', ops: [], note: '手写备注'};
  const builds = [{key: '原来的流派', plan}];
  const query = prepareSearchQuery('备注');
  assert.equal(searchResults(query, builds).builds[0], builds[0].key);
  plan.note = '另一段说明';
  assert.deepEqual(searchResults(query, builds).builds, []);
  assert.deepEqual(topSearchTarget('原来的流派', builds), {
    kind: 'bd',
    id: builds[0].key,
  });
});

test('indexed search follows live edits to build name, stage note and equipment', () => {
  const slot = {name: OPERATORS[0].name, alt: [OPERATORS[1].name], eq: []};
  const builds = reactive([
    {
      key: '复盘原名',
      plan: {
        name: '复盘改名',
        strategy: '',
        ops: [],
        note: '',
        stages: [{from: 2, to: 4, layers: {}, note: '阶段甲', ops: [slot]}],
      },
    },
  ]);
  const indexed = computed(() => indexSearchBuilds(builds));
  const matches = (raw) => {
    const query = prepareSearchQuery(raw);
    const res = searchResults(query, indexed.value);
    assert.deepEqual(res, searchResults(query, builds), raw);
    return res.builds;
  };
  assert.deepEqual(matches('复盘原名'), ['复盘原名']);
  assert.deepEqual(matches('复盘改名'), ['复盘原名']);
  assert.deepEqual(matches(`阶段甲 ${OPERATORS[1].name}`), ['复盘原名']);
  builds[0].plan.name = '新名称';
  builds[0].plan.stages[0].note = '阶段乙';
  builds[0].plan.stages[0].ops[0].eq.push('复盘装备');
  assert.deepEqual(matches('复盘改名'), []);
  assert.deepEqual(matches('阶段甲'), []);
  assert.deepEqual(matches('新名称'), ['复盘原名']);
  assert.deepEqual(matches('阶段乙 复盘装备'), ['复盘原名']);
});
