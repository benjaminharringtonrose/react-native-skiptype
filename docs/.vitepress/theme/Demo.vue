<script setup lang="ts">
import {
  createKeywordEngine,
  createSkiptype,
  type FieldValue,
  formatValue,
  type SkiptypeOptions,
  type SkiptypeState,
  type VoiceSource,
} from 'react-native-skiptype/core';
import { onBeforeUnmount, reactive, ref, shallowRef } from 'vue';
import { z } from 'zod';

// This runs the real library: the same controller the React hook wraps, with the
// built-in keyword engine in place of a language model.

const schema = z.object({
  customer: z.string().min(1),
  make: z.enum(['Halden', 'Brightwell', 'Northgate']),
  work: z.array(z.enum(['service', 'repair', 'flue_check'])).optional(),
  pressure: z.number().max(4, 'Over 4 bar can’t be right').optional(),
  hours: z.number().optional(),
  safeToUse: z.boolean().optional(),
  nextVisit: z.iso.date().optional(),
});

const LINES = [
  'Service on a Halden, customer is Mrs Okafor. Pressure was 1.5 and it took two and a half hours. Safe to use.',
  'Brightwell repair and flue check. The pressure is 6. It is not safe to use. Next visit is tomorrow.',
];

const values = reactive<Record<string, unknown>>({});
const typed = ref('');
let line = LINES[0] as string;

/** Stands in for a microphone: reports a sentence word by word, as a recognizer does. */
const voice: VoiceSource = {
  async start({ onTranscript, onEnd }) {
    const words = line.split(' ');
    let count = 0;
    const end = () => {
      clearInterval(timer);
      onEnd();
    };
    const timer = setInterval(() => {
      onTranscript(words.slice(0, ++count).join(' '));
      if (count === words.length) end();
    }, 130);
    return { stop: end, abort: () => clearInterval(timer) };
  },
};

const review = ref(false);
const options = (): SkiptypeOptions => ({
  review: review.value,
  schema,
  voice,
  engine: createKeywordEngine(),
  form: {
    getValues: () => ({ ...values }),
    setValue: (path: string, value: unknown) => {
      values[path] = value;
    },
  },
  fields: { work: { label: 'Work done' } },
});
const skiptype = createSkiptype(options());
const fields = skiptype.getFields();
const state = shallowRef<SkiptypeState>(skiptype.getState());
const stop = skiptype.subscribe(() => {
  state.value = skiptype.getState();
});
onBeforeUnmount(() => {
  stop();
  skiptype.reset();
});

const FLAGS = {
  unsure: 'Not sure',
  ungrounded: 'Never said',
  invalid: 'Not allowed',
  overwrites: 'Replaces your answer',
};

function show(value: unknown, index: number): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  const field = fields[index];
  return value === undefined || !field ? '' : formatValue(value as FieldValue, field).replace('_', ' ');
}

function setReview(on: boolean) {
  clear();
  review.value = on;
  skiptype.configure(options());
}

function clear() {
  skiptype.reset();
  for (const path of Object.keys(values)) delete values[path];
}

function play(index: number) {
  line = LINES[index] as string;
  skiptype.reset();
  void skiptype.listen();
}

function submit() {
  const text = typed.value;
  typed.value = '';
  line = text;
  void skiptype.listen();
}
</script>

