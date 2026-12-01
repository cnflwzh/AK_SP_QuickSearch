import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {inSameWatchSlot} from './season-watch-interval.mjs';
import {battleTemplateFile} from './season-update-battle.mjs';
import {
  articleUrl,
  parseNewsArticle,
  parseNewsPage,
  parseNewsSections,
} from './season-update-notice.mjs';

const newsUrl = 'https://ak.hypergryph.com/news';
const github = 'https://api.github.com/repos/Kengxxiao/ArknightsGameData';
const minute = 60_000;
const day = 24 * 60 * minute;
const shaPattern = /^[a-f0-9]{40}$/;
const digest = (value) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');

// 匿名请求受限时，让已登录的 gh 自行鉴权；令牌不经子进程参数或状态文件。
async function readWithGh(url, cached) {
  const endpoint = new URL(url);
  if (!url.startsWith(github + '/')) throw new Error('不支持的 GitHub 来源');
  const args = [
    'api',
    '--hostname',
    'github.com',
    '--method',
    'GET',
    '--include',
  ];
  if (cached?.etag) args.push('-H', 'If-None-Match: ' + cached.etag);
  if (cached?.modified)
    args.push('-H', 'If-Modified-Since: ' + cached.modified);
  args.push(endpoint.pathname.slice(1) + endpoint.search);
  let stdout;
  try {
    ({stdout} = await promisify(execFile)('gh', args, {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 30_000,
      maxBuffer: 16 * 1024 * 1024,
      env: {...process.env, GH_PROMPT_DISABLED: '1'},
    }));
  } catch (error) {
    // gh 将 HTTP 304 也作为非零退出，仍须按正常条件请求处理。
    if (
      (cached?.etag || cached?.modified) &&
      (/^HTTP\/[\d.]+\s+304\b/m.test(error.stdout ?? '') ||
        /^gh:\s*HTTP 304(?:\s|$)/m.test(error.stderr ?? ''))
    )
      return null;
    throw new Error(
      'GitHub CLI 查询失败（' + (error.code ?? 'unknown') + '）',
      {cause: error},
    );
  }
  const header = /^(HTTP\/[\d.]+ (\d{3})[^\n]*\n[\s\S]*?)\r?\n\r?\n/.exec(
    stdout,
  );
  if (!header) throw new Error('GitHub CLI 未返回可核实的 HTTP 响应头');
  if (header[2] === '304' && (cached?.etag || cached?.modified)) return null;
  if (header[2] !== '200') throw new Error('GitHub CLI 返回 HTTP ' + header[2]);
  const field = (name) =>
    new RegExp('^' + name + ':\\s*([^\\r\\n]+)', 'im')
      .exec(header[1])?.[1]
      ?.trim() ?? null;
  return {
    body: stdout.slice(header[0].length),
    validators: {
      etag: field('etag'),
      modified: field('last-modified'),
      gh: true,
    },
  };
}

/** 304 复用上次已确认的表示；响应只在解析和校验成功后才会保存。 */
async function readUrl(url, cached, fetchImpl) {
  const canUseGh =
    fetchImpl === fetch &&
    url.startsWith(github + '/') &&
    !process.env.GITHUB_TOKEN;
  if (canUseGh && cached?.gh) return readWithGh(url, cached);
  const headers = {'User-Agent': 'AK-SP-QuickSearch-season-monitor'};
  if (cached?.etag) headers['If-None-Match'] = cached.etag;
  if (cached?.modified) headers['If-Modified-Since'] = cached.modified;
  if (url.startsWith(github + '/') && process.env.GITHUB_TOKEN)
    headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  const result = await fetchImpl(url, {
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(30_000),
  });
  if (result.status === 304 && (cached?.etag || cached?.modified)) return null;
  if (canUseGh && [403, 429].includes(result.status))
    return readWithGh(url, cached);
  if (!result.ok) throw new Error('HTTP ' + result.status + ' ' + url);
  return {
    body: await result.text(),
    validators: {
      etag: result.headers.get('etag'),
      modified: result.headers.get('last-modified'),
    },
  };
}

