import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {WATCH_INTERVAL_MS} from '../scripts/season-watch-interval.mjs';
import {readPublishedUpdates} from '../scripts/season-watch-records.mjs';

test('正式记录两小时复查一次，维护期间也只在收到事件后提前刷新', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'aksp-watch-records-'));
  t.after(() => rm(root, {force: true, recursive: true}));
  const origin = join(root, 'published');
  const watcher = join(root, 'watcher');
  const now = Date.UTC(2026, 0, 1);
  const minute = 60_000;
  function git(cwd, ...args) {
    return execFileSync(
      'git',
      [
        '-c',
        'user.name=Season Watch Test',
        '-c',
        'user.email=test@example.invalid',
        '-c',
        'commit.gpgSign=false',
        '-c',
        'core.hooksPath=' + join(root, 'no-hooks'),
        ...args,
      ],
      {
        cwd,
        encoding: 'utf8',
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    ).trim();
  }
  async function publish(id, startMinutes) {
    const record = {
      id,
      maintenanceStart: new Date(now + startMinutes * minute).toISOString(),
    };
    await writeFile(
      join(origin, 'data', 'updates', id + '.json'),
      JSON.stringify(record),
    );
    git(origin, 'add', 'data/updates');
    git(origin, 'commit', '-m', 'Register ' + id);
    return record;
  }
  await mkdir(join(origin, 'data', 'updates'), {recursive: true});
  git(origin, 'init', '--initial-branch=main');
  const first = await publish('first', 1);
  git(root, 'clone', '--no-local', origin, watcher);
  const originalHead = git(watcher, 'rev-parse', 'HEAD');
  const dirtyPath = join(watcher, 'data', 'updates', 'first.json');
  await writeFile(dirtyPath, 'unpublished local draft');
  const initial = await readPublishedUpdates({
    repoRoot: watcher,
    now: now + minute,
  });
  assert.deepEqual(initial.updates, [first]);

  const second = await publish('second', 125);
  const cached = await readPublishedUpdates({
    repoRoot: watcher,
    previous: initial,
    now: now + WATCH_INTERVAL_MS - 1,
  });
  assert.equal(cached, initial);
  const refreshed = await readPublishedUpdates({
    repoRoot: watcher,
    previous: initial,
    now: now + WATCH_INTERVAL_MS,
  });
  assert.deepEqual(refreshed.updates, [first, second]);
  assert.equal(refreshed.sha, git(origin, 'rev-parse', 'main'));
  assert.equal(git(watcher, 'rev-parse', 'HEAD'), originalHead);
  assert.equal(
    git(watcher, 'rev-parse', 'refs/remotes/origin/main'),
    originalHead,
  );
  assert.equal(await readFile(dirtyPath, 'utf8'), 'unpublished local draft');

  const correction = await publish('second', 130);
  const near = await readPublishedUpdates({
    repoRoot: watcher,
    previous: refreshed,
    now: now + WATCH_INTERVAL_MS + 5 * minute,
  });
  assert.equal(near, refreshed);
  const third = await publish('third', 200);
  const forced = await readPublishedUpdates({
    repoRoot: watcher,
    previous: near,
    now: now + WATCH_INTERVAL_MS + 6 * minute,
    force: true,
  });
  assert.deepEqual(forced.updates, [first, correction, third]);

  git(watcher, 'remote', 'set-url', 'origin', join(root, 'missing'));
  await assert.rejects(
    readPublishedUpdates({
      repoRoot: watcher,
      previous: forced,
      now: forced.checkedAt + WATCH_INTERVAL_MS,
    }),
    /无法读取 origin\/main/,
  );
  assert.deepEqual(forced.updates, [first, correction, third]);
  git(watcher, 'remote', 'set-url', 'origin', origin);
  const fourth = await publish('fourth', 350);
  const recovered = await readPublishedUpdates({
    repoRoot: watcher,
    previous: forced,
    now: forced.checkedAt + WATCH_INTERVAL_MS + minute,
  });
  assert.deepEqual(recovered.updates, [first, fourth, correction, third]);
});
