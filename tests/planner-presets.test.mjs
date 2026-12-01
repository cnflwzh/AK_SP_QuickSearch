import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILD_NAMES, OPERATOR, OPERATORS, PLAN_OPERATOR, buildByName } from '../data/index.ts';
import {activePlanOps} from '../src/lib/plans/activeRoster.ts';
import {
  banReplace,
  builtinPlan,
  covenantStats,
  equipNotes,
  isBanned,
  loadPlans,
  newSlot,
  planCost,
  samePlan,
  savePlans,
  MAX_NOTE,
} from '../src/lib/plans/index.ts';

test('every built-in build converts to an editable plan', () => {
  for (const name of BUILD_NAMES) {
    const plan = builtinPlan(name);
    const build = buildByName(name);
    assert.equal(plan.base, name);
    assert.deepEqual(plan.ops.map(o => o.name), build.lineup);
    for (const slot of plan.ops) assert.ok(Object.hasOwn(PLAN_OPERATOR, slot.name));
    assert.deepEqual(plan.ops.filter(slot => slot.core).map(slot => slot.name), build.lineup.filter(name => build.carries?.includes(name)));
    for (const slot of plan.ops) assert.deepEqual(slot.alt, build.alternatives?.[slot.name] ?? []);
    assert.ok(plan.note.length <= MAX_NOTE);
    assert.ok(samePlan(plan, builtinPlan(name)));
    assert.ok(!samePlan(plan, { ...plan, note: plan.note + '!' }));
  }
});

test('banned covenant members are replaced without bringing banned operators back', () => {
  for (const name of BUILD_NAMES) {
    const ops = builtinPlan(name).ops;
    const covenants = [...new Set(activePlanOps(ops).flatMap(o => OPERATOR[o.name].covenants))];
    for (const banned of covenants) {
      const bans = new Set([banned]);
      const result = banReplace(ops, [banned]);
      assert.deepEqual(result.removed, ops.filter(o => isBanned(o.name, bans)).map(o => o.name));
      assert.ok(result.ops.length <= ops.length);
      assert.equal(new Set(result.ops.map(o => o.name)).size, result.ops.length, 'no duplicates');
      for (const slot of result.ops) {
        assert.ok(!isBanned(slot.name, bans), `${name}: ${slot.name} carries ${banned}`);
        assert.ok(slot.alt.every(a => !isBanned(a, bans)));
      }
      assert.ok(!result.lost.includes(banned));
      for (const pick of result.picks) assert.ok(!pick.alts.includes(pick.name));
    }
  }
});

test('离池主力的备选、配装与精锐状态保留在存档，局内只计算有效席位', () => {
  const [main, alt] = OPERATORS;
  const retired = Object.keys(PLAN_OPERATOR).find((name) => !Object.hasOwn(OPERATOR, name)) ?? '已离池测试干员';
  const formation = [
    {...newSlot(main.name), alt: [retired, alt.name]},
    {...newSlot(retired), elite: true, core: true, eq: ['变形同构体', '坚守盾牌'], alt: [alt.name]},
  ];
  const original = structuredClone(formation);
  const expected = [{...newSlot(main.name), alt: [alt.name]}];
  assert.deepEqual(activePlanOps(formation), expected);
  assert.deepEqual(covenantStats(formation), covenantStats(expected));
  assert.deepEqual(covenantStats([], {}, formation), covenantStats([], {}, expected));
  assert.deepEqual(planCost(formation), planCost(expected));
  assert.deepEqual(equipNotes(formation), equipNotes(expected));
  assert.deepEqual(banReplace(formation, []).ops, expected);
  assert.deepEqual(formation, original);
});

test('core flags survive local saves and legacy preset normalization', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  } });
  try {
    const preset = builtinPlan('维多利亚');
    const legacy = structuredClone(preset);
    legacy.ops.forEach(slot => { delete slot.core; });
    assert.ok(savePlans([legacy]));
    assert.deepEqual(loadPlans()[0].ops, preset.ops, 'existing preset keeps its core operators');
    const edited = structuredClone(preset);
    edited.ops.forEach(slot => { slot.core = false; });
    assert.ok(!samePlan(edited, preset), 'unmarking cores counts as an edit');
    assert.ok(savePlans([edited]));
    assert.ok(loadPlans()[0].ops.every(slot => !slot.core), 'explicitly removed cores stay removed');
    delete edited.base;
    edited.ops[0].core = true;
    assert.ok(savePlans([edited]));
    assert.deepEqual(loadPlans()[0].ops, edited.ops, 'custom plan keeps selected cores');
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  }
});
