<script setup lang="ts">
/** 同一个入口用于阅读和编辑；名称供读屏报出当前流派。 */
defineProps<{open: boolean; name?: string; count?: number}>();
</script>

<template>
  <button
    type="button"
    class="build-picker-trigger"
    aria-haspopup="dialog"
    aria-controls="build-picker"
    :aria-expanded="open"
    :aria-label="name ? `切换流派，当前为${name}` : '切换流派'">
    <svg
      viewBox="0 0 20 20"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true">
      <path d="M3 6h13m-3-3 3 3-3 3M17 14H4m3-3-3 3 3 3" />
    </svg>
    <span>切换流派</span>
    <span v-if="count" class="build-picker-count">{{ count }}</span>
  </button>
</template>

<style scoped>
.build-picker-trigger {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 11px;
  border: 1px solid color-mix(in srgb, var(--accent) 28%, var(--line2));
  border-radius: var(--r-sm);
  background: color-mix(in srgb, var(--accent) 6%, var(--surface));
  color: var(--ink);
  font: 600 13px / 1.2 var(--fb);
  white-space: nowrap;
  cursor: pointer;
}
.build-picker-trigger svg {
  flex: none;
  color: var(--accent);
}
.build-picker-count {
  padding: 1px 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 14%, var(--surface));
  color: var(--accent);
  font: 700 11.5px / 1.35 var(--fn);
}
@media (hover: hover) {
  .build-picker-trigger:hover {
    background: color-mix(in srgb, var(--accent) 11%, var(--surface));
    border-color: var(--accent);
  }
}
.build-picker-trigger:active {
  transform: scale(0.97);
}
.build-picker-trigger[aria-expanded='true'] {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}
.build-picker-trigger:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
@media (max-width: 520px), (max-height: 600px) {
  .build-picker-trigger {
    min-height: 34px;
    padding-inline: 9px;
    font-size: 12.5px;
    gap: 5px;
  }
}
@media (prefers-reduced-motion: no-preference) {
  :global(:root:not([data-motion='reduce']) .build-picker-trigger) {
    transition:
      background-color 150ms ease,
      border-color 150ms ease,
      color 150ms ease,
      transform 150ms var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1));
  }
}
</style>
