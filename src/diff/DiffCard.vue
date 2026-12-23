<script setup lang="ts">
import {computed} from 'vue';
import EnemyAdjustmentTable from '../quickref/components/EnemyAdjustmentTable.vue';
import type {Covenant} from '../../data/index.ts';
import type {
  DiffCategory,
  EntitySideSnapshot,
  SideBadge,
  SideCovenantChip,
  VisualDiffEntry,
  VisualDiffRow,
} from './comparison.ts';
import {formatDiffPlainHtml, formatDiffSegmentsHtml} from './tokenDiff.ts';

const props = defineProps<{
  entry: VisualDiffEntry;
  fromLabel: string;
  toLabel: string;
  viewMode: 'split' | 'unified';
  covenants: Readonly<Record<string, Covenant>>;
  reversedNotes?: boolean;
  /** 仅在跨类别混排视图（全部对比 / 敌人与规则）显示子类型标签；自选/替补干员始终显示以区分池子。 */
  showSubkind?: boolean;
}>();

const expandedContext = defineModel<boolean>('expandedContext', {
  required: true,
});

const emit = defineEmits<{
  inspectEntity: [category: DiffCategory, name: string, key: string];
}>();

const STATUS_META = {
  added: {label: '+ 新增', cls: 'is-added'},
  modified: {label: '~ 调整', cls: 'is-modified'},
  removed: {label: '− 移除', cls: 'is-removed'},
  unchanged: {label: '= 未变', cls: 'is-unchanged'},
} as const;

const SUBKIND_LABEL = {
  covenant: '盟约',
  strategy: '开局策略',
  equipment: '装备',
  operator: '固定干员',
  'additional-operator': '自选/替补',
  leader: 'Boss 领袖',
  bounty: '悬赏敌人',
  'global-rule': '全局规则',
} as const;

const NOTE_KIND_META = {
  fix: {label: 'Bug 修复', cls: 'is-fix'},
  tuning: {label: '机制调优', cls: 'is-tuning'},
  mechanic: {label: '机制补充', cls: 'is-mechanic'},
} as const;

const NOTE_FALLBACK_TAGS = new Set(['机制修复', '机制调优', '机制补充']);

const statusInfo = computed(() => {
  if (props.entry.noteOnly) {
    return {label: '✦ 修正', cls: 'is-note'};
  }
  return STATUS_META[props.entry.status];
});

const unifiedSide = computed(() => props.entry.right ?? props.entry.left);

const shouldShowSubkind = computed(
  () =>
    Boolean(props.showSubkind) || props.entry.subKind === 'additional-operator',
);

/**
 * 过滤掉已在正文说明区展示的 note.summary 与泛用说明标签，避免卡片顶部与正文重复出现同一句话。
 * Unified 模式下，若只有单项字段改动且无替换联动，字段标题本身紧贴下方可见，不再重复堆标签。
 */
const headerChangeTags = computed(() => {
  const {entry, viewMode} = props;
  if (!entry.changeTags.length) return [];
  const noteSummaries = new Set(
    entry.notes.map((note) => note.summary).filter(Boolean),
  );
  const filtered = entry.changeTags.filter((tag) => {
    if (noteSummaries.has(tag)) return false;
    if (entry.notes.length > 0 && NOTE_FALLBACK_TAGS.has(tag)) return false;
    return true;
  });
  if (
    viewMode === 'unified' &&
    entry.links.length === 0 &&
    entry.changedCount <= 1
  ) {
    return [];
  }
  return filtered.slice(0, 2);
});

/** Unified 模式下合并展示右侧保留/新增盟约芯片，以及左侧被移除的盟约芯片（带删除线）。 */
const unifiedCovenantChips = computed<readonly SideCovenantChip[]>(() => {
  const rightChips = props.entry.right?.covenantChips ?? [];
  const leftChips = props.entry.left?.covenantChips ?? [];
  if (!props.entry.right) return leftChips;
  const removedFromLeft = leftChips.filter((c) => c.diffState === 'removed');
  return [...rightChips, ...removedFromLeft];
});

/** 仅调整生命值的策略默认采用紧凑卡片，点底栏后再展开完整字段对比。 */
const isCompactHpStrategy = computed(
  () =>
    props.entry.strategyChangeKind === 'hp-only' &&
    !props.entry.notes.length &&
    !expandedContext.value,
);

const isSingleSide = computed(
  () => props.entry.status === 'added' || props.entry.status === 'removed',
);

const defaultVisibleRows = computed<readonly VisualDiffRow[]>(() => {
  const {entry} = props;
  if (entry.status === 'unchanged' || entry.noteOnly) return [];
  if (isSingleSide.value) {
    const primaries = entry.rows.filter((row) => row.importance === 'primary');
    return primaries.length ? primaries : entry.rows;
  }
  return entry.rows.filter((row) => row.changed);
});

const foldableCount = computed(() => {
  const hidden = props.entry.rows.length - defaultVisibleRows.value.length;
  if (props.entry.status === 'unchanged' || props.entry.noteOnly) {
    return props.entry.rows.length;
  }
  if (isSingleSide.value) return hidden;
  return hidden > 1 ? hidden : 0;
});

const visibleRows = computed<readonly VisualDiffRow[]>(() => {
  if (expandedContext.value) return props.entry.rows;
  if (foldableCount.value > 0) return defaultVisibleRows.value;
  return props.entry.rows;
});

const showFooterToggle = computed(
  () => foldableCount.value > 0 || isCompactHpStrategy.value,
);

