import {createHash, randomUUID} from 'node:crypto';
import {
  mkdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import {createServer} from 'node:net';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {observeSignals} from './season-watch-signals.mjs';
import {dispatchEvents} from './season-watch-codex.mjs';
import {readPublishedUpdates} from './season-watch-records.mjs';
import {nextWatchTick} from './season-watch-interval.mjs';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const freshState = () => ({
  version: 1,
  armed: false,
  observation: {},
  pending: [],
  completed: [],
  ticks: 0,
  dispatches: 0,
  lastCheck: null,
  lastDispatch: null,
  probeRequested: false,
  lastProbe: null,
  sourceErrors: [],
});

async function readState(path) {
  try {
    const state = JSON.parse(await readFile(path, 'utf8'));
    if (
      state.version !== 1 ||
      typeof state.armed !== 'boolean' ||
      !Array.isArray(state.pending) ||
      !Array.isArray(state.completed) ||
      !state.observation
    )
      throw new Error('监看状态格式无效；保留原文件供恢复。');
    return state;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function writeState(path, state) {
  const temp = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temp, JSON.stringify(state, null, 2) + '\n', {flag: 'wx'});
    await rename(temp, path);
  } finally {
    await rm(temp, {force: true});
  }
}

// 手动补跑、Windows 定时器和显式探针共享一把系统锁；进程退出会自动释放。
async function acquireLock(directory) {
  const key = createHash('sha256')
    .update(await realpath(directory))
    .digest('hex');
  const server = createServer((socket) => socket.destroy());
  const address =
    process.platform === 'win32'
      ? {path: '\\\\.\\pipe\\aksp-season-' + key.slice(0, 28)}
      : {
          host: '127.0.0.1',
          port: 40000 + (parseInt(key.slice(0, 4), 16) % 20000),
          exclusive: true,
        };
  try {
    await new Promise((accept, reject) =>
      server.once('error', reject).listen(address, accept),
    );
  } catch (error) {
    if (error.code === 'EADDRINUSE') return null;
    throw error;
  }
  return () => new Promise((accept) => server.close(accept));
}

/** 先原子保存新游标与待办队列，再派发；失败重试同一事件，已核实的等待结果只等下一次来源变化。 */
export async function runTick({
  state,
  updates,
  now = Date.now(),
  bootstrap = false,
  observe = observeSignals,
  beforeDispatch,
  dispatch,
  save,
}) {
  const {next, events, errors} = await observe({
    previous: state.observation,
    updates,
    now,
    bootstrap,
  });
  if (bootstrap && errors.length)
    throw new Error('初始基线还未取齐：' + errors.join('；'));
  state.observation = next;
  state.sourceErrors = errors;
  state.lastCheck = now;
  state.ticks++;
  for (const event of events) {
    if (
      state.completed.includes(event.id) ||
      state.pending.some((item) => item.event.id === event.id)
    )
      continue;
    state.pending.push({event, attempts: 0, nextTry: now});
  }
  await save(state);
  if (!state.armed) return;
  let retry;
  // 两次巡检相隔两小时，同一轮收到的公告和资源逐项处理，各自保留重试时间。
  for (const item of state.pending.filter((job) => job.nextTry <= now)) {
    const result = await handleEvent({
      state,
      item,
      now,
      beforeDispatch,
      dispatch,
      save,
    });
    if (result.outcome === 'retry' && !(result.retryAt > now)) retry = result;
  }
  return retry;
}

async function handleEvent({state, item, now, beforeDispatch, dispatch, save}) {
  // 离线恢复或重试时，派发器需按最新正式目录确认两站版本、来源顺序和维护起点。
  if (beforeDispatch) await beforeDispatch();
  item.attempts++;
  state.dispatches++;
  // 异常退出后仍保留该项；下一次执行先从远端发布状态恢复。
  item.nextTry = nextWatchTick(now);
  await save(state);
  let result;
  try {
    result = await dispatch([item.event]);
  } catch (error) {
    result = {outcome: 'retry', summary: error.message};
  }
  if (result.skippedModel) state.dispatches--;
  if (
    result.outcome === 'retry' &&
    Number.isSafeInteger(result.retryAt) &&
    result.retryAt > now
  )
    item.nextTry = result.retryAt;
  if (result.outcome === 'done' || result.outcome === 'waiting') {
    state.pending = state.pending.filter((job) => job !== item);
    state.completed = [...state.completed, item.event.id].slice(-256);
  }
  state.lastDispatch = {
    event: item.event.id,
    at: Date.now(),
    outcome: result.outcome,
    summary: result.summary,
  };
  // 该轮可能已在另一个工作树发布公告或勘误，下次观察需重新查正式分支。
  if (state.publishedRecords) state.publishedRecords.checkedAt = 0;
  await save(state);
  return result;
}

function status(state) {
  if (!state) return {initialized: false};
  const {
    armed,
    ticks,
    dispatches,
    lastDispatch,
    lastCheck,
    lastProbe,
    probeRequested,
    sourceErrors,
  } = state;
  return {
    initialized: true,
    armed,
    ticks,
    dispatches,
    lastCheck,
    lastDispatch,
    lastProbe,
    probeRequested,
    sourceErrors,
    pending: state.pending.map(({event, attempts, nextTry}) => ({
      id: event.id,
      attempts,
      nextTry,
    })),
  };
}

async function main() {
  const actions = [
    'init',
    'tick',
    'status',
    'arm',
    'disarm',
    'request-probe',
    'probe',
  ];
  const {values} = parseArgs({
    options: {
      ...Object.fromEntries(actions.map((name) => [name, {type: 'boolean'}])),
      'state-dir': {type: 'string'},
      codex: {type: 'string'},
    },
  });
  const selected = actions.filter((name) => values[name]);
  if (selected.length !== 1)
    throw new Error(
      '请选择一种操作：' + actions.map((name) => '--' + name).join(' '),
    );
  const action = selected[0];
  const stateDir = resolve(
    values['state-dir'] ?? join(repoRoot, '.codex-season-updates', 'watch'),
  );
  const path = join(stateDir, 'state.json');
  if (action === 'status') {
    console.log(JSON.stringify(status(await readState(path)), null, 2));
    return;
  }
  await mkdir(stateDir, {recursive: true});
  const release = await acquireLock(stateDir);
  if (!release) {
    if (action === 'tick') return;
    throw new Error('正在检测或处理事件，稍后可重试。');
  }
  try {
    let state = await readState(path);
    if (!state && action !== 'init')
      throw new Error('请先使用 --init 建立基线。');
    const save = (value) => writeState(path, value);
    const published = async (force = false) => {
      try {
        state.publishedRecords = await readPublishedUpdates({
          repoRoot,
          previous: state.publishedRecords,
          force,
        });
        return state.publishedRecords.updates;
      } catch (error) {
        state.sourceErrors = ['读取正式更新记录失败：' + error.message];
        if (state.lastCheck) await save(state);
        throw error;
      }
    };
    const dispatch = (events, probe = false) =>
      dispatchEvents({
        events,
        updates: state.publishedRecords?.updates ?? [],
        mainSha: state.publishedRecords?.sha,
        repoRoot,
        stateDir,
        codexPath: values.codex,
        probe,
      });
    if (action === 'init' && !state) {
      state = freshState();
      await runTick({
        state,
        updates: await published(),
        bootstrap: true,
        dispatch,
        save,
      });
    } else if (
      action === 'probe' ||
      (action === 'tick' && state.probeRequested)
    ) {
      state.probeRequested = false;
      await save(state);
      try {
        const result = await dispatch([], true);
        state.lastProbe = {...result, at: Date.now()};
      } catch (error) {
        state.lastProbe = {
          outcome: 'retry',
          summary: error.message,
          at: Date.now(),
        };
      }
      await save(state);
      if (state.lastProbe.outcome !== 'done')
        throw new Error('Codex 只读探针失败：' + state.lastProbe.summary);
    } else if (action === 'request-probe') {
      state.probeRequested = true;
      await save(state);
    } else if (action === 'arm' || action === 'disarm') {
      if (action === 'arm') await published(true);
      state.armed = action === 'arm';
      await save(state);
    } else if (action === 'tick') {
      const result = await runTick({
        state,
        updates: await published(),
        beforeDispatch: () => published(true),
        dispatch,
        save,
      });
      if (state.sourceErrors.length)
        throw new Error(state.sourceErrors.join('；'));
      if (result?.outcome === 'retry' && !(result.retryAt > Date.now()))
        throw new Error(result.summary);
    }
    console.log(JSON.stringify(status(state), null, 2));
  } finally {
    await release();
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
