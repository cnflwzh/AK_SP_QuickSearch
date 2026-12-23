<script setup lang="ts">
import {computed, ref, watch} from 'vue';
import type {CovenantRosterNode} from './infographic.ts';
import {buildSeasonDiffInfographic} from './infographic.ts';
import type {DiffCategory, SeasonVisualComparison} from './comparison.ts';
import SectionHeading from '../quickref/components/SectionHeading.vue';
import CovenantCurvePanel from './CovenantCurvePanel.vue';
import PatchNotesPanel from './PatchNotesPanel.vue';
import StrategyDiffPanel from './StrategyDiffPanel.vue';
import OperatorTierPanel from './OperatorTierPanel.vue';
import EquipmentRulePanel from './EquipmentRulePanel.vue';
import EnemyRulePanel from './EnemyRulePanel.vue';

const props = defineProps<{
  comparison: SeasonVisualComparison;
  fromLabel: string;
  toLabel: string;
  totalChanges: number;
}>();

const data = computed(() => buildSeasonDiffInfographic(props.comparison));

const emit = defineEmits<{
  selectCategory: [category: DiffCategory | 'all'];
  inspectEntity: [category: DiffCategory, name: string, key?: string];
}>();

// 左侧盟约矩阵与右侧曲线选择器共享当前选中曲线。
const activeCurveKey = ref('');

watch(
  () => data.value.covenantCurves,
  (curves) => {
    if (!curves.some((c) => c.key === activeCurveKey.value)) {
      activeCurveKey.value = curves[0]?.key ?? '';
    }
  },
  {immediate: true},
);

const firstCurveByCovenant = computed(() => {
  const map = new Map<string, string>();
  for (const curve of data.value.covenantCurves) {
    if (!map.has(curve.name)) map.set(curve.name, curve.key);
  }
  return map;
});

const activeCurveCovenant = computed(
  () =>
    data.value.covenantCurves.find((c) => c.key === activeCurveKey.value)
      ?.name ?? '',
);

function onClickCovenantNode(node: CovenantRosterNode): void {
  const curveKey = firstCurveByCovenant.value.get(node.name);
  if (curveKey) {
    activeCurveKey.value = curveKey;
    return;
  }
  emit('inspectEntity', 'covenants', node.name, node.key);
}

/* ---------- 各面板按实际变动自适应编排，零变动不占屏 ---------- */
const hasStrategyChanges = computed(() => data.value.strategyDeltas.length > 0);
const strategyWideLayout = computed(
  () =>
    data.value.strategyDeltas.length > 8 ||
    (data.value.strategyHpChanges.length > 0 &&
      data.value.strategySkillOnlyChanges.length > 0 &&
      data.value.strategyDeltas.length >= 6),
);

// 逐档数据需要完整表宽，独立敌人补丁放在速览下方，避免藏在侧栏滚动区内。
const showEnemyTablesFirst = computed(
  () =>
    !hasStrategyChanges.value &&
    data.value.patchNoteItems.some((item) => item.enemyTable),
);
const firstRowRight = computed<'strategy' | 'notes' | 'none'>(() => {
  if (showEnemyTablesFirst.value) return 'none';
  if (hasStrategyChanges.value && !strategyWideLayout.value) return 'strategy';
  if (data.value.patchNoteItems.length > 0) return 'notes';
  return 'none';
});

const showOperatorSection = computed(
  () =>
    data.value.operatorTiers.some(
      (t) =>
        t.replacements.length ||
        t.addedOps.length ||
        t.removedOps.length ||
        t.shiftedInOps.length ||
        t.modifiedOps.length,
    ) || data.value.additionalOperatorChanges.length > 0,
);

const showEquipmentRuleSection = computed(
  () =>
    data.value.hasDispatchChanges ||
    data.value.comboDiffs.length > 0 ||
    data.value.equipmentChanges.length > 0,
);

const showEnemyRuleSection = computed(
  () =>
    data.value.leaderDeltas.length > 0 ||
    data.value.bountyChanges.length > 0 ||
    data.value.ruleChanges.length > 0,
);
</script>

