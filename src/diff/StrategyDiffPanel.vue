<script setup lang="ts">
import {computed, ref} from 'vue';
import SectionHeading from '../quickref/components/SectionHeading.vue';
import type {DiffCategory} from './comparison.ts';
import type {StrategyHpDeltaItem} from './infographic.ts';

const props = withDefaults(
  defineProps<{
    totalCount: number;
    hpChanges: readonly StrategyHpDeltaItem[];
    skillOnlyChanges: readonly StrategyHpDeltaItem[];
    layout?: 'compact' | 'wide';
  }>(),
  {
    layout: 'wide',
  },
);

const emit = defineEmits<{
  selectCategory: [category: DiffCategory];
  inspectEntity: [category: DiffCategory, name: string, key?: string];
}>();

const showAllHp = ref(false);
const showAllSkill = ref(false);
const HP_PREVIEW = 14;
const SKILL_PREVIEW = 16;

const visibleHpChanges = computed(() =>
  showAllHp.value || props.hpChanges.length <= HP_PREVIEW
    ? props.hpChanges
    : props.hpChanges.slice(0, HP_PREVIEW),
);

const visibleSkillChanges = computed(() =>
  showAllSkill.value || props.skillOnlyChanges.length <= SKILL_PREVIEW
    ? props.skillOnlyChanges
    : props.skillOnlyChanges.slice(0, SKILL_PREVIEW),
);

/** 根据当前变动范围动态缩放横轴，避免范围集中时圆点拥挤或大段空轨。 */
const hpRange = computed(() => {
  const vals = props.hpChanges.flatMap((s) =>
    [s.beforeHp, s.afterHp].filter((v): v is number => v !== null),
  );
  if (!vals.length) {
    return {min: 18, max: 32, ticks: [18, 22, 26, 30]};
  }
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const span = Math.max(4, rawMax - rawMin);
  const step = span <= 12 ? 2 : 5;
  const min = Math.max(0, Math.floor((rawMin - 1) / step) * step);
  const max = Math.ceil((rawMax + 1) / step) * step;
  const ticks: number[] = [];
  for (let v = min; v <= max; v += step) ticks.push(v);
  const shownTicks =
    ticks.length > 7
      ? ticks.filter(
          (_, idx) => idx === 0 || idx === ticks.length - 1 || idx % 2 === 0,
        )
      : ticks;
  return {min, max, ticks: shownTicks};
});

function hpPct(hp: number): number {
  const {min, max} = hpRange.value;
  return Math.max(4, Math.min(96, ((hp - min) / (max - min || 1)) * 100));
}

const isTwoColumn = computed(
  () =>
    props.layout === 'wide' &&
    props.hpChanges.length > 0 &&
    props.skillOnlyChanges.length > 0,
);
</script>

