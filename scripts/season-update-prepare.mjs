import {createHash} from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import {dirname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import ts from 'typescript';
import {COMPARISON_VERSIONS} from '../data/comparison/index.ts';
import {CURRENT_SEASON} from '../data/season.ts';
import {fingerprint} from './season-update-extract.mjs';
import {extractLeaderHealth} from './season-leader-health.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const json = (data) => JSON.stringify(data, null, 2) + '\n';
const digest = (data) => createHash('sha256').update(data).digest('hex');
const shaPattern = /^[0-9a-f]{40}$/;
const readJson = (path) =>
  JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));

function requireMatch(condition, reason) {
  if (!condition) throw new Error(reason);
}

function charId(avatar) {
  const match = /^char_(\d+)_/.exec(avatar);
  requireMatch(
    match && Number.isSafeInteger(Number(match[1])),
    `无效的干员资源 ID：${avatar}`,
  );
  return Number(match[1]);
}

function sameNames(left, right) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    new Set(right).size === right.length &&
    right.every((name) => left.includes(name))
  );
}

function checkSource(update, report, previous) {
  requireMatch(
    typeof update.id === 'string' && /^[a-z\d][a-z\d_-]*$/i.test(update.id),
    '更新记录缺少可用的稳定 ID。',
  );
  requireMatch(
    typeof update.seasonId === 'string' &&
      /^[a-z\d][a-z\d_-]*$/i.test(update.seasonId),
    '更新记录缺少目标赛季 ID。',
  );
  requireMatch(
    previous.meta.id === (update.fromSeasonId ?? update.seasonId) &&
      previous.meta.ruleVersion === update.fromRuleVersion &&
      previous.meta.patchId === update.fromPatchId,
    '当前正式赛季或修订与更新记录的基线不符。',
  );
  const publishedSha = previous.meta.ruleSource.match(
    /\/blob\/([0-9a-f]{40})\//,
  )?.[1];
  requireMatch(
    !publishedSha || publishedSha === update.baselineSourceSha,
    '基线提交与仓库正式规则来源不同。',
  );
  requireMatch(
    report.schemaVersion === 1 &&
      report.status === 'changed' &&
      Array.isArray(report.issues) &&
      report.issues.length === 0 &&
      report.checks?.updateMatched === true &&
      report.checks?.baselineMatched === true &&
      report.checks.updateId === update.id &&
      report.checks.fromRuleVersion === update.fromRuleVersion,
    '本次公告的取数尚未核对完整，或取数使用了不同的更新记录。',
  );
  requireMatch(
    shaPattern.test(update.baselineSourceSha) &&
      report.baseline?.sha === update.baselineSourceSha &&
      report.source?.repo === 'Kengxxiao/ArknightsGameData' &&
      report.baseline.repo === report.source.repo &&
      shaPattern.test(report.source?.sha) &&
      report.source.sha !== report.baseline.sha &&
      /^[0-9a-f]{64}$/.test(report.baseline.fingerprint) &&
      report.snapshot &&
      report.fingerprint === fingerprint(report.snapshot),
    '候选或基线的来源、指纹无效。',
  );
  requireMatch(
    update.activityId &&
      report.source.activity === update.activityId &&
      report.baseline.activity ===
        (update.baselineActivityId ??
          previous.meta.skland?.season ??
          update.activityId),
    '候选或基线不属于对应活动。',
  );
  const expected = update.publication?.rosterCorrection ?? update;
  requireMatch(
    !update.publication?.rosterCorrection ||
      (typeof expected.evidence === 'string' &&
        expected.evidence.trim() &&
        report.checks.correctionEvidence === expected.evidence),
    '实装名单勘误的来源与取数报告不符。',
  );
  requireMatch(
    sameNames(update.additions, report.checks.announcedAdditions) &&
      sameNames(update.departures, report.checks.announcedDepartures) &&
      sameNames(expected.additions, report.checks.expectedAdditions) &&
      sameNames(expected.departures, report.checks.expectedDepartures) &&
      sameNames(expected.additions, report.diff?.operators?.added) &&
      sameNames(expected.departures, report.diff?.operators?.removed) &&
      (!update.confirmedSourceSha ||
        update.confirmedSourceSha === report.source.sha) &&
      (update.expectedSections ?? []).every((key) =>
        report.diff?.sections?.includes(key),
      ),
    '公告登记的增减名单已变化，请重新核对取数结果。',
  );
  if (update.publication)
    requireMatch(
      report.source.sha === update.publication.sourceSha,
      '该记录已发布，其他上游提交需登记为新的勘误候选。',
    );
  requireMatch(
    Array.isArray(report.snapshot?.operators) &&
      report.snapshot.operators.length > 0 &&
      Array.isArray(report.diff?.sections) &&
      Array.isArray(report.diff?.operators?.changed),
    '候选缺少完整固定池或与上次取数的差异。',
  );
}

