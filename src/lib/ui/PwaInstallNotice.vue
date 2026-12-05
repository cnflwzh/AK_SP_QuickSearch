<script setup lang="ts">
import {computed, ref, useId, watch} from 'vue';
import {isFloatingWindow} from './windowMode.ts';
import {
  dismissInstallHint,
  installGuide as guide,
  installGuideAvailable,
  installHintDismissed,
  installHintDisabled,
  canPromptInstall,
  requestNativeInstall,
} from '../runtime/installPrompt.ts';

const props = defineProps<{inSettings?: boolean}>();
const stepsId = useId();
const expanded = ref(false);
const interacted = ref(false);
const visible = computed(
  () =>
    installGuideAvailable.value &&
    !installHintDisabled.value &&
    (props.inSettings || !installHintDismissed.value),
);
const displayTitle = computed(() => {
  if (!guide.value) return '';
  if (isFloatingWindow.value && !props.inSettings) {
    return '安装到桌面后重开小窗，去掉浏览器地址栏';
  }
  return guide.value.title;
});
const displaySummary = computed(() => {
  if (!guide.value) return '';
  if (isFloatingWindow.value && !props.inSettings) {
    return '从桌面或侧边栏游戏工具箱唤起独立图标，告别双层顶栏割裂，小窗查牌视野更大。';
  }
  return guide.value.summary;
});

// 设置页一直保留手动入口。点击展开或用键盘操作后不再自动收起打断阅读。
watch(
  () => visible.value && !props.inSettings && !interacted.value,
  (idle, _, onCleanup) => {
    if (!idle) return;
    const timer = window.setTimeout(
      () => dismissInstallHint('outside-settings'),
      60_000,
    );
    onCleanup(() => window.clearTimeout(timer));
  },
  {immediate: true},
);

watch(
  () => props.inSettings,
  () => {
    interacted.value = false;
    expanded.value = false;
  },
);

async function install(): Promise<void> {
  if (!(await requestNativeInstall())) expanded.value = true;
}
</script>

