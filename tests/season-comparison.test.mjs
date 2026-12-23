import assert from 'node:assert/strict';
import test from 'node:test';
import decemberUpdate from '../data/updates/s1-20261202.json' with {type: 'json'};
import {formatBattleFactor} from '../data/index.ts';
import {
  COMPARISON_VERSIONS,
  buildComparisonVersions,
  buildUpdateComparisonCatalog,
  collectRangePatchNotes,
  collectRangeReplacements,
  latestComparisonPair,
  resolveComparisonAlias,
  resolveComparisonLink,
} from '../data/comparison/index.ts';
import {diffSeasons} from '../src/lib/season/diff.ts';
import {MAX_LAYERS} from '../src/lib/season/layers.ts';
import {buildSeasonVisualComparison} from '../src/diff/comparison.ts';
import {buildSeasonDiffInfographic} from '../src/diff/infographic.ts';
import {diffText, formatDiffSegmentsHtml} from '../src/diff/tokenDiff.ts';

const originalS1 = COMPARISON_VERSIONS.find(
  ({season, preview}) =>
    !preview &&
    season.meta.id === decemberUpdate.seasonId &&
    season.meta.ruleVersion === decemberUpdate.fromRuleVersion,
)?.season;
assert.ok(originalS1, '12 月 2 日更新的原正式快照必须保留');

test('12 月 23 日闪断沿用游戏版本，独立分享和正反对比均只含本次 Patch', () => {
  const base = COMPARISON_VERSIONS.find(({season}) => season === originalS1);
  const fromId = resolveComparisonAlias('s1@2026-12-02');
  const toId = resolveComparisonAlias('s1@preview-s1-20261223');
  assert.equal(fromId, 's1@' + decemberUpdate.publication.ruleVersion);
  assert.equal(toId, 's1@patch-s1-20261223');
  const {from, to} = latestComparisonPair(
    COMPARISON_VERSIONS.slice(
      0,
      COMPARISON_VERSIONS.findIndex((v) => v.id === toId) + 1,
    ),
  );
  assert.equal(from.id, fromId);
  assert.equal(to.id, toId);
  assert.equal(from.season.meta.ruleVersion, to.season.meta.ruleVersion);
  assert.deepEqual(from.season.leaderHealth, to.season.leaderHealth);
  assert.equal(from.season.rules.enemyAdjustments, undefined);
  assert.ok(
    to.season.rules.enemyAdjustments.some((item) =>
      item.text.includes('第 3～4 回合，敌人生命值降低'),
    ),
  );
  const {notes} = collectRangePatchNotes(COMPARISON_VERSIONS, fromId, toId);
  assert.deepEqual(notes.map((n) => n.id).sort(), [
    's1-20261223-foresight',
    's1-20261223-gear',
    's1-20261223-rounds',
  ]);
  assert.deepEqual(collectRangePatchNotes(COMPARISON_VERSIONS, toId, fromId), {
    notes,
    reversed: true,
  });
  const old = collectRangePatchNotes(COMPARISON_VERSIONS, base.id, fromId);
  assert.ok(old.notes.every((n) => !n.id.startsWith('s1-20261223-')));
  assert.deepEqual(
    collectRangePatchNotes(COMPARISON_VERSIONS, base.id, toId).notes,
    [...old.notes, ...notes],
  );
});

test('敌人调整不显示未变的领袖图表，原补丁仍有真实涨幅', () => {
  const first = COMPARISON_VERSIONS.find(
    (v) => v.id === resolveComparisonAlias('s1@2026-12-02'),
  );
  const patch = COMPARISON_VERSIONS.find(
    (v) => v.id === 's1@patch-s1-20261223',
  );
  for (const [from, to] of [
    [first, patch],
    [patch, first],
  ]) {
    const {notes, reversed} = collectRangePatchNotes(
      COMPARISON_VERSIONS,
      from.id,
      to.id,
    );
    const diff = buildSeasonVisualComparison(from.season, to.season, {
      patchNotes: notes,
      reversedNotes: reversed,
    });
    const chart = buildSeasonDiffInfographic(diff);
    assert.deepEqual(chart.leaderDeltas, []);
    assert.equal(chart.enemyTableItems.length, 2);
    assert.deepEqual(
      chart.patchNoteItems.map((item) => item.id),
      ['s1-20261223-foresight'],
    );
    assert.ok(
      !chart.macroKpis.some((item) => item.deltaText.includes('10 领袖')),
    );
    assert.ok(!chart.headlines.some((line) => line.includes('假想敌：胄调整')));
  }
  const old = buildSeasonDiffInfographic(
    buildSeasonVisualComparison(originalS1, first.season),
  );
  const boss = old.leaderDeltas.find((leader) => leader.name === '假想敌：胄');
  const row = boss.health.find(
    (r) => r.form === 'normal' && r.modeId === 'mode_multi_abyss',
  );
  assert.deepEqual([row.before, row.after], [3940000, 6501000]);
});

