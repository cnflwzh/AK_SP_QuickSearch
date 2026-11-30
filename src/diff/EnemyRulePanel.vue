<script setup lang="ts">
import {computed, ref} from 'vue';
import {wan} from '../lib/ui/dom.ts';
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
}>();

const emit = defineEmits<{
  selectCategory: [category: DiffCategory];
  inspectEntity: [category: DiffCategory, name: string, key?: string];
}>();

const showAllBounties = ref(false);
const BOUNTY_PREVIEW = 8;

const visibleBounties = computed(() =>
  showAllBounties.value || props.bounties.length <= BOUNTY_PREVIEW
    ? props.bounties
    : props.bounties.slice(0, BOUNTY_PREVIEW),
);

const maxLeaderPct = computed(() =>
  Math.max(15, ...props.leaders.map((l) => Math.abs(l.deltaPercent ?? 0))),
);

const totalCount = computed(
  () =>
    props.leaders.length +
    props.bounties.length +
    (props.ruleChanges.length ? 1 : 0),
);
</script>

<template>
  <section class="ig-card" aria-label="Boss领袖、悬赏敌人与全局规则变化">
    <SectionHeading
      title="Boss 领袖、悬赏与赛制规则变化"
      :count="`${totalCount} 项`"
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

    <!-- Boss 领袖血量双向柱图 -->
    <div v-if="leaders.length" class="er-boss-list">
      <button
        v-for="ld in leaders"
        :key="ld.key"
        type="button"
        class="er-boss-row"
        @click="emit('inspectEntity', 'rules', ld.name, ld.key)">
        <div class="er-boss-head">
          <img
            class="er-boss-av"
            :src="ld.iconSrc"
            alt=""
            width="34"
            height="34"
            loading="lazy"
            decoding="async" />
          <div class="er-boss-meta">
            <div class="er-boss-title">
              <b>{{ ld.name }}</b>
              <span v-if="ld.addedHiddenCore" class="er-hc-pill">
                ★ 新增隐秘核心
              </span>
              <span
                v-if="ld.status === 'removed'"
                class="er-mini-tag is-removed">
                −移出轮换
              </span>
              <span v-if="ld.status === 'added'" class="er-mini-tag is-added">
                +新入池
              </span>
            </div>
            <small>{{ ld.note }}</small>
          </div>
          <span
            v-if="ld.deltaPercent !== null && ld.deltaPercent !== 0"
            :class="['ig-delta-chip', ld.deltaPercent < 0 ? 'up' : 'down']">
            {{ ld.deltaPercent > 0 ? '+' : '' }}{{ ld.deltaPercent }}% 血量
          </span>
        </div>

        <div v-if="ld.status === 'modified'" class="er-diverge-wrap">
          <span class="er-div-num">
            标准 {{ wan(ld.beforeStandardHp ?? 0) }} →
            {{ wan(ld.afterStandardHp ?? 0) }}
          </span>
          <div class="er-diverge-track" aria-hidden="true">
            <i class="er-diverge-mid"></i>
            <span
              v-if="ld.deltaPercent !== null && ld.deltaPercent !== 0"
              :class="[
                'er-diverge-bar',
                ld.deltaPercent < 0 ? 'is-down' : 'is-up',
              ]"
              :style="{
                left:
                  ld.deltaPercent < 0
                    ? `${50 - (Math.abs(ld.deltaPercent) / maxLeaderPct) * 46}%`
                    : '50%',
                width: `${(Math.abs(ld.deltaPercent) / maxLeaderPct) * 46}%`,
              }"></span>
          </div>
          <span class="er-div-num">
            终极 {{ wan(ld.beforeUltimateHp ?? 0) }} →
            {{ wan(ld.afterUltimateHp ?? 0) }}
          </span>
        </div>
      </button>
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
.er-boss-list {
  display: grid;
  gap: 8px;
}
.er-boss-row {
  display: grid;
  gap: 7px;
  padding: 9px 10px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--surface2);
  cursor: pointer;
  text-align: left;
  min-width: 0;
}
.er-boss-row:hover {
  border-color: var(--accent);
}
.er-boss-head {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}
.er-boss-av {
  width: 36px;
  height: 36px;
  border-radius: 6px;
  flex: none;
  background: #160d0d;
  border: 1px solid color-mix(in srgb, var(--red) 50%, transparent);
  object-fit: cover;
}
.er-boss-meta {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 2px;
}
.er-boss-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13.5px;
}
.er-boss-meta small {
  font-size: 11.5px;
  color: var(--ink2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.er-hc-pill {
  font-size: 11px;
  font-weight: 700;
  padding: 0 6px;
  border-radius: 999px;
  background: rgba(154, 92, 200, 0.16);
  border: 1px solid rgba(154, 92, 200, 0.45);
  color: #9a5cc8;
}
.er-mini-tag {
  font-family: var(--fn);
  font-size: 11px;
  font-weight: 700;
  padding: 0 5px;
  border-radius: 4px;
}
.er-mini-tag.is-added {
  background: var(--df-add-bg-strong);
  color: var(--df-add-ink);
}
.er-mini-tag.is-removed {
  background: var(--df-del-bg-strong);
  color: var(--df-del-ink);
}

.er-diverge-wrap {
  display: grid;
  grid-template-columns: auto minmax(80px, 1fr) auto;
  align-items: center;
  gap: 8px;
}
.er-div-num {
  font-family: var(--fn);
  font-size: 11.5px;
  color: var(--ink3);
  white-space: nowrap;
}
.er-diverge-track {
  position: relative;
  height: 10px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--line);
  overflow: hidden;
}
.er-diverge-mid {
  position: absolute;
  left: 50%;
  top: 0;
  bottom: 0;
  width: 1.5px;
  background: var(--ink3);
  z-index: 1;
}
.er-diverge-bar {
  position: absolute;
  top: 1px;
  bottom: 1px;
  border-radius: 999px;
}
.er-diverge-bar.is-down {
  background: var(--green);
}
.er-diverge-bar.is-up {
  background: var(--red);
}

@container diff-view (max-width: 480px) {
  .er-diverge-wrap {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 5px 8px;
  }
  .er-diverge-track {
    grid-column: 1 / -1;
    order: 3;
  }
  .er-div-num:last-child {
    text-align: right;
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
