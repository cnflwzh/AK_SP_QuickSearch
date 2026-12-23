import {createHash, randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
import {parseArgs, promisify} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
import {CURRENT_SEASON} from '../data/season.ts';
import {
  compareSnapshots,
  coverageSourceDigest,
  extractOtherActivityData,
  extractSnapshot,
  fingerprint,
  selectVersion,
} from './season-update-extract.mjs';
import {extractBattlefield} from './season-update-levels.mjs';
import {
  battleTemplateFile,
  extractBattleTemplates,
} from './season-update-battle.mjs';

const repo = 'Kengxxiao/ArknightsGameData';
const sourceTables = [
  'activity_table',
  'character_table',
  'char_patch_table',
  'skill_table',
  'battle_equip_table',
  'enemy_handbook_table',
];
const options = Object.fromEntries(
  [
    'update',
    'activity',
    'version',
    'sha',
    'source-dir',
    'battle-dir',
    'levels-dir',
    'baseline',
    'baseline-source-dir',
    'baseline-battle-dir',
    'baseline-levels-dir',
    'baseline-version',
    'baseline-activity',
    'cache-dir',
    'out',
  ].map((key) => [key, {type: 'string'}]),
);
const usage = `生成国服卫戍协议数据候选（不修改赛季数据）。
node scripts/season-update-source.mjs [--update <更新记录.json>] [--sha <完整提交>] [--out <报告.json>]
  --activity <活动ID> --version <上游版本ID或auto>  覆写目标活动/版本
  --baseline <旧报告.json>                          比较现有完整快照
  --source-dir <国服excel目录>                       用本地同版六张表重放，需 --sha
  --baseline-source-dir <旧国服excel目录>            从更新记录的基线 SHA 重放旧版
  --levels-dir <国服levels目录>                     默认是 excel 的同级目录 levels
  --battle-dir <国服battle目录>                     默认是 excel 的同级目录 battle，读取 buff_template_data.json
  --baseline-battle-dir <旧国服battle目录>           按旧报告的表指纹重放，包括更新记录 battleTemplateKeys 指定的模板
  --baseline-levels-dir <旧国服levels目录>          同上，供基线重放使用
  --cache-dir <缓存目录>                            复用已下载的不可变 SHA 资源
  --baseline-activity <活动ID> --baseline-version <版本ID>  指定旧版活动，适用于跨赛季
六张表：${sourceTables.join('、')}。默认从同一 GitHub 提交取数，未指定 --out 时输出 JSON。`;

function sha(value) {
  if (!/^[0-9a-f]{40}$/.test(value ?? ''))
    throw new Error('上游提交必须是完整的 40 位小写 SHA');
  return value;
}

function names(value, field) {
  if (
    !Array.isArray(value) ||
    value.some((name) => typeof name !== 'string' || !name.trim()) ||
    new Set(value).size !== value.length
  ) {
    throw new Error(`${field} 应为无重复的非空字符串数组`);
  }
  return [...value].sort();
}

async function request(url, headers = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {
        headers: {'User-Agent': 'AK-SP-QuickSearch-season-update', ...headers},
        signal: AbortSignal.timeout(120_000),
      });
      if (response.ok) return await response.text();
      if (response.status < 500 && response.status !== 429)
        throw new Error(`HTTP ${response.status} ${url}`, {cause: 'permanent'});
      throw new Error(`HTTP ${response.status} ${url}`);
    } catch (error) {
      if (attempt >= 2 || error.cause === 'permanent') throw error;
      await delay(1000 * (attempt + 1));
    }
  }
}

async function githubJson(endpoint) {
  const headers = process.env.GITHUB_TOKEN
    ? {Authorization: `Bearer ${process.env.GITHUB_TOKEN}`}
    : {};
  try {
    return await request(
      `https://api.github.com/repos/${repo}/${endpoint}`,
      headers,
    );
  } catch (error) {
    // Developers may already have authenticated gh while anonymous REST requests are rate-limited.
    if (process.env.GITHUB_TOKEN || !/^HTTP (403|429)/.test(error.message))
      throw error;
    try {
      const {stdout} = await promisify(execFile)(
        'gh',
        ['api', '--hostname', 'github.com', `repos/${repo}/${endpoint}`],
        {
          encoding: 'utf8',
          timeout: 30_000,
          maxBuffer: 16 * 1024 * 1024,
          env: {...process.env, GH_PROMPT_DISABLED: '1'},
        },
      );
      return stdout;
    } catch {
      throw new Error(
        `${error.message}；请设置可读公开数据的 GITHUB_TOKEN 或使用已登录的 gh`,
      );
    }
  }
}

