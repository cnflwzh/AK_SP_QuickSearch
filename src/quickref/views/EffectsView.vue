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
import SiteIcon from '../../lib/ui/SiteIcon.vue';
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
import Segmented from '../components/Segmented.vue';
import SelectInput, {type SelectOption} from '../components/SelectInput.vue';
import StickyToolbar from '../components/StickyToolbar.vue';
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
const layerSelectOptions: readonly SelectOption<number>[] = OVERVIEW_LAYERS.map(
  (layers) => ({
    value: layers,
    label: layers ? `${layers} 层预览` : '公式预览',
  }),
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
function selectPreviewValue(layers: number): void {
  void updateQuery({layers: layers || null}, true);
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
// 数量取自上一级范围；首项使用「不限」省去与上方「全部 26」纵向重复。
const tagTabs = computed<SubTabItem<TagFilter>[]>(() => [
  {id: '', label: '不限'},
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
  <div class="fxv">
    <StickyToolbar v-slot="{scrollToAnchor}" aria-label="速览筛选与预览工具栏">
      <div class="bar fxv-bar">
        <SubTabs
          v-model="filter"
          :items="groupTabs"
          :level="2"
          inline
          aria-label="盟约分类"
          attr="fxf"
          @change="
            (_, dir) => {
              panelDir = dir;
              scrollToAnchor();
            }
          " />
        <span class="fxv-sep" aria-hidden="true" />
        <span class="fxv-pc-only fxv-preview-label">层数预览</span>
        <Segmented
          class="fxv-preview fxv-pc-only"
          aria-label="实战层数预览"
          :labels="layerLabels"
          :active="OVERVIEW_LAYERS.indexOf(previewLayers)"
          attr="fx-layers"
          @change="selectPreview" />
        <SelectInput
          class="fxv-mobile-only fxv-mobile-preview"
          :model-value="previewLayers"
          :options="layerSelectOptions"
          :default-value="0"
          idle-label="公式"
          compact
          highlight-active
          aria-label="实战层数预览"
          @update:model-value="selectPreviewValue" />
        <div class="fxv-actions">
          <button
            v-if="run && runStat.size"
            type="button"
            :class="['run-filter-btn', {on: filterToRunFx}]"
            :aria-pressed="filterToRunFx"
            @click="
              updateQuery({run: filterToRunFx ? null : '1'}, true);
              scrollToAnchor();
            ">
            <span class="fxv-pc-text">只看本局 {{ runStat.size }}</span>
            <span class="fxv-mobile-text">本局 {{ runStat.size }}</span>
          </button>
          <button
            type="button"
            :class="['run-ban-btn', {on: banEditMode || runBans.length > 0}]"
            :aria-pressed="banEditMode"
            title="勾选本局随机被 ban 的盟约，同步过滤干员图鉴与流派替补"
            @click="banEditMode = !banEditMode">
            <SiteIcon class="fxv-pc-only" name="ban" />
            <span class="fxv-pc-text">
              {{
                banEditMode
                  ? '完成禁池选择'
                  : runBans.length
                    ? `本局禁池 ${runBans.length}`
                    : '标记本局禁池'
              }}
            </span>
            <span class="fxv-mobile-text">
              {{
                banEditMode
                  ? '完成'
                  : runBans.length
                    ? `禁池 ${runBans.length}`
                    : '禁池'
              }}
            </span>
          </button>
          <button
            v-if="runBans.length"
            type="button"
            class="filter-clear fxv-pc-only"
            @click="clearBans()">
            清空禁池
          </button>
        </div>
      </div>
      <div class="fxv-tag-strip">
        <span class="fxv-tag-label" aria-hidden="true">定位</span>
        <SubTabs
          v-model="tag"
          class="fxv-tags"
          :items="tagTabs"
          :level="3"
          variant="ghost"
          overflow="scroll"
          inline
          aria-label="按效果找盟约"
          attr="fx-tag"
          @change="
            (_, dir) => {
              panelDir = dir;
              scrollToAnchor();
            }
          " />
      </div>
    </StickyToolbar>
    <div
      :key="`${filter}:${tag}`"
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
            class="fxc-open"
            :aria-label="`查看${c.name}盟约详情，${c.need} 人激活`"
            :data-cv="c.name"
            :data-analytics-card="c.name"
            data-analytics-group="盟约卡片"
            data-peek="off"
            :title="`查看${c.name}盟约页`"
            @click="actions.openCovenant(c.name)">
            <CovenantIcon :name="c.name" emblem />
            <span class="fxc-identity">
              <span class="fxc-title">
                <strong>{{ c.name }}</strong>
                <span class="fxc-need">{{ c.need }} 人激活</span>
              </span>
              <span class="fxc-roles">
                <span v-for="id in c.summary.tags" :key="id">
                  {{ tagLabels.get(id) }}
                </span>
              </span>
            </span>
            <SiteIcon class="fxc-go" name="next" />
          </button>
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
        <div
          v-if="previewLayers || c.summary.milestones.length"
          class="fxc-badges">
          <span v-if="previewLayers" :key="previewLayers" class="fxc-preview">
            预览 {{ previewLayers }} 层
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
.fxv-bar {
  align-items: center;
  gap: 7px;
}
.fxv-sep {
  width: 1px;
  height: 18px;
  background: var(--line2);
  opacity: 0.65;
  flex: none;
}
.fxv-actions {
  margin-inline-start: auto;
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.fxv-preview {
  flex-wrap: nowrap;
}
.fxv-tag-strip {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding-top: 1px;
}
.fxv-preview-label,
.fxv-tag-label {
  flex: none;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--ink3);
  padding-inline-start: 2px;
}
.fxv-tags {
  flex: 1 1 auto;
  min-width: 0;
}
.fxv-actions .run-ban-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.fxv-actions > button,
.fxv-preview :deep(button),
.fxv-tags.is-l3 :deep(button.subtabs-btn),
.fxc header button {
  min-height: 34px;
}
.fxv-mobile-only,
.fxv-mobile-text {
  display: none;
}
@container quickref-view (max-width: 680px) {
  .fxv-bar {
    flex-wrap: nowrap;
    gap: 5px;
    row-gap: 4px;
  }
  .fxv-sep,
  .fxv-pc-only,
  .fxv-pc-text,
  .fxv-tag-label {
    display: none !important;
  }
  .fxv-mobile-only {
    display: inline-flex;
    flex: none;
  }
  .fxv-mobile-text {
    display: inline;
  }
  .fxv-actions {
    margin-inline-start: auto;
    flex-wrap: nowrap;
    gap: 4px;
  }
  .fxv-actions > button {
    padding-inline: 8px;
    font-size: 12px;
  }
  .fxv-tag-strip {
    padding-top: 2px;
  }
}
/* 速览把名称、人数和定位合在一个可点区域。正文中的术语仍可长按。 */
.fxg {
  gap: 12px;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
}
.fxc {
  --fx-inset: 14px;
  --fx-gap: 9px;
  border-left-width: 1px;
  padding-bottom: var(--fx-inset);
  transition:
    border-color 0.16s ease,
    box-shadow 0.16s ease;
}
.fxc:not(.on) {
  border-left-color: var(--line);
}
.fxc header {
  gap: 4px;
  padding: 0 10px 0 12px;
  background: linear-gradient(
    110deg,
    color-mix(in srgb, var(--c) 9%, transparent),
    transparent 90%
  );
  border-color: color-mix(in srgb, var(--c) 10%, var(--line));
}
.fxc-open {
  display: flex;
  flex: 1 1 156px;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 10px 0;
  border: none;
  background: none;
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.fxc-open :deep(.cv-emblem) {
  --cv-emblem-size: 42px;
  border-radius: var(--r-sm);
  background: linear-gradient(
    145deg,
    var(--c),
    color-mix(in srgb, var(--c) 65%, #121a24)
  );
  border: 0;
  box-shadow: inset 0 0 0 1px #0001;
}
.fxc-identity {
  flex: 1;
  min-width: 0;
  line-height: 1.4;
}
.fxc-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px 8px;
}
.fxc-title strong {
  font-size: 16px;
}
.fxc-need {
  color: var(--ink2);
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
}
.fxc-roles {
  display: block;
  margin-top: 2px;
  color: var(--ink3);
  font-size: 11.5px;
}
.fxc-roles span {
  display: inline-block;
}
.fxc-roles span + span::before {
  content: '';
  display: inline-block;
  width: 3px;
  height: 3px;
  border-radius: var(--r-pill);
  vertical-align: middle;
  background: currentColor;
  margin-inline: 4px;
}
.fxc-go {
  color: var(--ink3);
  transition:
    color 0.16s,
    transform 0.16s var(--ease-spring);
}
.fxc-open:focus-visible {
  outline-offset: 0;
}
.fxc:focus-within {
  border-color: var(--c);
}
@media (hover: hover) {
  .fxc:has(.fxc-open:hover) {
    border-color: color-mix(in srgb, var(--c) 68%, var(--line));
    box-shadow:
      var(--shadow),
      0 4px 14px -8px color-mix(in srgb, var(--c) 42%, transparent);
  }
  .fxc-open:hover .fxc-go {
    color: var(--ink);
  }
}
.fxc-open:active {
  color: var(--teal);
}
.fxc .mine {
  margin-bottom: 6px;
}
.fxc p {
  color: color-mix(in srgb, var(--ink2) 67%, var(--ink));
  line-height: 1.65;
}
.fxc p.bn {
  border-top-color: var(--line);
}
.fxc .bn .tag {
  font-size: 11.5px;
  font-weight: 700;
  border: none;
  color: var(--accent);
  background: var(--accent-soft);
  border-radius: var(--r-xs);
}
.fxc-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.fxc-badges > span {
  padding: 2px 6px;
  border-radius: var(--r-xs);
  font-size: 11.5px;
  line-height: 1.4;
  font-weight: 500;
  color: var(--teal);
  background: var(--teal-soft);
}
.fxc-badges .fxc-preview {
  color: var(--accent);
  background: var(--accent-soft);
}
:global(:root[data-motion='reduce'] .fxc-preview) {
  animation: none;
}
@media (prefers-reduced-motion: no-preference) {
  .fxc-preview {
    animation: fx-preview-in 0.15s ease;
  }
  @media (hover: hover) {
    :global(:root:not([data-motion='reduce']) .fxc-open:hover .fxc-go) {
      transform: translateX(3px);
    }
  }
}
@keyframes fx-preview-in {
  from {
    opacity: 0.35;
    transform: translateY(2px);
  }
}
.fxv-empty {
  grid-column: 1 / -1;
}
@container quickref-view (max-width: 820px) {
  .fxv-preview-label {
    display: none;
  }
  .fxg {
    gap: 9px;
  }
  .fxc {
    --fx-gap: 6px;
    --fx-inset: 11px;
  }
  .fxc header {
    padding-inline: var(--fx-inset);
  }
  .fxc-open {
    padding-block: 7px;
  }
  .fxc-open :deep(.cv-emblem) {
    --cv-emblem-size: 36px;
  }
  .fxc p {
    line-height: 1.55;
  }
}
@media (max-height: 600px) {
  .fxv-bar {
    row-gap: 4px;
  }
  .fxg {
    gap: 7px;
  }
  .fxc {
    --fx-gap: 5px;
    --fx-inset: 9px;
  }
  .fxc-open {
    padding-block: 4px;
    gap: 7px;
  }
  .fxc-open :deep(.cv-emblem) {
    --cv-emblem-size: 34px;
  }
  .fxc-roles {
    margin: 0;
    font-size: 11px;
  }
  .fxc-title strong {
    font-size: 15px;
  }
  .fxc p {
    line-height: 1.5;
  }
}
</style>