function fixedPool(rows) {
  const indexes = new Set();
  const names = new Map();
  for (const op of rows) {
    requireMatch(
      typeof op.name === 'string' &&
        op.name.trim() &&
        !names.has(op.name) &&
        typeof op.avatar === 'string' &&
        op.id === op.avatar &&
        !indexes.has(charId(op.avatar)),
      `固定池身份缺失或重复：${op.name}`,
    );
    requireMatch(
      Number.isInteger(op.tier) &&
        op.tier >= 1 &&
        Number.isInteger(op.stars) &&
        Array.isArray(op.covenants) &&
        op.covenants.every((name) => typeof name === 'string') &&
        ['type', 'trait', 'elite'].every(
          (key) => typeof op[key] === 'string',
        ) &&
        Number.isInteger(op.eliteCopies) &&
        op.eliteCopies > 0 &&
        typeof op.borrowable === 'boolean' &&
        (op.backupOperator === null || typeof op.backupOperator === 'string'),
      `候选无法还原干员资料：${op.name}`,
    );
    indexes.add(charId(op.avatar));
    names.set(op.name, op);
  }
  return names;
}

function prepareOperators(update, report, previous) {
  const pool = fixedPool(report.snapshot.operators);
  const old = new Map(previous.operators.map((op) => [op.name, op]));
  const sameSeason = previous.meta.id === update.seasonId;
  const history = new Map(
    (sameSeason ? (previous.historicalOperators ?? []) : []).map((op) => [
      op.name,
      op,
    ]),
  );
  // 旧速查还单列个别机制提供的隐藏棋子。首次从可购买变成隐藏才属于本次离池。
  const hidden = new Set(
    (report.snapshot.hiddenOperators ?? []).map((op) => op.avatar),
  );
  const oldHidden = new Set(
    (report.baseline.hiddenOperators ?? []).map((op) => op.id),
  );
  const retainedHidden = sameSeason
    ? previous.operators.filter(
        (op) => oldHidden.has(op.avatar) && hidden.has(op.avatar),
      )
    : [];
  const retainedNames = new Set(retainedHidden.map((op) => op.name));
  const departed = previous.operators.filter(
    (op) => !pool.has(op.name) && !retainedNames.has(op.name),
  );
  const added = [...pool.values()].filter(
    (op) => !old.has(op.name) || oldHidden.has(op.avatar),
  );
  if (sameSeason) {
    const formerlyAvailable = departed.filter(
      (op) => !oldHidden.has(op.avatar),
    );
    requireMatch(
      sameNames(
        formerlyAvailable.map((op) => op.name),
        report.diff.operators.removed,
      ) &&
        sameNames(
          added.map((op) => op.name),
          report.diff.operators.added,
        ),
      '仓库固定池与本次取数所用基线不同，请核对两侧完整名单。',
    );
    for (const op of departed) history.set(op.name, op);
  }
  const ids = [...(sameSeason ? previous.meta.shareOperatorIds : [])];
  requireMatch(new Set(ids).size === ids.length, '基线分享槽含重复干员编号。');
  const knownIds = new Set(ids);
  const newIds = [...pool.values()]
    .map((op) => charId(op.avatar))
    .filter((id) => !knownIds.has(id))
    .sort((a, b) => a - b);
  if (sameSeason) {
    for (const op of [...previous.operators, ...history.values()])
      requireMatch(
        knownIds.has(charId(op.avatar)),
        `基线遗失干员旧分享槽：${op.name}`,
      );
  }
  const shareSlots = newIds.map((id, n) => ({
    index: ids.length + n,
    charId: id,
  }));
  ids.push(...newIds);
  requireMatch(ids.length <= 65536, '目标赛季的固定池超过分享协议容量。');
  const changed = new Set(report.diff.operators.changed);
  const needsOperatorReview = [];
  const proposedOperators = [...pool.values()].map((op) => {
    const former = sameSeason
      ? (old.get(op.name) ?? history.get(op.name))
      : undefined;
    if (former)
      requireMatch(
        former.avatar === op.avatar,
        `同名干员稳定身份有变：${op.name}`,
      );
    // 平衡性未变时保留站内速查文案；来源原字段始终完整保存在 candidate.json。
    if (
      sameSeason &&
      old.has(op.name) &&
      !oldHidden.has(op.avatar) &&
      !changed.has(op.name)
    )
      return former;
    const proposed = {...former};
    for (const key of [
      'name',
      'avatar',
      'tier',
      'stars',
      'covenants',
      'type',
      'trait',
      'elite',
      'eliteCopies',
      'borrowable',
    ])
      proposed[key] = op[key];
    if (op.backupOperator) proposed.backupOperator = op.backupOperator;
    else delete proposed.backupOperator;
    needsOperatorReview.push({
      name: op.name,
      reason: former
        ? '复核已继承的战斗职能、装备判定与站内速查措辞。'
        : '补录或核对实战职能、装备判定与图像资源。',
    });
    return proposed;
  });
  const priorOrder = new Map(previous.operators.map((op, i) => [op.name, i]));
  const order = (op) =>
    sameSeason ? (priorOrder.get(op.name) ?? Infinity) : Infinity;
  proposedOperators.push(...retainedHidden);
  proposedOperators.sort(
    (a, b) =>
      a.tier - b.tier ||
      order(a) - order(b) ||
      charId(a.avatar) - charId(b.avatar),
  );
  const extra = new Map(
    (previous.additionalOperators ?? []).map((op) => [op.avatar, op.source]),
  );
  return {
    mode: sameSeason ? 'revision' : 'new-season',
    additions: added.map((op) => ({
      name: op.name,
      avatar: op.avatar,
      previousAdditionalSource: extra.get(op.avatar) ?? null,
    })),
    departures: departed.map((op) => ({
      name: op.name,
      avatar: op.avatar,
      hiddenInTarget: hidden.has(op.avatar),
    })),
    historicalOperators: [...history.values()],
    shareOperatorIds: ids,
    appendedShareSlots: shareSlots,
    proposedOperators,
    retainedHiddenEntries: retainedHidden.map((op) => ({
      name: op.name,
      avatar: op.avatar,
    })),
    needsOperatorReview,
  };
}

