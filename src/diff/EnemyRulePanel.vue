<script setup lang="ts">
import {computed, onMounted, ref} from 'vue';
import type {LeaderHealthDelta} from '../lib/season/leaderHealth.ts';
import Segmented from '../quickref/components/Segmented.vue';
import SectionHeading from '../quickref/components/SectionHeading.vue';
import type {DiffCategory} from './comparison.ts';
import type {
  BountyDiffChip,
  GlobalRuleChangeTag,
  LeaderHpDeltaBar,
} from './infographic.ts';

const props = defineProps<{
  leaders: readonly LeaderHpDeltaBar[];
  bounties: readonly BountyDiffChip[];
  ruleChanges: readonly GlobalRuleChangeTag[];
  fromLabel: string;
  toLabel: string;
}>();

const emit = defineEmits<{
  selectCategory: [category: DiffCategory];
  inspectEntity: [category: DiffCategory, name: string, key?: string];
}>();

const showAllBounties = ref(false);
const BOUNTY_PREVIEW = 8;

// 分享链接可能在异步图解载入前已完成浏览器的首次锚点定位。
onMounted(() => {
  if (location.hash === '#boss-health')
    document
      .getElementById('boss-health')
      ?.scrollIntoView({behavior: 'instant'});
});

const visibleBounties = computed(() =>
  showAllBounties.value || props.bounties.length <= BOUNTY_PREVIEW
    ? props.bounties
    : props.bounties.slice(0, BOUNTY_PREVIEW),
);

const modeOptions = [
  {id: 'multi', label: '联合模拟'},
  {id: 'single', label: '个人模拟'},
] as const;
const formOptions = [
  {id: 'normal', label: '普通形态'},
  {id: 'hidden', label: '隐秘核心'},
] as const;
const selectedMode = ref<LeaderHealthDelta['group']>('multi');
const selectedForm = ref<LeaderHealthDelta['form']>('normal');
const allRows = computed(() => props.leaders.flatMap((ld) => ld.health));
const stableHp = computed(
  () =>
    allRows.value.length > 0 &&
    allRows.value.every(
      (row) => row.before !== null && row.before === row.after,
    ),
);
const modes = computed(() =>
  modeOptions.filter((m) => allRows.value.some((r) => r.group === m.id)),
);
const mode = computed(
  () => modes.value.find((m) => m.id === selectedMode.value) ?? modes.value[0],
);
const forms = computed(() =>
  formOptions.filter((f) =>
    allRows.value.some((r) => r.group === mode.value?.id && r.form === f.id),
  ),
);
const form = computed(
  () => forms.value.find((f) => f.id === selectedForm.value) ?? forms.value[0],
);
const integer = new Intl.NumberFormat('zh-CN');
const percent = new Intl.NumberFormat('zh-CN', {maximumFractionDigits: 2});

function displayHp(value: number | null) {
  return value === null ? '—' : integer.format(value);
}

function describeHp(row: LeaderHealthDelta) {
  const delta =
    row.before !== null && row.after !== null ? row.after - row.before : null;
  const rate =
    delta !== null && row.before !== null && row.before > 0
      ? (100 * delta) / row.before
      : null;
  const direction: 'unknown' | 'up' | 'down' | 'flat' =
    delta === null ? 'unknown' : delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
  const sign = direction === 'up' ? '+' : '−';
  const percentage =
    rate === null
      ? ''
      : delta === 0
        ? '0%'
        : Math.abs(rate) < 0.01
          ? '<0.01%'
          : `${sign}${percent.format(Math.abs(rate))}%`;
  return {
    ...row,
    direction,
    rate,
    percentage,
    difference:
      delta === null
        ? '无可比数据'
        : delta === 0
          ? '持平'
          : sign + integer.format(Math.abs(delta)),
  } as const;
}

