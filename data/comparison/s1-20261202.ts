import {FROZEN_SEASON as S1_SEASON} from './archive/s1-20261202/index.ts';
import type {PatchNote, Strategy} from '../types.ts';
import type {ComparisonVersionInput} from './index.ts';
import update from '../updates/s1-20261202.json' with {type: 'json'};
import {
  addedFixedOperators,
  operatorCovenants,
  operatorPatchNotes,
  retiredFixedOperatorNames,
} from './s1-20261202-operators.ts';

const ruleSource = update.announcementUrl;

const strategyChanges: Readonly<
  Record<string, Partial<Pick<Strategy, 'effect' | 'hp'>>>
> = {
  引星棘刺: {
    effect:
      '拖拽（1）：把调度中心一名干员换成不高于其等阶的【伊比利亚】（每回合2次）',
  },
  耶拉: {
    effect:
      '<指定回合进入休整期时>获得1名耶拉。6谢拉格时，战斗开始召唤自主行动的“不眠雪山”，其攻击力和生命值随【谢拉格】层数提高。',
  },
  裁度: {
    effect:
      '每回合首次主动刷新后+1资金；6叙拉古时改为【叙拉古】干员攻击有概率随机施加异常，持续时间取决于层数。目标有至少2种异常时，每秒对自身和周围敌人造成真实伤害。',
  },
  复奏: {hp: 18},
};

const patchNotes: readonly PatchNote[] = [
  {
    id: 's1-20261202-preview',
    category: 'rules',
    kind: 'mechanic',
    summary: '12 月 2 日维护后生效',
    text: '本预览依据 11 月 30 日官方维护公告和游戏内「调整日志」。未公布的数值以维护后的协议数据库为准，预览仅展示已确认的变更。',
  },
  {
    id: 's1-20261202-yan',
    category: 'covenants',
    kind: 'tuning',
    entities: ['炎'],
    summary: '六人炎提高随机元素损伤',
    text: '六名不同【炎】干员在场时，战斗开始后【炎】干员每次攻击附带的随机元素损伤占攻击力的比例提高。全场敌人的元素损伤恢复也额外加快，加快程度随层数变化。',
  },
  {
    id: 's1-20261202-siracusa',
    category: 'covenants',
    kind: 'mechanic',
    entities: ['叙拉古'],
    summary: '六人叙拉古改为隐匿、真伤与恐惧',
    text: '六名不同【叙拉古】干员在场时，叙拉古干员部署后进入隐匿。隐匿期间和脱离后的一段时间内，攻击有概率附带随层数变化的真实伤害并使敌人恐惧。',
  },
  {
    id: 's1-20261202-kjerag',
    category: 'covenants',
    kind: 'mechanic',
    entities: ['谢拉格'],
    summary: '六人谢拉格改为周期寒风',
    text: '六名不同【谢拉格】干员在场时，寒风周期性使场上的敌人陷入寒冷，持续时间随层数变化。',
  },
  {
    id: 's1-20261202-sargon',
    category: 'covenants',
    kind: 'tuning',
    entities: ['萨尔贡'],
    summary: '六人萨尔贡提高流沙法伤',
    text: '六名不同【萨尔贡】干员在场时，萨尔贡干员开技能期间，攻击范围内流沙地面每秒对敌人造成的法术伤害提高，伤害随层数变化。',
  },
  {
    id: 's1-20261202-kazimierz',
    category: 'covenants',
    kind: 'tuning',
    entities: ['卡西米尔'],
    summary: '六人卡西米尔调整真伤比例',
    text: '六名不同【卡西米尔】干员在场时，【卡西米尔】干员部署或开启技能后的一段时间内，攻击附带的真实伤害调整攻击力倍率。',
  },
  {
    id: 's1-20261202-yera',
    category: 'strategies',
    kind: 'tuning',
    entities: ['耶拉'],
    summary: '调整“不眠雪山”的属性和技力',
    text: '“不眠雪山”的部分属性提高，技力消耗降低。发放耶拉的具体回合和召唤物新数值有待正式数据确认。',
  },
  {
    id: 's1-20261202-lappland-strategy',
    category: 'strategies',
    kind: 'tuning',
    entities: ['裁度'],
    summary: '提高异常触发、持续时间和真伤',
    text: '六人效果改为攻击附加异常。新版提高施加概率、异常持续时间及目标带有两种以上异常时的范围真实伤害。',
  },
  {
    id: 's1-20261202-deploy-fix',
    category: 'covenants',
    kind: 'fix',
    entities: ['突袭', '不屈'],
    summary: '修复部署效果同时触发时的异常退场',
    text: '修复【突袭】与【不屈】的部署效果同时触发时，相关干员意外消失的问题。',
  },
  {
    id: 's1-20261202-summon-fix',
    category: 'operators',
    kind: 'fix',
    entities: ['鸿雪', '麦哲伦', '温蒂'],
    summary: '修复干员召唤物效果异常触发',
    text: '修正鸿雪、麦哲伦、温蒂的召唤物相关效果在特定情形下误触发的问题。',
  },
  {
    id: 's1-20261202-drag-strategies-fix',
    category: 'strategies',
    kind: 'fix',
    entities: ['百炼嘉维尔', '桑葚', 'Misery'],
    summary: '修复出售后拖拽策略错误转移',
    text: '意志鼓舞、药枚实验、消解空间的目标被出售后，修复其他干员意外继承这些拖拽策略效果的问题。',
  },
  {
    id: 's1-20261202-passives-fix',
    category: 'strategies',
    kind: 'fix',
    entities: ['大帝', '卡莱莎', '陈', '伊奥莱塔·罗素', '阿米娅', '克莱门莎'],
    summary: '修复策略被动错误作用于队友',
    text: '修复以下策略的部分被动在移动端、联防等场景误对其他玩家生效的问题：大帝「加急调派」、卡莱莎「食腐之蝶」、陈「以己之长」、伊奥莱塔·罗素「统御号令」、阿米娅「众志合一」、克莱门莎「崇高牺牲」。',
  },
  {
    id: 's1-20261202-treasure-fix',
    category: 'strategies',
    kind: 'fix',
    entities: ['寻宝人'],
    summary: '修复模拟宝藏重复结算',
    text: '修复宝藏探机生成的模拟宝藏在特定情况下遗留并额外结算资金的问题。',
  },
  {
    id: 's1-20261202-difficulty',
    category: 'rules',
    kind: 'tuning',
    summary: '调整模拟强度、领袖和敌人配置',
    text: '部分难度的模拟强度、领袖属性、敌人组合和敌方能力将调整。“左手”泰特斯·白杨移出敌池。公告未列完整的新参数。',
  },
  {
    id: 's1-20261202-map',
    category: 'rules',
    kind: 'tuning',
    summary: '调整领袖路线和地图权重',
    text: '部分领袖的路线改为优先走地图下方，部分地图的抽取权重变更。具体地图和权重有待正式数据确认。',
  },
  {
    id: 's1-20261202-leithanien-summons',
    category: 'covenants',
    kind: 'tuning',
    entities: ['莱塔尼亚'],
    summary: '改变莱塔尼亚召唤物生命流失比例',
    text: '“一个小节”和“一个乐部”每次自行流失生命的比例改动，公告未给出新比例。',
  },
  {
    id: 's1-20261202-simulation-fixes',
    category: 'rules',
    kind: 'fix',
    summary: '模拟刷新、鳍路线和场景修正',
    text: '修复从同盟大厅重开模拟后敌人配置刷新异常、假想敌：鳍的路径异常、开局动画和射击台交互异常，并优化战斗场景光照。',
  },
  {
    id: 's1-20261202-loadout',
    category: 'rules',
    kind: 'mechanic',
    summary: '部分游戏内技能与模组选项可能恢复默认',
    text: '物资调配处更新后，部分干员的技能和模组选项可能恢复默认，以游戏内物资调配处所示为准。',
  },
  ...operatorPatchNotes,
];

