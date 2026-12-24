<script setup lang="ts">
/** What was said, as the height of each bar in percent. Some parts became an answer. */
const parts: { bars: number[]; label?: string; value?: string }[] = [
  { bars: [14, 30] },
  { bars: [46, 78, 100, 64, 38, 72, 90, 56, 26], label: 'Name', value: 'Maria Lopez' },
  { bars: [12, 24, 16] },
  { bars: [52, 86, 60, 28], label: 'Age', value: '34' },
  { bars: [12, 28, 14] },
  { bars: [40, 66, 48, 82, 58, 94, 70, 44, 22], label: 'Newsletter', value: 'Yes' },
];
/** Bars before each part, so that they appear in the order they were said. */
const before = parts.map((_, index) => parts.slice(0, index).flatMap(({ bars }) => bars).length);
</script>

<template>
  <div
    class="hero"
    role="img"
    aria-label="A sound wave. Parts of it become the answers in a form. Name: Maria Lopez. Age: 34. Newsletter: Yes."
  >
    <div
      v-for="(part, index) in parts"
      :key="index"
      :class="['part', { answer: part.label }]"
      :style="{ flexGrow: part.bars.length, '--end': before[index] + part.bars.length }"
    >
      <div class="wave">
        <i
          v-for="(height, bar) in part.bars"
          :key="bar"
          :style="{ height: `${height}%`, '--at': before[index] + bar }"
        />
      </div>
      <template v-if="part.label">
        <div class="line" />
        <div class="field">
          <small>{{ part.label }}</small>
          <b>{{ part.value }}</b>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.hero {
  display: flex;
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  text-align: left;
}
.part {
  flex-basis: 0;
  min-width: 0;
}
.wave {
  display: flex;
  align-items: center;
  height: clamp(120px, 34vw, 200px);
}
i {
  flex: 1;
  margin: 0 clamp(2px, 0.6vw, 4.5px);
  border-radius: 99px;
  background: var(--sk-quiet);
  animation: speak 0.5s cubic-bezier(0.2, 0.9, 0.3, 1.2) calc(var(--at) * 35ms) backwards;
}
.answer i {
  background: var(--vp-c-brand-1);
}
.line {
  height: 52px;
  margin: 18px clamp(2px, 0.6vw, 4.5px) 0;
  border: solid var(--vp-c-brand-1);
  border-width: 2px 0 0 2px;
  animation: draw 0.4s ease-out calc(var(--end) * 35ms + 0.2s) backwards;
}
.field {
  display: grid;
  margin-left: clamp(2px, 0.6vw, 4.5px);
  padding-top: 12px;
  white-space: nowrap;
  animation: appear 0.4s ease-out calc(var(--end) * 35ms + 0.45s) backwards;
}
small {
  color: var(--vp-c-text-2);
  font-size: 14px;
  line-height: 1.4;
}
b {
  color: var(--vp-c-text-1);
  font-size: clamp(18px, 5vw, 24px);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.35;
}
@keyframes speak {
  from {
    transform: scaleY(0);
  }
}
@keyframes draw {
  from {
    clip-path: inset(0 100% 100% 0);
  }
  to {
    clip-path: inset(0);
  }
}
@keyframes appear {
  from {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  i,
  .line,
  .field {
    animation: none;
  }
}
</style>
