import { type FieldOverrides, getFields, isStandard, type SchemaInput } from './fields';
import { getPath, isEmpty } from './paths';
import { type Decision, type IncludePolicy, reconcile, validate } from './reconcile';
import type { StandardJsonSchema } from './standard';
import {
  type Engine,
  type ExtractRequest,
  type Field,
  type FieldValue,
  type FormAdapter,
  type Input,
  type Photo,
  type PhotoSource,
  type RawExtraction,
  SkiptypeError,
  type SkiptypeState,
  type Suggestion,
  type VoiceSession,
  type VoiceSource,
} from './types';
import { coerce, fromFormValue, sameValue, toFormValue, toIsoDate } from './values';

export interface ExtractInfo {
  readonly engine: string;
  /** Milliseconds the engine ran. */
  readonly duration: number;
  /** Milliseconds the user waited after they finished. Near zero when speculation paid off. */
  readonly wait: number;
  readonly suggestions: number;
}

export interface SkiptypeOptions {
  /** Your form's schema: Zod 4.2+, ArkType, JSON Schema, or a list of fields. */
  schema: SchemaInput;
  form: FormAdapter;
  engine?: Engine;
  voice?: VoiceSource;
  photos?: PhotoSource;
  /** Relabel fields, add hints, or set a field to `false` to keep it away from the engine. */
  fields?: FieldOverrides;
  /** Extra guidance for the engine, such as "Prices are in pounds". */
  instructions?: string;
  /** BCP 47 tag used for speech recognition and dates, such as `en-GB`. */
  locale?: string;
  /**
   * Extract during pauses while the user is still talking, so results are ready
   * when they stop. Defaults to the engine's preference: on for free engines, off
   * for remote ones, because each pause can cost a request.
   */
  speculative?: boolean;
  /** How long a pause must last before a speculative run, in milliseconds. Default 400. */
  pause?: number;
  /** Give up on an extraction after this many milliseconds. Default 30000. */
  timeout?: number;
  /**
   * - `always` (default): nothing is written until `apply()`.
   * - `flagged`: write at once when no suggestion needs attention. `undo()` still works.
   */
  review?: 'always' | 'flagged';
  /** Which suggestions start ticked. By default, those without flags. */
  include?: IncludePolicy;
  /** Options passed to the form's `setValue`. */
  setValueOptions?: unknown;
  onApply?: (values: Readonly<Record<string, FieldValue>>) => void;
  onError?: (error: SkiptypeError) => void;
  /** Called after every completed extraction, for your own metrics. */
  onExtract?: (info: ExtractInfo) => void;
}

/** Drives one form. Create it with `createSkiptype`, or `useSkiptype` in React. */
export interface SkiptypeController {
  getState(): SkiptypeState;
  subscribe(listener: () => void): () => void;
  /** Microphone level from 0 to 1. Kept out of state so it never causes a render. */
  onLevel(listener: (level: number) => void): () => void;
  getFields(): readonly Field[];
  /** Whether a photo source is configured. */
  readonly hasPhotos: boolean;

  /** Open the microphone. Safe to call from a press handler. */
  listen(): Promise<void>;
  /** Close the microphone and extract from what was said. */
  stopListening(): void;
  takePhoto(): Promise<void>;
  pickPhoto(): Promise<void>;
  addText(text: string): Promise<void>;
  addPhoto(photo: Photo): Promise<void>;
  /** Run the engine again on everything collected so far. */
  retry(): Promise<void>;

  /** Choose whether `apply()` writes this suggestion. */
  include(path: string, included?: boolean): void;
  /** Correct a value during review. */
  edit(path: string, value: unknown): void;
  /** Write included suggestions to the form and return them. */
  apply(): Readonly<Record<string, FieldValue>>;
  /** Put back the values that `apply()` replaced, except where the user has typed since. */
  undo(): void;
  /** Stop whatever is running, keeping suggestions that have already arrived. */
  cancel(): void;
  /** Forget everything and go back to `idle`. */
  reset(): void;

