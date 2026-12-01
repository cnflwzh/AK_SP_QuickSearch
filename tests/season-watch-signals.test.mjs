import assert from 'node:assert/strict';
import test from 'node:test';
import {WATCH_INTERVAL_MS as tick} from '../scripts/season-watch-interval.mjs';
import {observeSignals} from '../scripts/season-watch-signals.mjs';

const origin = 'https://ak.hypergryph.com';
const start = Date.parse('2031-05-20T08:00:00+08:00');
const sha = (n) => String(n).repeat(40);
const notice = (cid, title, text) => ({
  cid,
  title,
  text,
  displayTime: start / 1000,
});
const original = notice('9101', '维护公告', '本次调整卫戍协议固定卡池。');
const update = {
  id: 'future-summer-r2',
  activityId: 'futurechess',
  maintenanceStart: new Date(start).toISOString(),
  announcementUrl: origin + '/news/' + original.cid,
  baselineSourceSha: sha(1),
  announcedSourceSha: sha(2),
  publication: null,
};
const frame = (text) =>
  '<script>self.__next_f.push(' + JSON.stringify([1, text]) + ')</script>';
function articlePage(article, decoration) {
  const body = '<p>' + article.text + '</p>';
  const metadata = {...article, data: '$1a'};
  return (
    decoration +
    frame('1a:T' + Buffer.byteLength(body).toString(16) + ',') +
    frame(body) +
    frame(
      'e:' +
        JSON.stringify(['$', '$L19', null, {articleData: metadata}]) +
        '\n',
    )
  );
}

function upstream() {
  const server = {
    notices: [original],
    head: sha(2),
    decoration: '',
    differences: {},
    archive: [],
    pages: [],
    more: false,
    requests: [],
    fail: '',
  };
  server.fetch = async (input, options) => {
    const url = new URL(input);
    server.requests.push(url.pathname);
    if (server.fail && url.pathname.includes(server.fail))
      throw new Error('offline');
    let body;
    if (url.pathname === '/news') {
      const list = server.notices.map(({cid, title, displayTime}) => ({
        cid,
        title,
        displayTime,
        brief: '',
      }));
      body = frame(
        'e:' +
          JSON.stringify([
            '$',
            '$L19',
            null,
            {initialData: {ANNOUNCEMENT: {list, end: !server.more}}},
          ]) +
          '\n',
      );
    } else if (url.pathname === '/api/news') {
      const page = Number(url.searchParams.get('page'));
      const list = server.pages[page - 1];
      assert.ok(list, 'missing page ' + page);
      body = JSON.stringify({
        code: 0,
        data: {list, end: page === server.pages.length},
      });
    } else if (url.pathname.startsWith('/news/')) {
      body = articlePage(
        [...server.notices, ...server.archive].find((n) =>
          input.endsWith('/' + n.cid),
        ),
        server.decoration,
      );
    } else if (url.pathname.endsWith('/git/ref/heads/master')) {
      body = JSON.stringify({object: {sha: server.head}});
    } else if (url.pathname.includes('/compare/')) {
      const key = url.pathname.split('/').at(-1);
      assert.ok(Object.hasOwn(server.differences, key), key);
      body = JSON.stringify({
        status: 'ahead',
        files: server.differences[key].map((filename) => ({filename})),
      });
    } else {
      throw new Error('unexpected URL ' + url);
    }
    const tag = '"' + Buffer.from(body).toString('base64url') + '"';
    if (options.headers['If-None-Match'] === tag)
      return new Response(null, {status: 304});
    return new Response(body, {headers: {etag: tag}});
  };
  return server;
}

async function watch(server, now, previous, updates = [update]) {
  return observeSignals({
    previous,
    updates,
    now,
    fetchImpl: server.fetch,
    bootstrap: !previous,
  });
}

test('首次安装和新网页装饰不派发；同一公告修订后只派发一次', async () => {
  const server = upstream();
  const initial = await watch(server, start - 4 * tick);
  assert.deepEqual(initial.errors, []);
  assert.deepEqual(initial.events, []);
  server.decoration = '<nav>新的首页文字与构建版本</nav>';
  const redeployed = await watch(server, start - 3 * tick, initial.next);
  assert.deepEqual(redeployed.events, []);
  server.notices = [
    {...original, text: '新的卫戍协议维护时间，卡池延后调整。'},
  ];
  const correction = await watch(server, start - 2 * tick, redeployed.next);
  assert.deepEqual(
    correction.events.map((e) => [e.kind, e.url]),
    [['notice', update.announcementUrl]],
  );
  const unchanged = await watch(server, start - tick, correction.next);
  assert.deepEqual(unchanged.events, []);
});

