import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {CURRENT_SEASON as season} from '../data/season.ts';
import {
  compareSnapshots,
  fingerprint,
} from '../scripts/season-update-extract.mjs';
import {prepareSeasonUpdate} from '../scripts/season-update-prepare.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const available = new Map(season.operators.map((op) => [op.name, op]));

function inputs({newSeason = false} = {}) {
  const [buildName, build] = Object.entries(season.coreBuilds).find(
    ([, item]) =>
      item.carries?.some((name) => available.has(name)) &&
      Object.values(item.alternatives ?? {})
        .flat()
        .some((name) => available.has(name)),
  );
  const main = build.carries.find((name) => available.has(name));
  const alt = Object.values(build.alternatives)
    .flat()
    .find((name) => available.has(name) && main !== name);
  const departed = [main, alt];
  // 现行库会展示机制提供的隐藏棋子，不能在比较可购名单时将它误算为离池。
  const hidden =
    available.get('盟约·辅助干员') ??
    season.operators.find((op) => !departed.includes(op.name));
  const before = {operators: [], hiddenOperators: []};
  for (const op of season.operators) {
    const row = {
      ...op,
      id: op.avatar,
      eliteCopies: op.eliteCopies ?? season.meta.defaultEliteCopies,
      borrowable: op.borrowable ?? false,
      backupOperator: op.backupOperator ?? null,
    };
    (op === hidden ? before.hiddenOperators : before.operators).push(row);
  }
  const newcomer = {
    ...before.operators[0],
    name: '候选测试干员',
    avatar: 'char_64612_fixture',
    id: 'char_64612_fixture',
  };
  const snapshot = {
    operators: newSeason
      ? [newcomer]
      : [
          ...before.operators.filter((op) => !departed.includes(op.name)),
          newcomer,
        ],
    hiddenOperators: [hidden, before.operators.find((op) => op.name === main)],
  };
  const diff = compareSnapshots(before, snapshot);
  const baselineSha =
    /\/blob\/([0-9a-f]{40})\//.exec(season.meta.ruleSource)?.[1] ??
    'a'.repeat(40);
  const targetSha =
    baselineSha === 'b'.repeat(40) ? 'c'.repeat(40) : 'b'.repeat(40);
  const update = {
    id: 'fixture-update',
    seasonId: newSeason ? 'fixture-next' : season.meta.id,
    ...(newSeason && {fromSeasonId: season.meta.id}),
    activityId: newSeason ? 'fixture-next-activity' : season.meta.skland.season,
    fromRuleVersion: season.meta.ruleVersion,
    fromPatchId: season.meta.patchId,
    baselineSourceSha: baselineSha,
    additions: diff.operators.added,
    departures: diff.operators.removed,
    publication: null,
  };
  const repo = 'Kengxxiao/ArknightsGameData';
  const candidate = {
    schemaVersion: 1,
    status: 'changed',
    issues: [],
    snapshot,
    diff,
    fingerprint: fingerprint(snapshot),
    source: {repo, sha: targetSha, activity: update.activityId},
    baseline: {
      repo,
      sha: baselineSha,
      activity: season.meta.skland.season,
      fingerprint: fingerprint(before),
      hiddenOperators: before.hiddenOperators.map(({id, name}) => ({id, name})),
    },
    checks: {
      updateId: update.id,
      fromRuleVersion: update.fromRuleVersion,
      baselineMatched: true,
      updateMatched: true,
      announcedAdditions: update.additions,
      announcedDepartures: update.departures,
      expectedAdditions: update.additions,
      expectedDepartures: update.departures,
    },
  };
  return {update, candidate, buildName, main, alt, hidden, newcomer};
}

