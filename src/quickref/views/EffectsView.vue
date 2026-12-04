<script setup lang="ts">
import {computed, ref} from 'vue';
import {
  ALL_COVENANTS,
  COVENANTS,
  isBannableCovenant,
  isCoreCovenant,
} from '../../../data/index.ts';
import {
  COVENANT_TAGS,
  covenantOverviewSummary,
  type CovenantTagId,
} from '../../lib/season/covenantOverview.ts';
import {OVERVIEW_LAYERS, queryText} from '../../router/location.ts';
import {routeQuery, updateQuery} from '../../router/navigation.ts';
import {color} from '../format.ts';
import {covenantEffectCard} from '../covenantEffect.ts';
import {useQuickrefActions} from '../state.ts';
import {
  clearBans,
  run,
  runStat,
  runBans,
  runFormation,
  toggleBan,
} from '../planStore.ts';
import RunBanner from '../components/RunBanner.vue';
import Segmented from '../components/Segmented.vue';
import SubTabs, {
  type SubTabDirection,
  type SubTabItem,
} from '../components/SubTabs.vue';
import EmptyState from '../components/EmptyState.vue';
import CovenantIcon from '../components/CovenantIcon.vue';
const actions = useQuickrefActions();
const overviews = ALL_COVENANTS.map((name) => ({
  name,
  core: isCoreCovenant(name),
  summary: covenantOverviewSummary(name),
}));
const tagLabels = new Map(COVENANT_TAGS.map(({id, label}) => [id, label]));
const layerLabels = OVERVIEW_LAYERS.map((layers) =>
  layers ? `${layers}层` : '公式',
);
const groups = ['', 'core', 'addon'];
const filter = computed({
  get: () => Math.max(0, groups.indexOf(queryText(routeQuery.value, 'group'))),
  set: (index: number) => {
    void updateQuery({group: groups[index] || null});
  },
});
const panelDir = ref<SubTabDirection>('');
type TagFilter = '' | CovenantTagId;
const tag = computed<TagFilter>({
  get: () =>
    COVENANT_TAGS.find(({id}) => id === queryText(routeQuery.value, 'tag'))
      ?.id ?? '',
  set: (value) => {
    void updateQuery({tag: value || null}, true);
  },
});
const previewLayers = computed(
  () =>
    OVERVIEW_LAYERS.find(
      (layers) => String(layers) === queryText(routeQuery.value, 'layers'),
    ) ?? 0,
);
function selectPreview(index: number): void {
  void updateQuery({layers: OVERVIEW_LAYERS[index] || null}, true);
}
const banEditMode = ref(false);
const filterToRunFx = computed(
  () =>
    queryText(routeQuery.value, 'run') === '1' &&
    !!run.value &&
    runStat.value.size > 0,
);
const scopedCovenants = computed(() =>
  filterToRunFx.value
    ? overviews.filter(({name}) => runStat.value.has(name))
    : overviews,
);
const groupTabs = computed<readonly SubTabItem<number>[]>(() => {
  const all = scopedCovenants.value;
  const coreCount = all.filter(({core}) => core).length;
  return [
    {id: 0, label: '全部', count: all.length},
    {id: 1, label: '核心', count: coreCount},
    {id: 2, label: '附加', count: all.length - coreCount},
  ];
});
const groupCovenants = computed(() =>
  scopedCovenants.value.filter(
    ({core}) => filter.value === 0 || core === (filter.value === 1),
  ),
);
// 数量取自上一级范围，选中一个定位后仍能看见其他定位有多少可选。
const tagTabs = computed<SubTabItem<TagFilter>[]>(() => [
  {id: '', label: '全部', count: groupCovenants.value.length},
  ...COVENANT_TAGS.map((item) => ({
    ...item,
    count: groupCovenants.value.filter(({summary}) =>
      summary.tags.includes(item.id),
    ).length,
  })),
]);
const cards = computed(() =>
  groupCovenants.value
    .filter(({summary}) => !tag.value || summary.tags.includes(tag.value))
    .map(({name, summary}) => {
      const cov = COVENANTS[name],
        stat = runStat.value.get(name);
      const runLayers = runFormation.value?.layers[name] ?? 0;
      return {
        name,
        summary,
        need: cov.need,
        bannable: isBannableCovenant(name),
        stat,
        runLayers,
        banned: runBans.value.includes(name),
        ...covenantEffectCard(cov, previewLayers.value || runLayers),
      };
    }),
);
</script>
<template>
  <RunBanner />
  <div class="fxv">
    <div class="bar fxv-bar">
      <SubTabs
        v-model="filter"
        :items="groupTabs"
        :level="2"
        inline
        aria-label="盟约分类"
        attr="fxf"
        @change="(_, dir) => (panelDir = dir)" />
      <Segmented
        class="fxv-preview"
        aria-label="实战层数预览"
        :labels="layerLabels"
        :active="OVERVIEW_LAYERS.indexOf(previewLayers)"
        attr="fx-layers"
        @change="selectPreview" />
      <button
        v-if="run && runStat.size"
        type="button"
        :class="['run-filter-btn', {on: filterToRunFx}]"
        :aria-pressed="filterToRunFx"
        @click="updateQuery({run: filterToRunFx ? null : '1'}, true)">
        只看本局 {{ runStat.size }}
      </button>
      <button
        type="button"
        :class="['run-ban-btn', {on: banEditMode || runBans.length > 0}]"
        :aria-pressed="banEditMode"
        title="勾选本局随机被 ban 的盟约，同步过滤干员图鉴与流派替补"
        @click="banEditMode = !banEditMode">
        {{
          banEditMode
            ? '完成禁池选择'
            : runBans.length
              ? `本局禁池 ${runBans.length}`
              : '标记本局禁池'
        }}
      </button>
      <button
        v-if="runBans.length"
        type="button"
        class="filter-clear"
        @click="clearBans()">
        清空禁池
      </button>
    </div>
    <SubTabs
      v-model="tag"
      class="fxv-tags"
      :items="tagTabs"
      :level="3"
      aria-label="按效果找盟约"
      attr="fx-tag" />
    <div
      :key="filter"
      :class="['fxg', {'subtab-panel': !!panelDir}]"
      :data-dir="panelDir || undefined">
      <article
        v-for="c in cards"
        :key="c.name"
        :class="[
          'fxc',
          {
            on: c.stat?.active,
            max: c.stat?.bonusActive,
            off: c.stat?.broken,
            ban: c.banned,
          },
        ]"
        :style="{'--c': color(c.name)}">
        <header>
          <button
            type="button"
            class="n"
            :data-cv="c.name"
            :data-analytics-card="c.name"
            data-analytics-group="盟约卡片"
            data-peek="off"
            :title="`查看${c.name}盟约页`"
            @click="actions.openCovenant(c.name)">
            <CovenantIcon :name="c.name" />
            {{ c.name }}
          </button>
          <span class="need">{{ c.need }} 人</span>
          <button
            v-if="c.bannable && (banEditMode || c.banned)"
            type="button"
            :class="['fxc-ban-toggle', {on: c.banned}]"
            :aria-pressed="c.banned"
            :title="
              c.banned ? `解除 ${c.name} 禁池` : `将 ${c.name} 标为本局禁池`
            "
            @click="toggleBan(c.name)">
            {{ c.banned ? '✕ 已禁' : '标禁' }}
          </button>
          <span v-else-if="c.banned" class="ban">被 ban</span>
          <span
            v-if="c.stat || c.runLayers"
            class="mine"
            :title="c.stat?.members.join('、')">
            本局
            <template v-if="c.stat">{{ c.stat.count }} 人</template>
            <template v-if="c.runLayers">
              {{ c.stat ? ' · ' : ' ' }}{{ c.runLayers }} 层
            </template>
          </span>
        </header>
        <div class="fxc-badges">
          <span v-if="previewLayers" class="fxc-preview">
            预览 {{ previewLayers }} 层
          </span>
          <span v-for="id in c.summary.tags" :key="id">
            {{ tagLabels.get(id) }}
          </span>
          <span
            v-for="node in c.summary.milestones"
            :key="node"
            class="fxc-milestone">
            {{ node }}
          </span>
        </div>
        <p v-html="c.effect"></p>
        <p v-if="c.bonus" class="bn">
          <span class="tag a">{{ c.bonusLabel }}</span>
          <span v-html="c.bonus"></span>
        </p>
      </article>
      <EmptyState
        v-if="!cards.length"
        class="fxv-empty"
        message="当前筛选下没有盟约"
        action-label="清空筛选"
        @action="updateQuery({group: null, tag: null, run: null}, true)" />
    </div>
  </div>
</template>

<style scoped>
.fxv-bar,
.fxv-tags {
  margin-bottom: 8px;
}
.fxv-preview {
  flex-wrap: nowrap;
}
.fxv-bar > button,
.fxv-preview :deep(button),
.fxv-tags.is-l3 :deep(button.subtabs-btn),
.fxc header button {
  min-height: 34px;
}
.fxc header,
.fxc-badges {
  flex-wrap: wrap;
  gap: 2px 6px;
}
.fxc-badges {
  display: flex;
  align-items: baseline;
}
.fxc-badges > span {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--surface2);
  color: var(--ink2);
  font-size: 11px;
  line-height: 1.5;
}
.fxc-badges .fxc-milestone {
  background: transparent;
  border-inline-start: 2px solid var(--line2);
  border-radius: 0;
}
.fxc-badges .fxc-preview {
  color: var(--accent);
  background: var(--accent-soft);
  font-weight: 600;
}
.fxv-empty {
  grid-column: 1 / -1;
}
@media (max-height: 600px) {
  .fxv-bar {
    row-gap: 4px;
  }
  .fxv-bar,
  .fxv-tags {
    margin-bottom: 4px;
  }
  .fxc {
    gap: 3px;
    padding-block: 4px;
  }
}
</style>