// 个人模拟有许多相邻规程等级。默认给出连续区间的方向，逐档精确数值可展开。
function directionRanges(rows: ReturnType<typeof describeHp>[]): string {
  if (rows.length && rows.every((row) => row.direction === 'flat'))
    return `${rows.length} 档基础生命均持平`;
  const labels = {
    up: '↑ 上调',
    down: '↓ 下调',
    flat: '持平',
    unknown: '无可比数据',
  };
  const ranges: string[] = [];
  for (let start = 0; start < rows.length;) {
    const first = rows[start]!;
    let end = start;
    while (
      end + 1 < rows.length &&
      rows[end + 1]!.direction === first.direction
    ) {
      const left = /^(.*?)(\d+)(\D*)$/.exec(rows[end]!.modeLabel);
      const right = /^(.*?)(\d+)(\D*)$/.exec(rows[end + 1]!.modeLabel);
      if (
        !left ||
        !right ||
        left[1] !== right[1] ||
        left[3] !== right[3] ||
        Number(right[2]) !== Number(left[2]) + 1
      )
        break;
      end++;
    }
    const last = rows[end]!;
    const label =
      start === end ? first.modeLabel : `${first.modeLabel}至${last.modeLabel}`;
    ranges.push(`${label} ${labels[first.direction]}`);
    start = end + 1;
  }
  return ranges.join(' · ');
}

const cards = computed(() =>
  props.leaders.flatMap((leader) => {
    const rows = leader.health
      .filter((r) => r.group === mode.value?.id && r.form === form.value?.id)
      .map(describeHp);
    if (!rows.length && leader.health.length) return [];
    return [{leader, rows, ranges: directionRanges(rows)}];
  }),
);
const maxRate = computed(() =>
  Math.max(
    1,
    ...cards.value.flatMap(({rows}) =>
      rows.map((row) => Math.abs(row.rate ?? 0)),
    ),
  ),
);

const totalCount = computed(
  () =>
    props.leaders.filter((leader) => leader.status !== 'unchanged').length +
    props.bounties.length +
    (props.ruleChanges.length ? 1 : 0),
);
</script>

