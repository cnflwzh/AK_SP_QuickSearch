import {
  ADDITIONAL_OPERATORS,
  ALL_COVENANTS,
  BOUNTIES,
  ENEMY_GLOSSARY,
  EQUIPMENT,
  LEADERS,
  OPERATORS,
  STRATEGIES,
  TIER_LABELS,
  TRAINING,
  operatorRolesAtElite,
  operatorSkillProfile,
  rolesForTraining,
  type Bounty,
  type Equipment,
  type Leader,
  type Operator,
  type TrainingType,
  type Strategy,
} from '../../data/index.ts';
import {leaderGlossaryTerms} from '../lib/leaders/leader.ts';
import {searchGlossary} from '../lib/glossary.ts';
import {nameScore, normalize} from '../lib/ui/match.ts';
import type {Plan} from '../lib/plans/model.ts';

const leaderTermCache = new WeakMap<Leader, readonly string[]>();

/** 返回 Boss 关联的全部可拼音匹配词条（技能名、专属单位/机制、随行敌人、相关词典名词）。 */
export function leaderSearchTerms(leader: Leader): readonly string[] {
  const cached = leaderTermCache.get(leader);
  if (cached) return cached;
  const terms = new Set<string>();
  for (const a of [...leader.abilities, ...leader.hiddenAbilities]) {
    if (a.skill) terms.add(a.skill);
  }
  for (const t of leader.terms ?? []) terms.add(t.term);
  for (const e of [
    ...leader.stage.escorts,
    ...(leader.hiddenStage?.escorts ?? []),
  ]) {
    terms.add(e.name);
  }
  for (const g of leaderGlossaryTerms(leader, ENEMY_GLOSSARY)) {
    terms.add(g.term);
  }
  const list = [...terms];
  leaderTermCache.set(leader, list);
  return list;
}

/** Boss 文本检索正文（战前档案、专属词条、技能与对策）。 */
export function leaderSearchDescription(leader: Leader): string {
  return [
    leader.profile.attackMode,
    leader.profile.defense,
    leader.profile.targeting,
    leader.profile.blocking,
    leader.profile.summary,
    leader.profile.hiddenSummary ?? '',
    ...(leader.terms ?? []).map((t) => `${t.term}|${t.desc}`),
    ...leader.abilities.map((a) => (a.skill ?? '') + a.text),
    ...leader.hiddenAbilities.map((a) => (a.skill ?? '') + a.text),
    ...leader.counters.map((c) => c.tag + c.by + c.text),
    ...leader.stage.escorts.map((e) => e.name + (e.note ?? '')),
    ...(leader.hiddenStage?.escorts.map((e) => e.name + (e.note ?? '')) ?? []),
  ].join('|');
}

export type SearchQuickTarget = {
  kind:
    'op' | 'eq' | 'st' | 'cv' | 'bd' | 'ld' | 'training' | 'bounty' | 'roster';
  id: string;
};

interface SearchDocument {
  name: string;
  /** 内置流派改名后仍能用原名直达。 */
  alias?: string;
  terms?: readonly string[];
  /** 只作完整匹配，避免罗马数字「Ⅰ阶」也命中「Ⅲ阶」。 */
  exactTerms?: readonly string[];
  /** 由索引构造函数归一化正文，各字段用 | 分隔，避免跨字段拼接出假命中。 */
  body?: string;
}

function scoreTerm(
  doc: SearchDocument,
  text: string,
  scoreName: (name: string) => number,
): number {
  const direct = scoreName(doc.name);
  const alias = doc.alias ? scoreName(doc.alias) : 0;
  if (direct || alias) return Math.max(direct, alias);
  if (
    doc.exactTerms?.includes(text) ||
    doc.terms?.some((term) => scoreName(term) > 0)
  )
    return 1.25;
  return doc.body?.includes(text) ? 1 : 0;
}

function compileTerm(text: string) {
  // 同一次输入中的「乌萨斯」等关联词只比较一次，下一次输入可释放整个映射。
  const scores = new Map<string, number>();
  function scoreName(name: string): number {
    let score = scores.get(name);
    if (score === undefined) {
      score = nameScore(name, text);
      // 同一查询可能伴随用户反复编辑流派名称；限制单词缓存条目数。
      if (scores.size < 1024) scores.set(name, score);
    }
    return score;
  }
  return (doc: SearchDocument): number => scoreTerm(doc, text, scoreName);
}