async function headSha() {
  const body = await githubJson('commits/master');
  return sha(JSON.parse(body).sha);
}

async function cached(path, load) {
  if (!path) return load();
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const contents = await load();
  await atomicWrite(path, contents);
  return contents;
}

async function readBattleTemplates(
  commit,
  {sourceDir, battleDir, cacheDir},
  historical,
) {
  const local = battleDir ?? (sourceDir && resolve(sourceDir, '..', 'battle'));
  const fromUpstream = () =>
    request(
      `https://raw.githubusercontent.com/${repo}/${commit}/${battleTemplateFile}`,
    );
  const raw = local
    ? await readFile(join(local, 'buff_template_data.json'), 'utf8')
    : await cached(
        cacheDir && join(cacheDir, commit, battleTemplateFile),
        fromUpstream,
      );
  const digest = createHash('sha256').update(raw).digest('hex');
  // 历史报告原来没有记录模板指纹；显式提供的本地文件不能仅凭目录名证明来自指定提交。
  if (historical) {
    const expected =
      historical.digest ??
      (local &&
        createHash('sha256')
          .update(await fromUpstream())
          .digest('hex'));
    if (expected && expected !== digest)
      throw new Error('旧报告的战斗模板与指定上游提交不符');
  }
  return {templates: JSON.parse(raw.replace(/^\uFEFF/, '')), digest};
}

/** Fetch one immutable CN snapshot. Load large source tables in sequence to bound peak memory and request load. */
async function capture(
  commit,
  activity,
  versionId,
  {
    sourceDir,
    levelsDir,
    battleDir,
    cacheDir,
    extraLevels = [],
    battleTemplateKeys,
    ruleVersion = null,
  },
) {
  const tables = {};
  const files = {};
  const readSource = async (group, relative) => {
    const path = `zh_CN/gamedata/${group}/${relative}`;
    const local =
      group === 'excel'
        ? sourceDir
        : (levelsDir ??
          (sourceDir ? resolve(sourceDir, '..', 'levels') : null));
    const raw = local
      ? await readFile(join(local, relative), 'utf8')
      : await cached(cacheDir && join(cacheDir, commit, path), () =>
          request(
            `https://raw.githubusercontent.com/${repo}/${commit}/${path}`,
          ),
        );
    files[path] = createHash('sha256').update(raw).digest('hex');
    return JSON.parse(raw.replace(/^\uFEFF/, ''));
  };
  for (const key of sourceTables) {
    tables[key] = await readSource('excel', `${key}.json`);
  }
  const version = selectVersion(tables.activity_table, activity, versionId);
  const snapshot = extractSnapshot(tables, activity, version);
  const config =
    tables.activity_table.activity.AUTOCHESS[activity][version.versionId];
  const listDirectory = async (relative) => {
    const local =
      levelsDir ?? (sourceDir ? resolve(sourceDir, '..', 'levels') : null);
    if (local)
      return (await readdir(join(local, relative), {withFileTypes: true})).map(
        (entry) => ({
          name: entry.name,
          type: entry.isDirectory() ? 'dir' : 'file',
        }),
      );
    const path = `zh_CN/gamedata/levels/${relative}`;
    const listing = JSON.parse(
      await cached(
        cacheDir && join(cacheDir, commit, path, '.listing.json'),
        () => githubJson(`contents/${path}?ref=${commit}`),
      ),
    );
    if (!Array.isArray(listing) || listing.length >= 1000)
      throw new Error(`关卡目录清单可能不完整 ${path}`);
    return listing;
  };
  Object.assign(
    snapshot,
    await extractBattlefield(
      config,
      activity,
      snapshot,
      extraLevels,
      listDirectory,
      (path) => readSource('levels', path),
    ),
  );
  const {templates, digest} = await readBattleTemplates(commit, {
    sourceDir,
    battleDir,
    cacheDir,
  });
  files[battleTemplateFile] = digest;
  snapshot.battleTemplates = extractBattleTemplates(
    activity,
    snapshot,
    templates,
    battleTemplateKeys,
  );
  return {
    source: {
      repo,
      sha: commit,
      activity,
      version: version.versionId,
      ruleVersion,
      kind: sourceDir ? 'local' : 'github',
      ...(battleTemplateKeys.length ? {battleTemplateKeys} : {}),
      files,
    },
    fingerprint: fingerprint(snapshot),
    snapshot,
  };
}