<template>
  <div class="ig-root">
    <!-- 0. 顶层一图读懂速览卡 + 数据驱动核心 KPI -->
    <section class="ig-card ig-hero-card" aria-label="版本更新核心要点">
      <div class="ig-hero-head">
        <div>
          <span class="kicker">VISUAL SUMMARY · 一图读懂</span>
          <h2 class="ig-hero-title">
            {{ fromLabel }}
            <span class="ig-arrow">➔</span>
            {{ toLabel }}
          </h2>
        </div>
        <div class="ig-hero-actions">
          <a
            v-if="data.leaderDeltas.length"
            class="ig-more-link"
            href="#boss-health">
            领袖生命对比 ↓
          </a>
          <button
            type="button"
            class="btn p"
            @click="emit('selectCategory', 'all')">
            查看全部 {{ totalChanges }} 项逐条对比 ▸
          </button>
        </div>
      </div>

      <ul v-if="data.headlines.length" class="ig-headlines">
        <li v-for="(line, idx) in data.headlines" :key="idx">
          {{ line }}
        </li>
      </ul>

      <div v-if="data.macroKpis.length" class="ig-kpi-grid">
        <div
          v-for="kpi in data.macroKpis"
          :key="kpi.label"
          :class="['ig-kpi', {changed: kpi.changed}]">
          <span class="ig-kpi-label">{{ kpi.label }}</span>
          <div class="ig-kpi-vals">
            <span class="ig-kpi-old">{{ kpi.before }}</span>
            <i class="ig-kpi-arr" aria-hidden="true">→</i>
            <b class="ig-kpi-new">{{ kpi.after }}</b>
          </div>
          <span :class="['ig-kpi-delta', `is-${kpi.tone}`]">
            {{ kpi.deltaText }}
          </span>
        </div>
      </div>
    </section>

    <PatchNotesPanel
      v-if="showEnemyTablesFirst"
      layout="tables"
      :items="data.patchNoteItems"
      :covenants="comparison.mergedCovenants"
      :reversed="data.reversedNotes"
      @inspect-entity="
        (cat, name, key) => emit('inspectEntity', cat, name, key)
      " />

    <!-- 1. 第一排：五大模块改动规模分布 + 智能右栏（少量策略 / 机制修正 / 无内容时单栏铺满） -->
    <div :class="['ig-grid-2', {'is-single': firstRowRight === 'none'}]">
      <section class="ig-card" aria-label="各模块变更规模分布">
        <SectionHeading
          title="各模块改动规模分布"
          desc="点击任一模块直达对应逐条对比"
          accent="var(--accent)"
          variant="bar"
          :level="3" />

        <div class="ig-mod-list">
          <button
            v-for="bar in data.moduleBars"
            :key="bar.id"
            type="button"
            class="ig-mod-row"
            @click="emit('selectCategory', bar.id)">
            <div class="ig-mod-top">
              <b>{{ bar.label }}</b>
              <span class="ig-mod-counts">
                <em v-if="bar.added" class="c-add">+{{ bar.added }}新</em>
                <em v-if="bar.modified" class="c-mod">~{{ bar.modified }}改</em>
                <em v-if="bar.removed" class="c-del">−{{ bar.removed }}移</em>
                <em v-if="!bar.totalChanges" class="muted">无变动</em>
              </span>
              <span class="ig-mod-pct">
                {{ bar.totalChanges }}/{{ bar.poolTotal }}（{{
                  bar.changePercent
                }}%）▸
              </span>
            </div>
            <div class="ig-stack-track" aria-hidden="true">
              <span
                v-if="bar.added"
                class="seg-add"
                :style="{
                  width: `${(bar.added / Math.max(1, bar.poolTotal)) * 100}%`,
                }"></span>
              <span
                v-if="bar.modified"
                class="seg-mod"
                :style="{
                  width: `${(bar.modified / Math.max(1, bar.poolTotal)) * 100}%`,
                }"></span>
              <span
                v-if="bar.removed"
                class="seg-del"
                :style="{
                  width: `${(bar.removed / Math.max(1, bar.poolTotal)) * 100}%`,
                }"></span>
            </div>
          </button>
        </div>

        <div class="ig-legend">
          <span>
            <i class="dot add"></i>
            新增入池
          </span>
          <span>
            <i class="dot mod"></i>
            数值/机制调整
          </span>
          <span>
            <i class="dot del"></i>
            轮换移出
          </span>
          <span>
            <i class="dot idle"></i>
            保留未变
          </span>
        </div>
      </section>

      <StrategyDiffPanel
        v-if="firstRowRight === 'strategy'"
        layout="compact"
        :total-count="data.strategyDeltas.length"
        :hp-changes="data.strategyHpChanges"
        :skill-only-changes="data.strategySkillOnlyChanges"
        @select-category="(cat) => emit('selectCategory', cat)"
        @inspect-entity="
          (cat, name, key) => emit('inspectEntity', cat, name, key)
        " />

      <PatchNotesPanel
        v-else-if="firstRowRight === 'notes'"
        layout="list"
        :items="data.patchNoteItems"
        :covenants="comparison.mergedCovenants"
        :reversed="data.reversedNotes"
        @inspect-entity="
          (cat, name, key) => emit('inspectEntity', cat, name, key)
        " />
    </div>

    <!-- 2. 策略变动较多时独立通栏双列展示 -->
    <StrategyDiffPanel
      v-if="hasStrategyChanges && strategyWideLayout"
      layout="wide"
      :total-count="data.strategyDeltas.length"
      :hp-changes="data.strategyHpChanges"
      :skill-only-changes="data.strategySkillOnlyChanges"
      @select-category="(cat) => emit('selectCategory', cat)"
      @inspect-entity="
        (cat, name, key) => emit('inspectEntity', cat, name, key)
      " />

    <!-- 若第一排右栏已放策略，则补充修正独立网格展示 -->
    <PatchNotesPanel
      v-if="data.patchNoteItems.length > 0 && firstRowRight === 'strategy'"
      layout="grid"
      :items="data.patchNoteItems"
      :covenants="comparison.mergedCovenants"
      :reversed="data.reversedNotes"
      @inspect-entity="
        (cat, name, key) => emit('inspectEntity', cat, name, key)
      " />

    <!-- 3. 盟约轮换图谱与全量 0–200 层收益折线图 -->
    <section
      v-if="data.covenantNodes.length"
      class="ig-card"
      aria-label="盟约生态轮换与叠层收益曲线对比">
      <SectionHeading
        title="盟约调整与叠层收益折线图"
        :count="`${data.covenantNodes.length} 个盟约变动`"
        :desc="
          data.covenantCurves.length
            ? '点选盟约或切换下拉框查看各条成长曲线（含强化与新增/移除曲线）'
            : '点选盟约查看完整词条与修正对比'
        "
        accent="var(--accent)"
        variant="bar"
        :level="3">
        <template #extra>
          <button
            type="button"
            class="ig-more-link"
            @click="emit('selectCategory', 'covenants')">
            盟约明细 ▸
          </button>
        </template>
      </SectionHeading>

      <div
        :class="['ig-cov-layout', {'is-single': !data.covenantCurves.length}]">
        <div class="ig-cov-matrix">
          <div
            v-for="node in data.covenantNodes"
            :key="node.key"
            :class="[
              'ig-cov-node',
              `is-${node.status}`,
              {'is-selected': activeCurveCovenant === node.name},
            ]"
            :style="{'--c': node.color}">
            <button
              type="button"
              class="ig-cov-main"
              @click="onClickCovenantNode(node)">
              <span class="ig-cov-emblem cv-emblem-bg">
                <img
                  :src="node.iconSrc"
                  alt=""
                  width="30"
                  height="30"
                  loading="lazy"
                  decoding="async" />
              </span>
              <span class="ig-cov-body">
                <span class="ig-cov-title">
                  <b>{{ node.name }}</b>
                  <i :class="['ig-mini-tag', `is-${node.status}`]">
                    {{
                      node.status === 'added'
                        ? '+新入池'
                        : node.status === 'removed'
                          ? '−已移出'
                          : node.noteOnly
                            ? '修正'
                            : '~已调整'
                    }}
                  </i>
                </span>
                <small>{{ node.brief }}</small>
              </span>
            </button>
            <button
              type="button"
              class="ig-cov-diff-btn"
              :title="`查看【${node.name}】完整词条对比`"
              :aria-label="`查看${node.name}词条对比`"
              @click="emit('inspectEntity', 'covenants', node.name, node.key)">
              对比 ▸
            </button>
          </div>
        </div>

        <CovenantCurvePanel
          v-if="data.covenantCurves.length"
          v-model="activeCurveKey"
          :curves="data.covenantCurves"
          :from-label="fromLabel"
          :to-label="toLabel"
          @inspect="
            (name) =>
              emit('inspectEntity', 'covenants', name, `covenant:${name}`)
          " />
      </div>
    </section>

    <!-- 4. Ⅰ–Ⅵ 阶干员分布、对位替换、同阶调整与自选池联动 -->
    <OperatorTierPanel
      v-if="showOperatorSection"
      :tiers="data.operatorTiers"
      :additional-changes="data.additionalOperatorChanges"
      :from-label="fromLabel"
      :to-label="toLabel"
      @select-category="(cat) => emit('selectCategory', cat)"
      @inspect-entity="
        (cat, name, key) => emit('inspectEntity', cat, name, key)
      " />

    <!-- 5. 装备/升本 & Boss/悬赏/全局规则（按实际变动动态显隐） -->
    <div
      v-if="showEquipmentRuleSection || showEnemyRuleSection"
      :class="[
        'ig-grid-2',
        {'is-single': !(showEquipmentRuleSection && showEnemyRuleSection)},
      ]">
      <EquipmentRulePanel
        v-if="showEquipmentRuleSection"
        :dispatch-steps="data.dispatchSteps"
        :has-dispatch-changes="data.hasDispatchChanges"
        :combo-diffs="data.comboDiffs"
        :equipment-changes="data.equipmentChanges"
        @select-category="(cat) => emit('selectCategory', cat)"
        @inspect-entity="
          (cat, name, key) => emit('inspectEntity', cat, name, key)
        " />

      <EnemyRulePanel
        v-if="showEnemyRuleSection"
        :leaders="data.leaderDeltas"
        :from-label="fromLabel"
        :to-label="toLabel"
        :bounties="data.bountyChanges"
        :rule-changes="data.ruleChanges"
        @select-category="(cat) => emit('selectCategory', cat)"
        @inspect-entity="
          (cat, name, key) => emit('inspectEntity', cat, name, key)
        " />
    </div>

    <!-- 无变动模块的紧凑一行说明条 -->
    <div v-if="data.unchangedModules.length" class="ig-stable-strip">
      <span class="ig-stable-label">本版未变动模块：</span>
      <span
        v-for="mod in data.unchangedModules"
        :key="mod.id"
        class="ig-stable-pill">
        {{ mod.label }}
      </span>
    </div>

    <!-- 底部一键进入完整逐条对比流 -->
    <div class="ig-foot-cta">
      <span>想逐字核对每条特质、盟约、装备与策略更新前后的完整描述？</span>
      <button
        type="button"
        class="btn p"
        @click="emit('selectCategory', 'all')">
        打开逐项对比明细（{{ totalChanges }} 项）▸
      </button>
    </div>
  </div>