test('任意版本区间按实际条目拆分属性表和修正，不依赖日期、条目顺序或特定组合', () => {
  const {patchNotes} = COMPARISON_VERSIONS.find(
    (v) => v.id === 's1@patch-s1-20261223',
  );
  const tables = patchNotes
    .filter((n) => n.enemyTable)
    .map((n, i) => ({...n, id: 'table-' + i}));
  const fix = {id: 'other', kind: 'fix', category: 'rules', text: '修正规则'};
  for (const notes of [
    [],
    [fix],
    [tables[0]],
    [tables[1]],
    [tables[1], fix, tables[0]],
  ]) {
    const chart = buildSeasonDiffInfographic(
      buildSeasonVisualComparison(originalS1, originalS1, {patchNotes: notes}),
    );
    assert.deepEqual(
      chart.enemyTableItems.map((n) => n.id),
      notes.filter((n) => n.enemyTable).map((n) => n.id),
    );
    assert.deepEqual(
      chart.patchNoteItems.map((n) => n.id),
      notes.filter((n) => !n.enemyTable).map((n) => n.id),
    );
    assert.deepEqual(chart.leaderDeltas, []);
  }
});

test('闪断攻坚装备按档位保留单位和两组排除名单，公告回合独立登记', () => {
  const {season, patchNotes} = COMPARISON_VERSIONS.find(
    ({id}) => id === 's1@patch-s1-20261223',
  );
  const [rounds, gear] = season.rules.enemyAdjustments;
  const {rows, excluded} = gear.enemyTable;
  assert.equal(new Set(rows.map(([name]) => name)).size, 12);
  assert.deepEqual(
    rows.find(([name]) => name === 'LXIX'),
    ['LXIX', '+5%', '—', '+5', '+15%'],
  );
  assert.equal(excluded.all.length, 5);
  assert.equal(new Set([...excluded.all, ...excluded.extraHp]).size, 21);
  assert.deepEqual(
    rounds.enemyTable.rows.find(([name]) => name === '终极 3～4'),
    ['终极 3～4', '↓', '—', '↑', '↑'],
  );
  const note = patchNotes.find((n) => n.id === 's1-20261223-gear');
  assert.deepEqual(note.enemyTable, gear.enemyTable);
  for (const [name, hp] of rows)
    assert.ok(note.text.includes('攻坚装备' + name + ' 最大生命值 ' + hp));
});

test('特训系数按旧值计算涨跌，15 种敌人各归入同一补丁的一组', () => {
  const patch = COMPARISON_VERSIONS.find(
    ({id}) => id === resolveComparisonAlias('s1@2026-12-02'),
  );
  const factors = patch.season.rules.training.flatMap(
    (group) => group.battleFactors ?? [],
  );
  assert.equal(factors.length, 15);
  assert.equal(new Set(factors.map(([name]) => name)).size, 15);
  const up = patch.patchNotes.find((n) => n.summary?.includes('4 种上调'));
  const down = patch.patchNotes.find((n) => n.summary?.includes('11 种下调'));
  assert.ok(up.text.includes('明鉴 0.47 → 0.55（+17.02%）'));
  assert.ok(down.text.includes('御4 0.90 → 0.55（−38.89%）'));
  for (const factor of factors) {
    const [, before, after] = factor;
    const text = formatBattleFactor(factor);
    assert.equal(up.text.includes(text), after > before);
    assert.equal(down.text.includes(text), after < before);
  }
});

test('12 月 2 日预览链接转到正式修订，卡池差异使用独立的旧版快照', () => {
  const previewId = 's1@2026-12-02';
  const published = COMPARISON_VERSIONS.find(
    ({id}) => id === resolveComparisonAlias(previewId),
  );
  assert.ok(published && !published.preview);
  assert.equal(
    published.season.meta.ruleVersion,
    decemberUpdate.publication.ruleVersion,
  );
  assert.notEqual(
    published.season.meta.ruleVersion,
    originalS1.meta.ruleVersion,
  );

  const {operators} = diffSeasons(originalS1, published.season);
  assert.deepEqual(
    new Set(operators.added),
    new Set(['镜匠', '截云', '诗怀雅']),
  );
  assert.deepEqual(new Set(operators.removed), new Set(['矩', '乌有']));
  assert.deepEqual(
    published.season.operators
      .filter((op) => operators.added.includes(op.name))
      .sort((a, b) => a.tier - b.tier)
      .map((op) => [op.name, op.tier]),
    [
      ['镜匠', 1],
      ['截云', 2],
      ['诗怀雅', 3],
    ],
  );
});

