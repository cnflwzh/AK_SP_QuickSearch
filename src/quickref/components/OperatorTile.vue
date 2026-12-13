<script setup lang="ts">
import {computed} from 'vue';
import NavigationLink from './NavigationLink.vue';
import {cardLocation} from '../../router/navigation.ts';
import {
  isRetiredPlanOperator,
  resolveOperatorSkill,
  TIER_LABELS,
  type Operator,
} from '../../../data/index.ts';
import {avatarSrc, equipIconSrc} from '../../lib/ui/assets.ts';
import type {PlanOp} from '../../lib/plans/core.ts';
import {settings} from '../../lib/settings/index.ts';
import {color} from '../format.ts';
import {useQuickrefActions} from '../state.ts';
import {inRun, runAltTargets, runSlotMap} from '../planStore.ts';
const props = withDefaults(
  defineProps<{
    operator: Operator;
    extraClass?: string;
    /** 流派阵容显示等阶；已按等阶分栏的盟约页由栏标题说明。 */
    showTier?: boolean;
    /** 传入流派槽位信息时展示精锐、核心、配装与推荐技能角标。 */
    slotMeta?: PlanOp;
    /** 所属内置流派名称（用于解析该流派特化技能覆写）。 */
    buildBase?: string;
  }>(),
  {extraClass: '', showTier: false, slotMeta: undefined, buildBase: undefined},
);
const actions = useQuickrefActions();
const emit = defineEmits<{'edit-retired': []}>();
const blank =
  'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const isMainInRun = computed(() => inRun.value.has(props.operator.name));
const altTargets = computed(
  () => runAltTargets.value.get(props.operator.name) ?? [],
);
const isAltInRun = computed(
  () => !isMainInRun.value && altTargets.value.length > 0,
);
const isCore = computed(
  () =>
    props.slotMeta?.core ||
    (!props.slotMeta &&
      isMainInRun.value &&
      !!runSlotMap.value.get(props.operator.name)?.core),
);
const isElite = computed(
  () =>
    props.slotMeta?.elite ||
    (!props.slotMeta &&
      isMainInRun.value &&
      !!runSlotMap.value.get(props.operator.name)?.elite),
);
const eqList = computed(() => props.slotMeta?.eq.slice(0, 2) ?? []);
const retired = computed(
  () => !!props.slotMeta && isRetiredPlanOperator(props.operator.name),
);
const tileSkill = computed(() =>
  props.slotMeta && !retired.value
    ? resolveOperatorSkill(props.operator.name, {
        slotSkill: props.slotMeta.skill,
        buildName: props.buildBase,
      })
    : undefined,
);
const linkProps = computed(() => {
  if (retired.value)
    return {
      type: 'button',
      'aria-label': `编辑已离池干员${props.operator.name}的槽位`,
      onClick: () => emit('edit-retired'),
    };
  return {
    to: cardLocation('op', props.operator.name),
    activate: () => actions.openDetail('op', props.operator.name),
  };
});
const tileTitle = computed(() =>
  !props.slotMeta && isAltInRun.value
    ? `过渡 / 备选 → 替 ${altTargets.value.join('、')}`
    : undefined,
);
</script>
<template>
  <component
    :is="retired ? 'button' : NavigationLink"
    v-bind="linkProps"
    :class="[
      'tile',
      extraClass,
      {
        inplan: !slotMeta && isMainInRun,
        inalt: !slotMeta && isAltInRun,
        core: isCore,
        el: isElite,
        retired,
      },
    ]"
    :title="tileTitle"
    :data-key="retired ? undefined : `op:${operator.name}`"
    :data-t="operator.tier"
    :data-op="retired ? undefined : operator.name"
    :data-op-skill="
      (settings.showSkillRecommendations || Boolean(slotMeta?.skill)) &&
      tileSkill
        ? tileSkill.meta.index
        : undefined
    ">
    <div class="tile-avatar">
      <img
        :src="avatarSrc(operator.name) || blank"
        alt=""
        width="80"
        height="80"
        loading="lazy"
        decoding="async" />
      <b
        v-if="showTier"
        class="tr"
        :title="`${operator.tier} 阶`"
        :aria-label="`${operator.tier} 阶`">
        {{ TIER_LABELS[operator.tier] }}
      </b>
      <em v-if="isElite" class="tile-el">精锐</em>
      <i
        v-if="
          (settings.showSkillRecommendations || Boolean(slotMeta?.skill)) &&
          tileSkill &&
          tileSkill.profile.skills.length > 1
        "
        :class="['tile-sk', {override: tileSkill.isOverride}]"
        :title="`推荐携带 ${tileSkill.meta.index}技能「${tileSkill.meta.name}」`">
        {{ tileSkill.meta.index }}技
      </i>
      <span v-if="eqList.length" class="tile-eqs">
        <img
          v-for="(eqName, index) in eqList"
          :key="index"
          :src="equipIconSrc(eqName)"
          :alt="eqName"
          :title="eqName"
          width="16"
          height="16" />
      </span>
    </div>
    <span class="tile-name">{{ operator.name }}</span>
    <small v-if="retired" class="retired-label">已离开固定池</small>
    <span v-else class="dots" :aria-label="operator.covenants.join('、')">
      <u
        v-for="name in operator.covenants"
        :key="name"
        :title="name"
        :style="{'--c': color(name)}"></u>
    </span>
  </component>
</template>

<style scoped>
.retired {
  color: inherit;
  font: inherit;
}
.retired .tile-avatar > img {
  filter: grayscale(1);
}
.retired-label {
  font-size: 11px;
  color: var(--ink2);
}
.tile-sk {
  position: absolute;
  left: -2px;
  top: 1px;
  z-index: 1;
  padding: 0 3.5px;
  border-radius: var(--r-2xs);
  background: rgba(15, 23, 32, 0.78);
  color: #ffffff;
  font: 700 9px/1.35 var(--fn);
  font-style: normal;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.55);
  pointer-events: none;
}
.tile-sk.override {
  background: var(--teal);
}
.tile.el.core:has(.tile-sk)::after {
  top: 15px;
  right: 2px;
  left: auto;
}
</style>