/** 编译一次输入供各目录复用。先尝试连续名称与拼音，再对显式分隔的词做同一条目内的交集。 */
export function prepareSearchQuery(raw: string) {
  const parts = raw
    .split(/[\s,，、]+/u)
    .map(normalize)
    .filter(Boolean);
  const text = parts.join('');
  const phrase = compileTerm(text);
  const words = parts.length > 1 ? [...new Set(parts)].map(compileTerm) : [];
  return {
    text,
    score(doc: SearchDocument): number {
      if (!text) return 0;
      const whole = phrase(doc);
      if (whole === 3 || !words.length) return whole;
      let sum = 0;
      for (const word of words) {
        const score = word(doc);
        if (!score) return whole;
        sum += score;
      }
      // 无序词组可以跨名称、标签、正文；连续全名、全拼或首字母精确命中始终优先。
      return Math.max(whole, Math.min(2.75, sum / words.length));
    },
  };
}

type SearchQuery = ReturnType<typeof prepareSearchQuery>;

/** 静态赛季条目按对象缓存。可编辑方案每次从 Vue 的当前数据构建，不在此缓存。 */
function indexByItem<T extends object>(describe: (item: T) => SearchDocument) {
  const index = new WeakMap<T, SearchDocument>();
  return (item: T): SearchDocument => {
    let doc = index.get(item);
    if (!doc) {
      doc = describe(item);
      index.set(item, doc);
    }
    return doc;
  };
}

const chineseTierNumber = new Intl.NumberFormat('zh-Hans-u-nu-hanidec');

function tierSearchTerms(tier: number): string[] {
  const label = TIER_LABELS[tier];
  return [
    `${chineseTierNumber.format(tier)}阶`,
    ...(label ? [normalize(`${label}阶`)] : []),
  ];
}

function operatorDocument(op: Operator, elite: boolean): SearchDocument {
  const roles = elite ? (op.roles ?? []) : operatorRolesAtElite(op, false);
  const skillNames =
    operatorSkillProfile(op.name)
      ?.skills.map((s) => s.name)
      .join('|') ?? '';
  const traitBody = elite ? `${op.trait}|${op.elite}` : op.trait;
  return {
    name: op.name,
    terms: [...op.covenants, ...roles, op.type, `${op.tier}阶`],
    exactTerms: tierSearchTerms(op.tier),
    body: normalize(skillNames ? `${traitBody}|${skillNames}` : traitBody),
  };
}
const fullOperator = indexByItem((op: Operator) => operatorDocument(op, true));
const baseOperator = indexByItem((op: Operator) => operatorDocument(op, false));

function equipmentDocument(item: Equipment, advanced: boolean): SearchDocument {
  return {
    name: item.name,
    terms: [...(item.roles ?? []), item.covenant ?? '', `${item.tier}阶`],
    exactTerms: tierSearchTerms(item.tier),
    body: normalize(
      advanced ? `${item.effect}|${item.advanced ?? ''}` : item.effect,
    ),
  };
}
const fullEquipment = indexByItem((item: Equipment) =>
  equipmentDocument(item, true),
);
const baseEquipment = indexByItem((item: Equipment) =>
  equipmentDocument(item, false),
);

const glossaryNames = Object.keys(ENEMY_GLOSSARY).map((name) => ({
  name,
  key: normalize(name),
}));

function enemyDocument(
  name: string,
  terms: readonly string[],
  rawBody: string,
): SearchDocument {
  const body = normalize(rawBody);
  const related = new Set(terms);
  for (const term of glossaryNames) {
    if (body.includes(term.key)) related.add(term.name);
  }
  return {name, terms: [...related], body};
}