</template>

<style scoped>
.ig-root {
  display: grid;
  gap: 12px;
  min-width: 0;
  max-width: 100%;
}

.ig-grid-2 {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
  align-items: start;
  min-width: 0;
}
.ig-grid-2.is-single {
  grid-template-columns: minmax(0, 1fr);
}

@container diff-view (max-width: 820px) {
  .ig-grid-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* 0. 顶层速读英雄卡 */
.ig-hero-card {
  border-left: 3px solid var(--accent);
}
.ig-hero-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.ig-hero-actions a {
  display: inline-flex;
  align-items: center;
  min-height: 34px;
}
.ig-hero-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}
.ig-hero-title {
  margin: 4px 0 0;
  font-family: var(--fd);
  font-weight: 400;
  font-size: clamp(20px, 3vw, 26px);
  line-height: 1.15;
  color: var(--ink);
}
.ig-arrow {
  color: var(--accent);
  margin-inline: 6px;
}

.ig-headlines {
  margin: 0;
  padding: 10px 12px 10px 28px;
  border-radius: 8px;
  background: var(--surface2);
  border: 1px solid var(--line);
  display: grid;
  gap: 5px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--ink);
}
.ig-headlines li::marker {
  color: var(--accent);
}

.ig-kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
  gap: 8px;
}