const foldToggleText = computed(() => {
  if (isCompactHpStrategy.value) return '展开原技能与完整属性';
  if (expandedContext.value) {
    if (props.entry.noteOnly) return '收起原面板';
    if (props.entry.status === 'unchanged') return '收起全部属性';
    if (isSingleSide.value) return '收起次要与诊断属性';
    return '收起未变动属性';
  }
  if (props.entry.noteOnly)
    return `查看原面板（${foldableCount.value} 项属性）`;
  if (props.entry.status === 'unchanged') {
    return `查看全部 ${foldableCount.value} 项属性`;
  }
  if (isSingleSide.value) {
    return `展开其余 ${foldableCount.value} 项默认与诊断属性`;
  }
  return `展开其余 ${foldableCount.value} 项未变动属性`;
});

const compactSkillPreview = computed(() => {
  const skill = props.entry.rows.find((r) => r.key === 'skill')?.after;
  const effect = props.entry.rows.find((r) => r.key === 'effect')?.after;
  if (!effect) return '';
  return skill ? `【${skill}】${effect}` : effect;
});

function splitBadges(badges: readonly SideBadge[]): {
  tier: SideBadge | undefined;
  rest: readonly SideBadge[];
} {
  const tier = badges.find((badge) => badge.tone === 'tier');
  const rest = tier ? badges.filter((badge) => badge !== tier) : badges;
  return {tier, rest};
}

const leftBadgeParts = computed(() =>
  props.entry.left ? splitBadges(props.entry.left.badges) : null,
);
const rightBadgeParts = computed(() =>
  props.entry.right ? splitBadges(props.entry.right.badges) : null,
);
const unifiedBadgeParts = computed(() =>
  unifiedSide.value ? splitBadges(unifiedSide.value.badges) : null,
);

function leftRowHtml(row: VisualDiffRow): string {
  if (row.before === null) return '';
  if (row.tokenDiff) {
    return formatDiffSegmentsHtml(row.tokenDiff.left, props.covenants);
  }
  return formatDiffPlainHtml(row.before, props.covenants);
}

function rightRowHtml(row: VisualDiffRow): string {
  if (row.after === null) return '';
  if (row.tokenDiff) {
    return formatDiffSegmentsHtml(row.tokenDiff.right, props.covenants);
  }
  return formatDiffPlainHtml(row.after, props.covenants);
}

function sideIconClass(side: EntitySideSnapshot): string {
  return `df-avatar is-${side.iconKind}${side.iconKind === 'covenant' ? ' cv-emblem-bg' : ''}`;
}
</script>