function relevantArticle(article, pending) {
  if (/卫戍协议/.test(article.title + article.text)) return true;
  if (
    !/维护|停机/.test(article.title) ||
    !/调整|变更|延[期迟后]|更正|取消|提前|推迟/.test(article.title)
  )
    return false;
  const dates = [...article.title.matchAll(/(\d{1,2})月(\d{1,2})日/g)];
  return pending.some((update) => {
    if (!dates.length) return true;
    const date = new Date(
      Date.parse(update.maintenanceStart) + 8 * 60 * minute,
    ).toISOString();
    return dates.some(
      ([, m, d]) =>
        Number(date.slice(5, 7)) === +m && Number(date.slice(8, 10)) === +d,
    );
  });
}

// 官网的 LATEST 只留十二条。各栏目独立分页，必须分别覆盖上次成功观察的时间。
async function completeNewsWindow(sections, previous, since, now, fetchImpl) {
  const entries = new Map();
  const gaps = [];
  const names = Object.keys(sections);
  for (const [category, section] of Object.entries(sections)) {
    for (const item of section.entries) entries.set(item.url, item);
    if (category === 'LATEST' && names.length > 1) continue;
    const previousUrls = new Set(
      previous?.[category]?.entries.map((item) => item.url),
    );
    let overlap = section.entries.some((item) => previousUrls.has(item.url));
    let oldest = Math.min(
      ...section.entries.map((item) => item.published * 1000),
      now,
    );
    let end = section.end;
    for (
      let page = 1;
      oldest > since && !overlap && !end && page <= 20;
      page++
    ) {
      if (!/^(ANNOUNCEMENT|ACTIVITY|NEWS|LATEST)$/.test(category))
        throw new Error('无法定位官网分页栏目 ' + category);
      const url =
        'https://ak.hypergryph.com/api/news?' +
        new URLSearchParams({category, page});
      const next = parseNewsPage((await readUrl(url, null, fetchImpl)).body);
      if (!next.entries.length && !next.end)
        throw new Error('官网公告分页为空');
      for (const item of next.entries) {
        oldest = Math.min(oldest, item.published * 1000);
        if (previousUrls.has(item.url)) overlap = true;
        if (item.published * 1000 >= since) entries.set(item.url, item);
      }
      end = next.end;
    }
    // 已知栏目失去全部旧条目、或一次补查超出页限：将缺口连同游标一起持久入队。
    if (oldest > since && !overlap && (!end || previousUrls.size)) {
      const from = new Date(since).toISOString();
      const through = new Date(oldest).toISOString();
      gaps.push({
        kind: 'notice-gap',
        id: ['notice-gap', category, from, through].join(':'),
        category,
        from,
        through,
      });
    }
  }
  return {entries: [...entries.values()], gaps};
}

async function observeNews(
  state,
  updates,
  now,
  bootstrap,
  fetchImpl,
  events,
  errors,
) {
  const pending = updates.filter((update) => !update.publication);
  if (!bootstrap && inSameWatchSlot(state.checkedAt, now)) return;
  const first = !state.index?.sections;
  // 首次接管时逐条核对最近一周的原文；之后以上次成功读全索引的时刻衔接。
  const since = state.index?.coveredAt ?? now - 7 * day;
  let recovered = [];
  try {
    const result = await readUrl(
      newsUrl,
      first ? null : state.index.validators,
      fetchImpl,
    );
    if (result) {
      const sections = parseNewsSections(result.body);
      const window = await completeNewsWindow(
        sections,
        state.index?.sections,
        since,
        now,
        fetchImpl,
      );
      recovered = window.entries;
      events.push(...window.gaps);
      state.index = {
        sections,
        coveredAt: now,
        validators: result.validators,
      };
    } else {
      state.index.coveredAt = now;
    }
  } catch (error) {
    errors.push('公告列表：' + error.message);
  }
  const noticeUrls = (records) =>
    new Set(
      records.flatMap((update) =>
        [
          update.announcementUrl,
          update.maintenanceNoticeUrl,
          ...(update.noticeReviews ?? []).map((review) => review.url),
        ]
          .filter(Boolean)
          .map(articleUrl),
      ),
    );
  const registered = noticeUrls(updates);
  const trackedUrls = noticeUrls(pending);
  const items = new Map();
  for (const item of [
    ...Object.values(state.retry ?? {}),
    ...Object.values(state.index?.sections ?? {}).flatMap(
      (section) => section.entries,
    ),
    ...recovered,
  ])
    items.set(item.url, item);
  state.retry ??= {};
  for (const url of trackedUrls) if (!items.has(url)) items.set(url, {url});
  for (const [url, item] of items) {
    const summary = digest([item.title, item.brief, item.published]);
    const old = state.articles[url];
    const tracked = trackedUrls.has(url);
    if (
      !tracked &&
      (registered.has(url) || (first && item.published * 1000 < since))
    ) {
      state.articles[url] = {summary};
      delete state.retry[url];
      continue;
    }
    const recentMaintenance =
      /维护|停机/.test(item.title ?? '') &&
      now - item.published * 1000 < 3 * day;
    if (
      old &&
      !state.retry[url] &&
      !(first && old.initial) &&
      old.summary === summary &&
      !tracked &&
      !old.relevant &&
      !recentMaintenance
    )
      continue;
    const initial = !old?.hash && tracked;
    try {
      const result = await readUrl(url, old?.validators, fetchImpl);
      if (!result) {
        state.articles[url] = {...old, summary};
        delete state.retry[url];
        continue;
      }
      const article = parseNewsArticle(result.body);
      if (article.url !== url) throw new Error('文章编号不符');
      const hash = digest([article.title, article.text, article.images]);
      const relevant = tracked || relevantArticle(article, pending);
      if (!initial && old?.hash !== hash && (relevant || old?.relevant)) {
        events.push({kind: 'notice', id: 'notice:' + url + ':' + hash, url});
      }
      state.articles[url] = {
        summary,
        hash,
        relevant,
        validators: result.validators,
      };
      delete state.retry[url];
    } catch (error) {
      // 即使条目在下次检查时已离开首屏，也须重试该 URL。
      state.retry[url] = item;
      errors.push(url + '：' + error.message);
    }
  }
  state.checkedAt = now;
}