test('12 月 2 日正式图解区分八名盟约与特质双改干员和等价措辞', () => {
  const revision = COMPARISON_VERSIONS.find(
    ({id}) => id === resolveComparisonAlias('s1@2026-12-02'),
  );
  const comparison = buildSeasonVisualComparison(originalS1, revision.season, {
    patchNotes: revision.patchNotes,
  });
  const chips = buildSeasonDiffInfographic(comparison).operatorTiers.flatMap(
    (tier) => tier.modifiedOps,
  );
  assert.deepEqual(
    new Set(chips.filter(({tag}) => tag === '盟约+特质').map(({name}) => name)),
    new Set([
      '拉普兰德',
      '陨星',
      '拜松',
      '卡达',
      '折光',
      '黑键',
      '艾丽妮',
      '蕾缪安',
    ]),
  );
  assert.equal(chips.find(({name}) => name === '溯光星源')?.tag, '盟约');
  assert.ok(!chips.some(({name}) => name === '可露希尔' || name === '夕'));

  const trait = comparison.entries
    .find(({name}) => name === '溯光星源')
    .rows.find(({key}) => key === 'trait');
  assert.equal(trait.changed, false);
  assert.match(trait.before, /每回合至多18层/);
  assert.match(trait.after, /每回合至多叠加18层/);

  const higherCap = {
    ...revision.season,
    operators: revision.season.operators.map((op) =>
      op.name === '溯光星源'
        ? {...op, trait: op.trait.replace('叠加18层', '叠加19层')}
        : op,
    ),
  };
  const changes = diffSeasons(originalS1, higherCap).operators.changed.find(
    ({name}) => name === '溯光星源',
  ).changes;
  assert.match(
    changes.find(({field}) => field === 'trait').after,
    /至多叠加19层/,
  );
  assert.ok(!changes.some(({field}) => field === 'elite'));
});

test('合并的勘误保留在原补丁里，旧链接仍能正反向查看完整维护差异', () => {
  const patch = COMPARISON_VERSIONS.find(
    ({id}) => id === resolveComparisonAlias('s1@2026-12-02'),
  );
  const base = COMPARISON_VERSIONS.find(({season}) => season === originalS1);
  for (const old of decemberUpdate.publication.mergedComparisonIds) {
    assert.ok(!COMPARISON_VERSIONS.some(({id}) => id === old));
    assert.equal(resolveComparisonAlias(old), patch.id);
    assert.deepEqual(resolveComparisonLink(patch.id, old), {
      fromId: base.id,
      toId: patch.id,
    });
    assert.deepEqual(resolveComparisonLink(old, patch.id), {
      fromId: patch.id,
      toId: base.id,
    });
    assert.deepEqual(resolveComparisonLink(null, old), {
      fromId: base.id,
      toId: patch.id,
    });
    assert.deepEqual(resolveComparisonLink(old, base.id), {
      fromId: patch.id,
      toId: base.id,
    });
  }
  assert.deepEqual(resolveComparisonLink(patch.id, patch.id), {
    fromId: patch.id,
    toId: patch.id,
  });
  const {notes} = collectRangePatchNotes(
    COMPARISON_VERSIONS,
    base.id,
    patch.id,
  );
  assert.equal(
    notes.filter(
      (note) =>
        note.entities?.includes('莫菲丝') && note.text.includes('卡尔顿'),
    ).length,
    4,
  );
  assert.ok(notes.some((note) => note.id === 's1-20261202-intensity'));
});

