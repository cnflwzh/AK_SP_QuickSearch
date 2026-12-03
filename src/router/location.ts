import type {LocationQuery, LocationQueryRaw} from 'vue-router';
import {
  ADDITIONAL_OPERATORS,
  COMBAT_ROLE_IDS,
  LEADERS,
  LEADER_BATTLEFIELDS,
  NUMBER_TOOLS,
  OPERATOR_TYPE_IDS,
  STRATEGY_CATEGORY_IDS,
} from '../../data/index.ts';
import {COVENANT_TAGS} from '../lib/season/covenantOverview.ts';
import {covenantId, covenantName, detailFromId} from './entities.ts';
import {PAGE_PATHS} from './paths.ts';
export {PAGE_PATHS};

/** The short keys are retained for existing card data attributes and swipe order. */
export const TAB_IDS = [
  'fx',
  'bd',
  'cv',
  'op',
  'eq',
  'st',
  'ld',
  'nu',
  'se',
] as const;
export type TabId = (typeof TAB_IDS)[number];
export const PAGE_LABELS: Record<TabId, string> = {
  fx: '速览',
  bd: '流派',
  cv: '盟约详情',
  op: '干员',
  eq: '装备',
  st: '策略',
  ld: '敌人',
  nu: '小工具',
  se: '设置',
};
export const DIFFICULTIES = [
  'standard',
  'danger',
  'desperate',
  'ultimate',
] as const;
export const TRIGGER_IDS: Readonly<Record<string, string>> = {
  rest: '进入休整期',
  acquire: '获得时',
  refresh: '刷新时',
  sell: '售出时',
  ready: '休整期结束',
  start: '战斗开始',
  battle: '战斗中',
  end: '战斗结束',
};
export const TYPE_IDS = OPERATOR_TYPE_IDS;
export const ROLE_IDS: Readonly<Record<string, string>> = COMBAT_ROLE_IDS;
export const CATEGORY_IDS = STRATEGY_CATEGORY_IDS;
export const OVERVIEW_LAYERS = [0, 30, 60, 100] as const;

/** Repeated URL parameters are interpreted consistently by taking the first value. */
export function queryText(
  query: LocationQuery | LocationQueryRaw,
  key: string,
): string {
  const value = query[key];
  return String((Array.isArray(value) ? value[0] : value) ?? '');
}

function boundedRouteText(text: string, limit: number): string {
  // 沿用 URL 字段的 UTF-16 长度上限。u 模式只移除孤立码元，包括截断留下的半个字符。
  return text.slice(0, limit).replace(/\p{Surrogate}/gu, '');
}

/** 将搜索输入限制在指定码元数内，并去除截断后露出的首尾空白，可直接用于路由查询。 */
export function boundedSearchText(text: string, limit = 200): string {
  return boundedRouteText(text.trimStart(), limit).trim();
}
/** 自选与替补详情在名单内展示，avatar 是赛季数据中稳定的干员标识。 */
export function rosterLocation(avatar: string) {
  return {path: PAGE_PATHS.op, query: {roster: avatar}};
}

/** 生成敌人分类的列表链接，搜索结果与对局速查共用同一入口。 */
export function enemyListLocation(kind: 'bounty' | 'normal') {
  return {path: PAGE_PATHS.ld, query: {kind}};
}

/** 按公开头像 ID 解析名单目标；空值或过期链接返回 undefined。 */
export function rosterOperator(avatar: string) {
  if (avatar) return ADDITIONAL_OPERATORS.find((op) => op.avatar === avatar);
}

export function boundedInteger(
  value: string,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!value.trim() || !Number.isFinite(Number(value))) return fallback;
  return Math.max(min, Math.min(max, Math.round(Number(value))));
}
export function idForLabel(
  labels: Readonly<Record<string, string>>,
  label: string,
): string {
  return Object.entries(labels).find(([, value]) => value === label)?.[0] ?? '';
}

/** Normalizes external input and omits defaults. This pure codec has no browser/storage side effects. */
export function normalizeQuery(
  tab: TabId,
  query: LocationQueryRaw,
  entityId = '',
  editing = false,
): LocationQueryRaw {
  const normalized: LocationQueryRaw = {};
  const read = (key: string) => queryText(query, key);
  const keep = (key: string, values: readonly string[]) => {
    if (values.includes(read(key))) normalized[key] = read(key);
  };
  const tier = () => {
    const value = boundedInteger(read('tier'), 0, 0, 6);
    if (value) normalized.tier = String(value);
  };
  const covenant = () => {
    const name = covenantName(read('covenant'));
    if (name) normalized.covenant = covenantId(name);
  };
  if (tab === 'fx') {
    keep('group', ['core', 'addon']);
    keep(
      'tag',
      COVENANT_TAGS.map(({id}) => id),
    );
    keep('layers', OVERVIEW_LAYERS.slice(1).map(String));
    keep('run', ['1']);
  }
  if (tab === 'op') {
    const target = rosterOperator(read('roster'));
    if (target) normalized.roster = target.avatar;
    tier();
    covenant();
    keep('trigger', Object.keys(TRIGGER_IDS));
    keep('type', Object.keys(TYPE_IDS));
    keep('role', Object.keys(ROLE_IDS));
    keep('elite', ['0', '1']);
  }
  if (tab === 'eq') {
    if (read('group') === 'combo') normalized.group = 'combo';
    else tier();
  }
  if (tab === 'st') keep('category', CATEGORY_IDS.slice(1));
  if (tab === 'ld') {
    if (!entityId) keep('kind', ['bounty', 'normal']);
    keep(
      'difficulty',
      DIFFICULTIES.filter((value) => value !== 'danger'),
    );
  }
  if (tab === 'ld' && entityId) {
    const leader = LEADERS.find((item) => item.id === entityId);
    if (leader?.hiddenStage) keep('round', ['hidden']);
    keep('view', ['routes']);
    keep(
      'map',
      LEADER_BATTLEFIELDS.map((map) => map.id).filter((id) => id !== '01'),
    );
    keep('side', ['all', 'right']);
    const layout =
      read('round') === 'hidden'
        ? (leader?.hiddenLayout ?? leader?.layout)
        : leader?.layout;
    keep('skill', layout?.zones.slice(1).map((zone) => zone.label) ?? []);
  }
  if (tab === 'nu') {
    // 路由只标识工具子页；计算输入和本局记录由工具维护，不进入导航历史。
    keep(
      'tool',
      NUMBER_TOOLS.map((tool) => tool.id).filter(
        (id) => id !== 'match-reference',
      ),
    );
  }
  if (tab === 'bd') {
    keep(
      'panel',
      editing
        ? ['share', 'compare', 'import', 'backup', 'closed']
        : ['share', 'import', 'backup', 'closed'],
    );
    if (editing) {
      const compare = boundedRouteText(read('compare'), 100);
      if (compare) normalized.compare = compare;
      const poolTier = boundedInteger(read('poolTier'), 0, 0, 6);
      if (poolTier) normalized.poolTier = String(poolTier);
      if (covenantName(read('poolCovenant')))
        normalized.poolCovenant = read('poolCovenant');
      const poolQuery = boundedSearchText(read('poolQuery'), 100);
      if (poolQuery) normalized.poolQuery = poolQuery;
      keep('strategyCategory', CATEGORY_IDS.slice(1));
    }
  }
  const q = boundedSearchText(read('q'));
  if (q) normalized.q = q;
  if (detailFromId(read('card'))) normalized.card = read('card');
  return normalized;
}

export function sameQuery(
  left: LocationQueryRaw,
  right: LocationQueryRaw,
): boolean {
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => left[key] === right[key])
  );
}