const published = CURRENT_SEASON.meta;
const publishedSha = new RegExp(
  `^https://github\\.com/${repo}/blob/([a-f0-9]{40})/`,
).exec(published.ruleSource ?? '')?.[1];

async function readJson(path) {
  return JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
}

function expectedBaseline(update) {
  if (!update) return null;
  const current =
    (update.fromSeasonId ?? update.seasonId) === published.id &&
    update.fromRuleVersion === published.ruleVersion &&
    update.fromPatchId === published.patchId;
  const commit = update.baselineSourceSha ?? (current ? publishedSha : null);
  return {
    sha: commit ? sha(commit) : null,
    activity:
      update.baselineActivityId ?? (current ? published.skland?.season : null),
    ruleVersion: update.fromRuleVersion,
    current,
  };
}

async function readBaseline(
  args,
  update,
  expected,
  activity,
  battleTemplateKeys,
) {
  if (args.baseline) {
    const baseline = await readJson(args.baseline);
    if (
      baseline.schemaVersion !== 1 ||
      !['baseline', 'unchanged', 'changed'].includes(baseline.status) ||
      baseline.source?.repo !== repo ||
      !baseline.snapshot?.operators?.length ||
      baseline.fingerprint !== fingerprint(baseline.snapshot)
    ) {
      throw new Error('旧候选的来源、状态或快照指纹无效');
    }
    sha(baseline.source.sha);
    // 两份快照必须使用同一模板范围，否则新纳入的旧技能会被误报为新增。
    const replayBattle =
      !baseline.snapshot.battleTemplates ||
      JSON.stringify(baseline.source.battleTemplateKeys ?? []) !==
        JSON.stringify(battleTemplateKeys) ||
      Boolean(args['baseline-battle-dir']);
    // 早期的完整报告只投影当时已知的分区。按同一 SHA 补读活动表，
    // 先校验其原始哈希，再扩充旧快照，避免将新纳入核对的整张表误报为新增。
    if (
      !baseline.snapshot.activityConfig ||
      !baseline.snapshot.activityCommon
    ) {
      const path = 'zh_CN/gamedata/excel/activity_table.json';
      const commit = baseline.source.sha;
      const dir = args['baseline-source-dir'];
      const raw = dir
        ? await readFile(join(dir, 'activity_table.json'), 'utf8')
        : await cached(
            args['cache-dir'] && join(args['cache-dir'], commit, path),
            () =>
              request(
                `https://raw.githubusercontent.com/${repo}/${commit}/${path}`,
              ),
          );
      if (
        createHash('sha256').update(raw).digest('hex') !==
        baseline.source.files?.[path]
      )
        throw new Error(
          '旧报告的活动表指纹与重放文件不符，请用同版完整来源重新生成基线',
        );
      const table = JSON.parse(raw.replace(/^\uFEFF/, ''));
      const config =
        table.activity?.AUTOCHESS?.[baseline.source.activity]?.[
          baseline.source.version
        ];
      if (!config)
        throw new Error('旧报告的活动与修订无法在其原始活动表中定位');
      Object.assign(
        baseline.snapshot,
        extractOtherActivityData(
          config,
          table.autoChessData,
          baseline.snapshot,
        ),
      );
      baseline.fingerprint = fingerprint(baseline.snapshot);
    } else if (args['baseline-source-dir'] && !replayBattle) {
      throw new Error(
        '所给旧报告已包含完整分区，无需另给 --baseline-source-dir',
      );
    }
    if (replayBattle) {
      const {templates, digest} = await readBattleTemplates(
        baseline.source.sha,
        {
          sourceDir: args['baseline-source-dir'],
          battleDir: args['baseline-battle-dir'],
          cacheDir: args['cache-dir'],
        },
        {digest: baseline.source.files?.[battleTemplateFile]},
      );
      baseline.snapshot.battleTemplates = extractBattleTemplates(
        baseline.source.activity,
        baseline.snapshot,
        templates,
        battleTemplateKeys,
      );
      if (battleTemplateKeys.length)
        baseline.source.battleTemplateKeys = battleTemplateKeys;
      else delete baseline.source.battleTemplateKeys;
      baseline.source.files = {
        ...baseline.source.files,
        [battleTemplateFile]: digest,
      };
      baseline.fingerprint = fingerprint(baseline.snapshot);
    }
    return baseline;
  }
  if (!expected?.sha) {
    if (args['baseline-source-dir'])
      throw new Error(
        '本地基线需要更新记录中的 baselineSourceSha 或当前赛季的已登记基线',
      );
    return null;
  }
  const oldActivity =
    args['baseline-activity'] ?? expected.activity ?? activity;
  const version =
    args['baseline-version'] ??
    update.baselineVersion ??
    (expected.current ? published.skland?.version : 'auto');
  return capture(expected.sha, oldActivity, version, {
    sourceDir: args['baseline-source-dir'],
    levelsDir: args['baseline-levels-dir'],
    battleDir: args['baseline-battle-dir'],
    cacheDir: args['cache-dir'],
    battleTemplateKeys,
    extraLevels:
      update.baselineLevelPaths ??
      (activity === oldActivity ? update.levelPaths : []) ??
      [],
    ruleVersion: expected.ruleVersion,
  });
}