test('通用公告、确认发布与归档可连续跨季和更新季中修订', () => {
  const revision = (id, ruleVersion) => ({
    ...originalS1,
    meta: {...originalS1.meta, id, ruleVersion},
  });
  const before = revision('spring-cup', 'v1');
  const summer = revision('summer-cup', 'opening');
  const patch = revision('summer-cup', 'balance');
  const archive = {season: before, id: 'stable-first-edition'};
  const leaving = before.operators[0].name;
  const announcement = {
    ...decemberUpdate,
    id: 'summer-arrival',
    fromSeasonId: 'spring-cup',
    seasonId: 'summer-cup',
    fromRuleVersion: 'v1',
    maintenanceStart: '2027-04-10T06:00:00+08:00',
    additions: ['待实装新人'],
    departures: [leaving],
    publication: null,
  };
  const announced = buildUpdateComparisonCatalog(
    [before],
    [archive],
    [announcement],
  );
  const {from, to: preview} = latestComparisonPair(announced.versions);
  assert.equal(from.id, archive.id);
  assert.ok(preview.preview);
  assert.equal(preview.season.meta.id, 'summer-cup');
  assert.ok(preview.patchNotes.some(({text}) => text.includes('待实装新人')));
  assert.ok(
    !preview.season.operators.some(
      ({name}) => name === '待实装新人' || name === leaving,
    ),
  );
  assert.ok(from.season.operators.some(({name}) => name === leaving));
  const published = {
    ...announcement,
    publication: {ruleVersion: 'opening', sourceSha: '2'.repeat(40)},
  };
  const promoted = buildUpdateComparisonCatalog(
    [before, summer],
    [archive],
    [published],
  );
  assert.deepEqual(
    promoted.versions.map(({id}) => id),
    [archive.id, 'summer-cup@opening'],
  );
  assert.equal(promoted.aliases.get(preview.id), 'summer-cup@opening');
  assert.deepEqual(latestComparisonPair(promoted.versions), {
    from: promoted.versions[0],
    to: promoted.versions[1],
  });

  const mid = {
    ...announcement,
    id: 'extra-round',
    fromSeasonId: undefined,
    fromRuleVersion: 'opening',
  };
  const rich = {
    season: revision('summer-cup', 'announcement'),
    id: 'summer-gallery',
    preview: true,
  };
  const richPreviews = new Map([[mid.id, rich]]);
  const pending = buildUpdateComparisonCatalog(
    [before, summer],
    [archive],
    [published, mid],
    richPreviews,
  );
  assert.equal(latestComparisonPair(pending.versions).to.id, 'summer-gallery');
  const officialOpening = {season: summer, id: 'summer-cup@opening'};
  const finished = buildUpdateComparisonCatalog(
    [before, patch],
    [archive, officialOpening],
    [
      published,
      {
        ...mid,
        publication: {ruleVersion: 'balance', sourceSha: '3'.repeat(40)},
      },
    ],
    richPreviews,
  );
  const latest = latestComparisonPair(finished.versions);
  assert.deepEqual(
    [latest.from.id, latest.to.id],
    ['summer-cup@opening', 'summer-cup@balance'],
  );
  assert.equal(
    finished.versions.filter((version) => version.preview).length,
    0,
  );
  assert.equal(finished.aliases.get(preview.id), 'summer-cup@opening');
  assert.equal(finished.aliases.get('summer-gallery'), 'summer-cup@balance');
});

test('同季修订保留实际数值差异，材料换序不产生配方变动', () => {
  const season = originalS1;
  const [item, ...rest] = season.equipment;
  const next = {
    ...season,
    equipment: [
      {...item, mechanics: {...item.mechanics, deploymentSlotBonus: 2}},
      ...rest,
    ],
    equipmentCombos: season.equipmentCombos.map(([a, b, result]) => [
      b,
      a,
      result,
    ]),
  };
  const summary = diffSeasons(season, next);
  assert.deepEqual(
    summary.equipment.changed.map((entry) => entry.name),
    [item.name],
  );
  assert.deepEqual(
    summary.equipment.changed[0].changes.map((change) => change.field),
    ['deploymentSlotBonus'],
  );
  const comparison = buildSeasonVisualComparison(season, next);
  assert.equal(comparison.totals.totalChanges, 1);
  assert.equal(buildSeasonDiffInfographic(comparison).comboDiffs.length, 0);
});

test('跨季互换交换增删方向，统计与所选两版的明细一致', () => {
  const season = originalS1;
  const [retiring, joining, ...shared] = season.operators;
  const before = {...season, operators: [retiring, ...shared]};
  const after = {...season, operators: [joining, ...shared]};
  const forward = buildSeasonVisualComparison(before, after);
  const reverse = buildSeasonVisualComparison(after, before);
  for (const status of ['added', 'modified', 'removed', 'unchanged']) {
    const opposite = {added: 'removed', removed: 'added'}[status] ?? status;
    assert.equal(forward.totals[status], reverse.totals[opposite]);
    assert.equal(
      forward.totals[status],
      forward.entries.filter((entry) => entry.status === status).length,
    );
  }
  assert.equal(forward.totals.added, 1);
  assert.equal(forward.totals.removed, 1);
  const same = buildSeasonVisualComparison(after, after);
  assert.equal(same.totals.totalChanges, 0);
});

