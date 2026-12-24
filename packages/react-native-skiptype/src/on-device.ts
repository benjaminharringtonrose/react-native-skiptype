import { generateAsync, getAvailabilityAsync, type ModelSchema, prepareAsync } from 'expo-ai';
import {
  buildOutputSchema,
  buildPrompt,
  getPhotos,
  parseReply,
  SYSTEM_PROMPT,
} from './core/prompt';
import type { Engine } from './core/types';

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
      // Some models ignore images without saying so, and then invent answers.
      // Android reports `unknown` for those, so only a clear yes counts.
      return !needsImages || availability.capabilities.images === 'supported';
    },

    async warmup() {
      await prepareAsync({ allowDownload: options.allowDownload ?? false });
    },

    async extract(request, { signal, onPartial }) {
      const photos = getPhotos(request);
      const result = await generateAsync(buildPrompt(request), {
        instructions: SYSTEM_PROMPT,
        schema: buildOutputSchema(request) as ModelSchema,
        signal,
        onUpdate: ({ text }) => {
          const partial = parseReply(text, request.fields);
          if (partial) onPartial(partial);
        },
        ...(photos.length > 0 && {
          images: photos.map((photo) => ({ uri: photo.uri, label: photo.id })),
        }),
      });
      return parseReply(JSON.stringify(result.value), request.fields) ?? {};
    },
  };
}