const excel = 'zh_CN/gamedata/excel/';
const levels = 'zh_CN/gamedata/levels/';
const monitoredTables = [
  'activity_table',
  'character_table',
  'char_patch_table',
  'skill_table',
  'battle_equip_table',
  'enemy_handbook_table',
];

function sourcePaths(update) {
  if (!/^[a-z0-9_-]+$/i.test(update.activityId))
    throw new Error('活动 ID 无效');
  return [
    ...monitoredTables.map((name) => excel + name + '.json'),
    battleTemplateFile,
    levels + 'enemydata/enemy_database.json',
    levels + 'activities/' + update.activityId.toLowerCase(),
    ...(update.levelPaths ?? []).map((path) => {
      if (
        !/^activities\/[a-z0-9_-]+\/(?:[a-z0-9_-]+\/)*level_[a-z0-9_-]+(?:\.json)?$/i.test(
          path,
        )
      )
        throw new Error('关卡路径无效');
      return levels + path.replace(/(?:\.json)?$/, '.json').toLowerCase();
    }),
  ];
}

async function json(url, fetchImpl) {
  return JSON.parse((await readUrl(url, null, fetchImpl)).body);
}

async function pathHead(sha, path, fetchImpl) {
  const query = new URLSearchParams({sha, path, per_page: '1'});
  const rows = await json(github + '/commits?' + query, fetchImpl);
  if (!Array.isArray(rows) || (rows.length && !shaPattern.test(rows[0]?.sha)))
    throw new Error('GitHub 路径提交列表格式已变');
  return rows[0]?.sha ?? null;
}

async function sourceChanged(before, after, update, fetchImpl) {
  if (!shaPattern.test(before) || !shaPattern.test(after))
    throw new Error('需要完整上游提交号');
  if (before === after) return false;
  const paths = sourcePaths(update);
  const compare = await json(
    github + '/compare/' + before + '...' + after + '?per_page=1',
    fetchImpl,
  );
  if (compare.status === 'identical') return false;
  if (!Array.isArray(compare.files))
    throw new Error('GitHub 提交对比缺少文件清单');
  const matches = (name) =>
    typeof name === 'string' &&
    (paths.some((path) => name === path || name.startsWith(path + '/')) ||
      /^zh_CN\/gamedata\/levels\/activities\/(?:[^/]+\/)+level_[^/]+\.json$/.test(
        name,
      ));
  if (
    compare.files.some(
      (file) => matches(file.filename) || matches(file.previous_filename),
    )
  )
    return true;
  if (compare.status === 'ahead' && compare.files.length < 300) return false;
  // GitHub 提交对比最多返回 300 个文件；历史重写或大型资源更新时逐路径核对。
  // 回合可以复用其他活动关卡，截断时也不能漏掉其变动；最终相关性由锁定 SHA 的活动配置核实。
  for (const path of [...paths, levels + 'activities']) {
    if (
      (await pathHead(before, path, fetchImpl)) !==
      (await pathHead(after, path, fetchImpl))
    )
      return true;
  }
  return false;
}