function updateChecks(update, expected, baseline, target, diff) {
  const correction = update?.publication?.rosterCorrection;
  if (
    correction &&
    (typeof correction.evidence !== 'string' || !correction.evidence.trim())
  )
    throw new Error('名单勘误缺少来源 evidence');
  const announcedAdditions = names(update ? update.additions : [], 'additions');
  const announcedDepartures = names(
    update ? update.departures : [],
    'departures',
  );
  const additions = correction
    ? names(correction.additions, 'rosterCorrection.additions')
    : announcedAdditions;
  const departures = correction
    ? names(correction.departures, 'rosterCorrection.departures')
    : announcedDepartures;
  const difference = (a, b) => a.filter((name) => !b.includes(name));
  const changed = diff?.operators ?? {added: [], removed: []};
  const missingAdditions = difference(additions, changed.added);
  const missingDepartures = difference(departures, changed.removed);
  const unexpectedAdditions = difference(changed.added, additions);
  const unexpectedDepartures = difference(changed.removed, departures);
  const sections = names(update?.expectedSections ?? [], 'expectedSections');
  for (const section of sections) {
    if (!Object.hasOwn(target.snapshot, section))
      throw new Error(`未知的 expectedSections 条目 ${section}`);
  }
  const missingSections = difference(sections, diff?.sections ?? []);
  const confirmedSha = update?.confirmedSourceSha
    ? sha(update.confirmedSourceSha)
    : null;
  // An arbitrary new master commit, even with a changed SHA, cannot attest to this maintenance.
  const identity = Boolean(
    additions.length || departures.length || sections.length || confirmedSha,
  );
  const sameRule =
    baseline?.source.ruleVersion === expected?.ruleVersion ||
    (expected?.sha &&
      baseline?.source.sha === expected.sha &&
      !baseline?.source.ruleVersion);
  const baselineMatched = Boolean(
    update?.fromRuleVersion &&
    expected?.sha === baseline?.source.sha &&
    sameRule &&
    (!update.baselineVersion ||
      update.baselineVersion === baseline.source.version) &&
    (!expected.activity || expected.activity === baseline.source.activity),
  );
  const updateMatched = Boolean(
    update?.id &&
    baselineMatched &&
    baseline.source.sha !== target.source.sha &&
    update.activityId === target.source.activity &&
    (!update.sourceVersion || update.sourceVersion === target.source.version) &&
    identity &&
    diff?.sections.length &&
    !missingAdditions.length &&
    !missingDepartures.length &&
    !unexpectedAdditions.length &&
    !unexpectedDepartures.length &&
    !missingSections.length &&
    (!confirmedSha || confirmedSha === target.source.sha),
  );
  return {
    updateId: update?.id ?? null,
    fromRuleVersion: update?.fromRuleVersion ?? null,
    baselineMatched,
    updateMatched,
    announcedAdditions,
    announcedDepartures,
    expectedAdditions: additions,
    expectedDepartures: departures,
    missingAdditions,
    missingDepartures,
    unexpectedAdditions,
    unexpectedDepartures,
    expectedSections: sections,
    missingSections,
    correctionEvidence: correction?.evidence ?? null,
  };
}