<template>
  <article
    :class="[
      'df-card',
      statusInfo.cls,
      {
        'is-compact': isCompactHpStrategy,
        'is-strategy': entry.category === 'strategies',
      },
    ]">
    <!-- 模式 0：策略「仅调生命值」紧凑单头卡片（单层视觉重心：头像 + 名称 + 生命变动） -->
    <template v-if="isCompactHpStrategy && entry.hpDelta && unifiedSide">
      <div class="df-hp-compact">
        <span
          v-if="unifiedSide.iconSrc"
          :class="sideIconClass(unifiedSide)"
          :style="
            unifiedSide.accentColor
              ? {'--c': unifiedSide.accentColor}
              : undefined
          ">
          <img
            :src="unifiedSide.iconSrc"
            alt=""
            width="40"
            height="40"
            loading="lazy"
            decoding="async" />
        </span>
        <div class="df-hp-main">
          <div class="df-hero-top">
            <b class="df-card-title">{{ entry.name }}</b>
            <span v-if="entry.strategyCategory" class="df-subkind-tag">
              {{ entry.strategyCategory }}
            </span>
            <span :class="['df-status-pill', statusInfo.cls]">
              {{ statusInfo.label }}
            </span>
          </div>
          <div class="df-hp-line">
            <span class="df-field-label">初始生命</span>
            <span class="df-hp-old">{{ entry.hpDelta.before }}</span>
            <span class="df-hp-arr" aria-hidden="true">→</span>
            <b class="df-hp-new">{{ entry.hpDelta.after }}</b>
            <span
              :class="[
                'df-delta-pill',
                entry.hpDelta.diff > 0 ? 'is-up' : 'is-down',
              ]">
              {{ entry.hpDelta.diff > 0 ? '+' : '−'
              }}{{ Math.abs(entry.hpDelta.diff) }}
            </span>
          </div>
          <p
            v-if="compactSkillPreview"
            class="df-hp-preview"
            v-html="formatDiffPlainHtml(compactSkillPreview, covenants)"></p>
        </div>
      </div>

      <div v-if="entry.links.length" class="df-link-strip">
        <button
          v-for="link in entry.links"
          :key="`${link.kind}:${link.targetKey}`"
          type="button"
          :class="['df-link-pill', `is-${link.kind}`]"
          @click="
            emit(
              'inspectEntity',
              link.targetCategory,
              link.targetName,
              link.targetKey,
            )
          ">
          <span aria-hidden="true">⇄</span>
          <span>{{ link.label }}</span>
          <small v-if="link.detail">· {{ link.detail }}</small>
          <span class="df-link-go" aria-hidden="true">查看 ▸</span>
        </button>
      </div>
    </template>

    <!-- 模式 A：图形化左右双栏对比（Split Diff） -->
    <template v-else-if="viewMode === 'split'">
      <header class="df-card-head">
        <span :class="['df-status-pill', statusInfo.cls]">
          {{ statusInfo.label }}
        </span>
        <b class="df-card-title">{{ entry.name }}</b>
        <span v-if="shouldShowSubkind" class="df-subkind-tag">
          {{ SUBKIND_LABEL[entry.subKind] }}
        </span>
        <span v-for="tag in headerChangeTags" :key="tag" class="df-change-tag">
          {{ tag }}
        </span>
        <span class="df-card-spacer" aria-hidden="true"></span>
        <span
          v-if="entry.status === 'modified' && !entry.noteOnly"
          class="df-card-stat">
          {{ entry.changedCount }} 项变更
        </span>
      </header>

      <div v-if="entry.links.length" class="df-link-strip">
        <button
          v-for="link in entry.links"
          :key="`${link.kind}:${link.targetKey}`"
          type="button"
          :class="['df-link-pill', `is-${link.kind}`]"
          @click="
            emit(
              'inspectEntity',
              link.targetCategory,
              link.targetName,
              link.targetKey,
            )
          ">
          <span aria-hidden="true">⇄</span>
          <span>{{ link.label }}</span>
          <small v-if="link.detail">· {{ link.detail }}</small>
          <span class="df-link-go" aria-hidden="true">查看 ▸</span>
        </button>
      </div>

      <div class="df-split">
        <!-- 第 0 行：左右实体头部名片对照（纯补充条目无实体快照时省略） -->
        <div v-if="entry.left || entry.right" class="df-pair df-id-pair">
          <div
            :class="[
              'df-cell',
              'df-id-cell',
              'is-left',
              {
                'is-empty': !entry.left,
                'is-tinted': entry.status === 'removed',
              },
            ]"
            :data-t="entry.left?.tier">
            <template v-if="entry.left && leftBadgeParts">
              <span class="df-gutter" aria-hidden="true">
                {{ entry.status === 'unchanged' || entry.noteOnly ? ' ' : '−' }}
              </span>
              <span
                v-if="entry.left.iconSrc"
                :class="sideIconClass(entry.left)"
                :style="
                  entry.left.accentColor
                    ? {'--c': entry.left.accentColor}
                    : undefined
                ">
                <img
                  :src="entry.left.iconSrc"
                  alt=""
                  width="38"
                  height="38"
                  loading="lazy"
                  decoding="async" />
              </span>
              <span v-else class="df-rule-glyph" aria-hidden="true">⚙</span>
              <div class="df-id-meta">
                <div class="df-meta-line">
                  <span
                    v-if="leftBadgeParts.tier"
                    class="df-tier-pill"
                    :data-t="leftBadgeParts.tier.tier">
                    {{ leftBadgeParts.tier.label }}
                  </span>
                  <span
                    v-for="(badge, bIdx) in leftBadgeParts.rest"
                    :key="bIdx"
                    :class="[
                      'df-meta-item',
                      badge.tone ? `is-${badge.tone}` : '',
                    ]">
                    {{ badge.label }}
                  </span>
                </div>
                <div v-if="entry.left.covenantChips.length" class="df-cov-row">
                  <span
                    v-for="chip in entry.left.covenantChips"
                    :key="chip.name"
                    :class="[
                      'df-cov-chip',
                      chip.diffState === 'removed' ? 'is-del' : '',
                    ]"
                    :style="{'--c': chip.color}">
                    <i
                      v-if="chip.iconSrc"
                      class="cv-ic"
                      :style="{'--cv-ic': `url('${chip.iconSrc}')`}"
                      aria-hidden="true"></i>
                    <span>{{ chip.name }}</span>
                  </span>
                </div>
              </div>
            </template>
            <div v-else class="df-empty-pane">
              <span>∅ {{ fromLabel }} 未收录</span>
            </div>
          </div>

          <div
            :class="[
              'df-cell',
              'df-id-cell',
              'is-right',
              {
                'is-empty': !entry.right,
                'is-tinted': entry.status === 'added',
              },
            ]"
            :data-t="entry.right?.tier">
            <template v-if="entry.right && rightBadgeParts">
              <span class="df-gutter" aria-hidden="true">
                {{ entry.status === 'unchanged' || entry.noteOnly ? ' ' : '+' }}
              </span>
              <span
                v-if="entry.right.iconSrc"
                :class="sideIconClass(entry.right)"
                :style="
                  entry.right.accentColor
                    ? {'--c': entry.right.accentColor}
                    : undefined
                ">
                <img
                  :src="entry.right.iconSrc"
                  alt=""
                  width="38"
                  height="38"
                  loading="lazy"
                  decoding="async" />
              </span>
              <span v-else class="df-rule-glyph" aria-hidden="true">⚙</span>
              <div class="df-id-meta">
                <div class="df-meta-line">
                  <span
                    v-if="rightBadgeParts.tier"
                    class="df-tier-pill"
                    :data-t="rightBadgeParts.tier.tier">
                    {{ rightBadgeParts.tier.label }}
                  </span>
                  <span
                    v-for="(badge, bIdx) in rightBadgeParts.rest"
                    :key="bIdx"
                    :class="[
                      'df-meta-item',
                      badge.tone ? `is-${badge.tone}` : '',
                    ]">
                    {{ badge.label }}
                  </span>
                </div>
                <div v-if="entry.right.covenantChips.length" class="df-cov-row">
                  <span
                    v-for="chip in entry.right.covenantChips"
                    :key="chip.name"
                    :class="[
                      'df-cov-chip',
                      chip.diffState === 'added' ? 'is-add' : '',
                    ]"
                    :style="{'--c': chip.color}">
                    <i
                      v-if="chip.iconSrc"
                      class="cv-ic"
                      :style="{'--cv-ic': `url('${chip.iconSrc}')`}"
                      aria-hidden="true"></i>
                    <span>{{ chip.name }}</span>
                  </span>
                </div>
              </div>
            </template>
            <div v-else class="df-empty-pane">
              <span>∅ {{ toLabel }} 已移出</span>
            </div>
          </div>
        </div>

        <!-- 第 1..N 行：逐字段水平对齐 Hunk 行 -->
        <div
          v-for="row in visibleRows"
          :key="row.key"
          :class="[
            'df-pair',
            'df-field-pair',
            {changed: row.changed, 'is-meta': row.importance === 'meta'},
          ]">
          <!-- 左侧（Before） -->
          <div
            :class="[
              'df-cell',
              'df-field-cell',
              'is-left',
              {
                'is-del': row.changed && row.before !== null,
                'is-empty': row.before === null,
              },
            ]">
            <span class="df-gutter" aria-hidden="true">
              {{ row.before === null ? '' : row.changed ? '−' : ' ' }}
            </span>
            <div v-if="row.before !== null" class="df-field-content">
              <div class="df-field-head">
                <span class="df-field-label">{{ row.label }}</span>
                <span
                  v-if="row.importance === 'meta'"
                  class="df-meta-badge"
                  title="站内阵容诊断或推荐算法参考字段">
                  诊断标签
                </span>
              </div>
              <div class="df-field-text" v-html="leftRowHtml(row)"></div>
            </div>
            <div v-else class="df-field-void">
              <span class="df-field-label muted">{{ row.label }}</span>
              <span class="df-void-dash">— 无 —</span>
            </div>
          </div>

          <!-- 右侧（After） -->
          <div
            :class="[
              'df-cell',
              'df-field-cell',
              'is-right',
              {
                'is-add': row.changed && row.after !== null,
                'is-empty': row.after === null,
              },
            ]">
            <span class="df-gutter" aria-hidden="true">
              {{ row.after === null ? '' : row.changed ? '+' : ' ' }}
            </span>
            <div v-if="row.after !== null" class="df-field-content">
              <div class="df-field-head">
                <span class="df-field-label">{{ row.label }}</span>
                <span
                  v-if="row.importance === 'meta'"
                  class="df-meta-badge"
                  title="站内阵容诊断或推荐算法参考字段">
                  诊断标签
                </span>
                <span
                  v-if="row.delta"
                  :class="['df-delta-pill', `is-${row.delta.tone}`]">
                  {{ row.delta.text }}
                </span>
              </div>
              <div class="df-field-text" v-html="rightRowHtml(row)"></div>
            </div>
            <div v-else class="df-field-void">
              <span class="df-field-label muted">{{ row.label }}</span>
              <span class="df-void-dash">— 已移除 —</span>
            </div>
          </div>
        </div>

        <!-- 挂载到该实体的机制修正 / Bug 修复说明 -->
        <div v-if="entry.notes.length" class="df-notes-block">
          <div v-if="reversedNotes" class="df-notes-rev">
            反向对比提示：以下为较新版本引入的修正说明
          </div>
          <div v-for="note in entry.notes" :key="note.id" class="df-note-row">
            <div class="df-note-head">
              <span :class="['df-note-pill', NOTE_KIND_META[note.kind].cls]">
                {{ NOTE_KIND_META[note.kind].label }}
              </span>
              <b
                v-if="note.summary && note.summary !== entry.name"
                class="df-note-title">
                {{ note.summary }}
              </b>
            </div>
            <EnemyAdjustmentTable
              v-if="note.enemyTable"
              :table="note.enemyTable"
              :label="note.summary" />
            <div
              v-else
              class="df-field-text df-note-text"
              v-html="formatDiffPlainHtml(note.text, covenants)"></div>
          </div>
        </div>
      </div>
    </template>

    <!-- 模式 B：移动端优先的单栏合并视图（Unified Diff：合一名片头 + 按字段分组 Hunk） -->
    <template v-else>
      <header class="df-uni-hero" :data-t="unifiedSide?.tier">
        <span
          v-if="unifiedSide?.iconSrc"
          :class="sideIconClass(unifiedSide)"
          :style="
            unifiedSide.accentColor
              ? {'--c': unifiedSide.accentColor}
              : undefined
          ">
          <img
            :src="unifiedSide.iconSrc"
            alt=""
            width="40"
            height="40"
            loading="lazy"
            decoding="async" />
        </span>
        <span v-else-if="unifiedSide" class="df-rule-glyph" aria-hidden="true">
          ⚙
        </span>

        <div class="df-uni-hero-body">
          <div class="df-hero-top">
            <b class="df-card-title">{{ entry.name }}</b>
            <span v-if="shouldShowSubkind" class="df-subkind-tag">
              {{ SUBKIND_LABEL[entry.subKind] }}
            </span>
            <span :class="['df-status-pill', statusInfo.cls]">
              {{ statusInfo.label }}
            </span>
          </div>

          <div
            v-if="
              (unifiedBadgeParts &&
                (unifiedBadgeParts.tier || unifiedBadgeParts.rest.length)) ||
              headerChangeTags.length
            "
            class="df-meta-line">
            <span
              v-if="unifiedBadgeParts?.tier"
              class="df-tier-pill"
              :data-t="unifiedBadgeParts.tier.tier">
              {{ unifiedBadgeParts.tier.label }}
            </span>
            <span
              v-for="(badge, bIdx) in unifiedBadgeParts?.rest ?? []"
              :key="bIdx"
              :class="['df-meta-item', badge.tone ? `is-${badge.tone}` : '']">
              {{ badge.label }}
            </span>
            <span
              v-for="tag in headerChangeTags"
              :key="tag"
              class="df-change-tag">
              {{ tag }}
            </span>
          </div>

          <div v-if="unifiedCovenantChips.length" class="df-cov-row">
            <span
              v-for="chip in unifiedCovenantChips"
              :key="`${chip.diffState ?? 'same'}:${chip.name}`"
              :class="[
                'df-cov-chip',
                chip.diffState === 'added'
                  ? 'is-add'
                  : chip.diffState === 'removed'
                    ? 'is-del'
                    : '',
              ]"
              :style="{'--c': chip.color}">
              <i
                v-if="chip.iconSrc"
                class="cv-ic"
                :style="{'--cv-ic': `url('${chip.iconSrc}')`}"
                aria-hidden="true"></i>
              <em
                v-if="
                  chip.diffState === 'added' || chip.diffState === 'removed'
                "
                class="df-cov-sign"
                aria-hidden="true">
                {{ chip.diffState === 'added' ? '+' : '−' }}
              </em>
              <span>{{ chip.name }}</span>
            </span>
          </div>
        </div>
      </header>

      <div v-if="entry.links.length" class="df-link-strip">
        <button
          v-for="link in entry.links"
          :key="`${link.kind}:${link.targetKey}`"
          type="button"
          :class="['df-link-pill', `is-${link.kind}`]"
          @click="
            emit(
              'inspectEntity',
              link.targetCategory,
              link.targetName,
              link.targetKey,
            )
          ">
          <span aria-hidden="true">⇄</span>
          <span>{{ link.label }}</span>
          <small v-if="link.detail">· {{ link.detail }}</small>
          <span class="df-link-go" aria-hidden="true">查看 ▸</span>
        </button>
      </div>

      <div v-if="visibleRows.length || entry.notes.length" class="df-unified">
        <template v-for="row in visibleRows" :key="row.key">
          <!-- 变动字段：字段标题独立成行 + 固定左轨（− / +）防折行顶边 -->
          <section
            v-if="row.changed"
            :class="['df-uni-hunk', {'is-meta': row.importance === 'meta'}]">
            <div class="df-uni-hunk-head">
              <span class="df-field-label">{{ row.label }}</span>
              <span
                v-if="row.importance === 'meta'"
                class="df-meta-badge"
                title="站内阵容诊断或推荐算法参考字段">
                诊断标签
              </span>
              <span
                v-if="row.delta"
                :class="['df-delta-pill', `is-${row.delta.tone}`]">
                {{ row.delta.text }}
              </span>
            </div>

            <div class="df-uni-rows">
              <div v-if="row.before !== null" class="df-uni-row is-del">
                <span class="df-uni-gutter" aria-hidden="true">−</span>
                <div class="df-uni-val">
                  <div class="df-field-text" v-html="leftRowHtml(row)"></div>
                </div>
              </div>
              <div v-if="row.after !== null" class="df-uni-row is-add">
                <span class="df-uni-gutter" aria-hidden="true">+</span>
                <div class="df-uni-val">
                  <div class="df-field-text" v-html="rightRowHtml(row)"></div>
                </div>
              </div>
            </div>
          </section>

          <!-- 未变动上下文属性（展开后呈现，视觉降噪弱于真实改动） -->
          <div
            v-else-if="row.after !== null"
            :class="['df-uni-ctx-row', {'is-meta': row.importance === 'meta'}]">
            <div class="df-uni-ctx-head">
              <span class="df-field-label">{{ row.label }}</span>
              <span
                v-if="row.importance === 'meta'"
                class="df-meta-badge"
                title="站内阵容诊断或推荐算法参考字段">
                诊断标签
              </span>
            </div>
            <div class="df-field-text is-ctx" v-html="rightRowHtml(row)"></div>
          </div>
        </template>

        <div v-if="entry.notes.length" class="df-notes-block">
          <div v-if="reversedNotes" class="df-notes-rev">
            反向对比提示：以下为较新版本引入的修正说明
          </div>
          <div v-for="note in entry.notes" :key="note.id" class="df-note-row">
            <div class="df-note-head">
              <span :class="['df-note-pill', NOTE_KIND_META[note.kind].cls]">
                {{ NOTE_KIND_META[note.kind].label }}
              </span>
              <b
                v-if="note.summary && note.summary !== entry.name"
                class="df-note-title">
                {{ note.summary }}
              </b>
            </div>
            <EnemyAdjustmentTable
              v-if="note.enemyTable"
              :table="note.enemyTable"
              :label="note.summary" />
            <div
              v-else
              class="df-field-text df-note-text"
              v-html="formatDiffPlainHtml(note.text, covenants)"></div>
          </div>
        </div>
      </div>
    </template>

    <!-- 唯一展开 / 收起底栏（替代原先头尾重复的两个按钮） -->
    <button
      v-if="showFooterToggle"
      type="button"
      :class="['df-fold-bar', {'is-open': expandedContext}]"
      :aria-expanded="expandedContext"
      @click="expandedContext = !expandedContext">
      <span>{{ foldToggleText }}</span>
      <span class="df-fold-chev" aria-hidden="true">
        {{ expandedContext ? '▴' : '▾' }}
      </span>
    </button>
  </article>
