<script setup lang="ts">
import {computed, ref} from 'vue';
import SectionHeading from '../quickref/components/SectionHeading.vue';
import type {DiffCategory} from './comparison.ts';
import type {
  ComboRecipeDiff,
  DispatchStepDiff,
  EquipmentDiffChip,
} from './infographic.ts';

const props = defineProps<{
  dispatchSteps: readonly DispatchStepDiff[];
  hasDispatchChanges: boolean;
  comboDiffs: readonly ComboRecipeDiff[];
  equipmentChanges: readonly EquipmentDiffChip[];
}>();

const emit = defineEmits<{
  selectCategory: [category: DiffCategory];
  inspectEntity: [category: DiffCategory, name: string, key?: string];
}>();

const showAllEq = ref(false);
const EQ_PREVIEW = 12;

const visibleEquipment = computed(() =>
  showAllEq.value || props.equipmentChanges.length <= EQ_PREVIEW
    ? props.equipmentChanges
    : props.equipmentChanges.slice(0, EQ_PREVIEW),
);

const maxDispatchCost = computed(() =>
  Math.max(
    1,
    ...props.dispatchSteps.flatMap((d) => [
      d.beforeCost ?? 0,
      d.afterCost ?? 0,
    ]),
  ),
);

const panelTitle = computed(() => {
  if (
    props.hasDispatchChanges &&
    (props.equipmentChanges.length || props.comboDiffs.length)
  ) {
    return '升本节奏与装备合成变动';
  }
  if (props.hasDispatchChanges) return '调度中心升本节奏变动';
  return '装备与合成配方变动';
});

const hasDispatchStepChanged = computed(() =>
  props.dispatchSteps.some((step) => step.changed),
);
</script>

