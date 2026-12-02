import {
  COMBAT_ROLE_IDS,
  COVENANTS,
  CYCLE_REWARDS,
  LAYER_BREAKPOINTS,
  type CombatRole,
  type Covenant,
} from '../../../data/index.ts';

/** 速览页按玩家需求展示的固定分类及筛选顺序。 */
export const COVENANT_TAGS = [
  {id: 'output', label: '输出攻速'},
  {id: 'survival', label: '生存防御'},
  {id: 'control', label: '控制异常'},
  {id: 'scaling', label: '叠层成长'},
  {id: 'economy', label: '资源装备'},
  {id: 'summon', label: '召唤协防'},
  {id: 'support', label: '团队辅助'},
] as const;

export type CovenantTagId = (typeof COVENANT_TAGS)[number]['id'];

// 补充未标注职能的效果时，匹配收益本身，避免把“按攻击力治疗”当成输出。
const tagRules: Record<CovenantTagId, {keywords: RegExp[]; roles?: string[]}> =
  {
    output: {
      keywords: [
        /(?:攻击力?|攻速|攻击速度|伤害)\s*(?:[+＋]|提升|增加|提高|翻倍)|(?:提升|提高|增加)(?:攻击力|攻速|伤害)/,
        /攻击与生命\s*[+＋]|攻击附带|伤害\s*\d+%|造成[^，；。]*伤害(?!时|后)/,
        /(?:目标|敌人)[^，；。]*受[^，；。]*(?:伤害|物伤|法伤|真伤)|(?:反击|附加|弹射)[^，；。]*(?:物伤|法伤|真伤)/,
        /无视[^，；。]*(?:防御|法抗)|(?:目标|敌人)的?(?:防御力?|法抗)\s*(?:[-−]|降低)|(?:降低|削减)(?:目标|敌人)的?(?:防御|法抗)/,
      ],
      roles: [
        'antiair',
        'multihit',
        'aoe',
        'truedmg',
        'elemental',
        'penetration',
      ],
    },
    survival: {
      keywords: [
        /治疗|复活|护盾|庇护|分摊|减伤|受到[^，；。]*伤害\s*[-−]|立刻重新部署/,
        /(?:生命|防御|阻挡)(?:值|力|数|上限)?\s*(?:[+＋]|提升|增加)|(?:回复|恢复|增加|提高)[^，；。]{0,8}(?:生命|防御|阻挡数)/,
      ],
      roles: ['block', 'heal', 'elemheal'],
    },
    control: {
      keywords: [
        /(?:附加|施加|造成|陷入|并|叠)[^，；。]{0,12}(?:异常|控制|沉默|眩晕|晕眩|束缚|减速|冻结|寒冷)/,
        /(?:减速|迟钝)\s*[(（\d]|脆弱/,
      ],
      roles: ['control', 'silence'],
    },
    scaling: {
      keywords: [/叠层|叠(?:加)?[^，；。]{0,10}层|(?:层数|盟约)\s*[+＋]|成长/],
    },
    economy: {
      keywords: [
        /(?:获得|获取|得|赚取|返还|节省|产出)[^，；。消耗花费支付时后]{0,8}(?:资金|装备)(?!时|后)|(?:资金|装备)\s*[+＋]/,
        /购买价(?:格)?\s*[-−]|(?:刷新|招募)免费|免费(?:刷新|招募)/,
      ],
    },
    summon: {
      keywords: [
        /召唤(?!物)|(?:召唤物|协防)[^，；。]*(?:攻击力|伤害|生命|上限)/,
      ],
    },
    support: {
      keywords: [
        /回[^，；。]{0,5}技力|技力\s*[+＋]|技力消耗\s*[-−]|(?:再部署|部署时间)\s*[-−]|激活人数\s*[+＋]|隐匿失效/,
      ],
      roles: ['antistealth', 'fast'],
    },
  };

function matchesTag(
  id: CovenantTagId,
  text: string,
  roles: readonly CombatRole[],
): boolean {
  const rule = tagRules[id];
  return (
    rule.keywords.some((pattern) => pattern.test(text)) ||
    (rule.roles?.some((slug) => roles.includes(COMBAT_ROLE_IDS[slug])) ?? false)
  );
}

/** 根据基础/强化效果、实战职能及机制返回最多三个定位 ID；不读取盟约名称或路由 ID。 */
export function deriveCovenantTags(covenant: Covenant): CovenantTagId[] {
  const tags = new Set<CovenantTagId>();
  const {effect, bonus, roles = [], bonusRoles = [], mechanics} = covenant;
  // 文案中的【名称】表示效果适用对象，不参与定位判断。
  const sources: [string, readonly CombatRole[]][] = [
    [effect.replace(/【[^】]*】/g, ''), roles],
    [bonus.replace(/【[^】]*】/g, ''), bonusRoles],
  ];

  // 周期奖励、召唤和跨盟约成长都定义了独特玩法，优先于同时附带的常规数值。
  if (
    covenant.cycleReward ||
    mechanics?.priceDiscounts ||
    mechanics?.acquisitionMultiplier
  )
    tags.add('economy');
  if (sources.some(([text, roles]) => matchesTag('summon', text, roles)))
    tags.add('summon');
  if (mechanics?.endOfRestAllActiveLayers) tags.add('scaling');
  if (mechanics?.addsCoreCount) tags.add('support');

  for (const [text, combatRoles] of sources) {
    for (const {id} of COVENANT_TAGS) {
      if (matchesTag(id, text, combatRoles)) tags.add(id);
    }
  }
  if (covenant.layerBreakpoints?.length) tags.add('scaling');
  if (!tags.size) tags.add('support');
  return [...tags].slice(0, 3);
}

/** 当前赛季盟约的效果定位与层数里程碑。 */
export interface CovenantOverviewSummary {
  tags: CovenantTagId[];
  milestones: string[];
}

/** 按当前赛季的盟约名称返回效果定位与层数里程碑，未知名称返回两个空列表。 */
export function covenantOverviewSummary(name: string): CovenantOverviewSummary {
  if (!Object.hasOwn(COVENANTS, name)) return {tags: [], milestones: []};

  const milestones: string[] = [];
  const thresholds = LAYER_BREAKPOINTS[name];
  if (thresholds?.length)
    milestones.push(`${thresholds.map(({layers}) => layers).join('/')}层质变`);
  const cycle = CYCLE_REWARDS[name];
  if (cycle)
    milestones.push(
      `每${cycle.every}层 · ${cycle.reward.replace(/\s*×\s*1$/, '')}`,
    );

  return {
    tags: deriveCovenantTags(COVENANTS[name]),
    milestones,
  };
}