test('季中平衡补丁：支持替换配对、自选池联动、多曲线盟约、补充修正与自适应图解', () => {
  const base = originalS1;
  const lessingAdditional = (base.additionalOperators ?? []).find(
    (op) => op.name === '止颂',
  );
  assert.ok(lessingAdditional, 'S1 自选池应包含止颂');

  const next = {
    ...base,
    meta: {...base.meta, ruleVersion: 'act3autochess.V3_2 / CN 2.8.0'},
    operators: [
      ...base.operators
        .filter((op) => op.name !== '地灵')
        .map((op) => {
          if (op.name === '极光') {
            return {
              ...op,
              trait: '<获得时>【谢拉格】层数+4（每次触发后升级，至多叠加16层）',
              elite: '<获得时>【谢拉格】层数+4（每次触发后升级，至多叠加16层）',
            };
          }
          if (op.name === '锡人') {
            return {
              ...op,
              covenants: ['投资人', '迅捷'],
              trait: '<获得时>使【投资人】【迅捷】层数+2',
              elite: '<获得时>使【投资人】【迅捷】层数+4',
            };
          }
          return op;
        }),
      {
        name: '止颂',
        tier: 1,
        stars: 6,
        covenants: ['莱塔尼亚', '不屈'],
        type: '作战能力',
        avatar: lessingAdditional.avatar,
        trait: '<战斗中>若【不屈】已激活，本场战斗首次阵亡必定触发【不屈】',
        elite: '<战斗中>若【不屈】已激活，本场战斗前两次阵亡必定触发【不屈】',
        borrowable: true,
        backupOperator: '预备干员-近卫',
        melee: true,
      },
    ],
    additionalOperators: (base.additionalOperators ?? []).filter(
      (op) => op.name !== '止颂',
    ),
    covenants: {
      ...base.covenants,
      炎: {
        ...base.covenants['炎'],
        bonus:
          base.covenants['炎'].bonus +
          '；敌人元素损伤爆发时额外造成全员攻击力一定比例的同类型元素伤害',
        scaling: [
          ...base.covenants['炎'].scaling,
          {
            label: '元素爆发追伤比例(6人)',
            unit: '%',
            at: (L) => 20 + 0.5 * L,
            condition: '6 名不同炎',
          },
        ],
      },
      萨尔贡: {
        ...base.covenants['萨尔贡'],
        bonus:
          '6名不同【萨尔贡】：开技能生成流沙，萨尔贡干员攻击流沙上的敌人时附加额外真实伤害',
        scaling: [
          base.covenants['萨尔贡'].scaling[0],
          {
            label: '流沙额外真伤(6人)',
            unit: '%攻',
            at: (L) => 15 + 0.2 * L,
            condition: '6 名不同萨尔贡',
          },
        ],
      },
    },
    strategies: base.strategies.map((st) => {
      if (st.name === '阿米娅') {
        return {
          ...st,
          effect:
            '场上存在3/4/5种以上激活盟约时，所有干员攻击力、生命上限+30%/40%/50%',
        };
      }
      if (st.name === '芬') return {...st, hp: 27};
      if (st.name === '复奏') return {...st, hp: 20};
      if (st.name === '森蚺') {
        return {
          ...st,
          hp: 20,
          effect: st.effect + '；第8回合开始时获得<简易通讯机>',
        };
      }
      return st;
    }),
  };

  const patchNotes = [
    {
      id: 'fix-strategy-owner-only',
      category: 'strategies',
      kind: 'fix',
      entities: ['阿米娅', '伊奥莱塔·罗素', '大帝', '卡莱莎', '陈'],
      summary: '联机仅对选择者生效',
      text: '阿米娅、伊奥莱塔·罗素、大帝、卡莱莎、陈现在会正确地仅为选择者提供增益。',
    },
    {
      id: 'tune-snow-giant',
      category: 'covenants',
      kind: 'tuning',
      entities: ['谢拉格'],
      summary: '雪山巨人 AI 与属性优化',
      text: '优化了雪山巨人的索敌逻辑，并增加了移动速度与技能施法时长。',
    },
    {
      id: 'fix-iberia-alchemy',
      category: 'covenants',
      kind: 'fix',
      entities: ['伊比利亚'],
      summary: '炼金单元联动修复',
      text: '【伊比利亚】干员的炼金单元现在能够正确地受益于【精准】与【奥术】。',
    },
  ];

  const versions = buildComparisonVersions([
    {season: base},
    {season: next, patchNotes},
  ]);

  // 同季多修订自动区分标签
  assert.notEqual(versions[0].label, versions[1].label);

  const forwardNotes = collectRangePatchNotes(
    versions,
    versions[0].id,
    versions[1].id,
  );
  assert.equal(forwardNotes.reversed, false);
  assert.equal(forwardNotes.notes.length, 3);

  const reverseNotes = collectRangePatchNotes(
    versions,
    versions[1].id,
    versions[0].id,
  );
  assert.equal(reverseNotes.reversed, true);
  assert.equal(reverseNotes.notes.length, 3);

  const forwardReps = collectRangeReplacements(
    versions,
    versions[0].id,
    versions[1].id,
  );
  const comparison = buildSeasonVisualComparison(base, next, {
    patchNotes: forwardNotes.notes,
    replacements: forwardReps.replacements,
    reversedNotes: forwardNotes.reversed,
  });

  // 1. 自选池变动与跨池流转联动
  const extraLessing = comparison.entries.find(
    (e) => e.subKind === 'additional-operator' && e.name === '止颂',
  );
  const fixedLessing = comparison.entries.find(
    (e) => e.subKind === 'operator' && e.name === '止颂',
  );
  const removedEarthspirit = comparison.entries.find(
    (e) => e.subKind === 'operator' && e.name === '地灵',
  );
  assert.equal(extraLessing?.status, 'removed');
  assert.equal(fixedLessing?.status, 'added');
  assert.equal(removedEarthspirit?.status, 'removed');
  assert.ok(
    fixedLessing.links.some(
      (l) => l.kind === 'replaces' && l.targetName === '地灵',
    ),
  );
  assert.ok(
    fixedLessing.links.some(
      (l) => l.kind === 'pool-transfer' && l.targetKey === extraLessing.key,
    ),
  );
  // 对位替换的地灵应紧随止颂之后，不被调整干员拆散
  const fixedIdx = comparison.entries.indexOf(fixedLessing);
  const removedIdx = comparison.entries.indexOf(removedEarthspirit);
  assert.equal(removedIdx, fixedIdx + 1);

  // 新增干员的默认字段与诊断标记降级为 secondary/meta，核心特质保持 primary
  assert.equal(
    fixedLessing.rows.find((r) => r.key === 'sellMechanics')?.importance,
    'secondary',
  );
  assert.equal(
    fixedLessing.rows.find((r) => r.key === 'melee')?.importance,
    'meta',
  );
  assert.equal(
    fixedLessing.rows.find((r) => r.key === 'trait')?.importance,
    'primary',
  );

  // 2. 初始与精锐特质完全一致的干员合并单行
  const aurora = comparison.entries.find(
    (e) => e.subKind === 'operator' && e.name === '极光',
  );
  assert.equal(
    aurora?.rows.some((r) => r.key === 'elite'),
    false,
  );
  assert.equal(
    aurora?.rows.find((r) => r.key === 'trait')?.label,
    '初始 / 精锐特质（相同）',
  );

  // 3. 纯机制修复实体自动唤醒为 modified + noteOnly
  const emperor = comparison.entries.find(
    (e) => e.category === 'strategies' && e.name === '大帝',
  );
  const iberia = comparison.entries.find(
    (e) => e.category === 'covenants' && e.name === '伊比利亚',
  );
  assert.equal(emperor?.status, 'modified');
  assert.equal(emperor?.noteOnly, true);
  assert.equal(iberia?.status, 'modified');
  assert.equal(iberia?.noteOnly, true);

  // 4. 图解模型：平衡补丁 KPI、多曲线、同阶调整、策略拆组、零变动模块收起
  const ig = buildSeasonDiffInfographic(comparison);
  assert.equal(ig.kpiMode, 'patch');
  assert.equal(ig.hasDispatchChanges, false);
  assert.ok(
    ig.unchangedModules.some((m) => m.id === 'equipment') &&
      ig.unchangedModules.some((m) => m.id === 'rules'),
  );
  // 盟约多曲线：炎新增 1 条、萨尔贡新增 1 条 + 移除 2 条
  assert.ok(
    ig.covenantCurves.some(
      (c) => c.name === '炎' && c.mode === 'added' && c.afterAt100 === 70,
    ),
  );
  assert.ok(
    ig.covenantCurves.some(
      (c) => c.name === '萨尔贡' && c.mode === 'added' && c.afterAt100 === 35,
    ),
  );
  assert.equal(
    ig.covenantCurves.filter((c) => c.name === '萨尔贡' && c.mode === 'removed')
      .length,
    2,
  );
  // 干员等阶分布应包含 Ⅰ 阶对位替换 + Ⅱ/Ⅲ 阶同阶调整 + 自选池变动
  const tier1 = ig.operatorTiers.find((t) => t.tier === 1);
  const tier2 = ig.operatorTiers.find((t) => t.tier === 2);
  const tier3 = ig.operatorTiers.find((t) => t.tier === 3);
  assert.equal(tier1?.replacements.length, 1);
  assert.ok(tier2?.modifiedOps.some((op) => op.name === '锡人'));
  assert.ok(tier3?.modifiedOps.some((op) => op.name === '极光'));
  assert.equal(ig.additionalOperatorChanges.length, 1);

  // 策略拆组：生命变动按增减幅降序（芬 +3 在 复奏 -4 之前），技能/修复独立成组
  assert.deepEqual(
    ig.strategyHpChanges.map((s) => s.name),
    ['芬', '复奏', '森蚺'],
  );
  assert.ok(ig.strategySkillOnlyChanges.some((s) => s.name === '阿米娅'));
  assert.ok(ig.strategySkillOnlyChanges.some((s) => s.name === '大帝'));
  assert.equal(ig.patchNoteItems.length, 3);
});

