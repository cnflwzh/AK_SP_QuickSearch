import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractCoverageNotice,
  fetchCoverageNotices,
  parseMaintenanceStart,
  parseNewsIndex,
  verifyMaintenance,
} from '../scripts/season-update-notice.mjs';

function articlePage(cid, title, body) {
  const record = [
    '$',
    'Article',
    null,
    {articleData: {cid, title, data: body}},
  ];
  return (
    '<script>self.__next_f.push(' +
    JSON.stringify([1, '4:' + JSON.stringify(record) + '\n']) +
    ')</script>'
  );
}

test('卫戍专节、章节外修复和专文各保留可独立核对的原文', () => {
  const mixed = articlePage(
    '9001',
    '例行维护',
    [
      '<p>【战斗】</p><p>◆修复「卫戍协议」内重开异常</p><p>◆其他模式修正</p>',
      '<p>【卫戍协议调整】</p><p>◆敌人调整：</p>',
      '<p>-新增&lt;军犬&gt;<br>-移除旧敌人</p>',
      '<p>【集成战略调整】</p><p>-另一个模式的更新</p>',
    ].join(''),
  );
  assert.deepEqual(extractCoverageNotice(mixed).lines, [
    '修复「卫戍协议」内重开异常',
    '新增<军犬>',
    '移除旧敌人',
  ]);
  const dedicated = articlePage(
    '9002',
    '卫戍协议补充公告',
    '<p>【敌人调整】</p><ul><li>随行敌人更换</li><li>强度调整</li></ul>',
  );
  assert.deepEqual(extractCoverageNotice(dedicated).lines, [
    '随行敌人更换',
    '强度调整',
  ]);
});

test('闪断更新按公告时间核对，调整列表在闪断补偿前结束', () => {
  const body = [
    '<strong>闪断更新时间：</strong><p>2026年12月23日20:30 ~ 20:40 期间</p>',
    '<p>【卫戍协议调整】</p><p>◆调整敌人生命值</p>',
    '<p>闪断补偿：合成玉</p><p>发放方式另行通知</p>',
  ].join('');
  const html = body + articlePage('9003', '闪断更新公告', body);
  assert.equal(parseMaintenanceStart(html), '2026-12-23T20:30:00+08:00');
  assert.deepEqual(extractCoverageNotice(html).lines, ['调整敌人生命值']);
});

test('正式复核涵盖主公告与更正，公告改写、缺少图片审阅会拦截', async () => {
  const correction = 'https://ak.hypergryph.com/news/9002';
  const page = articlePage(
    '9001',
    '更新',
    '<p>◆卫戍协议新增预设干员</p><img src="/detail.png">',
  );
  const revised = articlePage('9002', '维护更正', '<p>指定难度沿用旧数值</p>');
  const revision = {
    url: correction,
    digest: extractCoverageNotice(revised).digest,
    include: ['指定难度沿用旧数值'],
  };
  const review = {url, digest: extractCoverageNotice(page).digest};
  const input = {
    announcementUrl: url,
    maintenanceNoticeUrl: correction,
    noticeReviews: [review],
  };
  const fetchImpl = async (link) => ({
    ok: true,
    text: async () => (link === url ? page : revised),
  });
  await assert.rejects(fetchCoverageNotices(input, {fetchImpl}), /维护更正/);
  input.noticeReviews.push(revision);
  await assert.rejects(fetchCoverageNotices(input, {fetchImpl}), /图片/);
  review.images = [{src: '/detail.png', lines: ['附图：干员 A 进入预设池']}];
  assert.deepEqual(await fetchCoverageNotices(input, {fetchImpl}), [
    '卫戍协议新增预设干员',
    '附图：干员 A 进入预设池',
    '指定难度沿用旧数值',
  ]);
  await assert.rejects(
    fetchCoverageNotices(input, {
      fetchImpl: async (link) => ({
        ok: true,
        text: async () =>
          link === url ? page.replace('新增预设干员', '调整干员') : revised,
      }),
    }),
    /已审阅版本不符/,
  );
});