</template>

<style scoped>
.df-card {
  background: var(--surface);
  border: 1px solid var(--line2);
  border-left-width: 3px;
  border-radius: var(--r-md);
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(18, 34, 32, 0.06);
}

.df-card.is-added {
  border-color: var(--df-add-border);
  border-left-color: var(--green);
}
.df-card.is-removed {
  border-color: var(--df-del-border);
  border-left-color: var(--red);
}
.df-card.is-modified {
  border-color: color-mix(in srgb, var(--accent) 30%, var(--line2));
  border-left-color: var(--accent);
}
.df-card.is-note {
  border-color: color-mix(in srgb, var(--teal) 36%, var(--line2));
  border-left-color: var(--teal);
}
.df-card.is-unchanged {
  border-left-color: var(--line2);
}

/* Split 模式单行文件头 */
.df-card-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  padding: 8px 12px;
  background: var(--surface2);
  border-bottom: 1px solid var(--line);
}

/* Unified 模式合一头部名片（头像 + 名称 + 状态 + 轻量化元信息） */
.df-uni-hero {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 11px 12px 10px;
  background: var(--surface);
}
.df-uni-hero-body {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 5px;
}

.df-hero-top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.df-card-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.25;
  letter-spacing: -0.01em;
  min-width: 0;
  overflow-wrap: anywhere;
}