const bountyDocument = indexByItem((item: Bounty) =>
  enemyDocument(
    item.name,
    [
      item.when,
      item.mobility,
      item.range,
      item.damage,
      ...(item.tags ?? []),
      ...(item.roles ?? []),
    ],
    `${item.mechanics}|${item.counter}`,
  ),
);
const trainingDocument = indexByItem((item: TrainingType) =>
  enemyDocument(
    item.name,
    [
      ...item.tags,
      ...item.examples,
      ...(item.battleFactors ?? []).map(([enemy]) => enemy),
      ...rolesForTraining(item.name),
    ],
    `${item.desc}|${item.attackStyle}|${item.strategy}|${item.poolNote ?? ''}`,
  ),
);
const leaderDocument = indexByItem((item: Leader) => ({
  name: item.name,
  terms: leaderSearchTerms(item),
  body: normalize(leaderSearchDescription(item)),
}));
const strategyDocument = indexByItem((item: Strategy) => ({
  name: item.name,
  terms: [item.skill, item.category],
  body: normalize(item.effect),
}));

/** 按名称、词条、正文依次给悬赏敌人评分；仅供悬赏目录逐项调用。 */
export function bountyMatchScore(item: Bounty, query: string): number {
  return query
    ? scoreTerm(bountyDocument(item), query, (name) => nameScore(name, query))
    : 0;
}

/** 返回普通敌人在给定名称、机制或职能检索中的匹配度。 */
export function trainingMatchScore(item: TrainingType, query: string): number {
  return query
    ? scoreTerm(trainingDocument(item), query, (name) => nameScore(name, query))
    : 0;
}

/** 完整干员条目命中而初始特质和职能不足以满足查询时，展示精锐特质。 */
export function matchedOnlyElite(
  op: Operator,
  input: string | SearchQuery,
): boolean {
  const query = typeof input === 'string' ? prepareSearchQuery(input) : input;
  return !query.score(baseOperator(op)) && query.score(fullOperator(op)) > 0;
}

/** 仅装备的进阶效果能补足查询时返回 true。 */
export function matchedOnlyAdvanced(
  item: Equipment,
  rawQuery: string,
): boolean {
  if (!item.advanced) return false;
  const query = prepareSearchQuery(rawQuery);
  return (
    !query.score(baseEquipment(item)) && query.score(fullEquipment(item)) > 0
  );
}

function ranked<T>(
  items: readonly T[],
  describe: (item: T) => SearchDocument,
  query: SearchQuery,
  tieBreak?: (a: T, b: T) => number,
) {
  const hits: {item: T; score: number}[] = [];
  if (!query.text) return hits;
  for (const item of items) {
    const score = query.score(describe(item));
    if (score > 0) hits.push({item, score});
  }
  return hits.sort(
    (a, b) => b.score - a.score || tieBreak?.(a.item, b.item) || 0,
  );
}

type SearchBuild = {key: string} & (
  {name: string; plan?: Plan} | {name?: string; plan: Plan}
);
function buildDocument(build: SearchBuild): SearchDocument {
  const {plan, key} = build;
  const name = plan?.name ?? build.name ?? key;
  const doc: SearchDocument = {name, alias: key !== name ? key : undefined};
  if (!plan) return doc;

  const terms = new Set([plan.strategy, ...(plan.strategyAlternates ?? [])]);
  const notes: string[] = [];
  for (const section of [plan, ...(plan.stages ?? [])]) {
    notes.push(section.note);
    for (const slot of section.ops) {
      terms.add(slot.name);
      for (const name of slot.alt) terms.add(name);
      for (const name of slot.eq) terms.add(name);
    }
  }
  doc.terms = [...terms].filter(Boolean);
  doc.body = normalize(notes.join(' '));
  return doc;
}

interface IndexedBuild {
  key: string;
  document: SearchDocument;
}

/** 为当前方案生成检索快照。放入 computed 时，改名、阶段阵容和备注的编辑均会使快照失效。 */
export function indexSearchBuilds(
  builds: readonly SearchBuild[],
): IndexedBuild[] {
  return builds.map((build) => ({
    key: build.key,
    document: buildDocument(build),
  }));
}

type Section =
  | 'operators'
  | 'additional'
  | 'covenants'
  | 'equipment'
  | 'strategies'
  | 'builds'
  | 'leaders'
  | 'trainings'
  | 'bounties';

export type SearchSection = Section | 'glossary';
export type SearchScope = SearchSection | '';

