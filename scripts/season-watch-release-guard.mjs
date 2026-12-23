import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {PRIMARY_ORIGIN, MIRROR_ORIGIN} from '../src/lib/runtime/siteOrigins.ts';

const run = promisify(execFile);
const validSha = /^[0-9a-f]{40}$/;

/** 只读取两个正式站已提供的构建清单。不可用的一站留空，交给调用者恢复同一发布。 */
export async function readSiteVersions(fetchImpl = fetch) {
  return Promise.all(
    [PRIMARY_ORIGIN, MIRROR_ORIGIN].map(async (site) => {
      try {
        const url = new URL('/season-version.json', site);
        url.searchParams.set('season-watch', String(Date.now()));
        const response = await fetchImpl(url, {
          redirect: 'error',
          cache: 'no-store',
          signal: AbortSignal.timeout(15_000),
        });
        if (!response.ok) return null;
        return await response.json();
      } catch {
        return null;
      }
    }),
  );
}

/** 比较已生效的国服上游提交和候选；只有 ahead 可作为后续修订来源。 */
export async function compareSourceShas(before, after) {
  if (!validSha.test(before) || !validSha.test(after))
    throw new Error('上游来源 SHA 无效。');
  if (before === after) return 'identical';
  const {stdout} = await run(
    'gh',
    [
      'api',
      '--hostname',
      'github.com',
      'repos/Kengxxiao/ArknightsGameData/compare/' +
        before +
        '...' +
        after +
        '?per_page=1',
      '--jq',
      '.status',
    ],
    {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 45_000,
      env: {...process.env, GH_PROMPT_DISABLED: '1'},
    },
  );
  return stdout.trim();
}

function deployedSource(site, updates) {
  const evidence = new Set();
  const linked =
    /^https:\/\/github\.com\/Kengxxiao\/ArknightsGameData\/blob\/([a-f0-9]{40})\//.exec(
      site.ruleSource ?? '',
    );
  if (linked) evidence.add(linked[1]);
  for (const record of updates) {
    if (
      record.seasonId === site.seasonId &&
      record.publication?.ruleVersion === site.ruleVersion &&
      record.publication.patchId === site.patchId
    )
      evidence.add(record.publication.sourceSha);
    if (
      (record.fromSeasonId ?? record.seasonId) === site.seasonId &&
      record.fromRuleVersion === site.ruleVersion &&
      record.fromPatchId === site.patchId &&
      record.baselineSourceSha
    )
      evidence.add(record.baselineSourceSha);
  }
  if (evidence.size !== 1 || !validSha.test([...evidence][0]))
    throw new Error('正式版出处不足或互相冲突，无法证明候选比已发布数据更新。');
  return [...evidence][0];
}

/**
 * 以本轮新读的 origin/main 清单和两站实际版本裁定事件。reconcile 必须先续验当前发布，
 * 再重试原事件。done 表示事件已经被同一或更新的来源覆盖；run 才可进入候选准备。
 */
export async function guardUpstream({
  event,
  updates,
  mainSha,
  sites,
  now = Date.now(),
  compare = compareSourceShas,
}) {
  if (!validSha.test(mainSha) || !validSha.test(event.sha))
    throw new Error('未取得可信的正式站提交或上游提交。');
  const update = updates.find((record) => record.id === event.updateId);
  if (!update) throw new Error('该事件的更新记录尚未在正式分支核实。');
  if (sites.length === 2 && sites.every((site) => !site))
    return {
      action: 'retry',
      summary: '两个正式站的版本清单暂时均不可读，稍后重试。',
    };
  if (
    sites.length !== 2 ||
    sites.some(
      (site) =>
        !site ||
        site.commit !== mainSha ||
        !site.seasonId ||
        !site.ruleVersion ||
        site.seasonId !== sites[0]?.seasonId ||
        site.ruleVersion !== sites[0]?.ruleVersion ||
        site.patchId !== sites[0]?.patchId ||
        site.ruleSource !== sites[0]?.ruleSource,
    )
  ) {
    return {action: 'reconcile', summary: '先核实并续验现有 main 的双站部署。'};
  }

  const site = sites[0];
  const source = deployedSource(site, updates);
  const relation =
    event.sha === source ? 'identical' : await compare(source, event.sha);
  if (relation === 'identical' || relation === 'behind') {
    return {
      action: 'done',
      summary: '两站已提供相同或更新的上游修订：' + source,
    };
  }
  if (relation !== 'ahead')
    throw new Error('国服来源历史已分叉或不明确，已保留事件等待复核。');

  const matches = update.publication
    ? update.seasonId === site.seasonId &&
      update.publication.ruleVersion === site.ruleVersion &&
      update.publication.patchId === site.patchId
    : (update.fromSeasonId ?? update.seasonId) === site.seasonId &&
      update.fromRuleVersion === site.ruleVersion &&
      update.fromPatchId === site.patchId;
  if (!matches) {
    // 旧活动的待办不能用以前的修订准备新候选；新的正式记录会按自己的来源基线检测勘误。
    const superseded = updates.some(
      (record) =>
        record.id !== update.id &&
        record.seasonId === site.seasonId &&
        record.publication?.ruleVersion === site.ruleVersion &&
        record.publication.patchId === site.patchId &&
        record.publication.sourceSha === source &&
        Date.parse(record.maintenanceStart) >=
          Date.parse(update.maintenanceStart),
    );
    if (superseded)
      return {
        action: 'done',
        summary: '更新记录已由当前正式修订接替：' + site.ruleVersion,
      };
    throw new Error('待处理事件的赛季或基线与两站不符，需核对更新记录。');
  }
  const start = Date.parse(update.maintenanceStart);
  if (!Number.isFinite(start)) throw new Error('当前维护时间无效。');
  if (!update.publication && now < start) {
    return {
      action: 'retry',
      retryAt: start,
      summary: '官方维护尚未开始，保留当前提交并在维护时重试。',
    };
  }
  return {action: 'run', source};
}
