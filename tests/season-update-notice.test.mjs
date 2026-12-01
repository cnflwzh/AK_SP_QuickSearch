import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parseNewsIndex,
  verifyMaintenance,
} from '../scripts/season-update-notice.mjs';

const url = 'https://ak.hypergryph.com/news/9001';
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