.ig-kpi {
  padding: 9px 11px;
  border-radius: 8px;
  background: var(--surface2);
  border: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.ig-kpi.changed {
  border-color: color-mix(in srgb, var(--accent) 42%, var(--line2));
  background: color-mix(in srgb, var(--accent) 5%, var(--surface));
}
.ig-kpi-label {
  font-size: 11.5px;
  color: var(--ink3);
}
.ig-kpi-vals {
  display: flex;
  align-items: baseline;
  gap: 5px;
  font-family: var(--fn);
  flex-wrap: wrap;
}
.ig-kpi-old {
  font-size: 13.5px;
  color: var(--ink3);
}
.ig-kpi-arr {
  font-style: normal;
  color: var(--ink3);
  font-size: 12px;
}
.ig-kpi-new {
  font-size: 20px;
  color: var(--ink);
}
.ig-kpi-delta {
  font-family: var(--fn);
  font-size: 11.5px;
  font-weight: 700;
  width: fit-content;
  max-width: 100%;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--surface);
  color: var(--ink3);
}
.ig-kpi-delta.is-up {
  background: var(--df-add-bg-strong);
  color: var(--df-add-ink);
}
.ig-kpi-delta.is-down {
  background: var(--df-del-bg-strong);
  color: var(--df-del-ink);
}

