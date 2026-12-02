import assert from 'node:assert/strict';
import test from 'node:test';
import {EQUIP, EQUIPMENT_COMBOS} from '../data/index.ts';
import {
  SEASON_CRAFT_MATERIALS,
  analyzeCraftMaterials,
  craftStatusByEquipment,
} from '../src/lib/numbers/equipmentCraft.ts';

test('season material choices cover every recipe and produce its result when selected', () => {
  const materials = new Set(EQUIPMENT_COMBOS.flatMap(([a, b]) => [a, b]));
  assert.deepEqual(SEASON_CRAFT_MATERIALS, [...materials]);
  for (const name of materials) assert.ok(Object.hasOwn(EQUIP, name));

  const analysis = analyzeCraftMaterials(materials);
  assert.deepEqual(analysis.selectedMaterials, materials);
  assert.deepEqual(
    analysis.ready,
    EQUIPMENT_COMBOS.map((recipe) => ({recipe, result: recipe[2], missing: []})),
  );
  assert.deepEqual(analysis.oneMissing, []);
});

test('only distinct recipe inputs count and each matched recipe reports the correct missing side', () => {
  const combos = [
    ['A', 'B', 'R1'],
    ['A', 'C', 'R2'],
    ['D', 'B', 'R3'],
    ['C', 'D', 'R4'],
  ];
  const selected = ['B', 'unknown', 'A', 'A', 'R4'];
  const analysis = analyzeCraftMaterials(selected.values(), combos);
  assert.deepEqual(analysis.selectedMaterials, new Set(['A', 'B']));
  assert.deepEqual(analysis.ready, [{recipe: combos[0], result: 'R1', missing: []}]);
  assert.deepEqual(analysis.oneMissing, [
    {recipe: combos[1], result: 'R2', have: 'A', missing: 'C'},
    {recipe: combos[2], result: 'R3', have: 'B', missing: 'D'},
  ]);
});

test('cleared or unrelated selection has no matches and same-name pairs only need one selected kind', () => {
  const pair = ['A', 'A', 'R'];
  for (const selected of [[], ['R', 'unknown']]) {
    const analysis = analyzeCraftMaterials(selected, [pair]);
    assert.deepEqual(analysis, {selectedMaterials: new Set(), ready: [], oneMissing: []});
    assert.equal(craftStatusByEquipment(analysis).size, 0);
  }
  const analysis = analyzeCraftMaterials(['A'], [pair]);
  assert.deepEqual(analysis.ready, [{recipe: pair, result: 'R', missing: []}]);
  assert.deepEqual(analysis.oneMissing, []);
});

test('equipment lookup prefers ready products, then partial products, then selected materials', () => {
  const combos = [
    ['A', 'X', 'P'],
    ['A', 'B', 'P'],
    ['B', 'Y', 'Q'],
    ['P', 'Q', 'R'],
  ];
  const analysis = analyzeCraftMaterials(['A', 'B', 'P', 'Q'], combos);
  assert.deepEqual(craftStatusByEquipment(analysis), new Map([
    ['P', {kind: 'ready'}],
    ['Q', {kind: 'oneMissing', missing: 'Y'}],
    ['R', {kind: 'ready'}],
    ['A', {kind: 'material'}],
    ['B', {kind: 'material'}],
  ]));
});
