import {FROZEN_SEASON} from './archive/s1-20261223/index.ts';
import {BATTLE_FACTOR_HINT, formatBattleFactor} from '../training.ts';
import type {PatchNote} from '../types.ts';
import {S1_DECEMBER_2_PREVIEW} from './s1-20261202.ts';

// 与「敌人 → 普通敌人」共用维护前后原值，按涨跌分列，保留特训组名便于查找。
const factors = FROZEN_SEASON.rules.training.flatMap(({name, battleFactors}) =>
  (battleFactors ?? []).map((factor) => ({
    delta: factor[2] - factor[1],
    line: `${name} · ${formatBattleFactor(factor)}`,
  })),
);
const raised = factors.filter(({delta}) => delta > 0);
const lowered = factors.filter(({delta}) => delta < 0);

// 静态字段由两份正式数据直接对比。仅补充难以用字段表达的调整和官方日志中的修复。
export const DECEMBER_PATCH_NOTES: readonly PatchNote[] = [
  {
    id: 's1-20261202-ultimate-boss-hp',
    category: 'rules',
    kind: 'tuning',
    summary: '联合终极 · 16 种领袖形态生命全部上调 20%～95%',
    text: '按形态等权计算，平均涨幅约 50.3%。涨幅最大的是「假想敌：管」的隐秘核心，722 万 → 1407.9 万（+95%）。\n普通形态 / 隐秘核心\n胄 +65% / +57.5%，铳 +35% / +35%，管 +57.5% / +95%\n械 +20% / +57.5%，茧 +50% / +35%，鳍 +65% / +32.74%\n其余领袖仅有普通形态。盐风主教昆图斯 +50%，「阿利斯泰尔，帝国余晖」 +57.5%，“萨米的意志” +65%，矩兽 +27.5%。\n维护前，联合终极与个人规程等级 20 的同形态生命相同。维护后，联合终极约为同期个人 20 级的 1.5 倍。以上涨幅已计入个人档的调整，无需再叠加。',
  },
  {
    id: 's1-20261202-solo-boss-hp',
    category: 'rules',
    kind: 'tuning',
    summary: '个人模拟各档与联合标准、险境、绝境的领袖生命涨跌',
    text: '同一形态在各可挑战档位的涨跌幅一致，取整后略有差异。\n普通形态中，胄、鳍和“萨米的意志”各 +10%，管和「阿利斯泰尔，帝国余晖」各 +5%。铳 −10%，矩兽 −15%，械 −20%。茧和盐风主教昆图斯不变。\n隐秘核心中，管 +30%，胄和械各 +5%，铳和茧各 −10%，鳍约 −11.5%。',
  },
  {
    id: 's1-20261202-enemies',
    category: 'rules',
    kind: 'tuning',
    summary: `特训敌人战斗力系数 · ${raised.length} 种上调`,
    text: [BATTLE_FACTOR_HINT, ...raised.map(({line}) => line)].join('\n'),
  },
  {
    id: 's1-20261202-enemy-budget',
    category: 'rules',
    kind: 'tuning',
    summary: `特训敌人战斗力系数 · ${lowered.length} 种下调`,
    text: [BATTLE_FACTOR_HINT, ...lowered.map(({line}) => line)].join('\n'),
  },
  {
    id: 's1-20261202-enemy-gear',
    category: 'rules',
    kind: 'tuning',
    summary: '敌方新增三档攻坚装备',
    text: '适用敌人的攻击力均 +10%。最大生命值按装备分别提高，LVIII +30%，LIX +25%，LX +10%。各档对应的模拟难度仍待确认，不能据此推算所有普通敌人的实战涨幅。',
  },
  {
    id: 's1-20261202-intensity',
    category: 'rules',
    kind: 'tuning',
    summary: '部分模拟难度的模拟强度调整',
    text: '公告确认部分难度的模拟强度有调整。维护前后的难度说明和难度系数相同，涉及哪些档位、各调整多少仍待确认。领袖生命和特训敌人战斗力系数另列。',
  },
  {
    id: 's1-20261202-enemy-pool',
    category: 'rules',
    kind: 'tuning',
    summary: '特训敌人池与随行敌人调整',
    text: '“左手”泰特斯·白杨移出敌池。致命组新增联合政府军犬pro，移出无畏掷弹兵和神勇的帕拉杜利斯。马特奥的近卫改带军犬，原先携带无畏掷弹兵。假想敌：丛生的普通随行敌人从狂暴凶豕兽换为军犬，精英随行敌人从神勇的帕拉杜利斯换为狂暴凶豕兽。\n注能魂灵法骸从前半场移至后半场，粹影魂灵法骸的抽取权重从 10 降至 0。隐匿组的假想敌：影役改带宿主士兵，原先携带潜伏者。',
  },
  {
    id: 's1-20261202-mech-wave',
    category: 'rules',
    kind: 'tuning',
    entities: ['假想敌：械'],
    summary: '假想敌：械更换随行敌人',
    text: '挑战假想敌：械及其隐秘核心时，原先出现搏命享受者的波次改为乌萨斯突击者队长。单人和双人的这些关卡都将队长的最大生命设为 24000。',
  },
  {
    id: 's1-20261202-gunner-music',
    category: 'rules',
    kind: 'tuning',
    entities: ['假想敌：铳'],
    summary: '假想敌：铳更换战斗背景音乐',
    text: '单人和双人挑战假想敌：铳时，普通形态改用卫戍协议的领袖战音乐，隐秘核心改用隐秘核心战音乐。',
  },
  {
    id: 's1-20261202-silverash-skill',
    category: 'operators',
    kind: 'fix',
    entities: ['凛御银灰'],
    summary: '凛御银灰默认技能「变革已至」修复',
    text: '凛御银灰在卫戍协议中的默认技能是「变革已至」。本次通用技能修复涉及两种特定情况：交换基础部署费用时结算异常，以及技能索敌异常。',
  },
  {
    id: 's1-20261202-clementia-skill',
    category: 'operators',
    kind: 'tuning',
    entities: ['克莱门莎'],
    summary: '克莱门莎默认技能「风暴潮」调整搭载目标',
    text: '克莱门莎默认携带的通用二技能「风暴潮」更新了放逐舱的目标条件：筛选地面敌人时，新增排除巨型首领和免疫传送的目标。',
  },
  {
    id: 's1-20261202-clementia-erosion',
    category: 'operators',
    kind: 'fix',
    entities: ['克莱门莎'],
    summary: '克莱门莎调整侵蚀损伤冷却判定',
    text: '侵蚀损伤冷却恢复速度的加成改为根据敌人自身的侵蚀爆发恢复类型判定，移除了阻挡检查。加成仍是每 20 层【阿戈尔】提高 1%，精锐后每 10 层提高 1%。',
  },
  {
    id: 's1-20261202-routes',
    category: 'rules',
    kind: 'tuning',
    summary: '铳、鳍与矩兽改走下路',
    text: '假想敌：铳、鳍及其核心形态和矩兽优先走下半场。场地 09、12 的抽取权重均从 50 降为 10。',
  },
  {
    id: 's1-20261202-yera-summon',
    category: 'strategies',
    kind: 'tuning',
    entities: ['耶拉'],
    summary: '不眠雪山增强',
    text: '基础生命由 21000 提高到 33000，攻击由 920 提高到 1500，阻挡由 3 提高到 5，牵引技能所需技力由 18 降到 14。原先每叠 3 层【谢拉格】获得一档成长，现在每 1 层就增加 2% 基础生命和 1% 基础攻击。',
  },
  {
    id: 's1-20261202-leithanien-hp',
    category: 'covenants',
    kind: 'tuning',
    entities: ['莱塔尼亚'],
    summary: '召唤物生命流失加快',
    text: '“一个小节”和“一个乐部”的每秒生命流失比例由 10% 提高到 15%。',
  },
  ...(S1_DECEMBER_2_PREVIEW.patchNotes ?? []).filter(
    (note) => note.kind === 'fix' || note.id === 's1-20261202-loadout',
  ),
  // 卡尔顿本体被击倒另有结算分支，以下四项对应堆叠时的受伤判定。
  {
    id: 's1-20261202-r2-carlton-layer',
    category: 'operators',
    kind: 'fix',
    entities: ['莫菲丝'],
    summary: '自选莫菲丝的卡尔顿按实际掉层结算',
    text: '多只卡尔顿叠在一起时，致命伤害可以消耗一层堆叠。现在每次受伤都会先清除上次的掉层记录，只有本次伤害触发抵挡、实际扣去一层时，才会触发相应的掉层效果。此前各效果分别按伤害和堆叠状态判断。',
  },
  {
    id: 's1-20261202-r2-carlton-skill',
    category: 'operators',
    kind: 'fix',
    entities: ['莫菲丝'],
    summary: '一技能「群星高高挂」按卡尔顿掉层积攒加成',
    text: '自选莫菲丝携带「群星高高挂」时，堆叠的卡尔顿受伤后，按本次是否实际消耗一层来积攒下次技能的伤害加成。局内技能 4 级和 7 级的表值均为每层 15%，最多 5 层。',
  },
  {
    id: 's1-20261202-r2-carlton-respawn',
    category: 'operators',
    kind: 'fix',
    entities: ['莫菲丝'],
    summary: '卡尔顿掉层时的重生与额外召唤判定',
    text: '堆叠的卡尔顿受伤时，「卡尔顿一箩筐」现在按实际掉层判定重生。仍按击倒者是否为莫菲丝使用对应的重生概率。三技能「美梦无尽时」开启期间，掉层触发的额外召唤也按同一次实际掉层判定。',
  },
  {
    id: 's1-20261202-r2-carlton-impact',
    category: 'operators',
    kind: 'fix',
    entities: ['莫菲丝'],
    summary: '天赋「碰碰撞圆舞曲」按卡尔顿实际掉层触发撞击',
    text: '堆叠的卡尔顿受到致命伤害时，莫菲丝的精二天赋「碰碰撞圆舞曲」现在等实际消耗一层再触发撞击，对周围随机敌人造成持续法术伤害。此次实装改动的是撞击的触发条件，伤害倍率与持续时间仍取自当前天赋和模组等级。',
  },
];