<template>
  <section
    id="boss-health"
    class="ig-card"
    aria-label="Boss领袖、悬赏敌人与全局规则变化">
    <SectionHeading
      title="Boss 领袖、悬赏与赛制规则变化"
      :count="totalCount ? `${totalCount} 项` : `${leaders.length} 名领袖`"
      :desc="
        stableHp
          ? `${allRows.length} 个可出战档位的基础生命持平。回合加成另列。`
          : undefined
      "
      accent="var(--red)"
      variant="bar"
      :level="3">
      <template #extra>
        <button
          type="button"
          class="ig-more-link"
          @click="emit('selectCategory', 'rules')">
          Boss与规则 ▸
        </button>
      </template>
    </SectionHeading>

    <div v-if="leaders.length" class="er-hp">
      <div v-if="modes.length || forms.length" class="er-hp-filters">
        <Segmented
          v-if="modes.length > 1"
          :labels="modes.map((m) => m.label)"
          :active="modes.findIndex((m) => m.id === mode?.id)"
          attr="boss-simulation"
          aria-label="领袖生命模拟模式"
          @change="(i) => (selectedMode = modes[i]?.id ?? selectedMode)" />
        <span v-else>{{ mode?.label }}</span>
        <Segmented
          v-if="forms.length > 1"
          :labels="forms.map((f) => f.label)"
          :active="forms.findIndex((f) => f.id === form?.id)"
          attr="boss-form"
          aria-label="领袖形态"
          @change="(i) => (selectedForm = forms[i]?.id ?? selectedForm)" />
        <span v-else>{{ form?.label }}</span>
      </div>

      <article
        v-for="{leader, rows, ranges} in cards"
        :key="`${leader.key}/${mode?.id}/${form?.id}`"
        class="er-boss-row">
        <header class="er-boss-head">
          <img
            class="er-boss-av"
            :src="leader.iconSrc"
            alt=""
            width="34"
            height="34"
            loading="lazy"
            decoding="async" />
          <div class="er-boss-title">
            <b>{{ leader.name }}</b>
            <span v-if="leader.addedHiddenCore" class="er-hc-pill">
              新增隐秘核心
            </span>
            <span
              v-if="leader.status === 'removed'"
              class="er-mini-tag is-removed">
              移出轮换
            </span>
            <span v-if="leader.status === 'added'" class="er-mini-tag is-added">
              新入池
            </span>
          </div>
          <button
            type="button"
            class="er-boss-link"
            :aria-label="`查看${leader.name}完整差异`"
            @click="emit('inspectEntity', 'rules', leader.name, leader.key)">
            详情 ▸
          </button>
        </header>
        <p v-if="leader.note" class="er-boss-note">{{ leader.note }}</p>
        <details
          v-if="rows.length"
          class="er-hp-details"
          :open="rows.length <= 6">
          <summary
            :aria-label="`${leader.name} · ${mode?.label} · ${form?.label}逐档生命，${ranges}`">
            {{ ranges }}
          </summary>
          <table class="er-hp-table">
            <caption class="sr-only">
              {{ leader.name }} · {{ mode?.label }} · {{ form?.label }}生命值
            </caption>
            <thead>
              <tr>
                <th scope="col">难度</th>
                <th scope="col">{{ fromLabel }}</th>
                <th scope="col">{{ toLabel }}</th>
                <th scope="col">生命差值</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rows" :key="row.modeId">
                <th scope="row">{{ row.modeLabel }}</th>
                <td>{{ displayHp(row.before) }}</td>
                <td>{{ displayHp(row.after) }}</td>
                <td :class="['er-hp-change', `is-${row.direction}`]">
                  <strong>{{ row.difference }}</strong>
                  <small v-if="row.percentage">{{ row.percentage }}</small>
                  <span
                    v-if="row.rate !== null"
                    class="er-track"
                    aria-hidden="true">
                    <i
                      v-if="row.rate !== 0"
                      :style="{
                        width: `${(Math.abs(row.rate) / maxRate) * 50}%`,
                      }"></i>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </details>
        <p v-else class="er-no-values">此版本组合没有可核对的逐档生命数据。</p>
      </article>
    </div>

    <!-- 悬赏敌人变动 -->
    <div v-if="bounties.length" class="er-sub-block">
      <div class="er-sub-caption">悬赏敌人变动（{{ bounties.length }} 项）</div>
      <div class="er-bounty-grid">
        <button
          v-for="b in visibleBounties"
          :key="b.key"
          type="button"
          :class="['er-bounty-chip', `is-${b.status}`]"
          @click="emit('inspectEntity', 'rules', b.name, b.key)">
          <img
            :src="b.iconSrc"
            alt=""
            width="28"
            height="28"
            loading="lazy"
            decoding="async" />
          <span class="er-bounty-meta">
            <b>
              {{
                b.status === 'added'
                  ? `+${b.name}`
                  : b.status === 'removed'
                    ? `−${b.name}`
                    : b.name
              }}
            </b>
            <small>{{ b.fundsText }} · {{ b.summary }}</small>
          </span>
        </button>
      </div>
      <button
        v-if="bounties.length > BOUNTY_PREVIEW"
        type="button"
        class="er-expand-btn"
        @click="showAllBounties = !showAllBounties">
        {{
          showAllBounties
            ? '收起部分悬赏'
            : `展开其余 ${bounties.length - BOUNTY_PREVIEW} 项悬赏敌人`
        }}
      </button>
    </div>

    <!-- 全局赛制规则变动项（含极速/联合调度中心、回合时限、决策回合等） -->
    <div v-if="ruleChanges.length" class="er-sub-block">
      <div class="er-sub-caption">全局赛制规则调整项</div>
      <button
        type="button"
        class="er-rule-tags"
        @click="
          emit(
            'inspectEntity',
            'rules',
            '全局赛制与调度中心规则',
            'global:rules',
          )
        ">
        <span v-for="rc in ruleChanges" :key="rc.key" class="er-rule-pill">
          {{ rc.label }}
        </span>
        <span class="er-rule-go">核对规则表 ▸</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
