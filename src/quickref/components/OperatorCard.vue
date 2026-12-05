<script setup lang="ts">
import {computed} from 'vue';
import NavigationLink from './NavigationLink.vue';
import PrtsLink from './PrtsLink.vue';
import {cardLocation} from '../../router/navigation.ts';
import {TIER_LABELS, type Operator} from '../../../data/index.ts';
import {avatarSrc, skillIconSrc} from '../../lib/ui/assets.ts';
import {settings} from '../../lib/settings/index.ts';
import {fx} from '../format.ts';
import {useQuickrefActions} from '../state.ts';
import {
  inRun,
  isRunBannedOp,
  resolveRunOperatorSkill,
  runAltTargets,
  runSlotMap,
} from '../planStore.ts';
import Chip from './Chip.vue';
import GlossaryText from './GlossaryText.vue';
import {useWikiPanel} from '../wikiPanel.ts';
/** 干员目录和搜索结果通过 showWikiLink 开启同一套 Wiki 角标。 */
const props = defineProps<{
  operator: Operator;
  showElite?: boolean;
  eliteMatched?: boolean;
  showWikiLink?: boolean;
}>();
const actions = useQuickrefActions();
const wikiPanel = useWikiPanel();
const runSlot = computed(() => runSlotMap.value.get(props.operator.name));
const resolvedSkill = computed(() =>
  resolveRunOperatorSkill(props.operator.name),
);
const skillNeedsContext = computed(
  () =>
    resolvedSkill.value?.profile.contextualRecommendation &&
    !resolvedSkill.value.isOverride &&
    !runSlot.value?.skill,
);
const altTargets = computed(
  () => runAltTargets.value.get(props.operator.name) ?? [],
);
const banned = computed(() => isRunBannedOp(props.operator.name));
const wikiVisible = computed(
  () => !!props.showWikiLink && settings.showWikiLinks,
);
const wikiSelected = computed(
  () =>
    !!wikiPanel?.isOpen.value &&
    wikiPanel.operatorName.value === props.operator.name,
);
</script>
<template>
  <article
    :class="[
      'oc',
      'op-card',
      {
        'has-wiki': wikiVisible,
        inplan: inRun.has(operator.name),
        inalt: !inRun.has(operator.name) && altTargets.length > 0,
        'is-banned': banned,
        'wiki-selected': wikiSelected,
      },
    ]"
    :data-key="`op:${operator.name}`"
    :data-t="operator.tier"
    :data-op="operator.name"
    :data-op-skill="
      settings.showSkillRecommendations &&
      (resolvedSkill?.isOverride || runSlot?.skill)
        ? resolvedSkill?.meta.index
        : undefined
    ">
    <NavigationLink
      class="operator-card-main"
      :to="cardLocation('op', operator.name)"
      :activate="() => actions.openDetail('op', operator.name)"
      :data-analytics-card="operator.name"
      data-analytics-group="干员卡片"
      :aria-label="`查看${operator.name}详情`">
      <div class="h">
        <span class="op-av">
          <img
            v-if="avatarSrc(operator.name)"
            :src="avatarSrc(operator.name)"
            alt=""
            width="80"
            height="80"
            loading="lazy"
            decoding="async" />
          <i class="op-av-tier">{{ TIER_LABELS[operator.tier] }}</i>
        </span>
        <div class="op-meta">
          <div class="op-title-row">
            <b class="op-name">{{ operator.name }}</b>
            <span v-if="banned" class="inp ban">禁池</span>
            <span v-if="runSlot" :class="['inp', {core: runSlot.core}]">
              {{ runSlot.core ? '★ 核心' : '✓ 本局' }}
            </span>
            <span v-else-if="!banned && altTargets.length" class="inp alt">
              ⇄ 替{{ altTargets[0] }}
            </span>
          </div>
          <div class="op-sub-row">
            <div class="op-covs">
              <Chip
                v-for="name in operator.covenants"
                :key="name"
                kind="cv"
                :name="name"
                static />
            </div>
            <GlossaryText
              class="op-type-label"
              :text="operator.type"
              :focusable="false" />
            <span v-if="eliteMatched" class="tag a op-elite-hit">精锐词条</span>
          </div>
          <span
            v-if="
              settings.showSkillRecommendations &&
              resolvedSkill &&
              resolvedSkill.profile.skills.length > 1
            "
            :class="[
              'op-sk-pill',
              {
                override: resolvedSkill.isOverride,
                swap: resolvedSkill.differsFromDefault && !skillNeedsContext,
              },
            ]"
            :title="
              skillNeedsContext
                ? '按阵容选用，点击查看技能详情'
                : `推荐携带 ${resolvedSkill.meta.index}技能「${resolvedSkill.meta.name}」${resolvedSkill.differsFromDefault ? `（系统默认 ${resolvedSkill.profile.defaultSkill}技能，可在物资调配处切换）` : ''}`
            ">
            <b v-if="skillNeedsContext">按阵容</b>
            <template v-else>
              <img
                v-if="skillIconSrc(resolvedSkill.meta.icon)"
                :src="skillIconSrc(resolvedSkill.meta.icon)"
                alt=""
                width="14"
                height="14"
                loading="lazy"
                decoding="async" />
              <b>{{ resolvedSkill.meta.index }}技</b>
              <span class="op-sk-name">{{ resolvedSkill.meta.name }}</span>
            </template>
          </span>
        </div>
      </div>
      <div
        class="tx op-tx"
        v-html="fx(showElite ? operator.elite : operator.trait, false)"></div>
    </NavigationLink>
    <PrtsLink
      v-if="showWikiLink"
      class="operator-card-wiki"
      :name="operator.name" />
  </article>