<template>
  <Transition name="q-expand">
    <div
      v-if="guide && visible"
      class="q-expand-shell pwa-shell"
      role="region"
      :aria-label="displayTitle"
      @click.capture="interacted = true">
      <div class="q-expand-inner">
        <div class="pwa-card">
          <div class="pwa-head">
            <span class="pwa-app-icon" aria-hidden="true">
              <svg
                viewBox="0 0 28 28"
                width="22"
                height="22"
                fill="none"
                focusable="false">
                <path
                  d="M14 2.8 23 6.2v6.9c0 5.9-3.8 10.6-9 12.4-5.2-1.8-9-6.5-9-12.4V6.2L14 2.8Z"
                  fill="currentColor"
                  fill-opacity="0.16"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linejoin="round" />
                <path
                  d="M14 9v8m-4-4h8"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round" />
              </svg>
            </span>

            <div class="pwa-copy">
              <div class="pwa-title-row">
                <strong class="pwa-title">{{ displayTitle }}</strong>
                <span class="pwa-device-tag">
                  {{
                    isFloatingWindow && !inSettings ? '小窗沉浸' : guide.device
                  }}
                </span>
              </div>
              <p class="pwa-summary">{{ displaySummary }}</p>
            </div>

            <div class="pwa-actions">
              <button
                v-if="canPromptInstall"
                type="button"
                class="pwa-btn pwa-btn-primary"
                @click="install">
                立即添加
              </button>
              <button
                type="button"
                :class="[
                  'pwa-btn',
                  {
                    'pwa-btn-primary': !canPromptInstall && !expanded,
                    on: expanded,
                  },
                ]"
                :aria-expanded="expanded"
                :aria-controls="stepsId"
                @click="expanded = !expanded">
                {{
                  expanded
                    ? '收起指引 ▴'
                    : canPromptInstall
                      ? '手动步骤 ▾'
                      : '查看方法 ▾'
                }}
              </button>
              <button
                v-if="inSettings"
                type="button"
                class="pwa-btn pwa-btn-muted"
                @click="dismissInstallHint('everywhere')">
                不再提示
              </button>
              <button
                v-else
                type="button"
                class="pwa-close"
                aria-label="关闭添加提示（仍可在设置页查看）"
                title="暂时关闭（仍可在设置页重新查看）"
                @click="dismissInstallHint('outside-settings')">
                <svg
                  viewBox="0 0 14 14"
                  width="12"
                  height="12"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  aria-hidden="true">
                  <path d="M3 3l8 8M11 3l-8 8" />
                </svg>
              </button>
            </div>
          </div>

          <div
            :id="stepsId"
            :class="['q-drawer', 'pwa-steps-drawer', {open: expanded}]"
            :inert="!expanded">
            <div class="q-drawer-inner">
              <div class="pwa-steps">
                <ol class="pwa-step-list">
                  <li v-for="(step, idx) in guide.steps" :key="step">
                    <i class="pwa-step-num" aria-hidden="true">{{ idx + 1 }}</i>
                    <span>{{ step }}</span>
                  </li>
                </ol>
                <p class="pwa-footnote">
                  无需下载安装包、不占额外空间，装好后与普通桌面图标一样随时可移出。
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.pwa-shell {
  container-type: inline-size;
}
.pwa-card {
  --pwa-tint: var(--accent);
  margin-block-end: 10px;
  padding: 9px 11px;
  border-radius: var(--r-md);
  border: 1px solid color-mix(in srgb, var(--pwa-tint) 28%, var(--line));
  background: linear-gradient(
    112deg,
    color-mix(in srgb, var(--pwa-tint) 7.5%, var(--surface)),
    var(--surface) 62%
  );
  box-shadow: var(--qr-card-shadow);
}
:global(:root[data-theme='dark'] .pwa-card) {
  border-color: color-mix(in srgb, var(--pwa-tint) 34%, var(--line));
  background: linear-gradient(
    112deg,
    color-mix(in srgb, var(--pwa-tint) 11%, var(--surface)),
    var(--surface) 65%
  );
}
@media (prefers-color-scheme: dark) {
  :global(:root:not([data-theme='light']) .pwa-card) {
    border-color: color-mix(in srgb, var(--pwa-tint) 34%, var(--line));
    background: linear-gradient(
      112deg,
      color-mix(in srgb, var(--pwa-tint) 11%, var(--surface)),
      var(--surface) 65%
    );
  }
}

:global(:root[data-floating-window] .pwa-card) {
  margin-block-end: 8px;
  padding: 7px 9px;
}

.pwa-head {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px 11px;
  min-width: 0;
}

.pwa-app-icon {
  flex: none;
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border-radius: var(--r-sm);
  color: var(--pwa-tint);
  background: color-mix(in srgb, var(--pwa-tint) 12%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--pwa-tint) 28%, var(--line));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35);
}
:global(:root[data-theme='dark'] .pwa-app-icon) {
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
}
@media (prefers-color-scheme: dark) {
  :global(:root:not([data-theme='light']) .pwa-app-icon) {
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
  }
}

.pwa-copy {
  min-width: 0;
  display: grid;
  gap: 2px;
}
.pwa-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 7px;
  min-width: 0;
}
.pwa-title {
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.3;
  color: var(--ink);
}
.pwa-device-tag {
  font-size: 11px;
  font-weight: 600;
  line-height: 1.35;
  padding: 0 6px;
  border-radius: var(--r-pill);
  color: color-mix(in srgb, var(--pwa-tint) 78%, var(--ink));
  background: color-mix(in srgb, var(--pwa-tint) 11%, var(--surface2));
  white-space: nowrap;
}
.pwa-summary {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--ink2);
}