const url = 'https://ak.hypergryph.com/news/9001';

test('勘误仅继承同一篇已审正文中有历史展示记录的条文，新出处与重新核读的原文仍要对账', async () => {
  const correction = 'https://ak.hypergryph.com/news/9002';
  const line = '调整军犬强度';
  const main = articlePage(
    '9001',
    '卫戍协议调整',
    '<p>' + line + '</p><p>调整回合</p>',
  );
  const extra = articlePage('9002', '卫戍协议更正', '<p>' + line + '</p>');
  const initial = {url, digest: extractCoverageNotice(main).digest};
  const followup = {
    url: correction,
    digest: extractCoverageNotice(extra).digest,
  };
  const input = {announcementUrl: url, noticeReviews: [initial]};
  const options = {
    fetchImpl: async (link) => ({
      ok: true,
      text: async () => (link === url ? main : extra),
    }),
    inherited: {reviews: [initial], lines: new Set([line])},
  };
  assert.deepEqual(await fetchCoverageNotices(input, options), ['调整回合']);
  input.noticeReviews.push(followup);
  assert.deepEqual(await fetchCoverageNotices(input, options), [
    '调整回合',
    line,
  ]);
  input.noticeReviews = [{...initial, include: ['调整回合']}];
  assert.deepEqual(await fetchCoverageNotices(input, options), [
    line,
    '调整回合',
  ]);
});

const start = '2028-03-10T07:30:00+08:00';
const notice = {cid: '9001', title: '03月10日维护公告', displayTime: 100};
const update = {announcementUrl: url, maintenanceStart: start};
const html =
  '<p>原计划将于2028年03月10日06:00开始</p><strong>维护时间：</strong><p>2028年03月10日07:30 ~ 14:00</p>';

function indexPage(notices) {
  const list = {list: notices};
  const frame = [
    '$',
    'News',
    null,
    {initialData: {LATEST: list, NOTICE: list}},
  ];
  return (
    '<script>self.__next_f.push(' +
    JSON.stringify([1, 'e:' + JSON.stringify(frame) + '\n']) +
    ')</script>'
  );
}

function fetchPages(notices) {
  return async (request) => ({
    ok: true,
    text: async () => (request.endsWith('/news') ? indexPage(notices) : html),
  });
}

test('maintenance release waits for the timestamp in the official time field', async () => {
  const fetchImpl = fetchPages([notice]);
  const time = Date.parse(start);
  await assert.rejects(verifyMaintenance(update, {fetchImpl, now: time - 1}), {
    message: /尚未开始/,
    retryAt: time,
  });
  assert.equal(
    (await verifyMaintenance(update, {fetchImpl, now: time})).maintenanceStart,
    start,
  );
  await assert.rejects(
    verifyMaintenance(
      {...update, maintenanceStart: '2028-03-10T06:00:00+08:00'},
      {fetchImpl, now: time},
    ),
    /时间已变动/,
  );
  await assert.rejects(
    verifyMaintenance(
      {...update, maintenanceStart: '2028-03-10T06:00:00+08:00'},
      {fetchImpl, now: time - 1},
    ),
    {message: /时间已变动/, retryAt: time},
  );
});

test('a changed or unreadable official notice cannot authorize an automatic release', async () => {
  const revised = {cid: '9002', title: '维护时间调整公告', displayTime: 200};
  const notices = [notice, revised];
  assert.equal(parseNewsIndex(indexPage(notices)).length, 2);
  const now = Date.parse(start);
  await assert.rejects(
    verifyMaintenance(update, {fetchImpl: fetchPages(notices), now}),
    /后续维护更正/,
  );
  await assert.rejects(
    verifyMaintenance(update, {fetchImpl: fetchPages([revised]), now}),
    /无法定位/,
  );
  assert.throws(() => parseNewsIndex('<p>加载失败</p>'), /未能解析/);
});
