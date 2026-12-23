<script setup lang="ts">
import {computed, ref} from 'vue';
import type {Covenant} from '../../data/index.ts';
import SectionHeading from '../quickref/components/SectionHeading.vue';
import EnemyAdjustmentTable from '../quickref/components/EnemyAdjustmentTable.vue';
import type {DiffCategory} from './comparison.ts';
import type {PatchNoteShowcaseItem} from './infographic.ts';
import {formatDiffPlainHtml} from './tokenDiff.ts';

const props = withDefaults(
  defineProps<{
    items: readonly PatchNoteShowcaseItem[];
    covenants: Readonly<Record<string, Covenant>>;
    reversed?: boolean;
    layout?: 'list' | 'grid' | 'tables';
  }>(),
  {
    reversed: false,
    layout: 'list',
  },
);

const emit = defineEmits<{
  inspectEntity: [category: DiffCategory, name: string, key?: string];
}>();

const NOTE_KIND_META = {
  fix: {label: '修复', cls: 'is-fix'},
  tuning: {label: '调优', cls: 'is-tuning'},
  mechanic: {label: '机制', cls: 'is-mechanic'},
} as const;

const CATEGORY_LABEL: Readonly<Record<DiffCategory, string>> = {
  covenants: '盟约',
  strategies: '策略',
  equipment: '装备',
  operators: '干员',
  rules: '规则',
};

const expanded = ref(false);
const hasEnemyTable = computed(() =>
  props.items.some((item) => item.enemyTable),
);
const PREVIEW_LIMIT = 6;
const visibleItems = computed(() =>
  expanded.value || props.items.length <= PREVIEW_LIMIT
    ? props.items
    : props.items.slice(0, PREVIEW_LIMIT),
);
</script>

<template>
  <section class="ig-card" aria-label="版本机制修正与 Bug 修复">
    <SectionHeading
      :title="hasEnemyTable ? '敌人调整与机制修复' : '机制修正与 Bug 修复'"
      :count="`${items.length} 项`"
      :desc="
        reversed
          ? '当前为反向查看，下列为较新版本引入的修正'
          : hasEnemyTable
            ? '按回合查涨跌，按装备查加成'
            : '面板文字外的联机修复、召唤物 AI 与跨系统联动修正'
      "
      accent="var(--teal)"
      variant="bar"
      :level="3" />

    <div :class="['pn-list', 'is-' + layout, {'is-open': expanded}]">
      <div
        v-for="item in visibleItems"
        :key="item.id"
        :class="[
          'pn-item',
          NOTE_KIND_META[item.kind].cls,
          {'has-exclusions': item.enemyTable?.excluded},
        ]">
        <div class="pn-head">
          <span :class="['pn-kind', NOTE_KIND_META[item.kind].cls]">
            {{ NOTE_KIND_META[item.kind].label }}
          </span>
          <span class="pn-cat">{{ CATEGORY_LABEL[item.category] }}</span>
          <b v-if="item.summary" class="pn-sum">{{ item.summary }}</b>
        </div>
        <EnemyAdjustmentTable
          v-if="item.enemyTable"
          :table="item.enemyTable"
          :label="item.summary" />
        <p
          v-else
          class="pn-text"
          v-html="formatDiffPlainHtml(item.text, covenants)"></p>
        <div v-if="item.targets.length" class="pn-targets">
          <button
            v-for="target in item.targets"
            :key="target.key"
            type="button"
            class="pn-target-pill"
            @click="
              emit('inspectEntity', target.category, target.name, target.key)
            ">
            {{ target.name }} ▸
          </button>
        </div>
      </div>
    </div>

    <button
      v-if="items.length > PREVIEW_LIMIT"
      type="button"
      class="pn-toggle"
      @click="expanded = !expanded">
      {{
        expanded
          ? '收起部分修正'
          : `展开其余 ${items.length - PREVIEW_LIMIT} 项修正`
      }}
    </button>
  </section>
</template>

<style scoped>
.pn-list {
  display: grid;
  gap: 8px;
  max-height: 310px;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: 2px;
}
.pn-list.is-grid {
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  max-height: none;
  overflow-y: visible;
}
.pn-list.is-open,
.pn-list.is-tables {
  max-height: none;
  overflow-y: visible;
}
@container diff-view (min-width: 680px) {
  .pn-list.is-tables {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .is-tables .has-exclusions:last-child {
    grid-column: 2;
    grid-row: 1 / span 2;
  }
}
@container diff-view (max-width: 820px) {
  .pn-list {
    max-height: none;
    overflow-y: visible;
    padding-right: 0;
  }
}

.pn-item {
  display: grid;
  align-content: start;
  min-width: 0;
  gap: 5px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--line);
  border-left-width: 3px;
  background: var(--surface2);
}
.pn-item.is-fix {
  border-left-color: var(--teal);
}
.pn-item.is-tuning {
  border-left-color: var(--accent);
}
.pn-item.is-mechanic {
  border-left-color: var(--green);
}
.pn-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  font-size: 12.5px;
}
.pn-kind {
  font-family: var(--fn);
  font-size: 11px;
  font-weight: 700;
  padding: 0 6px;
  border-radius: 4px;
}
.pn-kind.is-fix {
  background: var(--teal-soft);
  color: var(--teal);
}
.pn-kind.is-tuning {
  background: var(--accent-soft);
  color: var(--accent);
}
.pn-kind.is-mechanic {
  background: var(--df-add-bg-strong);
  color: var(--df-add-ink);
}
.pn-cat {
  font-size: 11px;
  padding: 0 5px;
  border-radius: 4px;
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--ink3);
}
.pn-sum {
  font-size: 12.5px;
  color: var(--ink);
}
.pn-text {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--ink2);
}
.pn-targets {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.pn-target-pill {
  min-height: 34px;
  padding: 2px 10px;
  border-radius: 999px;
  border: 1px solid var(--line2);
  background: var(--surface);
  color: var(--teal);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.pn-target-pill:hover {
  border-color: var(--accent);
  color: var(--accent);
}
.pn-toggle {
  min-height: 34px;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px dashed var(--line2);
  background: transparent;
  color: var(--teal);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.pn-toggle:hover {
  border-color: var(--accent);
  color: var(--accent);
}

@media (max-height: 600px) {
  .pn-list {
    max-height: 210px;
  }
}
</style>