<template>
  <section class="ig-card" aria-label="升本节奏与装备合成变动">
    <SectionHeading
      :title="panelTitle"
      :count="
        equipmentChanges.length
          ? `${equipmentChanges.length} 件装备`
          : undefined
      "
      accent="var(--t5)"
      variant="bar"
      :level="3">
      <template #extra>
        <button
          type="button"
          class="ig-more-link"
          @click="
            emit(
              'selectCategory',
              equipmentChanges.length || comboDiffs.length
                ? 'equipment'
                : 'rules',
            )
          ">
          {{
            equipmentChanges.length || comboDiffs.length
              ? '装备明细 ▸'
              : '规则明细 ▸'
          }}
        </button>
      </template>
    </SectionHeading>

    <!-- 调度中心升本阶梯（有实际变动时才渲染） -->
    <div v-if="hasDispatchStepChanged" class="eq-dispatch-steps">
      <div
        v-for="step in dispatchSteps"
        :key="step.level"
        :class="['eq-step-box', {changed: step.changed}]">
        <div class="eq-step-lv">Lv.{{ step.level }}</div>
        <div
          v-if="step.afterCost !== null || step.beforeCost !== null"
          class="eq-step-bars">
          <div
            class="eq-step-bar old"
            :style="{
              height: `${((step.beforeCost ?? 0) / maxDispatchCost) * 38}px`,
            }"></div>
          <div
            class="eq-step-bar new"
            :style="{
              height: `${((step.afterCost ?? 0) / maxDispatchCost) * 38}px`,
            }"></div>
        </div>
        <div v-else class="eq-step-max">MAX</div>
        <div class="eq-step-cost">
          <span
            v-if="
              step.beforeCost !== null && step.beforeCost !== step.afterCost
            "
            class="old">
            {{ step.beforeCost }}
          </span>
          <b v-if="step.afterCost !== null">{{ step.afterCost }}资</b>
          <span v-else class="muted">
            {{ step.afterOpSlots === null ? '已移除' : '满级' }}
          </span>
        </div>
        <div v-if="step.afterOpSlots !== null" class="eq-step-slots">
          {{ step.afterOpSlots }}人·
          <b :class="{hi: step.beforeEqSlots !== step.afterEqSlots}">
            {{ step.afterEqSlots }}装
          </b>
        </div>
      </div>
    </div>

    <!-- 单件装备数值 / 价格 / 增删摘要（适配装备专项补丁） -->
    <div v-if="equipmentChanges.length" class="eq-list-block">
      <div class="eq-sub-caption">
        装备变动一览（{{ equipmentChanges.length }} 件，点击精准核对）
      </div>
      <div class="eq-chip-grid">
        <button
          v-for="eq in visibleEquipment"
          :key="eq.key"
          type="button"
          :class="['eq-chip', `is-${eq.status}`]"
          :data-t="eq.tier"
          @click="emit('inspectEntity', 'equipment', eq.name, eq.key)">
          <span class="eq-chip-icon">
            <img
              :src="eq.iconSrc"
              alt=""
              width="24"
              height="24"
              loading="lazy" />
          </span>
          <span class="eq-chip-meta">
            <b>
              {{
                eq.status === 'added'
                  ? `+${eq.name}`
                  : eq.status === 'removed'
                    ? `−${eq.name}`
                    : eq.name
              }}
            </b>
            <small>{{ eq.summary }}</small>
          </span>
        </button>
      </div>
      <button
        v-if="equipmentChanges.length > EQ_PREVIEW"
        type="button"
        class="eq-expand-btn"
        @click="showAllEq = !showAllEq">
        {{
          showAllEq
            ? '收起部分装备'
            : `展开其余 ${equipmentChanges.length - EQ_PREVIEW} 件装备`
        }}
      </button>
    </div>

    <!-- 高阶装备合成树变动 -->
    <div v-if="comboDiffs.length" class="eq-combos">
      <div class="eq-sub-caption">高阶装备合成树变动</div>
      <button
        v-for="combo in comboDiffs"
        :key="
          JSON.stringify([
            combo.status,
            combo.first.name,
            combo.second.name,
            combo.result.name,
          ])
        "
        type="button"
        :class="['eq-combo-row', `is-${combo.status}`]"
        @click="
          emit(
            'inspectEntity',
            'equipment',
            combo.result.name,
            `equipment:${combo.result.name}`,
          )
        ">
        <span :class="['eq-mini-tag', `is-${combo.status}`]">
          {{ combo.status === 'added' ? '+新增配方' : '−移除配方' }}
        </span>
        <span class="eq-node" :data-t="combo.first.tier">
          <img
            :src="combo.first.iconSrc"
            alt=""
            width="24"
            height="24"
            loading="lazy" />
          {{ combo.first.name }}
        </span>
        <b class="eq-sign">＋</b>
        <span class="eq-node" :data-t="combo.second.tier">
          <img
            :src="combo.second.iconSrc"
            alt=""
            width="24"
            height="24"
            loading="lazy" />
          {{ combo.second.name }}
        </span>
        <b class="eq-sign">➔</b>
        <span class="eq-node is-res" :data-t="combo.result.tier">
          <img
            :src="combo.result.iconSrc"
            alt=""
            width="26"
            height="26"
            loading="lazy" />
          <b>{{ combo.result.name }}</b>
        </span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.eq-dispatch-steps {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 6px;
  min-width: 0;
}
@container diff-view (max-width: 440px) {
  .eq-dispatch-steps {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.eq-step-box {
  padding: 7px 5px;
  border-radius: 7px;
  border: 1px solid var(--line);
  background: var(--surface2);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
  min-width: 0;
}
.eq-step-box.changed {
  border-color: var(--df-add-border);
  background: var(--df-add-bg);
}
.eq-step-lv {
  font-family: var(--fn);
  font-size: 12px;
  font-weight: 700;
  color: var(--ink2);
}
.eq-step-bars {
  display: flex;
  align-items: flex-end;
  gap: 4px;
  height: 40px;
}
.eq-step-bar {
  width: 10px;
  border-radius: 2px 2px 0 0;
}
.eq-step-bar.old {
  background: var(--line2);
}
.eq-step-bar.new {
  background: var(--teal);
}
.eq-step-max {
  height: 40px;
  display: grid;
  place-items: center;
  font-family: var(--fn);
  font-size: 12px;
  color: var(--accent);
  font-weight: 700;
}
.eq-step-cost {
  font-family: var(--fn);
  font-size: 12.5px;
  display: flex;
  gap: 3px;
  align-items: baseline;
}
.eq-step-cost .old {
  text-decoration: line-through;
  color: var(--ink3);
  font-size: 11px;
}
.eq-step-slots {
  font-size: 11px;
  color: var(--ink3);
}
.eq-step-slots b {
  font-weight: 600;
  color: var(--ink2);
}
.eq-step-slots b.hi {
  color: var(--df-add-ink);
  font-weight: 700;
}

.eq-list-block,
.eq-combos {
  display: grid;
  gap: 7px;
}
.eq-combos {
  padding-top: 6px;
  border-top: 1px dashed var(--line);
}
.eq-sub-caption {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink3);
}

.eq-chip-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(165px, 1fr));
  gap: 6px;
}
.eq-chip {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 40px;
  padding: 4px 8px 4px 5px;
  border-radius: 7px;
  border: 1px solid var(--line);
  background: var(--surface2);
  text-align: left;
  cursor: pointer;
  min-width: 0;
  transition: border-color 0.14s ease;
}
.eq-chip:hover {
  border-color: var(--accent);
}
.eq-chip.is-added {
  border-color: var(--df-add-border);
  background: var(--df-add-bg);
}
.eq-chip.is-removed {
  border-color: var(--df-del-border);
  background: var(--df-del-bg);
}
.eq-chip-icon {
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 5px;
  display: grid;
  place-items: center;
  background: radial-gradient(
    circle at 50% 40%,
    color-mix(in srgb, var(--tc, #666) 55%, #fff 10%),
    var(--tc, #555)
  );
}
.eq-chip-icon img {
  width: 24px;
  height: 24px;
  object-fit: contain;
}
.eq-chip-meta {
  display: grid;
  min-width: 0;
  flex: 1;
}
.eq-chip-meta b {
  font-size: 12.5px;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.eq-chip-meta small {
  font-size: 11px;
  color: var(--ink3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.eq-expand-btn {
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
.eq-expand-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.eq-combo-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-height: 38px;
  padding: 6px 9px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--surface2);
  cursor: pointer;
  text-align: left;
}
.eq-combo-row:hover {
  border-color: var(--accent);
}
.eq-combo-row.is-added {
  border-color: var(--df-add-border);
  background: var(--df-add-bg);
}
.eq-mini-tag {
  font-family: var(--fn);
  font-size: 11px;
  font-weight: 700;
  padding: 0 5px;
  border-radius: 4px;
  white-space: nowrap;
}
.eq-mini-tag.is-added {
  background: var(--df-add-bg-strong);
  color: var(--df-add-ink);
}
.eq-mini-tag.is-removed {
  background: var(--df-del-bg-strong);
  color: var(--df-del-ink);
}
.eq-node {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px 2px 3px;
  border-radius: 5px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-size: 12px;
}
.eq-node img {
  width: 22px;
  height: 22px;
  border-radius: 4px;
  background: var(--tc, #555);
  object-fit: contain;
}
.eq-node.is-res {
  border-color: var(--accent);
}
.eq-sign {
  color: var(--accent);
  font-family: var(--fn);
}

@media (prefers-reduced-motion: reduce) {
  .eq-chip {
    transition: none !important;
  }
}
:global(:root[data-motion='reduce'] .eq-chip) {
  transition: none !important;
}
</style>
