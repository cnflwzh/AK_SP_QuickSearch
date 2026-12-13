/** 公开攻略 → 带来源的弱标签与规则模拟。不使用存档、Box、战绩或推荐结果作为标签。 */
import {writeFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import {
  BANNABLE_COVENANTS,
  OPERATOR,
  OPERATORS,
  SEASON_META,
} from '../data/index.ts';
import {covenantStats} from '../src/lib/plans/covenants.ts';
import {fieldCombatCoverage} from '../src/lib/plans/diagnostics.ts';
import {MAX_OPS, newSlot} from '../src/lib/plans/model.ts';
import {
  fetchSklandGuide,
  guideCandidates,
  isCurrentGuideSeason,
  sklandIdFromText,
  sklandUrl,
} from '../src/lib/plans/skland.ts';
import {
  alternatesFor,
  banReplace,
  isBanned,
  suggestions,
} from '../src/lib/recommendation/planning.ts';
import {plannerGuides} from '../src/lib/recommendation/plannerEvidence.ts';

const {values} = parseArgs({
  options: {
    guide: {type: 'string', multiple: true, default: []},
    out: {type: 'string'},
    evaluate: {type: 'boolean'},
  },
});

// 仅在显式传入公开链接时取数。复用官方详情解析，不保留作者、标题、正文和历史快照。
async function publicGuides(links) {
  const guides = [];
  for (const link of new Set(links)) {
    const id = sklandIdFromText(link);
    if (!id) throw new Error('请用 --guide 传入森空岛公开攻略详情链接');
    const detail = await fetchSklandGuide(id, AbortSignal.timeout(20000));
    if (!isCurrentGuideSeason(detail))
      throw new Error('攻略与当前赛季或规则版本不符');
    const lineup = guideCandidates(detail).map((slot) => slot.name);
    if (lineup.length !== detail.formation.operators.length)
      throw new Error('成型名单含重复或未收录干员');
    guides.push({name: sklandUrl(id), lineup});
  }
  return guides;
}

function uniqueGuides(input) {
  const seen = new Set();
  return input.filter(({name, lineup}) => {
    if (
      lineup.length < 2 ||
      lineup.length > MAX_OPS ||
      new Set(lineup).size !== lineup.length ||
      lineup.some((op) => !Object.hasOwn(OPERATOR, op))
    )
      throw new Error('无效的固定池名单 ' + name);
    const key = JSON.stringify([...lineup].sort());
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// 同主轴、或至少一半成员重合的攻略连通分组，同源变体必须同时留出。
function groupGuides(guides) {
  const groups = [];
  const core = (guide) =>
    covenantStats(guide.lineup.map(newSlot))
      .filter((stat) => stat.core && stat.active)
      .sort((a, b) => b.members.length - a.members.length)[0]?.name;
  const axes = new Map(guides.map((guide) => [guide, core(guide)]));
  function related(a, b) {
    if (axes.get(a) && axes.get(a) === axes.get(b)) return true;
    const common = a.lineup.filter((name) => b.lineup.includes(name)).length;
    return common * 2 >= Math.min(a.lineup.length, b.lineup.length);
  }
  for (const guide of guides) {
    const joined = [guide];
    for (let i = groups.length - 1; i >= 0; i--) {
      if (groups[i].some((other) => related(guide, other))) {
        joined.push(...groups.splice(i, 1)[0]);
      }
    }
    groups.push(joined);
  }
  return groups;
}

// 标签只来自实际规则。禁掉的盟约无法保留，忽略它本身，但仍希望找回它曾承担的职能。
function goals(ops, bans = new Set()) {
  const stats = covenantStats(ops);
  const active = stats.filter((stat) => stat.active && !bans.has(stat.name));
  return {
    roles: [...fieldCombatCoverage(ops, stats).roles],
    active: active.map((stat) => stat.name),
    bonus: active.filter((stat) => stat.bonusActive).map((stat) => stat.name),
  };
}

function losses(target, ops, bans = new Set()) {
  const stats = covenantStats(ops, {}, [], bans);
  const covered = fieldCombatCoverage(ops, stats).roles;
  return {
    roles: target.roles.filter((role) => !covered.has(role)),
    active: target.active.filter(
      (name) => !stats.some((s) => s.name === name && s.active),
    ),
    bonus: target.bonus.filter(
      (name) => !stats.some((s) => s.name === name && s.bonusActive),
    ),
  };
}

function* samples(guide, group) {
  const {name, lineup, alternatives} = guide;
  const source = {
    season: SEASON_META.id,
    version: SEASON_META.ruleVersion,
    source: name,
    group,
  };
  const original = lineup.map(newSlot);
  const target = goals(original);
  const pool = OPERATORS.filter((op) => !lineup.includes(op.name));
  for (const removed of lineup) {
    const field = lineup.filter((op) => op !== removed);
    yield {...source, task: 'fill', field, positives: [removed]};
    const kept = field.map(newSlot);
    const positives = (alternatives?.[removed] ?? []).filter((alt) =>
      pool.some((op) => op.name === alt),
    );
    // 穷举每个合法同位替换，记录变化本身。未被攻略点名的候选不贴负例标签。
    const outcomes = pool.map(({name}) => ({
      name,
      lost: losses(target, [...kept, newSlot(name)]),
    }));
    yield {
      ...source,
      task: 'alternate',
      field,
      removed,
      positives,
      target,
      outcomes,
    };
  }
  for (const ban of BANNABLE_COVENANTS) {
    const bans = new Set([ban]);
    const removed = lineup.filter((op) => isBanned(op, bans));
    if (!removed.length) continue;
    yield {
      ...source,
      task: 'ban',
      field: lineup,
      bans: [ban],
      removed,
      target: goals(original, bans),
    };
  }
}

const guides = uniqueGuides([
  ...plannerGuides,
  ...(await publicGuides(values.guide)),
]);
const groups = groupGuides(guides);
const rows = groups.flatMap((group, i) =>
  group.flatMap((guide) => [...samples(guide, i)]),
);
const byTask = (task) => rows.filter((row) => row.task === task);
const swaps = byTask('alternate');
console.log(
  JSON.stringify({
    version: SEASON_META.ruleVersion,
    guides: guides.length,
    groups: groups.length,
    fill: byTask('fill').length,
    alternate: swaps.length,
    annotatedSlots: swaps.filter((row) => row.positives.length).length,
    annotatedAlternatives: swaps.reduce(
      (sum, row) => sum + row.positives.length,
      0,
    ),
    simulatedSwaps: swaps.reduce((sum, row) => sum + row.outcomes.length, 0),
    ban: byTask('ban').length,
  }),
);
if (values.out)
  await writeFile(
    values.out,
    rows.map((row) => JSON.stringify(row) + '\n').join(''),
  );

function recordHits(metric, names, positives) {
  if (!positives.length) return;
  metric.count++;
  for (const k of [1, 3, 8]) {
    if (names.slice(0, k).some((name) => positives.includes(name)))
      metric['top' + k]++;
  }
}

function recordPreservation(metric, lost) {
  metric.count++;
  for (const key of ['roles', 'active', 'bonus']) {
    if (!lost[key].length) metric[key]++;
  }
  if (!lost.roles.length && !lost.active.length && !lost.bonus.length)
    metric.all++;
}

// 不传原攻略的核心标记、备选、装备与 Box，分组留出的攻略也不可参与目标推断。
function evaluate(mode, holdout) {
  const hits = () => ({count: 0, top1: 0, top3: 0, top8: 0});
  const preserved = () => ({count: 0, roles: 0, active: 0, bonus: 0, all: 0});
  const fill = hits(),
    alternate = hits(),
    swap = preserved(),
    ban = preserved();
  const contexts = groups.map((group) => ({
    mode,
    references: holdout
      ? guides.filter((guide) => !group.includes(guide))
      : guides,
  }));
  for (const row of rows) {
    const context = contexts[row.group];
    const field = row.field.map(newSlot);
    if (row.task === 'fill') {
      const names = suggestions(field, 8, {}, undefined, context).map(
        ({op}) => op.name,
      );
      recordHits(fill, names, row.positives);
    } else if (row.task === 'alternate') {
      const slot = newSlot(row.removed);
      const names = alternatesFor(
        slot,
        [...field, slot],
        8,
        {},
        undefined,
        context,
      ).map((op) => op.name);
      recordHits(alternate, names, row.positives);
      const first = row.outcomes.find((item) => item.name === names[0]);
      if (!first) throw new Error('未找到合法的同位推荐 ' + row.removed);
      recordPreservation(swap, first.lost);
    } else {
      const bans = new Set(row.bans);
      const {ops} = banReplace(field, row.bans, {}, {}, undefined, context);
      if (
        ops.length !== field.length ||
        new Set(ops.map((s) => s.name)).size !== ops.length ||
        ops.some((slot) => isBanned(slot.name, bans))
      )
        throw new Error('禁池场景出现缺位、重复或禁用干员 ' + row.source);
      recordPreservation(ban, losses(row.target, ops, bans));
    }
  }
  console.log(JSON.stringify({mode, holdout, fill, alternate, swap, ban}));
}

if (values.evaluate) {
  for (const holdout of [true, false]) {
    for (const mode of ['covenants', 'balanced']) evaluate(mode, holdout);
  }
}