function prepareBuilds(previous, operators, changed) {
  const departed = new Set(operators.departures.map((op) => op.name));
  const affected = new Set([...departed, ...changed]);
  const builds = [
    ...Object.entries(previous.coreBuilds).map(([name, build]) => ({
      name,
      kind: 'core',
      build,
    })),
    ...previous.mixedBuilds.map((build) => ({
      name: build.name,
      kind: 'mixed',
      build,
    })),
  ];
  return builds.flatMap(({name, kind, build}) => {
    const references = [];
    const note = (field, operator, text) => {
      if (affected.has(operator))
        references.push({
          field,
          operator,
          change: departed.has(operator) ? 'departed' : 'changed',
          ...(text && {text}),
        });
    };
    for (const op of build.lineup) note('lineup', op);
    for (const op of build.carries ?? []) note('carries', op);
    const alternatives = {};
    for (const [primary, list] of Object.entries(build.alternatives ?? {})) {
      note('alternatives.primary', primary);
      for (const op of list) note('alternatives.option', op, primary);
      const kept = list.filter((op) => !departed.has(op));
      if (kept.length) alternatives[primary] = kept;
    }
    for (const [field, text] of [
      ['tagline', build.tagline],
      ...build.tips.map((tip, i) => [`tips[${i}]`, tip]),
    ])
      for (const op of affected) if (text.includes(op)) note(field, op, text);
    if (operators.mode === 'new-season')
      return [{name, kind, disposition: 'previous-season-only', references}];
    if (!references.length) return [];
    const removalOnly = references.every(
      (item) =>
        item.change === 'departed' && item.field === 'alternatives.option',
    );
    return [
      {
        name,
        kind,
        references,
        proposedAlternatives: alternatives,
        disposition: removalOnly ? 'remove-departed-alternatives' : 'review',
      },
    ];
  });
}

/** 整个依赖图原样冻结，保留运行时公式、规则函数和本地类型；入口可以直接移入版本目录。 */
function freezePrevious(previousEntry) {
  const dataRoot = join(root, 'data');
  const files = new Map();
  function capture(path) {
    const rel = relative(dataRoot, path);
    requireMatch(
      !isAbsolute(rel) && !rel.startsWith('..' + sep) && rel !== '..',
      `赛季快照引用了 data 目录外的文件：${path}`,
    );
    const key = 'previous/data/' + rel.split(sep).join('/');
    if (files.has(key)) return;
    const source = readFileSync(path, 'utf8');
    files.set(key, source);
    if (path.endsWith('.json')) return;
    for (const {fileName} of ts.preProcessFile(source, true, true)
      .importedFiles) {
      requireMatch(
        fileName.startsWith('.'),
        `赛季快照引用了外部模块：${fileName}`,
      );
      capture(resolve(dirname(path), fileName));
    }
  }
  capture(join(dataRoot, 'season.ts'));
  const {id, label, shortLabel, patchNotes, replacements} = previousEntry;
  files.set(
    'previous/index.ts',
    [
      "import {CURRENT_SEASON} from './data/season.ts';",
      'export const FROZEN_SEASON = CURRENT_SEASON;',
      `const version = ${JSON.stringify({id, label, shortLabel, patchNotes, replacements}, null, 2)} as const;`,
      'export default {...version, season: FROZEN_SEASON};',
      '',
    ].join('\n'),
  );
  return files;
}

