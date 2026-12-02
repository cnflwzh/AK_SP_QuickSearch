import {CURRENT_SEASON} from './data/season.ts';
export const FROZEN_SEASON = CURRENT_SEASON;
const version = {
  "id": "s1@act3autochess.V3_1_1 / CN 2.8.01",
  "label": "S1 · 规程 · 序列Ⅰ（act3autochess.V3_1_1 / CN 2.8.01）",
  "shortLabel": "S1 · V3.1.1",
  "patchNotes": [
    {
      "id": "s1-20261202-intensity",
      "category": "rules",
      "kind": "tuning",
      "summary": "部分模拟难度的模拟强度调整",
      "text": "官方公告确认部分模拟难度对应的模拟强度有调整。对照维护前后的实装数据，难度说明和难度系数相同，具体涉及哪些难度、各自调整多少仍待确认。"
    },
    {
      "id": "s1-20261202-enemies",
      "category": "rules",
      "kind": "tuning",
      "summary": "特训敌人池与战斗力系数调整",
      "text": "“左手”泰特斯·白杨移出敌池。妖怪MKII 的战斗力系数从 0.70 调至 0.47，御4 从 0.90 调至 0.55，骨海漂流体从 0.40 调至 0.70。该系数用于敌方配置。"
    },
    {
      "id": "s1-20261202-enemy-pool",
      "category": "rules",
      "kind": "tuning",
      "summary": "致命与隐匿特训更换随行敌人",
      "text": "致命组新增联合政府军犬pro，移出无畏掷弹兵和神勇的帕拉杜利斯。马特奥的近卫改带军犬，原先携带无畏掷弹兵。假想敌：丛生的普通随行敌人从狂暴凶豕兽换为军犬，精英随行敌人从神勇的帕拉杜利斯换为狂暴凶豕兽。\n注能魂灵法骸从前半场移至后半场，粹影魂灵法骸的抽取权重从 10 降至 0。隐匿组的假想敌：影役改带宿主士兵，原先携带潜伏者。"
    },
    {
      "id": "s1-20261202-enemy-budget",
      "category": "rules",
      "kind": "tuning",
      "summary": "特异、频次与折射特训敌人的战斗力系数调整",
      "text": "特异组：拳师囚犯 1.00 → 0.80。\n频次组：明鉴 0.47 → 0.55、身观 0.20 → 0.30、雅气 0.30 → 0.45。\n折射组：深池伙友卫队 1.00 → 0.60、深池重甲卫士 1.10 → 1.00、深池暗影术师和深池方阵战士均为 1.00 → 0.70、深池侦察队长 0.90 → 0.86、深池重甲卫士队长 1.10 → 0.95、假想敌：镜膜 0.80 → 0.75、深池伙友影刃精英 0.60 → 0.50。"
    },
    {
      "id": "s1-20261202-enemy-gear",
      "category": "rules",
      "kind": "tuning",
      "summary": "敌方新增三档攻坚装备效果",
      "text": "攻坚装备 LVIII、LIX、LX 都使适用敌人的攻击力提高 10%，最大生命值依次提高 30%、25%、10%。实装表给出了三档效果，具体对应哪些模拟难度仍待确认。"
    },
    {
      "id": "s1-20261202-mech-wave",
      "category": "rules",
      "kind": "tuning",
      "entities": [
        "假想敌：械"
      ],
      "summary": "假想敌：械更换随行敌人",
      "text": "挑战假想敌：械及其隐秘核心时，原先出现搏命享受者的波次改为乌萨斯突击者队长。单人和双人的这些关卡都将队长的最大生命设为 24000。"
    },
    {
      "id": "s1-20261202-solo-boss-hp",
      "category": "rules",
      "kind": "tuning",
      "summary": "个人模拟各档的领袖生命调整",
      "text": "单人模拟各档的领袖生命按以下比例调整（取整后略有差异）。普通形态：假想敌：胄和鳍各 +10%，铳 −10%，管 +5%，械 −20%；矩兽 −15%，阿利斯泰尔，帝国余晖 +5%，“萨米的意志” +10%。\n隐秘核心：胄 +5%，铳 −10%，管 +30%，械 +5%，茧 −10%，鳍约 −11.5%。"
    },
    {
      "id": "s1-20261202-gunner-music",
      "category": "rules",
      "kind": "tuning",
      "entities": [
        "假想敌：铳"
      ],
      "summary": "假想敌：铳更换战斗背景音乐",
      "text": "单人和双人挑战假想敌：铳时，普通形态改用卫戍协议的领袖战音乐，隐秘核心改用隐秘核心战音乐。"
    },
    {
      "id": "s1-20261202-silverash-skill",
      "category": "operators",
      "kind": "fix",
      "entities": [
        "凛御银灰"
      ],
      "summary": "凛御银灰默认技能「变革已至」修复",
      "text": "凛御银灰在卫戍协议中的默认技能是「变革已至」。本次通用技能修复涉及两种特定情况：交换基础部署费用时结算异常，以及技能索敌异常。"
    },
    {
      "id": "s1-20261202-clementia-skill",
      "category": "operators",
      "kind": "tuning",
      "entities": [
        "克莱门莎"
      ],
      "summary": "克莱门莎默认技能「风暴潮」调整搭载目标",
      "text": "克莱门莎默认携带的通用二技能「风暴潮」更新了放逐舱的目标条件：筛选地面敌人时，新增排除巨型首领和免疫传送的目标。"
    },
    {
      "id": "s1-20261202-clementia-erosion",
      "category": "operators",
      "kind": "fix",
      "entities": [
        "克莱门莎"
      ],
      "summary": "克莱门莎调整侵蚀损伤冷却判定",
      "text": "侵蚀损伤冷却恢复速度的加成改为根据敌人自身的侵蚀爆发恢复类型判定，移除了阻挡检查。加成仍是每 20 层【阿戈尔】提高 1%，精锐后每 10 层提高 1%。"
    },
    {
      "id": "s1-20261202-routes",
      "category": "rules",
      "kind": "tuning",
      "summary": "铳、鳍与矩兽改走下路",
      "text": "假想敌：铳、鳍及其核心形态和矩兽优先走下半场。场地 09、12 的抽取权重均从 50 降为 10。"
    },
    {
      "id": "s1-20261202-yera-summon",
      "category": "strategies",
      "kind": "tuning",
      "entities": [
        "耶拉"
      ],
      "summary": "不眠雪山增强",
      "text": "基础生命由 21000 提高到 33000，攻击由 920 提高到 1500，阻挡由 3 提高到 5，牵引技能所需技力由 18 降到 14。原先每叠 3 层【谢拉格】获得一档成长，现在每 1 层就增加 2% 基础生命和 1% 基础攻击。"
    },
    {
      "id": "s1-20261202-leithanien-hp",
      "category": "covenants",
      "kind": "tuning",
      "entities": [
        "莱塔尼亚"
      ],
      "summary": "召唤物生命流失加快",
      "text": "“一个小节”和“一个乐部”的每秒生命流失比例由 10% 提高到 15%。"
    },
    {
      "id": "s1-20261202-deploy-fix",
      "category": "covenants",
      "kind": "fix",
      "entities": [
        "突袭",
        "不屈"
      ],
      "summary": "修复部署效果同时触发时的异常退场",
      "text": "修复【突袭】与【不屈】的部署效果同时触发时，相关干员意外消失的问题。"
    },
    {
      "id": "s1-20261202-summon-fix",
      "category": "operators",
      "kind": "fix",
      "entities": [
        "鸿雪",
        "麦哲伦",
        "温蒂"
      ],
      "summary": "修复干员召唤物效果异常触发",
      "text": "修正鸿雪、麦哲伦、温蒂的召唤物相关效果在特定情形下误触发的问题。"
    },
    {
      "id": "s1-20261202-drag-strategies-fix",
      "category": "strategies",
      "kind": "fix",
      "entities": [
        "百炼嘉维尔",
        "桑葚",
        "Misery"
      ],
      "summary": "修复出售后拖拽策略错误转移",
      "text": "意志鼓舞、药枚实验、消解空间的目标被出售后，修复其他干员意外继承这些拖拽策略效果的问题。"
    },
    {
      "id": "s1-20261202-passives-fix",
      "category": "strategies",
      "kind": "fix",
      "entities": [
        "大帝",
        "卡莱莎",
        "陈",
        "伊奥莱塔·罗素",
        "阿米娅",
        "克莱门莎"
      ],
      "summary": "修复策略被动错误作用于队友",
      "text": "修复以下策略的部分被动在移动端、联防等场景误对其他玩家生效的问题：大帝「加急调派」、卡莱莎「食腐之蝶」、陈「以己之长」、伊奥莱塔·罗素「统御号令」、阿米娅「众志合一」、克莱门莎「崇高牺牲」。"
    },
    {
      "id": "s1-20261202-treasure-fix",
      "category": "strategies",
      "kind": "fix",
      "entities": [
        "寻宝人"
      ],
      "summary": "修复模拟宝藏重复结算",
      "text": "修复宝藏探机生成的模拟宝藏在特定情况下遗留并额外结算资金的问题。"
    },
    {
      "id": "s1-20261202-simulation-fixes",
      "category": "rules",
      "kind": "fix",
      "summary": "模拟刷新、鳍路线和场景修正",
      "text": "修复从同盟大厅重开模拟后敌人配置刷新异常、假想敌：鳍的路径异常、开局动画和射击台交互异常，并优化战斗场景光照。"
    },
    {
      "id": "s1-20261202-loadout",
      "category": "rules",
      "kind": "mechanic",
      "summary": "部分游戏内技能与模组选项可能恢复默认",
      "text": "物资调配处更新后，部分干员的技能和模组选项可能恢复默认，以游戏内物资调配处所示为准。"
    }
  ]
} as const;
export default {...version, season: FROZEN_SEASON};
