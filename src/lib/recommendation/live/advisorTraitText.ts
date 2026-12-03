/**
 * 旧版展示文案适配层，仅识别已有模型支持的语句。
 * 当前客户端规则尚未全部结构化；这里的匹配不能作为新增游戏规则的证据。
 */
import {
  EQUIPMENT,
  OPERATOR,
  operatorSellPrice,
  type Operator,
} from '../../../../data/index.ts';
import {covenantsOf, type CovenantStat} from '../../plans/covenants.ts';
import {usesLayers, type PlanOp} from '../../plans/model.ts';
import {frontLayerAmount, type AdjacentLayerAmount} from './advisorPosition.ts';
import type {
  LayerGain,
  ValueContext,
  ValueRoster,
} from './advisorValueTypes.ts';
const ACQUISITION_COUNT_PATTERN =
  /^<休整期结束时>本回合每获得过一名干员，使已激活的((?:【[^】]+】)+)层数\+(\d+)（每回合至多(?:叠加)?(\d+)层）$/;
const EQUIPMENT_NAMES = new Set(EQUIPMENT.map((item) => item.name));
export interface RestLayerEffects {
  gains: LayerGain[];
  reasons: string[];
  entersRest: boolean;
  startsAndEnds: boolean;
  currentRoundOnly: boolean;
  unknownHighestTarget: boolean;
}
interface ResolvedLayerTargets {
  gains: LayerGain[];
  reasons: string[];
}
function covenantTags(text: string): string[] {
  return [...text.matchAll(/【([^】]+)】/g)].map((match) => match[1]);
}
function layerGains(covenants: readonly string[], amount: number): LayerGain[] {
  return covenants.map((covenant) => ({covenant, amount}));
}
function distinctCovenants(slot: PlanOp): string[] {
  const covenants = covenantsOf(slot);
  return [...new Set([...covenants.own, ...covenants.granted])];
}
/** 只识别紧挨明确盟约列表的固定加层，不从条件次数或上限猜实际收益。 */
function fixedLayers(text: string): LayerGain[] {
  return [...text.matchAll(/((?:【[^】]+】)+)层数\+(\d+)/g)].flatMap((match) =>
    layerGains(covenantTags(match[1]), Number(match[2])),
  );
}
/** 身前未知时保留自身下界；已确认目标只补计不重合盟约。 */
function adjacentLayerTargets(
  slot: PlanOp,
  amount: AdjacentLayerAmount,
  isBehind: boolean,
  active: readonly CovenantStat[],
  context: ValueContext,
  roster?: ValueRoster,
): ResolvedLayerTargets {
  const own = new Set(distinctCovenants(slot));
  // 两名干员按各自的售价给各自的盟约加层；整备记录没有成长次数，只能用基础售价。
  const amountFor = (member: PlanOp) =>
    'fixed' in amount
      ? amount.fixed
      : operatorSellPrice(member.name, member.elite) * amount.sellMultiplier;
  const gains = layerGains([...own], amountFor(slot));
  const reasons: string[] = [];
  if ('sellMultiplier' in amount) {
    reasons.push(
      `按各自基础售出价的${amount.sellMultiplier}倍估算叠层下界`,
    );
  }
  const targetName = isBehind ? undefined : context.frontTargets?.[slot.name];
  const target =
    targetName &&
    roster?.field.find(
      (member) => member.name === targetName && member.name !== slot.name,
    );
  if (target) {
    const frontCovenants = distinctCovenants(target);
    gains.push(
      ...layerGains(
        frontCovenants.filter((covenant) => !own.has(covenant)),
        amountFor(target),
      ),
    );
    reasons.push(`按已录身前${target.name}，计入其独有且已激活的盟约产层`);
    if (
      frontCovenants.some(
        (covenant) =>
          own.has(covenant) && active.some((stat) => stat.name === covenant),
      )
    ) {
      reasons.push(
        '与身前共享的盟约是否重复叠层尚未核实，仅计自身一次作为下界',
      );
    }
  } else if (targetName === '') {
    reasons.push('已录身前无人，仅计自身已激活盟约');
  } else {
    reasons.push(
      isBehind
        ? '仅计自身已激活盟约；身后一格未录入，不借用身前关系或假定相邻干员收益'
        : '仅计自身已激活盟约；身前一格未录入或已变动，未假定相邻干员收益',
    );
  }
  return {gains, reasons};
}
/** 只预解析固定文案。站位、装备、层数和阵容人数继续在每次评估时取当前值。 */
function parseTraitText(text: string) {
  const withoutAcquire = text.replace(/<获得时>[^<]*/g, '');
  const restText = withoutAcquire.replace(
    /^<休整期开始时>(?=<休整期结束时>)/,
    '',
  );
  const reserveCovenants = restText.match(
    /^<休整期结束时>使整备区每名干员已激活的盟约层数\+(\d+)/,
  );
  const equipped = restText.match(
    /^<休整期结束时>场上每有一名携带装备的干员，使已激活的((?:【[^】]+】)+)层数\+(\d+)/,
  );
  const tiers = restText.match(
    /^<休整期结束时>场上每有一名不同阶的【([^】]+)】干员，使已激活的((?:【[^】]+】)+)层数\+(\d+)/,
  );
  const benched = restText.match(
    /^<休整期结束时>整备区每有一名干员，使已激活的(.+)$/,
  );
  const fieldSale = restText.match(
    /^<休整期结束时>使已激活的((?:【[^】]+】)+)叠加等同于场上所有干员售出价格(?:(\d+)倍)?的层数（每回合至多(?:叠加)?(\d+)层）$/,
  );
  const direct = restText.match(
    /^<休整期结束时>使已激活的((?:【[^】]+】)+)层数\+(\d+)(?:$|（)/,
  );
  const fixedAmount = Number(withoutAcquire.match(/层数\+(\d+)/)?.[1] ?? 0);
  const selfAndBack = restText.match(
    /^<进入休整期时>使自身及身后一格干员已激活的盟约层数\+(\d+)/,
  );
  const selfAndAdjacent =
    frontLayerAmount(restText) ??
    (selfAndBack ? {fixed: Number(selfAndBack[1])} : undefined);
  const acquisitionCount = restText.match(ACQUISITION_COUNT_PATTERN);
  const allCore = /^<休整期结束时>使已激活的核心盟约层数\+/.test(restText);
  const allAddons = /^<休整期结束时>使已激活的附加盟约层数\+/.test(restText);
  const selfActive = /^<休整期结束时>使自身已激活的盟约层数\+/.test(restText);
  const highest = /^<休整期结束时>使当前已激活且层数最多的盟约层数\+/.test(
    restText,
  );
  const temporary = restText.match(
    /^<战斗开始时>使已激活的((?:【[^】]+】)+)临时层数\+(\d+)$/,
  );
  const cap = Number(
    withoutAcquire.match(/每(?:回合|场战斗)至多(?:叠加)?(\d+)层/)?.[1] ?? 0,
  );
  const conversion = restText.match(
    /^<战斗中>【([^】]+)】每叠加(\d+)层，本干员攻击力\+(\d+)%$/,
  );
  const convertsLayers =
    withoutAcquire.includes('每叠加') && /本干员|自身/.test(restText);
  return {
    withoutAcquire,
    restText,
    reserveCovenants,
    equipped,
    tiers,
    benched,
    fieldSale,
    direct,
    fixedAmount,
    selfAndBack,
    selfAndAdjacent,
    acquisitionCount,
    allCore,
    allAddons,
    selfActive,
    highest,
    temporary,
    cap,
    conversion,
    convertsLayers,
    tags: covenantTags(withoutAcquire),
  };
}

