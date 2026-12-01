import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {inSameWatchSlot} from './season-watch-interval.mjs';

const exec = promisify(execFile);
const directory = 'data/updates/';

async function git(root, ...args) {
  const {stdout} = await exec('git', args, {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 60_000,
    maxBuffer: 8 * 1024 * 1024,
    env: {...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never'},
  });
  return stdout;
}

async function recordPaths(root, sha) {
  const list = () =>
    git(root, 'ls-tree', '-rz', '--name-only', sha, '--', directory);
  let tree;
  try {
    tree = await list();
  } catch {
    // 公告可能由其他机器或独立工作树发布。本机仅补齐对象，不更改分支、工作树或 FETCH_HEAD。
    await git(
      root,
      'fetch',
      '--no-tags',
      '--no-write-fetch-head',
      '--recurse-submodules=no',
      '--refmap=',
      'origin',
      'refs/heads/main',
    );
    tree = await list();
  }
  return tree
    .split('\0')
    .filter((path) => /^data\/updates\/[^/]+\.json$/.test(path));
}

/**
 * 读取 repoRoot 对应 origin/main 的已发布更新记录，不读取本地候选或切换分支。
 * previous 是上次返回的可持久化快照；now 使用 Unix 毫秒，force 可在事件到达时要求复核。
 * 返回 {sha, checkedAt, updates}；远端不可用或记录无效时抛错，调用者保留上一次成功快照。
 */
export async function readPublishedUpdates({
  repoRoot,
  previous,
  now = Date.now(),
  force = false,
}) {
  const cached =
    Array.isArray(previous?.updates) && /^[a-f0-9]{40}$/.test(previous.sha);
  if (cached && !force && inSameWatchSlot(previous.checkedAt, now))
    return previous;

  let sha;
  try {
    const ref = await git(
      repoRoot,
      'ls-remote',
      '--exit-code',
      'origin',
      'refs/heads/main',
    );
    sha = /^([a-f0-9]{40})\s+refs\/heads\/main$/.exec(ref.trim())?.[1];
  } catch {
    throw new Error('无法读取 origin/main，请核对 Git 连接和身份验证。');
  }
  if (!sha) throw new Error('origin/main 没有返回可核实的提交号。');
  if (cached && sha === previous.sha) return {...previous, checkedAt: now};
  let paths;
  try {
    paths = await recordPaths(repoRoot, sha);
  } catch {
    throw new Error('无法读取正式提交 ' + sha + ' 的更新目录。');
  }
  const updates = [];
  for (const path of paths) {
    const id = path.slice(directory.length, -'.json'.length);
    try {
      const record = JSON.parse(await git(repoRoot, 'show', sha + ':' + path));
      if (!/^[a-z0-9_-]+$/.test(id) || record?.id !== id)
        throw new Error('ID 与文件名不符');
      updates.push(record);
    } catch {
      throw new Error('正式提交 ' + sha + ' 的更新记录读取失败：' + path);
    }
  }
  return {sha, checkedAt: now, updates};
}
