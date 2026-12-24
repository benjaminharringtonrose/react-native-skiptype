import { generateAsync, getAvailabilityAsync, type ModelSchema, prepareAsync } from 'expo-ai';
import { buildPrompt } from './core/prompt';
import {
  type Engine,
  type ExtractRequest,
  type Field,
  type RawExtraction,
  SkiptypeError,
} from './core/types';
import { checkAnswers } from './engines/check';
import { createKeywordEngine } from './engines/keyword';

export interface OnDeviceEngineOptions {
  /** Let Android download Gemini Nano when it is missing. Default false. */
  allowDownload?: boolean;
  /** Extract during pauses in speech. Default true, because runs are free. */
  speculative?: boolean;
  /** Stop waiting for the model after this many milliseconds. Default 8000. */
  timeout?: number;
}

/**
 * Much shorter than `SYSTEM_PROMPT`. Models this small copy examples from their
 * instructions into the form, and lose track of a long list of rules.
 */
const INSTRUCTIONS = `Find the answers to a form in what a person said.

Most fields are not mentioned. Leave those out. Never guess.
For each field the person did answer, give:
- quote: the few words that give the answer, copied exactly from what they said
- value: the answer. Dates as YYYY-MM-DD, times as HH:MM.
If they correct themselves, use only the correction. Leave out anything they say no to, don't know, or want left empty.`;

function valueSchema({ type, options }: Field): ModelSchema {
  const choice = { type: 'string', ...(options?.length && { enum: options }) } as ModelSchema;
  if (type === 'number' || type === 'integer' || type === 'boolean') return { type };
  return type === 'enum[]' || type === 'string[]' ? { type: 'array', items: choice } : choice;
}

/**
 * One key for each field, unlike `buildOutputSchema`: it gives every value its own type,
 * and small models get more right that way.
 */
const answerSchema = (fields: readonly Field[]): ModelSchema => ({
  type: 'object',
  properties: Object.fromEntries(
    fields.map((field) => [
      field.path,
      {
        type: 'object',
        properties: { quote: { type: 'string' }, value: valueSchema(field) },
        required: ['quote', 'value'],
        additionalProperties: false,
      },
    ]),
  ),
  required: [],
  additionalProperties: false,
});

const LONGEST_LOOP = 60;

/**
 * Whether the same few characters repeat over and over, as in "32000000…".
 * Small models can get stuck like this, and would go on until time runs out.
 * Looks everywhere, because iOS closes the JSON after each half-written value.
 */
function isStuck(text: string): boolean {
  for (let size = 1; size <= LONGEST_LOOP; size++) {
    const enough = Math.max(40, size * 2);
    let same = 0;
    for (let at = size; at < text.length; at++) {
      same = text[at] === text[at - size] ? same + 1 : 0;
      if (same >= enough) return true;
    }
  }
  return false;
}

/** Ask the model, and stop it when it's cancelled, gets stuck or takes too long. */
async function ask(
  request: ExtractRequest,
  signal: AbortSignal,
  limit: number,
): Promise<RawExtraction> {
  const abort = new AbortController();
  const cancel = () => abort.abort();
  if (signal.aborted) cancel();
  signal.addEventListener('abort', cancel);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let checked = 0;
  let watch: (text: string) => void = () => {};
  const stopped = new Promise<never>((_, reject) => {
    const stop = (error: SkiptypeError) => {
      reject(error);
      cancel();
    };
    timer = setTimeout(
      () => stop(new SkiptypeError('timeout', `The on-device model took over ${limit} ms.`)),
      limit,
    );
    watch = (text) => {
      // Every few words is soon enough, and keeps this cheap.
      if (text.length < checked + 20) return;
      checked = text.length;
      if (isStuck(text)) {
        stop(new SkiptypeError('bad-response', 'The on-device model got stuck repeating itself.'));
      }
    };
  });
  try {
    const answer = generateAsync(buildPrompt(request), {
      instructions: INSTRUCTIONS,
      schema: answerSchema(request.fields),
      signal: abort.signal,
      onUpdate: ({ text }) => watch(text),
    });
    return (await Promise.race([stopped, answer])).value as unknown as RawExtraction;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

/**
 * Uses the phone's own model through `expo-ai`: Apple Foundation Models on iOS 26
 * and newer, Gemini Nano on supported Android phones. Nothing leaves the device.
 *
 * These models are small, and make things up. So the keyword rules go first, the model only
 * looks for what they didn't find, and its answers count only if they hold up against what
 * was said.
 *
 * Many phones have no such model, so combine it with another engine using
 * `createFallbackEngine`.
 */
export function createOnDeviceEngine(options: OnDeviceEngineOptions = {}): Engine {
  const rules = createKeywordEngine();
  return {
    name: 'on-device',
    speculative: options.speculative ?? true,

    async isAvailable() {
      const availability = await getAvailabilityAsync();
      return availability.status === 'available';
    },

    async warmup() {
      await prepareAsync({ allowDownload: options.allowDownload ?? false });
    },

    async extract(request, context) {
      const known = await rules.extract(request, context);
      const fields = request.fields.filter(
        // Nothing can check a date and time together.
        (field) => !known[field.path] && field.type !== 'datetime',
      );
      if (fields.length === 0) return known;
      const certain = Object.keys(known).length > 0;
      // Only these: what the model is still working on may be half a value, or made up.
      if (certain) context.onPartial(known);
      try {
        const answers = await ask({ ...request, fields }, context.signal, options.timeout ?? 8000);
        return { ...known, ...checkAnswers(answers, known, request) };
      } catch (error) {
        // The model failing is no reason to lose what the rules are sure of.
        if (certain && !context.signal.aborted) return known;
        throw error;
      }
    },
  };
}