// 保留公告发布时的底稿和预览链接；已生效的公告链接由版本目录转到正式修订。
export const S1_DECEMBER_2_PREVIEW: ComparisonVersionInput = {
  label: 'S1 · 规程 · 12 月 2 日调整预览',
  shortLabel: '12 月 2 日预览',
  preview: true,
  season: {
    ...S1_SEASON,
    meta: {...S1_SEASON.meta, ruleVersion: '2026-12-02', ruleSource},
    operators: [
      ...S1_SEASON.operators
        .filter((op) => !retiredFixedOperatorNames.has(op.name))
        .map((op) => {
          if (op.name === '凛御银灰') {
            return {
              ...op,
              trait: op.trait.replace('身前一格', '自身及身前一格'),
              elite: op.elite.replace('身前一格', '自身及身前一格'),
            };
          }
          const covenants = operatorCovenants[op.name];
          return covenants ? {...op, covenants} : op;
        }),
      ...addedFixedOperators,
    ].sort((a, b) => a.tier - b.tier),
    equipment: S1_SEASON.equipment.map((item) =>
      item.name === '定期存折'
        ? {...item, effect: '装备时销毁并获得1资金。持有时每回合增加资金。'}
        : item,
    ),
    strategies: S1_SEASON.strategies.map((item) => ({
      ...item,
      ...strategyChanges[item.name],
    })),
  },
  patchNotes,
};