.df-status-pill {
  font-family: var(--fn);
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1.45;
  padding: 1px 7px;
  border-radius: 5px;
  white-space: nowrap;
  flex: none;
}
.df-hero-top .df-status-pill {
  margin-left: auto;
}
.df-status-pill.is-added {
  background: var(--df-add-bg-strong);
  color: var(--df-add-ink);
}
.df-status-pill.is-modified {
  background: var(--df-mod-bg);
  color: var(--df-mod-ink);
}
.df-status-pill.is-note {
  background: var(--teal-soft);
  color: var(--teal);
}
.df-status-pill.is-removed {
  background: var(--df-del-bg-strong);
  color: var(--df-del-ink);
}
.df-status-pill.is-unchanged {
  background: color-mix(in srgb, var(--line) 55%, transparent);
  color: var(--ink3);
}

.df-subkind-tag {
  font-size: 11px;
  line-height: 1.45;
  padding: 0 5px;
  border-radius: 4px;
  background: var(--surface2);
  border: 1px solid var(--line);
  color: var(--ink3);
  white-space: nowrap;
  flex: none;
}

.df-change-tag {
  font-size: 11px;
  font-weight: 600;
  line-height: 1.45;
  padding: 0 6px;
  border-radius: 4px;
  background: var(--accent-soft);
  color: var(--accent);
  white-space: nowrap;
}

