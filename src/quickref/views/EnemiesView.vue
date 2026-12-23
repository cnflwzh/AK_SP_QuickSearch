<script setup lang="ts">
import {computed, ref} from 'vue';
import {
  BOUNTIES,
  ENEMY_GEAR_UPDATE,
  ENEMY_ROUND_UPDATE,
  LEADER,
  LEADERS,
  MODES,
  SEASON_META,
  TRAINING,
} from '../../../data/index.ts';
import {patrols} from '../../lib/leaders/leader.ts';
import {queryText} from '../../router/location.ts';
import {routeQuery, updateQuery} from '../../router/navigation.ts';
import {state, useQuickrefActions} from '../state.ts';
import SelectInput, {type SelectOption} from '../components/SelectInput.vue';
import SectionHeading from '../components/SectionHeading.vue';
import StickyToolbar from '../components/StickyToolbar.vue';
import SubTabs, {
  subTabPanelAttrs,
  type SubTabDirection,
  type SubTabItem,
} from '../components/SubTabs.vue';
import EmptyState from '../components/EmptyState.vue';
import EnemyAdjustmentTable from '../components/EnemyAdjustmentTable.vue';
import LeaderRow from '../components/LeaderRow.vue';
import {lazyView} from '../../lib/ui/lazyView.ts';

const actions = useQuickrefActions();
const BountyEnemiesPanel = lazyView(
  () => import('../components/BountyEnemiesPanel.vue'),
);
const TrainingEnemiesPanel = lazyView(
  () => import('../components/TrainingEnemiesPanel.vue'),
);
const LeaderDetail = lazyView(() => import('../components/LeaderDetail.vue'));

type EnemyKind = 'boss' | 'bounty' | 'normal';

/** 敌人页：分「Boss」「悬赏敌人」「普通敌人」三个二级页签 */
const current = computed(() => LEADER[state.leader]);
const enemyKind = computed<EnemyKind>({
  get: () => {
    if (current.value) return 'boss';
    const kind = queryText(routeQuery.value, 'kind');
    if (kind === 'bounty') return 'bounty';
    if (kind === 'normal') return 'normal';
    return 'boss';
  },
  set: (kind) => {
    void updateQuery({kind: kind === 'boss' ? null : kind});
  },
});
const kindTabs: readonly SubTabItem<EnemyKind>[] = [
  {id: 'boss', label: 'Boss', count: LEADERS.length},
  {id: 'bounty', label: '悬赏敌人', count: BOUNTIES.length},
  {id: 'normal', label: '普通敌人', count: TRAINING.length},
];
const kindDir = ref<SubTabDirection>('');
const traitFilter = ref(0);
const listDir = ref<SubTabDirection>('');
const modeTabs: readonly SubTabItem<number>[] = MODES.map((label, id) => ({
  id,
  label,
}));
const modeOptions: readonly SelectOption<number>[] = MODES.map(
  (label, value) => ({value, label}),
);
const traitTabs: readonly SubTabItem<number>[] = [
  '全部',
  '隐秘核心',
  '会巡逻',
  '含飞行怪',
].map((label, id) => ({id, label}));
const filteredLeaders = computed(() =>
  LEADERS.filter((leader) => {
    if (traitFilter.value === 1) return !!leader.hiddenCore;
    if (traitFilter.value === 2) return patrols(leader);
    if (traitFilter.value === 3) {
      return [
        ...leader.stage.escorts,
        ...(leader.hiddenStage?.escorts ?? []),
      ].some((e) => e.fly);
    }
    return true;
  }),
);
</script>
<template>
  <div class="enemies-view">
    <StickyToolbar v-slot="{scrollToAnchor}" aria-label="敌人分类与筛选工具栏">
      <div class="bar enemy-top-bar" data-key="enemy-kind">
        <button
          v-if="current"
          type="button"
          class="enemy-back-pill"
          @click="actions.openLeader('')">
          ‹ Boss 列表
        </button>
        <SubTabs
          v-else
          v-model="enemyKind"
          :items="kindTabs"
          :level="2"
          inline
          aria-label="敌人分类"
          panel-id="enemy-kind-panel"
          attr="enemy-kind"
          @change="
            (_, dir) => {
              kindDir = dir;
              scrollToAnchor();
            }
          " />
        <template v-if="enemyKind === 'boss'">
          <span
            v-if="!current"
            class="enemy-bar-sep enemy-pc-only"
            aria-hidden="true" />
          <SubTabs
            v-model="state.mode"
            :class="{'enemy-pc-only': !current}"
            :items="modeTabs"
            :level="3"
            inline
            aria-label="Boss 难度"
            attr="nud" />
          <SelectInput
            v-if="!current"
            v-model="state.mode"
            class="enemy-mobile-only enemy-mode-select"
            :options="modeOptions"
            compact
            aria-label="Boss 难度" />
          <SubTabs
            v-if="!current"
            v-model="traitFilter"
            class="enemy-pc-only"
            :items="traitTabs"
            :level="3"
            inline
            overflow="scroll"
            aria-label="Boss 特性筛选"
            attr="ldf"
            @change="
              (_, dir) => {
                listDir = dir;
                scrollToAnchor();
              }
            " />
          <span class="cnt enemy-round-cnt">
            <template v-if="!current && traitFilter">
              {{ filteredLeaders.length }}/{{ LEADERS.length }} ·
            </template>
            第 {{ SEASON_META.roundLimits.standard }} 回合 · 极速第
            {{ SEASON_META.roundLimits.fast }} 回合
          </span>
        </template>
      </div>
      <div
        v-if="!current && enemyKind === 'boss'"
        class="enemy-mobile-only enemy-mobile-traits">
        <SubTabs
          v-model="traitFilter"
          :items="traitTabs"
          :level="3"
          variant="ghost"
          overflow="scroll"
          inline
          aria-label="Boss 特性筛选"
          @change="
            (_, dir) => {
              listDir = dir;
              scrollToAnchor();
            }
          " />
      </div>
      <div
        v-if="!current && enemyKind === 'bounty'"
        id="enemy-bounty-toolbar-slot"
        class="enemy-bounty-slot" />
    </StickyToolbar>

    <div
      :key="current ? `boss:${current.id}` : enemyKind"
      v-bind="subTabPanelAttrs('enemy-kind-panel', enemyKind)"
      :class="{'subtab-panel': !current && !!kindDir}"
      :data-dir="!current ? kindDir || undefined : undefined">
      <details
        v-if="!current && enemyKind !== 'bounty' && ENEMY_ROUND_UPDATE"
        class="enemy-round-update">
        <summary>{{ ENEMY_ROUND_UPDATE.summary }}</summary>
        <div class="enemy-update-body">
          <EnemyAdjustmentTable
            :table="ENEMY_ROUND_UPDATE.enemyTable"
            :label="ENEMY_ROUND_UPDATE.summary" />
          <template v-if="ENEMY_GEAR_UPDATE">
            <SectionHeading :title="ENEMY_GEAR_UPDATE.summary" variant="dot" />
            <EnemyAdjustmentTable
              :table="ENEMY_GEAR_UPDATE.enemyTable"
              :label="ENEMY_GEAR_UPDATE.summary" />
          </template>
        </div>
      </details>
      <template v-if="enemyKind === 'boss'">
        <LeaderDetail v-if="current" :key="current.id" :leader="current" />
        <div
          v-else
          :key="traitFilter"
          :class="['lwl', {'subtab-panel': !!listDir}]"
          :data-dir="listDir || undefined"
          data-key="list">
          <LeaderRow
            v-for="(leader, index) in filteredLeaders"
            :key="leader.id"
            :leader="leader"
            :mode="state.mode"
            :index="index" />
          <EmptyState
            v-if="!filteredLeaders.length"
            message="没有符合该筛选条件的 Boss"
            action-label="显示全部 Boss"
            @action="traitFilter = 0" />
        </div>
      </template>
      <BountyEnemiesPanel
        v-else-if="enemyKind === 'bounty'"
        toolbar-target="#enemy-bounty-toolbar-slot" />
      <TrainingEnemiesPanel v-else />
    </div>
  </div>
