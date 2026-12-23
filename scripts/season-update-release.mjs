/** 按本次更新的源数据、发布范围和线上版本核验候选；仅 --publish 推进 main。 */
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {MIRROR_ORIGIN, PRIMARY_ORIGIN} from '../src/lib/runtime/siteOrigins.ts';
import {promoteCommit} from './release.mjs';
import {fingerprint} from './season-update-extract.mjs';
import {verifyMaintenance} from './season-update-notice.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const preview = 'https://develop-ak-sp-quicksearch.cnflwzh.workers.dev';
const liveSites = [PRIMARY_ORIGIN, MIRROR_ORIGIN];
const shaPattern = /^[0-9a-f]{40}$/;
const hashPattern = /^[0-9a-f]{64}$/;
const usage =
  '用法：node scripts/season-update-release.mjs [--publish] <release-plan.json>';

function git(...args) {
  return execFileSync('git', args, {cwd: root, encoding: 'utf8'}).trim();
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function uniqueStrings(items) {
  return (
    Array.isArray(items) &&
    items.every((item) => typeof item === 'string' && item.length > 0) &&
    new Set(items).size === items.length
  );
}

function sameSet(left, right) {
  if (
    !uniqueStrings(left) ||
    !uniqueStrings(right) ||
    left.length !== right.length
  )
    return false;
  const expected = new Set(right);
  return left.every((item) => expected.has(item));
}

/** 对照计划的完整 SHA 清单与 git rev-list 得到的实际提交。匹配时返回，否则抛出多出或遗漏的提交。 */
export function validateReleaseScope(plan, commits) {
  assert(
    shaPattern.test(plan.baseSha) &&
      shaPattern.test(plan.candidateSha) &&
      plan.baseSha !== plan.candidateSha,
    '请提供互不相同的完整 baseSha 和 candidateSha。',
  );
  assert(
    uniqueStrings(plan.includedCommits) &&
      plan.includedCommits.includes(plan.candidateSha) &&
      plan.includedCommits.every((sha) => shaPattern.test(sha)),
    'includedCommits 须逐项列出本次修改与已验收依赖的完整提交号。',
  );
  const extra = commits.filter((sha) => !plan.includedCommits.includes(sha));
  const missing = plan.includedCommits.filter((sha) => !commits.includes(sha));
  assert(
    sameSet(commits, plan.includedCommits),
    `发布范围发生变化。额外提交：${extra.join('、') || '无'}。未包含：${missing.join('、') || '无'}。`,
  );
}

/** 用签名候选中的更新记录核查提取报告。匹配时返回，源快照不完整、基线或活动不符时抛错。 */
export function validateSourceReport(report, update) {
  const formal = update?.publication;
  const checks = report?.checks;
  const roster = formal?.rosterCorrection ?? update;
  assert(
    formal &&
      typeof formal.ruleVersion === 'string' &&
      formal.ruleVersion.trim() &&
      (formal.patchId === undefined
        ? formal.ruleVersion !== update.fromRuleVersion ||
          (update.fromSeasonId ?? update.seasonId) !== update.seasonId
        : formal.patchId === update.id &&
          formal.patchId !== update.fromPatchId &&
          formal.ruleVersion === update.fromRuleVersion &&
          (update.fromSeasonId ?? update.seasonId) === update.seasonId &&
          !!update.baselineVersion &&
          update.baselineVersion === report?.baseline?.version &&
          update.baselineVersion === report?.source?.version &&
          update.baselineSourceSha === report?.baseline?.sha &&
          update.noticeReviews?.some(
            (review) => review.url === update.announcementUrl,
          )) &&
      shaPattern.test(formal.sourceSha),
    '候选提交必须提供正式规则版本和上游完整 SHA，同版本独立 Patch 还须登记公告、基线与 Patch ID。',
  );
  if (formal.rosterCorrection) {
    assert(
      typeof roster.evidence === 'string' &&
        roster.evidence.trim() &&
        checks?.correctionEvidence === roster.evidence,
      '公告与实装不一致时，须保留核定名单的依据并重新核对源报告。',
    );
  }
  assert(
    report?.schemaVersion === 1 &&
      report.status === 'changed' &&
      Array.isArray(report.issues) &&
      !report.issues.length &&
      report.source?.repo === 'Kengxxiao/ArknightsGameData' &&
      report.source.sha === formal.sourceSha &&
      report.source.activity === update.activityId &&
      shaPattern.test(report.baseline?.sha) &&
      (!update.baselineSourceSha ||
        report.baseline.sha === update.baselineSourceSha) &&
      report.baseline.sha !== formal.sourceSha &&
      hashPattern.test(report.fingerprint) &&
      hashPattern.test(report.baseline.fingerprint) &&
      report.snapshot &&
      fingerprint(report.snapshot) === report.fingerprint &&
      report.fingerprint !== report.baseline.fingerprint,
    '源报告仍未就绪，或源报告与正式修订的上游提交不符。',
  );
  assert(
    checks?.updateMatched === true &&
      checks.baselineMatched === true &&
      checks.updateId === update.id &&
      checks.fromRuleVersion === update.fromRuleVersion &&
      sameSet(checks.expectedAdditions, roster.additions) &&
      sameSet(checks.expectedDepartures, roster.departures) &&
      sameSet(report.diff?.operators?.added, roster.additions) &&
      sameSet(report.diff?.operators?.removed, roster.departures) &&
      uniqueStrings(report.diff?.operators?.changed),
    '源报告与本次更新编号、基线或已登记的名单不匹配。',
  );
  const fixedNames = report.snapshot?.operators?.map(
    (operator) => operator.name,
  );
  assert(
    uniqueStrings(fixedNames) && fixedNames.length > 0,
    '源报告没有完整且互不重复的固定干员名单。',
  );
}

/** 用锁定提交的国服 Client 字段与实装活动表核对玩家看到的完整版本号。构建号仅用于追溯。 */
export function validateGameVersion(update, source, client) {
  assert(
    client && source.activity && source.version,
    '无法从上游提交和活动表核实游戏版本。',
  );
  const expected = `${source.activity}.${source.version} / CN ${client}`;
  assert(
    update.publication?.ruleVersion === expected,
    `游戏实装版本为 ${expected}，独立 Patch 使用 patchId，规则版本须与游戏一致。`,
  );
}

/** 用候选 SHA、更新记录和源报告核查站点的 season-version.json。版本、对比目录或卡池不符时抛错。 */
export function validateSiteVersion(data, sha, update, report) {
  const formal = update.publication;
  assert(
    data?.commit === sha &&
      data.seasonId === update.seasonId &&
      data.ruleVersion === formal.ruleVersion &&
      data.patchId === formal.patchId,
    '当前线上提交、赛季或规则修订尚未对齐。',
  );
  const [from, to] = data.latest ?? [];
  assert(
    data.latest?.length === 2 &&
      from?.preview === false &&
      to?.preview === false &&
      from.seasonId === (update.fromSeasonId ?? update.seasonId) &&
      from.ruleVersion === update.fromRuleVersion &&
      from.patchId === update.fromPatchId &&
      to.patchId === formal.patchId &&
      to.ruleVersion === formal.ruleVersion &&
      to.seasonId === update.seasonId,
    '/diff/latest 还未对比预期的两个正式修订。',
  );
  assert(
    typeof data.ruleSource === 'string' && data.ruleSource.trim(),
    '正式数据缺少出处。',
  );
  const pinnedSource = data.ruleSource.match(
    /github\.com\/Kengxxiao\/ArknightsGameData\/blob\/([0-9a-f]{40})\//i,
  );
  if (pinnedSource)
    assert(
      pinnedSource[1] === formal.sourceSha,
      '速查仍引用其他上游数据提交。',
    );
  const hidden = new Set(
    (report.snapshot.hiddenOperators ?? []).map((op) => op.name),
  );
  const source = new Map(report.snapshot.operators.map((op) => [op.name, op]));
  const names = data.operators?.map((op) => op.name);
  assert(
    uniqueStrings(names) &&
      sameSet(
        names.filter((name) => !hidden.has(name)),
        [...source.keys()],
      ),
    '线上速查的固定池名单与已核对的上游表不一致。',
  );
  // 已有的特质/精锐文字会按玩家阅读习惯进行校订；校验可与游戏表直接对照的结构化字段。
  const affected = new Set([
    ...report.diff.operators.added,
    ...report.diff.operators.changed,
  ]);
  for (const op of data.operators) {
    if (!affected.has(op.name)) continue;
    const expected = source.get(op.name);
    assert(
      expected &&
        op.id === expected.id &&
        op.tier === expected.tier &&
        sameSet(op.covenants, expected.covenants),
      `线上干员「${op.name}」的身份、等阶或盟约与上游表不一致。`,
    );
  }
}

async function verifySite(origin, sha, update, report) {
  const stamp = Date.now();
  async function retrieve(path) {
    const url = new URL(path, origin);
    url.searchParams.set('wsq-release', `${sha}-${stamp}`);
    const response = await fetch(url, {
      cache: 'no-store',
      headers: {'Cache-Control': 'no-cache'},
      signal: AbortSignal.timeout(15000),
    });
    assert(
      response.ok && new URL(response.url).origin === origin,
      `${path} HTTP ${response.status}，或重定向到了其他站点。`,
    );
    return response;
  }
  try {
    const [version, quick, diff] = await Promise.all([
      retrieve('/season-version.json').then((r) => r.json()),
      retrieve('/').then((r) => r.text()),
      retrieve('/diff/latest').then((r) => r.text()),
    ]);
    validateSiteVersion(version, sha, update, report);
    for (const [page, html] of [
      ['quickref', quick],
      ['diff', diff],
    ]) {
      const entry = html.match(
        /<body\b[^>]*\bdata-page\s*=\s*["']?([a-z]+)\b/i,
      )?.[1];
      const footer = html.match(
        /<code\b(?=[^>]*\bdata-build-version\b)[^>]*\btitle=["']Git commit ([0-9a-f]{40})["'][^>]*>/i,
      )?.[1];
      assert(
        entry === page && footer === sha,
        `${page} 入口尚未提供已验收的完整提交。`,
      );
    }
    console.log(
      `已核对 ${origin} · ${sha} · ${update.publication.ruleVersion}`,
    );
  } catch (cause) {
    throw new Error(`${origin}：${cause.message}`, {cause});
  }
}

// 两个托管平台独立部署；一个已完成时只继续轮询另一个，超时后可对同一候选安全续跑。
async function verifySites(origins, sha, update, report, wait) {
  const pending = new Set(origins);
  const deadline = Date.now() + 10 * 60_000;
  while (pending.size) {
    const sites = [...pending];
    const results = await Promise.allSettled(
      sites.map((site) => verifySite(site, sha, update, report)),
    );
    const failures = [];
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') pending.delete(sites[index]);
      else failures.push(result.reason.message);
    });
    if (!pending.size) return;
    if (!wait || Date.now() >= deadline) throw new Error(failures.join('\n'));
    console.log(failures.join('\n'));
    await delay(15000);
  }
}

// A release plan can be resumed from any worktree. Load exactly the candidate's
// data, renderer and signed review records, even when the caller has local edits.
async function verifyCandidateCoverage(sha, updatePath, sourceReport) {
  const reviewDir = await mkdtemp(join(tmpdir(), 'aksp-diff-review-'));
  try {
    const archive = join(reviewDir, 'candidate.tar');
    git(
      'archive',
      '--format=tar',
      '--output',
      archive,
      sha,
      '--',
      'package.json',
      'data',
      'src',
      'scripts',
    );
    execFileSync('tar', ['-xf', archive], {cwd: reviewDir, windowsHide: true});
    execFileSync(
      process.execPath,
      [
        'scripts/season-update-coverage.mjs',
        '--update',
        updatePath,
        '--report',
        sourceReport,
      ],
      {cwd: reviewDir, stdio: 'inherit', windowsHide: true},
    );
  } finally {
    await rm(reviewDir, {recursive: true, force: true});
  }
}

async function run(argv) {
  const publish = argv[0] === '--publish';
  const [planFile, ...rest] = publish ? argv.slice(1) : argv;
  assert(planFile && !planFile.startsWith('-') && !rest.length, usage);
  const plan = JSON.parse(await readFile(planFile, 'utf8'));
  const {candidateSha, baseSha} = plan;
  assert(
    shaPattern.test(baseSha) && shaPattern.test(candidateSha),
    '发布计划缺少完整提交号。',
  );
  assert(
    /^data\/updates\/[a-z0-9_-]+\.json$/.test(plan.update),
    'update 应为仓库中的 data/updates/<id>.json。',
  );
  assert(
    typeof plan.sourceReport === 'string' && plan.sourceReport.length,
    '发布计划缺少 sourceReport 路径。',
  );
  const sourceReport = resolve(dirname(planFile), plan.sourceReport);
  const report = JSON.parse(await readFile(sourceReport, 'utf8'));
  git(
    'fetch',
    '--no-tags',
    'origin',
    '+refs/heads/main:refs/remotes/origin/main',
    '+refs/heads/develop:refs/remotes/origin/develop',
  );
  const main = git('rev-parse', 'refs/remotes/origin/main');
  assert(
    main === baseSha || main === candidateSha,
    `main 已前进到 ${main}。请复核本次完整发布范围。`,
  );
  git('merge-base', '--is-ancestor', baseSha, candidateSha);
  git(
    'merge-base',
    '--is-ancestor',
    candidateSha,
    'refs/remotes/origin/develop',
  );
  validateReleaseScope(
    plan,
    git('rev-list', `${baseSha}..${candidateSha}`)
      .split(/\r?\n/)
      .filter(Boolean),
  );
  const update = JSON.parse(git('show', `${candidateSha}:${plan.update}`));
  // 新的同版本 Patch 必须从正式分支已发布的上一次维护出发，不能拆分同一公告的勘误。
  if (update.publication?.patchId) {
    const records = git('ls-tree', '--name-only', baseSha, 'data/updates/')
      .split(/\r?\n/)
      .filter((file) => file.endsWith('.json'))
      .map((file) => JSON.parse(git('show', `${baseSha}:${file}`)));
    const previous = records.find(
      (r) =>
        r.seasonId === update.seasonId &&
        r.activityId === update.activityId &&
        r.id !== update.id &&
        r.publication?.ruleVersion === update.fromRuleVersion &&
        r.publication.patchId === update.fromPatchId &&
        r.publication.sourceSha === update.baselineSourceSha,
    );
    assert(
      previous &&
        previous.announcementUrl !== update.announcementUrl &&
        Date.parse(previous.maintenanceStart) <
          Date.parse(update.maintenanceStart),
      '独立 Patch 需要已发布的基线和后续独立维护公告。',
    );
  }
  validateSourceReport(report, update);
  if (main === candidateSha) {
    console.log('main 已到达候选版本，继续核对正式站。');
    await verifySites(liveSites, candidateSha, update, report, publish);
    return;
  }
  // 纯资源提交可能没有 Client 标题，此时追溯该 SHA 下国服版本文件最近一次变更。
  const endpoint = 'repos/Kengxxiao/ArknightsGameData/commits';
  function readClient(path, selector) {
    const message = execFileSync(
      'gh',
      ['api', '--hostname', 'github.com', path, '--jq', selector],
      {encoding: 'utf8'},
    );
    return /^\[CN UPDATE\]\s+Client:\s*(\d+(?:\.\d+)+)(?=\s|$)/i.exec(
      message,
    )?.[1];
  }
  const client =
    readClient(`${endpoint}/${report.source.sha}`, '.commit.message') ??
    readClient(
      `${endpoint}?sha=${report.source.sha}&path=zh_CN/gamedata/excel/data_version.txt&per_page=1`,
      '.[0].commit.message',
    );
  validateGameVersion(update, report.source, client);
  const releaseOptions = {expectedMain: baseSha, seasonUpdate: update.id};
  promoteCommit(candidateSha, {...releaseOptions, checkOnly: true});
  await verifySites([preview], candidateSha, update, report, publish);
  await verifyCandidateCoverage(candidateSha, plan.update, sourceReport);
  // 源报告生成和预览验收可能横跨公告更正，故在真正快进 main 前重读官方维护窗口。
  await verifyMaintenance(update);
  if (!publish) {
    console.log('候选可发布。使用 --publish 推进 main 并验收双站。');
    return;
  }
  promoteCommit(candidateSha, releaseOptions);
  await verifySites(liveSites, candidateSha, update, report, true);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  run(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
