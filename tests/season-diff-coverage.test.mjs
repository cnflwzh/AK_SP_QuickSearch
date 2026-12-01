import assert from 'node:assert/strict';
import test from 'node:test';
import {
  validateCoverageTargets,
  validateDiffCoverage,
} from '../scripts/season-diff-coverage.mjs';

function audit() {
  const notice = '调整部分模拟难度对应的模拟强度';
  const entry = {
    key: 'global:rules',
    name: '赛制',
    status: 'modified',
    rows: [
      {
        key: 'roundTime',
        label: '作战时限',
        before: '60',
        after: '65',
        changed: true,
      },
    ],
    notes: [
      {id: 'intensity', text: '部分难度的模拟强度有调整，具体数值待确认。'},
      {id: 'pool', text: '致命组新增军犬。'},
    ],
    searchText:
      '赛制 作战时限 60 65 部分难度的模拟强度有调整，具体数值待确认。 致命组新增军犬。',
  };
  return {
    officialLines: [notice],
    notices: [
      {line: notice, targets: [{note: 'intensity', terms: ['模拟强度']}]},
    ],
    sources: [
      {
        section: 'enemies',
        change: 'added',
        ids: ['enemy_dog'],
        targets: [{note: 'pool', terms: ['军犬']}],
      },
      {
        section: 'rules',
        change: 'changed',
        ids: ['roundTime'],
        targets: [{entry: 'global:rules', field: 'roundTime', terms: ['65']}],
      },
      {
        section: 'rules',
        change: 'changed',
        ids: ['versionId'],
        reason: '修订号只用于选择活动配置。',
      },
    ],
    comparison: {entries: [entry]},
    report: {
      diff: {
        sections: ['rules', 'enemies'],
        sectionChanges: {
          rules: {added: [], removed: [], changed: ['versionId', 'roundTime']},
          enemies: {added: ['enemy_dog'], removed: [], changed: []},
        },
      },
    },
  };
}

test('逐项核对公告、实装变动及内部变化，遇到新旧条目数量相同也识别漏项', () => {
  const data = audit();
  assert.deepEqual(validateDiffCoverage(data), {notices: 1, sources: 3});
  data.officialLines = ['更正后的模拟强度调整'];
  assert.throws(() => validateDiffCoverage(data), /遗漏：更正后的模拟强度调整/);
  data.officialLines = [data.notices[0].line];
  data.report.diff.sectionChanges.enemies.added = ['enemy_another'];
  assert.throws(() => validateDiffCoverage(data), /enemy_another.*enemy_dog/);
  data.report.diff.sectionChanges.enemies.added = ['enemy_dog'];
  data.sources.push(data.sources[0]);
  assert.throws(() => validateDiffCoverage(data), /重复核对/);
});

test('离线核对拒绝借用同一卡片上的其他说明、未变字段或未进入页面检索的词', () => {
  const data = audit();
  data.notices[0].targets = [{note: 'pool', terms: ['模拟强度']}];
  assert.throws(() => validateCoverageTargets(data), /说明 pool/);
  data.notices[0].targets = [
    {entry: 'leader:其他领袖', note: 'intensity', terms: ['模拟强度']},
  ];
  assert.throws(() => validateCoverageTargets(data), /leader:其他领袖/);
  data.notices[0].targets = [{entry: 'global:rules', field: 'roundTime'}];
  data.comparison.entries[0].rows[0].changed = false;
  assert.throws(
    () => validateCoverageTargets(data),
    /没有可见的 roundTime 字段变化/,
  );
  data.comparison.entries[0].rows[0].changed = true;
  data.comparison.entries[0].searchText = '赛制 作战时限 60 65';
  assert.throws(() => validateCoverageTargets(data), /军犬/);
});

test('固定池进出不能用内部变化或其他干员的真实变动条目代替', () => {
  const data = audit();
  const section = {added: ['alpha'], removed: [], changed: []};
  data.report.diff.sections.push('operators');
  data.report.diff.sectionChanges.operators = section;
  data.report.diff.identities = {added: [{id: 'alpha', name: '甲'}]};
  const item = {section: 'operators', change: 'added', ids: ['alpha']};
  data.sources.push({...item, reason: '其他批次已核实。'});
  assert.throws(() => validateDiffCoverage(data), /缺少「甲」对应的进出条目/);
  data.comparison.entries.push({
    key: 'operator:乙',
    name: '乙',
    status: 'added',
    rows: [],
    notes: [],
    searchText: '乙',
  });
  data.sources[data.sources.length - 1] = {
    ...item,
    targets: [{entry: 'operator:乙', field: 'added'}],
  };
  assert.throws(() => validateDiffCoverage(data), /缺少「甲」对应的进出条目/);
});

test('同一公告行列出多名干员，不能只登记其中一名，空实装变动分区也不能放行', () => {
  const data = audit();
  data.notices = [
    {
      line: '调整固定干员所属盟约：甲、乙',
      targets: [{entry: 'operator:甲', field: 'covenants'}],
    },
  ];
  for (const name of ['甲', '乙'])
    data.comparison.entries.push({
      key: `operator:${name}`,
      name,
      status: 'modified',
      notes: [],
      rows: [
        {
          key: 'covenants',
          label: '所属盟约',
          before: '炎',
          after: '奥术',
          changed: true,
        },
      ],
      searchText: name + ' 所属盟约 炎 奥术',
    });
  assert.throws(() => validateCoverageTargets(data), /缺少可查目标：乙/);
  data.comparison.entries.push({
    ...data.comparison.entries.at(-1),
    key: 'additional-operator:乙',
  });
  data.notices[0].targets.push({
    entry: 'additional-operator:乙',
    field: 'covenants',
  });
  assert.throws(() => validateCoverageTargets(data), /缺少可查目标：乙/);
  data.notices[0].targets.push({entry: 'operator:乙', field: 'covenants'});
  data.officialLines = [data.notices[0].line];
  data.sources = [];
  data.report.diff = {sections: [], sectionChanges: {}};
  assert.throws(() => validateDiffCoverage(data), /未包含任何分区/);
});
