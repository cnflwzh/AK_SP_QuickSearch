import {fingerprint} from './season-update-extract.mjs';

/** Build an exact, compact boss-health table from this activity's mode IDs, battle roster and HP overrides. */
export function extractLeaderHealth(snapshot) {
  const bosses = Object.values(snapshot.bosses ?? {});
  if (!bosses.length) return null;
  const modes = {multi: [], single: []};
  const battles = new Map();
  const rules = snapshot.rules;
  for (const boss of bosses) {
    for (const modeId of Object.keys(boss.config.bloodDataDict)) {
      if (!Object.hasOwn(rules.modeDataDict, modeId))
        throw new Error('领袖生命引用未登记的模式：' + modeId);
    }
  }
  for (const mode of Object.values(rules.modeDataDict).sort(
    (a, b) => a.sortId - b.sortId,
  )) {
    if (
      !bosses.some((boss) =>
        Object.hasOwn(boss.config.bloodDataDict, mode.modeId),
      )
    )
      continue;
    const group = {MULTI: 'multi', SINGLE: 'single'}[mode.modeType];
    if (!group)
      throw new Error('领袖生命表遇到未识别的作战模式：' + mode.modeId);
    const rounds = rules.battleDataDict[mode.modeId];
    if (!rounds) throw new Error('领袖生命表缺少模式关卡：' + mode.modeId);
    battles.set(
      mode.modeId,
      new Set(
        Object.values(rounds)
          .flat()
          .map((variant) => variant.bossId),
      ),
    );
    modes[group].push({id: mode.modeId, label: mode.name});
  }
  const slots = [...modes.multi, ...modes.single];
  function health(boss) {
    return slots.map(({id}) => {
      if (!battles.get(id).has(boss.config.bossId)) return null;
      const value = boss.config.bloodDataDict[id];
      if (!Number.isSafeInteger(value) || value <= 0)
        throw new Error(boss.config.bossId + ' 缺少可核实的领袖生命：' + id);
      return value;
    });
  }
  const leaders = {};
  const normal = bosses.filter((boss) => !boss.config.isHidingBoss);
  for (const boss of normal)
    leaders[boss.identity.enemyId] = {normal: health(boss)};
  for (const boss of bosses.filter((item) => item.config.isHidingBoss)) {
    // 部分核心与普通形态共用图鉴 ID，部分有独立图鉴 ID；游戏名称在本赛季内配对。
    const candidates = normal.filter((item) => item.name === boss.name);
    if (
      candidates.length !== 1 ||
      leaders[candidates[0].identity.enemyId].hidden
    )
      throw new Error('请核实隐秘核心的普通形态归属：' + boss.name);
    leaders[candidates[0].identity.enemyId].hidden = health(boss);
  }
  return {modes, leaders};
}

/** Require the searchable revision to expose the exact mode table and all corresponding leader cards. */
export function validateLeaderHealth(update, report, comparison) {
  const expected = extractLeaderHealth(report.snapshot);
  if (!expected) return;
  const season = comparison.to;
  if (
    !season.leaderHealth ||
    fingerprint(season.leaderHealth) !== fingerprint(expected)
  )
    throw new Error(
      update.id +
        ' 的正式领袖生命与实装的模式、形态或数值不符。请使用候选包的 leader-health.json。',
    );
  const leaders = new Map(season.leaders.map((leader) => [leader.id, leader]));
  for (const [id, values] of Object.entries(expected.leaders)) {
    const leader = leaders.get(id);
    if (!leader) throw new Error(update.id + ' 缺少可查询的领袖：' + id);
    for (const [index, label] of season.rules.modes.entries()) {
      const slot = expected.modes.multi.findIndex(
        (mode) => mode.label === label || mode.label === label + '模拟',
      );
      if (slot < 0) continue;
      const hidden = index > 0 ? leader.hiddenCore?.[index - 1] : null;
      if (
        values.normal[slot] !== leader.hp[index] ||
        (values.hidden?.[slot] ?? null) !== (hidden ?? null)
      )
        throw new Error(leader.name + ' 的速查与差异页生命不一致：' + label);
    }
  }
}
