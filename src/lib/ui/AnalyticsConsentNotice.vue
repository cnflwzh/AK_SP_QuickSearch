<script setup lang="ts">
import {ref} from 'vue';
import SectionHeading from '../../quickref/components/SectionHeading.vue';
import {analyticsConsent, setAnalyticsConsent} from '../runtime/analytics.ts';
import {initialNoticeComplete} from './initialNotice.ts';

const showPrivacy = ref(false);
</script>

<template>
  <aside
    v-if="initialNoticeComplete && analyticsConsent === 'unknown'"
    class="analytics-notice"
    aria-label="访问统计">
    <SectionHeading title="访问统计" :level="2">
      <template #extra>
        <button
          type="button"
          class="privacy-toggle"
          :aria-expanded="showPrivacy"
          aria-controls="analytics-privacy-info"
          @click="showPrivacy = !showPrivacy">
          {{ showPrivacy ? '收起说明' : '隐私说明' }}
        </button>
      </template>
    </SectionHeading>
    <p>
      允许使用 Google Analytics
      统计页面、小工具的访问情况和按钮、卡片的点击次数吗？你可以随时在速查页的设置中更改选择。
    </p>
    <div v-show="showPrivacy" id="analytics-privacy-info" class="privacy-info">
      <p>
        允许后，Google 会收到你访问的页面地址，并可能使用 Cookie
        区分访问。拒绝后仍可使用全部速查功能。
      </p>
      <a
        href="https://policies.google.com/technologies/partner-sites?hl=zh-CN"
        target="_blank"
        rel="noopener noreferrer">
        Google 如何使用这些数据
        <span class="sr-only">（新标签页）</span>
      </a>
    </div>
    <div class="analytics-actions">
      <button type="button" class="btn" @click="setAnalyticsConsent('denied')">
        拒绝统计
      </button>
      <button type="button" class="btn" @click="setAnalyticsConsent('granted')">
        允许统计
      </button>
    </div>
  </aside>
</template>

<style scoped>
.analytics-notice {
  --notice-gap: 14px;
  --notice-left: max(var(--notice-gap), env(safe-area-inset-left));
  --notice-right: max(var(--notice-gap), env(safe-area-inset-right));
  --notice-bottom: max(var(--notice-gap), var(--safe-area-bottom));
  position: fixed;
  right: var(--notice-right);
  bottom: var(--notice-bottom);
  /* Wiki 侧栏为 80，全屏详情与原生模态框应继续优先响应操作。 */
  z-index: 85;
  width: min(334px, calc(100% - var(--notice-left) - var(--notice-right)));
  max-height: calc(
    100dvh - var(--notice-bottom) -
      max(var(--notice-gap), env(safe-area-inset-top))
  );
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 8px 14px 14px;
  border: 1px solid var(--line2);
  border-radius: 10px;
  background: var(--surface);
  color: var(--ink2);
  box-shadow: var(--shadow);
  font-size: 13px;
  line-height: 1.55;
}
.analytics-notice p {
  margin: 0;
}
.privacy-toggle,
.privacy-info a {
  display: inline-flex;
  align-items: center;
  min-height: 34px;
  padding: 0 2px;
  border: 0;
  background: transparent;
  color: var(--teal);
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.privacy-info {
  margin-top: 8px;
  padding: 8px 10px 0;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--surface2);
}
.analytics-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 10px;
}
.analytics-actions .btn {
  min-height: 38px;
  justify-content: center;
  color: var(--ink);
}
@media (max-width: 520px), (max-height: 600px) {
  .analytics-notice {
    --notice-gap: 8px;
  }
}
@media (max-height: 600px) {
  .analytics-notice {
    padding: 3px 10px 8px;
  }
  .analytics-actions {
    margin-top: 6px;
  }
  .analytics-actions .btn {
    min-height: 34px;
    padding-block: 3px;
  }
}
@media print {
  .analytics-notice {
    display: none;
  }
}
</style>