test('断网后重读未处理的新公告，只唤醒涉及该模式的变动', async () => {
  const server = upstream();
  const initial = await watch(server, start - 4 * tick);
  server.notices.push(
    notice('9102', '新活动开放', '商店新增干员时装。'),
    notice('9103', '版本更新', '卫戍协议换季。'),
  );
  server.fail = '/news/9103';
  const failed = await watch(server, start - 3 * tick, initial.next);
  assert.match(failed.errors.join(' '), /offline/);
  assert.deepEqual(failed.events, []);
  server.fail = '';
  const retry = await watch(server, start - 2 * tick, failed.next);
  assert.deepEqual(
    retry.events.map((e) => e.url),
    [origin + '/news/9103'],
  );
});

test('接管时发现近期未登记公告，已登记的正式记录和历史文章保持静默', async () => {
  const server = upstream();
  const recent = notice('9111', '活动情报', '卫戍协议将开放新赛季。');
  const historical = {
    ...notice('9112', '卫戍协议', '上赛季回顾。'),
    displayTime: (start - 15 * 86400_000) / 1000,
  };
  const registered = notice('9113', '卫戍协议', '已生效的调整。');
  server.notices.push(recent, historical, registered);
  const formal = {
    ...update,
    id: 'old',
    announcementUrl: origin + '/news/9113',
    maintenanceStart: new Date(start - 20 * 86400_000).toISOString(),
    publication: {sourceSha: sha(1)},
  };
  const first = await watch(server, start - tick, undefined, [formal, update]);
  assert.deepEqual(first.errors, []);
  assert.deepEqual(
    first.events.map((event) => event.url),
    [origin + '/news/9111'],
  );
  assert.ok(!server.requests.includes('/news/9112'));
  assert.ok(!server.requests.includes('/news/9113'));
});

test('离线回来后沿官方栏目翻页，分页失败保留上次时间，查到首屏之外的赛季公告', async () => {
  const server = upstream();
  const initialTime = start - 2 * 86400_000;
  server.notices = [{...original, displayTime: (initialTime - tick) / 1000}];
  const first = await watch(server, initialTime);
  const missed = {
    ...notice('9114', '更新情报', '公布卫戍协议新赛季。'),
    displayTime: (start - 7 * tick) / 1000,
  };
  server.archive = [...server.notices, missed];
  server.notices = [notice('9115', '新活动', '活动商店开放。')];
  server.more = true;
  server.pages = [server.notices, [missed], [server.archive[0]]];
  server.fail = '/api/news';
  const broken = await watch(server, start, first.next);
  assert.match(broken.errors.join(' '), /offline/);
  assert.equal(broken.next.news.index.coveredAt, initialTime);
  server.fail = '';
  const resumed = await watch(server, start + tick, broken.next);
  assert.deepEqual(resumed.errors, []);
  assert.deepEqual(
    resumed.events.map((event) => event.url),
    [origin + '/news/9114'],
  );
  assert.deepEqual(
    (await watch(server, start + 2 * tick, resumed.next)).events,
    [],
  );
});

test('官方历史截断时派发一次带有时间边界和来源栏目的补查任务', async () => {
  const server = upstream();
  const first = await watch(server, start);
  server.archive = server.notices;
  server.notices = [
    {
      ...notice('9116', '新活动', '活动商店开放。'),
      displayTime: (start + tick) / 1000,
    },
  ];
  const resumed = await watch(server, start + 2 * tick, first.next);
  assert.deepEqual(resumed.errors, []);
  assert.deepEqual(
    resumed.events.map(({kind, category, from, through}) => [
      kind,
      category,
      from,
      through,
    ]),
    [
      [
        'notice-gap',
        'ANNOUNCEMENT',
        new Date(start).toISOString(),
        new Date(start + tick).toISOString(),
      ],
    ],
  );
  assert.deepEqual(
    (await watch(server, start + 3 * tick, resumed.next)).events,
    [],
  );
});

