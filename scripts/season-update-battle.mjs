export const battleTemplateFile =
  'zh_CN/gamedata/battle/buff_template_data.json';

/** 遍历实际引用，包括黑板的 valueStr、嵌套动作与字典键；对整词匹配，避免误收干员通用技能。 */
function visitReferences(value, visit) {
  if (typeof value === 'string') {
    visit(value);
  } else if (Array.isArray(value)) {
    for (const item of value) visitReferences(item, visit);
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      visit(key);
      visitReferences(item, visit);
    }
  }
}

/**
 * 从国服公共模板字典选出指定活动拥有的模板和该活动快照引用的模板，保留原始动作供审阅。
 * 跨季沿用的卫戍模板可能由客户端动态选择同名 [派生] 分支；非卫戍模板只跟随确切引用。
 * extraKeys 是更新记录已核实的额外模板键，按原表是否存在分别取数，以支持新增和移除。
 * 循环引用通过已选集合终止。返回以真实 templateKey 索引的字典。
 */
export function extractBattleTemplates(
  activity,
  snapshot,
  templates,
  extraKeys = [],
) {
  if (
    !templates ||
    Array.isArray(templates) ||
    typeof templates !== 'object' ||
    !Object.keys(templates).length
  )
    throw new Error('国服公共战斗模板表缺失或格式无效');
  const scope = activity.toLowerCase() + '_';
  const selected = new Set(
    extraKeys.filter((key) => Object.hasOwn(templates, key)),
  );
  const families = new Map();
  // 固定池已实际选用的技能可带入卫戍。仅收录该技能完整编号对应的模板族；
  // 例如 skchr_svash2_3 对应 svash2_s_3 和其分支，不含同干员其他技能或所有自选干员。
  const skills = new Set();
  for (const {skillId} of snapshot.operators ?? []) {
    const match = /^skchr_([a-z0-9]+)_(\d+)$/i.exec(skillId ?? '');
    if (match) {
      skills.add(`${match[1]}_s_${match[2]}`);
      skills.add(`${match[1]}_s${match[2]}`);
    }
  }
  for (const key of Object.keys(templates)) {
    if (key.startsWith(scope)) selected.add(key);
    const skill = /^([a-z0-9]+_s_?\d+)(?:$|\[|_)/i.exec(key);
    if (skill && skills.has(skill[1])) selected.add(key);
    if (/^act\d+v?autochess_/i.test(key)) {
      const family = key.split('[')[0];
      if (!families.has(family)) families.set(family, []);
      families.get(family).push(key);
    }
  }
  function include(ref) {
    if (Object.hasOwn(templates, ref)) selected.add(ref);
    for (const key of families.get(ref.split('[')[0]) ?? []) selected.add(key);
  }
  // 旧报告里已投影的模板属于上次的范围，重新取数时只从活动数据和本次指定键出发。
  for (const [section, rows] of Object.entries(snapshot)) {
    if (section === 'battleTemplates') continue;
    include(section);
    visitReferences(rows, include);
  }
  for (const key of selected) {
    if (templates[key]?.templateKey !== key || !templates[key].eventToActions)
      throw new Error('战斗模板内容无法核实：' + key);
    visitReferences(templates[key], include);
  }
  return Object.fromEntries(
    [...selected].sort().map((key) => [key, templates[key]]),
  );
}