#boss-health {
  scroll-margin-top: 90px;
}
.er-hp {
  container: boss-health / inline-size;
  display: grid;
  gap: 8px;
  min-width: 0;
}
.er-hp-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 10px;
}
.er-hp-filters > span {
  color: var(--ink2);
  font-size: 12px;
}
.er-hp-filters :deep(.seg button),
.er-boss-link {
  min-height: 34px;
}
.er-boss-row {
  min-width: 0;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--surface2);
}
.er-boss-head,
.er-boss-title {
  display: flex;
  align-items: center;
  gap: 7px;
}
.er-boss-av {
  width: 30px;
  height: 30px;
  flex: none;
  border-radius: 5px;
  border: 1px solid var(--line);
  object-fit: cover;
}
.er-boss-title {
  flex-wrap: wrap;
  min-width: 0;
  font-size: 14px;
}
.er-boss-link {
  margin-left: auto;
  flex: none;
  padding: 0 5px;
  border: 0;
  background: transparent;
  color: var(--teal);
  cursor: pointer;
}
.er-mini-tag,
.er-hc-pill {
  padding: 1px 5px;
  font-size: 11px;
  font-weight: 600;
  border-radius: 4px;
}
.er-hc-pill,
.er-mini-tag.is-added {
  background: var(--df-add-bg-strong);
  color: var(--df-add-ink);
}
.er-mini-tag.is-removed {
  background: var(--df-del-bg-strong);
  color: var(--df-del-ink);
}
.er-hp-details > summary {
  padding-block: 7px;
  min-height: 34px;
  font-size: 12px;
  color: var(--ink2);
  cursor: pointer;
}
.er-hp-details[open] > summary {
  border-bottom: 1px solid var(--line);
}
.er-hp-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.er-hp-table :is(th, td) {
  padding: 5px 3px;
  overflow-wrap: anywhere;
  text-align: right;
}
.er-hp-table th:first-child {
  text-align: left;
  width: 20%;
}
.er-hp-table thead th {
  font-weight: 500;
  color: var(--ink2);
}
.er-hp-table th:last-child {
  width: 27%;
}
.er-hp-table tbody tr + tr {
  border-top: 1px solid var(--line);
}
.er-hp-change {
  position: relative;
}
.er-hp-change :is(strong, small) {
  display: block;
}
.er-hp-change small {
  font-size: 0.9em;
}
.er-hp-change.is-up {
  color: var(--df-del-ink);
}
.er-hp-change.is-down {
  color: var(--df-add-ink);
}
.er-hp-change:is(.is-flat, .is-unknown) {
  color: var(--ink3);
}
.er-track {
  position: relative;
  display: block;
  height: 3px;
  margin-top: 3px;
  border-radius: 2px;
  background: var(--line);
}
.er-track::before {
  position: absolute;
  left: 50%;
  width: 1px;
  height: 100%;
  background: var(--ink3);
  content: '';
}
.er-track i {
  position: absolute;
  height: 100%;
  min-width: 2px;
  border-radius: 2px;
  background: currentColor;
}
.is-up .er-track i {
  left: 50%;
}
.is-down .er-track i {
  right: 50%;
}
.er-boss-note,
.er-no-values {
  margin: 5px 0 0;
  font-size: 12px;
  color: var(--ink3);
}
@container boss-health (max-width: 370px) {
  .er-boss-row {
    padding: 5px;
  }
  .er-hp-table :is(th, td) {
    padding-inline: 2px;
  }
  .er-hp-table {
    font-size: 11.5px;
  }
}
@media (max-height: 600px) {
  .er-boss-row {
    padding-block: 4px;
  }
  .er-hp-table :is(th, td) {
    padding-block: 3px;
  }
}

.er-sub-block {
  display: grid;
  gap: 6px;
}
.er-sub-caption {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink3);
}
.er-bounty-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
  gap: 6px;
}
.er-bounty-chip {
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
}
.er-bounty-chip:hover {
  border-color: var(--accent);
}
.er-bounty-chip.is-added {
  border-color: var(--df-add-border);
  background: var(--df-add-bg);
}
.er-bounty-chip.is-removed {
  border-color: var(--df-del-border);
  background: var(--df-del-bg);
}
.er-bounty-chip img {
  width: 28px;
  height: 28px;
  border-radius: 5px;
  object-fit: cover;
  flex: none;
}
.er-bounty-meta {
  display: grid;
  min-width: 0;
  flex: 1;
}
.er-bounty-meta b {
  font-size: 12.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.er-bounty-meta small {
  font-size: 11px;
  color: var(--ink3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.er-rule-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-height: 38px;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--surface2);
  cursor: pointer;
  text-align: left;
}
.er-rule-tags:hover {
  border-color: var(--accent);
}
.er-rule-pill {
  font-size: 12px;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--line2);
  color: var(--ink);
}
.er-rule-go {
  margin-left: auto;
  font-size: 12px;
  font-weight: 600;
  color: var(--teal);
}

.er-expand-btn {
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
.er-expand-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
}
</style>
