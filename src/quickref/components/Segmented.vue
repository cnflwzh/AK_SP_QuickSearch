<script setup lang="ts">
import {computed, ref} from 'vue';
import {useSlidingPill} from './useSlidingPill.ts';

const props = defineProps<{
  labels: readonly string[];
  active: number;
  attr: string;
}>();
defineEmits<{change: [index: number]}>();

const trackRef = ref<HTMLElement | null>(null);
const layoutSignature = computed(() => props.labels.join('|'));

const {pill, animated, pillStyle} = useSlidingPill({
  trackRef,
  activeSelector: 'button.on',
  activeSource: () => props.active,
  layoutSource: layoutSignature,
});
</script>

<template>
  <div ref="trackRef" class="seg" role="group">
    <span
      v-if="pill.visible"
      :class="['seg-pill', {animated}]"
      aria-hidden="true"
      :style="pillStyle" />
    <button
      v-for="(label, index) in labels"
      :key="label"
      type="button"
      :class="{
        on: index === active,
        'is-fallback': index === active && !pill.visible,
      }"
      :aria-pressed="index === active"
      v-bind="{['data-' + attr]: index}"
      @click="$emit('change', index)">
      {{ label }}
    </button>
  </div>
</template>

<style scoped>
.seg {
  position: relative;
  border-color: color-mix(in srgb, var(--line2) 65%, var(--line));
  border-radius: var(--r-sm);
}
.seg-pill {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 0;
  pointer-events: none;
  border-radius: var(--r-inner);
}
.seg-pill,
.seg button.on.is-fallback {
  background: var(--surface);
  box-shadow:
    inset 0 0 0 1px color-mix(in srgb, var(--ink2) 54%, var(--line2)),
    0 1px 2px rgba(0, 0, 0, 0.12);
}
.seg-pill.animated {
  transition:
    transform 0.24s var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1)),
    width 0.18s var(--ease-snappy, cubic-bezier(0.25, 1, 0.5, 1)),
    height 0.18s var(--ease-snappy, cubic-bezier(0.25, 1, 0.5, 1));
}
.seg button {
  position: relative;
  z-index: 1;
  border-radius: var(--r-inner);
  transition:
    color 0.16s ease,
    background-color 0.14s ease,
    transform 0.18s var(--ease-spring, cubic-bezier(0.16, 1, 0.3, 1));
}
.seg button:active:not(:disabled) {
  transform: scale(0.955);
  transition-duration: 0.06s;
}
.seg button:not(.on):hover {
  color: var(--ink);
  background: color-mix(in srgb, var(--surface) 55%, transparent);
}
.seg button.on {
  color: var(--ink);
  font-weight: 600;
}
.seg button.on:not(.is-fallback) {
  background: transparent;
}
@media (any-pointer: coarse), (max-height: 600px) {
  .seg button {
    min-height: 34px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .seg-pill,
  .seg button {
    transition: none !important;
  }
}
:global(:root[data-motion='reduce'] .seg-pill),
:global(:root[data-motion='reduce'] .seg button) {
  transition: none !important;
}
</style>
