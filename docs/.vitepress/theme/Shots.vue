<script setup lang="ts">
import { withBase } from 'vitepress';

defineProps<{ shots: { src: string; alt: string; caption: string }[] }>();
</script>

<template>
  <div class="shots">
    <figure v-for="shot in shots" :key="shot.src">
      <img :src="withBase(shot.src)" :alt="shot.alt" loading="lazy" width="603" height="1311" />
      <figcaption>{{ shot.caption }}</figcaption>
    </figure>
  </div>
</template>

<style scoped>
.shots {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 20px;
  margin: 28px 0;
}
figure {
  max-width: 300px;
  margin: 0;
}
img {
  width: 100%;
  height: auto;
  border: 1px solid var(--sk-border);
  border-radius: 24px;
}
figcaption {
  margin-top: 10px;
  color: var(--vp-c-text-2);
  font-size: 14px;
  line-height: 1.45;
}
</style>