test('词级与多行 Diff：斜杠分档整体对比、多行结构化按行对齐且保留换行', () => {
  const tierNums = diffText(
    '所有干员攻击力、生命上限+20%/30%/40%',
    '所有干员攻击力、生命上限+30%/40%/50%',
  );
  assert.deepEqual(
    tierNums.left.filter((s) => s.kind === 'del').map((s) => s.text),
    ['+20%/30%/40%'],
  );
  assert.deepEqual(
    tierNums.right.filter((s) => s.kind === 'add').map((s) => s.text),
    ['+30%/40%/50%'],
  );

  const multiline = diffText(
    '攻速增益持续 · 0 层 5秒 / 100 层 27秒\n流沙每5秒法伤(6人) · 0 层 5000 / 100 层 7500',
    '攻速增益持续 · 0 层 5秒 / 100 层 27秒\n流沙额外真伤(6人) · 0 层 15%攻 / 100 层 35%攻',
  );
  const leftHtml = formatDiffSegmentsHtml(multiline.left);
  const rightHtml = formatDiffSegmentsHtml(multiline.right);
  assert.ok(leftHtml.includes('<br>'));
  assert.ok(rightHtml.includes('<br>'));
  // 第一行未变不应被包进 <del>/<ins>
  assert.ok(leftHtml.startsWith('攻速增益持续'));
  assert.ok(rightHtml.startsWith('攻速增益持续'));
  assert.ok(leftHtml.includes('<del class="df-tok-del">流沙每'));
  assert.ok(rightHtml.includes('<ins class="df-tok-add">流沙额外真伤'));
});