  /** Replace the options. `useSkiptype` calls this for you. */
  configure(options: SkiptypeOptions): void;
}

interface Run {
  readonly key: string;
  readonly abort: AbortController;
  readonly started: number;
  /** Set once the user is waiting for this run. */
  waiting: number | null;
  ended: number;
  result: RawExtraction | null;
  settled: Promise<void>;
}

const NONE: readonly never[] = [];
const INITIAL: SkiptypeState = {
  status: 'idle',
  transcript: '',
  inputs: NONE,
  paths: NONE,
  suggestions: {},
  missing: NONE,
  error: null,
};

/** How long to wait for a final transcript after the microphone closes. */
const FINAL_TRANSCRIPT_MS = 1500;

const defaultInclude: IncludePolicy = (suggestion) => suggestion.flags.length === 0;
const defaultSetValueOptions = { shouldDirty: true, shouldTouch: true, shouldValidate: true };

/**
 * Runs that would give the engine the same information share a key. Recognizers
 * often fix capitals and punctuation at the very end, which should not throw away
 * a finished run. Punctuation inside numbers, as in "2.5", is kept.
 */
function keyOf(inputs: readonly Input[]): string {
  return JSON.stringify(
    inputs.map((input) =>
      input.kind === 'photo'
        ? input.id
        : `${input.text} `
            .toLowerCase()
            .replace(/[.,!?;:]*\s+/g, ' ')
            .trim(),
    ),
  );
}

