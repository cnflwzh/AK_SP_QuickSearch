<script lang="ts">
// 导航用的单色线框图标，继承链接的选中与高对比色。
const paths = {
  fx: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  bd: 'm12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
  cv: 'm12 2 8 3v6q0 7-8 11-8-4-8-11V5zM12 7l3 4-3 4-3-4z',
  op: 'M15 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20v-1a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v1M18 5a4 4 0 0 1 0 7M19 15q3 1 3 5',
  eq: 'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  st: 'M5 3h15v17H5a2 2 0 0 1 0-4h15M3 18V5q0-2 2-2M8 7h7M8 11h4',
  ld: 'M8 20v-3a8 8 0 1 1 8 0v3H8ZM10 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM16 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM12 17v3',
  nu: 'M21 7a6 6 0 0 1-7.7 7.5l-6.4 6.3a2.6 2.6 0 0 1-3.7-3.7l6.3-6.4A6 6 0 0 1 17 3l-4 4 4 4z',
  se: 'M3 7h5m6 0h7M3 17h9m6 0h3M14 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM18 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  guide: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  diff: 'M7 3v12m0 6a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM17 9v1q0 6-7 8M17 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4 2.8q-1 .4-1 2.2M12 17h.01',
  next: 'm9 6 6 6-6 6',
  ban: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM5 5l14 14',
};
</script>

<script setup lang="ts">
defineProps<{name: keyof typeof paths}>();
</script>

<template>
  <svg
    class="site-icon"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.8">
    <path :d="paths[name]" />
  </svg>
</template>