.ig-mini-tag {
  font-style: normal;
  font-family: var(--fn);
  font-size: 11px;
  font-weight: 700;
  padding: 0 5px;
  border-radius: 4px;
  white-space: nowrap;
}
.ig-mini-tag.is-added {
  background: var(--df-add-bg-strong);
  color: var(--df-add-ink);
}
.ig-mini-tag.is-modified {
  background: var(--df-mod-bg);
  color: var(--df-mod-ink);
}
.ig-mini-tag.is-removed {
  background: var(--df-del-bg-strong);
  color: var(--df-del-ink);
}

/* 1. 五大模块堆叠条 */
.ig-mod-list {
  display: grid;
  gap: 8px;
}
.ig-mod-row {
  display: grid;
  gap: 5px;
  width: 100%;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--surface2);
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.14s ease,
    background-color 0.14s ease;
}
.ig-mod-row:hover {
  border-color: var(--accent);
  background: var(--surface);
}
.ig-mod-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 13px;
}
.ig-mod-counts {
  display: inline-flex;
  gap: 6px;
  font-family: var(--fn);
  font-size: 12.5px;
  font-weight: 700;
}
.ig-mod-counts em {
  font-style: normal;
}
.c-add {
  color: var(--df-add-ink);
}
.c-mod {
  color: var(--df-mod-ink);
}
.c-del {
  color: var(--df-del-ink);
}
.ig-mod-pct {
  margin-left: auto;
  font-family: var(--fn);
  font-size: 12px;
  color: var(--ink3);
}
.ig-stack-track {
  display: flex;
  height: 10px;
  border-radius: 999px;
  overflow: hidden;
  background: color-mix(in srgb, var(--line) 65%, transparent);
}
.ig-stack-track .seg-add {
  background: var(--green);
}
.ig-stack-track .seg-mod {
  background: var(--accent);
}
.ig-stack-track .seg-del {
  background: var(--red);
}
.ig-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 12px;
  color: var(--ink3);
}
.ig-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.ig-legend .dot {
  width: 9px;
  height: 9px;
  border-radius: 2px;
}
.ig-legend .dot.add {
  background: var(--green);
}
.ig-legend .dot.mod {
  background: var(--accent);
}
.ig-legend .dot.del {
  background: var(--red);
}
.ig-legend .dot.idle {
  background: var(--line2);
}