const knownTraits = new Map<string, ReturnType<typeof parseTraitText>>();
function traitRules(text: string): ReturnType<typeof parseTraitText> {
  let rules = knownTraits.get(text);
  if (!rules) {
    rules = parseTraitText(text);
    if (knownTraits.size >= 512) knownTraits.clear();
    knownTraits.set(text, rules);
  }
  return rules;
}
/** 按明确记录的人、装备携带者或不同等阶计数，不推算未录副本。 */
function rosterLayerTargets(
  rules: ReturnType<typeof parseTraitText>,
  roster: ValueRoster,
): ResolvedLayerTargets | undefined {
  const {reserveCovenants} = rules;
  if (reserveCovenants) {
    const amounts = new Map<string, number>();
    for (const member of roster.reserve) {
      for (const covenant of distinctCovenants(member)) {
        amounts.set(
          covenant,
          (amounts.get(covenant) ?? 0) + Number(reserveCovenants[1]),
        );
      }
    }
    return {
      gains: [...amounts].map(([covenant, amount]) => ({covenant, amount})),
      reasons: ['按已记录整备区干员各自盟约计层；未记录的同名副本不推算'],
    };
  }
  const {equipped} = rules;
  if (equipped) {
    const count = roster.field.filter((member) => member.eq.length > 0).length;
    return {
      gains: layerGains(covenantTags(equipped[1]), Number(equipped[2]) * count),
      reasons: [`按场上${count}名装备携带者计算，不按装备件数重复计人`],
    };
  }
  const {tiers} = rules;
  if (tiers) {
    const members = roster.field.filter((member) =>
      distinctCovenants(member).includes(tiers[1]),
    );
    const count = new Set(members.map((member) => OPERATOR[member.name]?.tier))
      .size;
    return {
      gains: layerGains(covenantTags(tiers[2]), Number(tiers[3]) * count),
      reasons: [`按场上${tiers[1]}的${count}种等阶计算`],
    };
  }
  const {benched} = rules;
  if (benched) {
    return {
      gains: fixedLayers(benched[1]).map(({covenant, amount}) => ({
        covenant,
        amount: amount * roster.reserve.length,
      })),
      reasons: [`按整备区${roster.reserve.length}名已记录干员计算`],
    };
  }
  if (rules.fieldSale) {
    const [, targets, multiplier, cap] = rules.fieldSale;
    const total = roster.field.reduce(
      (sum, member) => sum + operatorSellPrice(member.name, member.elite),
      0,
    );
    return {
      gains: layerGains(
        covenantTags(targets),
        Math.min(Number(cap), total * Number(multiplier ?? 1)),
      ),
      reasons: ['按场上已记录干员的基础售出价计算，成长售价取下限'],
    };
  }
  return undefined;
}
/** 解析层数目标和已知数量，不决定估值权重或把未知目标当成确定产层。 */
export function resolveRestLayerEffects(
  text: string,
  slot: PlanOp,
  stats: readonly CovenantStat[],
  context: ValueContext,
  roster?: ValueRoster,
): RestLayerEffects {
  const rules = traitRules(text);
  const {
    restText,
    direct,
    fixedAmount,
    selfAndBack,
    selfAndAdjacent,
    acquisitionCount,
  } = rules;
  const active = stats.filter((stat) => stat.active && usesLayers(stat.name));
  const effects: RestLayerEffects = {
    gains: direct ? layerGains(covenantTags(direct[1]), Number(direct[2])) : [],
    reasons: [],
    entersRest: false,
    startsAndEnds: text.startsWith('<休整期开始时><休整期结束时>'),
    currentRoundOnly: false,
    unknownHighestTarget: false,
  };

  if (rules.allCore || rules.allAddons) {
    effects.gains = layerGains(
      active
        .filter((stat) => Boolean(stat.core) === rules.allCore)
        .map((stat) => stat.name),
      fixedAmount,
    );
  }
  if (rules.selfActive)
    effects.gains = layerGains(distinctCovenants(slot), fixedAmount);
  if (rules.highest && active.length) {
    const known = active.filter((stat) =>
      Object.hasOwn(context.layers, stat.name),
    );
    const selected = [...known].sort(
      (first, second) =>
        context.layers[second.name] - context.layers[first.name],
    )[0];
    if (selected && known.length === active.length) {
      effects.gains = [{covenant: selected.name, amount: fixedAmount}];
    } else {
      effects.unknownHighestTarget = true;
      effects.reasons.push(
        '可为最高层激活盟约叠层；层数未完整录入，不假定目标',
      );
    }
  }
  if (selfAndAdjacent) {
    effects.entersRest = restText.startsWith('<进入休整期时>');
    const adjacent = adjacentLayerTargets(
      slot,
      selfAndAdjacent,
      Boolean(selfAndBack),
      active,
      context,
      roster,
    );
    effects.gains = adjacent.gains;
    effects.reasons.push(...adjacent.reasons);
  }
  const rosterEffects = roster ? rosterLayerTargets(rules, roster) : undefined;
  if (rosterEffects) {
    effects.gains = rosterEffects.gains;
    effects.reasons.push(...rosterEffects.reasons);
  }
  // 风絮、夕只按本轮确认记录结算，不外推购买频率到后续回合。

  effects.currentRoundOnly = Boolean(acquisitionCount);
  if (acquisitionCount) {
    if (context.acquisitionsThisRound == null) {
      effects.reasons.push('本轮获得人数未记录，未将叠层上限当作实际收益');
    } else {
      const amount = Math.min(
        context.acquisitionsThisRound * Number(acquisitionCount[2]),
        Number(acquisitionCount[3]),
      );
      effects.gains = layerGains(covenantTags(acquisitionCount[1]), amount);
      effects.reasons.push(
        `按本轮已确认获得${context.acquisitionsThisRound}名计入本次结束产层，仅计已确认下界，不另算拟购买或未来回合获得人数`,
      );
    }
  }
  return effects;
}
export interface AcquisitionEffects {
  hasText: boolean;
  gains: LayerGain[];
  growsWithTriggers: boolean;
  freeRefreshes: number;
  equipmentReward?: {
    names: readonly string[];
    count: number;
  };
}
function parseAcquisitionText(trait: string) {
  const text = trait.match(/<获得时>([^<]*)/)?.[1] ?? '';
  const gains = fixedLayers(text);
  const ownAmount = Number(text.match(/自身所属盟约层数\+(\d+)/)?.[1] ?? 0);
  const levelScaling = text.match(
    /等同于当前调度中心等级(两倍)?的【([^】]+)】层数/,
  );
  const guaranteed = text.split(/[，；]/)[0];
  const reward = guaranteed.match(/^获得([一两12])[件个枚](.+)$/);
  const names = reward?.[2].replace(/[“”"]/g, '').split(/[、或]/) ?? [];
  const equipmentReward =
    reward &&
    (names.every((name) => EQUIPMENT_NAMES.has(name.replace(/^特殊/, ''))) ||
      (names.length === 1 && /^[“"][^”"]+[”"]$/.test(reward[2])))
      ? {
          names,
          count:
            (/[两2]/.test(reward[1]) ? 2 : 1) *
            (text.includes('，重复一次') ? 2 : 1),
        }
      : undefined;
  const freeRefreshes = /获得(?:一|1|两|2)次免费刷新/.test(text)
    ? /获得(?:两|2)次/.test(text)
      ? 2
      : 1
    : 0;
  return {
    levelScaling,
    ownAmount,
    hasText: Boolean(text),
    gains,
    growsWithTriggers: /触发后升级|触发\d+次后升级/.test(text),
    freeRefreshes,
    equipmentReward,
  };
}
const acquisitionTexts = new Map<
  string,
  ReturnType<typeof parseAcquisitionText>
>();

/** 缓存获得特质的固定部分；按调用时的调度中心等级计算可变层数。 */
export function resolveAcquisitionEffects(
  operator: Operator,
  elite: boolean,
  level: number,
): AcquisitionEffects {
  const trait = elite ? operator.elite : operator.trait;
  let parsed = acquisitionTexts.get(trait);
  if (!parsed) {
    parsed = parseAcquisitionText(trait);
    if (acquisitionTexts.size >= 512) acquisitionTexts.clear();
    acquisitionTexts.set(trait, parsed);
  }
  const {levelScaling, ownAmount, equipmentReward, gains, ...values} = parsed;
  return {
    ...values,
    gains: levelScaling
      ? [{covenant: levelScaling[2], amount: level * (levelScaling[1] ? 2 : 1)}]
      : ownAmount
        ? layerGains(operator.covenants.filter(usesLayers), ownAmount)
        : gains.map((gain) => ({...gain})),
    equipmentReward: equipmentReward && {...equipmentReward},
  };
}
export interface BattleEffects {
  temporaryGains: LayerGain[];
  conditionalCaps: LayerGain[];
  convertsLayers: boolean;
  conversionCovenants: string[];
  attackConversion?: {
    covenant: string;
    layersPerTrigger: number;
    attackPercent: number;
  };
  tempToPermCovenants: string[];
}
/** 战斗效果只解析限定类型；上限、属性比例、临时层不会变成休整确定产层。 */
export function resolveBattleEffects(
  text: string,
  slot: PlanOp,
): BattleEffects {
  const {withoutAcquire, temporary, cap, conversion, convertsLayers, tags} =
    traitRules(text);
  const covenants = covenantsOf(slot);
  const splitCaps = withoutAcquire.includes('，【')
    ? [
        ...withoutAcquire.matchAll(
          /((?:【[^】]+】)+)层数\+\d+（每(?:回合|场战斗)至多(?:叠加)?(\d+)层）/g,
        ),
      ]
    : [];
  const conditionalTargets = withoutAcquire.includes('自身已激活')
    ? [...covenants.own, ...covenants.granted]
    : [...new Set(tags)];
  return {
    temporaryGains: temporary
      ? covenantTags(temporary[1]).map((covenant) => ({
          covenant,
          amount: Number(temporary[2]),
        }))
      : [],
    conditionalCaps:
      withoutAcquire.includes('<战斗中>') && cap
        ? splitCaps.length > 1
          ? splitCaps.flatMap((match) =>
              layerGains(covenantTags(match[1]), Number(match[2])),
            )
          : layerGains(conditionalTargets, cap)
        : [],
    convertsLayers,
    conversionCovenants: [...new Set(tags)],
    attackConversion: conversion
      ? {
          covenant: conversion[1],
          layersPerTrigger: Number(conversion[2]),
          attackPercent: Number(conversion[3]),
        }
      : undefined,
    tempToPermCovenants: withoutAcquire.includes('临时层数为固定层数')
      ? [...new Set(tags)]
      : [],
  };
}
/** 每回合上限是否与指令共享尚未确认，不能直接复制这类特质。 */
export function hasCappedRestProduction(text: string): boolean {
  const rules = traitRules(text);
  return Boolean(rules.acquisitionCount || rules.fieldSale);
}
/** 动态目标的指令与自然结算顺序未知，禁止宣称确定的合计门槛。 */
export function hasHighestLayerTarget(text: string): boolean {
  return /<休整期结束时>使当前已激活且层数最多/.test(text);
}
