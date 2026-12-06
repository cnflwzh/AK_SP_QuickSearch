import assert from 'node:assert/strict';
import test from 'node:test';
import {newSlot} from '../src/lib/plans/model.ts';
import {compareFormationLookahead} from '../src/lib/recommendation/live/advisorLookahead.ts';
import {newAdvisorRun} from '../src/lib/recommendation/live/runAdvisor.ts';

const run = {
  ...newAdvisorRun(),
  round: 4,
  format: 'standard',
  mode: 'full',
  level: 6,
  funds: 6,
  operators: [{name: '拜松', copies: 1, elite: false, deployed: true}],
  shop: ['仇白'],
};
const plan = {
  id: 'fixture',
  name: '有替补的路线',
  ops: [newSlot('拜松'), newSlot('夕')],
  strategy: '',
  layers: {},
  note: '',
  updated: 0,
};
const future = (name, shop) => ({
  name,
  next: [
    {shop: [], income: 0},
    {shop, income: 0},
  ],
});

test('lookahead can save for a later core card without changing the old recommendation or run', () => {
  const snapshot = structuredClone(run);
  const result = compareFormationLookahead(
    run,
    [plan],
    [future('刷出核心', ['夕']), future('没刷出核心', [])],
  );
  assert.equal(result.baseline.first, '仇白');
  assert.equal(result.preferred.first, null);
  assert.deepEqual(
    result.preferred.outcomes.map((outcome) => outcome.future),
    [
      [null, '夕'],
      [null, null],
    ],
  );
  assert.deepEqual(
    result.baseline.outcomes.map((outcome) => outcome.future),
    [
      [null, null],
      [null, null],
    ],
  );
  assert.deepEqual(run, snapshot);
});

test('a legal substitute now beats a plan that only forms if a specific card appears', () => {
  const withAlternative = {
    ...plan,
    ops: [newSlot('拜松'), {...newSlot('夕'), alt: ['仇白']}],
  };
  const result = compareFormationLookahead(
    run,
    [withAlternative],
    [future('刷出核心', ['夕']), future('没刷出核心', [])],
  );
  const waiting = result.options.find((option) => option.first === null);
  assert.equal(result.preferred.first, '仇白');
  assert.ok(result.preferred.outcomes[0].roster < waiting.outcomes[0].roster);
  assert.ok(result.preferred.outcomes[1].roster > waiting.outcomes[1].roster);
});

test('unknown prices, absent scenarios and short remaining games are not simulated', () => {
  const scenarios = [future('假设牌面', ['夕'])];
  assert.equal(
    compareFormationLookahead({...run, shop: ['黍']}, [plan], scenarios),
    null,
  );
  assert.equal(
    compareFormationLookahead({...run, round: 15}, [plan], scenarios),
    null,
  );
  assert.equal(compareFormationLookahead(run, [plan], []), null);
});
