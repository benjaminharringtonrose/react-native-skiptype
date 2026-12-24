import { generateAsync, getAvailabilityAsync, type ModelSchema, prepareAsync } from 'expo-ai';
import { buildOutputSchema, buildPrompt, parseReply } from './core/prompt';
import { type Engine, SkiptypeError } from './core/types';

export interface OnDeviceEngineOptions {
  /** Let Android download Gemini Nano when it is missing. Default false. */
  allowDownload?: boolean;
  /** Extract during pauses in speech. Default true, because runs are free. */
  speculative?: boolean;
}

/**
 * Much shorter than `SYSTEM_PROMPT`. Models this small copy examples from their
 * instructions into the form, and lose track of a long list of rules.
 */
const INSTRUCTIONS = `Find the answers to a form in what a person said.

Most fields are not mentioned. Leave those out. Never guess.
For each field the person did answer, add one entry:
- path: the field's name
- quote: the few words that give the answer, copied exactly from what they said
- value: the answer. Dates as YYYY-MM-DD, times as HH:MM, numbers as digits, true or false for yes or no, and options exactly as listed.
For a list field, add one entry per item.
If they correct themselves, use only the correction. Leave out anything they say no to, don't know, or want left empty.`;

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

/**
 * Uses the phone's own model through `expo-ai`: Apple Foundation Models on iOS 26
 * and newer, Gemini Nano on supported Android phones. Nothing leaves the device.
 *
 * Many phones have no such model, so combine it with another engine using
 * `createFallbackEngine`.
 */
export function createOnDeviceEngine(options: OnDeviceEngineOptions = {}): Engine {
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

    async extract(request, { signal, onPartial }) {
      const abort = new AbortController();
      const cancel = () => abort.abort();
      if (signal.aborted) cancel();
      signal.addEventListener('abort', cancel);
      let stuck = false;
      let checked = 0;
      try {
        const result = await generateAsync(buildPrompt(request), {
          instructions: INSTRUCTIONS,
          schema: buildOutputSchema(request) as ModelSchema,
          signal: abort.signal,
          onUpdate: ({ text }) => {
            if (stuck) return;
            // Every few words is soon enough, and keeps this cheap.
            if (text.length >= checked + 20) {
              checked = text.length;
              stuck = isStuck(text);
              if (stuck) return cancel();
            }
            const partial = parseReply(text, request.fields);
            if (partial) onPartial(partial);
          },
        });
        const text = JSON.stringify(result.value);
        stuck ||= isStuck(text);
        if (!stuck) return parseReply(text, request.fields) ?? {};
      } catch (error) {
        if (!stuck) throw error;
      } finally {
        signal.removeEventListener('abort', cancel);
      }
      throw new SkiptypeError('bad-response', 'The on-device model got stuck repeating itself.');
    },
  };
}
