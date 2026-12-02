<script setup lang="ts">
import {computed, shallowReactive} from 'vue';
import SectionHeading from '../quickref/components/SectionHeading.vue';
import type {DiffCategory, ResolvedReplacement} from './comparison.ts';
import type {AdditionalOperatorChange, OperatorTierBar} from './infographic.ts';

const props = defineProps<{
  tiers: readonly OperatorTierBar[];
  additionalChanges: readonly AdditionalOperatorChange[];
  fromLabel: string;
  toLabel: string;
}>();

const emit = defineEmits<{
  selectCategory: [category: DiffCategory];
  inspectEntity: [category: DiffCategory, name: string, key?: string];
}>();

const maxTierCount = computed(() =>
  Math.max(1, ...props.tiers.flatMap((t) => [t.beforeCount, t.afterCount])),
);

const expandedTiers = shallowReactive(new Set<number>());
const TIER_PREVIEW_LIMIT = 6;

function toggleTierExpand(tier: number): void {
  if (expandedTiers.has(tier)) expandedTiers.delete(tier);
  else expandedTiers.add(tier);
}

type TierListItem =
  | {
      readonly kind: 'replacement';
      readonly id: string;
      readonly rep: ResolvedReplacement;
    }
  | {
      readonly kind: 'added' | 'removed' | 'modified' | 'shifted';
      readonly id: string;
      readonly key: string;
      readonly name: string;
      readonly avatarSrc: string;
      readonly label: string;
      readonly tag?: string;
      readonly title: string;
    };

/** 将单阶所有变动项归并到同一列表并做统一上限折叠，兼容季中微调与跨季大换血。 */
function tierItemsOf(t: OperatorTierBar): TierListItem[] {
  const items: TierListItem[] = [];
  for (const rep of t.replacements) {
    items.push({
      kind: 'replacement',
      id: `rep:${rep.fromKey}:${rep.toKey}`,
      rep,
    });
  }
  for (const op of t.addedOps) {
    items.push({
      kind: 'added',
      id: `add:${op.key}`,
      key: op.key,
      name: op.name,
      avatarSrc: op.avatarSrc,
      label: `+${op.name}`,
      title: `新增 ${t.tierLabel}阶：${op.name}`,
    });
  }
  for (const op of t.shiftedInOps) {
    items.push({
      kind: 'shifted',
      id: `shift:${op.key}`,
      key: op.key,
      name: op.name,
      avatarSrc: op.avatarSrc,
      label: `${op.name} ${op.fromTierLabel}→${t.tierLabel}`,
      title: `调阶 ${op.fromTierLabel}→${t.tierLabel}：${op.name}`,
    });
  }
  for (const op of t.removedOps) {
    items.push({
      kind: 'removed',
      id: `del:${op.key}`,
      key: op.key,
      name: op.name,
      avatarSrc: op.avatarSrc,
      label: `−${op.name}`,
      title: `移出：${op.name}`,
    });
  }
  for (const op of t.modifiedOps) {
    items.push({
      kind: 'modified',
      id: `mod:${op.key}`,
      key: op.key,
      name: op.name,
      avatarSrc: op.avatarSrc,
      label: op.name,
      tag: op.tag,
      title: `调整（${op.tag ?? '调整'}）：${op.name}`,
    });
  }
  return items;
}

const tierRows = computed(() =>
  props.tiers.map((tierBar) => {
    const allItems = tierItemsOf(tierBar);
    const expanded = expandedTiers.has(tierBar.tier);
    const visibleItems =
      expanded || allItems.length <= TIER_PREVIEW_LIMIT
        ? allItems
        : allItems.slice(0, TIER_PREVIEW_LIMIT);
    const hiddenCount = Math.max(0, allItems.length - visibleItems.length);
    return {tierBar, allItems, visibleItems, expanded, hiddenCount};
  }),
);
</script>

