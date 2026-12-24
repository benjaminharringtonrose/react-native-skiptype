import { Bench } from 'tinybench';
import { z } from 'zod';
import {
  buildPrompt,
  createKeywordEngine,
  createSkiptype,
  type ExtractRequest,
  getFields,
  parsePartialJson,
  type RawExtraction,
} from '../src/core';
import { createMockEngine, createMockForm, createMockVoice, speak } from '../src/testing';

// A large but realistic form: 40 fields and two minutes of speech.
const COUNT = 40;
const schema = z.object(
  Object.fromEntries(
    Array.from({ length: COUNT }, (_, i) => [
      `field${i}`,
      i % 4 === 0 ? z.number() : i % 4 === 1 ? z.enum(['alpha', 'beta']) : z.string(),
    ]),
  ),
);
const speech = Array.from({ length: COUNT }, (_, i) => `Field${i} is value ${i}, noted.`).join(' ');
const raw: RawExtraction = Object.fromEntries(
  Array.from({ length: COUNT }, (_, i) => [
    `field${i}`,
    { value: i % 4 === 0 ? i : i % 4 === 1 ? 'beta' : `value ${i}`, quote: `value ${i}` },
  ]),
);
const json = JSON.stringify(raw);
const half = json.slice(0, json.length / 2);
const fields = getFields(schema);
const request: ExtractRequest = {
  fields,
  inputs: [{ id: 'speech-1', text: speech }],
  values: {},
  today: '2026-01-31',
};

const voice = createMockVoice();
const ready = createSkiptype({
  schema,
  form: createMockForm(),
  voice,
  engine: createMockEngine(raw),
});
await speak(ready, voice, speech);
let included = true;

/** Budgets in milliseconds. A 60 fps frame lasts 16.7 ms, and phones are slower than this. */
const budgets: Record<string, number> = {
  'read 40 fields from Zod': 5,
  'build the prompt': 0.5,
  'parse a half-streamed reply': 0.5,
  'check and show 40 suggestions': 5,
  'tick one suggestion': 2,
  'keyword engine': 25,
};

const bench = new Bench({ time: 400, warmupTime: 100 });
bench
  .add('read 40 fields from Zod', () => void getFields(schema))
  .add('build the prompt', () => void buildPrompt(request))
  .add('parse a half-streamed reply', () => void parsePartialJson(half))
  .add('check and show 40 suggestions', async () => {
    const skiptype = createSkiptype({
      schema,
      form: createMockForm(),
      voice,
      engine: createMockEngine(raw),
    });
    await speak(skiptype, voice, speech);
  })
  .add('tick one suggestion', () => {
    included = !included;
    ready.include('field0', included);
  })
  .add('keyword engine', async () => {
    await createKeywordEngine().extract(request, {
      signal: new AbortController().signal,
      onPartial() {},
    });
  });
await bench.run();

let failed = false;
const rows = bench.tasks.map((task) => {
  if (task.result.state !== 'completed') throw new Error(`${task.name}: ${task.result.state}`);
  const median = task.result.latency.p50;
  const budget = budgets[task.name] as number;
  if (median > budget) failed = true;
  return { task: task.name, 'median ms': Number(median.toFixed(4)), 'budget ms': budget };
});
console.table(rows);
if (failed) {
  console.error('A task is over its budget.');
  process.exitCode = 1;
}