.df-card-spacer {
  flex: 1 1 auto;
}

.df-card-stat {
  font-family: var(--fn);
  font-size: 12px;
  font-weight: 600;
  color: var(--ink3);
  white-space: nowrap;
}

/* 轻量化属性元信息行（仅等阶保留强色标，其余改为点隔文字，大幅降噪） */
.df-meta-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--ink2);
}

.df-tier-pill {
  font-family: var(--fn);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.45;
  padding: 0 6px;
  margin-right: 7px;
  border-radius: 4px;
  background: var(--tier-label-bg, var(--tc, #666));
  color: #fff;
  white-space: nowrap;
}

.df-meta-item {
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
}
.df-card.is-strategy .df-meta-item {
  white-space: normal;
  overflow-wrap: anywhere;
}
.df-meta-item + .df-meta-item::before {
  content: '·';
  margin-inline: 5px;
  color: var(--ink3);
  opacity: 0.7;
}
.df-meta-item.is-teal {
  color: var(--teal);
  font-weight: 600;
}
.df-meta-item.is-accent {
  color: var(--accent);
  font-weight: 600;
}
.df-meta-item.is-red {
  color: var(--red);
  font-weight: 600;
}
.df-meta-line .df-change-tag {
  margin-left: 6px;
}

/* 对位替换与跨池转移联动条 */
.df-link-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 6px 12px;
  background: color-mix(in srgb, var(--accent) 6%, var(--surface2));
  border-top: 1px solid var(--line);
}
.df-link-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 34px;
  padding: 2px 10px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--accent) 42%, var(--line2));
  background: var(--surface);
  color: var(--ink);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.14s ease,
    color 0.14s ease;
}
.df-link-pill.is-pool-transfer {
  border-color: color-mix(in srgb, var(--teal) 45%, var(--line2));
}
.df-link-pill small {
  color: var(--ink3);
  font-weight: 400;
}
.df-link-go {
  color: var(--teal);
  font-size: 11.5px;
}
.df-link-pill:hover {
  border-color: var(--accent);
}
.df-link-pill:hover .df-link-go {
  color: var(--accent);
}