/** 仅写临时目录；内容寻址的整包目录最后一次性出现，重跑不覆盖较早成功的候选。 */
function storePackage(outDir, id, files) {
  const checksums = Object.fromEntries(
    [...files]
      .sort(([a], [b]) => a.localeCompare(b, 'en'))
      .map(([name, content]) => [name, digest(content)]),
  );
  const key = digest(json(checksums));
  const parent = join(outDir, id);
  const target = join(parent, key);
  files.set(
    'manifest.json',
    json({schemaVersion: 1, id, key, files: checksums}),
  );
  function verify() {
    for (const [name, content] of files)
      requireMatch(
        readFileSync(join(target, name), 'utf8') === content,
        `已有候选包内容不符：${target}/${name}`,
      );
  }
  if (existsSync(target)) {
    verify();
  } else {
    mkdirSync(parent, {recursive: true});
    const stage = mkdtempSync(join(parent, '.prepare-'));
    try {
      for (const [name, content] of files) {
        const path = join(stage, name);
        mkdirSync(dirname(path), {recursive: true});
        writeFileSync(path, content, {flag: 'wx'});
      }
      try {
        renameSync(stage, target);
      } catch (error) {
        if (!existsSync(target)) throw error;
        verify();
      }
    } finally {
      rmSync(stage, {recursive: true, force: true});
    }
  }
  return {packageDir: target, manifestPath: join(target, 'manifest.json')};
}

/** 根据正式基线和取数报告准备候选资料，返回可持久引用的包路径，不改动现行赛季。 */
export function prepareSeasonUpdate(update, candidate, outDir) {
  checkSource(update, candidate, CURRENT_SEASON);
  const previous = COMPARISON_VERSIONS.find(
    (v) =>
      !v.preview &&
      v.season.meta.id === CURRENT_SEASON.meta.id &&
      v.season.meta.ruleVersion === CURRENT_SEASON.meta.ruleVersion &&
      v.season.meta.patchId === CURRENT_SEASON.meta.patchId,
  );
  requireMatch(previous, '正式比较修订缺少稳定版本链接。');
  const operators = prepareOperators(update, candidate, CURRENT_SEASON);
  const builds = prepareBuilds(
    CURRENT_SEASON,
    operators,
    candidate.diff.operators.changed,
  );
  const files = freezePrevious(previous);
  files.set('update.json', json(update));
  files.set('candidate.json', json(candidate));
  const leaderHealth = extractLeaderHealth(candidate.snapshot);
  if (leaderHealth) files.set('leader-health.json', json(leaderHealth));
  files.set(
    'prepare.json',
    json({
      schemaVersion: 1,
      status: 'prepared',
      updateId: update.id,
      seasonId: update.seasonId,
      source: candidate.source,
      sourceFingerprint: candidate.fingerprint,
      previousVersion: {
        id: previous.id,
        seasonId: previous.season.meta.id,
        ruleVersion: update.fromRuleVersion,
        patchId: update.fromPatchId,
        entry: 'previous/index.ts',
      },
      ...operators,
      affectedBuilds: builds,
      buildsUnderReview: builds
        .filter((item) => item.disposition === 'review')
        .map((item) => item.name),
      changedSections: candidate.diff.sections,
      sourceSnapshot: 'candidate.json#/snapshot',
    }),
  );
  return storePackage(resolve(outDir), update.id, files);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const {values} = parseArgs({
      options: {
        update: {type: 'string'},
        candidate: {type: 'string'},
        'out-dir': {type: 'string'},
      },
    });
    requireMatch(
      values.update && values.candidate,
      '用法：node scripts/season-update-prepare.mjs --update 更新记录.json --candidate 取数报告.json [--out-dir 目录]',
    );
    console.log(
      json(
        prepareSeasonUpdate(
          readJson(values.update),
          readJson(values.candidate),
          values['out-dir'] ?? join(root, '.codex-season-updates', 'prepared'),
        ),
      ).trimEnd(),
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
