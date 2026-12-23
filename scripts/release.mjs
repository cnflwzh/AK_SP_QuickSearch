import {execFileSync, spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const repo = 'cnflwzh/AK_SP_QuickSearch';
const usage = '用法：node scripts/release.mjs [--check] <已验收的完整提交 SHA>';

function read(command, args) {
  return execFileSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim();
}

function requireAncestor(older, newer, message) {
  const result = spawnSync(
    'git',
    ['merge-base', '--is-ancestor', older, newer],
    {
      cwd: root,
      stdio: 'inherit',
    },
  );
  if (result.error) throw result.error;
  if (result.status === 1) throw new Error(message);
  if (result.status !== 0)
    throw new Error('无法读取提交历史，请检查本地仓库是否完整。');
}

/** 校验指定 SHA 的 develop 推送及其实际运行的必需任务。缺失、跳过或失败均阻止发布。 */
export function validateRun(sha, run, jobs) {
  if (
    run?.headSha !== sha ||
    run.status !== 'completed' ||
    run.conclusion !== 'success'
  ) {
    throw new Error(
      '这个提交在 develop 的推送检查尚未成功。请查看 GitHub Actions 中的 CI。',
    );
  }
  if (
    !jobs.some(
      (job) =>
        job.name === 'Validate site' &&
        job.status === 'completed' &&
        job.conclusion === 'success',
    )
  ) {
    throw new Error('这次 CI 没有成功完成 Validate site。');
  }
}

function updateAt(rev, id) {
  const path = 'data/updates/' + id + '.json';
  if (!read('git', ['ls-tree', '--name-only', rev, '--', path])) return null;
  return JSON.parse(read('git', ['show', rev + ':' + path]));
}

/** 核实撤下的站内勘误确属同一补丁，两端锁定的上游提交及已分享的版本 ID 必须可追溯。 */
export function isFoldedCorrection(correction, original, merged) {
  if (
    !correction?.publication ||
    !original?.publication ||
    !merged?.publication
  )
    return false;
  return (
    correction.previousNoticeUpdate === original.id &&
    original.id === merged.id &&
    correction.seasonId === merged.seasonId &&
    correction.activityId === merged.activityId &&
    correction.maintenanceStart === merged.maintenanceStart &&
    original.publication.ruleVersion === merged.publication.ruleVersion &&
    original.baselineSourceSha === merged.baselineSourceSha &&
    correction.fromRuleVersion === merged.publication.ruleVersion &&
    correction.baselineSourceSha === original.publication.sourceSha &&
    correction.publication.sourceSha === merged.publication.sourceSha &&
    merged.publication.mergedComparisonIds?.includes(
      `${correction.seasonId}@${correction.publication.ruleVersion}`,
    ) === true
  );
}

/** An ordinary site promotion must leave formal season updates to season:release. */
function requireSeasonReview(base, head, seasonUpdate) {
  const changed = read('git', [
    'diff',
    '--name-only',
    '--no-renames',
    base,
    head,
    '--',
    'data/updates',
    'data/coverage',
  ]);
  const touchedIds = new Set();
  for (const path of changed.split('\n')) {
    const coverage =
      /^data\/coverage\/([a-z0-9_-]+)-(?:source|notice)\.json$/.exec(path);
    const update = /^data\/updates\/([a-z0-9_-]+)\.json$/.exec(path);
    const id = coverage?.[1] ?? update?.[1];
    if (id) touchedIds.add(id);
  }
  const original = seasonUpdate && updateAt(base, seasonUpdate);
  const merged = seasonUpdate && updateAt(head, seasonUpdate);
  for (const id of touchedIds) {
    if (id === seasonUpdate) continue;
    const before = updateAt(base, id);
    const after = updateAt(head, id);
    if (!after && isFoldedCorrection(before, original, merged)) continue;
    if (before?.publication || after?.publication)
      throw new Error('正式赛季变更需要通过 season:release 和逐项核对：' + id);
  }
  if (!seasonUpdate) {
    const revision = read('git', [
      'diff',
      '--unified=0',
      base,
      head,
      '--',
      'data/season.ts',
      'data/seasons/*/meta.ts',
    ]);
    if (
      /^[+-][^+-].*\b(?:CURRENT_SEASON|ruleVersion|ruleSource|patchId)\b/m.test(
        revision,
      )
    )
      throw new Error(
        '正式赛季或规则来源已变化，请登记更新并使用 season:release 逐项核对。',
      );
  }
}

/**
 * 核验 develop 上的完整提交号、CI 与签名。checkOnly 为真时在推送前返回。
 * 提供 expectedMain 时，使用该完整基线限制原子推送。成功无返回值，任一外部检查失败则抛错。
 */
export function promoteCommit(
  sha,
  {checkOnly = false, expectedMain, seasonUpdate} = {},
) {
  if (
    !/^[0-9a-f]{40}$/.test(sha ?? '') ||
    (expectedMain !== undefined && !/^[0-9a-f]{40}$/.test(expectedMain))
  )
    throw new Error(usage);
  read('git', [
    'fetch',
    '--no-tags',
    'origin',
    '+refs/heads/main:refs/remotes/origin/main',
    '+refs/heads/develop:refs/remotes/origin/develop',
  ]);
  const main = read('git', ['rev-parse', 'refs/remotes/origin/main']);
  requireAncestor(main, sha, '该提交无法从当前 main 快进，已停止发布。');
  requireAncestor(
    sha,
    'refs/remotes/origin/develop',
    '该提交不在远端 develop 的历史中，已停止发布。',
  );
  if (main === sha) {
    console.log(`main 已经是 ${sha}。`);
    return;
  }
  if (expectedMain !== undefined && main !== expectedMain)
    throw new Error(
      `main 已从验收基线 ${expectedMain} 变为 ${main}，请重新核对完整发布范围。`,
    );
  requireSeasonReview(main, sha, seasonUpdate);

  const [run] = JSON.parse(
    read('gh', [
      'run',
      'list',
      '-R',
      repo,
      '--workflow',
      'ci.yml',
      '--branch',
      'develop',
      '--event',
      'push',
      '--commit',
      sha,
      '--limit',
      '1',
      '--json',
      'databaseId,headSha,status,conclusion',
    ]),
  );
  const jobs =
    run?.conclusion === 'success'
      ? JSON.parse(
          read('gh', [
            'run',
            'view',
            String(run.databaseId),
            '-R',
            repo,
            '--json',
            'jobs',
          ]),
        ).jobs
      : [];
  validateRun(sha, run, jobs);
  const verified = read('gh', [
    'api',
    `repos/${repo}/commits/${sha}`,
    '--jq',
    '.commit.verification.verified',
  ]);
  if (verified !== 'true')
    throw new Error('GitHub 尚未验证该提交的签名，请检查提交的签名密钥。');

  console.log(`已验证 ${main.slice(0, 12)} → ${sha}，CI #${run.databaseId}。`);
  if (checkOnly) return;
  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const tag = `release/${date}-${sha.slice(0, 12)}`;
  // 祖先检查保证快进。自动化还要求远端基线与已审过的范围完全相同，即使并发更新也是祖先。
  read('git', [
    'push',
    '--atomic',
    '--no-follow-tags',
    ...(expectedMain !== undefined
      ? [`--force-with-lease=refs/heads/main:${expectedMain}`]
      : []),
    'origin',
    `${sha}:refs/heads/main`,
    `${sha}:refs/tags/${tag}`,
  ]);
  console.log(`已发布 ${sha}，版本标签为 ${tag}。`);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const args = process.argv.slice(2);
    const checkOnly = args[0] === '--check';
    const [sha, ...extra] = checkOnly ? args.slice(1) : args;
    if (extra.length) throw new Error(usage);
    promoteCommit(sha, {checkOnly});
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