test('装备与悬赏/规则专项补丁：动态 KPI 自动切换至真实变动模块并产出装备与悬赏摘要', () => {
  const base = originalS1;
  const next = {
    ...base,
    meta: {...base.meta, ruleVersion: 'act3autochess.V3_3 / CN 2.8.5'},
    equipment: base.equipment.map((eq, idx) =>
      idx === 0
        ? {...eq, price: eq.price + 1, effect: '攻击力+20%'}
        : idx === 1
          ? {...eq, advanced: '防御力+45%'}
          : eq,
    ),
    rules: {
      ...base.rules,
      bounties: base.rules.bounties.map((b, idx) =>
        idx === 1 ? {...b, funds: b.funds + 1} : b,
      ),
      dispatchByMode: base.rules.dispatchByMode.map((table, i) =>
        i === 2
          ? table.map((row) =>
              row.level === 3 ? {...row, upgradeCost: 4} : row,
            )
          : table,
      ),
    },
  };

  const comparison = buildSeasonVisualComparison(base, next);
  const ig = buildSeasonDiffInfographic(comparison);

  assert.equal(ig.kpiMode, 'patch');
  // 动态 KPI 不应包含 0 变动的干员或策略，只展示真实发生变化的模块
  assert.ok(ig.macroKpis.length >= 2);
  assert.ok(ig.macroKpis.every((kpi) => kpi.changed));
  assert.ok(ig.macroKpis.some((kpi) => kpi.label.includes('装备')));
  assert.ok(ig.macroKpis.some((kpi) => kpi.label.includes('悬赏')));
  assert.equal(ig.equipmentChanges.length, 2);
  assert.equal(ig.bountyChanges.length, 1);
  assert.equal(ig.hasDispatchChanges, true);
  assert.ok(ig.ruleChanges.some((r) => r.key === 'dispatchByMode'));
  assert.equal(ig.strategyDeltas.length, 0);
});