async function observeUpstream(state, updates, now, fetchImpl, events, errors) {
  const latestFormalStart = Math.max(
    -Infinity,
    ...updates
      .filter((update) => update.publication)
      .map((update) => Date.parse(update.maintenanceStart))
      .filter(Number.isFinite),
  );
  const waiting = updates.filter((update) => {
    const start = Date.parse(update.maintenanceStart);
    if (!Number.isFinite(start) || start < latestFormalStart) return false;
    if (!update.publication) return true;
    return (
      start === latestFormalStart &&
      now <= start + 2 * day &&
      !updates.some(
        (other) =>
          Date.parse(other.maintenanceStart) > start &&
          now >= Date.parse(other.maintenanceStart),
      )
    );
  });
  if (!waiting.length) return;
  const due = waiting.filter((update) => {
    const start = Date.parse(update.maintenanceStart);
    if (now < start && state.records[update.id]) return false;
    const last = state.attempts?.[update.id];
    if (!last || last.start !== start) return true;
    // 即使在同一个两小时时段，维护前的 HEAD 也不能代替开始维护后的首查。
    if (last.at < start && now >= start) return true;
    return !inSameWatchSlot(last.at, now);
  });
  if (!due.length) return;
  state.attempts ??= {};
  for (const update of due)
    state.attempts[update.id] = {
      at: now,
      start: Date.parse(update.maintenanceStart),
    };
  let sha;
  try {
    const response = await readUrl(
      github + '/git/ref/heads/master',
      state.validators,
      fetchImpl,
    );
    sha = response ? JSON.parse(response.body).object?.sha : state.sha;
    if (!shaPattern.test(sha ?? '')) throw new Error('HEAD 不是完整提交号');
    if (response) {
      state.sha = sha;
      state.validators = response.validators;
    }
  } catch (error) {
    errors.push('上游 HEAD：' + error.message);
    return;
  }
  for (const update of due) {
    const record = state.records[update.id];
    const formal = update.publication?.sourceSha ?? null;
    const start = Date.parse(update.maintenanceStart);
    let anchor =
      record?.publication === formal && record.start === start
        ? record.sha
        : formal;
    if (!Number.isFinite(start)) {
      errors.push('无效的维护时间：' + update.id);
      continue;
    }
    if (now < start) {
      // 实际看到的 HEAD 可能已经带有预更新数据，首次观察不能替代已证实的旧版。
      if (!record || record.start !== start)
        state.records[update.id] = {
          observedHead: sha,
          publication: formal,
          start,
        };
      continue;
    }
    anchor ??= formal ?? update.announcedSourceSha ?? update.baselineSourceSha;
    try {
      if (await sourceChanged(anchor, sha, update, fetchImpl)) {
        events.push({
          kind: 'upstream',
          id: 'upstream:' + update.id + ':' + start + ':' + sha,
          updateId: update.id,
          sha,
        });
      }
      state.records[update.id] = {sha, publication: formal, start};
    } catch (error) {
      errors.push(update.id + '：' + error.message);
    }
  }
}

/**
 * 检查国服公告和活动资源，返回可持久化的观察点、待派发事件及可重试的来源错误。
 * previous 与 events 应由调用方在同一事务内存档；失败来源保留其上一次已核验位置。
 */
export async function observeSignals({
  previous,
  updates,
  now = Date.now(),
  fetchImpl = fetch,
  bootstrap = false,
}) {
  const state = structuredClone(previous ?? {});
  state.news ??= {articles: {}};
  state.upstream ??= {records: {}};
  const events = [];
  const errors = [];
  await observeNews(
    state.news,
    updates,
    Number(now),
    bootstrap,
    fetchImpl,
    events,
    errors,
  );
  await observeUpstream(
    state.upstream,
    updates,
    Number(now),
    fetchImpl,
    events,
    errors,
  );
  return {next: state, events, errors};
}