<template>
  <section class="ig-card" aria-label="各等阶干员卡池分布与调整图">
    <SectionHeading
      title="各等阶干员分布、替换与调整图解"
      desc="展示各阶对位替换、进出与同阶特质/盟约调整，点击头像精准定位"
      accent="var(--t3)"
      variant="bar"
      :level="3">
      <template #extra>
        <button
          type="button"
          class="ig-more-link"
          @click="emit('selectCategory', 'operators')">
          干员明细 ▸
        </button>
      </template>
    </SectionHeading>

    <div class="op-tier-grid">
      <div
        v-for="{
          tierBar: t,
          visibleItems,
          expanded,
          hiddenCount,
          allItems,
        } in tierRows"
        :key="t.tier"
        class="op-tier-col"
        :data-t="t.tier">
        <div class="op-tier-head">
          <i class="op-tier-badge">{{ t.tierLabel }} 阶</i>
          <span
            v-if="t.deltaCount !== 0"
            :class="['ig-delta-chip', t.deltaCount > 0 ? 'up' : 'down']">
            {{ t.deltaCount > 0 ? `+${t.deltaCount}` : t.deltaCount }}
          </span>
          <span
            v-else-if="t.modifiedOps.length || t.replacements.length"
            class="op-tier-mod-cnt">
            {{ t.replacements.length ? `${t.replacements.length}替` : ''
            }}{{ t.replacements.length && t.modifiedOps.length ? '·' : ''
            }}{{ t.modifiedOps.length ? `~${t.modifiedOps.length}改` : '' }}
          </span>
        </div>

        <!-- 双柱对比 -->
        <div
          class="op-bars-pair"
          role="img"
          :aria-label="`${fromLabel} ${t.beforeCount} 名，${toLabel} ${t.afterCount} 名`">
          <div class="op-vbar-wrap">
            <span class="op-vbar-num muted">{{ t.beforeCount }}</span>
            <div
              class="op-vbar is-old"
              :style="{
                height: `calc(${t.beforeCount / maxTierCount} * var(--bar-max, 70px))`,
              }"></div>
            <small>原</small>
          </div>
          <div class="op-vbar-wrap">
            <span class="op-vbar-num">{{ t.afterCount }}</span>
            <div
              class="op-vbar is-new"
              :style="{
                height: `calc(${t.afterCount / maxTierCount} * var(--bar-max, 70px))`,
              }"></div>
            <small>新</small>
          </div>
        </div>

        <!-- 统一列表：替换 / 新增 / 调阶 / 移除 / 同阶调整 -->
        <div class="op-tier-list">
          <template v-for="item in visibleItems" :key="item.id">
            <div v-if="item.kind === 'replacement'" class="op-rep-pair">
              <button
                type="button"
                class="op-chip is-del"
                :title="`移出（由 ${item.rep.toName} 替换）：${item.rep.fromName}`"
                @click="
                  emit(
                    'inspectEntity',
                    'operators',
                    item.rep.fromName,
                    item.rep.fromKey,
                  )
                ">
                <img
                  :src="item.rep.fromAvatar"
                  alt=""
                  width="22"
                  height="22"
                  loading="lazy" />
                <span>−{{ item.rep.fromName }}</span>
              </button>
              <span class="op-rep-arrow" aria-hidden="true">↓ 替换为</span>
              <button
                type="button"
                class="op-chip is-add"
                :title="`新增（替换 ${item.rep.fromName}）：${item.rep.toName}`"
                @click="
                  emit(
                    'inspectEntity',
                    'operators',
                    item.rep.toName,
                    item.rep.toKey,
                  )
                ">
                <img
                  :src="item.rep.toAvatar"
                  alt=""
                  width="22"
                  height="22"
                  loading="lazy" />
                <span>+{{ item.rep.toName }}</span>
              </button>
            </div>

            <button
              v-else
              type="button"
              :class="[
                'op-chip',
                item.kind === 'added'
                  ? 'is-add'
                  : item.kind === 'removed'
                    ? 'is-del'
                    : 'is-mod',
              ]"
              :title="item.title"
              @click="emit('inspectEntity', 'operators', item.name, item.key)">
              <img
                :src="item.avatarSrc"
                alt=""
                width="22"
                height="22"
                loading="lazy" />
              <span class="op-chip-name">{{ item.label }}</span>
              <em v-if="item.tag" class="op-chip-tag">{{ item.tag }}</em>
            </button>
          </template>

          <button
            v-if="allItems.length > TIER_PREVIEW_LIMIT"
            type="button"
            class="op-tier-more"
            @click="toggleTierExpand(t.tier)">
            {{ expanded ? '收起' : `展开其余 ${hiddenCount} 项` }}
          </button>

          <span v-if="allItems.length === 0" class="op-tier-quiet">
            本阶无变动
          </span>
        </div>
      </div>
    </div>

    <!-- 自选 / 替补干员池联动变化 -->
    <div v-if="additionalChanges.length" class="op-extra-pool">
      <span class="op-extra-title">自选 / 替补干员池变动：</span>
      <div class="op-extra-chips">
        <button
          v-for="item in additionalChanges"
          :key="item.key"
          type="button"
          :class="['op-extra-chip', `is-${item.status}`]"
          @click="emit('inspectEntity', 'operators', item.name, item.key)">
          <img
            :src="item.avatarSrc"
            alt=""
            width="22"
            height="22"
            loading="lazy" />
          <b>
            {{
              item.status === 'added'
                ? `+${item.name}`
                : item.status === 'removed'
                  ? `−${item.name}`
                  : `~${item.name}`
            }}
          </b>
          <small>{{ item.transferHint || item.sourceLabel }}</small>
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.op-tier-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
}
@container diff-view (max-width: 780px) {
  .op-tier-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@container diff-view (max-width: 460px) {
  .op-tier-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
  }
}

