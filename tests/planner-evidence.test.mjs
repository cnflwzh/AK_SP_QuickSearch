import test from 'node:test';
import assert from 'node:assert/strict';
import {covenantStats} from '../src/lib/plans/covenants.ts';
import {fieldCombatCoverage} from '../src/lib/plans/diagnostics.ts';
import {newSlot} from '../src/lib/plans/model.ts';
import {
  alternateSuggestions,
  banReplace,
  isBanned,
  suggestions,
} from '../src/lib/recommendation/planning.ts';
import {matchGuides} from '../src/lib/recommendation/plannerEvidence.ts';

test('只有实际满足人数要求时才提示补治疗，已覆盖的职能不重复提示', () => {
  const reasons = (...names) =>
    suggestions(names.map(newSlot), Infinity).find(({op}) => op.name === '余')
      .reasons;
  assert.ok(!reasons('拜松', '截云').includes('补治疗'));
  assert.ok(reasons('拜松', '截云', '角峰').includes('补治疗'));
  assert.ok(!reasons('拜松', '截云', '夏栎').includes('补治疗'));
});

test('同位替换保住唯一治疗，自动和手选换人都遵守本局禁池', () => {
  const field = ['夏栎', '灰喉', '角峰'].map(newSlot);
  const bans = new Set(['精准', '助力']);
  const context = {bannedCovenants: bans};
  const options = alternateSuggestions(
    field[0],
    field,
    Infinity,
    {},
    undefined,
    context,
  );
  assert.ok(options[0].reasons.includes('保治疗'));
  const fills = suggestions(field, Infinity, {}, undefined, context);
  assert.ok(fills.length > 0);
  for (const {op} of [...options, ...fills]) {
    assert.ok(!isBanned(op.name, bans));
    assert.ok(!field.some((slot) => slot.name === op.name));
  }
  const result = banReplace(field, [...bans], {灰喉: '夏栎'});
  const roles = fieldCombatCoverage(
    result.ops,
    covenantStats(result.ops, {}, [], bans),
  ).roles;
  assert.equal(result.picks.length, 2);
  assert.ok(roles.has('治疗') && roles.has('对空') && roles.has('阻挡'));
  for (const {name, alts} of result.picks) {
    assert.ok([name, ...alts].every((op) => !isBanned(op, bans)));
  }
});

test('公开资料留出时搭档与同位备选一起移除，禁用配合不能单独加分', () => {
  const guides = [
    {
      name: '示例',
      lineup: ['仇白', '截云', '风絮', '华法琳'],
      alternatives: {截云: ['拜松']},
      pairings: [{members: ['华法琳', '仇白'], covenant: '灵巧'}],
    },
  ];
  const anchors = ['仇白', '风絮'].map(newSlot);
  const match = matchGuides(anchors, new Set(), {references: guides});
  assert.equal(match('拜松', '截云').reason, '攻略备选');
  assert.equal(match('拜松', '仇白').reason, '同盟约');
  assert.ok(match('拜松', '截云').score > match('拜松', '仇白').score);
  const heldOut = matchGuides(anchors, new Set(), {references: []});
  assert.equal(heldOut('拜松', '截云').score, 0);
  assert.equal(heldOut('华法琳').score, 0);
  const alone = [anchors[0]];
  const partner = (bans) =>
    matchGuides(alone, new Set(bans), {references: guides})('华法琳');
  assert.ok(partner([]).score > 0);
  assert.equal(partner(['灵巧']).score, 0);
});

test('同一阻挡缺口的候选不会挤掉所有其他补位方向', () => {
  const field = ['蓝毒', '深靛', '瑰盐', '旅骨', '温蒂', '流明', '莎草'].map(
    newSlot,
  );
  const results = suggestions(field, 8, {}, undefined, {references: []});
  assert.ok(results.some((item) => item.reasons.includes('补阻挡')));
  assert.ok(results.some((item) => !item.reasons.includes('补阻挡')));
});
