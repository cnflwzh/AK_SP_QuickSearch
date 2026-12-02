import type {PatchNote} from '../types.ts';

// 这四项对应卡尔顿的受伤分支。召唤物本体被击倒时另有独立的结算分支。
export const DECEMBER_HOTFIX_NOTES: readonly PatchNote[] = [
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
