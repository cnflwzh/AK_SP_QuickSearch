<script setup lang="ts">
import {computed} from 'vue';
import {useRouter, type RouteLocationRaw} from 'vue-router';

defineOptions({inheritAttrs: false});
const props = defineProps<{to: RouteLocationRaw; activate?: () => void}>();
const router = useRouter();
// 卡片通过 activate 管理详情历史，只需真实 href，无需为每张卡创建 RouterLink。
const href = computed(() => router.resolve(props.to).href);

/** Preserve native new-tab/copy-link behavior; plain clicks may also coordinate dialog history. */
function activateLink(event: MouseEvent): void {
  if (
    event.button !== 0 ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  event.preventDefault();
  props.activate?.();
}
</script>
<template>
  <a v-if="activate" v-bind="$attrs" :href="href" @click="activateLink">
    <slot />
  </a>
  <RouterLink v-else :to="to" custom v-slot="{href: targetHref, navigate}">
    <a v-bind="$attrs" :href="targetHref" @click="navigate">
      <slot />
    </a>
  </RouterLink>
</template>
