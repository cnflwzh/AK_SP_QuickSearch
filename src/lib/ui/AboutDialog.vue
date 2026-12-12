<script setup lang="ts">
import {ref} from 'vue';
import {
  CORE_COVENANTS,
  SEASON_META,
  TIERS,
  TIER_LABELS,
} from '../../../data/index.ts';
import CovenantIcon from '../../quickref/components/CovenantIcon.vue';
import {ADDON_COLOR, covenantTint} from './entityColors.ts';
import {
  ABOUT_TIP,
  PURPOSE,
  USAGE,
  SITE_UPDATES,
  WIKIS,
  UPLOADERS,
  FURTHER_READING,
  LICENSES,
  REPO_URL,
  spaceUrl,
  videoUrl,
} from '../../../data/credits.ts';
const emit = defineEmits<{seen: []}>();
const dialog = ref<HTMLDialogElement>();
const body = ref<HTMLElement>();
const okay = ref<HTMLButtonElement>();
function close() {
  emit('seen');
  dialog.value?.close();
}
function show() {
  if (dialog.value?.open) return;
  dialog.value?.showModal();
  if (body.value) body.value.scrollTop = 0;
  okay.value?.focus({preventScroll: true});
}
defineExpose({show});
</script>

<template>
  <dialog
    ref="dialog"
    class="about"
    aria-label="关于本项目"
    @click.self="close"
    @cancel="emit('seen')">
    <div class="ab-h">
      <div>
        <div class="kicker">ABOUT · 关于本项目</div>
        <h2>{{ SEASON_META.title }} 速查</h2>
      </div>
      <button
        type="button"
        class="ab-x"
        data-about-close
        aria-label="关闭"
        @click="close">
        ✕
      </button>
    </div>
    <div ref="body" class="ab-b">
      <section class="ab-intro">
        <p v-for="p in PURPOSE" :key="p">{{ p }}</p>
        <template v-if="USAGE.length">
          <h3 class="ab-usage-title">基本用法</h3>
          <div class="ab-usage">
            <div
              v-for="(item, index) in USAGE"
              :key="item.title"
              class="ab-step">
              <div class="ab-step-head">
                <i>0{{ index + 1 }}</i>
                <b>{{ item.title }}</b>
              </div>
              <p>{{ item.desc }}</p>
            </div>
          </div>
        </template>
        <p v-if="ABOUT_TIP" class="ab-tip">{{ ABOUT_TIP }}</p>
      </section>
      <details class="ab-fold">
        <summary>阵营与等阶配色</summary>
        <div class="ab-legend">
          <div>
            <strong>阵营</strong>
            看徽记和名称。附加盟约统一用蓝灰色。
          </div>
          <div class="ab-legend-row">
            <span
              v-for="name in CORE_COVENANTS"
              :key="name"
              class="cv"
              :style="{'--c': covenantTint(name)}">
              <CovenantIcon :name="name" />
              {{ name }}
            </span>
            <span class="cv" :style="{'--c': ADDON_COLOR}">附加盟约</span>
          </div>
          <div>
            <strong>等阶</strong>
            干员和装备共用同一套色条与数字角标。★ 表示星级。
          </div>
          <div class="ab-legend-row">
            <span
              v-for="tier in TIERS"
              :key="tier"
              class="tier-badge"
              :data-t="tier">
              {{ TIER_LABELS[tier] }}
            </span>
          </div>
        </div>
      </details>
      <details class="ab-fold" open>
        <summary>更新说明</summary>
        <ol class="ab-timeline">
          <li v-for="update in SITE_UPDATES" :key="update.date">
            <time :datetime="update.date">{{ update.date }}</time>
            <strong>{{ update.title }}</strong>
            <ul v-if="update.items.length > 1" class="ab-items">
              <li v-for="item in update.items" :key="item">{{ item }}</li>
            </ul>
            <p v-else-if="update.items.length === 1">{{ update.items[0] }}</p>
          </li>
        </ol>
      </details>
      <details class="ab-fold ab-references">
        <summary>数据来源、流派参考与延伸阅读</summary>
        <section>
          <h3>
            <i>01</i>
            数据来源
          </h3>
          <ul class="ab-list">
            <li v-for="w in WIKIS" :key="w.url">
              <div class="ab-src">
                <a :href="w.url" target="_blank" rel="noopener">
                  <b>{{ w.name }}</b>
                  {{ w.page }}
                </a>
              </div>
              <div class="ab-use">{{ w.used }}</div>
            </li>
          </ul>
        </section>
        <section
          v-for="(group, index) in [UPLOADERS, FURTHER_READING]"
          :key="index">
          <h3>
            <i>{{ index === 0 ? '02' : '03' }}</i>
            {{ index === 0 ? '流派参考 · B 站' : '延伸阅读' }}
          </h3>
          <p v-if="index === 0" class="ab-note">
            流派页的阵容由本项目根据上方 Wiki
            的盟约与干员数据整理；核心盟约、开局策略与打法关键词参考了以下 UP
            主的攻略。完整运营思路请看原视频。
          </p>
          <div v-for="u in group" :key="u.uid" class="ab-up">
            <div class="ab-uh">
              <b>{{ u.name }}</b>
              <a :href="spaceUrl(u.uid)" target="_blank" rel="noopener">
                UID {{ u.uid }}
              </a>
            </div>
            <ul>
              <li v-for="v in u.videos" :key="v.bv">
                <div class="ab-src">
                  <a :href="videoUrl(v.bv)" target="_blank" rel="noopener">
                    {{ v.title }}
                  </a>
                  <span class="ab-bv">{{ v.bv }}</span>
                </div>
                <div class="ab-use">{{ v.used }}</div>
              </li>
            </ul>
          </div>
        </section>
      </details>
      <section>
        <h3>许可</h3>
        <dl class="ab-lic">
          <template v-for="[what, license] in LICENSES" :key="what">
            <dt>{{ what }}</dt>
            <dd>{{ license }}</dd>
          </template>
        </dl>
      </section>
    </div>
    <div class="ab-f">
      <a v-if="REPO_URL" :href="REPO_URL" target="_blank" rel="noopener">
        源码与反馈
      </a>
      <button
        ref="okay"
        type="button"
        class="ab-ok"
        data-about-close
        @click="close">
        知道了
      </button>
    </div>
  </dialog>
</template>
