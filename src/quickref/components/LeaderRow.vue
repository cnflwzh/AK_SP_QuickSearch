<script lang="ts">
import {LEADERS} from '../../../data/index.ts';
const maxLeaderHp = LEADERS[0]?.hp.map((_, mode) => Math.max(...LEADERS.map((leader) => leader.hp[mode]))) ?? [];
</script>
<script setup lang="ts">
import {computed} from 'vue';
import type {Leader} from '../../../data/index.ts';
import {leaderSrc} from '../../lib/ui/assets.ts';
import {wan} from '../../lib/ui/dom.ts';
import {damageClass, patrols} from '../../lib/leaders/leader.ts';
import {runLeaderKey} from '../planStore.ts';
import {useQuickrefActions} from '../state.ts';
/** 领袖列表的一行：点开进入详情。生命条按同难度全部领袖的最大值缩放 */
import {leaderDestination} from '../../router/navigation.ts';
import NavigationLink from './NavigationLink.vue';
import GlossaryText from './GlossaryText.vue';
const props = defineProps<{leader: Leader; mode: number; index?: number}>();
const {openLeader} = useQuickrefActions();
const hp = computed(() => props.leader.hp[props.mode]);
const max = computed(() => maxLeaderHp[props.mode]);
const isRunLeader = computed(() => runLeaderKey.value === props.leader.name);
</script>
<template>
  <NavigationLink
    :to="leaderDestination(leader.name)"
    :activate="() => openLeader(leader.name)"
    :data-analytics-card="leader.name"
    data-analytics-group="Boss 卡片"
    :class="['lwr', {'is-run-leader': isRunLeader}]"
    :data-key="`ld:${leader.name}`"
    :style="{'--i': index ?? 0}">
    <img
      class="lw-pic"
      :src="leaderSrc(leader.name)"
      alt=""
      width="48"
      height="48"
      loading="lazy"
      decoding="async" />
    <span class="lwr-t">
      <b>{{ leader.name }}</b>
      <span class="row">
        <i v-if="isRunLeader" class="lwb run">本局</i>
        <i
          v-for="damage in leader.damage"
          :key="damage"
          :class="['ldt', damageClass(damage)]">
          <GlossaryText :text="damage" :focusable="false" />
        </i>
        <i v-if="patrols(leader)" class="lwb pt"><GlossaryText text="巡逻" :focusable="false" /></i>
        <i v-if="leader.hiddenCore" class="lwb hc"><GlossaryText text="隐秘核心" :focusable="false" /></i>
      </span>
      <GlossaryText
        class="lwr-sub"
        :focusable="false"
        :text="`${leader.profile.attackMode} · ${leader.profile.targeting}`" />
    </span>
    <span class="lwr-hp">
      <b>{{ wan(hp) }}</b>
      <span class="trk">
        <i :key="mode" :style="{width: (hp / max) * 100 + '%'}"></i>
      </span>
    </span>
    <span class="go" aria-hidden="true">›</span>
  </NavigationLink>
</template>
