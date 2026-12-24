import type { SkiptypeController } from './core/controller';
import { getPath, setPath } from './core/paths';
import type {
  Engine,
  ExtractRequest,
  FormAdapter,
  RawExtraction,
  VoiceHandlers,
  VoiceOptions,
  VoiceSource,
} from './core/types';

export interface MockEngine extends Engine {
  /** Every request received, oldest first. */
  readonly requests: readonly ExtractRequest[];
}

/** An engine that returns what you tell it to, or throws the error you give it. */
export function createMockEngine(
  reply:
    | RawExtraction
    | Error
    | ((request: ExtractRequest) => RawExtraction | Promise<RawExtraction>),
  options: { delay?: number; speculative?: boolean } = {},
): MockEngine {
  const requests: ExtractRequest[] = [];
  return {
    name: 'mock',
    speculative: options.speculative ?? false,
    requests,
    async extract(request) {
      requests.push(request);
      if (options.delay) await new Promise((resolve) => setTimeout(resolve, options.delay));
      if (reply instanceof Error) throw reply;
      return typeof reply === 'function' ? reply(request) : reply;
    },
  };
}

export interface MockVoice extends VoiceSource {
  /** Pretend the recognizer heard this. Pass the whole transcript so far. */
  say(transcript: string): void;
  level(level: number): void;
  /** End recognition, as a phone does after a long silence. */
  end(): void;
  fail(error: unknown): void;
  readonly listening: boolean;
  /** Options from the latest `start`. */
  readonly options: VoiceOptions | undefined;
}

/** A microphone you control from a test. */
export function createMockVoice(): MockVoice {
  let handlers: VoiceHandlers | null = null;
  let options: VoiceOptions | undefined;
  const end = () => {
    const current = handlers;
    handlers = null;
    current?.onEnd();
  };
  return {
    async start(next, nextOptions) {
      handlers = next;
      options = nextOptions;
      return {
        stop: end,
        abort: () => {
          handlers = null;
        },
      };
    },
    say: (transcript) => handlers?.onTranscript(transcript),
    level: (level) => handlers?.onLevel?.(level),
    end,
    fail: (error) => {
      const current = handlers;
      handlers = null;
      current?.onError(error);
    },
    get listening() {
      return handlers !== null;
    },
    get options() {
      return options;
    },
  };
}

/** Say one thing from start to finish, and wait until the engine has answered. */
export async function speak(
  controller: SkiptypeController,
  voice: MockVoice,
  transcript: string,
): Promise<void> {
  await controller.listen();
  voice.say(transcript);
  voice.end();
  if (controller.getState().status !== 'thinking') return;
  await new Promise<void>((resolve) => {
    const stop = controller.subscribe(() => {
      if (controller.getState().status === 'thinking') return;
      stop();
      resolve();
    });
  });
}

export interface MockForm extends FormAdapter {
  readonly values: Record<string, unknown>;
}

/** A plain in-memory form. */
export function createMockForm(initial: Record<string, unknown> = {}): MockForm {
  let values = initial;
  return {
    get values() {
      return values;
    },
    getValues: (path?: string) => (path === undefined ? values : getPath(values, path)),
    setValue: (path: string, value: unknown) => {
      values = setPath(values, path, value);
    },
  };
}