<template>
  <div class="demo">
    <div class="say">
      <div class="modes" role="radiogroup" aria-label="What happens after speaking">
        <label v-for="on in [false, true]" :key="String(on)" :class="{ on: review === on }">
          <input type="radio" name="review" :checked="review === on" @change="setReview(on)" />
          {{ on ? 'Check first' : 'Fill at once' }}
        </label>
      </div>
      <div class="lines">
        <button v-for="(text, index) in LINES" :key="index" type="button" class="line" @click="play(index)">
          <span aria-hidden="true">▶</span> {{ text }}
        </button>
      </div>
      <form @submit.prevent="submit">
        <input v-model="typed" aria-label="Your own sentence" placeholder="Or type your own: customer is…" />
        <button type="submit" class="solid" :disabled="!typed.trim() || state.status === 'listening'">Say it</button>
      </form>
      <p class="live" aria-live="polite">
        <template v-if="state.status === 'listening'">{{ state.transcript || 'Listening…' }}</template>
        <template v-else-if="(state.status === 'review' || state.status === 'applied') && state.paths.length === 0">
          Nothing matched this form. Name a field and its value, such as “hours 3”.
        </template>
        <template v-else-if="state.error">{{ state.error.message }}</template>
      </p>
    </div>

    <div class="form">
      <div v-for="(field, index) in fields" :key="field.path" class="row">
        <div class="label">{{ field.label }}</div>
        <div v-if="review && state.status !== 'applied' && state.suggestions[field.path]" class="found">
          <label>
            <input
              type="checkbox"
              :checked="state.suggestions[field.path].included"
              @change="skiptype.include(field.path, !state.suggestions[field.path].included)"
            />
            <strong>{{ show(state.suggestions[field.path].value, index) }}</strong>
          </label>
          <mark v-if="state.suggestions[field.path].evidence">“{{ state.suggestions[field.path].evidence?.quote }}”</mark>
          <span v-for="flag in state.suggestions[field.path].flags" :key="flag" class="flag">
            {{ (flag === 'invalid' && state.suggestions[field.path].issue) || FLAGS[flag] }}
          </span>
        </div>
        <div v-else class="found">
          <strong>{{ show(values[field.path], index) }}</strong>
          <template v-if="!review && state.status === 'applied' && state.suggestions[field.path]">
            <mark v-if="state.suggestions[field.path].included">“{{ state.suggestions[field.path].evidence?.quote }}”</mark>
            <span v-else class="flag">Not filled. {{ state.suggestions[field.path].issue }}</span>
          </template>
        </div>
      </div>
      <div class="actions">
        <button
          v-if="state.status === 'applied' && state.paths.some((path) => state.suggestions[path].included)"
          type="button"
          class="solid"
          @click="skiptype.undo()"
        >
          Undo
        </button>
        <button
          v-else-if="review"
          type="button"
          class="solid"
          :disabled="!state.paths.some((path) => state.suggestions[path].included)"
          @click="skiptype.apply()"
        >
          Fill the form
        </button>
        <button type="button" @click="clear()">Clear</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.demo {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
  gap: 20px;
  margin: 28px 0;
  padding: 20px;
  border-radius: 20px;
  background: var(--sk-sunken);
  font-size: 15px;
  line-height: 1.5;
}
.modes {
  display: flex;
  margin-bottom: 14px;
  padding: 4px;
  border-radius: 14px;
  background: var(--sk-surface);
}
.modes label {
  flex: 1;
  padding: 9px 6px;
  border-radius: 10px;
  text-align: center;
  font-weight: 600;
  cursor: pointer;
}
.modes .on {
  background: var(--vp-c-brand-1);
  color: var(--sk-on-accent);
}
.modes label:focus-within {
  outline: 3px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}
.modes input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}
.lines {
  display: grid;
  gap: 10px;
}
button {
  min-height: 44px;
  padding: 0 16px;
  border-radius: 12px;
  font-weight: 600;
}
button:focus-visible,
input:focus-visible {
  outline: 3px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}
.line {
  padding: 12px 14px;
  border: 1px solid var(--sk-border);
  background: var(--sk-surface);
  font-weight: 400;
  text-align: left;
}
.line span {
  color: var(--vp-c-brand-1);
}
.solid {
  background: var(--vp-c-brand-1);
  color: var(--sk-on-accent);
}
.solid:disabled {
  opacity: 0.45;
}
form {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}
form input {
  flex: 1;
  min-width: 0;
  padding: 0 14px;
  border: 1px solid var(--sk-border);
  border-radius: 12px;
  background: var(--sk-surface);
}
.live {
  min-height: 72px;
  margin: 14px 2px 0;
  color: var(--vp-c-text-2);
}
.form {
  padding: 6px 18px 18px;
  border-radius: 16px;
  background: var(--sk-surface);
}
.row {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  gap: 10px;
  min-height: 48px;
  padding: 11px 0;
  border-bottom: 1px solid var(--sk-border);
}
.label {
  color: var(--vp-c-text-2);
}
.found {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
}
.found label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}
.found input {
  width: 18px;
  height: 18px;
  accent-color: var(--vp-c-brand-1);
}
.flag {
  padding: 1px 8px;
  border-radius: 6px;
  background: var(--sk-warn-soft);
  color: var(--sk-warn);
  font-size: 13px;
  font-weight: 600;
}
.actions {
  min-height: 60px;
  display: flex;
  gap: 8px;
  padding-top: 16px;
}
@media (max-width: 760px) {
  .demo {
    grid-template-columns: 1fr;
    padding: 14px;
  }
  .live {
    min-height: 0;
  }
}
</style>