<template>
  <section class="ig-card" aria-label="开局策略生命与机制变化图">
    <SectionHeading
      title="开局策略生命与技能变化"
      :count="`${totalCount} 项`"
      :desc="
        isTwoColumn
          ? '左列展示生命值升降，右列汇总纯技能调整与修复，点击直达精准对比'
          : '点击任一指挥官查看完整技能差异'
      "
      accent="var(--teal)"
      variant="bar"
      :level="3">
      <template #extra>
        <button
          type="button"
          class="ig-more-link"
          @click="emit('selectCategory', 'strategies')">
          策略明细 ▸
        </button>
      </template>
    </SectionHeading>

    <div :class="['st-layout', {'is-two-col': isTwoColumn}]">
      <!-- 初始生命变动哑铃图 -->
      <div v-if="hpChanges.length" class="st-pane">
        <div v-if="skillOnlyChanges.length" class="st-caption">
          初始生命值调整（{{ hpChanges.length }} 项，按增减幅排序）
        </div>
        <div class="st-dumbbell">
          <div class="st-db-axis" aria-hidden="true">
            <span>指挥官</span>
            <div class="st-db-scale">
              <span
                v-for="tick in hpRange.ticks"
                :key="tick"
                :style="{left: `${hpPct(tick)}%`}">
                {{ tick }}
              </span>
            </div>
            <span class="st-db-axis-val">生命变动</span>
          </div>

          <button
            v-for="st in visibleHpChanges"
            :key="st.key"
            type="button"
            class="st-db-row"
            :title="st.skillSummary"
            @click="emit('inspectEntity', 'strategies', st.name, st.key)">
            <span class="st-db-who">
              <img
                :src="st.portraitSrc"
                alt=""
                width="24"
                height="24"
                loading="lazy"
                decoding="async" />
              <b>{{ st.name }}</b>
              <i
                v-if="st.changeKind === 'hp-and-skill'"
                class="st-plus-tag"
                title="同时包含技能调整">
                +技
              </i>
            </span>

            <div class="st-db-track" aria-hidden="true">
              <i
                v-for="tick in hpRange.ticks"
                :key="tick"
                class="st-db-grid"
                :style="{left: `${hpPct(tick)}%`}"></i>

              <template
                v-if="
                  st.beforeHp !== null &&
                  st.afterHp !== null &&
                  st.beforeHp !== st.afterHp
                ">
                <span
                  :class="[
                    'st-db-bar',
                    st.afterHp > st.beforeHp ? 'is-up' : 'is-down',
                  ]"
                  :style="{
                    left: `${Math.min(hpPct(st.beforeHp), hpPct(st.afterHp))}%`,
                    width: `${Math.abs(hpPct(st.afterHp) - hpPct(st.beforeHp))}%`,
                  }"></span>
                <span
                  class="st-db-pt is-old"
                  :style="{left: `${hpPct(st.beforeHp)}%`}"></span>
                <span
                  :class="[
                    'st-db-pt',
                    st.afterHp > st.beforeHp ? 'is-up' : 'is-down',
                  ]"
                  :style="{left: `${hpPct(st.afterHp)}%`}"></span>
              </template>
              <span
                v-else-if="st.afterHp !== null"
                class="st-db-pt is-up"
                :style="{left: `${hpPct(st.afterHp)}%`}"></span>
              <span
                v-else-if="st.beforeHp !== null"
                class="st-db-pt is-down"
                :style="{left: `${hpPct(st.beforeHp)}%`}"></span>
            </div>

            <span class="st-db-val">
              <template v-if="st.beforeHp !== null && st.afterHp !== null">
                <em class="muted">{{ st.beforeHp }}→</em>
                <b>{{ st.afterHp }}</b>
                <i :class="['ig-delta-chip', st.deltaHp > 0 ? 'up' : 'down']">
                  {{ st.deltaHp > 0 ? `+${st.deltaHp}` : st.deltaHp }}
                </i>
              </template>
              <template v-else-if="st.afterHp !== null">
                <i class="ig-delta-chip up">+新 {{ st.afterHp }}</i>
              </template>
              <template v-else>
                <i class="ig-delta-chip down">−移 {{ st.beforeHp }}</i>
              </template>
            </span>
          </button>
        </div>

        <button
          v-if="hpChanges.length > HP_PREVIEW"
          type="button"
          class="st-expand-btn"
          @click="showAllHp = !showAllHp">
          {{
            showAllHp
              ? '收起部分策略'
              : `展开其余 ${hpChanges.length - HP_PREVIEW} 项生命变动`
          }}
        </button>
      </div>

      <!-- 仅技能调整 / 机制修复（初始生命不变） -->
      <div
        v-if="skillOnlyChanges.length"
        :class="['st-pane', {'is-divided': !isTwoColumn && hpChanges.length}]">
        <div class="st-caption">
          仅技能调整 / 机制修复（初始生命不变 ·
          {{ skillOnlyChanges.length }} 项）
        </div>
        <div class="st-skill-chips">
          <button
            v-for="st in visibleSkillChanges"
            :key="st.key"
            type="button"
            class="st-skill-chip"
            :title="st.noteSummary || st.skillSummary"
            @click="emit('inspectEntity', 'strategies', st.name, st.key)">
            <img
              :src="st.portraitSrc"
              alt=""
              width="26"
              height="26"
              loading="lazy"
              decoding="async" />
            <span class="st-skill-meta">
              <b>{{ st.name }}</b>
              <small>
                {{ st.changeTags.slice(0, 2).join(' · ') || '技能调整' }}
              </small>
            </span>
            <span class="st-skill-hp">♥{{ st.afterHp }}</span>
          </button>
        </div>

        <button
          v-if="skillOnlyChanges.length > SKILL_PREVIEW"
          type="button"
          class="st-expand-btn"
          @click="showAllSkill = !showAllSkill">
          {{
            showAllSkill
              ? '收起部分策略'
              : `展开其余 ${skillOnlyChanges.length - SKILL_PREVIEW} 项技能调整`
          }}
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.st-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  align-items: start;
  min-width: 0;
}
.st-layout.is-two-col {
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  gap: 14px;
}
@container diff-view (max-width: 780px) {
  .st-layout.is-two-col {
    grid-template-columns: minmax(0, 1fr);
  }
}