.op-tier-col {
  padding: 9px 8px;
  border-radius: 8px;
  border: 1px solid var(--line);
  border-top: 2.5px solid var(--tc, var(--line2));
  background: var(--surface2);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.op-tier-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.op-tier-badge {
  font-style: normal;
  font-family: var(--fn);
  font-size: 12px;
  font-weight: 700;
  padding: 0 7px;
  border-radius: 4px;
  background: var(--tier-label-bg, var(--tc, #666));
  color: #fff;
}
.op-tier-mod-cnt {
  font-family: var(--fn);
  font-size: 11.5px;
  font-weight: 700;
  color: var(--df-mod-ink);
  white-space: nowrap;
}

.op-bars-pair {
  --bar-max: 68px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 12px;
  min-height: 110px;
  padding: 6px 0 4px;
  border-bottom: 1px solid var(--line);
}
.op-vbar-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}
.op-vbar-num {
  font-family: var(--fn);
  font-size: 12.5px;
  font-weight: 700;
}
.op-vbar {
  width: 20px;
  border-radius: 4px 4px 0 0;
}
.op-vbar.is-old {
  background: color-mix(in srgb, var(--ink3) 45%, var(--line));
}
.op-vbar.is-new {
  background: var(--tc, var(--teal));
}
.op-vbar-wrap small {
  font-size: 10.5px;
  color: var(--ink3);
}

.op-tier-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.op-rep-pair {
  display: grid;
  gap: 3px;
  padding: 4px;
  border-radius: 6px;
  border: 1px dashed var(--accent);
  background: color-mix(in srgb, var(--accent) 6%, var(--surface));
}
.op-rep-arrow {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--accent);
  text-align: center;
  line-height: 1.2;
}

.op-chip {
  display: flex;
  align-items: center;
  gap: 5px;
  min-height: 34px;
  padding: 2px 6px 2px 3px;
  border-radius: 5px;
  border: 1px solid var(--line);
  background: var(--surface);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  min-width: 0;
  text-align: left;
}
.op-chip img {
  width: 22px;
  height: 22px;
  border-radius: 4px;
  flex: none;
  object-fit: cover;
}
.op-chip span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.op-chip-name {
  flex: 1;
}
.op-chip-tag {
  font-style: normal;
  flex: none;
  font-size: 10px;
  font-weight: 600;
  padding: 0 4px;
  border-radius: 3px;
  background: var(--df-mod-bg);
  color: var(--df-mod-ink);
}
.op-chip.is-add {
  border-color: var(--df-add-border);
  color: var(--df-add-ink);
}
.op-chip.is-mod {
  border-color: var(--df-mod-border);
  color: var(--ink);
}
.op-chip.is-del {
  border-color: var(--df-del-border);
  color: var(--df-del-ink);
  text-decoration: line-through;
}

.op-tier-more {
  min-height: 34px;
  padding: 2px 6px;
  border-radius: 5px;
  border: 1px dashed var(--line2);
  background: transparent;
  color: var(--teal);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}
.op-tier-more:hover {
  border-color: var(--accent);
  color: var(--accent);
}
.op-tier-quiet {
  font-size: 11.5px;
  color: var(--ink3);
  text-align: center;
  padding-block: 4px;
}

.op-extra-pool {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--line);
}
.op-extra-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink2);
}
.op-extra-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.op-extra-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 2px 9px 2px 4px;
  border-radius: 6px;
  border: 1px solid var(--line2);
  background: var(--surface2);
  font-size: 12px;
  cursor: pointer;
}
.op-extra-chip img {
  width: 22px;
  height: 22px;
  border-radius: 4px;
  object-fit: cover;
}
.op-extra-chip small {
  color: var(--ink3);
  font-size: 11px;
}
.op-extra-chip.is-added {
  border-color: var(--df-add-border);
  background: var(--df-add-bg);
}
.op-extra-chip.is-removed {
  border-color: var(--df-del-border);
  background: var(--df-del-bg);
}

@container diff-view (max-width: 460px) {
  .op-tier-col {
    padding: 7px 6px;
    gap: 6px;
  }
  .op-bars-pair {
    --bar-max: 48px;
    min-height: 88px;
    padding: 4px 0 3px;
    gap: 10px;
  }
  .op-chip {
    gap: 4px;
    padding: 2px 5px 2px 3px;
  }
}

@media (max-height: 600px) {
  .op-bars-pair {
    --bar-max: 46px;
    min-height: 84px;
  }
}
</style>
