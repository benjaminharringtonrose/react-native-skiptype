import { generateAsync, getAvailabilityAsync, type ModelSchema, prepareAsync } from 'expo-ai';
import { parsePartialJson } from './core/partial-json';
import { buildOutputSchema, buildPrompt, getPhotos, SYSTEM_PROMPT } from './core/prompt';
import type { Engine, ExtractRequest, RawExtraction } from './core/types';

export interface OnDeviceEngineOptions {
  /** Let Android download Gemini Nano when it is missing. Default false. */
  allowDownload?: boolean;
  /** Extract during pauses in speech. Default true, because runs are free. */
  speculative?: boolean;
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

    async isAvailable(request) {
      const needsImages = getPhotos(request).length > 0;
      const availability = await getAvailabilityAsync();
      if (availability.status !== 'available') return false;
      return !needsImages || availability.capabilities.images !== 'unsupported';
    },

    async warmup() {
      await prepareAsync({ allowDownload: options.allowDownload ?? false });
    },

    async extract(request, { signal, onPartial }) {
      const { renamed, restore } = renameFields(request);
      const photos = getPhotos(request);
      const result = await generateAsync(buildPrompt(renamed), {
        instructions: SYSTEM_PROMPT,
        schema: buildOutputSchema(renamed) as ModelSchema,
        signal,
        onUpdate: ({ text }) => {
          const partial = parsePartialJson(text);
          if (partial) onPartial(restore(partial as RawExtraction));
        },
        ...(photos.length > 0 && {
          images: photos.map((photo) => ({ uri: photo.uri, label: photo.id })),
        }),
      });
      return restore(result.value as unknown as RawExtraction);
    },
  };
}

/** Native schema builders expect identifier-like keys, so `customer.name` needs an alias. */
function renameFields(request: ExtractRequest): {
  renamed: ExtractRequest;
  restore: (raw: RawExtraction) => RawExtraction;
} {
  const paths = new Map<string, string>();
  const values: Record<string, unknown> = {};
  const fields = request.fields.map((field) => {
    const base = field.path.replace(/\W/g, '_');
    let alias = base;
    for (let n = 2; paths.has(alias); n++) alias = `${base}_${n}`;
    paths.set(alias, field.path);
    values[alias] = request.values[field.path];
    return { ...field, path: alias };
  });
  return {
    renamed: { ...request, fields, values },
    restore: (raw) =>
      Object.fromEntries(
        Object.entries(raw).flatMap(([alias, suggestion]) => {
          const path = paths.get(alias);
          return path ? [[path, suggestion]] : [];
        }),
      ),
  };
}
