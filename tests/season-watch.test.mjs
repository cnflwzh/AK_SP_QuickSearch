import test from 'node:test';
import assert from 'node:assert/strict';
import {runTick} from '../scripts/season-watch.mjs';

const upstream = {
  id: 'upstream:new-season:abc',
  kind: 'upstream',
  updateId: 'new-season',
  sha: 'a'.repeat(40),
};
function setup(armed) {
  const state = {
    armed,
    ticks: 0,
    dispatches: 0,
    observation: {},
    pending: [],
    completed: [],
  };
  const writes = [];
  return {
    state,
    updates: [],
    now: 100,
    observe: async () => ({
      next: {cursor: 'next'},
      events: [upstream],
      errors: [],
    }),
    save: async (value) => writes.push(structuredClone(value)),
    writes,
  };
}

test('observer stores the cursor and pending event before dispatch, and skips duplicates', async () => {
  const fixture = setup(false);
  let runs = 0;
  const dispatch = async (events) => {
    runs++;
    const saved = fixture.writes.at(-1);
    assert.equal(saved.observation.cursor, 'next');
    assert.equal(saved.pending[0].event.id, events[0].id);
    return {outcome: 'waiting', summary: '等下一份正式数据'};
  };
  await runTick({...fixture, dispatch});
  assert.equal(runs, 0);
  assert.equal(fixture.state.pending.length, 1);
  fixture.state.armed = true;
  await runTick({...fixture, dispatch});
  await runTick({...fixture, dispatch});
  assert.equal(runs, 1);
  assert.equal(fixture.state.pending.length, 0);
});

test('a failed execution survives restart, waits for its retry time, then completes', async () => {
  const fixture = setup(true);
  await runTick({
    ...fixture,
    dispatch: async () => {
      throw new Error('临时失败');
    },
  });
  const saved = fixture.writes.at(-1);
  assert.equal(saved.lastDispatch.outcome, 'retry');
  let runs = 0;
  const dispatch = async () => {
    runs++;
    return {outcome: 'done', summary: '已核对'};
  };
  await runTick({
    ...fixture,
    state: saved,
    now: saved.pending[0].nextTry - 1,
    dispatch,
  });
  assert.equal(runs, 0);
  await runTick({
    ...fixture,
    state: saved,
    now: saved.pending[0].nextTry,
    dispatch,
  });
  assert.equal(runs, 1);
  assert.deepEqual(saved.completed, [upstream.id]);
});

test('a rescheduled maintenance defers the pending event without starting Codex', async () => {
  const fixture = setup(true);
  const later = 1000;
  const dispatch = async () => ({
    outcome: 'retry',
    summary: '维护改期',
    skippedModel: true,
    retryAt: later,
  });
  await runTick({...fixture, dispatch});
  assert.equal(fixture.state.dispatches, 0);
  assert.equal(fixture.state.pending[0].nextTry, later);
  assert.equal(fixture.state.pending[0].attempts, 1);
});

test('one failed event waits for the next two-hour slot while other events finish in the same tick', async () => {
  const fixture = setup(true);
  const now = Date.parse('2030-03-12T06:00:08+08:00');
  const notice = {kind: 'notice', id: 'notice:example'};
  const calls = [];
  await runTick({
    ...fixture,
    now,
    observe: async () => ({next: {}, events: [notice, upstream], errors: []}),
    dispatch: async ([event]) => {
      calls.push(event.id);
      return {outcome: event === notice ? 'retry' : 'done', summary: event.id};
    },
  });
  assert.deepEqual(calls, [notice.id, upstream.id]);
  assert.deepEqual(fixture.state.completed, [upstream.id]);
  assert.equal(
    fixture.state.pending[0].nextTry,
    Date.parse('2030-03-12T08:00:00+08:00'),
  );
});
