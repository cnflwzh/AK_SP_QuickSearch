import assert from 'node:assert/strict';
import test from 'node:test';
import {guardUpstream} from '../scripts/season-watch-release-guard.mjs';

const mainSha = 'a'.repeat(40);
const previousSource = 'b'.repeat(40);
const candidate = 'c'.repeat(40);
const maintenanceStart = '2030-03-12T06:00:00+08:00';
const start = Date.parse(maintenanceStart);
const record = {
  id: 'new-season',
  fromSeasonId: 'previous',
  seasonId: 'current',
  fromRuleVersion: 'v1',
  baselineSourceSha: previousSource,
  maintenanceStart,
  publication: null,
};
const site = {
  commit: mainSha,
  seasonId: record.fromSeasonId,
  ruleVersion: 'v1',
  ruleSource:
    'https://github.com/Kengxxiao/ArknightsGameData/blob/' +
    previousSource +
    '/zh_CN/table.json',
};
const event = {kind: 'upstream', updateId: record.id, sha: candidate};
const input = {
  event,
  updates: [record],
  mainSha,
  sites: [site, site],
  now: start,
};

test('resume a split deployment before consuming an identical or superseded upstream SHA', async () => {
  const compare = () =>
    assert.fail('cannot classify ancestry before both sites are aligned');
  for (const lagging of [
    null,
    {...site, commit: 'd'.repeat(40)},
    {...site, ruleVersion: 'v0'},
    {...site, patchId: 'other'},
  ]) {
    const result = await guardUpstream({
      ...input,
      sites: [site, lagging],
      compare,
    });
    assert.equal(result.action, 'reconcile');
  }
});

test('同版本闪断只采用双站当前 Patch 的来源，不把之前的正式基线当成冲突', async () => {
  const previous = {
    ...record,
    id: 'earlier',
    seasonId: site.seasonId,
    publication: {ruleVersion: site.ruleVersion, sourceSha: previousSource},
  };
  const patch = {
    ...record,
    seasonId: site.seasonId,
    publication: {
      ruleVersion: site.ruleVersion,
      sourceSha: candidate,
      patchId: record.id,
    },
  };
  const deployed = {
    ...site,
    patchId: record.id,
    ruleSource: site.ruleSource.replace(previousSource, candidate),
  };
  const result = await guardUpstream({
    ...input,
    updates: [previous, patch],
    sites: [deployed, deployed],
  });
  assert.equal(result.action, 'done');
});

test('only a descendant of the deployed source may start another update', async () => {
  const replay = await guardUpstream({
    ...input,
    event: {...event, sha: previousSource},
    compare: () => assert.fail('identical SHA'),
  });
  assert.equal(replay.action, 'done');
  const compare = (relation) => async (base, head) => {
    assert.equal(base, previousSource);
    assert.equal(head, candidate);
    return relation;
  };
  assert.equal(
    (await guardUpstream({...input, compare: compare('behind')})).action,
    'done',
  );
  assert.deepEqual(await guardUpstream({...input, compare: compare('ahead')}), {
    action: 'run',
    source: previousSource,
  });
  await assert.rejects(
    guardUpstream({...input, compare: compare('diverged')}),
    /历史已分叉/,
  );
});

test('retain the same candidate until the rescheduled maintenance window', async () => {
  const result = await guardUpstream({
    ...input,
    now: start - 1,
    compare: () => 'ahead',
  });
  assert.equal(result.action, 'retry');
  assert.equal(result.retryAt, start);
});

test('a subsequent formal revision supersedes the previous event even if its upstream SHA is newer', async () => {
  const active = {
    ...record,
    id: 'new-season-correction',
    fromSeasonId: 'current',
    fromRuleVersion: 'v2',
    publication: {ruleVersion: 'v3', sourceSha: previousSource},
  };
  const deployed = {
    ...site,
    seasonId: active.seasonId,
    ruleVersion: active.publication.ruleVersion,
  };
  const result = await guardUpstream({
    ...input,
    updates: [record, active],
    sites: [deployed, deployed],
    compare: () => 'ahead',
  });
  assert.equal(result.action, 'done');
});

test('conflicting source evidence on the formal branch cannot open a release', async () => {
  await assert.rejects(
    guardUpstream({
      ...input,
      updates: [{...record, baselineSourceSha: candidate}],
    }),
    /出处不足或互相冲突/,
  );
});