test('数据早于安装抵达，维护时比较公告锚点；部分同步、无关提交、304 和网络中断分别处理', async () => {
  const server = upstream();
  server.head = sha(3);
  server.differences[sha(2) + '...' + sha(3)] = [
    'zh_CN/gamedata/excel/activity_table.json',
  ];
  const early = await watch(server, start - tick);
  assert.deepEqual(early.events, []);
  const atStart = await watch(server, start, early.next);
  assert.deepEqual(atStart.errors, []);
  assert.deepEqual(
    atStart.events.map((e) => [e.kind, e.updateId, e.sha]),
    [['upstream', update.id, sha(3)]],
  );
  const queries = server.requests.filter((path) =>
    path.includes('/compare/'),
  ).length;
  assert.deepEqual(
    (await watch(server, start + tick, atStart.next)).events,
    [],
  );
  assert.equal(
    server.requests.filter((path) => path.includes('/compare/')).length,
    queries,
  );

  server.head = sha(4);
  server.differences[sha(3) + '...' + sha(4)] = [
    'en_US/gamedata/excel/activity_table.json',
    'README.md',
  ];
  const unrelated = await watch(server, start + 2 * tick, atStart.next);
  assert.deepEqual(unrelated.errors, []);
  assert.deepEqual(unrelated.events, []);
  server.head = sha(5);
  server.differences[sha(4) + '...' + sha(5)] = [
    'zh_CN/gamedata/levels/activities/other/level_reused.json',
  ];
  server.fail = '/compare/';
  const failed = await watch(server, start + 3 * tick, unrelated.next);
  assert.match(failed.errors.join(' '), /offline/);
  assert.deepEqual(failed.events, []);
  server.fail = '';
  const resumed = await watch(server, start + 4 * tick, failed.next);
  assert.deepEqual(
    resumed.events.map((e) => e.sha),
    [sha(5)],
  );
});

test('正式版勘误只观察最新窗口，并在 48 小时后停止', async () => {
  const server = upstream();
  server.head = sha(4);
  const formal = {...update, publication: {sourceSha: sha(3)}};
  const previous = {
    ...update,
    id: 'old',
    maintenanceStart: new Date(start - 12 * tick).toISOString(),
    publication: {sourceSha: sha(1)},
  };
  server.differences[sha(3) + '...' + sha(4)] = [
    'zh_CN/gamedata/excel/character_table.json',
  ];
  const run = await watch(server, start + tick, undefined, [previous, formal]);
  assert.deepEqual(run.errors, []);
  assert.deepEqual(
    run.events.map((e) => e.updateId),
    [formal.id],
  );
  const checks = server.requests.filter((path) =>
    path.includes('/git/ref/'),
  ).length;
  const ended = await watch(server, start + 49 * 60 * 60_000, run.next, [
    previous,
    formal,
  ]);
  assert.deepEqual(ended.events, []);
  assert.equal(
    server.requests.filter((path) => path.includes('/git/ref/')).length,
    checks,
  );
});

test('维护延后时即使上游 SHA 相同也在新起点产生独立事件', async () => {
  const server = upstream();
  server.head = sha(3);
  server.differences[sha(2) + '...' + sha(3)] = [
    'zh_CN/gamedata/excel/activity_table.json',
  ];
  const first = await watch(server, start);
  const postponed = {
    ...update,
    maintenanceStart: new Date(start + 3 * tick).toISOString(),
  };
  const before = await watch(server, start + tick, first.next, [postponed]);
  assert.deepEqual(before.events, []);
  const after = await watch(server, start + 3 * tick, before.next, [postponed]);
  assert.deepEqual(after.errors, []);
  assert.equal(after.events[0]?.sha, first.events[0]?.sha);
  assert.notEqual(after.events[0]?.id, first.events[0]?.id);
});

test('同一两小时时段手动检查不重复请求，维护首查和下一个时段可立即读源', async () => {
  const server = upstream();
  const windowStart = start + 30 * 60_000;
  const scheduled = [
    {...update, maintenanceStart: new Date(windowStart).toISOString()},
  ];
  const before = await watch(server, windowStart - 1000, undefined, scheduled);
  const newsRequests = server.requests.filter(
    (path) => path === '/news',
  ).length;
  server.head = sha(3);
  server.differences[sha(2) + '...' + sha(3)] = [
    'zh_CN/gamedata/excel/activity_table.json',
  ];
  const opened = await watch(
    server,
    windowStart + 8000,
    before.next,
    scheduled,
  );
  assert.deepEqual(
    opened.events.map((event) => event.sha),
    [sha(3)],
  );
  assert.equal(
    server.requests.filter((path) => path === '/news').length,
    newsRequests,
  );

  const count = server.requests.length;
  const duplicate = await watch(
    server,
    windowStart + 60_000,
    opened.next,
    scheduled,
  );
  assert.deepEqual(duplicate.events, []);
  assert.equal(server.requests.length, count);

  // 下个时段的任务早几秒唤起也应检查，即使距上次实际执行时间不足两小时。
  const nextSlot = await watch(
    server,
    start + tick + 2000,
    duplicate.next,
    scheduled,
  );
  assert.deepEqual(nextSlot.errors, []);
  assert.equal(
    server.requests.filter((path) => path === '/news').length,
    newsRequests + 1,
  );
  assert.equal(
    server.requests.filter((path) => path.endsWith('/git/ref/heads/master'))
      .length,
    3,
  );
});
