<script setup lang="ts">
import {computed} from 'vue';
import {
  ACTIVE_PLAN_OPERATOR,
  PLAN_OPERATOR,
  STRATEGY,
  TIER_LABELS,
} from '../../../data/index.ts';
import {isActiveSlot} from '../../lib/plans/activeRoster.ts';
import {avatarSrc, equipIconSrc, portraitSrc} from '../../lib/ui/assets.ts';
import {covenantStats, planCost, type PlanOp} from '../../lib/plans/core.ts';
import PlanCovenants from './PlanCovenants.vue';
import {planSlotTier, type PlanIcon} from '../../lib/plans/model.ts';
import PlanEmblem from './PlanEmblem.vue';
import GlossaryText from './GlossaryText.vue';
import RosterChangeNotice from './RosterChangeNotice.vue';
/** 只读的阵容概览：导入预览与对比共用。highlight 中的干员加框（对比时标出两边不同的人） */
const props = withDefaults(
  defineProps<{
    ops: readonly PlanOp[];
    strategy: string;
    strategyAlternates?: readonly string[];
    note?: string;
    layers?: Readonly<Record<string, number>>;
    title?: string;
    icon?: PlanIcon;
    highlight?: ReadonlySet<string> | null;
    compact?: boolean;
    lineupLabel?: string;
  }>(),
  {note: '', layers: () => ({}), title: '', highlight: null, compact: false},
);
const stats = computed(() => covenantStats(props.ops, props.layers));
const cost = computed(() => planCost(props.ops));
const retiredCount = computed(
  () => props.ops.filter((slot) => !isActiveSlot(slot)).length,
);
</script>
<template>
  <div class="pls">
    <div v-if="title" class="pls-t">
      <b class="summary-title">
        <PlanEmblem v-if="icon" :icon="icon" />
        {{ title }}
      </b>
      <span>
        <template v-if="retiredCount">
          {{ ops.length - retiredCount }} 人可用 · {{ retiredCount }} 人已离池
        </template>
        <template v-else>{{ ops.length }} 人</template>
        · {{ stats.filter((s) => s.active).length }} 盟约
      </span>
    </div>
    <RosterChangeNotice :ops="ops" :label="lineupLabel" />
    <div class="pls-ops">
      <span
        v-for="slot in ops"
        :key="slot.name"
        :class="[
          'pls-op',
          {el: slot.elite, core: slot.core, hi: highlight?.has(slot.name)},
        ]"
        :data-t="planSlotTier(slot)"
        :data-op="ACTIVE_PLAN_OPERATOR[slot.name] ? slot.name : undefined"
        :data-op-skill="slot.skill">
        <img
          :src="avatarSrc(slot.name)"
          alt=""
          width="44"
          height="44"
          loading="lazy" />
        <b class="tr">{{ TIER_LABELS[planSlotTier(slot)] }}</b>
        <i v-if="slot.skill" class="pls-sk">{{ slot.skill }}技</i>
        <small>
          <b
            v-if="slot.core"
            class="pl-core-mark"
            title="核心干员"
            aria-label="核心干员">
            ★
          </b>
          {{ slot.name }}
          <span v-if="!ACTIVE_PLAN_OPERATOR[slot.name]">· 已离池</span>
        </small>
        <span v-if="slot.eq.length" class="eqs">
          <img
            v-for="(e, i) in slot.eq"
            :key="i"
            :src="equipIconSrc(e)"
            :data-eq="e"
            alt=""
            width="14"
            height="14" />
        </span>
        <span v-if="slot.alt.length" class="alts">
          <img
            v-for="a in slot.alt"
            :key="a"
            :src="avatarSrc(a)"
            :data-t="PLAN_OPERATOR[a]?.tier"
            :data-op="ACTIVE_PLAN_OPERATOR[a] ? a : undefined"
            :alt="`${a}${ACTIVE_PLAN_OPERATOR[a] ? '' : '，已离池'}`"
            width="14"
            height="14" />
        </span>
      </span>
    </div>
    <div v-if="STRATEGY[strategy]" class="pls-st" :data-st="strategy">
      <span v-if="strategyAlternates?.length">
        策略 {{ 1 + strategyAlternates.length }} · 首选
      </span>
      <img :src="portraitSrc(strategy)" alt="" width="22" height="22" />
      {{ strategy }}
    </div>
    <p v-if="strategyAlternates?.length" class="pls-note">
      备选策略 · {{ strategyAlternates.join('、') }}
    </p>
    <p v-if="note" class="pls-note"><GlossaryText :text="note" /></p>
    <PlanCovenants :stats="stats" :layers="layers" :compact="compact" />
    <div class="pls-c">
      <span>
        招募
        <b>{{ cost.recruit }}</b>
      </span>
      <span>
        装备
        <b>{{ cost.equipment }}</b>
      </span>
    </div>
  </div>
</template>

<style scoped>
.summary-title {
  --emblem-size: 23px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.pls-sk {
  position: absolute;
  left: 2px;
  top: 30px;
  padding: 0 3px;
  border-radius: 3px;
  background: var(--teal);
  color: #ffffff;
  font: 700 9px/1.3 var(--fn);
  font-style: normal;
  pointer-events: none;
}
</style>
