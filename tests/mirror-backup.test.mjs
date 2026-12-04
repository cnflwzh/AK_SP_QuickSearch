import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mirrorPeer,
  mirrorTransferUrl,
  parseMirrorEntry,
} from '../src/lib/settings/mirrorSite.ts';
import {compareMirrorBackup} from '../src/lib/settings/mirrorBackup.ts';
import {createDefaultSettings} from '../src/lib/settings/model.ts';
import {blankPlan} from '../src/lib/plans/storage.ts';

test('同代交接只允许对应站点或本机同端口', () => {
  for (const [a, b] of [
    ['https://sp.enjoyacg.com', 'https://ak.cnflwzh.top'],
    ['https://global.arksp.top', 'https://arksp.top'],
    ['http://localhost:4189', 'http://127.0.0.1:4189'],
  ]) {
    assert.equal(mirrorPeer(a).origin, b);
    assert.equal(mirrorPeer(b).origin, a);
  }
  for (const other of [
    'https://sp.enjoyacg.com.example',
    'https://ak.cnflwzh.top:8443',
    'http://sp.enjoyacg.com',
    'https://develop.example',
  ]) {
    assert.equal(mirrorPeer(other), null);
  }
});

const oldGlobal = 'https://sp.enjoyacg.com';
const oldMainland = 'https://ak.cnflwzh.top';
const newGlobal = 'https://global.arksp.top';
const newMainland = 'https://arksp.top';
const token = 'b28c2aaa-00ac-4921-a068-22a262c7c0ef';

test('允许的请求往返时，接收页认定的来源和动作均与发起页一致', () => {
  for (const [from, to, direction] of [
    [oldGlobal, oldMainland, 'send'],
    [oldMainland, oldGlobal, 'fetch'],
    [newGlobal, newMainland, 'send'],
    [newMainland, newGlobal, 'fetch'],
    [oldGlobal, newGlobal, 'send'],
    [oldMainland, newMainland, 'send'],
    [newGlobal, oldGlobal, 'fetch'],
    [newMainland, oldMainland, 'fetch'],
  ]) {
    const url = new URL(mirrorTransferUrl(from, to, direction, token));
    assert.equal(url.origin, to);
    const entry = parseMirrorEntry(url);
    assert.equal(entry.token, token);
    assert.equal(entry.direction, direction);
    assert.equal(entry.peer.origin, from);
  }
});

test('原链接及无方向的旧协议继续匹配旧站镜像', () => {
  const url = mirrorTransferUrl(oldGlobal, oldMainland, 'fetch', token);
  assert.equal(
    url,
    oldMainland + '/settings?mirror-action=fetch#mirror-backup=' + token,
  );
  const legacy = new URL(url);
  legacy.search = '';
  assert.equal(parseMirrorEntry(legacy).peer.origin, oldGlobal);
  assert.equal(parseMirrorEntry(legacy).direction, null);
  assert.equal(parseMirrorEntry(new URL(legacy.pathname + legacy.hash, newGlobal)), null);
});

test('跨域迁移只允许存档从同地区的旧站流向新站', () => {
  assert.equal(mirrorTransferUrl(oldGlobal, newGlobal, 'fetch', token), null);
  assert.equal(mirrorTransferUrl(newGlobal, oldGlobal, 'send', token), null);
  for (const [source, target, direction] of [
    [oldGlobal, newGlobal, 'fetch'],
    [newGlobal, oldGlobal, 'send'],
  ]) {
    const url = new URL('/settings', target);
    url.searchParams.set('mirror-action', direction);
    url.searchParams.set('mirror-from', source);
    url.hash = '#mirror-backup=' + token;
    assert.equal(parseMirrorEntry(url), null);
  }
});

test('交接拒绝跨地区跨代、仿冒来源、含糊入口及无效会话片段', () => {
  for (const target of [
    newMainland,
    oldGlobal,
    newGlobal + ':444',
    newGlobal + '.example',
    'http://global.arksp.top',
  ]) {
    assert.equal(
      mirrorTransferUrl(oldGlobal, target, 'send', token),
      null,
    );
  }
  const valid = new URL(
    mirrorTransferUrl(oldMainland, newMainland, 'send', token),
  );
  for (const search of [
    '?mirror-action=send',
    '?mirror-action=send&mirror-from=',
    '?mirror-from=' + oldMainland,
    '?mirror-action=other&mirror-from=' + oldMainland,
    '?mirror-action=send&mirror-from=' + oldGlobal,
    '?mirror-action=send&mirror-from=' + newMainland,
    '?mirror-action=send&mirror-from=' + oldMainland + '.example',
    '?mirror-action=send&mirror-from=' + oldMainland + '/',
    valid.search + '&mirror-from=' + oldMainland,
    valid.search + '&mirror-action=fetch',
  ]) {
    const url = new URL(valid);
    url.search = search;
    assert.equal(parseMirrorEntry(url), null, search);
  }
  assert.equal(
    parseMirrorEntry(new URL(valid.href.replace('/settings', '/box'))),
    null,
  );
  assert.equal(parseMirrorEntry(new URL(valid.href + '0')), null);
  assert.equal(
    mirrorTransferUrl(oldMainland, newMainland, 'send', 'invalid'),
    null,
  );
});

test('交接预览识别空站、默认偏好、同名冲突及 Box 的实际增量', () => {
  const defaults = createDefaultSettings();
  const local = blankPlan('自建阵容');
  const incoming = {...local, note: '另一站的修改'};
  const backup = {
    settings: defaults,
    plans: [incoming],
    box: {one: 1, two: 0, three: 2},
  };
  assert.equal(compareMirrorBackup(backup, defaults, [], {}).empty, true);
  const changes = compareMirrorBackup(
    backup,
    {...defaults, theme: 'dark'},
    [local],
    {one: 3, three: 0},
  );
  assert.deepEqual(changes, {
    settings: 1,
    incomingDefault: true,
    empty: false,
    plans: 1,
    conflicts: 1,
    newOperators: 1,
    upgrades: 1,
  });
  // 从另一站返回时，内容相同但本机 ID 不同的方案不会再次新增。
  assert.equal(
    compareMirrorBackup(backup, defaults, [{...incoming, id: 'copied'}], {})
      .plans,
    0,
  );
});