/* 策略「仅调生命值」紧凑模式 */
.df-hp-compact {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 11px 12px 10px;
}
.df-hp-main {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 5px;
}
.df-hp-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-family: var(--fn);
}
.df-hp-old {
  font-size: 14px;
  color: var(--ink3);
  text-decoration: line-through;
}
.df-hp-arr {
  color: var(--ink3);
  font-size: 12px;
}
.df-hp-new {
  font-size: 19px;
  line-height: 1.1;
  color: var(--ink);
}
.df-hp-preview {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--ink2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* Split 双栏对齐网格 */
.df-pair {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}
.df-pair + .df-pair {
  border-top: 1px solid color-mix(in srgb, var(--line) 75%, transparent);
}
.df-pair.is-meta {
  opacity: 0.9;
}

.df-cell {
  display: flex;
  align-items: stretch;
  min-width: 0;
}
.df-cell.is-left {
  border-right: 1px solid var(--line);
}
.df-cell.is-empty {
  background-image: var(--df-empty-stripe);
}

.df-gutter {
  flex: 0 0 22px;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 8px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 13px;
  font-weight: 700;
  color: var(--ink3);
  user-select: none;
  border-right: 1px solid color-mix(in srgb, var(--line) 55%, transparent);
}

/* Split 头部名片行 */
.df-id-cell {
  align-items: center;
  gap: 9px;
  padding-right: 10px;
  min-height: 52px;
  background: color-mix(in srgb, var(--surface2) 45%, var(--surface));
}
.df-id-cell .df-gutter {
  align-self: stretch;
  align-items: center;
  padding-top: 0;
}
.df-id-cell.is-left.is-tinted {
  background: var(--df-del-bg);
}
.df-id-cell.is-left.is-tinted .df-gutter {
  background: var(--df-del-gutter);
  color: var(--df-del-ink);
}
.df-id-cell.is-right.is-tinted {
  background: var(--df-add-bg);
}
.df-id-cell.is-right.is-tinted .df-gutter {
  background: var(--df-add-gutter);
  color: var(--df-add-ink);
}

.df-avatar {
  flex: 0 0 40px;
  width: 40px;
  height: 40px;
  border-radius: 7px;
  overflow: hidden;
  display: grid;
  place-items: center;
  background: var(--tc, var(--surface2));
}
.df-id-cell .df-avatar {
  flex-basis: 38px;
  width: 38px;
  height: 38px;
  margin-block: 6px;
}
.df-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.df-avatar.is-covenant {
  padding: 5px;
  background: var(--emblem-bg);
  border: 1px solid color-mix(in srgb, var(--c, var(--ink3)) 55%, transparent);
}
.df-avatar.is-covenant img,
.df-avatar.is-equipment img {
  object-fit: contain;
}
.df-avatar.is-equipment {
  background: radial-gradient(
    circle at 50% 40%,
    color-mix(in srgb, var(--tc, #666) 55%, #fff 10%),
    var(--tc, #555)
  );
}
.df-avatar.is-operator {
  border-bottom: 2.5px solid var(--tc, var(--line2));
}
.df-avatar.is-additional-operator {
  border-bottom: 2.5px solid var(--ink3);
}
.df-avatar.is-leader {
  background: radial-gradient(
    circle at 50% 38%,
    color-mix(in srgb, var(--red) 38%, #1c1010),
    #120b0b
  );
  border: 1px solid color-mix(in srgb, var(--red) 55%, transparent);
}

.df-rule-glyph {
  flex: 0 0 36px;
  width: 36px;
  height: 36px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 17px;
}
.df-id-cell .df-rule-glyph {
  margin-block: 6px;
}

.df-id-meta {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-block: 7px;
  min-width: 0;
}

.df-cov-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.df-cov-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  line-height: 1.5;
  padding: 0 7px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--c) 38%, var(--line));
  background: color-mix(in srgb, var(--c) 10%, var(--surface));
  color: var(--ink2);
  white-space: nowrap;
}
.df-cov-sign {
  font-style: normal;
  font-family: var(--fn);
  font-weight: 700;
}
.df-cov-chip.is-del {
  border-color: var(--df-del-border);
  background: var(--df-del-bg);
  color: var(--df-del-ink);
  text-decoration: line-through;
}
.df-cov-chip.is-add {
  border-color: var(--df-add-border);
  background: var(--df-add-bg-strong);
  color: var(--df-add-ink);
  font-weight: 700;
}

.df-empty-pane {
  flex: 1;
  display: grid;
  place-items: center;
  padding: 10px 8px;
  font-size: 12px;
  color: var(--ink3);
  text-align: center;
}

/* Split 字段差异行 */
.df-field-cell.is-del {
  background: var(--df-del-bg);
}
.df-field-cell.is-del .df-gutter {
  background: var(--df-del-gutter);
  color: var(--df-del-ink);
}
.df-field-cell.is-add {
  background: var(--df-add-bg);
}
.df-field-cell.is-add .df-gutter {
  background: var(--df-add-gutter);
  color: var(--df-add-ink);
}

.df-field-content,
.df-field-void {
  flex: 1;
  min-width: 0;
  padding: 7px 10px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.df-field-void {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}
.df-void-dash {
  font-size: 11.5px;
  color: var(--ink3);
}

.df-field-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.df-field-label {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--ink3);
  letter-spacing: 0.03em;
  width: fit-content;
}

.df-meta-badge {
  font-size: 10px;
  font-weight: 600;
  padding: 0 5px;
  border-radius: 3px;
  border: 1px dashed var(--line2);
  color: var(--ink3);
  background: var(--surface2);
  white-space: nowrap;
}

.df-delta-pill {
  font-family: var(--fn);
  font-size: 11.5px;
  font-weight: 700;
  padding: 0 6px;
  border-radius: 999px;
  line-height: 1.45;
}
.df-delta-pill.is-up {
  background: var(--df-add-bg-strong);
  color: var(--df-add-ink);
}
.df-delta-pill.is-down {
  background: var(--df-del-bg-strong);
  color: var(--df-del-ink);
}
.df-delta-pill.is-shift {
  background: var(--df-mod-bg);
  color: var(--df-mod-ink);
}

.df-field-text {
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--ink);
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.df-field-text.is-ctx {
  font-size: 13px;
  color: var(--ink2);
}

/* Unified 模式：字段分组 Hunk + 固定左轨（彻底杜绝折行顶到卡片最左侧） */
.df-unified {
  border-top: 1px solid var(--line);
}

.df-uni-hunk + .df-uni-hunk,
.df-uni-hunk + .df-uni-ctx-row,
.df-uni-ctx-row + .df-uni-hunk,
.df-uni-ctx-row + .df-uni-ctx-row {
  border-top: 1px solid var(--line);
}
.df-uni-hunk.is-meta,
.df-uni-ctx-row.is-meta {
  opacity: 0.88;
}

.df-uni-hunk-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 5px 12px 4px;
  background: var(--surface2);
  border-bottom: 1px solid color-mix(in srgb, var(--line) 72%, transparent);
}

.df-uni-rows {
  display: grid;
}

.df-uni-row {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr);
  align-items: stretch;
}
.df-uni-row + .df-uni-row {
  border-top: 1px solid color-mix(in srgb, var(--line) 55%, transparent);
}