.pwa-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: nowrap;
}
.pwa-btn {
  min-height: 34px;
  padding: 4px 11px;
  border-radius: var(--r-sm);
  border: 1px solid var(--line2);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    color 0.15s ease,
    transform 0.16s var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1));
}
.pwa-btn:hover {
  border-color: var(--pwa-tint);
  color: var(--pwa-tint);
}
.pwa-btn.on {
  border-color: color-mix(in srgb, var(--pwa-tint) 58%, var(--line2));
  background: color-mix(in srgb, var(--pwa-tint) 10%, var(--surface));
  color: var(--ink);
}
.pwa-btn-primary {
  border-color: var(--pwa-tint);
  background: var(--pwa-tint);
  color: var(--accent-ink);
}
.pwa-btn-primary:hover {
  border-color: color-mix(in srgb, var(--pwa-tint) 86%, var(--ink));
  background: color-mix(in srgb, var(--pwa-tint) 90%, var(--ink));
  color: var(--accent-ink);
}
.pwa-btn-muted {
  color: var(--ink2);
  background: transparent;
}
.pwa-close {
  flex: none;
  width: 34px;
  height: 34px;
  padding: 0;
  display: inline-grid;
  place-items: center;
  border: 1px solid transparent;
  border-radius: var(--r-inner);
  background: transparent;
  color: var(--ink3);
  cursor: pointer;
  transition:
    background-color 0.14s ease,
    color 0.14s ease,
    transform 0.15s var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1));
}
.pwa-close:hover {
  background: color-mix(in srgb, var(--ink) 7%, transparent);
  color: var(--ink);
}
.pwa-btn:active,
.pwa-close:active {
  transform: scale(0.95);
  transition-duration: 0.055s;
}

/* 展开步骤面板：内联平滑展开，无需独立外挂弹窗 */
.pwa-steps {
  display: grid;
  gap: 7px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed color-mix(in srgb, var(--pwa-tint) 25%, var(--line2));
}
.pwa-step-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 6px;
}
.pwa-step-list li {
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr);
  align-items: baseline;
  gap: 7px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--ink);
}
.pwa-step-num {
  width: 18px;
  height: 18px;
  display: inline-grid;
  place-items: center;
  border-radius: var(--r-pill);
  background: color-mix(in srgb, var(--pwa-tint) 16%, var(--surface2));
  color: color-mix(in srgb, var(--pwa-tint) 82%, var(--ink));
  font: 700 11px/1 var(--fn);
  font-style: normal;
}
.pwa-footnote {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.4;
  color: var(--ink3);
}

/* 窄屏竖屏手机：右上角固定关闭钮，主操作按钮落位整齐不挤压标题 */
@media (min-height: 601px) {
  @container (max-width: 580px) {
    .pwa-card {
      padding: 8px 10px;
      margin-block-end: 7px;
    }
    :global(:root[data-floating-window] .pwa-card) {
      margin-block-end: 8px;
      padding: 7px 9px;
    }

    .pwa-head {
      grid-template-columns: auto minmax(0, 1fr);
      gap: 6px 9px;
    }
    .pwa-app-icon {
      width: 34px;
      height: 34px;
      align-self: start;
    }
    .pwa-actions {
      grid-column: 1 / -1;
      justify-content: flex-end;
      flex-wrap: wrap;
      gap: 5px;
    }
    .pwa-head:has(.pwa-close) {
      position: relative;
    }
    .pwa-head:has(.pwa-close) .pwa-copy {
      padding-inline-end: 30px;
    }
    .pwa-close {
      position: absolute;
      top: -3px;
      right: -3px;
    }
  }
}

/* 矮窗（安卓横屏小窗 <= 600px）：压成紧凑单行，把纵向空间让给列表 */
@media (max-height: 600px) {
  .pwa-card {
    margin-block-end: 5px;
    padding: 5px 9px;
  }
  .pwa-app-icon {
    width: 30px;
    height: 30px;
  }
  .pwa-summary,
  .pwa-device-tag {
    display: none;
  }
  .pwa-steps {
    margin-top: 6px;
    padding-top: 6px;
    gap: 4px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pwa-btn,
  .pwa-close {
    transition: none !important;
  }
}
:global(:root[data-motion='reduce'] .pwa-btn),
:global(:root[data-motion='reduce'] .pwa-close) {
  transition: none !important;
}
</style>
