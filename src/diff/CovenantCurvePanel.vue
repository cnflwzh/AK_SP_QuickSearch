<script setup lang="ts">
import {computed, ref, watch} from 'vue';
import {round1} from '../lib/ui/dom.ts';
import type {CovenantCurveSeries} from './infographic.ts';
import SelectInput, {
  type SelectOption,
} from '../quickref/components/SelectInput.vue';
import type {LineChartDataset} from './LineChart.vue';
import {lazyView} from '../lib/ui/lazyView.ts';

const LineChart = lazyView(() => import('./LineChart.vue'));
const props = defineProps<{
  curves: readonly CovenantCurveSeries[];
  fromLabel: string;
  toLabel: string;
}>();
const activeCurveKey = defineModel<string>({required: true});
const emit = defineEmits<{inspect: [name: string]}>();

const chartSlot = ref<HTMLElement>();
const showChart = ref(false);
// 图表位于图解中段。临近视口时才请求 Chart.js，切换曲线时复用已挂载的图表。
watch(chartSlot, (element, _, onCleanup) => {
  if (!element || showChart.value) return;
  if (typeof IntersectionObserver === 'undefined') {
    showChart.value = true;
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        showChart.value = true;
        observer.disconnect();
      }
    },
    {rootMargin: '320px 0px'},
  );
  observer.observe(element);
  onCleanup(() => observer.disconnect());
});

const curveSelectOptions = computed<readonly SelectOption<string>[]>(() =>
  props.curves.map((c) => {
    let tag: string;
    if (c.mode === 'added') {
      tag = `新增曲线 · 100层 ${c.afterAt100}${c.unit}`;
    } else if (c.mode === 'removed') {
      tag = `移除曲线 · 原100层 ${c.beforeAt100}${c.unit}`;
    } else if (c.deltaAt100 === null) {
      tag = '公式调整';
    } else if (c.deltaAt100 === 0) {
      tag = '100层持平';
    } else {
      tag = `100层 ${c.deltaAt100 > 0 ? '+' : ''}${c.deltaAt100}${c.unit}`;
    }
    return {
      value: c.key,
      label: `${c.name} · ${c.metricLabel}（${tag}）`,
    };
  }),
);

const activeCurveIndex = computed(() => {
  const idx = props.curves.findIndex((c) => c.key === activeCurveKey.value);
  return idx >= 0 ? idx : 0;
});

const activeCurve = computed<CovenantCurveSeries | undefined>(
  () => props.curves[activeCurveIndex.value],
);

function stepCurve(delta: -1 | 1): void {
  const list = props.curves;
  if (list.length <= 1) return;
  const nextIdx = (activeCurveIndex.value + delta + list.length) % list.length;
  activeCurveKey.value = list[nextIdx].key;
}

const activeCurveDatasets = computed<readonly LineChartDataset[]>(() => {
  const c = activeCurve.value;
  if (!c) return [];
  const datasets: LineChartDataset[] = [];
  if (c.beforeValues) {
    datasets.push({
      label:
        c.mode === 'removed'
          ? `${props.fromLabel}（已移除）`
          : `${props.fromLabel}（原来）`,
      data: c.beforeValues,
      color: c.mode === 'removed' ? 'var(--red)' : 'var(--ink3)',
      dashed: true,
    });
  }
  if (c.afterValues) {
    datasets.push({
      label:
        c.mode === 'added'
          ? `${props.toLabel}（新增曲线）`
          : `${props.toLabel}（更新后）`,
      data: c.afterValues,
      color: c.color,
      fillToIndex: c.beforeValues ? 0 : undefined,
    });
  }
  return datasets;
});

const curveRows = computed(() => {
  const c = activeCurve.value;
  if (!c) return [];
  return c.layers.map((layer, index) => {
    const before = c.beforeValues ? c.beforeValues[index] : null;
    const after = c.afterValues ? c.afterValues[index] : null;
    const delta =
      before !== null && after !== null ? round1(after - before) : null;
    return {layer, before, after, delta};
  });
});