interface SearchOperatorFilter {
  /** 根据干员名称判断是否属于本局禁池。 */
  isBanned: (name: string) => boolean;
  /** 为 true 时从可见结果和回车目标中排除禁池干员。 */
  hideBanned: boolean;
}

/** 返回各目录的有序条目、禁池命中数和回车目标。可选禁池过滤仅作用于固定干员。 */
export function searchResults(
  query: SearchQuery,
  builds: readonly (SearchBuild | IndexedBuild)[] = [],
  operatorFilter?: SearchOperatorFilter,
  scope: SearchScope = '',
) {
  const sections: {
    key: Section;
    score: number;
    target: SearchQuickTarget | null;
  }[] = [];
  function groupHits<T>(
    key: Section,
    kind: SearchQuickTarget['kind'],
    hits: readonly {item: T; score: number}[],
    id: (item: T) => string,
    emptyScore?: number,
  ): T[] {
    const first = hits[0];
    const score = first?.score ?? emptyScore;
    if (score !== undefined) {
      sections.push({
        key,
        score,
        target: first ? {kind, id: id(first.item)} : null,
      });
    }
    return hits.map(({item}) => item);
  }
  function group<T>(
    key: Section,
    kind: SearchQuickTarget['kind'],
    items: readonly T[],
    describe: (item: T) => SearchDocument,
    id: (item: T) => string,
  ): T[] {
    return groupHits(key, kind, ranked(items, describe, query), id);
  }
  const byName = (item: {name: string}) => item.name;
  const operatorHits = ranked(
    OPERATORS,
    fullOperator,
    query,
    (a, b) => a.tier - b.tier,
  );
  const allowedOperatorHits = operatorFilter
    ? operatorHits.filter(({item}) => !operatorFilter.isBanned(item.name))
    : operatorHits;
  const bannedOperatorCount = operatorHits.length - allowedOperatorHits.length;
  const operators = groupHits(
    'operators',
    'op',
    operatorFilter?.hideBanned ? allowedOperatorHits : operatorHits,
    byName,
    // 即使全被隐藏，也保留干员分组入口供玩家恢复。
    operatorHits[0]?.score,
  );
  const additional = group(
    'additional',
    'roster',
    ADDITIONAL_OPERATORS,
    (op) => ({name: op.name, terms: op.covenants}),
    (op) => op.avatar,
  );
  const covenants = group(
    'covenants',
    'cv',
    ALL_COVENANTS,
    (name) => ({name}),
    (name) => name,
  );
  const equipment = group('equipment', 'eq', EQUIPMENT, fullEquipment, byName);
  const strategies = group(
    'strategies',
    'st',
    STRATEGIES,
    strategyDocument,
    byName,
  );
  const buildKeys = group(
    'builds',
    'bd',
    builds,
    (build) => ('document' in build ? build.document : buildDocument(build)),
    (build) => build.key,
  ).map((build) => build.key);
  const leaders = group('leaders', 'ld', LEADERS, leaderDocument, byName);
  const trainings = group(
    'trainings',
    'training',
    TRAINING,
    trainingDocument,
    byName,
  );
  const bounties = group(
    'bounties',
    'bounty',
    BOUNTIES,
    bountyDocument,
    byName,
  );
  sections.sort((a, b) => b.score - a.score);
  return {
    operators,
    bannedOperatorCount,
    additional,
    covenants,
    equipment,
    strategies,
    builds: buildKeys,
    leaders,
    trainings,
    bounties,
    glossary: query.text ? searchGlossary(query.text, false) : [],
    order: sections.map((section) => section.key),
    // 仅限制回车跳转目标。每组仍要保留总数，术语只有释义，无详情入口。
    top:
      sections.find(({key, target}) => target && (!scope || key === scope))
        ?.target ?? null,
  };
}

/** 返回符合相同禁池筛选的首个可操作结果；没有可操作结果时返回 null。 */
export function topSearchTarget(
  rawQuery: string,
  builds: readonly SearchBuild[] = [],
  operatorFilter?: SearchOperatorFilter,
  scope: SearchScope = '',
): SearchQuickTarget | null {
  return searchResults(
    prepareSearchQuery(rawQuery),
    builds,
    operatorFilter,
    scope,
  ).top;
}