.df-uni-gutter {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 7px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.5;
  user-select: none;
  border-right: 1px solid color-mix(in srgb, var(--line) 50%, transparent);
}

.df-uni-val {
  padding: 7px 12px 7px 10px;
  min-width: 0;
}

.df-uni-row.is-del {
  background: var(--df-del-bg);
}
.df-uni-row.is-del .df-uni-gutter {
  background: var(--df-del-gutter);
  color: var(--df-del-ink);
}
.df-uni-row.is-del .df-field-text {
  font-size: 13px;
  color: var(--ink2);
}

.df-uni-row.is-add {
  background: var(--df-add-bg);
}
.df-uni-row.is-add .df-uni-gutter {
  background: var(--df-add-gutter);
  color: var(--df-add-ink);
}
.df-uni-row.is-add .df-field-text {
  font-size: 13.5px;
  color: var(--ink);
}

.df-uni-ctx-row {
  display: grid;
  gap: 3px;
  padding: 8px 12px;
  background: var(--surface);
}
.df-uni-ctx-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

/* 机制修正与补充说明区块（noteOnly 卡片的视觉重心） */
.df-notes-block {
  display: grid;
  gap: 9px;
  padding: 10px 12px;
  background: color-mix(in srgb, var(--teal) 5%, var(--surface));
}
.df-split .df-notes-block,
.df-uni-hunk + .df-notes-block,
.df-uni-ctx-row + .df-notes-block {
  border-top: 1px solid var(--line);
}
.df-notes-rev {
  font-size: 11.5px;
  color: var(--ink3);
}
.df-note-row {
  display: grid;
  gap: 5px;
}
.df-note-row + .df-note-row {
  padding-top: 8px;
  border-top: 1px dashed var(--line);
}
.df-note-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.df-note-pill {
  flex: none;
  font-family: var(--fn);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.45;
  padding: 0 7px;
  border-radius: 4px;
  white-space: nowrap;
}
.df-note-pill.is-fix {
  background: var(--teal-soft);
  color: var(--teal);
}
.df-note-pill.is-tuning {
  background: var(--accent-soft);
  color: var(--accent);
}
.df-note-pill.is-mechanic {
  background: var(--df-add-bg-strong);
  color: var(--df-add-ink);
}
.df-note-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.35;
}
.df-note-text {
  font-size: 13.5px;
  line-height: 1.62;
  color: var(--ink);
}

/* 唯一底部展开 / 收起切换条 */
.df-fold-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  width: 100%;
  min-height: 36px;
  padding: 6px 12px;
  border: 0;
  border-top: 1px solid var(--line);
  background: var(--surface2);
  color: var(--ink2);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color 0.14s ease,
    color 0.14s ease;
}
.df-fold-bar:hover {
  background: color-mix(in srgb, var(--teal) 9%, var(--surface2));
  color: var(--teal);
}
.df-fold-bar.is-open {
  color: var(--teal);
}
.df-fold-chev {
  font-size: 11px;
  opacity: 0.8;
}

/* 窄屏与矮窗紧凑适配 */
@container diff-view (max-width: 540px) {
  .df-gutter {
    flex-basis: 16px;
    font-size: 11.5px;
  }
  .df-id-cell {
    gap: 6px;
    padding-right: 6px;
  }
  .df-id-cell .df-avatar {
    flex-basis: 30px;
    width: 30px;
    height: 30px;
  }
  .df-field-content,
  .df-field-void {
    padding: 6px 7px;
  }
  .df-split .df-field-text {
    font-size: 12.5px;
    line-height: 1.5;
  }
}

@media (max-height: 600px) {
  .df-card-head {
    padding: 5px 10px;
  }
  .df-uni-hero,
  .df-hp-compact {
    padding: 8px 10px;
    gap: 8px;
  }
  .df-card-title {
    font-size: 14.5px;
  }
  .df-avatar {
    flex-basis: 34px;
    width: 34px;
    height: 34px;
  }
  .df-id-cell {
    min-height: 42px;
  }
  .df-id-cell .df-avatar {
    flex-basis: 32px;
    width: 32px;
    height: 32px;
    margin-block: 4px;
  }
  .df-field-content,
  .df-field-void {
    padding: 5px 8px;
  }
  .df-uni-hunk-head {
    padding: 4px 10px 3px;
  }
  .df-uni-val {
    padding: 5px 10px 5px 8px;
  }
  .df-notes-block {
    padding: 8px 10px;
  }
  .df-fold-bar {
    min-height: 34px;
    padding: 4px 10px;
  }
}

:global(:root[data-font='large'] .df-card-title) {
  font-size: 17.5px;
}
:global(:root[data-font='large'] .df-field-text) {
  font-size: 15px;
}
:global(:root[data-font='large'] .df-uni-row.is-del .df-field-text) {
  font-size: 14.5px;
}
:global(:root[data-font='large'] .df-uni-row.is-add .df-field-text) {
  font-size: 15.5px;
}

@media (prefers-reduced-motion: reduce) {
  .df-fold-bar,
  .df-link-pill {
    transition: none !important;
  }
}
:global(:root[data-motion='reduce'] .df-fold-bar),
:global(:root[data-motion='reduce'] .df-link-pill) {
  transition: none !important;
}
</style>
