/**
 * Accuracy against a real model:
 *
 *   ANTHROPIC_API_KEY=... npm run eval -w react-native-skiptype
 *
 * Without a key it scores the keyword engine, which is a useful baseline.
 * Set MODEL to compare models. This costs a little money, so it isn't in CI.
 */
import { z } from 'zod';
import { createKeywordEngine, createRemoteEngine, type Engine, getFields } from '../src/core';
import { joinAddresses } from '../src/core/address';
import { coerce, sameValue } from '../src/core/values';
import { anthropic, createSkiptypeHandler } from '../src/server';
import { cases } from './cases';

const schema = z.object({
  email: z.string().optional(),
  notes: z.string().optional(),
  customer: z.string(),
  make: z.enum(['halden', 'brightwell', 'northgate']),
  work: z.array(z.enum(['service', 'repair', 'flue_check'])),
  pressure: z.number().describe('In bar'),
  hours: z.number().describe('Time on site'),
  safeToUse: z.boolean(),
  nextVisit: z.iso.date(),
});
const fields = getFields(schema);

function pickEngine(): Engine {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return createKeywordEngine();
  const model = process.env.MODEL;
  const handle = createSkiptypeHandler({
    generate: anthropic({ apiKey, ...(model && { model }) }),
    authorize: () => true,
    onError: console.error,
  });
  return createRemoteEngine({
    url: 'http://eval.local',
    fetch: (url, init) => handle(new Request(url, init)),
  });
}

async function main(): Promise<void> {
  const engine = pickEngine();
  let right = 0;
  let invented = 0;
  let missed = 0;
  const results = await Promise.all(
    cases.map(async ({ said, values = {}, expected }) => {
      const started = performance.now();
      const raw = await engine.extract(
        { fields, values, today: '2026-01-31', inputs: [{ id: 's', text: joinAddresses(said) }] },
        { signal: AbortSignal.timeout(60_000), onPartial() {} },
      );
      return { said, expected, raw, ms: Math.round(performance.now() - started) };
    }),
  );
  for (const { said, expected, raw, ms } of results) {
    const wrong: string[] = [];
    for (const field of fields) {
      const got = coerce(raw[field.path]?.value, field);
      const want = expected[field.path];
      if (sameValue(got, want)) right += want === undefined ? 0 : 1;
      else {
        if (got === undefined) missed++;
        else invented++;
        wrong.push(`${field.path}: wanted ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
      }
    }
    console.log(`${wrong.length === 0 ? '✓' : '✗'} ${said} (${ms} ms)`);
    for (const line of wrong) console.log(`    ${line}`);
  }
  console.log(`\n${engine.name}: ${right} right, ${missed} missed, ${invented} wrong or invented`);
}

void main();