/* 2. 盟约轮换图谱与折线面板 */
.ig-cov-layout {
  display: grid;
  grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
  gap: 14px;
  align-items: start;
  min-width: 0;
  max-width: 100%;
}
.ig-cov-layout.is-single {
  grid-template-columns: minmax(0, 1fr);
}
@container diff-view (max-width: 820px) {
  .ig-cov-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

.ig-cov-matrix {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 7px;
  min-width: 0;
  max-height: 364px;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: 2px;
}
.ig-cov-node {
  display: flex;
  align-items: stretch;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--surface2);
  min-width: 0;
  overflow: hidden;
  transition:
    border-color 0.14s ease,
    box-shadow 0.14s ease;
}
.ig-cov-node:hover {
  border-color: var(--c, var(--accent));
}
.ig-cov-node.is-selected {
  border-color: var(--c, var(--accent));
  box-shadow: 0 0 0 1.5px
    color-mix(in srgb, var(--c, var(--accent)) 45%, transparent);
  background: var(--surface);
}
.ig-cov-node.is-added {
  border-color: var(--df-add-border);
  background: var(--df-add-bg);
}
.ig-cov-node.is-removed {
  border-color: var(--df-del-border);
  background: var(--df-del-bg);
  opacity: 0.88;
}
.ig-cov-main {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.ig-cov-diff-btn {
  flex: none;
  min-height: 34px;
  padding: 0 8px;
  border: 0;
  border-left: 1px solid color-mix(in srgb, var(--line) 75%, transparent);
  background: transparent;
  color: var(--ink3);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.ig-cov-diff-btn:hover {
  color: var(--accent);
  background: var(--accent-soft);
}
.ig-cov-emblem {
  flex: 0 0 34px;
  width: 34px;
  height: 34px;
  border-radius: 7px;
  padding: 4px;
  display: grid;
  place-items: center;
  background: var(--emblem-bg);
  border: 1px solid color-mix(in srgb, var(--c, var(--ink3)) 55%, transparent);
}
.ig-cov-emblem img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.ig-cov-body {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.ig-cov-title {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 13.5px;
  min-width: 0;
}
.ig-cov-title b {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ig-cov-body small {
  font-size: 11.5px;
  color: var(--ink2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 稳定未变模块提示条 */
.ig-stable-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  padding: 9px 14px;
  border-radius: 9px;
  border: 1px solid var(--line);
  background: var(--surface2);
  font-size: 12.5px;
  color: var(--ink2);
}
.ig-stable-label {
  color: var(--ink3);
  font-weight: 600;
}
.ig-stable-pill {
  font-size: 12px;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--ink2);
}

.ig-foot-cta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 16px;
  border-radius: 10px;
  border: 1px dashed color-mix(in srgb, var(--accent) 50%, var(--line2));
  background: color-mix(in srgb, var(--accent) 6%, var(--surface));
  font-size: 13.5px;
  color: var(--ink);
}

/* 单栏与窄屏移动端适配（置于基础规则之后以保持层叠优先级） */
@container diff-view (max-width: 820px) {
  .ig-cov-matrix {
    max-height: none;
    overflow-y: visible;
    padding-right: 0;
  }
}

@container diff-view (max-width: 520px) {
  .ig-hero-head {
    align-items: stretch;
  }
  .ig-hero-head .btn {
    width: 100%;
    justify-content: center;
  }
  .ig-headlines {
    padding: 9px 10px 9px 22px;
    font-size: 12.5px;
    gap: 4px;
  }
  .ig-kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 7px;
  }
  .ig-kpi {
    padding: 8px 9px;
  }
  .ig-kpi-new {
    font-size: 18px;
  }
  .ig-mod-row {
    min-height: 44px;
    padding: 7px 9px;
  }
  .ig-mod-top {
    gap: 4px 6px;
    font-size: 12.5px;
  }
  .ig-mod-counts {
    gap: 5px;
    font-size: 12px;
  }
  .ig-mod-pct {
    font-size: 11.5px;
  }
  .ig-foot-cta {
    padding: 11px 12px;
    font-size: 13px;
  }
  .ig-foot-cta .btn {
    width: 100%;
    justify-content: center;
  }
}

/* 矮窗紧凑适配 */
@media (max-height: 600px) {
  .ig-headlines {
    padding: 7px 10px 7px 24px;
    font-size: 12px;
  }
  .ig-kpi {
    padding: 6px 8px;
  }
  .ig-kpi-new {
    font-size: 17px;
  }
  .ig-cov-matrix {
    max-height: 240px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ig-mod-row,
  .ig-cov-node {
    transition: none !important;
  }
}
:global(:root[data-motion='reduce'] .ig-mod-row),
:global(:root[data-motion='reduce'] .ig-cov-node) {
  transition: none !important;
}
</style>