test('三版本链式跨季对比：不串入上季季中热修、跨季不误判自动替换、支持非6人强化与稳定分类ID', () => {
  const s1Base = originalS1;
  const s1Mid = {
    ...s1Base,
    meta: {...s1Base.meta, ruleVersion: 's1.mid'},
  };
  const s2Base = {
    ...s1Base,
    meta: {
      ...s1Base.meta,
      id: 's2',
      guideSubtitle: '序列Ⅱ',
      ruleVersion: 's2.0',
    },
    strategyCategories: s1Base.strategyCategories.map((cat) =>
      cat.id === 'faction' ? {...cat, label: '盟约专属'} : cat,
    ),
    operators: [
      ...s1Base.operators.filter((op) => op.name !== '地灵'),
      {
        ...s1Base.operators[0],
        name: 'S2新干员',
        tier: 1,
      },
    ],
    covenants: {
      ...s1Base.covenants,
      炎: {
        ...s1Base.covenants['炎'],
        bonus: '4名不同【炎】：全新四炎机制效果',
      },
    },
  };

  const versions = buildComparisonVersions([
    {season: s1Base},
    {
      season: s1Mid,
      patchNotes: [
        {
          id: 's1-hotfix',
          category: 'covenants',
          kind: 'fix',
          entities: ['伊比利亚'],
          summary: 'S1季中热修',
          text: '仅属于 S1 的热修说明。',
        },
        {
          id: 'global-rule-note',
          category: 'rules',
          kind: 'mechanic',
          scope: 'global',
          summary: '跨季通用说明',
          text: '跨赛季延续生效的规则说明。',
        },
      ],
    },
    {season: s2Base},
  ]);

  // S1初版 -> S2初版 跨季时自动过滤 S1 季中热修，但保留 scope: 'global'
  const crossNotes = collectRangePatchNotes(
    versions,
    versions[0].id,
    versions[2].id,
  );
  assert.deepEqual(
    crossNotes.notes.map((n) => n.id),
    ['global-rule-note'],
  );

  const crossComparison = buildSeasonVisualComparison(s1Base, s2Base, {
    patchNotes: crossNotes.notes,
  });
  // 跨大赛季 Ⅰ 阶 1 进 1 出不应自动误判为对位替换
  assert.equal(crossComparison.replacements.length, 0);
  // 策略分类仍保留稳定 ID 'faction'，即便展示标签已改名“盟约专属”
  const yanStrategy = crossComparison.entries.find(
    (e) => e.category === 'strategies' && e.name === '望',
  );
  assert.equal(yanStrategy?.strategyCategoryId, 'faction');

  // 非 6 人强化（4名）动态识别摘要
  const ig = buildSeasonDiffInfographic(crossComparison);
  const yanNode = ig.covenantNodes.find((c) => c.name === '炎');
  assert.ok(yanNode?.brief.includes('4名强化调整'));
});

test('同季多修订自动派生紧凑 shortLabel，并在主版本号冲突时回退到次级版本标识', () => {
  const base = originalS1;
  const s1Hotfix = {
    ...base,
    meta: {...base.meta, ruleVersion: 'act3autochess.V3_1 / CN 2.7.99'},
  };
  const s1Next = {
    ...base,
    meta: {...base.meta, ruleVersion: 'act3autochess.V3_2 / CN 2.8.0'},
  };

  // 不同主版本号：提取紧凑 V3.1 / V3.2
  const distinct = buildComparisonVersions([{season: base}, {season: s1Next}]);
  assert.equal(distinct[0].shortLabel, 'S1 · V3.1');
  assert.equal(distinct[1].shortLabel, 'S1 · V3.2');

  // 相同 V3_1 但不同客户端版本：自动切换至 CN 2.7.91 / CN 2.7.99 防重名
  const colliding = buildComparisonVersions([
    {season: base},
    {season: s1Hotfix},
  ]);
  assert.equal(colliding[0].shortLabel, 'S1 · CN 2.7.91');
  assert.equal(colliding[1].shortLabel, 'S1 · CN 2.7.99');
});

test('多行词元对比在首尾和中间空行下均无损重建两侧原文', () => {
  for (const [before, after] of [
    ['\n', 'x'],
    ['x', '\n'],
    ['\n\n甲', '\n乙\n'],
    ['甲\n\n乙', '甲\n丙\n乙'],
    ['甲\n乙\n', '\n甲\n乙'],
  ]) {
    const result = diffText(before, after);
    assert.equal(result.left.map((s) => s.text).join(''), before);
    assert.equal(result.right.map((s) => s.text).join(''), after);
  }
});

test('多条盟约公式仅在特定层数变化时，两个比较方向均保留相同采样层数', () => {
  const base = COMPARISON_VERSIONS[0].season;
  const [name, covenant] = Object.entries(base.covenants)[0];
  const withScaling = (scaling) => ({
    ...base,
    covenants: {...base.covenants, [name]: {...covenant, scaling}},
  });
  const thresholds = [1, 137, MAX_LAYERS];
  const metrics = thresholds.map((point) => ({
    label: '区间' + point,
    unit: '%',
    at: () => 0,
  }));
  const from = withScaling(metrics);
  const to = withScaling(
    metrics
      .map((metric, i) => ({
        ...metric,
        at: (n) => Number(n === thresholds[i]),
      }))
      .reverse(),
  );
  for (const [left, right] of [
    [from, to],
    [to, from],
  ]) {
    const changed = diffSeasons(left, right).covenants.changed;
    assert.deepEqual(
      changed.map((entry) => entry.name),
      [name],
    );
    const scaling = changed[0].changes.find(({field}) => field === 'scaling');
    assert.ok(scaling);
    const updated = left === to ? scaling.before : scaling.after;
    const original = left === to ? scaling.after : scaling.before;
    for (const point of thresholds) {
      const line = (value) =>
        value.split('\n').find((row) => row.startsWith('区间' + point + ' · '));
      assert.ok(line(updated)?.includes(point + ' 层 1%'));
      assert.ok(line(original)?.includes(point + ' 层 0%'));
    }
  }
});