async function build(args) {
  const update = args.update ? await readJson(args.update) : null;
  const activity =
    args.activity ?? update?.activityId ?? published.skland?.season;
  if (typeof activity !== 'string' || !activity.trim())
    throw new Error('缺少活动 ID');
  if (args['source-dir'] && !args.sha)
    throw new Error('本地数据需要 --sha 记录来源提交');
  if (
    (args['levels-dir'] && !args['source-dir']) ||
    (args['baseline-levels-dir'] && !args['baseline-source-dir'])
  )
    throw new Error('本地关卡目录须与对应本地 excel 表一起使用');
  if (
    (args['battle-dir'] && !args['source-dir']) ||
    (args['baseline-battle-dir'] &&
      !args['baseline-source-dir'] &&
      !args.baseline)
  )
    throw new Error('本地战斗模板目录须与同版 excel 表或旧基线报告一起使用');
  const commit = args.sha ? sha(args.sha) : await headSha();
  const expected = expectedBaseline(update);
  const battleTemplateKeys = names(
    update?.battleTemplateKeys === undefined ? [] : update.battleTemplateKeys,
    'battleTemplateKeys',
  );
  const baseline = await readBaseline(
    args,
    update,
    expected,
    activity,
    battleTemplateKeys,
  );
  const ruleVersion =
    activity === published.skland?.season && commit === publishedSha
      ? published.ruleVersion
      : null;
  const report = await capture(
    commit,
    activity,
    args.version ?? update?.sourceVersion ?? 'auto',
    {
      sourceDir: args['source-dir'],
      levelsDir: args['levels-dir'],
      battleDir: args['battle-dir'],
      cacheDir: args['cache-dir'],
      extraLevels: update?.levelPaths,
      battleTemplateKeys,
      ruleVersion,
    },
  );
  for (const key of battleTemplateKeys) {
    if (
      !Object.hasOwn(report.snapshot.battleTemplates, key) &&
      !Object.hasOwn(baseline?.snapshot.battleTemplates ?? {}, key)
    )
      throw new Error(`battleTemplateKeys 中的模板无法在来源中定位：${key}`);
  }
  const diff = baseline
    ? compareSnapshots(baseline.snapshot, report.snapshot)
    : null;
  if (
    baseline &&
    baseline.source.sha === report.source.sha &&
    baseline.source.activity === report.source.activity &&
    baseline.source.version === report.source.version &&
    baseline.fingerprint !== report.fingerprint
  ) {
    throw new Error(
      '同一不可变提交、活动和版本产生两份不同快照，请核对本地重放文件及关卡范围',
    );
  }
  const checks = updateChecks(update, expected, baseline, report, diff);
  const result = {
    schemaVersion: 1,
    status: baseline
      ? diff.sections.length
        ? 'changed'
        : 'unchanged'
      : 'baseline',
    ...report,
    baseline: baseline
      ? {
          ...baseline.source,
          files: undefined,
          fingerprint: baseline.fingerprint,
          hiddenOperators: baseline.snapshot.hiddenOperators.map(
            ({id, name}) => ({id, name}),
          ),
        }
      : null,
    diff,
    checks,
    issues: [],
  };
  if (result.status === 'changed')
    result.coverageSourceDigest = coverageSourceDigest(result);
  return result;
}

async function atomicWrite(path, body) {
  const target = resolve(path);
  await mkdir(dirname(target), {recursive: true});
  const temporary = `${target}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, body, {flag: 'wx'});
    await rename(temporary, target);
  } finally {
    await rm(temporary, {force: true});
  }
}

async function output(report, path) {
  const body = JSON.stringify(report) + '\n';
  if (!path) {
    process.stdout.write(body);
    return;
  }
  await atomicWrite(path, body);
}

async function main() {
  const {values} = parseArgs({
    options: {...options, help: {type: 'boolean', short: 'h'}},
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  let report;
  const comparable = (path) =>
    process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path);
  if (
    values.out &&
    [values.update, values.baseline].some(
      (input) => input && comparable(values.out) === comparable(input),
    )
  ) {
    throw new Error('候选输出路径不能覆盖输入的更新记录或旧候选');
  }
  try {
    report = await build(values);
  } catch (error) {
    report = {
      schemaVersion: 1,
      status: 'incomplete',
      source: {repo, sha: values.sha ?? null},
      fingerprint: null,
      baseline: null,
      snapshot: null,
      diff: null,
      checks: {updateMatched: false, baselineMatched: false},
      issues: [error.message],
    };
    process.exitCode = 1;
    console.error(error.message);
  }
  await output(report, values.out);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