const curveSnapshots = computed(() =>
  curveRows.value.filter(
    ({layer}) => layer === 0 || layer === 100 || layer === 200,
  ),
);

const curveMilestoneNotes = computed<readonly string[]>(() => {
  const c = activeCurve.value;
  if (!c) return [];
  const notes: string[] = [];
  if (c.mode === 'added') {
    notes.push(`新增层数成长项${c.condition ? `（${c.condition}）` : ''}`);
  } else if (c.mode === 'removed') {
    notes.push(`已移除该层数成长项${c.condition ? `（${c.condition}）` : ''}`);
  } else if (c.condition) {
    notes.push(`触发条件：${c.condition}`);
  }
  if (c.beforeCycleEvery !== c.afterCycleEvery) {
    const cycle = (every: number | null) =>
      every === null ? '无' : `每 ${every} 层`;
    notes.push(
      `循环奖励周期：${cycle(c.beforeCycleEvery)} → ${cycle(c.afterCycleEvery)}`,
    );
  }
  if (
    c.beforeBreakpoints.join(',') !== c.afterBreakpoints.join(',') &&
    (c.beforeBreakpoints.length || c.afterBreakpoints.length)
  ) {
    notes.push(
      `层数门槛：${c.beforeBreakpoints.join('/') || '无'} 层 → ${c.afterBreakpoints.join('/') || '无'} 层`,
    );
  }
  return notes;
});
</script>

<template>
  <div v-if="activeCurve" class="ig-curve-box">
    <div class="ig-curve-head">
      <SelectInput
        v-model="activeCurveKey"
        class="ig-curve-select"
        :options="curveSelectOptions"
        aria-label="选择盟约查看叠层折线对比" />

      <div
        v-if="curves.length > 1"
        class="ig-curve-pager"
        role="group"
        aria-label="切换上下一条盟约曲线">
        <button
          type="button"
          class="ig-pager-btn"
          aria-label="上一盟约曲线"
          @click="stepCurve(-1)">
          ‹
        </button>
        <span class="ig-pager-idx">
          {{ activeCurveIndex + 1 }}/{{ curves.length }}
        </span>
        <button
          type="button"
          class="ig-pager-btn"
          aria-label="下一盟约曲线"
          @click="stepCurve(1)">
          ›
        </button>
      </div>

      <button
        type="button"
        class="ig-more-link"
        @click="emit('inspect', activeCurve.name)">
        词条 ▸
      </button>
    </div>

    <!-- 关键层数节点快照 -->
    <div class="ig-snap-strip">
      <div
        v-for="snap in curveSnapshots"
        :key="snap.layer"
        class="ig-snap-pill">
        <span class="ig-snap-lv">{{ snap.layer }}层</span>
        <span class="ig-snap-val">
          <template v-if="snap.before !== null && snap.after !== null">
            <em>{{ snap.before }}</em>
            →
            <b>{{ snap.after }}{{ activeCurve.unit }}</b>
          </template>
          <template v-else-if="snap.after !== null">
            <b>{{ snap.after }}{{ activeCurve.unit }}</b>
          </template>
          <template v-else-if="snap.before !== null">
            <em>{{ snap.before }}{{ activeCurve.unit }}</em>
          </template>
        </span>
        <span
          v-if="snap.delta !== null && snap.delta !== 0"
          :class="['ig-delta-chip', snap.delta > 0 ? 'up' : 'down']">
          {{ snap.delta > 0 ? '+' : '' }}{{ snap.delta }}{{ activeCurve.unit }}
        </span>
        <span v-else-if="activeCurve.mode === 'added'" class="ig-delta-chip up">
          新增
        </span>
        <span
          v-else-if="activeCurve.mode === 'removed'"
          class="ig-delta-chip down">
          移除
        </span>
      </div>
    </div>

    <div v-if="curveMilestoneNotes.length" class="ig-ms-notes">
      <span v-for="note in curveMilestoneNotes" :key="note" class="ig-ms-tag">
        {{ note }}
      </span>
    </div>

    <div ref="chartSlot" class="ig-chart-slot">
      <LineChart
        v-if="showChart"
        :labels="activeCurve.layers"
        :datasets="activeCurveDatasets"
        x-suffix="层"
        :y-suffix="activeCurve.unit"
        :aria-label="`${activeCurve.name} 0至200层${activeCurve.metricLabel}更新前后折线对比图`" />
    </div>
    <details class="ig-curve-data">
      <summary>查看折线数据</summary>
      <table>
        <caption class="sr-only">
          {{ activeCurve.name }} · {{ activeCurve.metricLabel }}
        </caption>
        <thead>
          <tr>
            <th scope="col">层数</th>
            <th v-if="activeCurve.beforeValues" scope="col">
              {{ fromLabel }}（原来）
            </th>
            <th v-if="activeCurve.afterValues" scope="col">
              {{ toLabel }}（更新后）
            </th>
            <th
              v-if="activeCurve.beforeValues && activeCurve.afterValues"
              scope="col">
              差值
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in curveRows" :key="row.layer">
            <th scope="row">{{ row.layer }} 层</th>
            <td v-if="activeCurve.beforeValues">
              {{ row.before }}{{ activeCurve.unit }}
            </td>
            <td v-if="activeCurve.afterValues">
              {{ row.after }}{{ activeCurve.unit }}
            </td>
            <td v-if="activeCurve.beforeValues && activeCurve.afterValues">
              {{ row.delta && row.delta > 0 ? '+' : '' }}{{ row.delta ?? 0
              }}{{ activeCurve.unit }}
            </td>
          </tr>
        </tbody>
      </table>
    </details>
  </div>
