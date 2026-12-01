import assert from 'node:assert/strict';
import test from 'node:test';
import {fingerprint} from '../scripts/season-update-extract.mjs';
import {
  validateReleaseScope,
  validateSiteVersion,
  validateSourceReport,
} from '../scripts/season-update-release.mjs';

const baseSha = 'a'.repeat(40);
const candidateSha = 'b'.repeat(40);
const dependency = 'c'.repeat(40);
const sourceSha = 'd'.repeat(40);
const previousSourceSha = 'e'.repeat(40);
const update = {
  id: 's1-update',
  seasonId: 's1',
  activityId: 'act3autochess',
  fromRuleVersion: 'v1',
  baselineSourceSha: previousSourceSha,
  additions: ['截云'],
  departures: ['矩'],
  publication: {sourceSha, ruleVersion: 'v2'},
};
const fixed = {
  name: '截云',
  id: 'char_4078_bdhkgt',
  tier: 2,
  covenants: ['炎'],
};
const hidden = {name: '盟约·辅助干员'};
const snapshot = {operators: [fixed], hiddenOperators: [hidden]};
const report = {
  schemaVersion: 1,
  status: 'changed',
  issues: [],
  source: {
    repo: 'Kengxxiao/ArknightsGameData',
    activity: update.activityId,
    sha: sourceSha,
  },
  baseline: {
    sha: previousSourceSha,
    fingerprint: fingerprint({operators: ['矩']}),
  },
  snapshot,
  fingerprint: fingerprint(snapshot),
  checks: {
    updateMatched: true,
    baselineMatched: true,
    updateId: update.id,
    fromRuleVersion: update.fromRuleVersion,
    expectedAdditions: ['截云'],
    expectedDepartures: ['矩'],
  },
  diff: {operators: {added: ['截云'], removed: ['矩'], changed: []}},
};
const version = {
  commit: candidateSha,
  seasonId: 's1',
  ruleVersion: 'v2',
  ruleSource:
    'https://github.com/Kengxxiao/ArknightsGameData/blob/' +
    sourceSha +
    '/zh_CN/gamedata/excel/activity_table.json',
  latest: [
    {seasonId: 's1', ruleVersion: 'v1', preview: false},
    {seasonId: 's1', ruleVersion: 'v2', preview: false},
  ],
  operators: [fixed, hidden],
};

test('快进候选只可包含本次提交和已登记依赖，报告额外或缺失的提交号', () => {
  const plan = {
    baseSha,
    candidateSha,
    includedCommits: [candidateSha, dependency],
  };
  validateReleaseScope(plan, [dependency, candidateSha]);
  const unrelated = 'f'.repeat(40);
  assert.throws(
    () => validateReleaseScope(plan, [unrelated, candidateSha]),
    (error) =>
      error.message.includes(unrelated) && error.message.includes(dependency),
  );
  assert.throws(
    () =>
      validateReleaseScope({...plan, includedCommits: [dependency]}, [
        dependency,
      ]),
    /includedCommits/,
  );
});

test('仅接受本次基线和修订的完整报告，源快照修改后旧指纹失效', () => {
  validateSourceReport(report, update);
  for (const other of [
    {...report, status: 'unchanged'},
    {...report, issues: ['敌人表未同步']},
    {...report, source: {...report.source, sha: previousSourceSha}},
    {...report, baseline: {...report.baseline, sha: dependency}},
    {...report, checks: {...report.checks, updateId: '另一修订'}},
    {...report, checks: {...report.checks, updateMatched: false}},
    {...report, snapshot: {...snapshot, operators: [{...fixed, tier: 3}]}},
    {
      ...report,
      diff: {operators: {...report.diff.operators, removed: ['乌有']}},
    },
  ])
    assert.throws(() => validateSourceReport(other, update));
  assert.throws(
    () => validateSourceReport(report, {...update, publication: null}),
    /正式/,
  );
});

test('公告与实装名单不同时，核定的名单和出处须与源报告一致', () => {
  const revised = {
    ...update,
    departures: ['乌有'],
    publication: {
      ...update.publication,
      rosterCorrection: {
        additions: ['截云'],
        departures: ['矩'],
        evidence: version.ruleSource,
      },
    },
  };
  assert.throws(() => validateSourceReport(report, revised), /依据/);
  validateSourceReport(
    {
      ...report,
      checks: {...report.checks, correctionEvidence: version.ruleSource},
    },
    revised,
  );
});

test('验收两版正式目录与线上卡池，能区分隐藏单位、缺失主力、过期干员详情', () => {
  validateSiteVersion(version, candidateSha, update, report);
  validateSiteVersion(
    {...version, operators: [fixed]},
    candidateSha,
    update,
    report,
  );
  for (const page of [
    {...version, commit: baseSha},
    {...version, ruleVersion: 'v1'},
    {
      ...version,
      latest: [version.latest[0], {...version.latest[1], preview: true}],
    },
    {...version, operators: [hidden]},
    {...version, operators: [fixed, {name: '矩'}]},
    {...version, operators: [{...fixed, tier: 3}]},
    {...version, operators: [{...fixed, covenants: ['远见']}]},
  ])
    assert.throws(() =>
      validateSiteVersion(page, candidateSha, update, report),
    );
});

test('跨季版本标签相同也能发布，但旧端必须指向指定上季', () => {
  const next = {
    ...update,
    fromSeasonId: 's1',
    seasonId: 's2',
    publication: {...update.publication, ruleVersion: 'v1'},
  };
  validateSourceReport(report, next);
  const page = {
    ...version,
    seasonId: 's2',
    ruleVersion: 'v1',
    latest: [
      version.latest[0],
      {seasonId: 's2', ruleVersion: 'v1', preview: false},
    ],
  };
  validateSiteVersion(page, candidateSha, next, report);
  assert.throws(
    () =>
      validateSiteVersion(
        {...page, latest: [page.latest[1], page.latest[1]]},
        candidateSha,
        next,
        report,
      ),
    /diff\/latest/,
  );
});
