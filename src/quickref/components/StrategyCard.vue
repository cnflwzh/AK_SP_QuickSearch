<script setup lang="ts">
import {strategyTint} from '../../lib/ui/entityColors.ts';
import {computed} from 'vue';
import NavigationLink from './NavigationLink.vue';
import {cardLocation} from '../../router/navigation.ts';
import {isCoreCovenant, type Strategy} from '../../../data/index.ts';
import {portraitSrc} from '../../lib/ui/assets.ts';
import {esc} from '../../lib/ui/dom.ts';
import {fx, hpWidth} from '../format.ts';
import {runStrategies} from '../planStore.ts';
import {useQuickrefActions} from '../state.ts';
import Chip from './Chip.vue';
const props = defineProps<{strategy: Strategy}>();
const actions = useQuickrefActions();
const isPrimary = computed(
  () => runStrategies.value.primary === props.strategy.name,
);
const isRec = computed(() => runStrategies.value.all.has(props.strategy.name));
</script>
<template>
  <NavigationLink
    :to="cardLocation('st', strategy.name)"
    :activate="() => actions.openDetail('st', strategy.name)"
    :data-analytics-card="strategy.name"
    data-analytics-group="策略卡片"
    :class="['oc', 'st-card', {inplan: isRec}]"
    :data-key="`st:${strategy.name}`"
    :style="{'--strategy': strategyTint(strategy.category)}"
    :data-st="strategy.name">
    <div class="h">
      <img
        v-if="portraitSrc(strategy.name)"
        class="sp"
        :src="portraitSrc(strategy.name)"
        alt=""
        width="88"
        height="88"
        loading="lazy"
        decoding="async" />
      <div class="st-meta">
        <div class="st-title-row">
          <b>{{ strategy.name }}</b>
          <Chip
            v-if="isCoreCovenant(strategy.category)"
            kind="cv"
            :name="strategy.category"
            static />
          <span v-else class="tag">{{ strategy.category }}</span>
          <span
            class="tag w st-unlock"
            :class="{t: strategy.unlock === '初始'}">
            {{ strategy.unlock }}
          </span>
          <span v-if="isPrimary" class="inp core">★ 本局首选</span>
          <span v-else-if="isRec" class="inp">✓ 本局备选</span>
        </div>
        <div class="hp" :title="`指挥生命值 ${strategy.hp}`">
          <span>{{ strategy.hp }}</span>
          <div class="trk">
            <div :style="{width: hpWidth(strategy.hp) + '%'}"></div>
          </div>
        </div>
      </div>
    </div>
    <div
      class="tx"
      v-html="
        `<span style='color:var(--ink);font-weight:500'>${esc(strategy.skill)}</span>\u3000${fx(strategy.effect, false)}`
      "></div>
  </NavigationLink>
</template>
