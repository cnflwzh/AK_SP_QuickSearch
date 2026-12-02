<script setup lang="ts">
import {ref} from 'vue';
import {CORE_BUILDS, CORE_COVENANTS, SEASON_META} from '../../../data/index.ts';
import {isBuildUnderReview} from '../../../data/rosterUpdates.ts';
import CovenantIcon from '../../quickref/components/CovenantIcon.vue';
import SubTabs, {subTabPanelAttrs} from '../../quickref/components/SubTabs.vue';
import {color, emblem} from '../chips.ts';
import Markup from '../components/Markup.ts';
import {iconSvg} from '../icons.ts';
import {drawBuild, mixedBuilds} from './buildsView.ts';

const starterPicks = (SEASON_META.guideStarterBuilds ?? []).filter(
  (name) => Object.hasOwn(CORE_BUILDS, name) && !isBuildUnderReview(name),
).map((name) => ({name, build: CORE_BUILDS[name]}));

const selected = ref(
  starterPicks[0]?.name ??
    (CORE_COVENANTS.includes(SEASON_META.defaultCovenant)
      ? SEASON_META.defaultCovenant
      : (CORE_COVENANTS[0] ?? '')),
);
const mixed = mixedBuilds();
const buildTabs = CORE_COVENANTS.map((name) => ({id: name, label: name}));
</script>
<template>
  <div class="chap-h">
    <span class="no">05</span>
    <div>
      <h2>热门流派</h2>
      <p class="en">META ARCHETYPES · STARTER PICKS</p>
    </div>
  </div>
  <p class="chap-lead">
    第一次玩不知道抓哪些角色？下面先选一套
    <b>容错高、容易上手的推荐阵容</b>
    ，点击「打开流派」进入速查页，再点「设为本局」，对局查表时就能高亮提示该买谁。
  </p>

  <h3 class="bh">
    <span>5.1</span>
    核心盟约推荐阵容
    <span v-if="starterPicks.length" class="bh-note">新人开荒首推{{ starterPicks.map((pick) => pick.name).join('、') }}</span>
  </h3>

  <div v-if="starterPicks.length" class="starter-picks" aria-label="新手开荒推荐流派">
    <button
      v-for="pick in starterPicks"
      :key="pick.name"
      type="button"
      class="starter-btn"
      :class="{on: selected === pick.name}"
      :aria-pressed="selected === pick.name"
      :style="{'--c': color(pick.name)}"
      @click="selected = pick.name">
      <Markup :html="emblem(pick.name, 38)" />
      <div>
        <b>{{ pick.name }}</b>
        <span>{{ pick.build.tagline }}</span>
      </div>
    </button>
  </div>

  <SubTabs
    id="btabs"
    v-model="selected"
    class="guide-build-tabs"
    :items="buildTabs"
    :level="3"
    attr="n"
    panel-id="bpanel"
    aria-label="核心盟约流派">
    <template #icon="{item}">
      <CovenantIcon :name="item.label" :style="{'--cv-ink': color(item.label)}" />
    </template>
  </SubTabs>
  <Markup
    as="div"
    v-bind="subTabPanelAttrs('bpanel', selected)"
    :html="drawBuild(selected)" />

  <h3 class="bh">
    <span>5.2</span>
    精简池入门与进阶变阵
  </h3>
  <Markup as="div" class="hyb" id="hyb" :html="mixed" />

  <div class="row mt" style="justify-content: center">
    <a class="qlink" href="/builds">
      进入流派规划器（支持自建流派与导入森空岛攻略码）
      <Markup :html="iconSvg('link', 'g-ic sm')" />
    </a>
  </div>
</template>