</template>

<style scoped>
/* 详情入口与站外链接并列，避免嵌套链接；头部信息与特质描述清晰分层。 */
.oc.op-card {
  cursor: default;
  padding: 10px 12px;
  --wiki-link-width: 54px;
  --wiki-link-height: 24px;
}
.oc.wiki-selected {
  border-color: var(--teal);
  border-left-color: var(--tc);
  box-shadow:
    0 0 0 1px var(--teal),
    var(--qr-card-shadow);
}
.operator-card-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}
.operator-card-main:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  border-radius: 4px;
}
.op-av {
  position: relative;
  flex: 0 0 46px;
  width: 46px;
  height: 46px;
  border-radius: var(--r-inner);
  overflow: hidden;
  background: var(--tc, var(--surface2));
  border-bottom: 3px solid var(--tc, var(--line));
}
.op-card .op-av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  border: 0;
  border-radius: 0;
}
.op-av-tier {
  position: absolute;
  left: 0;
  top: 0;
  padding: 0 5px;
  border-bottom-right-radius: 5px;
  background: var(--tier-label-bg, var(--tc, var(--t1)));
  color: #fff;
  font-style: normal;
  font: 700 10.5px/1.4 var(--fn);
  letter-spacing: 0.02em;
}
.op-meta {
  display: block;
}
/* 只让与角标等高的行避开它，名称换行时下方词条仍能用满卡宽。 */
.has-wiki .op-meta::before {
  content: '';
  float: right;
  width: var(--wiki-link-width);
  height: calc(var(--wiki-link-height) - 2px);
}
.op-name {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.25;
  color: var(--ink);
}
.op-sub-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 6px;
  margin-top: 4px;
  min-width: 0;
}
.op-covs {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}
.op-covs :deep(.cv) {
  font-size: 11px;
  padding: 0 6px;
}
.op-type-label {
  font-size: 11px;
  color: var(--ink2);
  line-height: 1.3;
  white-space: nowrap;
}
.op-type-label::before {
  content: '·';
  margin-right: 5px;
  opacity: 0.6;
}
.op-elite-hit {
  font-size: 10.5px;
  padding: 0 5px;
}
.op-sk-pill {
  display: flex;
  width: fit-content;
  margin-top: 4px;
  align-items: center;
  gap: 3.5px;
  max-width: 100%;
  min-width: 0;
  padding: 1px 5px 1px 2px;
  border-radius: var(--r-xs, 4px);
  border: 1px solid color-mix(in srgb, var(--line2) 85%, transparent);
  background: var(--surface2);
  color: var(--ink2);
  font-size: 11px;
  line-height: 1.3;
}
.op-sk-pill.swap {
  border-color: color-mix(in srgb, var(--accent) 36%, var(--line));
  background: color-mix(in srgb, var(--accent) 7%, var(--surface2));
}
.op-sk-pill.override {
  border-color: color-mix(in srgb, var(--teal) 45%, var(--line));
  background: color-mix(in srgb, var(--teal) 9%, var(--surface2));
}
.op-sk-pill img {
  flex: none;
  width: 14px;
  height: 14px;
  border-radius: 3px;
  border: 1px solid color-mix(in srgb, var(--ink) 14%, transparent);
  object-fit: cover;
}
.op-sk-pill b {
  flex: none;
  font: 700 10.5px/1.2 var(--fn);
  color: var(--ink);
}
.op-sk-pill.swap b {
  color: var(--accent);
}
.op-sk-pill.override b {
  color: var(--teal);
}
.op-sk-name {
  min-width: 0;
  max-width: 78px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink2);
  font-size: 10.5px;
}
.op-tx {
  padding-top: 7px;
  border-top: 1px solid var(--line);
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--ink);
}
.operator-card-wiki {
  top: 7px;
  right: 8px;
}
.op-card .operator-card-wiki {
  width: var(--wiki-link-width);
  min-height: var(--wiki-link-height);
  padding: 1px 4px;
  border: 1px solid color-mix(in srgb, var(--teal) 21%, var(--line));
  border-radius: var(--r-inner);
  background: var(--surface2);
  font-size: 11px;
  font-weight: 600;
}
.op-card .operator-card-wiki:hover {
  border-color: var(--teal);
  background: var(--teal-soft);
}
@media (pointer: coarse), (max-height: 600px) {
  .operator-card-wiki::after {
    content: '';
    position: absolute;
    inset: 0 0 auto;
    height: 34px;
  }
}
</style>