function directory(t) {
  const dir = mkdtempSync(join(tmpdir(), 'quickref-prepare-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  return dir;
}

test('prepare CLI freezes executable old rules and safely prepares local builds and permanent share slots', async (t) => {
  const dir = directory(t);
  const {update, candidate, buildName, main, alt, hidden, newcomer} = inputs();
  const path = (name) => join(dir, name);
  writeFileSync(path('update.json'), JSON.stringify(update));
  writeFileSync(path('source.json'), JSON.stringify(candidate));
  const {packageDir, manifestPath} = JSON.parse(
    execFileSync(
      process.execPath,
      [
        'scripts/season-update-prepare.mjs',
        '--update',
        path('update.json'),
        '--candidate',
        path('source.json'),
        '--out-dir',
        dir,
      ],
      {cwd: root, encoding: 'utf8'},
    ),
  );
  const prepared = readJson(join(packageDir, 'prepare.json'));
  const manifest = readJson(manifestPath);
  assert.deepEqual(readJson(join(packageDir, 'candidate.json')), candidate);
  assert.deepEqual(prepared.shareOperatorIds, [
    ...season.meta.shareOperatorIds,
    64612,
  ]);
  assert.deepEqual(prepared.appendedShareSlots, [
    {index: season.meta.shareOperatorIds.length, charId: 64612},
  ]);
  for (const name of [main, alt]) {
    assert.deepEqual(
      prepared.historicalOperators.find((op) => op.name === name),
      available.get(name),
    );
    assert.ok(!prepared.proposedOperators.some((op) => op.name === name));
  }
  assert.ok(prepared.departures.find((op) => op.name === main).hiddenInTarget);
  assert.ok(prepared.proposedOperators.some((op) => op.name === hidden.name));
  assert.ok(prepared.proposedOperators.some((op) => op.name === newcomer.name));
  const affected = prepared.affectedBuilds.find(
    (item) => item.name === buildName,
  );
  assert.ok(
    affected.references.some(
      (ref) => ref.field === 'carries' && ref.operator === main,
    ),
  );
  assert.ok(
    affected.references.some(
      (ref) => ref.field === 'alternatives.option' && ref.operator === alt,
    ),
  );
  assert.ok(!Object.values(affected.proposedAlternatives).flat().includes(alt));
  assert.ok(prepared.buildsUnderReview.includes(buildName));
  const {default: frozen} = await import(
    pathToFileURL(join(packageDir, prepared.previousVersion.entry)).href
  );
  assert.equal(frozen.id, prepared.previousVersion.id);
  assert.equal(frozen.season.meta.patchId, prepared.previousVersion.patchId);
  assert.notEqual(frozen.season, season);
  assert.deepEqual(frozen.season.operators, season.operators);
  const [name, covenant] = Object.entries(season.covenants).find(
    ([, c]) => c.scaling.length,
  );
  const oldCurve = frozen.season.covenants[name].scaling[0].at;
  assert.notEqual(oldCurve, covenant.scaling[0].at);
  assert.equal(oldCurve(173), covenant.scaling[0].at(173));

  assert.deepEqual(prepareSeasonUpdate(update, candidate, dir), {
    packageDir,
    manifestPath,
  });
  const corrupt = structuredClone(candidate);
  corrupt.snapshot.operators[0].tier++;
  assert.throws(() => prepareSeasonUpdate(update, corrupt, dir), /指纹/);
  assert.deepEqual(readdirSync(path(update.id)), [manifest.key]);
  assert.deepEqual(readJson(manifestPath), manifest);
});

test('new seasons start distinct share indices and historical identities; wrong source activity is rejected', (t) => {
  const dir = directory(t);
  const {update, candidate} = inputs({newSeason: true});
  const {packageDir} = prepareSeasonUpdate(update, candidate, dir);
  const prepared = readJson(join(packageDir, 'prepare.json'));
  assert.equal(prepared.mode, 'new-season');
  assert.deepEqual(prepared.shareOperatorIds, [64612]);
  assert.deepEqual(prepared.appendedShareSlots, [{index: 0, charId: 64612}]);
  assert.deepEqual(prepared.historicalOperators, []);
  assert.deepEqual(prepared.retainedHiddenEntries, []);
  assert.ok(
    prepared.affectedBuilds.every(
      (item) => item.disposition === 'previous-season-only',
    ),
  );
  assert.throws(
    () =>
      prepareSeasonUpdate({...update, activityId: 'unrelated'}, candidate, dir),
    /活动/,
  );
});