</template>

<style scoped>
.ig-chart-slot {
  min-width: 0;
  min-height: 224px;
}
@media (max-height: 600px) {
  .ig-chart-slot {
    min-height: 184px;
  }
}

.ig-curve-box {
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--line);
  background: var(--surface2);
  display: grid;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}

.ig-curve-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
}

.ig-curve-select {
  flex: 1 1 160px;
  min-width: 0;
}

.ig-curve-pager {
  flex: none;
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--line2);
  border-radius: 7px;
  background: var(--surface);
  overflow: hidden;
}

.ig-pager-btn {
  min-width: 30px;
  min-height: 34px;
  padding: 0 6px;
  border: 0;
  background: transparent;
  color: var(--ink2);
  font-family: var(--fn);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}
.ig-pager-btn:hover {
  color: var(--accent);
  background: var(--accent-soft);
}

.ig-pager-idx {
  padding: 0 5px;
  font-family: var(--fn);
  font-size: 11.5px;
  color: var(--ink3);
  white-space: nowrap;
}

@container diff-view (max-width: 460px) {
  .ig-curve-head {
    flex-wrap: wrap;
    justify-content: space-between;
  }
  .ig-curve-select {
    flex-basis: 100%;
  }
}

.ig-snap-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  min-width: 0;
}

@container diff-view (max-width: 440px) {
  .ig-snap-strip {
    grid-template-columns: minmax(0, 1fr);
  }
}

.ig-snap-pill {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--surface);
  border: 1px solid var(--line);
  font-family: var(--fn);
  font-size: 12px;
  min-width: 0;
}
.ig-snap-lv {
  color: var(--ink3);
  font-weight: 600;
}
.ig-snap-val em {
  font-style: normal;
  color: var(--ink3);
}

.ig-ms-notes {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.ig-ms-tag {
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 5px;
  background: var(--accent-soft);
  border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
  color: var(--ink);
}
.ig-curve-data {
  border-top: 1px solid var(--line);
}
.ig-curve-data > summary {
  min-height: 34px;
  padding-block: 8px;
  cursor: pointer;
}
.ig-curve-data table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.ig-curve-data :is(th, td) {
  padding: 4px 6px;
  border-bottom: 1px solid var(--line);
  text-align: end;
}
.ig-curve-data :is(th, td):first-child {
  text-align: start;
}
</style>