export function createSkiptype(initial: SkiptypeOptions): SkiptypeController {
  let options = initial;
  let fields: readonly Field[] | null = null;
  let vocabulary: readonly string[] = NONE;

  let state = INITIAL;
  const listeners = new Set<() => void>();
  const levelListeners = new Set<(level: number) => void>();

  /** Increases whenever pending work becomes stale. */
  let epoch = 0;
  let sequence = 0;
  let voice: { session: VoiceSession | null; id: string; stopping: boolean } | null = null;
  let pauseTimer: ReturnType<typeof setTimeout> | undefined;
  let finalTimer: ReturnType<typeof setTimeout> | undefined;
  let run: Run | null = null;
  let raw: RawExtraction = {};
  let validation = 0;
  const decisions = new Map<string, Decision>();
  let undoStack: Array<{ field: Field; before: unknown; written: FieldValue }> = [];

  const set = (patch: Partial<SkiptypeState>): void => {
    state = { ...state, ...patch };
    for (const listener of [...listeners]) listener();
  };

  const loadFields = (): readonly Field[] => {
    if (!fields) {
      fields = getFields(options.schema, options.fields);
      vocabulary = [
        ...new Set(
          fields.flatMap((f) => [
            f.label,
            ...(f.options ?? NONE).map((option) => f.optionLabels?.[option] ?? option),
          ]),
        ),
      ];
    }
    return fields;
  };

  const fail = (error: unknown, code: SkiptypeError['code']): void => {
    const known =
      error instanceof SkiptypeError
        ? error
        : new SkiptypeError(code, error instanceof Error ? error.message : String(error), error);
    set({ status: 'error', error: known });
    options.onError?.(known);
  };

  const need = <K extends 'engine' | 'voice' | 'photos'>(
    name: K,
  ): NonNullable<SkiptypeOptions[K]> => {
    const value = options[name];
    if (!value) {
      throw new SkiptypeError(
        'not-configured',
        `No \`${name}\` was provided. Pass it to useSkiptype or <SkiptypeProvider>.`,
      );
    }
    return value;
  };

  /** Recompute suggestions from the latest engine output and user decisions. */
  const refresh = (patch: Partial<SkiptypeState> = {}): void => {
    const all = loadFields();
    const values = options.form.getValues();
    const compute = (issues?: ReadonlyMap<string, string>): Partial<SkiptypeState> => {
      const suggestions = reconcile({
        fields: all,
        raw,
        inputs: patch.inputs ?? state.inputs,
        values,
        decisions,
        previous: state.suggestions,
        include: options.include ?? defaultInclude,
        issues,
      });
      const paths = Object.keys(suggestions);
      const missing = all.filter(
        (field) =>
          field.required &&
          !suggestions[field.path]?.included &&
          isEmpty(getPath(values, field.path)),
      );
      return {
        suggestions,
        paths: sameValue(paths, state.paths) ? state.paths : paths,
        missing: sameValue(missing, state.missing) ? state.missing : missing,
      };
    };

    const ticket = ++validation;
    const schema = options.schema;
    const issues = isStandard(schema)
      ? validate(schema as StandardJsonSchema, all, raw, decisions, values)
      : undefined;
    if (issues instanceof Promise) {
      set({ ...patch, ...compute() });
      issues.then(
        (late) => ticket === validation && set(compute(late)),
        () => {},
      );
    } else {
      set({ ...patch, ...compute(issues) });
    }
  };

  const stopTimers = (): void => {
    clearTimeout(pauseTimer);
    clearTimeout(finalTimer);
  };

  const abandon = (target: Run | null): void => {
    if (target && target === run) run = null;
    target?.abort.abort();
  };

  const finish = (done: Run): void => {
    options.onExtract?.({
      engine: options.engine?.name ?? 'unknown',
      duration: done.ended - done.started,
      wait: Math.max(0, done.ended - (done.waiting ?? done.ended)),
      suggestions: state.paths.length,
    });
    set({ status: 'review' });
    const clean = state.paths.every((path) => state.suggestions[path]?.included);
    if (options.review === 'flagged' && clean) controller.apply();
  };

  /** Start the engine, or keep the current run if it is already working on this. */
  const extract = (inputs: readonly Input[], waiting: boolean): Promise<void> => {
    const key = keyOf(inputs);
    if (run?.key === key) {
      if (waiting && run.waiting === null) {
        run.waiting = Date.now();
        // A speculative run already has the answer, so there is nothing to wait for.
        if (run.result) {
          refresh({ inputs });
          finish(run);
        } else refresh({ inputs, status: 'thinking' });
      }
      return run.settled;
    }
    abandon(run);

    let engine: Engine;
    try {
      engine = need('engine');
    } catch (error) {
      fail(error, 'not-configured');
      return Promise.resolve();
    }

    const values = options.form.getValues();
    const all = loadFields();
    const request: ExtractRequest = {
      fields: all,
      inputs,
      values: Object.fromEntries(
        all.map((field) => [field.path, fromFormValue(getPath(values, field.path), field)]),
      ),
      today: toIsoDate(new Date()),
      ...(options.instructions && { instructions: options.instructions }),
      ...(options.locale && { locale: options.locale }),
    };

    const abort = new AbortController();
    const now = Date.now();
    const current: Run = {
      key,
      abort,
      started: now,
      waiting: waiting ? now : null,
      ended: 0,
      result: null,
      settled: Promise.resolve(),
    };
    run = current;
    if (waiting) set({ status: 'thinking', inputs, error: null });

    const receive = (next: RawExtraction): void => {
      raw = next;
      // While speaking, evidence refers to an input that is not in state yet.
      refresh({ inputs });
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      const limit = options.timeout ?? 30_000;
      timer = setTimeout(
        () => reject(new SkiptypeError('timeout', `No answer after ${limit} ms.`)),
        limit,
      );
    });

    const work = (async () => {
      if (engine.isAvailable && !(await engine.isAvailable(request))) {
        throw new SkiptypeError(
          'engine-unavailable',
          `The ${engine.name} engine is not available.`,
        );
      }
      return engine.extract(request, {
        signal: abort.signal,
        onPartial: (partial) => {
          // Merge, so rows from an earlier run do not vanish while this one streams.
          if (run === current && !current.result) receive({ ...raw, ...partial });
        },
      });
    })();

    current.settled = Promise.race([work, deadline])
      .then(
        (result) => {
          if (run !== current) return;
          current.result = result;
          current.ended = Date.now();
          receive(result);
          if (current.waiting !== null) finish(current);
        },
        (error) => {
          if (run !== current) return;
          abandon(current);
          // Nobody is waiting on a speculative run. The final run will report real failures.
          if (current.waiting !== null) fail(error, 'engine-failed');
        },
      )
      .finally(() => clearTimeout(timer));
    return current.settled;
  };

  /** Drop results from a finished round before starting another. */
  const beginRound = (): void => {
    if (state.status !== 'applied') return;
    clear();
    set({});
  };

  const clear = (): void => {
    epoch++;
    stopTimers();
    voice?.session?.abort();
    voice = null;
    abandon(run);
    raw = {};
    decisions.clear();
    undoStack = [];
    validation++;
    state = INITIAL;
  };

  const committed = (): readonly Input[] => state.inputs.filter((input) => input.id !== voice?.id);

  const withSpeech = (): readonly Input[] => {
    const text = state.transcript.trim();
    const base = committed();
    return voice && text ? [...base, { kind: 'speech', id: voice.id, text }] : base;
  };

  /** Settle into whichever resting state matches what we have. */
  const rest = (): void => {
    set({ status: state.paths.length > 0 ? 'review' : 'idle', error: null });
  };

  /** The microphone has closed: use what was heard. */
  const finishListening = (): void => {
    if (!voice) return;
    clearTimeout(pauseTimer);
    clearTimeout(finalTimer);
    const heard = state.transcript.trim() !== '';
    const inputs = withSpeech();
    voice = null;
    if (heard) void extract(inputs, true);
    else rest();
  };

  const nextId = (kind: string): string => `${kind}-${++sequence}`;

  const add = (input: Input): Promise<void> => extract([...state.inputs, input], true);

  const capture = async (from: 'camera' | 'library'): Promise<void> => {
    beginRound();
    // Keep what was said before the camera opened, and combine it with the photo.
    if (voice) {
      const inputs = withSpeech();
      stopTimers();
      voice.session?.abort();
      voice = null;
      abandon(run);
      set({ inputs });
      rest();
    }
    const ticket = ++epoch;
    let photo: Photo | null;
    try {
      photo = await need('photos').capture(from);
    } catch (error) {
      if (ticket === epoch) fail(error, 'photo-failed');
      return;
    }
    if (ticket !== epoch) return;
    if (photo) await controller.addPhoto(photo);
    else if (state.inputs.length > 0 && !run) await extract(state.inputs, true);
  };

  const controller: SkiptypeController = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    onLevel(listener) {
      levelListeners.add(listener);
      return () => void levelListeners.delete(listener);
    },
    getFields: loadFields,
    get hasPhotos() {
      return options.photos !== undefined;
    },

    async listen() {
      if (voice) return;
      beginRound();
      abandon(run);
      const ticket = ++epoch;
      const mine = { session: null as VoiceSession | null, id: nextId('speech'), stopping: false };
      const live = () => ticket === epoch && voice === mine;
      voice = mine;
      set({ status: 'starting', transcript: '', error: null });

      const engine = options.engine;
      // Failing to warm up only costs time. The real run reports real problems.
      if (engine?.warmup)
        Promise.resolve()
          .then(() => engine.warmup?.())
          .catch(() => {});

      try {
        loadFields();
        need('engine');
        const session = await need('voice').start(
          {
            onTranscript(text) {
              if (!live() || text === state.transcript) return;
              set({ transcript: text });
              clearTimeout(pauseTimer);
              if (mine.stopping || !(options.speculative ?? options.engine?.speculative)) return;
              pauseTimer = setTimeout(() => {
                if (live() && state.transcript.trim()) void extract(withSpeech(), false);
              }, options.pause ?? 400);
            },
            onLevel(level) {
              if (!live()) return;
              const clamped = Math.min(1, Math.max(0, level));
              for (const listener of levelListeners) listener(clamped);
            },
            onEnd() {
              if (live()) finishListening();
            },
            onError(error) {
              if (!live()) return;
              stopTimers();
              voice = null;
              abandon(run);
              fail(error, 'voice-failed');
            },
          },
          { vocabulary, ...(options.locale && { locale: options.locale }) },
        );
        if (!live()) return session.abort();
        mine.session = session;
        // The user let go before the microphone was ready.
        if (mine.stopping) session.stop();
        else set({ status: 'listening' });
      } catch (error) {
        if (!live()) return;
        voice = null;
        fail(error, 'voice-failed');
      }
    },

    stopListening() {
      if (!voice || voice.stopping) return;
      voice.stopping = true;
      clearTimeout(pauseTimer);
      set({ status: 'thinking' });
      voice.session?.stop();
      // Some recognizers never confirm that they have stopped.
      finalTimer = setTimeout(finishListening, FINAL_TRANSCRIPT_MS);
    },

    takePhoto: () => capture('camera'),
    pickPhoto: () => capture('library'),

    async addText(text) {
      beginRound();
      if (text.trim()) await add({ kind: 'text', id: nextId('text'), text: text.trim() });
    },

    async addPhoto(photo) {
      beginRound();
      await add({ ...photo, kind: 'photo', id: nextId('photo') });
    },

    async retry() {
      if (state.inputs.length === 0) return rest();
      abandon(run);
      await extract(state.inputs, true);
    },

    include(path, included = true) {
      const suggestion = state.suggestions[path];
      if (!suggestion || suggestion.included === included) return;
      const basis = coerce(raw[path]?.value, suggestion.field) ?? suggestion.value;
      const { value } = decisions.get(path) ?? {};
      decisions.set(path, { basis, included, ...(value !== undefined && { value }) });
      refresh();
    },

    edit(path, value) {
      const suggestion = state.suggestions[path];
      if (!suggestion) return;
      const next = coerce(value, suggestion.field);
      if (next === undefined) return controller.include(path, false);
      const basis = coerce(raw[path]?.value, suggestion.field) ?? suggestion.value;
      decisions.set(path, { basis, value: next });
      refresh();
    },

    apply() {
      const applied: Record<string, FieldValue> = {};
      const included = state.paths
        .map((path) => state.suggestions[path] as Suggestion)
        .filter((suggestion) => suggestion.included);
      if (included.length === 0) return applied;

      abandon(run);
      const before = options.form.getValues();
      const writeOptions = options.setValueOptions ?? defaultSetValueOptions;
      undoStack = included.map(({ path, field, value }) => ({
        field,
        before: getPath(before, path),
        written: value,
      }));
      for (const { path, field, value } of included) {
        options.form.setValue(path, toFormValue(value, field), writeOptions);
        applied[path] = value;
      }
      set({ status: 'applied', error: null });
      options.onApply?.(applied);
      return applied;
    },

    undo() {
      if (state.status !== 'applied') return;
      const writeOptions = options.setValueOptions ?? defaultSetValueOptions;
      const now = options.form.getValues();
      for (const { field, before, written } of undoStack) {
        // Whatever the user typed since then is theirs. Leave it alone.
        const current = fromFormValue(getPath(now, field.path), field);
        if (sameValue(current, written)) options.form.setValue(field.path, before, writeOptions);
      }
      undoStack = [];
      set({ status: 'review' });
    },

    cancel() {
      if (!voice && !run && state.status !== 'error') return;
      const busy = state.status !== 'review' && state.status !== 'applied';
      epoch++;
      stopTimers();
      voice?.session?.abort();
      voice = null;
      abandon(run);
      if (busy) rest();
    },

    reset() {
      clear();
      set({});
    },

    configure(next) {
      // Inline `fields` objects get a new identity on every render, so compare contents.
      if (next.schema !== options.schema || !sameOverrides(options.fields, next.fields)) {
        fields = null;
      }
      options = next;
    },
  };
  return controller;
}

function sameOverrides(a: FieldOverrides | undefined, b: FieldOverrides | undefined): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}