</template>

<style scoped>
.enemy-round-update {
  margin-bottom: 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: var(--surface);
  font-size: 13px;
}
.enemy-round-update > summary {
  min-height: 36px;
  padding: 8px 10px;
  color: var(--teal);
  font-weight: 600;
  cursor: pointer;
}
.enemy-update-body {
  display: grid;
  gap: 8px;
  padding: 0 10px 8px;
}
.enemy-top-bar {
  align-items: center;
  gap: 7px;
}
.enemy-bar-sep {
  width: 1px;
  height: 18px;
  background: var(--line2);
  opacity: 0.65;
  flex: none;
}
.enemy-back-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 34px;
  padding: 4px 11px;
  border-radius: 999px;
  border: 1px solid var(--line2);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    color 0.15s ease,
    transform 0.16s var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1));
}
.enemy-back-pill:active {
  transform: scale(0.96);
  transition-duration: 0.06s;
}
.enemy-back-pill:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}
.enemy-bounty-slot:empty {
  display: none;
}
.enemy-mobile-only {
  display: none;
}
@container quickref-view (max-width: 680px) {
  .enemy-top-bar {
    flex-wrap: nowrap;
    gap: 5px;
  }
  .enemy-pc-only,
  .enemy-round-cnt {
    display: none !important;
  }
  .enemy-mobile-only {
    display: block;
  }
  .enemy-mode-select {
    display: inline-flex;
    margin-inline-start: auto;
    flex: none;
  }
  .enemy-mobile-traits {
    padding-top: 2px;
    border-top: 1px dashed color-mix(in srgb, var(--line2) 45%, var(--line));
  }
}
@container quickref-view (max-width: 720px) {
  .enemy-bar-sep {
    display: none;
  }
}
@media (max-height: 600px) {
  .enemy-round-update {
    margin-bottom: 4px;
  }
  .enemy-round-update > summary {
    min-height: 34px;
    padding-block: 6px;
  }
  .enemy-round-cnt {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .enemy-back-pill {
    transition: none !important;
  }
}
:global(:root[data-motion='reduce'] .enemy-back-pill) {
  transition: none !important;
}
</style>