.st-pane {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.st-pane.is-divided {
  padding-top: 8px;
  border-top: 1px dashed var(--line);
}
.st-caption {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink3);
}

.st-dumbbell {
  display: grid;
  gap: 5px;
  min-width: 0;
}
.st-db-axis {
  display: grid;
  grid-template-columns: minmax(88px, 118px) minmax(80px, 1fr) 86px;
  align-items: center;
  gap: 8px;
  font-family: var(--fn);
  font-size: 11px;
  color: var(--ink3);
  padding-inline: 6px;
}
.st-db-axis-val {
  text-align: right;
}
.st-db-scale {
  position: relative;
  height: 16px;
}
.st-db-scale span {
  position: absolute;
  transform: translateX(-50%);
}

.st-db-row {
  display: grid;
  grid-template-columns: minmax(88px, 118px) minmax(80px, 1fr) 86px;
  align-items: center;
  gap: 8px;
  min-height: 36px;
  padding: 4px 6px;
  border-radius: 7px;
  border: 1px solid var(--line);
  background: var(--surface2);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.14s ease;
}
.st-db-row:hover {
  border-color: var(--accent);
}

.st-db-who {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.st-db-who img {
  width: 24px;
  height: 24px;
  border-radius: 4px;
  flex: none;
}
.st-db-who b {
  font-size: 12.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.st-plus-tag {
  font-style: normal;
  flex: none;
  font-size: 10px;
  font-weight: 700;
  padding: 0 4px;
  border-radius: 3px;
  background: var(--accent-soft);
  color: var(--accent);
}

.st-db-track {
  position: relative;
  height: 20px;
  border-radius: 4px;
  background: var(--surface);
  border: 1px solid color-mix(in srgb, var(--line) 70%, transparent);
}
.st-db-grid {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: color-mix(in srgb, var(--line) 55%, transparent);
}
.st-db-bar {
  position: absolute;
  top: 50%;
  height: 4px;
  transform: translateY(-50%);
  border-radius: 2px;
}
.st-db-bar.is-up {
  background: var(--green);
}
.st-db-bar.is-down {
  background: var(--red);
}

.st-db-pt {
  position: absolute;
  top: 50%;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  z-index: 1;
}
.st-db-pt.is-old {
  background: var(--surface);
  border: 2px solid var(--ink3);
}
.st-db-pt.is-up {
  background: var(--green);
  border: 1.5px solid var(--surface);
  width: 11px;
  height: 11px;
  z-index: 2;
}
.st-db-pt.is-down {
  background: var(--red);
  border: 1.5px solid var(--surface);
  width: 11px;
  height: 11px;
  z-index: 2;
}

.st-db-val {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 3px;
  font-family: var(--fn);
  font-size: 12px;
  white-space: nowrap;
}
.st-db-val em {
  font-style: normal;
}

@container diff-view (max-width: 440px) {
  .st-db-axis,
  .st-db-row {
    grid-template-columns: minmax(78px, 98px) minmax(56px, 1fr) 78px;
    gap: 6px;
  }
}

.st-skill-chips {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 6px;
  min-width: 0;
}

.st-skill-chip {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 38px;
  padding: 4px 8px 4px 5px;
  border-radius: 7px;
  border: 1px solid var(--line);
  background: var(--surface2);
  text-align: left;
  cursor: pointer;
  min-width: 0;
  transition: border-color 0.14s ease;
}
.st-skill-chip:hover {
  border-color: var(--accent);
}
.st-skill-chip img {
  width: 26px;
  height: 26px;
  border-radius: 4px;
  flex: none;
}
.st-skill-meta {
  display: grid;
  min-width: 0;
  flex: 1;
}
.st-skill-meta b {
  font-size: 12.5px;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.st-skill-meta small {
  font-size: 11px;
  color: var(--ink3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.st-skill-hp {
  font-family: var(--fn);
  font-size: 11.5px;
  color: var(--ink3);
  flex: none;
}

.st-expand-btn {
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
.st-expand-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
}

@media (prefers-reduced-motion: reduce) {
  .st-db-row,
  .st-skill-chip {
    transition: none !important;
  }
}
:global(:root[data-motion='reduce'] .st-db-row),
:global(:root[data-motion='reduce'] .st-skill-chip) {
  transition: none !important;
}
</style>
